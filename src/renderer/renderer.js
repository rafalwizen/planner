const entryEl = document.getElementById('entry');
const saveBtn = document.getElementById('save');
const statusEl = document.getElementById('status');
const autolaunchEl = document.getElementById('autolaunch');
const notionToggleEl = document.getElementById('notion-toggle');
const notionEditEl = document.getElementById('notion-edit');
const notionSettingsEl = document.getElementById('notion-settings');
const notionUrlEl = document.getElementById('notion-url');
const notionApplyEl = document.getElementById('notion-apply');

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

function renderNotionUi() {
  notionToggleEl.classList.toggle('active', notionVisible);
  notionEditEl.hidden = !notionUrl;
  notionUrlEl.value = notionUrl;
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
  const state = notionVisible
    ? await window.api.hideNotion()
    : await window.api.showNotion();
  notionVisible = Boolean(state.visible);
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
  const state = await window.api.showNotion();
  notionVisible = Boolean(state.visible);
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
  renderNotionUi();
  if (!notionUrl) openNotionSettings();

  notionToggleEl.addEventListener('click', toggleNotion);
  notionEditEl.addEventListener('click', openNotionSettings);
  notionApplyEl.addEventListener('click', applyNotionUrl);
  notionUrlEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') applyNotionUrl();
  });
}

init();
