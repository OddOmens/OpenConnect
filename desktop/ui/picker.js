// The server picker. It calls the app's own commands (src-tauri/src/lib.rs) through Tauri's
// IPC bridge, which only pages bundled with the app can use.
const invoke = (cmd, args) => window.__TAURI_INTERNALS__.invoke(cmd, args);

const form = document.getElementById('form');
const input = document.getElementById('url');
const status = document.getElementById('status');
const connectBtn = document.getElementById('connect');
const cancelBtn = document.getElementById('cancel');

function show(text, kind = '') {
  status.textContent = text;
  status.className = 'status' + (kind ? ' ' + kind : '');
}

async function init() {
  const saved = await invoke('saved_server').catch(() => null);
  if (!saved) return;
  input.value = saved.replace(/\/$/, '');
  input.select();
  // Came here from "Change Server…": offer the way back.
  cancelBtn.hidden = false;
  cancelBtn.addEventListener('click', () => { location.href = saved; });
}

// An unencrypted server on the open internet, found and waiting for a second press.
let unsafeFound = null;

function ready() {
  connectBtn.disabled = false;
  input.disabled = false;
}

input.addEventListener('input', () => {
  if (!unsafeFound) return;
  unsafeFound = null;
  connectBtn.textContent = 'Connect';
  show('');
});

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  connectBtn.disabled = true;
  input.disabled = true;
  try {
    if (unsafeFound) {
      await invoke('connect', { url: unsafeFound, insecure: true });
      return;
    }
    show('Looking for OpenConnect…');
    const info = await invoke('check_server', { url: input.value });
    const where = info.url.replace(/\/$/, '');
    if (!info.safe) {
      unsafeFound = info.url;
      show(`${where} isn't encrypted, and it isn't on your network or tailnet: your password and ` +
        'sign-in would cross the internet where others could read them. Use its https:// address, ' +
        'or press Connect anyway if you know the connection is safe.', 'error');
      connectBtn.textContent = 'Connect anyway';
      ready();
      return;
    }
    show(`Found OpenConnect${info.version ? ' ' + info.version : ''} at ${where}`, 'ok');
    await invoke('connect', { url: info.url });
  } catch (err) {
    show(String(err), 'error');
    ready();
    input.focus();
  }
});

// OpenConnect on this Mac, when this copy of the app can run it.
invoke('local_available').then((ok) => {
  if (!ok) return;
  const box = document.getElementById('local');
  box.hidden = false;
  const btn = document.getElementById('use-local');
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    await invoke('use_local').catch((err) => {
      show(String(err), 'error');
      btn.disabled = false;
    });
  });
}).catch(() => {});

init();
