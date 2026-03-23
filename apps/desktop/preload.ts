import { contextBridge, ipcRenderer } from 'electron'

contextBridge.exposeInMainWorld('electronAPI', {
  getDbPath: (): Promise<string> => ipcRenderer.invoke('get-db-path'),
  openFile: (): Promise<string | null> => ipcRenderer.invoke('open-file'),
  onApiReady: (callback: () => void) => ipcRenderer.on('api-ready', callback),
})
