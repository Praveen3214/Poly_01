// The only bridge between the page and the machine. Keep it small.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('canvasApi', {
  createTerm: (opts) => ipcRenderer.invoke('pty:create', opts),
  write: (id, data) => ipcRenderer.send('pty:write', id, data),
  resize: (id, cols, rows) => ipcRenderer.send('pty:resize', id, cols, rows),
  kill: (id) => ipcRenderer.send('pty:kill', id),
  onData: (fn) => ipcRenderer.on('pty:data', (_e, id, data) => fn(id, data)),
  onExit: (fn) => ipcRenderer.on('pty:exit', (_e, id, code) => fn(id, code)),

  loadLayout: () => ipcRenderer.invoke('layout:load'),
  saveLayout: (data) => ipcRenderer.invoke('layout:save', data),
  loadAgents: () => ipcRenderer.invoke('agents:load'),
  editAgents: () => ipcRenderer.invoke('agents:edit'),
  pickFolder: (current) => ipcRenderer.invoke('dialog:folder', current),
  homeDir: () => ipcRenderer.invoke('app:home'),
  vscodeUrl: (folder) => ipcRenderer.invoke('vscode:url', folder),
  platform: process.platform,
});
