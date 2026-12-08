const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('connection', {
  connect: address => ipcRenderer.invoke('connect-server', address),
});
