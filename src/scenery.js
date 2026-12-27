// The village's surroundings: ground, grass, sky, rain and lamp glow.
// Each is one draw call, painted or placed when the village is built, so it costs almost nothing per frame.
import * as THREE from 'three';
import { HOUSE, TABLE_R, houseOrigin, toLocal } from '../shared/world.js';
import { rng, cloudTexture, moonTexture, glowTexture } from './art.js';

const AREA = 96, MAP = 1024;                         // metres covered by the painted ground map, and its size in pixels
const LAND = 132;                                      // the ground reaches the hills, also for ghosts looking down
const PLAZA = 7, PATH = { half: 1, from: 6, to: 21.2 }; // the same shapes as surfaceAt() in main.js, so steps sound right
const wind = { value: 0 }, snow = { value: 0 };
let cloudMap = null; const clouds = () => (cloudMap ||= cloudTexture());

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
  const spill = document.createElement('canvas'); spill.width = spill.height = 256; const spillMap = new THREE.CanvasTexture(spill), lit = { value: 0 }, day = { value: 1 };
  const material = mats.grass;
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { snow, groundLayout: { value: map }, spillMap: { value: spillMap }, lit, day, time: wind, cloudMap: { value: clouds() }, gravelMap: { value: mats.path.map }, cobbleMap: { value: mats.cobble.map } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vGround;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGround=vec2(position.x,-position.y);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vGround;uniform sampler2D groundLayout,spillMap,cloudMap;uniform float lit,day,time,snow;uniform sampler2D gravelMap;uniform sampler2D cobbleMap;')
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
      if(snow>.01)floor_=mix(floor_,vec3(.56,.62,.7),snow*clamp(1.-.5*worn-.25*where_.g+(broad-.13)*1.5,.25,.95));
      diffuseColor.rgb*=floor_*where_.b;
      if(day>.02)diffuseColor.rgb*=1.-day*.3*smoothstep(.46,.68,texture2D(cloudMap,vGround*.011+time*.0035).r);`)
      .replace('#include <emissivemap_fragment>', `if(lit>.01){vec2 glow_=texture2D(spillMap,vec2(vGround.x,-vGround.y)/${AREA.toFixed(1)}+.5).rg;totalEmissiveRadiance+=diffuseColor.rgb*lit*(vec3(1.9,1.02,.4)*glow_.r+vec3(1.,.72,.4)*glow_.g*.8);}`);
  };
  const ground = new THREE.Mesh(new THREE.CircleGeometry(LAND, 64), material); ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  return {
    set lit(v) { lit.value = v; }, set day(v) { day.value = v; },
    /** Light on the grass in front of lit windows and under street lamps. @param dark numbers of the houses without light */
    shine(n, dark, lamps) {
      const c = spill.getContext('2d'), k = spill.width / AREA; c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.fillStyle = '#000'; c.fillRect(0, 0, 256, 256); c.globalCompositeOperation = 'lighter';
      const blob = (col) => { const g = c.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, `rgb(${col})`); g.addColorStop(.45, `rgb(${col.map((v) => Math.round(v * .42))})`); g.addColorStop(1, '#000'); c.fillStyle = g; c.fillRect(-1, -1, 2, 2); };
      for (const l of lamps) { c.setTransform(k * 4.2, 0, 0, k * 4.2, 128 + l.x * k, 128 + l.z * k); blob([0, 150, 0]); }
      for (let i = 1; i <= n; i++) {
        if (dark.has(i)) continue; const h = houseOrigin(i, n), co = Math.cos(h.angle), si = Math.sin(h.angle);
        for (const [x, z, w, d] of [[-2, 4.1, 1.3, 1.9], [2, 4.1, 1.3, 1.9], [4.1, 0, 1.9, 1.3], [-4.1, 0, 1.9, 1.3]]) { c.setTransform(k * co * w, -k * si * w, k * si * d, k * co * d, 128 + (h.x + x * co + z * si) * k, 128 + (h.z - x * si + z * co) * k); blob([210, 0, 0]); }
      }
      spillMap.needsUpdate = true;
    },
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
    s.uniforms.wind = wind; s.uniforms.snow = snow; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float snow;').replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb=mix(diffuseColor.rgb,vec3(.6,.66,.73),snow*.8);');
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
  const u = { top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() }, cloud: { value: new THREE.Color() }, warm: { value: new THREE.Color() }, sun: { value: new THREE.Vector3() }, moon: { value: new THREE.Vector3(-75, 95, 45).normalize() }, day: { value: 0 }, cover: { value: .5 }, time: wind, clouds: { value: clouds() } };
  const material = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: u,
    vertexShader: 'varying vec3 vP;void main(){vP=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `uniform vec3 top,bottom,cloud,warm,sun,moon;uniform float day,cover,time;uniform sampler2D clouds;varying vec3 vP;
    void main(){vec3 d=normalize(vP);float h=clamp(d.y,0.,1.);vec3 c=mix(bottom,top,pow(min(h*1.5,1.),.62));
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
  // Two rows of hills behind the forest, tinted like the haze in front of them.
  const hillPos = [], hillTint = [], hills = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide });
  for (const [r, low, high, tone, seed] of [[158, 21, 20, 1, 1.3], [128, 13, 13, .8, 4.1]]) {
    const top = (i) => { const a = i / 96 * Math.PI * 2; return low + high * (.5 + .28 * Math.sin(a * 5 + seed) + .16 * Math.sin(a * 11 + seed * 3) + .08 * Math.sin(a * 23 + seed)) * .8; }, at = (i, y) => { const a = i / 96 * Math.PI * 2; hillPos.push(Math.sin(a) * r, y, Math.cos(a) * r); const t = tone * (y > 0 ? .86 : 1.3); hillTint.push(t, t, t); };
    for (let i = 0; i < 96; i++) { at(i, -12); at(i + 1, -12); at(i, top(i)); at(i + 1, -12); at(i + 1, top(i + 1)); at(i, top(i)); }
  }
  const hillMesh = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(hillPos, 3)).setAttribute('color', new THREE.Float32BufferAttribute(hillTint, 3)), hills); hillMesh.renderOrder = 4; hillMesh.frustumCulled = false; scene.add(hillMesh);
  const colours = { hillDusk: new THREE.Color(0x4b4a72), hillDay: new THREE.Color(0x4f7a6c), hillNight: new THREE.Color(0x0c1a2a), cloudDay: new THREE.Color(0xf4f2ec), cloudNight: new THREE.Color(0x1b2836), warm: new THREE.Color(0xff8a4a) };
  return {
    /** day 0..1, sun = where the light comes from by day, gloom = cloud cover 0..1 */
    set(top, bottom, day, sun, gloom) {
      u.top.value.copy(top); u.bottom.value.copy(bottom); u.day.value = day; u.sun.value.copy(sun).normalize(); u.cover.value = .44 - gloom * .26;
      u.cloud.value.lerpColors(colours.cloudNight, colours.cloudDay, day).multiplyScalar(1 - gloom * .35);
      u.warm.value.copy(colours.warm).multiplyScalar(duskAmount(day) * .5 * (1 - gloom));
      hills.color.lerpColors(colours.hillNight, colours.hillDay, day).lerp(bottom, .45 + gloom * .25).lerp(colours.hillDusk, duskAmount(day) * .55);
      stars.material.opacity = Math.max(0, 1 - day * 2) * Math.max(0, 1 - gloom * 1.4); stars.visible = day < .5; moon.material.opacity = Math.max(0, 1 - day * 1.6) * (1 - gloom * .6); moon.visible = day < .62;
    },
  };
}
/** 0 at night and by day, 1 in between (evening and morning). */
export const duskAmount = (day) => Math.min(1, 5.3 * day * Math.max(0, 1 - day) * Math.max(0, 1 - day * .6));

// ---- Rain and snow ---------------------------------------------------------------------------------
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
  const flakes = []; for (let i = 0; i < 1500; i++) flakes.push(rand() * 36, rand() * 14, rand() * 36);
  const f = { time: { value: 0 }, eye: u.eye, tint: { value: new THREE.Color(0xe8f0fa) } };
  const flurry = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(flakes, 3)), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: f,
    vertexShader: 'uniform float time;uniform vec3 eye;varying float vA;void main(){vec3 p;float k=fract(position.x*7.3);p.y=mod(position.y-time*(.8+k*.5),14.);vec2 s=position.xz+vec2(sin(time*.7+position.z),cos(time*.6+position.x))*.6;p.xz=mod(s-eye.xz,36.)-18.+eye.xz;vec4 v=viewMatrix*vec4(p,1.);vA=1.-smoothstep(11.,18.,distance(p.xz,eye.xz));gl_PointSize=clamp((26.+k*26.)/max(.6,-v.z),1.5,9.);gl_Position=projectionMatrix*v;}',
    fragmentShader: 'uniform vec3 tint;varying float vA;void main(){float d=length(gl_PointCoord-.5);if(d>.5)discard;gl_FragColor=vec4(tint,vA*.85*(1.-smoothstep(.2,.5,d)));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }));
  flurry.frustumCulled = false; flurry.visible = false; scene.add(flurry);
  return { update(dt, weather, eye, sheltered) { const white = weather === 'SNOW' ? 1 : 0; snow.value += (white - snow.value) * Math.min(1, dt * .8); if (Math.abs(white - snow.value) < .005) snow.value = white; flurry.visible = !sheltered && white > 0; if (flurry.visible) { f.time.value += dt * 1.5; u.eye.value.copy(eye); } rain.visible = !sheltered && (weather === 'RAIN' || weather === 'STORM'); if (!rain.visible) return; const storm = weather === 'STORM'; u.time.value = (u.time.value + dt * (storm ? 27 : 19)) % 18; u.tilt.value = storm ? .16 : .06; u.eye.value.copy(eye); } };
}

// ---- Glow around street lamps ------------------------------------------------------------------------
export function createHalos(scene) {
  const geometry = new THREE.BufferGeometry(), material = new THREE.PointsMaterial({ map: glowTexture(), color: 0xffc878, size: 3.4, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
  const halos = new THREE.Points(geometry, material); halos.frustumCulled = false; scene.add(halos);
  const bulbGeometry = new THREE.BufferGeometry(), bulbMaterial = material.clone(); bulbMaterial.size = .62; const bulbs = new THREE.Points(bulbGeometry, bulbMaterial); bulbs.frustumCulled = false; scene.add(bulbs);
  // Light falling from each lamp: one open cone, brightest at the top and fading at its edges.
  const u = { strength: { value: 0 } }, shafts = new THREE.InstancedMesh(new THREE.CylinderGeometry(.16, 2.1, 4.35, 24, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: u,
    vertexShader: 'varying float vHigh;varying vec3 vN,vV;void main(){vHigh=uv.y;vec4 p=viewMatrix*instanceMatrix*vec4(position,1.);vN=normalize((viewMatrix*vec4(normal,0.)).xyz);vV=-p.xyz;gl_Position=projectionMatrix*p;}',
    fragmentShader: 'uniform float strength;varying float vHigh;varying vec3 vN,vV;void main(){float edge=abs(dot(normalize(vN),normalize(vV)));gl_FragColor=vec4(vec3(1.,.74,.4)*strength*pow(clamp(edge,0.,1.),2.2)*pow(clamp(vHigh,0.,1.),1.8)*smoothstep(.6,3.,length(vV)),1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' }), 12);
  // (Edge smoothing reads slightly past a shape's border, where uv goes below 0. The clamp keeps that from becoming a broken, glowing pixel.)
  shafts.frustumCulled = false; scene.add(shafts);
  // Bunting from lamp to lamp around the square, with small lights between the flags.
  const flags = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  flags.onBeforeCompile = (s) => { s.uniforms.wind = wind; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float wind;attribute float loose;').replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed+=normal*loose*sin(wind*2.4+position.x*1.7+position.z*1.3)*.09;'); };
  const bunting = new THREE.Mesh(new THREE.BufferGeometry(), flags); bunting.frustumCulled = false; scene.add(bunting);
  const CLOTH = [0xb5453a, 0xe0b04c, 0x4f7d6b, 0xe9dfc6, 0x4a6590].map((c) => new THREE.Color(c)), ROPE = new THREE.Color(0x3a2f24);
  function hang(lamps) {
    const pos = [], tint = [], nor = [], loose = [], lights = [], P = (p, c, n, l) => { pos.push(p.x, p.y, p.z); tint.push(c.r, c.g, c.b); nor.push(n.x, 0, n.z); loose.push(l); };
    const ring = lamps.map((l) => ({ ...l, a: Math.atan2(l.x, l.z) })).sort((a, b) => a.a - b.a), step = Math.PI * 2 / Math.max(4, lamps.length + 1);
    ring.forEach((from, i) => {
      const to = ring[(i + 1) % ring.length], gap = (to.a - from.a + Math.PI * 4) % (Math.PI * 2); if (gap < .1 || gap > step * 1.5) return; // no string across the noticeboard
      const A = new THREE.Vector3(from.x, 4.28, from.z), B = new THREE.Vector3(to.x, 4.28, to.z), len = A.distanceTo(B), side = B.clone().sub(A).normalize(), out = new THREE.Vector3(side.z, 0, -side.x), n = Math.max(6, Math.round(len / .52)), sag = Math.min(1, len * .11);
      const at = (t) => { const p = A.clone().lerp(B, t); p.y -= sag * 4 * t * (1 - t); return p; }, below = (p, d) => p.clone().setY(p.y - d);
      for (let k = 0; k < n; k++) {
        const a = at(k / n), b = at((k + 1) / n), a2 = below(a, .022), b2 = below(b, .022); for (const p of [a, a2, b, b, a2, b2]) P(p, ROPE, out, 0);
        if (k && k < n - 1) { const l = at((k + .2) / n), r = at((k + .8) / n), m = below(at((k + .5) / n), .36), c = CLOTH[(k + i) % CLOTH.length]; P(l, c, out, 0); P(m, c, out, 1); P(r, c, out, 0); }
        if (k) lights.push(a.x, a.y - .05, a.z);
      }
    });
    for (const g of [bunting.geometry, bulbGeometry]) g.dispose();
    bunting.geometry = new THREE.BufferGeometry(); for (const [name, list, size] of [['position', pos, 3], ['color', tint, 3], ['normal', nor, 3], ['loose', loose, 1]]) bunting.geometry.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
    bulbGeometry.setAttribute('position', new THREE.Float32BufferAttribute(lights, 3));
  }
  return {
    place(lamps) {
      const m = new THREE.Matrix4(); shafts.count = Math.min(12, lamps.length); lamps.slice(0, 12).forEach((l, i) => shafts.setMatrixAt(i, m.makeTranslation(l.x, l.y - 2.25, l.z))); shafts.instanceMatrix.needsUpdate = true; hang(lamps);
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(lamps.flatMap((l) => [l.x, l.y + .06, l.z]), 3));
    },
    /** @param thick how much the air catches the light: more in fog and rain */
    set(v, thick) { material.opacity = Math.min(1, v * (.5 + thick * .35)); bulbMaterial.opacity = v; u.strength.value = v * (.09 + thick * .12); halos.visible = bulbs.visible = shafts.visible = v > .01; },
  };
}
export function blowWind(dt) { wind.value += dt; }
