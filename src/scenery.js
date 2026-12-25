// The village's surroundings: ground, grass, sky, rain and lamp glow.
// Each is one draw call, painted or placed when the village is built, so it costs almost nothing per frame.
import * as THREE from 'three';
import { HOUSE, TABLE_R, houseOrigin, toLocal } from '../shared/world.js';
import { rng, cloudTexture, moonTexture, glowTexture } from './art.js';

const AREA = 96, MAP = 1024;                         // metres covered by the painted ground map, and its size in pixels
const PLAZA = 7, PATH = { half: 1, from: 6, to: 21.2 }; // the same shapes as surfaceAt() in main.js, so steps sound right
const wind = { value: 0 };

/** Distance (m) sideways from the middle of the nearest path, or Infinity away from all of them. */
function offPath(n, x, z) {
  const r = Math.hypot(x, z); if (r < PATH.from || r > PATH.to + .4) return Infinity;
  let best = Infinity;
  for (let i = 0; i < n; i++) { const a = i * Math.PI * 2 / n; if (x * Math.sin(a) + z * Math.cos(a) > 0) best = Math.min(best, Math.abs(x * Math.cos(a) - z * Math.sin(a))); }
  return best;
}
const nearHouse = (n, x, z, gap) => { for (let i = 1; i <= n; i++) { const p = toLocal(i, n, x, z); if (Math.abs(p.x) < HOUSE.W / 2 + gap && Math.abs(p.z) < HOUSE.D / 2 + gap) return true; } return false; };

// ---- Ground ------------------------------------------------------------------------------------
// A small painted map says where gravel (red) and cobbles (green) lie, and where buildings keep light out (blue).
export function createGround(scene, mats) {
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = MAP;
  const map = new THREE.CanvasTexture(canvas); map.anisotropy = 4;
  const material = mats.grass;
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { groundLayout: { value: map }, gravelMap: { value: mats.path.map }, cobbleMap: { value: mats.cobble.map } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGround;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround=vec2(position.x,-position.y);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vGround;uniform sampler2D groundLayout;uniform sampler2D gravelMap;uniform sampler2D cobbleMap;')
      .replace('#include <map_fragment>', `
      vec3 where_=texture2D(groundLayout,vec2(vGround.x,-vGround.y)/${AREA.toFixed(1)}+.5).rgb;
      vec3 grass=texture2D(map,vMapUv).rgb;
      float broad=texture2D(map,vMapUv*.17).g;
      grass*=mix(vec3(.66,.74,.7),vec3(1.32,1.2,1.),smoothstep(.09,.19,broad));
      vec3 gravel=texture2D(gravelMap,vGround*.42).rgb,cobble=texture2D(cobbleMap,vGround*.36).rgb;
      float rough_=(gravel.g-.2)*1.3+(broad-.13)*2.5;
      float worn=smoothstep(.12,.5,where_.r+rough_*.35);
      vec3 floor_=mix(grass,vec3(.17,.135,.085),worn*.75);
      floor_=mix(floor_,gravel,smoothstep(.42,.62,where_.r+rough_*.45));
      floor_=mix(floor_,cobble,smoothstep(.4,.6,where_.g+rough_*.3));
      diffuseColor.rgb*=floor_*where_.b;`);
  };
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), material); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  return {
    /** @param round {x,z,r}[] things that stand on the ground and darken it: lamps, trees, the well */
    paint(n, round) {
      const c = canvas.getContext('2d'), k = MAP / AREA;
      c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.fillStyle = '#00f'; c.fillRect(0, 0, MAP, MAP);
      c.setTransform(k, 0, 0, k, MAP / 2, MAP / 2);
      // Strokes of three widths give each edge a slope the shader can wear away.
      c.globalCompositeOperation = 'lighter';
      for (const [grow, v] of [[.42, 85], [.14, 85], [-.16, 85]]) {
        c.fillStyle = c.strokeStyle = `rgb(${v},0,0)`; c.lineWidth = (PATH.half + grow) * 2; c.beginPath();
        for (let i = 0; i < n; i++) { const a = i * Math.PI * 2 / n; c.moveTo(Math.sin(a) * PATH.from, Math.cos(a) * PATH.from); c.lineTo(Math.sin(a) * PATH.to, Math.cos(a) * PATH.to); }
        c.stroke(); c.beginPath(); c.arc(0, 0, PLAZA + .5 + grow, 0, 7); c.fill();
        c.fillStyle = `rgb(0,${v},0)`; c.beginPath(); c.arc(0, 0, PLAZA - .25 + grow * .6, 0, 7); c.fill();
      }
      c.globalCompositeOperation = 'multiply';
      const shade = (x, z, r, dark) => { const g = c.createRadialGradient(x, z, r * .35, x, z, r); g.addColorStop(0, `rgb(255,255,${dark})`); g.addColorStop(1, '#fff'); c.fillStyle = g; c.fillRect(x - r, z - r, r * 2, r * 2); };
      shade(0, 0, TABLE_R + 1.3, 120); for (const s of round) shade(s.x, s.z, s.r, 135);
      for (let i = 1; i <= n; i++) {
        const h = houseOrigin(i, n); c.save(); c.translate(h.x, h.z); c.rotate(-h.angle); c.fillStyle = 'rgb(255,255,232)';
        for (let g = 1.5; g > .1; g -= .2) { c.beginPath(); c.roundRect(-HOUSE.W / 2 - g, -HOUSE.D / 2 - g, HOUSE.W + g * 2, HOUSE.D + g * 2, g); c.fill(); }
        c.restore();
      }
      map.needsUpdate = true;
    },
  };
}

// ---- Grass and flowers ---------------------------------------------------------------------------
function tuftGeometry(rand) {
  const pos = [], tint = [], up = [];
  for (let i = 0; i < 6; i++) {
    const a = rand() * 6.28, out = .03 + rand() * .1, lean = .04 + rand() * .1, h = .6 + rand() * .4, w = .022 + rand() * .012, x = Math.sin(a) * out, z = Math.cos(a) * out, f = rand() * 6.28, sx = Math.sin(f) * w, sz = Math.cos(f) * w;
    pos.push(x - sx, 0, z - sz, x + sx, 0, z + sz, x + Math.sin(a) * lean, h, z + Math.cos(a) * lean); tint.push(.6, .66, .6, .6, .66, .6, 1.15, 1.12, .9); up.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
  }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('color', new THREE.Float32BufferAttribute(tint, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(up, 3));
}
function flowerGeometry() {
  const pos = [], tint = [], up = [], petal = (a, r, y) => [Math.sin(a) * r, y, Math.cos(a) * r];
  const tri = (a, b, c, col) => { pos.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) { tint.push(...col); up.push(0, 1, 0); } };
  tri([-.008, 0, 0], [.008, 0, 0], [0, .94, 0], [.12, .25, .08]);
  for (let i = 0; i < 5; i++) { const a = i * 6.283 / 5; tri([0, .93, 0], petal(a - .5, .055, 1), petal(a + .5, .055, 1), [1, 1, 1]); }
  return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('color', new THREE.Float32BufferAttribute(tint, 3)).setAttribute('normal', new THREE.Float32BufferAttribute(up, 3));
}
const swaying = () => {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.wind = wind;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float wind;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n{float at=instanceMatrix[3].x*.35+instanceMatrix[3].z*.27;transformed.x+=(sin(wind*1.7+at)+sin(wind*2.9+at*2.3)*.4)*.05*position.y*position.y;}');
    // Both sides of a blade are lit from above, like the ground it stands on.
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;');
  };
  return m;
};
export function createGrass(scene) {
  const TUFTS = 5200, FLOWERS = 260, tufts = new THREE.InstancedMesh(tuftGeometry(rng(5)), swaying(), TUFTS), flowers = new THREE.InstancedMesh(flowerGeometry(), swaying(), FLOWERS);
  for (const m of [tufts, flowers]) { m.receiveShadow = true; m.frustumCulled = false; scene.add(m); }
  let share = 1; const total = [0, 0], apply = () => { tufts.count = Math.floor(total[0] * share); flowers.count = Math.floor(total[1] * share); };
  return {
    set share(v) { share = v; apply(); },
    plant(n) {
      const rand = rng(97), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), at = new THREE.Vector3(), size = new THREE.Vector3(), col = new THREE.Color();
      const free = (x, z, gap) => Math.hypot(x, z) > PLAZA + .5 + gap && offPath(n, x, z) > PATH.half + gap && !nearHouse(n, x, z, .25);
      const fill = (mesh, count, spot, scale, colour) => {
        let done = 0; for (let tries = 0; done < count && tries < count * 8; tries++) {
          const [x, z] = spot(); if (!free(x, z, .15 + rand() * .3)) continue;
          e.set(0, rand() * 6.28, 0); q.setFromEuler(e); at.set(x, 0, z); scale(size); mesh.setMatrixAt(done, m.compose(at, q, size)); mesh.setColorAt(done++, colour(col, x, z));
        }
        mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true; return done;
      };
      const ring = (from, to) => { const a = rand() * 6.283, r = Math.sqrt(from * from + rand() * (to * to - from * from)); return [Math.sin(a) * r, Math.cos(a) * r]; };
      let cx = 0, cz = 0, left = 0; const patch = (from, to, many, wide) => { if (left-- <= 0) { [cx, cz] = ring(from, to); left = Math.floor(many * (.5 + rand())); } const a = rand() * 6.283, r = Math.sqrt(rand()) * wide; return [cx + Math.sin(a) * r, cz + Math.cos(a) * r]; };
      total[0] = fill(tufts, TUFTS, () => rand() < .45 ? ring(PLAZA, 39) : patch(PLAZA, 39, 26, 1.5), (s) => { const k = .8 + rand() * .7; s.set(k, .13 + rand() * .17, k); },
        (c, x, z) => c.setHSL(.235 + rand() * .06 + Math.sin(x * .3 + z * .2) * .015, .34 + rand() * .1, .2 + rand() * .06));
      left = 0; const PETALS = [0xf3efe2, 0xf0c95a, 0xd9839b, 0x9db4e8]; let petals = 0;
      total[1] = fill(flowers, FLOWERS, () => { const s = patch(9, 34, 8, 1.1); if (left === 0) petals = Math.floor(rand() * 4); return s; }, (s) => { const k = 1 + rand() * .5; s.set(k, .2 + rand() * .12, k); }, (c) => c.setHex(PETALS[petals]));
      apply();
    },
  };
}

// ---- Sky -----------------------------------------------------------------------------------------
export function createSky(scene) {
  const u = { top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() }, cloud: { value: new THREE.Color() }, warm: { value: new THREE.Color() }, sun: { value: new THREE.Vector3() }, moon: { value: new THREE.Vector3(-75, 95, 45).normalize() }, day: { value: 0 }, cover: { value: .5 }, time: wind, clouds: { value: cloudTexture() } };
  const material = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: u,
    vertexShader: 'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform vec3 top,bottom,cloud,warm,sun,moon;uniform float day,cover,time;uniform sampler2D clouds;varying vec3 vP;
    void main(){vec3 d=normalize(vP);float h=max(d.y,0.);vec3 c=mix(bottom,top,pow(min(h*1.5,1.),.62));
      float s=max(dot(d,sun),0.),m=max(dot(d,moon),0.);
      c+=warm*(pow(1.-h,7.)*(.35+.65*s*s)+pow(s,9.)*.35);
      c+=vec3(1.,.86,.62)*day*(pow(s,48.)*.3+smoothstep(.9988,.9994,s)*5.);
      c+=vec3(.5,.62,.8)*(1.-day)*(pow(m,260.)*.28+pow(m,24.)*.06);
      if(d.y>.02){vec2 p=d.xz/(d.y+.22);float n=texture2D(clouds,p*.11+time*.0009).r*.65+texture2D(clouds,p*.31-time*.0013).r*.35;
        float a=smoothstep(cover,cover+.28,n)*smoothstep(.02,.22,d.y);
        c=mix(c,cloud*(.82+.4*smoothstep(cover+.05,cover+.4,1.-n+cover*.5))+warm*.5+vec3(.4,.45,.5)*(1.-day)*pow(m,14.)*.25,a*.8);}
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }` });
  // Drawn after everything solid, so hidden sky costs nothing.
  const dome = new THREE.Mesh(new THREE.SphereGeometry(170, 32, 16), material); dome.renderOrder = 5; scene.add(dome);
  const rand = rng(31), pos = [], tint = [];
  for (let i = 0; i < 900; i++) { const y = .08 + rand() * .92, a = rand() * 6.283, r = Math.sqrt(1 - y * y), b = .25 + Math.pow(rand(), 3) * .75, w = rand(); pos.push(Math.sin(a) * r * 160, y * 160, Math.cos(a) * r * 160); tint.push(b * (.8 + w * .2), b * .9, b * (1.1 - w * .25)); }
  const stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('color', new THREE.Float32BufferAttribute(tint, 3)),
    new THREE.PointsMaterial({ vertexColors: true, size: 1.6, sizeAttenuation: false, fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); scene.add(stars);
  const moon = new THREE.Mesh(new THREE.CircleGeometry(7, 40), new THREE.MeshBasicMaterial({ map: moonTexture(), fog: false, transparent: true, depthWrite: false })); moon.position.set(-75, 95, 45); moon.lookAt(0, 0, 0); scene.add(moon);
  const colours = { cloudDay: new THREE.Color(0xf4f2ec), cloudNight: new THREE.Color(0x1b2836), warm: new THREE.Color(0xff8a4a) };
  return {
    /** day 0..1, sun = where the light comes from by day, gloom = cloud cover 0..1 */
    set(top, bottom, day, sun, gloom) {
      u.top.value.copy(top); u.bottom.value.copy(bottom); u.day.value = day; u.sun.value.copy(sun).normalize(); u.cover.value = .44 - gloom * .26;
      u.cloud.value.lerpColors(colours.cloudNight, colours.cloudDay, day).multiplyScalar(1 - gloom * .35);
      u.warm.value.copy(colours.warm).multiplyScalar(duskAmount(day) * .5 * (1 - gloom));
      stars.material.opacity = Math.max(0, 1 - day * 2) * (1 - gloom * .9); stars.visible = day < .5; moon.material.opacity = Math.max(0, 1 - day * 1.6) * (1 - gloom * .6); moon.visible = day < .62;
    },
  };
}
/** 0 at night and by day, 1 in between (evening and morning). */
export const duskAmount = (day) => Math.min(1, 5.3 * day * Math.max(0, 1 - day) * Math.max(0, 1 - day * .6));

// ---- Rain ------------------------------------------------------------------------------------------
/** Streaks that stay around the camera and fall on the graphics chip, without work for the processor. */
export function createRain(scene) {
  const pos = [], end = [], rand = rng(61);
  for (let i = 0; i < 1100; i++) { const x = rand() * 40, y = rand() * 18, z = rand() * 40; pos.push(x, y, z, x, y, z); end.push(0, 1); }
  const u = { time: { value: 0 }, eye: { value: new THREE.Vector3() }, tint: { value: new THREE.Color(0x9db4bd) }, tilt: { value: .06 } };
  const rain = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)).setAttribute('end', new THREE.Float32BufferAttribute(end, 1)),
    new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u,
      vertexShader: 'attribute float end;uniform float time,tilt;uniform vec3 eye;varying float vA;void main(){vec3 p;p.y=mod(position.y-time,18.);p.xz=mod(position.xz-eye.xz,40.)-20.+eye.xz;p.y+=end*.55;p.x+=p.y*tilt;vA=(1.-end*.8)*(1.-smoothstep(12.,20.,distance(p.xz,eye.xz)));gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',
      fragmentShader: 'uniform vec3 tint;varying float vA;void main(){gl_FragColor=vec4(tint,vA*.42);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
  rain.frustumCulled = false; rain.visible = false; scene.add(rain);
  return { update(dt, weather, eye, sheltered) { rain.visible = !sheltered && (weather === 'RAIN' || weather === 'STORM'); if (!rain.visible) return; const storm = weather === 'STORM'; u.time.value = (u.time.value + dt * (storm ? 27 : 19)) % 18; u.tilt.value = storm ? .16 : .06; u.eye.value.copy(eye); } };
}

// ---- Glow around street lamps ------------------------------------------------------------------------
export function createHalos(scene) {
  const geometry = new THREE.BufferGeometry(), material = new THREE.PointsMaterial({ map: glowTexture(), color: 0xffc878, size: 3.4, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const halos = new THREE.Points(geometry, material); halos.frustumCulled = false; scene.add(halos);
  return {
    place(lamps) { geometry.setAttribute('position', new THREE.Float32BufferAttribute(lamps.flatMap((l) => [l.x, l.y + .06, l.z]), 3)); },
    set strength(v) { material.opacity = v; halos.visible = v > .01; },
  };
}
export function blowWind(dt) { wind.value += dt; }
