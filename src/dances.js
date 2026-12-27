// Original procedural dance emotes for the KayKit rig (T-pose rest, character faces +Z, its left is +X).
// Each dance is a function of time returning model-space rotation offsets per bone; they are baked into
// looping AnimationClips so the AnimationMixer can cross-fade them like any authored animation.
import * as THREE from 'three';

const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
const D2R = Math.PI / 180;
const q = (axis, deg) => new THREE.Quaternion().setFromAxisAngle(axis, deg * D2R);
const mul = (...qs) => qs.reduce((a, b) => a.multiply(b), new THREE.Quaternion());
const TAU = Math.PI * 2;
const ease = (x) => x * x * (3 - 2 * x);

// Arm helper: start from the T-pose, drop the arm by `down` degrees, then swing forward/back and across.
// side = +1 left arm (+X), -1 right arm (-X).
function arm(side, down, forward = 0, across = 0, twist = 0) {
  return mul(q(Y, side * across), q(X, -forward), q(Z, -side * down), q(X, twist));
}
function elbow(side, bend) { return q(Y, -side * bend); } // bend forearm toward the front (+Z)

const DANCES = {
  // Swinging both straight arms side to side, one in front of the hips and one behind, hips countering.
  FLOSS: { period: 0.9, pose(t) {
    const p = t / 0.9 * TAU, sw = Math.sin(p), fb = Math.sign(Math.cos(p * 2)) * ease(Math.abs(Math.cos(p * 2)));
    return {
      hips: q(Z, -sw * 12), chest: q(Z, sw * 8),
      upperarml: arm(1, 62 - sw * 42, 40 * fb), upperarmr: arm(-1, 62 + sw * 42, -40 * fb),
      head: q(Z, -sw * 5), hipsY: -0.012 * Math.abs(Math.sin(p * 2)),
    };
  } },
  // Bouncy shoulder-and-hip wiggle with bent arms pumping.
  WIGGLE: { period: 0.6, pose(t) {
    const p = t / 0.6 * TAU, s = Math.sin(p);
    return {
      hips: q(Y, s * 26), chest: q(Y, -s * 30), spine: q(Z, s * 6),
      upperarml: arm(1, 50, 45 + s * 30), lowerarml: elbow(1, 95 + s * 25),
      upperarmr: arm(-1, 50, 45 - s * 30), lowerarmr: elbow(-1, 95 - s * 25),
      head: q(Z, -s * 8), hipsY: -0.03 * (0.5 + 0.5 * Math.cos(p * 2)),
      upperlegl: q(X, -12 * Math.max(0, s)), lowerlegl: q(X, 22 * Math.max(0, s)),
      upperlegr: q(X, -12 * Math.max(0, -s)), lowerlegr: q(X, 22 * Math.max(0, -s)),
    };
  } },
  // Stiff, stepped robot moves: arms snap between poses, head ticks.
  ROBOT: { period: 2.0, pose(t) {
    const step = Math.floor(t / 0.25) % 8, k = ease(Math.min(1, (t % 0.25) / 0.08));
    const L = [[0, 90], [40, 90], [40, 0], [0, 90], [-30, 90], [0, 90], [70, 20], [0, 90]];
    const R = [[0, 90], [0, 90], [40, 90], [40, 0], [0, 90], [-30, 90], [0, 90], [70, 20]];
    const prev = (step + 7) % 8, lerp = (a, b) => a + (b - a) * k;
    const lf = lerp(L[prev][0], L[step][0]), le = lerp(L[prev][1], L[step][1]);
    const rf = lerp(R[prev][0], R[step][0]), re = lerp(R[prev][1], R[step][1]);
    const head = [0, 30, 30, 0, -30, -30, 0, 0];
    return {
      upperarml: arm(1, 80, lf), lowerarml: elbow(1, le), upperarmr: arm(-1, 80, rf), lowerarmr: elbow(-1, re),
      head: q(Y, lerp(head[prev], head[step])), chest: q(Y, lerp(head[prev], head[step]) * 0.3), hipsY: -0.01 * (step % 2),
    };
  } },
  // Disco point: right arm points up to the sky then down across the body, left hand on the hip.
  DISCO: { period: 1.0, pose(t) {
    const p = t / 1.0, up = p < 0.5 ? ease(p * 2) : ease((1 - p) * 2), s = Math.sin(p * TAU);
    return {
      hips: q(Z, s * 10), chest: q(Z, -s * 6),
      upperarmr: arm(-1, -40 + up * 125, 20, -25 + up * 45), lowerarmr: elbow(-1, 5),
      upperarml: arm(1, 70, -15), lowerarml: elbow(1, 110),
      head: mul(q(Z, -s * 6), q(X, -12 * (1 - up))), hipsY: -0.02 * Math.abs(s),
      upperlegl: q(X, -10 * Math.max(0, s)), lowerlegl: q(X, 18 * Math.max(0, s)),
    };
  } },
  // Jumping crowd-hype: both arms pump to the sky with a bounce.
  HYPE: { period: 0.86, pose(t) {
    const p = t / 0.86 * TAU, up = 0.5 + 0.5 * Math.sin(p), s = Math.sin(p / 2 * 2);
    return {
      upperarml: arm(1, -30 - up * 45, 15), lowerarml: elbow(1, 35 - up * 30), upperarmr: arm(-1, -30 - up * 45, 15), lowerarmr: elbow(-1, 35 - up * 30),
      chest: q(Z, s * 5), hips: q(Z, -s * 5), head: q(X, -10 * up), hipsY: 0.06 * up - 0.03,
      upperlegl: q(X, -14 * (1 - up)), lowerlegl: q(X, 24 * (1 - up)), upperlegr: q(X, -14 * (1 - up)), lowerlegr: q(X, 24 * (1 - up)),
    };
  } },
  // The old-school twist: hips and shoulders counter-rotate, knees low, elbows tucked.
  TWIST: { period: 0.77, pose(t) {
    const p = t / 0.77 * TAU, s = Math.sin(p);
    return {
      hips: q(Y, s * 32), chest: q(Y, -s * 38), head: q(Y, s * 12),
      upperarml: arm(1, 48, 40 + s * 18), lowerarml: elbow(1, 80), upperarmr: arm(-1, 48, 40 - s * 18), lowerarmr: elbow(-1, 80),
      hipsY: -0.05, upperlegl: q(X, -22), lowerlegl: q(X, 38), upperlegr: q(X, -22), lowerlegr: q(X, 38),
    };
  } },
};
DANCES.SHAABI = { period: 2, pose(t) { // an Egyptian wedding dance: shaking shoulders, hands up one after the other, hips on every beat
  const p = t / 2 * TAU, beat = Math.sin(p * 4), side = Math.sin(p), shake = Math.sin(p * 8), l = .5 + .5 * Math.sin(p), r = 1 - l;
  return {
    hips: mul(q(Z, beat * 9), q(Y, side * 14)), spine: q(Z, -beat * 4), chest: mul(q(Y, shake * 9 - side * 10), q(Z, -beat * 4)), head: mul(q(Z, side * 9), q(X, -5)),
    upperarml: arm(1, 24 - l * 62, 26), lowerarml: mul(q(Z, 18 + l * 34 + shake * 7), elbow(1, 34)), upperarmr: arm(-1, 24 - r * 62, 26), lowerarmr: mul(q(Z, -18 - r * 34 + shake * 7), elbow(-1, 34)),
    hipsY: -.03 * (.5 + .5 * Math.cos(p * 8)), upperlegl: q(X, -13 * Math.max(0, beat)), lowerlegl: q(X, 23 * Math.max(0, beat)), upperlegr: q(X, -13 * Math.max(0, -beat)), lowerlegr: q(X, 23 * Math.max(0, -beat)),
  };
} };
// Crouch, jump, over backwards, land and shake it off.
DANCES.BACKFLIP = { period: 1.8, pose(t) {
  const p = t / 1.8, down = p < .22 ? Math.sin(p / .22 * Math.PI) : p > .66 && p < .86 ? Math.sin((p - .66) / .2 * Math.PI) * .8 : 0, u = Math.max(0, Math.min(1, (p - .2) / .46)), air = Math.sin(u * Math.PI), turn = ease(u) * 360, tuck = air * .9, win = p > .86 ? Math.sin((p - .86) / .14 * Math.PI) : 0;
  const leg = -down * 62 - tuck * 88, shin = down * 88 + tuck * 96;
  return { hips: q(X, -turn + down * 14), chest: q(X, down * 12 + tuck * 16), head: q(X, -tuck * 14), hipsY: -down * .055 + air * .52, upperlegl: q(X, leg), upperlegr: q(X, leg), lowerlegl: q(X, shin), lowerlegr: q(X, shin),
    upperarml: arm(1, 62 - air * 40 - win * 90, -down * 50 + tuck * 60), upperarmr: arm(-1, 62 - air * 40 - win * 90, -down * 50 + tuck * 60), lowerarml: elbow(1, 20 + tuck * 50), lowerarmr: elbow(-1, 20 + tuck * 50) };
} };
// Juggling a football with both feet. The ball itself is drawn by src/party.js, in time with this.
DANCES.KEEPUP = { period: 1.2, pose(t) {
  const p = t / 1.2 * 2, left = p < 1, k = Math.max(0, Math.cos((p % 1) * TAU)) ** 1.5, sway = Math.sin(t / 1.2 * TAU);
  return { hips: q(Z, sway * 4), chest: mul(q(X, 5), q(Z, -sway * 5)), head: q(X, 16), hipsY: -.02 * (1 - k), upperarml: arm(1, 38 + sway * 8, 8), upperarmr: arm(-1, 38 - sway * 8, 8), lowerarml: elbow(1, 26), lowerarmr: elbow(-1, 26),
    upperlegl: q(X, left ? -52 * k : 0), lowerlegl: q(X, left ? 30 * k : 4), upperlegr: q(X, left ? 0 : -52 * k), lowerlegr: q(X, left ? 4 : 30 * k) };
} };
export const DANCE_NAMES = Object.keys(DANCES);

// Hand signs. They only move the arms, head and chest, so they are laid over standing, walking or sitting.
const SIGNS = {
  WAVE: { period: .7, pose(t) { const s = Math.sin(t / .7 * TAU); return { upperarmr: arm(-1, -4 + s * 4, 16), lowerarmr: mul(q(Z, -62 + s * 26), elbow(-1, 10)), chest: q(Z, 3), head: q(Z, 5 + s * 3) }; } },
  POINT: { period: 1.4, pose(t) { const s = Math.sin(t / 1.4 * TAU); return { upperarmr: arm(-1, 4, s * 2, -62), lowerarmr: elbow(-1, 4), chest: q(Y, -6), head: q(X, 2 + s) }; } },
  RAISE_HAND: { period: 1.6, pose(t) { const s = Math.sin(t / 1.6 * TAU); return { upperarmr: arm(-1, -42 + s * 2, 10), lowerarmr: mul(q(Z, -14 + s * 3), elbow(-1, 4)), chest: q(Z, 5), head: q(X, -5) }; } },
  SHRUG: { period: 1.9, pose(t) { const k = ease(Math.min(1, Math.sin(Math.PI * t / 1.9) * 1.6)); return { upperarml: arm(1, 62 - k * 14, 24), lowerarml: mul(q(Z, 32 * k), elbow(1, 74)), upperarmr: arm(-1, 62 - k * 14, 24), lowerarmr: mul(q(Z, -32 * k), elbow(-1, 74)), head: mul(q(Z, 12 * k), q(X, -4 * k)) }; } },
  THUMBS_UP: { period: 1.2, pose(t) { const s = Math.sin(t / 1.2 * TAU); return { upperarmr: arm(-1, 52, 52 + s * 4), lowerarmr: mul(q(X, -48), elbow(-1, 30)), head: q(X, 6 + s * 6) }; } },
  CLAP: { period: .48, pose(t) { const k = .5 + .5 * Math.cos(t / .48 * TAU), a = 78 + k * 34; return { upperarml: arm(1, 56, 42), lowerarml: elbow(1, a), upperarmr: arm(-1, 56, 42), lowerarmr: elbow(-1, a), chest: q(X, 2 + k * 3), head: q(X, k * 5) }; } },
  LAUGH: { period: .37, pose(t) { const s = Math.sin(t / .37 * TAU); return { chest: q(X, 13 + s * 5), head: q(X, -17 + s * 5), upperarml: arm(1, 58, 34), lowerarml: elbow(1, 92 + s * 4), upperarmr: arm(-1, 58, 34), lowerarmr: elbow(-1, 92 - s * 4) }; } },
  DAB: { period: 1.6, pose(t) { const k = ease(Math.min(1, Math.sin(Math.PI * t / 1.6) * 2.2)); return { chest: mul(q(Z, 12 * k), q(Y, -10 * k)), head: mul(q(X, 26 * k), q(Y, -22 * k)), upperarmr: mul(q(Y, -k * 58), q(Z, 62 - 74 * k)), lowerarmr: elbow(-1, 78 * k), upperarml: arm(1, 62 - 92 * k, 0, 8 * k), lowerarml: elbow(1, 0) }; } },
  NO: { period: .8, pose(t) { const s = Math.sin(t / .8 * TAU); return { head: q(Y, s * 24), upperarmr: arm(-1, 56, 48, 8 + s * 10), lowerarmr: mul(q(X, -62), elbow(-1, 30 + s * 12)) }; } },
};
// Bent knees and a forward lean, added on top of any standing or walking movement.
const CROUCH = () => ({ hipsY: -.105, hips: q(X, 10), spine: q(X, 9), chest: q(X, 7), head: q(X, -22), upperlegl: q(X, -58), upperlegr: q(X, -58), lowerlegl: q(X, 88), lowerlegr: q(X, 88), footl: q(X, -40), footr: q(X, -40), upperarml: q(X, -18), upperarmr: q(X, -18) });

/** Build looping clips for a loaded KayKit scene (rest pose must be untouched). */
export function buildDanceClips(scene) {
  scene.updateMatrixWorld(true);
  const bones = {}; scene.traverse((o) => { if (o.isBone) bones[o.name] = o; });
  const rest = {}, parentW = {};
  const inv = new THREE.Quaternion(), rootInv = scene.getWorldQuaternion(new THREE.Quaternion()).invert();
  for (const [n, b] of Object.entries(bones)) {
    rest[n] = b.quaternion.clone();
    parentW[n] = rootInv.clone().multiply(b.parent.getWorldQuaternion(new THREE.Quaternion()));
  }
  const hipsRest = bones.hips?.position.clone();
  // Height of the hips in model space → convert a model-space offset into the hips' local space.
  const hipsParentWorld = bones.hips ? new THREE.Matrix4().copy(bones.hips.parent.matrixWorld).invert() : null;
  const clips = {}, tmp = new THREE.Vector3();
  const bake = (name, period, frames, poseAt, add = false) => {
    const times = [], tracks = {}, hipsPos = [];
    for (let f = 0; f <= frames; f++) {
      const t = f / 30, pose = poseAt(t % period); times.push(t);
      for (const [bn, D] of Object.entries(pose)) {
        if (bn === 'hipsY' || !bones[bn]) continue;
        const W = parentW[bn]; inv.copy(W).invert();
        const local = inv.clone().multiply(D).multiply(W).multiply(rest[bn]); if (add) local.premultiply(inv.copy(rest[bn]).invert());
        (tracks[bn] ||= []).push(local.x, local.y, local.z, local.w);
      }
      if (bones.hips && 'hipsY' in pose) { bones.hips.getWorldPosition(tmp); tmp.y += (pose.hipsY || 0) * 2.4; tmp.applyMatrix4(hipsParentWorld); if (add) tmp.sub(hipsRest); hipsPos.push(tmp.x, tmp.y, tmp.z); }
    }
    const kf = Object.entries(tracks).map(([bn, v]) => new THREE.QuaternionKeyframeTrack(`${bones[bn].name}.quaternion`, times, v));
    if (hipsPos.length) kf.push(new THREE.VectorKeyframeTrack(`${bones.hips.name}.position`, times, hipsPos));
    return new THREE.AnimationClip(name, frames / 30, kf, add ? THREE.AdditiveAnimationBlendMode : THREE.NormalAnimationBlendMode);
  };
  for (const [name, d] of Object.entries(DANCES)) clips[name] = bake(`DANCE_${name}`, d.period, Math.round(d.period * 30 * (name === 'ROBOT' ? 1 : 2)), (t) => ({ hipsY: 0, ...d.pose(t) }));
  for (const [name, d] of Object.entries(SIGNS)) clips[`SIGN_${name}`] = bake(`SIGN_${name}`, d.period, Math.round(d.period * 30), d.pose);
  clips.CROUCH = bake('CROUCH', 1, 1, CROUCH, true);
  return clips;
}
