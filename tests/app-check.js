// Runs inside the real desktop app when it is built with `--features check` (see .github/workflows/desktop.yml). It plays through
// hosting and joining with this computer's own web view, then closes the app with the result.
(async () => {
  if (window !== window.top) return;
  const lines = [], say = (text) => lines.push(text), wait = (ms) => new Promise((r) => setTimeout(r, ms)), $ = (q) => document.querySelector(q);
  const until = async (what, f, ms = 40000) => { const end = Date.now() + ms; for (;;) { let v; try { v = await f(); } catch { v = null; } if (v) return v; if (Date.now() > end) throw new Error(`timed out: ${what} | menu: ${$('#networkStatus')?.textContent} ${$('#connectionHint')?.textContent}`); await wait(200); } };
  const done = (ok) => window.__TAURI_INTERNALS__.invoke('check_done', { ok, log: `${lines.join('\n')}\n${ok ? 'CHECK OK' : 'CHECK FAILED'}` });
  addEventListener('error', (e) => say(`page error: ${e.message}`)); addEventListener('unhandledrejection', (e) => say(`unhandled: ${e.reason}`));
  document.addEventListener('securitypolicyviolation', (e) => say(`blocked by the content policy: ${e.violatedDirective} ${e.blockedURI}`));
  const warn = console.warn; console.warn = (...a) => { say(`warning: ${a.join(' ').slice(0, 300)}`); warn(...a); };
  // A friend that speaks the game's protocol by hand over a direct connection made with `reach`.
  const join = async (name, code, channel) => {
    let mine = false; channel.onmessage = ({ data }) => { if (data[0] === '0') channel.send('40'); else if (data.startsWith('40')) channel.send(`421${JSON.stringify(['joinRoom', { name, code, resumeToken: `app-check-token-${name}-0000000000` }])}`); else if (data === '2') channel.send('3'); else if (data.startsWith('431')) mine = JSON.parse(data.slice(3))[0]; };
    await until(`${name} joins`, () => mine); if (!mine.ok) throw new Error(mine.error); await until(`${name} in the lobby`, () => $('#lobbyPlayers').textContent.includes(name)); // the connection stays open, so the friend plays along
  };
  // The workflow clicks the screen all the time (needed for the mouse lock at the end). Until then real clicks must not press buttons.
  let clicks = false; for (const kind of ['mousedown', 'mouseup', 'click', 'pointerdown', 'pointerup']) addEventListener(kind, (e) => { if (e.isTrusted && !clicks) { e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  try {
    say(navigator.userAgent);
    const gl = document.createElement('canvas').getContext('webgl2'); say(`3D: ${gl ? gl.getParameter(gl.RENDERER) : 'not available on this machine'}`);
    await until('the game inside the app', () => $('#networkStatus').textContent === 'Ready', 60000); say('the game starts');
    $('#username').value = 'Host'; $('#createRoomBtn').click();
    const code = await until('a room', () => /^[A-Z0-9]{6}$/.exec($('#roomCodeDisplay').textContent)?.[0]); say(`hosting ${code}`);
    const p2p = window.__rg5p2p, { unpackText } = p2p;
    $('#inviteTextBtn').click(); const invite = await until('an invite text', () => $('#inviteOut').value);
    const answer = await p2p.answerInvite(await unpackText(invite)); $('#inviteIn').value = answer.text; $('#inviteAccept').click(); await join('Texty', code, await answer.opened); say('a friend joined with an invite text'); $('#inviteClose').click();
    try { const stop = new AbortController(); setTimeout(() => stop.abort(), 30000); await join('Codey', code, await p2p.dialByCode(code, stop.signal)); say('a friend joined with the room code through the public relays'); } catch (e) { say(`NOT REACHED through the public relays: ${e.message}`); }
    $('#fillBotsBtn').click(); await until('bots', () => !$('#startMatchBtn').disabled); $('#startMatchBtn').click(); await until('a role', () => !$('#privateRoleCard').classList.contains('hidden')); say('the match started');
    await window.__TAURI_INTERNALS__.invoke('plugin:window|set_fullscreen', { label: 'main', value: true }); await wait(1500); say('full screen works');
    $('#confirmRoleBtn').click(); await wait(500);
    // Mouse lock needs a real click.
    clicks = true; addEventListener('mousedown', () => $('#world canvas').requestPointerLock(), true);
    await until('the mouse lock', () => document.pointerLockElement, 30000); say('the mouse lock works');
    let moved = 0; addEventListener('mousemove', (e) => { moved += Math.abs(e.movementX) + Math.abs(e.movementY); }); await until('mouse movement', () => moved > 0, 15000); say('looking around works');
    done(true);
  } catch (e) {
    say(`failed: ${e.message}`); say(`page: ${document.readyState}, visible: ${document.visibilityState}, loading screen: ${!$('#loading')?.classList.contains('hidden')}, picture: ${Boolean($('#world canvas'))}`);
    for (const { name, responseStatus, duration } of performance.getEntriesByType('resource')) say(`  ${responseStatus} ${Math.round(duration)} ms ${name}`);
    await import(document.querySelector('script[type=module]').src).then(() => say('the page script runs'), (x) => say(`the page script fails: ${x?.stack || x}`));
    await new Promise((r) => { try { const w = new Worker(performance.getEntriesByType('resource').find((x) => /host\.worker/.test(x.name))?.name || '/none.js', { type: 'module' }); w.onerror = (x) => { say(`worker error: ${x.message}`); r(); }; const c = new MessageChannel(); c.port1.onmessage = () => { say('the worker answers'); r(); }; w.postMessage(null, [c.port2]); setTimeout(r, 5000); } catch (x) { say(`no worker: ${x}`); r(); } });
 done(false);
  }
})();
