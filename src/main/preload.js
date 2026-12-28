const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('vault', {
  call: (name, ...args) => ipcRenderer.invoke('call', name, args),
  on: fn => { const h = (_e, m) => fn(m); ipcRenderer.on('event', h); return () => ipcRenderer.removeListener('event', h); },
});
