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

  // A new game (src-tauri/src/game.rs downloads it) only needs the page to load again. Untouched, that happens by itself.
  const start = async () => { await invoke('use_new_game'); location.reload(); };
  const offer = (version) => {
    if (!version) return; if (idle() && !touched) return start();
    $('updateText').textContent = `Version ${version} is ready.`; $('updateBtn').textContent = 'Update now'; $('updateBtn').onclick = start; $('updateBtn').classList.remove('hidden'); $('updateNote').classList.remove('hidden');
  };
  await listen('game-ready', (e) => offer(e.payload)); offer(await invoke('new_game'));

  // A new app around the game is rare. It needs the installer.
  const update = await check().catch((e) => console.warn(`no update: ${e}`)); if (!update) return;
  try {
    $('updateText').textContent = `Downloading version ${update.version}…`; $('updateNote').classList.remove('hidden');
    await update.download(); $('updateText').textContent = `Version ${update.version} is ready.`; $('updateBtn').textContent = 'Restart now'; $('updateBtn').classList.remove('hidden');
    $('updateBtn').onclick = async () => { $('updateBtn').disabled = true; $('updateText').textContent = 'Updating…'; try { await update.install(); await relaunch(); } catch (e) { $('updateText').textContent = `The update did not work: ${e}`; } };
  } catch (e) { console.warn(`the update did not arrive: ${e}`); $('updateNote').classList.add('hidden'); }
}
