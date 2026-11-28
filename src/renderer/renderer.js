const entryEl = document.getElementById('entry');
const saveBtn = document.getElementById('save');
const statusEl = document.getElementById('status');
const autolaunchEl = document.getElementById('autolaunch');
const notionToggleEl = document.getElementById('notion-toggle');
const notionEditEl = document.getElementById('notion-edit');
const notionSettingsEl = document.getElementById('notion-settings');
const notionUrlEl = document.getElementById('notion-url');
const notionApplyEl = document.getElementById('notion-apply');
const notionDividerEl = document.getElementById('notion-divider');
const appEl = document.querySelector('.app');

// Layout limits mirrored from the main process (content px).
const MIN_PLANNER = 360;
const MIN_PANEL = 320;
const DIVIDER = 6;

let statusTimer = null;

// Briefly show a status message, then fade it out.
function showStatus(text) {
  statusEl.textContent = text;
  statusEl.classList.add('visible');
  if (statusTimer) clearTimeout(statusTimer);
  statusTimer = setTimeout(() => statusEl.classList.remove('visible'), 1500);
}

function showSaved() {
  showStatus('Zapisano ✓');
}

async function save() {
  await window.api.saveEntry(entryEl.value);
  showSaved();
}

// Debounced autosave so each keystroke doesn't hit the disk.
let saveTimer = null;
function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(save, 800);
}

// ---- Notion panel ----

let notionVisible = false;
let notionUrl = '';
let plannerWidth = 480;

// The planner page spans the whole window; the Notion panel overlays it from
// plannerWidth + DIVIDER on. Keep the planner UI inside its own pane.
function applyLayout() {
  appEl.style.width = `${plannerWidth}px`;
  notionDividerEl.style.left = `${plannerWidth}px`;
}

function clampPlannerWidth(w) {
  // Panel visible: leave room for divider + min panel.
  // Panel hidden: the planner pane is the whole window.
  const max = notionVisible
    ? window.innerWidth - DIVIDER - MIN_PANEL
    : window.innerWidth;
  return Math.round(Math.min(Math.max(w, MIN_PLANNER), Math.max(MIN_PLANNER, max)));
}

let layoutSaveTimer = null;
let suppressResize = false; // ignore resize bursts we trigger ourselves (show/hide)

// Debounced layout persist (window edge resize fires in bursts).
function scheduleLayoutSave() {
  if (layoutSaveTimer) clearTimeout(layoutSaveTimer);
  layoutSaveTimer = setTimeout(() => window.api.saveNotionLayout(), 300);
}

function startDividerDrag(e) {
  e.preventDefault();
  document.body.style.cursor = 'col-resize';

  const onMove = (ev) => {
    const w = clampPlannerWidth(ev.clientX);
    if (w === plannerWidth) return;
    plannerWidth = w;
    applyLayout();
    window.api.resizeNotionPlanner(w);
  };
  const onUp = () => {
    window.removeEventListener('mousemove', onMove);
    window.removeEventListener('mouseup', onUp);
    document.body.style.cursor = '';
    window.api.saveNotionLayout();
  };

  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onUp);
}

function renderNotionUi() {
  notionToggleEl.classList.toggle('active', notionVisible);
  notionEditEl.hidden = !notionUrl;
  notionDividerEl.hidden = !notionVisible;
  notionUrlEl.value = notionUrl;
  applyLayout();
}

function openNotionSettings() {
  notionSettingsEl.hidden = false;
  notionUrlEl.focus();
}

async function toggleNotion() {
  // No note URL yet: open the settings row instead of calling the main process.
  if (!notionVisible && !notionUrl) {
    openNotionSettings();
    return;
  }
  suppressResize = true;
  const state = notionVisible
    ? await window.api.hideNotion()
    : await window.api.showNotion();
  notionVisible = Boolean(state.visible);
  suppressResize = false;
  renderNotionUi();
}

async function applyNotionUrl() {
  const url = notionUrlEl.value.trim();
  const result = await window.api.setNotionUrl(url);
  if (!result.ok) {
    showStatus('To nie wygląda na link z Notion');
    return;
  }
  notionUrl = result.url;
  notionSettingsEl.hidden = true;
  suppressResize = true;
  const state = await window.api.showNotion();
  notionVisible = Boolean(state.visible);
  suppressResize = false;
  renderNotionUi();
}

async function init() {
  // Restore the saved entry and the auto-start checkbox state.
  entryEl.value = await window.api.loadEntry();
  autolaunchEl.checked = await window.api.getAutolaunch();

  saveBtn.addEventListener('click', save);
  entryEl.addEventListener('input', scheduleSave);
  entryEl.addEventListener('blur', save);

  // Ctrl/Cmd+S saves immediately.
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
      e.preventDefault();
      save();
    }
  });

  // Toggle "start with system".
  autolaunchEl.addEventListener('change', () => {
    window.api.setAutolaunch(autolaunchEl.checked);
  });

  // Notion panel: restore state, first run asks for the note URL.
  const state = await window.api.getNotionState();
  notionVisible = Boolean(state.visible);
  notionUrl = state.url;
  plannerWidth = Number.isFinite(state.plannerWidth) && state.plannerWidth >= MIN_PLANNER
    ? state.plannerWidth
    : 480;
  renderNotionUi();
  if (!notionUrl) openNotionSettings();

  notionToggleEl.addEventListener('click', toggleNotion);
  notionEditEl.addEventListener('click', openNotionSettings);
  notionApplyEl.addEventListener('click', applyNotionUrl);
  notionUrlEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') applyNotionUrl();
  });
  notionDividerEl.addEventListener('mousedown', startDividerDrag);

  // With the panel hidden the planner pane follows the window edge.
  window.addEventListener('resize', () => {
    if (suppressResize || notionVisible) return;
    const w = clampPlannerWidth(window.innerWidth);
    if (w === plannerWidth) return;
    plannerWidth = w;
    applyLayout();
    scheduleLayoutSave();
  });
}

init();
