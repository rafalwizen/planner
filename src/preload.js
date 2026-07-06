const { contextBridge, ipcRenderer } = require('electron');

// Minimal, typed bridge between the (unprivileged) renderer and the main process.
contextBridge.exposeInMainWorld('api', {
  loadEntry: () => ipcRenderer.invoke('entry:load'),
  saveEntry: (text) => ipcRenderer.invoke('entry:save', text),
  getAutolaunch: () => ipcRenderer.invoke('autolaunch:get'),
  setAutolaunch: (enabled) => ipcRenderer.invoke('autolaunch:set', enabled),
});
