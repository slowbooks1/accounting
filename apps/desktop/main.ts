import { app, BrowserWindow, ipcMain, dialog, Menu, Tray, nativeImage } from 'electron'
import { spawn, type ChildProcess } from 'child_process'
import path from 'path'
import fs from 'fs'

const API_PORT = 3001
const CONFIG_PATH = path.join(app.getPath('userData'), 'slowbooks-config.json')
let apiProcess: ChildProcess | null = null
let mainWindow: BrowserWindow | null = null
let tray: Tray | null = null

interface AppConfig {
  dbPath: string
  windowBounds?: { width: number; height: number; x?: number; y?: number }
}

function loadConfig(): AppConfig {
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'))
    }
  } catch {}
  return { dbPath: '' }
}

function saveConfig(config: AppConfig) {
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2))
}

async function selectDbPath(): Promise<string | null> {
  const result = await dialog.showOpenDialog({
    title: 'Select or create SlowBooks database',
    filters: [{ name: 'SQLite Database', extensions: ['db'] }],
    properties: ['openFile', 'createDirectory'],
  })
  if (result.canceled || !result.filePaths[0]) {
    const saveResult = await dialog.showSaveDialog({
      title: 'Create new SlowBooks database',
      defaultPath: path.join(app.getPath('documents'), 'SlowBooks', 'slowbooks.db'),
      filters: [{ name: 'SQLite Database', extensions: ['db'] }],
    })
    return saveResult.filePath ?? null
  }
  return result.filePaths[0]
}

function startApiServer(dbPath: string) {
  const apiEntry = path.join(__dirname, '../../packages/api/dist/server.js')
  apiProcess = spawn(process.execPath, [apiEntry], {
    env: {
      ...process.env,
      PORT: String(API_PORT),
      NODE_ENV: 'production',
      DB_DRIVER: 'sqlite',
      DB_PATH: dbPath,
      STATIC_PATH: path.join(__dirname, '../../apps/web/dist'),
    },
    stdio: 'inherit',
  })

  apiProcess.on('error', (err) => {
    console.error('API server failed to start:', err)
    dialog.showErrorBox('SlowBooks', `Failed to start: ${err.message}`)
  })

  apiProcess.on('exit', (code) => {
    if (code !== 0 && code !== null) {
      console.error('API server exited with code:', code)
    }
  })
}

async function waitForApi(maxRetries = 20): Promise<boolean> {
  for (let i = 0; i < maxRetries; i++) {
    try {
      const res = await fetch(`http://localhost:${API_PORT}/health`)
      if (res.ok) return true
    } catch {}
    await new Promise(r => setTimeout(r, 500))
  }
  return false
}

function createWindow(config: AppConfig) {
  const bounds = config.windowBounds ?? { width: 1280, height: 800 }
  mainWindow = new BrowserWindow({
    ...bounds,
    minWidth: 900,
    minHeight: 600,
    title: 'SlowBooks',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  })

  mainWindow.loadURL(`http://localhost:${API_PORT}`)

  mainWindow.on('close', () => {
    if (mainWindow) {
      const b = mainWindow.getBounds()
      config.windowBounds = { width: b.width, height: b.height, x: b.x, y: b.y }
      saveConfig(config)
    }
  })

  mainWindow.on('closed', () => { mainWindow = null })
}

function createTray() {
  const icon = nativeImage.createEmpty()
  tray = new Tray(icon)
  tray.setToolTip('SlowBooks')
  const contextMenu = Menu.buildFromTemplate([
    { label: 'Open SlowBooks', click: () => mainWindow?.show() || createWindow(loadConfig()) },
    { type: 'separator' },
    { label: 'New Invoice', click: () => { mainWindow?.show(); mainWindow?.webContents.executeJavaScript("window.location.hash='/invoices/new'") } },
    { label: 'New Payment', click: () => { mainWindow?.show(); mainWindow?.webContents.executeJavaScript("window.location.hash='/payments/new'") } },
    { type: 'separator' },
    { label: 'Quit', click: () => { app.quit() } },
  ])
  tray.setContextMenu(contextMenu)
  tray.on('click', () => mainWindow?.show())
}

app.whenReady().then(async () => {
  const config = loadConfig()

  // First-run: ask for DB path
  if (!config.dbPath) {
    const dbPath = await selectDbPath()
    if (!dbPath) {
      app.quit()
      return
    }
    config.dbPath = dbPath
    // Ensure parent directory exists
    const dir = path.dirname(dbPath)
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
    saveConfig(config)
  }

  startApiServer(config.dbPath)
  createTray()

  const ready = await waitForApi()
  if (!ready) {
    dialog.showErrorBox('SlowBooks', 'API server failed to start. Please try again.')
    app.quit()
    return
  }

  createWindow(config)
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    // Don't quit on Windows/Linux - minimize to tray
  }
})

app.on('before-quit', () => {
  if (apiProcess) {
    apiProcess.kill('SIGTERM')
    apiProcess = null
  }
})

app.on('activate', () => {
  if (mainWindow === null) createWindow(loadConfig())
})

ipcMain.handle('get-db-path', () => loadConfig().dbPath)

ipcMain.handle('open-file', async () => {
  const result = await dialog.showOpenDialog({ properties: ['openFile'] })
  return result.filePaths[0] ?? null
})

ipcMain.handle('select-db', async () => {
  const dbPath = await selectDbPath()
  if (dbPath) {
    const config = loadConfig()
    config.dbPath = dbPath
    saveConfig(config)
  }
  return dbPath
})
