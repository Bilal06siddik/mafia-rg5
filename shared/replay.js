// The nights of a match as the server records them, for the replay after it. Small whole numbers only: time in 1/20 s, places in 10 cm.
export const TICKS = 20;
const HOLD = 8, GAP = 20, MOST = 6000;                                       // a pause worth keeping, the longest wait shown, numbers in one path
/** Adds a step to `path`, a flat [t, x, z, t, x, z, ...]. A `jump` (waking up, being put to bed) is not walked. */
export function addStep(path, t, x, z, jump = false) {
  x = Math.round(x * 10); z = Math.round(z * 10); const n = path.length;
  if (n) {
    const [t0, x0, z0] = path.slice(-3); if (!jump && Math.hypot(x - x0, z - z0) < 4 || n >= MOST) return;
    if (jump) path.push(t, x0, z0); else if (t - t0 > HOLD) path.push(t - 2, x0, z0);
  }
  path.push(t, x, z);
}
/** Where a path is at time `t`, in metres, or null before it begins. */
export function placeAt(path, t) {
  if (!path?.length || t < path[0]) return null;
  let a = 0, b = path.length / 3 - 1; while (a < b) { const m = Math.ceil((a + b) / 2); if (path[m * 3] <= t) a = m; else b = m - 1; }
  const i = a * 3, j = i + 3, k = j < path.length ? (t - path[i]) / (path[j] - path[i]) : 0;
  return { x: (path[i + 1] + (k ? (path[j + 1] - path[i + 1]) * k : 0)) / 10, z: (path[i + 2] + (k ? (path[j + 2] - path[i + 2]) * k : 0)) / 10 };
}
/** The same night without the long waits in which nobody does anything. Adds `end`. */
export function tighten(night) {
  const times = [...new Set([0, ...night.marks.map((m) => m.t), ...Object.values(night.paths).flatMap((p) => p.filter((_, i) => i % 3 === 0))])].sort((a, b) => a - b), to = new Map(); let at = 0;
  times.forEach((t, i) => { at += i ? Math.min(GAP, t - times[i - 1]) : 0; to.set(t, at); });
  return { ...night, end: at + GAP, marks: night.marks.map((m) => ({ ...m, t: to.get(m.t) })), paths: Object.fromEntries(Object.entries(night.paths).map(([id, p]) => [id, p.map((v, i) => (i % 3 ? v : to.get(v)))])) };
}
