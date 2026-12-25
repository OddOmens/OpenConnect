// Shown while OpenConnect starts on this Mac (src-tauri/src/local.rs). The app opens the
// dashboard by itself once it answers; this page only reports trouble and offers a way out.
const invoke = (cmd, args) => window.__TAURI_INTERNALS__.invoke(cmd, args);

const title = document.getElementById('title');
const status = document.getElementById('status');
const spinner = document.getElementById('spinner');
const actions = document.getElementById('actions');

document.getElementById('retry').addEventListener('click', async () => {
  actions.hidden = true;
  spinner.hidden = false;
  title.textContent = 'Starting OpenConnect';
  status.textContent = 'Your data stays on this Mac.';
  status.className = 'lead';
  await invoke('local_restart').catch((e) => show(String(e)));
});
document.getElementById('server').addEventListener('click', () => {
  location.href = 'index.html?change=1';
});

function show(message) {
  title.textContent = 'OpenConnect didn’t start';
  status.textContent = message || 'Something went wrong. Show Logs in the OpenConnect menu has the details.';
  status.className = 'lead error';
  spinner.hidden = true;
  actions.hidden = false;
}

async function poll() {
  const s = await invoke('local_status').catch(() => null);
  if (s && s.state === 'error') show(s.message);
  else if (s && s.state === 'starting' && s.message) status.textContent = s.message;
  setTimeout(poll, 700);
}
poll();
