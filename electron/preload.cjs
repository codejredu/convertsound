// גשר מאובטח בין הממשק (React) לתהליך הראשי
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (data) => ipcRenderer.invoke('settings:save', data),
  openExternal: (url) => ipcRenderer.invoke('open-external', url),
  openFile: () => ipcRenderer.invoke('file:open'),
  readFile: (p) => ipcRenderer.invoke('file:read', p),
  getVoices: () => ipcRenderer.invoke('tts:voices'),
  transcribe: (args) => ipcRenderer.invoke('ai:transcribe', args),
  translate: (args) => ipcRenderer.invoke('ai:translate', args),
  speak: (args) => ipcRenderer.invoke('ai:speak', args),
  saveAudio: (name) => ipcRenderer.invoke('file:saveAudio', name),
  saveText: (args) => ipcRenderer.invoke('file:saveText', args),
  onProgress: (cb) => {
    const handler = (_e, text) => cb(text);
    ipcRenderer.on('progress', handler);
    return () => ipcRenderer.removeListener('progress', handler);
  },
});
