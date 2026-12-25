// MAFIA RG5 art direction: one palette, procedural textures, world-scaled UVs.
// Everything here is generated at runtime so the project stays self-contained
// (no external asset licences or broken links).
import * as THREE from 'three';

export function rng(seed) {
  let s = seed >>> 0;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
}

function shade(hex, amount) {
  const c = new THREE.Color(hex);
  c.offsetHSL(0, 0, amount);
  return `#${c.getHexString()}`;
}

function makeTexture(size, draw, anisotropy = 8) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d');
  draw(ctx, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

function grain(ctx, size, rand, count, alpha = 0.06) {
  alpha *= 0.45; count = Math.floor(count * 0.6);
  for (let i = 0; i < count; i++) {
    const v = rand() > 0.5 ? 255 : 0;
    ctx.fillStyle = `rgba(${v},${v},${v},${alpha * rand()})`;
    ctx.fillRect(rand() * size, rand() * size, 1 + rand() * 2, 1 + rand() * 2);
  }
}

/** Repeats a drawing across the texture's edges so tiles join without a seam. */
function wrapped(S, x, y, r, draw) { for (const ox of x < r ? [0, S] : x > S - r ? [0, -S] : [0]) for (const oy of y < r ? [0, S] : y > S - r ? [0, -S] : [0]) draw(x + ox, y + oy); }

/** Soft tiling noise for the clouds. */
export function cloudTexture() {
  const S = 256, value = new Float32Array(S * S);
  for (let cells = 4, power = .5, seed = 7; cells <= 64; cells *= 2, power *= .55, seed++) {
    const rand = rng(seed * 977), grid = Array.from({ length: cells * cells }, rand), at = (x, y) => grid[(y % cells) * cells + x % cells], soft = (t) => t * t * (3 - 2 * t);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const gx = x * cells / S, gy = y * cells / S, ix = Math.floor(gx), iy = Math.floor(gy), fx = soft(gx - ix), fy = soft(gy - iy);
      value[y * S + x] += power * ((at(ix, iy) * (1 - fx) + at(ix + 1, iy) * fx) * (1 - fy) + (at(ix, iy + 1) * (1 - fx) + at(ix + 1, iy + 1) * fx) * fy);
    }
  }
  const data = new Uint8Array(S * S * 4); value.forEach((v, i) => { data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = Math.min(255, v * 235); data[i * 4 + 3] = 255; });
  const t = new THREE.DataTexture(data, S, S); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
export function moonTexture() {
  return makeTexture(256, (ctx, S) => {
    const rand = rng(13); ctx.fillStyle = '#f3eed8'; ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 26; i++) { const x = rand() * S, y = rand() * S, r = 6 + rand() * rand() * 46, g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(150,150,140,.34)'); g.addColorStop(.7, 'rgba(150,150,140,.22)'); g.addColorStop(1, 'rgba(150,150,140,0)'); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); }
  });
}
export function glowTexture() {
  return makeTexture(128, (ctx, S) => { const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2); for (const [at, a] of [[0, .75], [.08, .5], [.25, .17], [.55, .045], [1, 0]]) g.addColorStop(at, `rgba(255,255,255,${a})`); ctx.fillStyle = g; ctx.fillRect(0, 0, S, S); });
}

// One tile == one metre in world space (see scaleBoxUV).
const textures = {
  siding: () => makeTexture(256, (ctx, S) => {
    const rand = rng(11);
    const boards = 8, h = S / boards;
    for (let i = 0; i < boards; i++) {
      ctx.fillStyle = shade('#b3a68c', (rand() - 0.5) * 0.07);
      ctx.fillRect(0, i * h, S, h);
      ctx.fillStyle = 'rgba(40,30,20,.45)';
      ctx.fillRect(0, i * h + h - 3, S, 3);
      ctx.fillStyle = 'rgba(255,255,255,.12)';
      ctx.fillRect(0, i * h, S, 2);
      for (let k = 0; k < 7; k++) {
        ctx.fillStyle = `rgba(60,45,30,${0.05 + rand() * 0.07})`;
        ctx.fillRect(rand() * S, i * h + 3 + rand() * (h - 8), 30 + rand() * 90, 1);
      }
    }
    grain(ctx, S, rand, 1800);
  }),
  shingle: () => makeTexture(256, (ctx, S) => {
    const rand = rng(23);
    const rows = 8, h = S / rows, w = S / 8;
    ctx.fillStyle = '#2f3532'; ctx.fillRect(0, 0, S, S);
    for (let r = 0; r < rows; r++) {
      const off = (r % 2) * (w / 2);
      for (let c = -1; c < 9; c++) {
        ctx.fillStyle = shade('#454d49', (rand() - 0.5) * 0.09);
        ctx.fillRect(c * w + off + 1, r * h, w - 2, h - 2);
        ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(c * w + off + 1, r * h + h - 5, w - 2, 3);
      }
    }
    grain(ctx, S, rand, 1500, 0.08);
  }),
  floor: () => makeTexture(256, (ctx, S) => {
    const rand = rng(37);
    const planks = 4, w = S / planks;
    for (let i = 0; i < planks; i++) {
      ctx.fillStyle = shade('#6b4e35', (rand() - 0.5) * 0.08);
      ctx.fillRect(i * w, 0, w, S);
      ctx.fillStyle = 'rgba(15,8,2,.55)'; ctx.fillRect(i * w, 0, 2, S);
      for (let k = 0; k < 18; k++) {
        ctx.fillStyle = `rgba(30,18,8,${0.06 + rand() * 0.1})`;
        ctx.fillRect(i * w + 3 + rand() * (w - 8), rand() * S, 1, 20 + rand() * 80);
      }
      ctx.fillStyle = 'rgba(15,8,2,.4)'; ctx.fillRect(i * w, ((i * 97) % S), w, 2);
    }
  }),
  wood: () => makeTexture(128, (ctx, S) => {
    const rand = rng(41);
    ctx.fillStyle = '#7a5a3d'; ctx.fillRect(0, 0, S, S);
    for (let k = 0; k < 40; k++) {
      ctx.fillStyle = `rgba(${rand() > 0.5 ? '30,18,8' : '170,130,90'},${0.06 + rand() * 0.1})`;
      ctx.fillRect(0, rand() * S, S, 1 + rand() * 2);
    }
  }),
  stone: () => makeTexture(256, (ctx, S) => {
    const rand = rng(53);
    ctx.fillStyle = '#6e6c62'; ctx.fillRect(0, 0, S, S);
    const rows = 4;
    for (let r = 0; r < rows; r++) {
      let x = -rand() * 40;
      const h = S / rows;
      while (x < S) {
        const w = 50 + rand() * 60;
        ctx.fillStyle = shade('#9a978a', (rand() - 0.5) * 0.12);
        ctx.fillRect(x + 2, r * h + 2, w - 4, h - 4);
        x += w;
      }
    }
    grain(ctx, S, rand, 2500, 0.1);
  }),
  plaster: () => makeTexture(128, (ctx, S) => {
    const rand = rng(67);
    ctx.fillStyle = '#c9bfa8'; ctx.fillRect(0, 0, S, S);
    grain(ctx, S, rand, 1600, 0.06);
  }),
  grass: () => makeTexture(512, (ctx, S) => {
    const rand = rng(79);
    ctx.fillStyle = '#58713f'; ctx.fillRect(0, 0, S, S);
    // soft colour patches (wrap-safe) instead of per-pixel speckle
    for (let i = 0; i < 90; i++) {
      const x = rand() * S, y = rand() * S, r = 30 + rand() * 90, col = shade('#58713f', (rand() - 0.5) * 0.1);
      for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
        const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
        g.addColorStop(0, col + '88'); g.addColorStop(1, col + '00'); ctx.fillStyle = g; ctx.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
      }
    }
    ctx.globalAlpha = 0.35;
    for (let i = 0; i < 2600; i++) { ctx.fillStyle = shade('#58713f', (rand() - 0.5) * 0.12); ctx.fillRect(rand() * S, rand() * S, 1.5, 3 + rand() * 4); }
    ctx.globalAlpha = 1;
  }),
  gravel: () => makeTexture(256, (ctx, S) => {
    const rand = rng(83);
    ctx.fillStyle = '#8a7d66'; ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 1500; i++) {
      const x = rand() * S, y = rand() * S, r = .8 + rand() * rand() * 4;
      ctx.fillStyle = shade(rand() > .3 ? '#8f826a' : '#857f74', (rand() - .5) * .13);
      wrapped(S, x, y, r, (px, py) => { ctx.beginPath(); ctx.ellipse(px, py, r, r * .8, x, 0, 6.3); ctx.fill(); });
    }
  }, 4),
  cobble: () => makeTexture(512, (ctx, S) => {
    const rand = rng(89), rows = 9, h = S / rows;
    ctx.fillStyle = '#5d5646'; ctx.fillRect(0, 0, S, S); grain(ctx, S, rand, 4000, .2);
    for (let r = 0; r < rows; r++) {
      const widths = Array.from({ length: 8 }, () => .75 + rand() * .55), sum = widths.reduce((a, b) => a + b); let x = rand() * S;
      for (const part of widths) {
        const w = part / sum * S, tone = shade(rand() > .5 ? '#948d7e' : '#9c9079', (rand() - .5) * .13), y = r * h, dy = (rand() - .5) * 3;
        for (const ox of [0, -S]) {
          const px = x % S + ox + 3, py = y + 3 + dy;
          ctx.fillStyle = 'rgba(30,26,18,.45)'; ctx.beginPath(); ctx.roundRect(px + 1, py + 2, w - 5, h - 5, 13); ctx.fill();
          const g = ctx.createLinearGradient(px, py, px + w * .3, py + h); g.addColorStop(0, shade(tone, .06)); g.addColorStop(.5, tone); g.addColorStop(1, shade(tone, -.07));
          ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(px, py, w - 6, h - 7, 13); ctx.fill();
        }
        x += w;
      }
    }
    grain(ctx, S, rand, 5000, .09);
  })
};

export function createMaterials() {
  // Dull surfaces use the simple light model: it looks the same on them and costs weak graphics chips far less.
  const dull = ({ roughness, ...props }) => new THREE.MeshLambertMaterial(props);
  const std = (props) => new THREE.MeshStandardMaterial(props);
  const m = {
    grass: dull({ map: textures.grass(), roughness: 1 }),
    path: dull({ map: textures.gravel(), roughness: 1 }),
    cobble: dull({ map: textures.cobble() }),
    stone: dull({ map: textures.stone(), roughness: 0.92 }),
    wood: dull({ map: textures.wood(), color: 0xd9c2a5, roughness: 0.82 }),
    darkWood: dull({ map: textures.wood(), color: 0x7a5f4a, roughness: 0.88 }),
    wall: dull({ map: textures.siding(), roughness: 0.95 }),
    roof: dull({ map: textures.shingle(), roughness: 0.95 }),
    floor: dull({ map: textures.floor(), roughness: 0.8 }),
    plaster: dull({ map: textures.plaster(), roughness: 1 }),
    window: new THREE.MeshStandardMaterial({ color: 0xaecfd0, emissive: 0xffd9a0, emissiveIntensity: 0.55, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.55 }),
    gold: std({ color: 0xc4a66e, metalness: 0.55, roughness: 0.42 }),
    iron: std({ color: 0x2a2b2b, metalness: 0.6, roughness: 0.5 }),
    leaf: dull({ color: 0x435d46, roughness: 1 }),
    bark: dull({ color: 0x554332, roughness: 1 }),
    linen: dull({ color: 0xd8d0be, roughness: 1 }),
    blanket: dull({ color: 0x6b3f3a, roughness: 1 }),
    rug: dull({ color: 0x5a3f3a, roughness: 1 }),
    shade: new THREE.MeshStandardMaterial({ color: 0xf2deb0, emissive: 0xffc977, emissiveIntensity: 1.2, roughness: 1 })
  };
  m.grass.map.repeat.set(22, 22);
  return m;
}

// BoxGeometry UVs run 0..1 per face. Scale them to the face's real size so a
// texture tile always covers one metre regardless of how large the box is.
export function scaleBoxUV(geometry, sx, sy, sz, tile = 1) {
  const uv = geometry.attributes.uv;
  const faces = [[sz, sy], [sz, sy], [sx, sz], [sx, sz], [sx, sy], [sx, sy]];
  for (let f = 0; f < 6; f++) {
    for (let v = 0; v < 4; v++) {
      const i = f * 4 + v;
      uv.setXY(i, uv.getX(i) * faces[f][0] / tile, uv.getY(i) * faces[f][1] / tile);
    }
  }
  uv.needsUpdate = true;
}
