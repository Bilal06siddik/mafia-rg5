// One definition of the village geometry, used by BOTH the browser (drawing, collision) and the server (validation).
export const HOUSE = { W: 6, D: 6, H: 3.0, ring: 24 };
export const WALL = { T: .36, c: 2.85 };                                   // thickness, distance of its centre line
export const DOORWAY = { hingeX: -0.54, width: 1.08, height: 2.35, z: 2.84 };
export const BED = { x: -2.0, z: -1.5, w: 1.23, d: 2.31, exit: { x: -.9, z: -1.0 } };
export const PORCH_STEP = { x: 0, z: HOUSE.D / 2 + .46, w: 1.44, d: .62, top: .16 };
export const FURNITURE = [                                                  // house-local boxes that block walking
  { x: BED.x, z: BED.z, w: BED.w + .05, d: BED.d + .05, h: .75, top: .39 }, // top: how high you stand on it
  { x: -.75, z: -2.25, w: .62, d: .62, h: .62 },
  { x: 1.55, z: -2.3, w: 1.57, d: .77, h: 1.4 },
  { x: 2.25, z: .1, w: .77, d: .77, h: .77 },
];
export const TABLE_R = 3.4, TABLE_TOP = .785, CHAIR_R = .3, CHAIR_TOP = .39, SEAT_R = 3.9, SEAT_COUNT = 12, WELL_R = 1.1, WELL_TOP = .82, WORLD_LIMIT = 43;

export function seatCountFor(n) { return Math.max(1, Math.min(SEAT_COUNT, (n | 0) || 6)); }
export function seatSpot(i, count) {
  const c = seatCountFor(count), a = i * Math.PI * 2 / c, x = Math.sin(a) * SEAT_R, z = Math.cos(a) * SEAT_R;
  return { x, z, a, yaw: a, exit: { x: x + Math.cos(a) * .95, z: z - Math.sin(a) * .95 } };
}
export function houseOrigin(i, n) { const a = (i - 1) * Math.PI * 2 / n; return { x: Math.sin(a) * HOUSE.ring, z: Math.cos(a) * HOUSE.ring, angle: a + Math.PI }; }
export function toWorld(i, n, lx, lz) { const h = houseOrigin(i, n), c = Math.cos(h.angle), s = Math.sin(h.angle); return { x: h.x + lx * c + lz * s, z: h.z - lx * s + lz * c }; }
export function toLocal(i, n, x, z) { const h = houseOrigin(i, n), c = Math.cos(h.angle), s = Math.sin(h.angle), dx = x - h.x, dz = z - h.z; return { x: dx * c - dz * s, z: dx * s + dz * c }; }
/** The well stands between two paths, never on one. */
export function wellSpot(n) { const s = Math.max(n, 4), a = (Math.floor(s * .6) + .5) * Math.PI * 2 / s; return { x: Math.sin(a) * 15, z: Math.cos(a) * 15 }; }

/** The gramophone and the trampoline stand between two paths, behind the noticeboard and next to it. Only in the lobby and after a match. */
export function gramophoneSpot(n) { const a = Math.PI / Math.max(n, 4); return { x: Math.sin(a) * 13.4, z: Math.cos(a) * 13.4, a }; }
export const TRAMPOLINE = { r: 1.35, top: .12 };
export function trampolineSpot(n) { const a = 3 * Math.PI / Math.max(n, 4); return { x: Math.sin(a) * 14.3, z: Math.cos(a) * 14.3 }; }

// Benches, carts, woodpiles, barrels, etc. placed around the village ring (shared between client drawing/collision and server validation).
const GREEN = [
  ['bench', { w: 1.7, d: .65, h: .95, top: .46, surface: 'HOLLOW_WOOD' }],
  ['flowerbed', null],
  ['cart', { w: 1.3, d: 2.3, h: .95, z: .4, top: .72, surface: 'HOLLOW_WOOD' }],
  ['bush', { r: .5, h: .7 }],
  ['woodpile', { w: 1.7, d: .95, h: .8, top: .68, surface: 'HOLLOW_WOOD' }],
  ['signpost', { r: .16, h: 2 }],
  ['barrels', { w: 1.4, d: .7, h: .8, top: .76, surface: 'HOLLOW_WOOD' }],
  ['fence', { w: 2.4, d: .16, h: .9 }],
];
const propCache = new Map();
/** Deterministic village props for `n` houses: both visual placements and jumpable tops. */
export function villageProps(n) {
  const count = Math.max(1, Math.min(12, n | 0));
  if (propCache.has(count)) return propCache.get(count);
  const well = wellSpot(count), list = [];
  let k = 0;
  for (let i = 0; i < 24; i++) {
    const a = (i + .5) * Math.PI / 12, r = i % 2 ? 17.6 : 20.6, x = Math.sin(a) * r, z = Math.cos(a) * r;
    if (Math.hypot(x - well.x, z - well.z) < 3.4) continue;
    let near = false;
    for (let h = 1; h <= count; h++) { const l = toLocal(h, count, x, z); if ((Math.abs(l.x) < 5 && Math.abs(l.z) < 4.9) || (Math.abs(l.x) < 2.7 && l.z > 0)) { near = true; break; } }
    if (near) continue;
    const [name, c] = GREEN[k++ % GREEN.length], ry = a + Math.PI + (name === 'cart' ? .7 : name === 'signpost' ? 1.2 : 0);
    const cx = c && !c.r ? x + Math.sin(ry) * (c.z || 0) : x, cz = c && !c.r ? z + Math.cos(ry) * (c.z || 0) : z;
    list.push({ name, x, z, ry, collider: c ? { ...c, x: cx, z: cz, angle: ry } : null });
  }
  propCache.set(count, list);
  return list;
}

/** House number the point is inside of, or 0. */
export function houseAt(n, x, z) {
  if (Math.hypot(x, z) < HOUSE.ring - 5) return 0;
  for (let i = 1; i <= n; i++) { const p = toLocal(i, n, x, z); if (Math.abs(p.x) < WALL.c && Math.abs(p.z) < WALL.c) return i; }
  return 0;
}
function onRotated(x, z, b, pad = .12) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle), dx = x - b.x, dz = z - b.z;
  return Math.abs(dx * c - dz * s) < b.w / 2 + pad && Math.abs(dx * s + dz * c) < b.d / 2 + pad;
}
/** Top height and surface of any standable object here: table, chairs, beds, benches, barrels, crates, carts, porch steps, or the well rim. */
export function standInfo(n, x, z) {
  const r = Math.hypot(x, z);
  if (r < TABLE_R + .12) return { top: TABLE_TOP, surface: 'WOOD' };
  const seats = seatCountFor(n);
  const a = Math.round(Math.atan2(x, z) / (Math.PI * 2 / seats)) * Math.PI * 2 / seats;
  if (Math.hypot(x - Math.sin(a) * SEAT_R, z - Math.cos(a) * SEAT_R) < CHAIR_R + .12) return { top: CHAIR_TOP, surface: 'WOOD' };
  const i = houseAt(n, x, z);
  if (i) {
    const l = toLocal(i, n, x, z);
    const f = FURNITURE.find((u) => u.top && Math.abs(l.x - u.x) < u.w / 2 + .12 && Math.abs(l.z - u.z) < u.d / 2 + .12);
    return f ? { top: f.top, surface: 'WOOD' } : { top: 0, surface: null };
  }
  const w = wellSpot(n);
  if (Math.hypot(x - w.x, z - w.z) < WELL_R + .12) return { top: WELL_TOP, surface: 'STONE_RIM' };
  if (r > HOUSE.ring - 6.5 && r < HOUSE.ring + 5.5) {
    for (let h = 1; h <= n; h++) {
      const l = toLocal(h, n, x, z);
      if (Math.abs(l.x - PORCH_STEP.x) < PORCH_STEP.w / 2 + .08 && Math.abs(l.z - PORCH_STEP.z) < PORCH_STEP.d / 2 + .08) return { top: PORCH_STEP.top, surface: 'STONE_RIM' };
      const sx = h % 2 ? 2.55 : -2.5, sz = HOUSE.D / 2 + .58;
      if (Math.hypot(l.x - sx, l.z - sz) < .42 + .12) return { top: .68, surface: 'HOLLOW_WOOD' };
    }
  }
  if (r > 14 && r < 24) {
    for (const p of villageProps(n)) {
      const c = p.collider;
      if (c?.top && onRotated(x, z, c, .12)) return { top: c.top, surface: c.surface || 'HOLLOW_WOOD' };
    }
  }
  return { top: 0, surface: null };
}
/** How high the feet are for someone standing here: on the table, a chair, a bed, a prop or the well rim, or 0 on the ground. */
export function standHeight(n, x, z) { return standInfo(n, x, z).top; }
/**
 * Can someone walk from a to b? Checks walls, the doorway, closed doors, furniture and the table.
 * `doorOpen(i)` says whether a door can be walked through right now. Someone `raised` (jumping, or already standing on a standable surface) may move onto the table, beds and standable props.
 */
export function canWalk(n, doorOpen, a, b, raised = false) {
  const d = Math.hypot(b.x - a.x, b.z - a.z), steps = Math.max(1, Math.ceil(d / .12));
  let was = houseAt(n, a.x, a.z), prev = a;
  for (let k = 1; k <= steps; k++) {
    const p = { x: a.x + (b.x - a.x) * k / steps, z: a.z + (b.z - a.z) * k / steps }, now = houseAt(n, p.x, p.z);
    if (now !== was) {
      const i = now || was, l = toLocal(i, n, (p.x + prev.x) / 2, (p.z + prev.z) / 2);
      if (l.z < 2.5 || Math.abs(l.x) > DOORWAY.width / 2 + .06) return { ok: false, reason: 'wall' };
      if (!doorOpen(i)) return { ok: false, reason: 'door' };
    }
    was = now; prev = p;
  }
  if (was) {
    const l = toLocal(was, n, b.x, b.z), o = toLocal(was, n, a.x, a.z), hit = (q, f) => Math.abs(q.x - f.x) < f.w / 2 - .06 && Math.abs(q.z - f.z) < f.d / 2 - .06;
    for (const f of FURNITURE) if (!(raised && f.top) && hit(l, f) && !hit(o, f)) return { ok: false, reason: 'furniture' };
  } else if (!raised && Math.hypot(b.x, b.z) < TABLE_R - .3 && Math.hypot(a.x, a.z) >= TABLE_R - .3) return { ok: false, reason: 'table' };
  return { ok: true };
}
