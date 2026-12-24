// The only things the game page can ask the app for. The page itself has no access to Node or files.
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('rg5app', {
  host: () => ipcRenderer.invoke('host'),
  stopHosting: () => ipcRenderer.send('stop-hosting')
});
