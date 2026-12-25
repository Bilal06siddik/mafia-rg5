// Draws the village at every time of day and weather on this computer's own graphics card, counts broken pixels and saves the
// pictures. Some faults only show on a real card, so run it on one after changing how things are drawn, and look at the pictures:
//   npm run build && node tools/look.mjs "C:\Program Files\Google\Chrome\Application\chrome.exe" [built folder] [picture folder]
import { spawn } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFile, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, normalize, resolve } from 'node:path';

const [exe, dist = 'dist', out = 'pictures', ...flags] = process.argv.slice(2);
if (!exe) { console.error('Give the path of Chrome, Edge or Chromium.'); process.exit(2); }
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', glb: 'model/gltf-binary', woff2: 'font/woff2' };

// Runs in the page, through the ?qa hook at the end of src/main.js.
async function drawAll() {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)); while (!window.__bw) await wait(100);
  const w = window.__bw, R = w.renderer, crowd = []; w.start(); w.freeCam(true); w.buildVillage(12);
  ['Knight', 'Barbarian', 'Mage', 'Rogue', 'Rogue_Hooded', 'Knight', 'Barbarian', 'Mage', 'Rogue', 'Rogue_Hooded', 'Knight', 'Mage'].forEach((model, i) => {
    const c = w.createCharacter(`Bot ${i}`, null, model), seat = w.seatWorld(i); c.root.position.copy(seat); c.root.rotation.y = Math.atan2(-seat.x, -seat.z); c.label.visible = false; w.scene.add(c.root); crowd.push(c);
  });
  const style = document.createElement('style'); style.textContent = '#app>*:not(#world):not(.vignette){display:none!important}'; document.head.append(style); await wait(5000);
  const square = [-3, 5.5, 13, 0, 1, 0], low = [-9, 2.2, 3, 6, 2.6, -9], high = [30, 26, 28, 0, 4, -10], day = 'DISCUSSION', evening = 'RETURN_HOME', night = 'NIGHT_ACTIONS';
  const scenes = { day: [low, day], table: [[0, 3.4, 7.6, 0, .6, 0], day], evening: [square, evening], night: [square, night], nightlow: [low, night], moon: [[14, 2, -9, -14, 14, 9], night], fog: [square, night, 'FOG'], rain: [low, day, 'RAIN'],
    storm: [square, night, 'STORM'], blackout: [square, night, 'BLACKOUT'], high: [high, day], highnight: [high, night], room: [[1, 2, -21.4, -1.5, 1, -25.8], night] };
  const gl = R.getContext(), card = gl.getExtension('WEBGL_debug_renderer_info'), result = { card: gl.getParameter(card ? card.UNMASKED_RENDERER_WEBGL : gl.RENDERER), smoothing: w.post.picture.samples, broken: {} };
  for (const [name, [c, phase, weather = 'CLEAR']] of Object.entries(scenes)) {
    w.localCharacter.body.visible = false; w.player.position.set(c[0], 0, c[2]); w.camera.position.set(c[0], c[1], c[2]); w.camera.lookAt(c[3], c[4], c[5]);
    for (const end = performance.now() + 1200; performance.now() < end;) { for (const x of crowd) x.update(.016, { speed: 0, mode: 'sit' }); w.look(phase, weather); await new Promise((r) => requestAnimationFrame(r)); }
    w.post.render(); const image = R.domElement.toDataURL('image/jpeg', .9), P = w.post.picture, px = new Uint16Array(P.width * P.height * 4); R.readRenderTargetPixels(P, 0, 0, P.width, P.height, px);
    let broken = 0; for (let i = 0; i < px.length; i += 4) if ([px[i], px[i + 1], px[i + 2]].some((v) => (v & 0x7c00) === 0x7c00)) broken++; // not a number, or endless
    result.broken[name] = broken; await fetch(`/__picture?${name}`, { method: 'POST', body: image });
  }
  await fetch('/__done', { method: 'POST', body: JSON.stringify(result) });
}

mkdirSync(out, { recursive: true }); let finish; const finished = new Promise((r) => { finish = r; }), root = resolve(dist);
const web = createServer((req, res) => {
  if (req.method === 'POST') {
    let body = ''; req.on('data', (d) => { body += d; }).on('end', () => { res.end(); if (req.url === '/__done') finish(JSON.parse(body)); else writeFileSync(join(out, `${req.url.split('?')[1].replace(/\W/g, '')}.jpg`), Buffer.from(body.split(',')[1], 'base64')); }); return;
  }
  const path = decodeURIComponent(req.url.split('?')[0]), file = normalize(join(root, path === '/' ? 'index.html' : path)); if (!file.startsWith(root)) { res.writeHead(404).end(); return; }
  readFile(file, (e, data) => { if (e) { res.writeHead(404).end(); return; } res.writeHead(200, { 'content-type': TYPES[file.split('.').pop()] || 'application/octet-stream', 'cache-control': 'no-store' }).end(path === '/' ? data.toString().replace('</body>', `<script>(${drawAll})()</script></body>`) : data); });
}).listen(0, '127.0.0.1', () => {
  // A throwaway profile, and no pausing when another window covers this one.
  const profile = mkdtempSync(join(tmpdir(), 'rg5-look-')), browser = spawn(exe, [`--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--window-size=1600,900', '--mute-audio', '--disable-features=CalculateNativeWinOcclusion', '--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', ...flags, `--app=http://127.0.0.1:${web.address().port}/?qa`], { stdio: 'ignore' });
  Promise.race([finished, new Promise((r) => setTimeout(r, 120000))]).then((result) => {
    browser.kill(); const bad = result && Object.entries(result.broken).filter(([, n]) => n); console.log(result ? JSON.stringify(result) : 'The page did not finish in 2 minutes.');
    if (result) console.log(bad.length ? `BROKEN PIXELS in: ${bad.map(([k, n]) => `${k} (${n})`).join(', ')}` : `No broken pixels. Now look at the pictures in ${resolve(out)}.`);
    setTimeout(() => { try { rmSync(profile, { recursive: true, force: true }); } catch { /* the browser still holds it */ } process.exit(result && !bad.length ? 0 : 1); }, 1500);
  });
});
