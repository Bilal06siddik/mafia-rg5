// The parts of the desktop app that are about its window: full screen, closing, and updates.
import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { relaunch } from '@tauri-apps/plugin-process';
import { check } from '@tauri-apps/plugin-updater';

const $ = (id) => document.getElementById(id);
let touched = false; for (const kind of ['pointerdown', 'keydown']) addEventListener(kind, () => { touched = true; }, { capture: true, once: true });

export async function setUpWindow({ friends, idle }) {
  const win = getCurrentWindow();
  addEventListener('contextmenu', (e) => { if (!/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) e.preventDefault(); });
  addEventListener('keydown', async (e) => {
    if (e.key === 'F11') { e.preventDefault(); win.setFullscreen(!(await win.isFullscreen())); }
    else if (e.key === 'F5' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'r')) e.preventDefault(); // a reload would end a match hosted here
  }, true);
  win.onCloseRequested((event) => {
    if (!friends()) return; event.preventDefault(); if (document.pointerLockElement) document.exitPointerLock();
    $('closeText').textContent = `The match runs on this computer. ${friends() === 1 ? '1 friend is' : `${friends()} friends are`} connected and will be disconnected.`; $('closePanel').classList.remove('hidden');
  });
  $('closeStay').addEventListener('click', () => $('closePanel').classList.add('hidden'));
  $('closeLeave').addEventListener('click', () => win.destroy());

  // ---- Updates. The app looks by itself at the start, the game every 15 minutes (src-tauri/src/game.rs), and the button does both now.
  const button = $('updateBtn'), bar = $('updateBar'), again = $('checkUpdatesBtn'), mb = (bytes) => (bytes / 1e6).toFixed(1);
  const say = (text, label = '', press = null) => { $('updateText').textContent = text; bar.classList.add('hidden'); button.textContent = label; button.onclick = press; button.disabled = false; button.classList.toggle('hidden', !label); $('updateNote').classList.toggle('hidden', !text); };
  let shown = '';
  const progress = (version, got, total) => {
    const now = `${version} ${total ? Math.floor(got / total * 100) : ''}`; if (now === shown && !bar.classList.contains('hidden')) return; shown = now; // a download arrives in thousands of pieces
    say(total ? `Downloading version ${version}: ${Math.floor(got / total * 100)}% (${mb(got)} of ${mb(total)} MB)` : `Downloading version ${version}…`);
    if (total) { bar.max = total; bar.value = got; } else bar.removeAttribute('value'); bar.classList.remove('hidden');
  };
  $('versionText').textContent = `Version ${__VERSION__}`; $('versionText').classList.remove('hidden');

  // A new game only needs the page to load again. Untouched, that happens by itself.
  const start = async () => { await invoke('use_new_game'); location.reload(); };
  let asking = false; // the player pressed the button and waits for an answer
  const offer = (version) => { if (!version) return; if (idle() && !touched) return start(); say(`Version ${version} is ready.`, 'Update now', start); };
  await listen('game-progress', ({ payload: p }) => progress(p.version, p.got, p.total));
  await listen('game-failed', () => { if (!asking) say(''); });
  await listen('game-ready', (e) => offer(e.payload)); offer(await invoke('new_game'));

  // A new app around the game is rare. It needs the installer. Returns whether there is one.
  let app = null, ready = false;
  const install = async () => { say('Updating. The game opens again by itself.'); try { await app.install(); await relaunch(); } catch (e) { say(`The update did not work: ${e}`, 'Try again', install); } };
  const lookForApp = async () => {
    app ??= await check({ timeout: 30000 }); if (!app) return false;
    if (!ready) {
      let got = 0, total = 0, late, stop; const stalled = new Promise((_, no) => { stop = () => no(new Error('the download stopped')); }), alive = () => { clearTimeout(late); late = setTimeout(stop, 30000); };
      progress(app.version, 0, 0); alive();
      try { await Promise.race([stalled, app.download(({ event, data }) => { if (event === 'Started') total = data.contentLength || 0; else if (event === 'Progress') { alive(); got += data.chunkLength; progress(app.version, got, total); } })]); } finally { clearTimeout(late); }
      ready = true;
    }
    say(`Version ${app.version} is ready.`, 'Restart now', install); return true;
  };
  const look = async (asked) => {
    again.disabled = true; asking = asked; if (asked) say('Looking for updates…');
    try {
      if (await lookForApp() || !asked) return;
      const version = await invoke('look_for_game'); if (version) offer(version); else say('You have the latest version.');
    } catch (e) { console.warn(`no update: ${e}`); if (asked) say('The update did not arrive. Check your internet connection and try again.'); else if (app) say(''); } finally { again.disabled = asking = false; }
  };
  again.addEventListener('click', () => look(true)); again.classList.remove('hidden');
  look(false);
}
