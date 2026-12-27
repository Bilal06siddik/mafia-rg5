// Runs inside the real desktop app: presses "Check for updates" twice (nothing new, then something new), watches the bar, and takes
// the update. A new game loads the page again, which reports back. A new app closes this one, and app-update-check.mjs sees the rest.
// The machines that run this have no graphics card, and drawing the village would take all their time.
const draw = requestAnimationFrame.bind(window); window.requestAnimationFrame = (f) => setTimeout(() => draw(f), 1000);
if (window === window.top) addEventListener('load', async () => {
  const $ = (id) => document.getElementById(id), lines = JSON.parse(sessionStorage.getItem('check.lines') || '[]'), say = (text) => { lines.push(`[${(performance.now() / 1000).toFixed(1)}s] ${text}`); sessionStorage.setItem('check.lines', JSON.stringify(lines)); };
  const until = async (what, f) => { for (const end = Date.now() + 60000; !f();) { if (Date.now() > end) throw new Error(`timed out: ${what} | note: ${$('updateText').textContent}`); await new Promise((r) => setTimeout(r, 20)); } };
  const done = (ok) => window.__TAURI_INTERNALS__.invoke('check_done', { ok, log: `${lines.join('\n')}\n${ok ? 'BUTTON OK' : 'BUTTON FAILED'}` });
  const press = async () => { await until('the button', () => !$('checkUpdatesBtn').disabled && !$('checkUpdatesBtn').classList.contains('hidden')); dispatchEvent(new Event('pointerdown')); /* a touched page does not load itself again */ $('checkUpdatesBtn').click(); };
  // While the village loads, a slow machine can freeze the page for seconds. A download that starts then is over before the page can show it.
  let beat = performance.now(), calm = beat, frozen = 0; setInterval(() => { const now = performance.now(), gap = now - beat; beat = now; frozen = Math.max(frozen, gap); if (gap > 400) calm = now; }, 20);
  const settled = async () => { for (const end = Date.now() + 20000; performance.now() - calm < 2000 && Date.now() < end;) await new Promise((r) => setTimeout(r, 20)); say(`the page has loaded, longest freeze so far: ${Math.round(frozen)} ms`); frozen = 0; };
  addEventListener('error', (e) => say(`page error: ${e.message}`)); addEventListener('unhandledrejection', (e) => say(`unhandled: ${e.reason}`));
  const warn = console.warn; console.warn = (...a) => { say(`warning: ${a.join(' ').slice(0, 300)}`); warn(...a); };
  try {
    const game = document.querySelector('meta[name=game]')?.content; if (game) { say(`now playing ${game}`); return done(true); }
    await until('the game', () => $('networkStatus').textContent === 'Ready'); say(`${$('versionText').textContent}, first press`);
    await press(); await until('no news', () => $('updateText').textContent === 'You have the latest version.'); say($('updateText').textContent);
    await settled(); const seen = new Set(); await press();
    await until('the update', () => { if (!$('updateBar').classList.contains('hidden') && $('updateBar').value) seen.add($('updateText').textContent); return !$('updateBtn').classList.contains('hidden'); });
    say([...seen].join('\n')); say(`${$('updateText').textContent} [${$('updateBtn').textContent}]`); if (seen.size < 5) throw new Error(`the bar did not move; longest freeze during the download: ${Math.round(frozen)} ms`);
    $('updateBtn').click(); await until('the new version', () => false);
  } catch (e) { say(`failed: ${e.message}`); done(false); }
});
