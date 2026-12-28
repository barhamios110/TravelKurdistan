// Light, haze and materials. The static city uses light baked in Blender Cycles:
//  lm_*  = sky light and bounced light,  sun_* = where the sun reaches (soft shadows).
// The sun itself stays "live", so bricks and roof grit still catch it through their normal maps.
import * as THREE from 'three';
export const b2t = p => new THREE.Vector3(p[0], p[2], -p[1]);           // Blender axes -> three.js axes
export const FOG = { cool: new THREE.Color(.40, .40, .48), warm: new THREE.Color(1.25, .72, .36), density: .0045 };

export function patchFog(sun) {
  const C = THREE.ShaderChunk, v = c => `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`, s = `vec3(${sun.x.toFixed(5)},${sun.y.toFixed(5)},${sun.z.toFixed(5)})`;
  C.fog_pars_vertex = `#ifdef USE_FOG\nvarying vec3 vFogPos;\n#endif`;
  C.fog_vertex = `#ifdef USE_FOG\nvFogPos = mvPosition.xyz;\n#endif`;
  C.fog_pars_fragment = `#ifdef USE_FOG\nuniform vec3 fogColor; uniform float fogDensity; varying vec3 vFogPos;\n#endif`;
  C.fog_fragment = `#ifdef USE_FOG
    float fd = length(vFogPos); vec3 fdir = (vec4(vFogPos / fd, 0.0) * viewMatrix).xyz;
    float fsun = pow(clamp(dot(fdir, ${s}) * .5 + .5, 0.0, 1.0), 5.0);
    float fdown = 1.0 + 1.1 * smoothstep(0.0, -0.9, fdir.y);                       // air is thicker down in the street
    float ffac = 1.0 - exp(-pow(fd * fogDensity * fdown, 1.25));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(${v(FOG.cool)}, ${v(FOG.warm)}, fsun), ffac);
  #endif`;
}

/** Static material: base colour + (normal.xy, roughness) texture + baked light + world-space dirt. */
export function bakedMaterial({ map, nrm, light, sun, maxI, noise, tile = 1, tint = [1, 1, 1], rough = 1, metal = 0, bump = 1, dirt = .5, grey = false }) {
  const m = new THREE.MeshStandardMaterial({ color: grey ? new THREE.Color(.42, .42, .42) : new THREE.Color(...tint), map: grey ? null : map, normalMap: grey ? null : nrm, roughness: rough, metalness: grey ? 0 : metal, lightMap: light, lightMapIntensity: Math.PI * maxI });
  if (m.normalMap) m.normalScale.set(bump, bump);
  m.customProgramCacheKey = () => 'baked' + (m.map ? 1 : 0) + (metal > .5 ? 1 : 0);
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { sunMap: { value: sun }, noiseMap: { value: noise }, tile: { value: 1 / tile }, dirt: { value: grey ? 0 : dirt } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vWN; uniform float tile;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
        #ifdef USE_MAP
          vMapUv = uv * tile;
        #endif
        #ifdef USE_NORMALMAP
          vNormalMapUv = uv * tile;
        #endif
        vW = (modelMatrix * vec4(position, 1.0)).xyz; vWN = mat3(modelMatrix) * normal;`);
    const B = THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= sunVis;')
      .replace('irradiance += getLightProbeIrradiance( lightProbe, geometryNormal );', '');
    const M = THREE.ShaderChunk.lights_fragment_maps.replace('iblIrradiance += getIBLIrradiance( geometryNormal );', '')
      .replace('irradiance += lightMapIrradiance;', 'irradiance += lightMapIrradiance * (1.0 + 1.1 * dot(normal - nonPerturbedNormal, normalize(mat3(viewMatrix) * vec3(.25, 1.0, .1))));')
      .replace('radiance += iblRadiance;', 'radiance += iblRadiance * clamp(dot(lightMapTexel.rgb, vec3(1.3)) , 0.0, 1.0);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vWN; uniform sampler2D sunMap, noiseMap; uniform float dirt;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 wn = abs(vWN); vec2 nuv = wn.y > .6 ? vW.xz * .043 : vec2(vW.x + vW.z, vW.y * .35) * .06;
        vec4 big = texture2D(noiseMap, nuv); vec4 mid = texture2D(noiseMap, nuv * 5.3 + .37);
        float grime = smoothstep(.42, .78, big.r * .62 + mid.g * .38);
        diffuseColor.rgb *= mix(vec3(1.0), vec3(.56, .52, .47), grime * dirt);
        diffuseColor.rgb *= 1.0 + (mid.b - .5) * .28 * dirt;`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness;
        #ifdef USE_NORMALMAP
          vec3 nrmTex = texture2D(normalMap, vNormalMapUv).xyz; roughnessFactor *= nrmTex.z;
        #endif
        roughnessFactor = clamp(roughnessFactor + (mid.r - .5) * .3 * dirt, .12, 1.0);`)
      .replace('#include <normal_fragment_maps>', `
        #ifdef USE_NORMALMAP
          vec3 mapN; mapN.xy = (nrmTex.xy * 2.0 - 1.0) * normalScale; mapN.z = sqrt(max(.05, 1.0 - dot(mapN.xy, mapN.xy))); normal = normalize(tbn * mapN);
        #endif`)
      .replace('#include <lights_fragment_begin>', 'float sunVis = texture2D(sunMap, vLightMapUv).r;\n' + B).replace('#include <lights_fragment_maps>', M);
  };
  return m;
}

/** Window panes: one picture atlas of rooms, with sky reflections on top. */
export function glassMaterial(atlas) {
  const m = new THREE.MeshStandardMaterial({ map: atlas, emissiveMap: atlas, emissive: new THREE.Color(1, 1, 1), roughness: .07, metalness: 0 });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW;')
      .replace('#include <emissivemap_fragment>', 'float lit = step(.875, vMapUv.x); totalEmissiveRadiance = lit * diffuseColor.rgb * vec3(1.5, .95, .5) * (.22 + 1.1 * fract(sin(floor(vW.y * .29) * 17.3 + floor((vW.x + vW.z) * .38) * 9.7) * 437.5)); diffuseColor.rgb *= .5;')
      .replace('#include <normal_fragment_maps>', 'vec2 wob = sin(vW.xz * 2.1 + vW.yy * 1.7) * .012 + sin(floor(vW.yy * .29) * 7.0 + floor((vW.x + vW.z) * .4) * 5.0) * .02; normal = normalize(normal + vec3(wob, 0.0));')
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= smoothstep(-14.0, -4.0, vW.y);').replace('irradiance += getLightProbeIrradiance( lightProbe, geometryNormal );', 'irradiance += .5 * getLightProbeIrradiance( lightProbe, geometryNormal );'))
      // glass low in the street mirrors the dark houses opposite, not the open sky
      .replace('#include <lights_fragment_maps>', THREE.ShaderChunk.lights_fragment_maps.replace('iblIrradiance += getIBLIrradiance( geometryNormal );', '').replace('radiance += iblRadiance;', `
        vec3 rw = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix); float open = clamp((vW.y + 10.0) / 16.0, 0.0, 1.0);
        radiance += iblRadiance * mix(vec3(.22, .19, .17), vec3(1.0), smoothstep(.55 - .5 * open, .8 - .5 * open, rw.y)) * 3.6;`));
  };
  return m;
}

/** 6 directions of measured light -> spherical harmonics for the walker, birds and leaves. */
export function cubeToSH(cube) {
  const ax = [[1, 0, 0], [-1, 0, 0], [0, 0, -1], [0, 0, 1], [0, 1, 0], [0, -1, 0]].map(a => new THREE.Vector3(...a)), N = 400, b = new Array(9), n = new THREE.Vector3(), sh = new THREE.SphericalHarmonics3();
  for (let i = 0; i < N; i++) {
    const y = 1 - 2 * (i + .5) / N, r = Math.sqrt(1 - y * y), a = i * 2.399963; n.set(r * Math.cos(a), y, r * Math.sin(a)); THREE.SphericalHarmonics3.getBasisAt(n, b);
    for (let k = 0; k < 6; k++) { const w = Math.max(0, n.dot(ax[k])) ** 2; if (w) for (let j = 0; j < 9; j++) { const A = j ? j < 4 ? 2 * Math.PI / 3 : Math.PI / 4 : Math.PI, f = w * b[j] * (4 * Math.PI / N) * Math.PI / A; sh.coefficients[j].x += cube[k][0] * f; sh.coefficients[j].y += cube[k][1] * f; sh.coefficients[j].z += cube[k][2] * f; } }
  }
  return sh;
}

export class Post {   // bloom, AgX tone mapping, colour grade, vignette, grain
  constructor(r) {
    this.r = r; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.q.frustumCulled = false; this.sc = new THREE.Scene().add(this.q); this.bloom = true;
    const V = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', M = (f, un) => new THREE.ShaderMaterial({ vertexShader: V, fragmentShader: 'varying vec2 u; uniform sampler2D t; uniform vec2 px;' + f, uniforms: { t: { value: null }, px: { value: new THREE.Vector2() }, ...un }, depthTest: false, depthWrite: false });
    this.down = M(`uniform float cut; void main(){ vec3 c = vec3(0.0); for(int i=0;i<4;i++){ vec2 o = vec2(i%2==0?-1.0:1.0, i<2?-1.0:1.0); c += min(texture2D(t, u + o*px).rgb, vec3(8.0)); } c *= .25; float l = max(c.r, max(c.g, c.b)); c *= cut > 0.0 ? smoothstep(cut, cut*2.2, l) : 1.0; gl_FragColor = vec4(c, 1.0); }`, { cut: { value: 0 } });
    this.up = M(`uniform sampler2D b; void main(){ vec3 c = texture2D(t,u).rgb*4.0; for(int i=0;i<4;i++){ vec2 o = vec2(i%2==0?-1.0:1.0, i<2?-1.0:1.0); c += texture2D(t,u+o*px*1.5).rgb*3.0; } gl_FragColor = vec4(c/16.0*.85 + texture2D(b,u).rgb, 1.0); }`, { b: { value: null } });
    this.fin = M(`uniform sampler2D b; uniform float bs, ex, time, fade, danger; uniform vec2 asp;
      #define saturate(a) clamp(a,0.0,1.0)
      ${THREE.ShaderChunk.tonemapping_pars_fragment.replace('#define saturate( a ) clamp( a, 0.0, 1.0 )', '')}
      float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
      void main(){
        vec2 c = u - .5; float r = dot(c*asp, c*asp);
        vec3 col = texture2D(t, u).rgb + texture2D(b, u).rgb * bs;
        col *= ex * (1.0 - .62*smoothstep(.12, .95, r) - danger*.5*smoothstep(.06,.7,r));
        col = AgXToneMapping(col);
        col = pow(col, vec3(1.0/2.2)); float l = dot(col, vec3(.2126,.7152,.0722));
        col = mix(vec3(l), col, 1.24);                                              // a little more colour
        col = mix(col, col*col*(3.0-2.0*col), .42);                                 // gentle contrast
        col += mix(vec3(-.006,.0,.016), vec3(.014,.004,-.014), smoothstep(.15,.75,l));   // cool shadows, warm lights
        col += (h(u*vec2(917.0,653.0)+time) - .5) * .013;
        gl_FragColor = vec4(col * fade, 1.0);
      }`, { b: { value: null }, bs: { value: .055 }, ex: { value: 1.14 }, time: { value: 0 }, fade: { value: 1 }, danger: { value: 0 }, asp: { value: new THREE.Vector2(1, 1) } });
    this.fin.uniforms.toneMappingExposure = { value: 1 }; this.mips = [];
  }
  size(w, h, samples) {
    this.rt?.dispose(); this.mips.forEach(m => m.dispose()); const o = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.rt = new THREE.WebGLRenderTarget(w, h, { ...o, samples }); this.mips = [];
    for (let i = 0, s = 2; i < 5; i++, s *= 2) this.mips.push(new THREE.WebGLRenderTarget(Math.max(1, w / s | 0), Math.max(1, h / s | 0), { ...o, depthBuffer: false }));
    const a = w / h; this.fin.uniforms.asp.value.set(a > 1 ? a * .8 : 1, a > 1 ? 1 : .8 / a);
  }
  pass(m, src, dst) { m.uniforms.t.value = src.texture; m.uniforms.px.value.set(1 / src.width, 1 / src.height); this.q.material = m; this.r.setRenderTarget(dst); this.r.render(this.sc, this.cam); }
  render(scene, cam, time) {
    const r = this.r, M = this.mips; r.setRenderTarget(this.rt); r.render(scene, cam);
    const calls = r.info.render.calls, tris = r.info.render.triangles;
    if (this.bloom) {
      M.forEach((m, i) => { this.down.uniforms.cut.value = i ? 0 : 1.3; this.pass(this.down, i ? M[i - 1] : this.rt, m); });
      this.upT ??= []; let src = M[4];
      for (let i = 3; i >= 0; i--) { const k = this.upT[i] ??= M[i].clone(); if (k.width !== M[i].width || k.height !== M[i].height) k.setSize(M[i].width, M[i].height); this.up.uniforms.b.value = M[i].texture; this.pass(this.up, src, k); src = k; }
      this.fin.uniforms.b.value = src.texture;
    }
    this.fin.uniforms.bs.value = this.bloom ? .055 : 0; this.fin.uniforms.time.value = time % 10; this.pass(this.fin, this.rt, null); return { calls, tris };
  }
}
