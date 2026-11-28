const { app, BrowserWindow, ipcMain, WebContentsView, screen, shell } = require('electron');
const path = require('path');
const fs = require('fs/promises');

// Per-user app data paths (persists across launches).
const entryFile = () => path.join(app.getPath('userData'), 'entry.json');
const configFile = () => path.join(app.getPath('userData'), 'config.json');

// Layout (content px). Divider sits between the planner pane and the Notion panel.
const DIVIDER_WIDTH = 6;
const DEFAULT_PLANNER_WIDTH = 480;
const MIN_PLANNER_WIDTH = 360;
const DEFAULT_PANEL_WIDTH = 420;
const MIN_PANEL_WIDTH = 320;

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

// ---- Notion panel: embedded Notion page beside the planner ----

let notionView = null; // WebContentsView, created lazily on first show
let notionVisible = false;
let notionUrl = '';
let notionWidth = DEFAULT_PANEL_WIDTH;
let plannerWidth = DEFAULT_PLANNER_WIDTH; // resizable via the divider

// Hosts the panel may navigate to (login flows included).
const PANEL_ALLOWED_HOSTS = ['notion.so', 'notion.com', 'notion.site', 'accounts.google.com'];

function hostMatches(raw, domains) {
  try {
    const host = new URL(raw).hostname;
    return domains.some((d) => host === d || host.endsWith(`.${d}`));
  } catch {
    return false;
  }
}

// Panel navigation guard: Notion pages plus the Google login flow.
const isPanelUrl = (raw) => hostMatches(raw, PANEL_ALLOWED_HOSTS);

// Strict check for the configured note URL: Notion domains only.
const isNotionPageUrl = (raw) => hostMatches(raw, ['notion.so', 'notion.com', 'notion.site']);

function clampPanelWidth(w) {
  const n = Number(w);
  return Number.isFinite(n) && n >= MIN_PANEL_WIDTH ? Math.round(n) : DEFAULT_PANEL_WIDTH;
}

function clampPlannerWidth(w) {
  const n = Number(w);
  return Number.isFinite(n) && n >= MIN_PLANNER_WIDTH ? Math.round(n) : DEFAULT_PLANNER_WIDTH;
}

// Panel covers everything right of the planner pane and the divider.
function panelBounds() {
  const [w, h] = mainWindow.getContentSize();
  return {
    x: plannerWidth + DIVIDER_WIDTH,
    y: 0,
    width: Math.max(0, w - plannerWidth - DIVIDER_WIDTH),
    height: h,
  };
}

function ensureNotionView() {
  if (notionView) return;
  notionView = new WebContentsView({
    webPreferences: {
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      // Dedicated persistent session: login cookies survive restarts.
      partition: 'persist:notion',
    },
  });
  notionView.webContents.loadURL(notionUrl);
  notionView.webContents.setWindowOpenHandler(({ url }) => {
    // Allow popups on trusted hosts (e.g. Google login); push the rest out.
    if (isPanelUrl(url)) return { action: 'allow' };
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });
  notionView.webContents.on('will-navigate', (event, url) => {
    // Keep the panel inside Notion; anything else opens externally.
    if (!isPanelUrl(url)) {
      event.preventDefault();
      if (/^https?:/i.test(url)) shell.openExternal(url);
    }
  });
  mainWindow.contentView.addChildView(notionView);
}

async function persistNotionState() {
  const cfg = await loadConfig();
  await saveConfig({ ...cfg, notionUrl, notionVisible, notionWidth, plannerWidth });
}

async function showNotionPanel() {
  if (!notionUrl) return { url: notionUrl, visible: notionVisible, plannerWidth };
  ensureNotionView();

  // Grow the window to the right; shift left if it would leave the screen.
  const bounds = mainWindow.getContentBounds();
  const wa = screen.getDisplayMatching(bounds).workArea;
  const newWidth = plannerWidth + DIVIDER_WIDTH + notionWidth;
  const x = Math.max(wa.x, Math.min(bounds.x, wa.x + wa.width - newWidth));
  mainWindow.setContentBounds({ x, y: bounds.y, width: newWidth, height: bounds.height });
  mainWindow.setMinimumSize(MIN_PLANNER_WIDTH + DIVIDER_WIDTH + MIN_PANEL_WIDTH, 240);

  notionVisible = true;
  notionView.setBounds(panelBounds());
  notionView.setVisible(true);
  await persistNotionState();
  return { url: notionUrl, visible: notionVisible, plannerWidth };
}

async function hideNotionPanel() {
  if (!notionView) return { url: notionUrl, visible: notionVisible, plannerWidth };
  // Remember how wide the user stretched the panel.
  const [w] = mainWindow.getContentSize();
  notionWidth = clampPanelWidth(w - plannerWidth - DIVIDER_WIDTH);

  // Keep the view alive (hidden) so Notion does not reload on re-show.
  notionView.setVisible(false);
  mainWindow.setMinimumSize(MIN_PLANNER_WIDTH, 240);
  const bounds = mainWindow.getContentBounds();
  mainWindow.setContentBounds({ ...bounds, width: plannerWidth });

  notionVisible = false;
  await persistNotionState();
  return { url: notionUrl, visible: notionVisible, plannerWidth };
}

// ---- Window ----

let mainWindow = null;

function createWindow(cfg) {
  // Restore layout from config; the window may start already widened.
  notionUrl = String(cfg.notionUrl || '');
  notionWidth = clampPanelWidth(cfg.notionWidth);
  plannerWidth = clampPlannerWidth(cfg.plannerWidth);
  const showPanel = Boolean(cfg.notionVisible) && Boolean(notionUrl);

  mainWindow = new BrowserWindow({
    width: plannerWidth + (showPanel ? DIVIDER_WIDTH + notionWidth : 0),
    height: 380,
    useContentSize: true, // width/height above describe the content area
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
  mainWindow.on('resize', () => {
    if (notionVisible && notionView) notionView.setBounds(panelBounds());
  });
  mainWindow.on('closed', () => {
    if (notionView && !notionView.webContents.isDestroyed()) {
      notionView.webContents.destroy();
    }
    notionView = null;
    mainWindow = null;
  });

  if (showPanel) showNotionPanel();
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
    createWindow(cfg);
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });

  app.on('activate', async () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow(await loadConfig());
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

ipcMain.handle('notion:get-state', () => ({
  url: notionUrl,
  visible: notionVisible,
  plannerWidth,
}));

// Live divider drag: move the panel edge without touching the disk.
ipcMain.handle('notion:resize-planner', (_e, raw) => {
  const w = Number(raw);
  if (!Number.isFinite(w)) return plannerWidth;
  const [cw] = mainWindow.getContentSize();
  const max = Math.max(MIN_PLANNER_WIDTH, cw - DIVIDER_WIDTH - MIN_PANEL_WIDTH);
  plannerWidth = Math.round(Math.min(Math.max(w, MIN_PLANNER_WIDTH), max));
  if (notionVisible && notionView) notionView.setBounds(panelBounds());
  return plannerWidth;
});

// Drag finished: persist the current pane widths.
ipcMain.handle('notion:save-layout', async () => {
  if (notionVisible) {
    const [cw] = mainWindow.getContentSize();
    notionWidth = clampPanelWidth(cw - plannerWidth - DIVIDER_WIDTH);
  }
  await persistNotionState();
  return { url: notionUrl, visible: notionVisible, plannerWidth };
});

ipcMain.handle('notion:set-url', async (_e, raw) => {
  const url = String(raw ?? '').trim();
  // Accept only Notion links; anything else leaves state untouched.
  if (!isNotionPageUrl(url)) return { url: notionUrl, visible: notionVisible, ok: false };
  notionUrl = url;
  await persistNotionState();
  if (notionView) notionView.webContents.loadURL(notionUrl);
  return { url: notionUrl, visible: notionVisible, ok: true };
});

ipcMain.handle('notion:show', () => showNotionPanel());
ipcMain.handle('notion:hide', () => hideNotionPanel());
