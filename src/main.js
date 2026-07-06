const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs/promises');

// Per-user app data paths (persists across launches).
const entryFile = () => path.join(app.getPath('userData'), 'entry.json');
const configFile = () => path.join(app.getPath('userData'), 'config.json');

// ---- Persistence: the single focus entry ----

async function loadEntry() {
  try {
    const raw = await fs.readFile(entryFile(), 'utf8');
    const data = JSON.parse(raw);
    return typeof data.text === 'string' ? data.text : '';
  } catch {
    return ''; // missing or unreadable file -> empty entry
  }
}

// Atomic write: temp file + rename avoids partial writes on crash.
async function saveEntry(text) {
  const file = entryFile();
  const tmp = `${file}.tmp`;
  await fs.writeFile(tmp, JSON.stringify({ text: String(text ?? '') }), 'utf8');
  await fs.rename(tmp, file);
}

// ---- One-time auto-start bootstrap config ----

async function loadConfig() {
  try {
    return JSON.parse(await fs.readFile(configFile(), 'utf8'));
  } catch {
    return {};
  }
}

async function saveConfig(cfg) {
  const file = configFile();
  const tmp = `${file}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(cfg), 'utf8');
  await fs.rename(tmp, file);
}

// ---- Window ----

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 480,
    height: 380,
    backgroundColor: '#0f1115', // dark background avoids white flash on load
    title: 'Planer pracy',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  mainWindow.on('closed', () => { mainWindow = null; });
}

// ---- App lifecycle ----

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    // Enable "start with system" automatically on the very first launch;
    // the user can still toggle it off in the UI afterwards.
    const cfg = await loadConfig();
    if (!cfg.autolaunchInit) {
      app.setLoginItemSettings({ openAtLogin: true });
      await saveConfig({ ...cfg, autolaunchInit: true });
    }
    createWindow();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
}

// ---- IPC: expose persistence + auto-start to the renderer ----

ipcMain.handle('entry:load', () => loadEntry());
ipcMain.handle('entry:save', (_e, text) => saveEntry(text));
ipcMain.handle('autolaunch:get', () => app.getLoginItemSettings().openAtLogin);
ipcMain.handle('autolaunch:set', (_e, enabled) => {
  app.setLoginItemSettings({ openAtLogin: Boolean(enabled) });
  return app.getLoginItemSettings().openAtLogin;
});
