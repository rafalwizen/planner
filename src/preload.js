const { contextBridge, ipcRenderer } = require('electron');

// Minimal, typed bridge between the (unprivileged) renderer and the main process.
contextBridge.exposeInMainWorld('api', {
  loadEntry: () => ipcRenderer.invoke('entry:load'),
  saveEntry: (text) => ipcRenderer.invoke('entry:save', text),
  getAutolaunch: () => ipcRenderer.invoke('autolaunch:get'),
  setAutolaunch: (enabled) => ipcRenderer.invoke('autolaunch:set', enabled),
  getNotionState: () => ipcRenderer.invoke('notion:get-state'),
  setNotionUrl: (url) => ipcRenderer.invoke('notion:set-url', url),
  showNotion: () => ipcRenderer.invoke('notion:show'),
  hideNotion: () => ipcRenderer.invoke('notion:hide'),
  resizeNotionPlanner: (width) => ipcRenderer.invoke('notion:resize-planner', width),
  saveNotionLayout: () => ipcRenderer.invoke('notion:save-layout'),
});
