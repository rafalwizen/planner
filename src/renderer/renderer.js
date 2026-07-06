const entryEl = document.getElementById('entry');
const saveBtn = document.getElementById('save');
const statusEl = document.getElementById('status');
const autolaunchEl = document.getElementById('autolaunch');

let statusTimer = null;

// Briefly show the "saved" confirmation, then fade it out.
function showSaved() {
  statusEl.textContent = 'Zapisano ✓';
  statusEl.classList.add('visible');
  if (statusTimer) clearTimeout(statusTimer);
  statusTimer = setTimeout(() => statusEl.classList.remove('visible'), 1500);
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
}

init();
