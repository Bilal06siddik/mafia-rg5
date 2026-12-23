// MAFIA RG5 art direction: one palette, procedural textures, world-scaled UVs.
// Everything here is generated at runtime so the project stays self-contained
// (no external asset licences or broken links).
import * as THREE from 'three';

function rng(seed) {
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
    ctx.fillStyle = '#4c6347'; ctx.fillRect(0, 0, S, S);
    // soft colour patches (wrap-safe) instead of per-pixel speckle
    for (let i = 0; i < 90; i++) {
      const x = rand() * S, y = rand() * S, r = 30 + rand() * 90, col = shade('#4c6347', (rand() - 0.5) * 0.1);
      for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) {
        const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r);
        g.addColorStop(0, col + '88'); g.addColorStop(1, col + '00'); ctx.fillStyle = g; ctx.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
      }
    }
    ctx.globalAlpha = 0.35;
    for (let i = 0; i < 2600; i++) { ctx.fillStyle = shade('#4c6347', (rand() - 0.5) * 0.12); ctx.fillRect(rand() * S, rand() * S, 1.5, 3 + rand() * 4); }
    ctx.globalAlpha = 1;
  }),
  gravel: () => makeTexture(128, (ctx, S) => {
    const rand = rng(83);
    ctx.fillStyle = '#7a776a'; ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = shade('#7a776a', (rand() - 0.5) * 0.2);
      ctx.beginPath(); ctx.arc(rand() * S, rand() * S, 1 + rand() * 2.2, 0, 6.3); ctx.fill();
    }
  })
};

export function createMaterials() {
  const std = (props) => new THREE.MeshStandardMaterial(props);
  const m = {
    grass: std({ map: textures.grass(), roughness: 1 }),
    path: std({ map: textures.gravel(), roughness: 1 }),
    stone: std({ map: textures.stone(), roughness: 0.92 }),
    wood: std({ map: textures.wood(), color: 0xd9c2a5, roughness: 0.82 }),
    darkWood: std({ map: textures.wood(), color: 0x7a5f4a, roughness: 0.88 }),
    wall: std({ map: textures.siding(), roughness: 0.95 }),
    roof: std({ map: textures.shingle(), roughness: 0.95 }),
    floor: std({ map: textures.floor(), roughness: 0.8 }),
    plaster: std({ map: textures.plaster(), roughness: 1 }),
    window: new THREE.MeshStandardMaterial({ color: 0xaecfd0, emissive: 0xffd9a0, emissiveIntensity: 0.55, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.55 }),
    gold: std({ color: 0xc4a66e, metalness: 0.55, roughness: 0.42 }),
    iron: std({ color: 0x2a2b2b, metalness: 0.6, roughness: 0.5 }),
    leaf: std({ color: 0x435d46, roughness: 1 }),
    bark: std({ color: 0x554332, roughness: 1 }),
    linen: std({ color: 0xd8d0be, roughness: 1 }),
    blanket: std({ color: 0x6b3f3a, roughness: 1 }),
    rug: std({ color: 0x5a3f3a, roughness: 1 }),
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
