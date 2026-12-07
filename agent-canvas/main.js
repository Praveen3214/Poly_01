// Agent Canvas: main process.
// Owns the window, the terminal processes (via node-pty) and the saved layout.
const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const pty = require('node-pty');
const vscode = require('./vscode-server');

const isWin = process.platform === 'win32';
const userDir = () => app.getPath('userData');
const layoutFile = () => path.join(userDir(), 'layout.json');
const agentsFile = () => path.join(userDir(), 'agents.json');
const defaultAgentsFile = path.join(__dirname, 'agents.default.json');
const settingsFile = () => path.join(userDir(), 'settings.json');

let win = null;
const terms = new Map(); // pane id -> pty process

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; }
}

function writeJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file);
}

function loadAgents() {
  if (!fs.existsSync(agentsFile())) {
    fs.mkdirSync(userDir(), { recursive: true });
    fs.copyFileSync(defaultAgentsFile, agentsFile());
  }
  const agents = readJson(agentsFile(), null);
  if (Array.isArray(agents) && agents.length) return agents;
  return readJson(defaultAgentsFile, []);
}

function safeCwd(cwd) {
  try { if (cwd && fs.statSync(cwd).isDirectory()) return cwd; } catch {}
  return os.homedir();
}

// Start the user's own shell (login + interactive, so their PATH and aliases
// load), then type the agent's command into it. When the agent exits, the
// pane drops back to a normal shell prompt in the same folder.
function spawnTerm({ id, cwd, command, cols, rows }) {
  killTerm(id);
  const shellPath = isWin ? (process.env.COMSPEC && /pwsh|powershell/i.test(process.env.COMSPEC) ? process.env.COMSPEC : 'powershell.exe')
                          : (process.env.SHELL || '/bin/bash');
  const args = isWin ? ['-NoLogo'] : ['-l'];
  const env = { ...process.env, TERM: 'xterm-256color', COLORTERM: 'truecolor' };
  delete env.ELECTRON_RUN_AS_NODE;

  const p = pty.spawn(shellPath, args, {
    name: 'xterm-256color',
    cols: Math.max(2, cols | 0) || 80,
    rows: Math.max(2, rows | 0) || 24,
    cwd: safeCwd(cwd),
    env,
  });
  terms.set(id, p);

  // Type the agent command once the shell has gone quiet after start-up (its
  // prompt is showing), or after 3 seconds at most.
  let pending = command && command.trim() ? forShell(command.trim()) + '\r' : null;
  let quietTimer = null;
  const typeCommand = () => {
    if (!pending || terms.get(id) !== p) return;
    p.write(pending);
    pending = null;
    clearTimeout(quietTimer);
    clearTimeout(maxTimer);
  };
  const maxTimer = pending ? setTimeout(typeCommand, 3000) : null;

  p.onData((data) => {
    if (win && !win.isDestroyed()) win.webContents.send('pty:data', id, data);
    if (pending) { clearTimeout(quietTimer); quietTimer = setTimeout(typeCommand, 200); }
  });
  p.onExit(({ exitCode }) => {
    // Ignore processes we replaced or closed on purpose.
    if (terms.get(id) !== p) return;
    terms.delete(id);
    if (win && !win.isDestroyed()) win.webContents.send('pty:exit', id, exitCode);
  });

  return true;
}

// "a || b" (run b if a fails) works in bash, zsh and PowerShell 7, but not in
// the Windows PowerShell 5 that ships with Windows. Rewrite it there.
function forShell(cmd) {
  if (!isWin || !cmd.includes('||')) return cmd;
  return cmd.split('||').map((s) => s.trim()).reduce((acc, next) => `${acc}; if (-not $?) { ${next} }`);
}

function killTerm(id) {
  const p = terms.get(id);
  if (!p) return;
  terms.delete(id);
  try { p.kill(); } catch {}
}

function killAll() {
  for (const id of [...terms.keys()]) killTerm(id);
}

// Only accept IPC from our own window.
function fromUs(event) {
  return win && !win.isDestroyed() && event.sender === win.webContents;
}

function registerIpc() {
  ipcMain.handle('pty:create', (e, opts) => fromUs(e) && spawnTerm(opts));
  ipcMain.on('pty:write', (e, id, data) => { if (fromUs(e)) terms.get(id)?.write(data); });
  ipcMain.on('pty:resize', (e, id, cols, rows) => {
    if (!fromUs(e)) return;
    try { terms.get(id)?.resize(Math.max(2, cols | 0), Math.max(2, rows | 0)); } catch {}
  });
  ipcMain.on('pty:kill', (e, id) => { if (fromUs(e)) killTerm(id); });

  ipcMain.handle('layout:load', (e) => fromUs(e) ? readJson(layoutFile(), null) : null);
  ipcMain.handle('layout:save', (e, data) => { if (fromUs(e)) writeJson(layoutFile(), data); return true; });

  ipcMain.handle('agents:load', (e) => fromUs(e) ? loadAgents() : []);
  ipcMain.handle('agents:edit', async (e) => {
    if (!fromUs(e)) return;
    loadAgents(); // makes sure the file exists
    const err = await shell.openPath(agentsFile());
    if (err) shell.showItemInFolder(agentsFile());
  });

  ipcMain.handle('dialog:folder', async (e, current) => {
    if (!fromUs(e)) return null;
    const r = await dialog.showOpenDialog(win, {
      title: 'Choose project folder',
      defaultPath: safeCwd(current),
      properties: ['openDirectory', 'createDirectory'],
    });
    return r.canceled ? null : r.filePaths[0];
  });

  ipcMain.handle('app:home', () => os.homedir());

  ipcMain.handle('vscode:url', async (e, folder) => {
    if (!fromUs(e)) return null;
    if (!(await vscodeLicenseOk())) {
      return { error: 'VS Code’s server license wasn’t accepted, so VS Code can’t open here.' };
    }
    try {
      return { url: await vscode.urlFor(safeCwd(folder)) };
    } catch (err) {
      return { error: err.message };
    }
  });
}

// VS Code's web server has its own license. Ask once, remember the answer.
let licenseQuestion = null;
function vscodeLicenseOk() {
  const settings = readJson(settingsFile(), {});
  if (settings.vscodeServerLicenseAccepted) return Promise.resolve(true);
  if (!licenseQuestion) {
    licenseQuestion = (async () => {
      for (;;) {
        const { response } = await dialog.showMessageBox(win, {
          type: 'question',
          title: 'VS Code server license',
          message: 'Open VS Code inside the canvas?',
          detail: 'This runs VS Code’s own local web server (“code serve-web”), only on this computer. '
            + 'Microsoft’s license terms for the VS Code server apply.',
          buttons: ['Accept and open', 'Read the terms', 'Cancel'],
          defaultId: 0,
          cancelId: 2,
        });
        if (response === 1) { shell.openExternal('https://aka.ms/vscode-server-license'); continue; }
        if (response === 0) writeJson(settingsFile(), { ...readJson(settingsFile(), {}), vscodeServerLicenseAccepted: true });
        return response === 0;
      }
    })().finally(() => { licenseQuestion = null; });
  }
  return licenseQuestion;
}

// Pages shown in VS Code and Browser panes get no access to this app or the
// computer: no preload, no Node, sandboxed, and only http(s) addresses.
app.on('web-contents-created', (_e, contents) => {
  contents.on('will-attach-webview', (event, prefs, params) => {
    delete prefs.preload;
    prefs.nodeIntegration = false;
    prefs.nodeIntegrationInSubFrames = false;
    prefs.contextIsolation = true;
    prefs.sandbox = true;
    prefs.webSecurity = true;
    if (!/^https?:\/\//i.test(params.src || '')) event.preventDefault();
  });
  if (contents.getType() === 'webview') {
    contents.setWindowOpenHandler(({ url }) => {
      if (/^https?:\/\//i.test(url)) shell.openExternal(url);
      return { action: 'deny' };
    });
    contents.on('will-navigate', (event, url) => {
      if (!/^https?:\/\//i.test(url)) event.preventDefault();
    });
  }
});

function createWindow() {
  win = new BrowserWindow({
    width: 1500,
    height: 950,
    minWidth: 700,
    minHeight: 450,
    backgroundColor: '#14161a',
    title: 'Agent Canvas',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webviewTag: true,
    },
  });
  win.removeMenu?.();
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  // Links printed in terminals open in the real browser, never inside the app.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.webContents.on('before-input-event', (e, input) => {
    // Dev tools for debugging the app itself.
    if (input.type === 'keyDown' && input.key === 'F12') win.webContents.toggleDevTools();
  });

  win.on('closed', () => { killAll(); vscode.stopServer(); win = null; });
}

app.whenReady().then(() => {
  registerIpc();
  createWindow();
  app.on('activate', () => { if (!win) createWindow(); });
});

app.on('window-all-closed', () => {
  killAll();
  vscode.stopServer();
  if (process.platform !== 'darwin') app.quit();
});
app.on('before-quit', () => { killAll(); vscode.stopServer(); });
