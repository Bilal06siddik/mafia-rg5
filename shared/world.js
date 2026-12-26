// One definition of the village geometry, used by BOTH the browser (drawing, collision) and the server (validation).
export const HOUSE = { W: 6, D: 6, H: 3.0, ring: 24 };
export const WALL = { T: .36, c: 2.85 };                                   // thickness, distance of its centre line
export const DOORWAY = { hingeX: -0.54, width: 1.08, height: 2.35, z: 2.84 };
export const BED = { x: -2.0, z: -1.5, w: 1.23, d: 2.31, exit: { x: -.9, z: -1.0 } };
export const FURNITURE = [                                                  // house-local boxes that block walking
  { x: BED.x, z: BED.z, w: BED.w + .05, d: BED.d + .05, h: .75, top: .39 }, // top: how high you stand on it
  { x: -.75, z: -2.25, w: .62, d: .62, h: .62 },
  { x: 1.55, z: -2.3, w: 1.57, d: .77, h: 1.4 },
  { x: 2.25, z: .1, w: .77, d: .77, h: .77 },
];
export const TABLE_R = 3.4, TABLE_TOP = .785, CHAIR_R = .3, CHAIR_TOP = .39, SEAT_R = 3.9, SEAT_COUNT = 12, WORLD_LIMIT = 43;

export function houseOrigin(i, n) { const a = (i - 1) * Math.PI * 2 / n; return { x: Math.sin(a) * HOUSE.ring, z: Math.cos(a) * HOUSE.ring, angle: a + Math.PI }; }
export function toWorld(i, n, lx, lz) { const h = houseOrigin(i, n), c = Math.cos(h.angle), s = Math.sin(h.angle); return { x: h.x + lx * c + lz * s, z: h.z - lx * s + lz * c }; }
export function toLocal(i, n, x, z) { const h = houseOrigin(i, n), c = Math.cos(h.angle), s = Math.sin(h.angle), dx = x - h.x, dz = z - h.z; return { x: dx * c - dz * s, z: dx * s + dz * c }; }
/** The well stands between two paths, never on one. */
export function wellSpot(n) { const s = Math.max(n, 4), a = (Math.floor(s * .6) + .5) * Math.PI * 2 / s; return { x: Math.sin(a) * 15, z: Math.cos(a) * 15 }; }

/** House number the point is inside of, or 0. */
export function houseAt(n, x, z) {
  if (Math.hypot(x, z) < HOUSE.ring - 5) return 0;
  for (let i = 1; i <= n; i++) { const p = toLocal(i, n, x, z); if (Math.abs(p.x) < WALL.c && Math.abs(p.z) < WALL.c) return i; }
  return 0;
}
/** How high the feet are for someone standing here: on the table, a chair or a bed, or 0 on the ground. Someone on the ground may be as close as this to a chair they sit down on. */
export function standHeight(n, x, z) {
  if (Math.hypot(x, z) < TABLE_R + .12) return TABLE_TOP;
  const a = Math.round(Math.atan2(x, z) / (Math.PI * 2 / SEAT_COUNT)) * Math.PI * 2 / SEAT_COUNT; if (Math.hypot(x - Math.sin(a) * SEAT_R, z - Math.cos(a) * SEAT_R) < CHAIR_R + .12) return CHAIR_TOP;
  const i = houseAt(n, x, z); if (!i) return 0; const l = toLocal(i, n, x, z);
  return FURNITURE.find((f) => f.top && Math.abs(l.x - f.x) < f.w / 2 + .12 && Math.abs(l.z - f.z) < f.d / 2 + .12)?.top || 0;
}
/**
 * Can someone walk from a to b? Checks walls, the doorway, closed doors, furniture and the table.
 * `doorOpen(i)` says whether a door can be walked through right now. Someone `raised` (jumping, or already standing on the table, a chair or a bed) may move onto the table and the beds.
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
