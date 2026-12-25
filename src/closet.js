// The wardrobe: a large turning preview, one tab for every kind of piece, and colours.
import { CLASSICS, CLASSIC_NAMES, CLASSIC_PARTS, COLORS, COLOR_SLOTS, ITEMS, PRESETS, SLOTS, SLOT_NAMES, nameOfLook, readLook, validLook, writeLook } from '../shared/wardrobe.js';
import { drawModel, pictureOf, poseModel, VIEWS } from './avatar.js';
import { prefetch } from './wear.js';

const box = document.querySelector('#closetPanel');
const el = (tag, cls = '', text = '') => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; if (tag === 'button') n.type = 'button'; return n; };
const SHOTS = { head: ['head'], hat: ['head'], outfit: ['body'], face: ['face'], back: ['torso', 2.75], neck: ['torso'], hand: ['body'] };
let draft = '', start = '', tab = 'looks', done = null, ui = null, posed = null, turn = -.35, drag = null, ticket = 0, thumbs = 0, raf = 0, last = 0;
export const closetOpen = () => !box.classList.contains('hidden');
const parts = () => readLook(CLASSIC_PARTS[draft] || draft);

export function openCloset(look, onWear) {
  draft = start = validLook(look) || PRESETS[0].look; done = onWear; turn = -.35; tab = 'looks'; build(); box.classList.remove('hidden'); show(); raf = requestAnimationFrame(frame); ui.wear.focus();
}
export function closeCloset() { if (!closetOpen()) return; box.classList.add('hidden'); cancelAnimationFrame(raf); ticket++; thumbs++; posed?.dispose(); posed = null; box.innerHTML = ''; ui = null; }

function build() {
  box.innerHTML = ''; const card = el('div', 'closet'), stage = el('div', 'closet-stage'), canvas = el('canvas'), title = el('strong'), pick = el('div', 'closet-pick'), tabs = el('nav', 'closet-tabs'), grid = el('div', 'closet-grid'), foot = el('div', 'closet-foot');
  stage.append(canvas, title, el('small', '', 'Drag to turn')); pick.append(tabs, grid);
  for (const [id, name] of [['looks', 'Looks'], ...SLOTS.map((s) => [s, SLOT_NAMES[s]]), ['colors', 'Colours']]) { const b = el('button', '', name); b.dataset.tab = id; b.onclick = () => { tab = id; drawTab(); }; tabs.append(b); }
  const any = el('button', 'secondary-btn', 'Random mix'), reset = el('button', 'secondary-btn', 'Reset'), cancel = el('button', 'secondary-btn', 'Cancel'), wear = el('button', 'primary-btn', 'Wear this');
  any.onclick = () => set(randomLook()); reset.onclick = () => set(start); cancel.onclick = closeCloset; wear.onclick = () => { const look = draft, f = done; closeCloset(); f?.(look); };
  foot.append(any, reset, el('span'), cancel, wear); card.append(stage, pick, foot); box.append(card); ui = { stage, canvas, title, tabs, grid, wear };
  stage.onpointerdown = (e) => { drag = { x: e.clientX, turn }; stage.setPointerCapture(e.pointerId); }; stage.onpointermove = (e) => { if (drag) turn = drag.turn + (e.clientX - drag.x) * .011; }; stage.onpointerup = stage.onpointercancel = () => { drag = null; };
  drawTab();
}
function randomLook() {
  const any = (list) => list[Math.floor(Math.random() * list.length)], ids = (s) => Object.keys(ITEMS[s]), rare = (s, chance) => (Math.random() < chance ? any(ids(s)) : 'none');
  const o = { head: any(ids('head')), hat: rare('hat', .7), outfit: any(ids('outfit')), face: rare('face', .4), back: rare('back', .35), neck: rare('neck', .3), hand: rare('hand', .3) };
  for (const [k, , palette] of COLOR_SLOTS) o[k] = Math.floor(Math.random() * COLORS[palette].length); return writeLook(o);
}
function set(look) { draft = look; show(); drawTab(true); }
async function show() {
  const mine = ++ticket; ui.title.textContent = nameOfLook(draft);
  try { const p = await poseModel(draft); if (mine !== ticket) { p.dispose(); return; } posed?.dispose(); posed = p; } catch { if (mine === ticket && ui) ui.title.textContent = 'This look did not load. Check your connection.'; }
}
function frame(now) {
  if (!closetOpen()) return; raf = requestAnimationFrame(frame); const dt = Math.min(.05, (now - last) / 1000 || 0); last = now; if (!posed) return;
  const r = ui.stage.getBoundingClientRect(), k = Math.min(2, devicePixelRatio || 1), w = Math.round(r.width * k), h = Math.round(r.height * k); if (!w || !h) return; if (ui.canvas.width !== w || ui.canvas.height !== h) { ui.canvas.width = w; ui.canvas.height = h; }
  posed.model.rotation.y = turn; posed.tick(dt); drawModel(ui.canvas, posed.model, [1.12, 5.5]);
}
/** `keep`: only the choice changed, so the pictures already on screen stay. */
function drawTab(keep = false) {
  for (const b of ui.tabs.children) b.classList.toggle('on', b.dataset.tab === tab); const g = ui.grid, now = parts();
  if (keep && tab !== 'colors') { for (const b of g.children) b.classList.toggle('on', tab === 'looks' ? b.dataset.id === draft : b.dataset.id === now[tab]); return; }
  const at = keep ? g.scrollTop : 0; g.innerHTML = ''; g.classList.toggle('colors', tab === 'colors'); const mine = ++thumbs; g.scrollTop = 0;
  if (tab === 'colors') {
    for (const [k, name, palette] of COLOR_SLOTS) { const row = el('section', 'dye'), line = el('div'); row.append(el('h4', '', name), line); COLORS[palette].forEach((c, i) => { const b = el('button', now[k] === i ? 'on' : ''); b.style.background = c; b.setAttribute('aria-label', `${name} ${i + 1}`); b.onclick = () => set(writeLook({ ...parts(), [k]: i })); line.append(b); }); g.append(row); }
    g.scrollTop = at;
    return;
  }
  const list = tab === 'looks' ? [...PRESETS.map((p) => [p.look, p.name, p.look]), ...CLASSICS.map((c) => [c, CLASSIC_NAMES[c], c])] : Object.entries(ITEMS[tab]).map(([id, name]) => [id, name, writeLook({ ...now, [tab]: id, ...(tab === 'face' || tab === 'hat' ? {} : tab === 'head' ? { hat: 'none', face: 'none' } : {}) })]);
  const jobs = []; for (const [id, name, look] of list) {
    const b = el('button', 'piece' + ((tab === 'looks' ? draft : now[tab]) === id ? ' on' : '')); b.dataset.id = id; b.append(el('span', '', name)); b.onclick = () => set(tab === 'looks' ? id : writeLook({ ...parts(), [tab]: id })); g.append(b); jobs.push([b, look]);
  }
  const [view, angle = -.35] = SHOTS[tab] || ['body'];
  (async () => { if (tab !== 'looks') await prefetch(tab); for (const [b, look] of jobs) { if (mine !== thumbs) return; try { const url = await pictureOf(look, view, 112, 128, angle); b.style.backgroundImage = `url(${url})`; } catch { /* the name is still there */ } } })();
}
