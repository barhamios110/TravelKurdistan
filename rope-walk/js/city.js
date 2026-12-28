// Loads the baked city and adds the parts that move or repeat: skyline, plants, lamps, birds, dust.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { bakedMaterial, glassMaterial, cubeToSH, b2t, patchFog, FOG } from './env.js';

// set = texture family, tile = metres covered by one repeat
const W = [1, 1, 1], MATS = {
  brick_red: { set: 'brick', tile: 2.2, tint: [.82, .72, .68], dirt: .75 }, brick_brown: { set: 'brickb', tile: 1.9, tint: [.62, .36, .24], dirt: .7 }, brick_grey: { set: 'brickb', tile: 1.9, tint: [.86, .74, .62], dirt: .8 },
  plaster: { set: 'plaster', tile: 3, tint: [1.45, 1.16, .80], dirt: .8 }, limestone: { set: 'stone', tile: 2.4, tint: [1.15, 1.02, .84], dirt: .7 }, concrete: { set: 'concrete', tile: 2.5, tint: [.92, .86, .78], dirt: .75 },
  roof: { set: 'roof', tile: 3.4, tint: [3.0, 2.9, 2.7], dirt: .9 }, gravel: { set: 'gravel', tile: 1.3, tint: [.62, .56, .5], dirt: .6 }, asphalt: { set: 'asphalt', tile: 4, tint: [.8, .8, .8], dirt: .7 }, paving: { set: 'paving', tile: 2, tint: W, dirt: .7 },
  wood: { set: 'wood', tile: 1.2, tint: [1.55, 1.3, 1.05], dirt: .6 }, door: { set: 'wood', tile: 1.2, tint: [.4, .95, 1.25], dirt: .5 }, shutter: { set: 'wood', tile: 1, tint: [.33, .78, .75], dirt: .6 }, frame_wood: { set: 'wood', tile: 1, tint: [.62, .5, .42], dirt: .4 },
  iron: { set: 'metal', tile: 1, tint: [.13, .13, .14], dirt: .5, rough: .8 }, metal_dark: { set: 'metal', tile: 1, tint: [.2, .2, .21], dirt: .5 }, metal_white: { set: 'metal', tile: 1.2, tint: [1.5, 1.46, 1.36], dirt: .7 }, metal_red: { set: 'metal', tile: 1, tint: [1.0, .12, .08], dirt: .6 },
  metal_galv: { set: 'metal', tile: 1.4, tint: [1.4, 1.42, 1.45], dirt: .5, metal: 1, rough: .85 }, frame_white: { set: 'metal', tile: 1, tint: [1.5, 1.42, 1.28], dirt: .5 }, frame_dark: { set: 'metal', tile: 1, tint: [.09, .09, .1], dirt: .3 },
  terracotta: { set: 'concrete', tile: 1.2, tint: [1.05, .44, .24], dirt: .5 }, soil: { set: 'gravel', tile: .8, tint: [.3, .2, .14], dirt: .3 }, bark: { set: 'wood', tile: .8, tint: [.5, .5, .48], dirt: .4 }, rope: { set: 'fabric', tile: .2, tint: [1.4, 1.05, .62], dirt: .2 },
  cloth_red: { set: 'fabric', tile: .4, tint: [.95, .15, .1], dirt: .3 }, cloth_cream: { set: 'fabric', tile: .4, tint: [1.4, 1.2, .9], dirt: .5 }, cloth_green: { set: 'fabric', tile: .4, tint: [.2, .5, .34], dirt: .3 },
  rubber: { set: 'asphalt', tile: 1, tint: [.35, .35, .35], dirt: 0 }, paint: { set: 'asphalt', tile: 3, tint: [6.5, 6.4, 6], dirt: .9 }, car_glass: { set: null, tint: [.03, .035, .04], rough: .1 },
  car_white: { set: null, tint: [.62, .62, .6], rough: .3 }, car_blue: { set: null, tint: [.05, .11, .25], rough: .3 }, car_grey: { set: null, tint: [.2, .21, .22], rough: .3 }, car_red: { set: null, tint: [.4, .045, .035], rough: .3 } };

export const rnd = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(4242);
const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
function merge(list) {  // [{pos, nor, uv, col, idx}] -> one geometry
  const g = new THREE.BufferGeometry(), P = [], N = [], U = [], I = [], C = []; let b = 0;
  for (const m of list) { P.push(...m.attributes.position.array); N.push(...m.attributes.normal.array); U.push(...m.attributes.uv.array); if (m.attributes.color) C.push(...m.attributes.color.array); const ix = m.index ? m.index.array : [...Array(m.attributes.position.count).keys()]; for (const i of ix) I.push(i + b); b += m.attributes.position.count; }
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); if (C.length) g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); return g;
}

export async function loadCity(renderer, scene, progress, grey) {
  const info = await (await fetch('assets/scene.json')).json(), sun = b2t(info.sun).normalize(); patchFog(sun);
  const man = new THREE.LoadingManager(); man.onProgress = (_, a, b) => progress(a / Math.max(b, 24));
  const K = new KTX2Loader(man).setTranscoderPath('vendor/basis/').detectSupport(renderer), aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const tex = (n, srgb, clamp) => K.loadAsync(`assets/${n}.ktx2`).then(t => { t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; t.anisotropy = clamp ? 1 : aniso; t.needsUpdate = true; return t; });
  const img = (n) => new THREE.TextureLoader(man).loadAsync(`assets/${n}`);
  const gl = new GLTFLoader(man).setMeshoptDecoder(MeshoptDecoder), sets = [...new Set(Object.values(MATS).map(m => m.set).filter(Boolean))];
  const [glb, walker, pig, noise, rooms, sky, ...L] = await Promise.all([gl.loadAsync('assets/scene.glb'), gl.loadAsync('assets/walker.glb'), gl.loadAsync('assets/pigeon.glb'), tex('noise', false), tex('rooms', true, true), img('sky.jpg'), tex('lm_far', true, true), tex('sun_far', false, true), tex('lm_near', true, true), tex('sun_near', false, true)]);
  const S = {}; await Promise.all(sets.flatMap(s => [tex(s + '_c', true).then(t => (S[s] ??= {}).c = t), tex(s + '_n', false).then(t => (S[s] ??= {}).n = t)]));
  const WT = {}; await Promise.all(['body', 'head'].flatMap(p => [['c', true], ['n', false], ['r', false]].map(([k, c]) => tex(`walker_${p}_${k}`, c, true).then(t => WT[p + k] = t))));
  L.forEach(t => t.channel = 1); pigeonGlb = pig;

  // sky and reflections
  sky.colorSpace = THREE.SRGBColorSpace; sky.mapping = THREE.EquirectangularReflectionMapping; scene.background = sky; scene.backgroundIntensity = info.skyMax;
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromEquirectangular(sky).texture; scene.environmentIntensity = info.skyMax; pm.dispose();
  scene.fog = new THREE.FogExp2(0xffffff, FOG.density);

  const light = new THREE.DirectionalLight(new THREE.Color(...info.sunC), info.sunE); light.castShadow = true; light.shadow.mapSize.set(1024, 1024); Object.assign(light.shadow.camera, { left: -4, right: 4, top: 3, bottom: -3, near: 1, far: 60 }); light.shadow.bias = -.0006; light.shadow.normalBias = .012; light.shadow.radius = 3; scene.add(light, light.target);
  const probe = new THREE.LightProbe(); scene.add(probe); const SH = info.cube.map(cubeToSH), Z = info.probes.map(p => -p[1]);

  const cache = {}, glass = glassMaterial(rooms); if (grey) { glass.map = null; glass.emissive.set(0); glass.color.set(.2, .2, .2); glass.emissiveMap = null; }
  glb.scene.traverse(o => {
    if (!o.isMesh) return; const mat = o.material.name.replace('x_', ''), at = o.name.match(/^(far|near|none)/)[0], k = mat + at; o.matrixAutoUpdate = false; o.updateMatrix(); o.receiveShadow = at === 'near';
    if (mat === 'glass') { o.material = grey ? new THREE.MeshStandardMaterial({ color: 0x555555, roughness: .4 }) : glass; return; }
    const d = MATS[mat]; if (!d) { console.warn('no material', mat); return; }
    const t = S[d.set] || {}, near = at === 'near';
    o.material = cache[k] ??= bakedMaterial({ ...d, map: t.c, nrm: t.n, light: L[near ? 2 : 0], sun: L[near ? 3 : 1], maxI: info.maxI, noise, grey });
  });
  scene.add(glb.scene);

  addSkyline(scene, sun); const foliage = addPlants(scene, info); addTerrace(scene);
  return { info, sun, light, walker, WT, noise, foliage, S,
    /** Light around the walker at z, interpolated between the measured points. */
    probeAt(z) { let i = 0; while (i < Z.length - 2 && z < Z[i + 1]) i++; const t = THREE.MathUtils.clamp((Z[i] - z) / (Z[i] - Z[i + 1]), 0, 1); probe.sh.copy(SH[i]).lerp(SH[i + 1], t); } };
}

function addSkyline(scene, sun) {
  const T = canvas(512, 512, (c, w, h) => { c.fillStyle = '#8d8276'; c.fillRect(0, 0, w, h); for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const v = 30 + rnd() * 45; c.fillStyle = rnd() < .1 ? '#ffc46a' : `rgb(${v},${v * 1.05},${v * 1.2})`; c.fillRect(x * 32 + 8, y * 32 + 6, 16, 20); c.fillStyle = 'rgba(255,255,255,.14)'; c.fillRect(x * 32 + 6, y * 32 + 26, 20, 2); } for (let i = 0; i < 300; i++) { c.fillStyle = `rgba(20,15,10,${rnd() * .08})`; c.fillRect(rnd() * w, rnd() * h, 3 + rnd() * 20, 30 + rnd() * 160); } });
  T.wrapS = T.wrapT = THREE.RepeatWrapping; const list = [], tint = new THREE.Color(), pal = [0xb99a7c, 0xa8a199, 0x9a6a52, 0xc4b49a, 0x7f7a78, 0xb0897a];
  for (let i = 0; i < 190; i++) {
    const a = rnd() * 6.283, r = 62 + rnd() ** .7 * 330, x = Math.cos(a) * r, z = -18 + Math.sin(a) * r, w = 14 + rnd() * 16, d = 14 + rnd() * 16, tall = rnd() < .12, h = 24 + rnd() * 24 + (tall ? 28 + rnd() * 45 : 0) - (z > -18 ? 0 : 0);
    if (Math.abs(x) < 17 + w / 2 && z < 18 + d / 2 && z > -60 - d / 2) continue; if (Math.abs(x) < 40 && z < 40 && z > -58 - d / 2) continue;
    const toSun = x * sun.x + (z + 18) * sun.z > r * .55 * Math.hypot(sun.x, sun.z) * 1, H = toSun ? Math.min(h, 46) : h;      // keep the sun's path open
    for (const [ww, hh, dd, up] of [[w, H, d, 0], ...(rnd() < .6 ? [[w * .35, 4, d * .3, H]] : [])]) {
      const g = new THREE.BoxGeometry(ww, hh, dd), u = g.attributes.uv, n = g.attributes.normal, col = new Float32Array(u.count * 3); tint.setHex(pal[i % pal.length]).multiplyScalar(.75 + rnd() * .4);
      for (let k = 0; k < u.count; k++) { const s = Math.abs(n.getX(k)) > .5 ? dd : ww, roof = n.getY(k) > .5; u.setXY(k, roof ? .02 : Math.round(u.getX(k) * s / 3) / 16, roof ? .01 : Math.round(u.getY(k) * hh / 3.4) / 16); const ao = roof ? .8 : .45 + .55 * (g.attributes.position.getY(k) > 0 ? 1 : 0); col.set([tint.r * ao, tint.g * ao, tint.b * ao], k * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.translate(x, -38 + up + hh / 2, z); list.push(g);
    }
  }
  const far = new THREE.Mesh(new THREE.RingGeometry(44, 850, 48).rotateX(-Math.PI / 2).translate(0, -38.2, -18), new THREE.MeshStandardMaterial({ color: 0x4a443e, roughness: 1 })); far.matrixAutoUpdate = false; scene.add(far);
  const m = new THREE.Mesh(merge(list), new THREE.MeshStandardMaterial({ map: T, vertexColors: true, roughness: .9, envMapIntensity: .5 })); m.matrixAutoUpdate = false; scene.add(m);
}

function addPlants(scene, info) {
  const leaf = canvas(256, 256, (c, w) => { for (let i = 0; i < 46; i++) { const x = 30 + rnd() * (w - 60), y = 30 + rnd() * (w - 60), s = 11 + rnd() * 13, a = rnd() * 6.28, g = 70 + rnd() * 75; c.save(); c.translate(x, y); c.rotate(a); c.fillStyle = `rgb(${g * .62},${g},${g * .3})`; c.beginPath(); c.moveTo(-s, 0); c.quadraticCurveTo(0, -s * .75, s, 0); c.quadraticCurveTo(0, s * .75, -s, 0); c.fill(); c.strokeStyle = 'rgba(210,220,150,.35)'; c.beginPath(); c.moveTo(-s, 0); c.lineTo(s, 0); c.stroke(); c.restore(); } });
  const cards = [], q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < 26; i++) { const g = new THREE.PlaneGeometry(.95, .95); v.set(rnd() - .5, rnd() - .3, rnd() - .5).normalize(); q.setFromEuler(new THREE.Euler(rnd() * 6, rnd() * 6, rnd() * 6)); g.applyMatrix4(new THREE.Matrix4().compose(v.clone().multiplyScalar(.12 + rnd() * .3), q, one)); const p = g.attributes.position, n = g.attributes.normal; for (let k = 0; k < 4; k++) { v.fromBufferAttribute(p, k).normalize(); n.setXYZ(k, v.x, v.y + .25, v.z); } cards.push(g); }
  const g = merge(cards), time = { value: 0 };
  const mk = (sunK) => { const m = new THREE.MeshStandardMaterial({ map: leaf, alphaTest: .45, side: THREE.DoubleSide, roughness: .75, envMapIntensity: .3 }); m.customProgramCacheKey = () => 'leaf' + sunK; m.onBeforeCompile = s => { s.uniforms.time = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float time;').replace('#include <begin_vertex>', 'vec3 transformed = position; float ph = instanceMatrix[3].x * 3.0 + instanceMatrix[3].z; transformed.xz += sin(time * 2.1 + ph + position.yx * 4.0) * .035 * (position.y + .5);');
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);').replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', `getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= ${sunK};`)); }; return m; };
  const put = (list, mat) => { const m = new THREE.InstancedMesh(g, mat, list.length), M = new THREE.Matrix4(); list.forEach(([p, s], i) => { q.setFromEuler(new THREE.Euler(0, rnd() * 6.28, 0)); m.setMatrixAt(i, M.compose(p, q, v.set(s * (.9 + rnd() * .2), s, s * (.9 + rnd() * .2)))); m.setColorAt(i, new THREE.Color().setHSL(.2 + rnd() * .08, .2, .72 + rnd() * .2)); }); m.computeBoundingSphere(); scene.add(m); };
  const A = [], B = [];
  for (const [p, s, w, ax] of info.plants) { const n = Math.max(1, Math.round(w / (s * .55))); for (let i = 0; i < n; i++) { const t = n > 1 ? (i / (n - 1) - .5) * w * .85 : 0, c = b2t(p); c.y += s * .36; ax ? c.x += t : c.z += t; (c.y > -9 ? A : B).push([c, s * (.8 + rnd() * .4)]); } }
  for (const [x, y, z, r] of info.trees) for (let i = 0; i < 9; i++) { const c = b2t([x, y, z]); c.add(v.set(rnd() - .5, (rnd() - .4) * .8, rnd() - .5).multiplyScalar(r * 1.7)); B.push([c, r * (.9 + rnd() * .5)]); }
  put(A, mk('1.0')); put(B, mk('.12')); return time;
}

function addTerrace(scene) {   // string lights, small flags and washing on the far roof
  const pt = (x, y, z) => new THREE.Vector3(x, z, -y), wires = [[pt(-5.4, 37.4, 3.25), pt(5.4, 37.4, 3.25)], [pt(-5.4, 37.4, 3.25), pt(-5.4, 43.4, 3.05)], [pt(5.4, 37.4, 3.25), pt(1.2, 43.4, 3.05)], [pt(-5.4, 43.4, 3.05), pt(1.2, 43.4, 3.05)], [pt(-5.4, 37.4, 3.2), pt(1.2, 43.4, 3)]], bulbs = [], flags = [], lines = [];
  const at = (a, b, t, s) => a.clone().lerp(b, t).add(new THREE.Vector3(0, -s * 4 * t * (1 - t), 0));
  wires.forEach(([a, b], k) => { const c = [...Array(17).keys()].map(i => at(a, b, i / 16, .42)); lines.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(c), 32, .008, 4)); const n = Math.round(a.distanceTo(b) / .62); if (k !== 1) for (let i = 1; i < n; i++) bulbs.push(at(a, b, i / n, .42)); });
  const A = pt(-5.4, 43.38, 2.6), B = pt(1.2, 43.38, 2.6); lines.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([...Array(17).keys()].map(i => at(A, B, i / 16, .3))), 32, .006, 4)); for (let i = 0; i < 17; i++) flags.push(at(A, B, (i + .7) / 17.4, .3));
  scene.add(new THREE.Mesh(merge(lines), new THREE.MeshStandardMaterial({ color: 0x15130f, roughness: .8 })));
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), im = new THREE.InstancedMesh(new THREE.SphereGeometry(.036, 10, 8).translate(0, -.075, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(4.2, 2.3, .85) }), bulbs.length), cap = new THREE.InstancedMesh(new THREE.CylinderGeometry(.016, .02, .05, 8).translate(0, -.02, 0), new THREE.MeshStandardMaterial({ color: 0x1b1a18 }), bulbs.length);
  bulbs.forEach((p, i) => { M.compose(p, q, one); im.setMatrixAt(i, M); cap.setMatrixAt(i, M); }); scene.add(im, cap);
  const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute([-.15, 0, 0, 0, -.36, .02, .15, 0, 0], 3)); f.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, .5, 1, 1, 0], 2)); f.setIndex([0, 1, 2]); f.computeVertexNormals();
  const fm = new THREE.InstancedMesh(f, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .85 }), flags.length), cols = [0x8e2f23, 0xc9a24e, 0xb9ad97, 0x2f5a58]; flags.forEach((p, i) => { q.setFromEuler(new THREE.Euler((rnd() - .5) * .5, (rnd() - .5) * .3, (rnd() - .5) * .1)); fm.setMatrixAt(i, M.compose(p, q, one)); fm.setColorAt(i, new THREE.Color(cols[i % 4])); }); scene.add(fm);
}

let pigeonGlb;
/** Sculpted pigeon: folded wings while it sits, two-part flapping wings in the air. */
export function makePigeon() {
  const O = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .72 }), part = n => { const m = new THREE.Mesh(pigeonGlb.scene.getObjectByName(n).geometry, mat); O.add(m); return m; }, body = part('body'), fold = part('folded');
  const col = new THREE.Color(), wmat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: .8 });
  // wing surface: span x, chord z; long dark flight feathers along the back edge
  const sheet = (len, c0, c1, outer) => { const NX = outer ? 9 : 5, NZ = 6, P = [], C = [], I = []; for (let i = 0; i <= NX; i++) for (let k = 0; k <= NZ; k++) { const u = i / NX, v = k / NZ, tip = outer ? Math.sqrt(Math.max(0, 1 - u * u * .96)) : 1, ch = lerp(c0, c1, u) * (outer ? .35 + .65 * tip : 1), finger = outer && k === NZ ? (i % 2 ? .016 : 0) : k === NZ && i % 2 ? .006 : 0; P.push(u * len, .012 * Math.sin(v * 2.6) * (1 - .4 * u), -.045 + v * ch - finger + (outer ? u * u * .05 : 0)); const dark = v > .62 || (outer && u > .5); col.setRGB(...(dark ? [.035, .036, .042] : [.25, .255, .265])).multiplyScalar(.8 + rnd() * .4); C.push(col.r, col.g, col.b); } for (let i = 0; i < NX; i++) for (let k = 0; k < NZ; k++) { const j = i * (NZ + 1) + k; I.push(j, j + 1, j + NZ + 1, j + 1, j + NZ + 2, j + NZ + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I); g.computeVertexNormals(); return new THREE.Mesh(g, wmat); };
  const wings = [1, -1].map(s => { const a = new THREE.Group(), b = new THREE.Group(), x = sheet(.13, .12, .125, false), y = sheet(.2, .125, .07, true); x.scale.x = y.scale.x = s; a.add(x, b); b.position.x = .13 * s; b.add(y); a.position.set(.036 * s, .135, -.015); O.add(a); return { a, b, s }; });
  O.traverse(o => { if (o.isMesh) o.castShadow = true; });
  O.flap = (ph, amp, sit = 0) => { fold.visible = !!sit; for (const w of wings) { w.a.visible = !sit; w.a.rotation.z = w.s * (Math.sin(ph) * amp + .15); w.b.rotation.z = w.s * (Math.sin(ph - 1.1) * amp * .7 - .1); w.a.rotation.x = -.25 * Math.cos(ph); } };
  return O;
}
const lerp = THREE.MathUtils.lerp;
