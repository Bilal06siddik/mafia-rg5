// The last steps of every frame: smooth edges, a soft glow around bright things, and the final colours.
// Made for weak graphics chips: the glow is computed on small copies of the picture and everything is joined in one final pass.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';

const LEVELS = 5, vertexShader = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const pass = (uniforms, fragmentShader, more = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, ...more });
const FOUR = 'uniform sampler2D map;uniform vec2 texel;varying vec2 vUv;vec3 four(float r){vec2 o=texel*r;return (texture2D(map,vUv+o).rgb+texture2D(map,vUv-o).rgb+texture2D(map,vUv+vec2(o.x,-o.y)).rgb+texture2D(map,vUv+vec2(-o.x,o.y)).rgb)*.25;}';

export function createPost(renderer, scene, camera) {
  const half = { type: THREE.HalfFloatType, depthBuffer: false }, shared = () => ({ map: { value: null }, texel: { value: new THREE.Vector2() } });
  const picture = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const glow = Array.from({ length: LEVELS }, () => new THREE.WebGLRenderTarget(1, 1, half));
  const bright = pass(shared(), `${FOUR}void main(){vec3 c=min(four(1.),vec3(12.));float l=dot(c,vec3(.2126,.7152,.0722));if(!(l>=0.))c=vec3(0.);gl_FragColor=vec4(c*smoothstep(.8,1.3,l),1.);}`);
  const down = pass(shared(), `${FOUR}void main(){gl_FragColor=vec4(four(1.),1.);}`);
  const up = pass(shared(), `${FOUR}void main(){gl_FragColor=vec4(four(1.)*.8,1.);}`, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  // The tiny noise hides the stripes a dark, smooth sky shows on most screens.
  const final = pass({ map: { value: picture.texture }, glow: { value: glow[0].texture }, strength: { value: .2 }, night: { value: 0 } },
    `uniform sampler2D map;uniform sampler2D glow;uniform float strength,night;varying vec2 vUv;
    void main(){gl_FragColor=vec4(texture2D(map,vUv).rgb+texture2D(glow,vUv).rgb*strength,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    // Colour grading: a little more contrast and colour, and cooler shadows at night.
    vec3 c=clamp(gl_FragColor.rgb,0.,1.);float l=dot(c,vec3(.299,.587,.114));c=mix(vec3(l),c,1.1);c=mix(c,c*c*(3.-2.*c),.2);
    float dark=(1.-l)*(1.-l);gl_FragColor.rgb=c+dark*mix(vec3(.012,.004,-.006),vec3(-.006,.004,.026),night);
    gl_FragColor.rgb+=(fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))))-.5)/255.;}`, { toneMapped: true });
  const quad = new FullScreenQuad();
  const draw = (material, from, to) => {
    if (from) { material.uniforms.map.value = from.texture; material.uniforms.texel.value.set(1 / from.width, 1 / from.height); }
    quad.material = material; renderer.setRenderTarget(to); quad.render(renderer);
  };
  return {
    picture,
    /** 4 = smooth edges, 0 = off */
    set smoothing(v) { if (picture.samples !== v) { picture.samples = v; picture.dispose(); } },
    set night(v) { final.uniforms.night.value = v; },
    set strength(v) { final.uniforms.strength.value = v; },
    setSize(w, h, ratio) {
      const W = Math.floor(w * ratio), H = Math.floor(h * ratio); picture.setSize(W, H);
      glow.forEach((t, i) => t.setSize(Math.max(1, W >> (i + 1)), Math.max(1, H >> (i + 1))));
    },
    render() {
      renderer.setRenderTarget(picture); renderer.render(scene, camera);
      const clear = renderer.autoClear; renderer.autoClear = false;
      draw(bright, picture, glow[0]);
      for (let i = 1; i < LEVELS; i++) draw(down, glow[i - 1], glow[i]);
      for (let i = LEVELS - 1; i > 0; i--) draw(up, glow[i], glow[i - 1]);
      draw(final, null, null); renderer.autoClear = clear;
    },
  };
}
