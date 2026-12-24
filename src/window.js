// The parts of the desktop app that are about its window: full screen, closing, and updates.
import { getCurrentWindow } from '@tauri-apps/api/window';
import { relaunch } from '@tauri-apps/plugin-process';
import { check } from '@tauri-apps/plugin-updater';

const $ = (id) => document.getElementById(id);

export async function setUpWindow({ friends }) {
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

  try {
    const update = await check(); if (!update) return;
    $('updateText').textContent = `Downloading version ${update.version}…`; $('updateNote').classList.remove('hidden');
    await update.download(); $('updateText').textContent = `Version ${update.version} is ready.`; $('updateBtn').classList.remove('hidden');
    $('updateBtn').addEventListener('click', async () => { $('updateBtn').disabled = true; $('updateText').textContent = 'Updating…'; try { await update.install(); await relaunch(); } catch (e) { $('updateText').textContent = `The update did not work: ${e}`; } });
  } catch (e) { console.warn(`no update: ${e}`); $('updateNote').classList.add('hidden'); }
}
