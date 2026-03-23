import { app, BrowserWindow, ipcMain } from 'electron'
import { spawn, type ChildProcess } from 'child_process'
import path from 'path'

const API_PORT = 3001
let apiProcess: ChildProcess | null = null
let mainWindow: BrowserWindow | null = null

function startApiServer() {
  const apiEntry = path.join(__dirname, '../../packages/api/dist/server.js')
  apiProcess = spawn(process.execPath, [apiEntry], {
    env: {
      ...process.env,
      PORT: String(API_PORT),
      NODE_ENV: 'production',
    },
    stdio: 'inherit',
  })

  apiProcess.on('error', (err) => {
    console.error('API server failed to start:', err)
  })
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  mainWindow.loadURL(`http://localhost:${API_PORT}`)
  mainWindow.on('closed', () => { mainWindow = null })
}

app.whenReady().then(() => {
  startApiServer()
  // Give the API a moment to start before loading the UI
  setTimeout(createWindow, 1000)
})

app.on('window-all-closed', () => {
  apiProcess?.kill()
  if (process.platform !== 'darwin') app.quit()
})

app.on('activate', () => {
  if (mainWindow === null) createWindow()
})

ipcMain.handle('get-db-path', () => process.env.DB_PATH ?? '')

ipcMain.handle('open-file', async () => {
  const { dialog } = await import('electron')
  const result = await dialog.showOpenDialog({ properties: ['openFile'] })
  return result.filePaths[0] ?? null
})
