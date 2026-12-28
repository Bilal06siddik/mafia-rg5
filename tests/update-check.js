// Runs inside the real desktop app for tests/update-check.mjs: reports which game the window ends up with, and after how many page loads.
const errors = []; for (const kind of ['error', 'unhandledrejection']) addEventListener(kind, (e) => errors.push(e.message || e.reason));
// The machines that run this have no graphics card, and drawing the village would take all their time.
const draw = requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => setTimeout(() => draw(f), 1000);
if (window === window.top) sessionStorage.setItem('check.every', 1000); // look again after a second, not after two minutes
if (window === window.top) addEventListener('load', async () => {
  const loads = Number(sessionStorage.getItem('check.loads') || 0) + 1; sessionStorage.setItem('check.loads', loads);
  const game = document.querySelector('meta[name=game]')?.content || 'built-in', wait = (ms) => new Promise((r) => setTimeout(r, ms)), ready = () => document.querySelector('#networkStatus').textContent !== 'Connecting…';
  for (let i = 0; i < 40 && !ready(); i++) await wait(250);
  if (game === 'built-in') await wait(8000); // time for an update to arrive, which loads the page again
  window.__TAURI_INTERNALS__.invoke('check_done', { ok: true, log: `game: ${game}, page loads: ${loads}, script ran: ${ready()}, offer: ${document.querySelector('#updateNote').classList.contains('hidden') ? 'none' : document.querySelector('#updateText').textContent}, status: ${document.querySelector('#networkStatus').textContent}, waiting: ${await window.__TAURI_INTERNALS__.invoke('new_game')}, errors: ${errors.join(' / ') || 'none'}` });
});
