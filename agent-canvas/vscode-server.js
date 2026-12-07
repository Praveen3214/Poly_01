// Runs VS Code as a local web app ("code serve-web") so it can sit in a pane.
// One server is shared by every VS Code pane and stopped when the app quits.
const { spawn, execFile } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');

const isWin = process.platform === 'win32';
let server = null; // { proc, port, token, ready: Promise<void>, log: string[] }

function exists(p) {
  try { return !!p && fs.statSync(p).isFile(); } catch { return false; }
}

function run(file, args, opts = {}) {
  return new Promise((resolve) => {
    execFile(file, args, { timeout: 8000, windowsHide: true, ...opts }, (err, stdout) => resolve(err ? '' : String(stdout)));
  });
}

// Find the "code" command: an override, the user's PATH (through their login
// shell, so it matches what a terminal sees), then the usual install places.
async function findCode() {
  if (process.env.AGENT_CANVAS_CODE) return process.env.AGENT_CANVAS_CODE;
  const home = os.homedir();
  if (isWin) {
    const where = (await run('where.exe', ['code.cmd'])).split(/\r?\n/).map((s) => s.trim()).find(exists);
    if (where) return where;
    return [
      path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Microsoft VS Code', 'bin', 'code.cmd'),
      path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Microsoft VS Code', 'bin', 'code.cmd'),
    ].find(exists) || null;
  }
  const shell = process.env.SHELL || '/bin/bash';
  const found = (await run(shell, ['-lc', 'command -v code'])).trim().split('\n').pop();
  if (found && found.startsWith('/') && exists(found)) return found;
  return [
    '/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code',
    path.join(home, 'Applications/Visual Studio Code.app/Contents/Resources/app/bin/code'),
    '/usr/bin/code', '/usr/local/bin/code', '/usr/share/code/bin/code', '/snap/bin/code',
  ].find(exists) || null;
}

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.unref();
    s.on('error', reject);
    s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => resolve(port)); });
  });
}

function portOpen(port) {
  return new Promise((resolve) => {
    const sock = net.connect({ host: '127.0.0.1', port });
    sock.once('connect', () => { sock.destroy(); resolve(true); });
    sock.once('error', () => resolve(false));
    sock.setTimeout(1000, () => { sock.destroy(); resolve(false); });
  });
}

async function startServer() {
  const code = await findCode();
  if (!code) {
    throw new Error('VS Code’s “code” command wasn’t found.\n\nInstall VS Code. On a Mac, open it, press Cmd+Shift+P and run “Shell Command: Install ‘code’ command in PATH”. Then try again.');
  }
  const port = await freePort();
  const token = crypto.randomBytes(24).toString('hex');
  // The token stops other programs and web pages on this computer from using the server.
  const args = ['serve-web', '--host', '127.0.0.1', '--port', String(port),
    '--connection-token', token, '--accept-server-license-terms'];
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;

  const proc = isWin
    ? spawn(`"${code}"`, args, { shell: true, windowsHide: true, env })
    : spawn(code, args, { detached: true, env });

  const log = [];
  const keep = (buf) => {
    for (const line of String(buf).split(/\r?\n/)) if (line.trim()) log.push(line.trim());
    if (log.length > 40) log.splice(0, log.length - 40);
  };
  proc.stdout.on('data', keep);
  proc.stderr.on('data', keep);

  const s = { proc, port, token, log, exited: false };
  proc.on('exit', () => { s.exited = true; if (server === s) server = null; });
  proc.on('error', (err) => { s.exited = true; log.push(err.message); if (server === s) server = null; });

  s.ready = (async () => {
    const deadline = Date.now() + 120000;
    while (Date.now() < deadline) {
      if (s.exited) {
        throw new Error('VS Code stopped while starting.\n\n' + log.slice(-6).join('\n'));
      }
      if (await portOpen(port)) return;
      await new Promise((r) => setTimeout(r, 400));
    }
    stopServer();
    throw new Error('VS Code took too long to start.\n\n' + log.slice(-6).join('\n'));
  })();
  server = s;
  return s;
}

// VS Code expects a folder path in URL form: /home/me/app, or /C:/Users/me/app on Windows.
function folderParam(folder) {
  const p = folder.replace(/\\/g, '/');
  return /^[a-zA-Z]:/.test(p) ? '/' + p : p;
}

async function urlFor(folder) {
  const s = server || await startServer();
  try {
    await s.ready;
  } catch (err) {
    if (server === s) server = null;
    throw err;
  }
  const u = new URL(`http://127.0.0.1:${s.port}/`);
  u.searchParams.set('tkn', s.token);
  if (folder) u.searchParams.set('folder', folderParam(folder));
  return u.href;
}

function stopServer() {
  const s = server;
  server = null;
  if (!s || s.exited) return;
  try {
    if (isWin) spawn('taskkill', ['/pid', String(s.proc.pid), '/T', '/F'], { windowsHide: true });
    else process.kill(-s.proc.pid, 'SIGTERM'); // the whole group, including the server it started
  } catch {
    try { s.proc.kill(); } catch {}
  }
}

module.exports = { urlFor, stopServer };
