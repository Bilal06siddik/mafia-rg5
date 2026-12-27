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
    const gl = document.createElement('canvas').getContext('webgl2'); say(`3D: ${gl && !gl.isContextLost() ? gl.getParameter(gl.RENDERER) : 'NOT AVAILABLE on this machine'}`);
    await until('the game inside the app', () => $('#networkStatus').textContent === 'Ready', 60000); say('the game starts');
    $('#username').value = 'Host'; $('#createRoomBtn').click();
    const code = await until('a room', () => /^[A-Z0-9]{6}$/.exec($('#roomCodeDisplay').textContent)?.[0]); say(`hosting ${code}`);
    const p2p = window.__rg5p2p, { unpackText } = p2p;
    $('#inviteTextBtn').click(); const invite = await until('an invite text', () => $('#inviteOut').value);
    const answer = await p2p.answerInvite(await unpackText(invite)); $('#inviteIn').value = answer.text; $('#inviteAccept').click(); await join('Texty', code, await answer.opened); say('a friend joined with an invite text'); $('#inviteClose').click();
    try { const stop = new AbortController(); setTimeout(() => stop.abort(), 30000); await join('Codey', code, await p2p.dialByCode(code, stop.signal)); say('a friend joined with the room code through the public relays'); } catch (e) { say(`NOT REACHED through the public relays: ${e.message}`); }
    try {
      $('#openGameToggle').click(); let games = [], reached = 0; const stop = await p2p.findGames((g, n) => { games = g; reached = n; });
      try { await until('this game in the server finder', () => games.some((g) => g.code === code), 30000); say(`the server finder shows this game through the public relays (${reached} answer)`); } finally { stop(); $('#openGameToggle').click(); }
    } catch (e) { say(`NOT REACHED through the public relays: ${e.message}`); }
    $('#fillBotsBtn').click(); await until('bots', () => !$('#startMatchBtn').disabled); $('#startMatchBtn').click(); await until('a role', () => !$('#privateRoleCard').classList.contains('hidden')); say('the match started');
    say(`microphone support: ${typeof navigator.mediaDevices?.getUserMedia}, secure page: ${isSecureContext}`);
    if (/Windows/.test(navigator.userAgent)) { const { state } = await navigator.permissions.query({ name: 'microphone' }); if (state !== 'granted') throw new Error(`the microphone popup would show: ${state}`); say('the microphone needs no popup'); }
    await window.__TAURI_INTERNALS__.invoke('plugin:window|set_fullscreen', { label: 'main', value: true }); await wait(1500); say('full screen works');
    $('#confirmRoleBtn').click(); await wait(500);
    // Mouse lock needs a real click.
    let real = 0; const refused = []; document.addEventListener('pointerlockerror', () => refused.push('refused'));
    clicks = true; addEventListener('mousedown', (e) => { if (e.isTrusted) real++; try { $('#world canvas').requestPointerLock()?.catch?.((x) => refused.push(`${x.name}: ${x.message}`)); } catch (x) { refused.push(String(x)); } }, true);
    setTimeout(() => say(`mouse lock after 20 s: ${real} real clicks, focus: ${document.hasFocus()}, ${[...new Set(refused)].join(' / ') || 'nothing refused'}`), 20000);
    await until('the mouse lock', () => document.pointerLockElement, 30000); say(`the mouse lock works, after ${real} real clicks`);
    let moved = 0; addEventListener('mousemove', (e) => { moved += Math.abs(e.movementX) + Math.abs(e.movementY); }); await until('mouse movement', () => moved > 0, 15000); say('looking around works');
    done(true);
  } catch (e) {
    say(`failed: ${e.message}`); say(`page: ${document.readyState}, visible: ${document.visibilityState}, loading screen: ${!$('#loading')?.classList.contains('hidden')}, picture: ${Boolean($('#world canvas'))}`);
    for (const { name, responseStatus, duration } of performance.getEntriesByType('resource')) say(`  ${responseStatus} ${Math.round(duration)} ms ${name}`);
    await import(document.querySelector('script[type=module]').src).then(() => say('the page script runs'), (x) => say(`the page script fails: ${x?.stack || x}`));
    if (window.__rg5p2p) await new Promise((r) => { const c = window.__rg5p2p.startHost().connect(); c.onmessage = () => { say('the game server answers'); r(); }; setTimeout(r, 5000); }); else say('the desktop part did not load');
 done(false);
  }
})();
