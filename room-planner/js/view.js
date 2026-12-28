// The 3D view: room shell, light, camera, picking, and slow refinement of the picture while nothing moves.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildItem, floorMaterial, lampGlow, setOnTexture } from './furniture.js';
import { KINDS, FLOORS } from './catalog.js';

const TH = .12, SAMPLES = 72;
export const wallR = [0, -Math.PI / 2, Math.PI, Math.PI / 2];
export const wallLen = (s, i) => i % 2 ? s.l : s.w;
export const wallNormal = i => [[0, 1], [-1, 0], [0, -1], [1, 0]][i];
// point on a wall: u metres from its middle, `off` metres into the room
export function onWall(s, i, u, off = 0) {
  const [nx, nz] = wallNormal(i), D = (i % 2 ? s.w : s.l) / 2 - off;
  return [-nx * D + nz * u, -nz * D - nx * u];
}
export const toU = (i, x, z) => { const [nx, nz] = wallNormal(i); return nz * x - nx * z; };

let R, scene, cam, ctl, S, canvas, dirty = true, n = 0, accum, sampleRT, quad, quadCam, copyMat, showMat, night = false, mode = '3d';
let sun, dome, spots = [], shell, ghosts, itemsG, outline, ceiling, walls = [], shadowsDirty = true, pr = 1, stageW = 0, stageH = 0;
const eye = { x: 0, z: 0, yaw: 0, pitch: -.12 }, items = new Map(), ray = new THREE.Raycaster();
export const onFrame = { f: null }, info = () => ({ n, calls: R.info.render.calls, tris: R.info.render.triangles, pr });
export const camera = () => cam, getMode = () => mode;

export function init(cv) {
  canvas = cv;
  R = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  R.toneMapping = THREE.NeutralToneMapping; R.toneMappingExposure = 1.08; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; R.shadowMap.autoUpdate = false; R.info.autoReset = false;
  scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(32, 1, .05, 80);
  const pm = new THREE.PMREMGenerator(R); scene.environment = pm.fromScene(new RoomEnvironment(), .04).texture; pm.dispose();
  ctl = new OrbitControls(cam, canvas); ctl.enableDamping = true; ctl.dampingFactor = .12; ctl.maxPolarAngle = 1.5; ctl.minDistance = 1.5; ctl.maxDistance = 40; ctl.rotateSpeed = .7;
  ctl.addEventListener('change', () => { n = 0; dirty = true; });
  dome = new THREE.DirectionalLight('#fdfaf4', 1); sun = new THREE.DirectionalLight('#ffdcae', 0);
  const big = Math.min(screen.width, screen.height) > 700;
  for (const L of [dome, sun]) { L.castShadow = true; L.shadow.mapSize.setScalar(big ? 2048 : 1024); L.shadow.bias = -.0004; L.shadow.normalBias = .012; L.shadow.radius = 3; scene.add(L, L.target); }
  for (let i = 0; i < 3; i++) { const p = new THREE.PointLight('#ffc58a', 0, 9, 1.7); spots.push(p); scene.add(p); }
  itemsG = new THREE.Group(); outline = new THREE.Group(); scene.add(itemsG, outline);
  quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false;
  const vs = 'varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0., 1.); }';
  copyMat = new THREE.ShaderMaterial({ uniforms: { t: { value: null }, a: { value: 1 } }, vertexShader: vs, fragmentShader: 'uniform sampler2D t; uniform float a; varying vec2 v; void main(){ gl_FragColor = vec4(min(texture2D(t, v).rgb, vec3(12.)), a); }', transparent: true, depthTest: false, depthWrite: false, toneMapped: false });
  showMat = new THREE.ShaderMaterial({ uniforms: { t: { value: null } }, vertexShader: vs, fragmentShader: 'uniform sampler2D t; varying vec2 v;\nvoid main(){ gl_FragColor = vec4(texture2D(t, v).rgb, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}', depthTest: false, depthWrite: false });
  const rt = o => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, ...o }); accum = rt({ depthBuffer: false }); sampleRT = rt({});
  setOnTexture(() => touch());
  new ResizeObserver(resize).observe(canvas.parentElement);
  requestAnimationFrame(loop);
}
let plainBg = null, softBg = null;
export function setStage(color) { // the soft picture goes through tone mapping, the direct one does not: prepare a colour that ends up the same
  plainBg = new THREE.Color(color); const m = Math.min(plainBg.r, plainBg.g, plainBg.b), off = m > .04 ? .04 : Math.sqrt(m / 6.25) - m, e = R.toneMappingExposure; softBg = new THREE.Color().setRGB((plainBg.r + off) / e, (plainBg.g + off) / e, (plainBg.b + off) / e, THREE.LinearSRGBColorSpace); scene.background = plainBg; touch();
}
export function touch(sh = true) { dirty = true; n = 0; if (sh) shadowsDirty = true; }
function resize() {
  const r = canvas.parentElement.getBoundingClientRect(); if (r.width < 2 || r.height < 2) return;
  const first = !stageW; stageW = r.width; stageH = r.height; pr = first ? Math.min(devicePixelRatio || 1, 2) : pr; applySize(); if (S) frame(first);
}
export function fit(w, h, edge = 120) { stageW = w; stageH = h; applySize(); frame(true, edge); }
function applySize() {
  R.setPixelRatio(pr); R.setSize(stageW, stageH, false); const w = canvas.width, h = canvas.height; accum.setSize(w, h); sampleRT.setSize(w, h);
  cam.aspect = stageW / stageH; cam.updateProjectionMatrix(); touch(false);
}

// ---------- room ----------
const frameMat = new THREE.MeshStandardMaterial({ color: '#efeeea', roughness: .4 }), wallMat = new THREE.MeshStandardMaterial({ roughness: .93 }), cutMat = new THREE.MeshStandardMaterial({ color: '#8c8480', roughness: 1 }), ceilMat = new THREE.MeshStandardMaterial({ color: '#f1efea', emissive: '#f1ede6', roughness: 1, side: THREE.BackSide });
const doorMat = new THREE.MeshStandardMaterial({ color: '#dedad2', roughness: .5 }), steel = new THREE.MeshStandardMaterial({ color: '#8d8c88', metalness: 1, roughness: .3 });
const ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, shadowSide: THREE.FrontSide }), sky = new THREE.MeshBasicMaterial({ color: '#dfeaf2', toneMapped: false });
const bx = (w, h, d, x, y, z, m) => { const e = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); e.position.set(x, y, z); e.receiveShadow = true; return e; };
const free = o => o && o.traverse(e => e.geometry && !e.geometry.userData.shared && e.geometry.dispose());

export function setRoom(s, refit) {
  S = s; if (shell) { scene.remove(shell, ghosts); free(shell); free(ghosts); }
  shell = new THREE.Group(); ghosts = new THREE.Group(); walls = [];
  wallMat.color.set(s.wall);
  const fg = new THREE.PlaneGeometry(s.w, s.l), uv = fg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * s.w, uv.getY(i) * s.l);
  const fl = new THREE.Mesh(fg, floorMaterial(s.floor, FLOORS[s.floor].size)); fl.rotation.x = -Math.PI / 2; fl.receiveShadow = true; fl.name = 'floor'; shell.add(fl);
  const slab = bx(s.w + 2 * TH, .1, s.l + 2 * TH, 0, -.052, 0, cutMat); slab.name = 'slab'; shell.add(slab);
  ceiling = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.l), ceilMat); ceiling.rotation.x = -Math.PI / 2; ceiling.position.y = s.h; ceiling.visible = false; shell.add(ceiling);
  // a lid that only the sun sees: daylight enters through windows, while soft light still comes from above
  const lid = new THREE.Mesh(new THREE.BoxGeometry(s.w + .4, .02, s.l + .4), ghost); lid.position.y = s.h + .02; lid.castShadow = true; lid.onBeforeShadow = (_r, _o, _c, sc) => lid.geometry.setDrawRange(0, sc === sun.shadow.camera ? Infinity : 0); ghosts.add(lid);
  for (let i = 0; i < 4; i++) {
    const len = wallLen(s, i), g = new THREE.Group(), c = new THREE.Group(), low = new THREE.Group(), [x, z] = onWall(s, i, 0);
    for (const k of [g, c, low]) { k.position.set(x, 0, z); k.rotation.y = wallR[i]; }
    const sh = new THREE.Shape([[-len / 2, 0], [len / 2 + TH, 0], [len / 2 + TH, s.h], [-len / 2, s.h]].map(p => new THREE.Vector2(...p)));
    const ops = s.openings.filter(o => o.wall === i);
    for (const o of ops) { const a = o.u - o.w / 2, b = o.u + o.w / 2, y0 = Math.max(o.sill, .001), y1 = o.sill + o.h; sh.holes.push(new THREE.Path([[a, y0], [a, y1], [b, y1], [b, y0]].map(p => new THREE.Vector2(...p)))); }
    const geo = new THREE.ExtrudeGeometry(sh, { depth: TH, bevelEnabled: false }); geo.translate(0, 0, -TH);
    const m = new THREE.Mesh(geo, [wallMat, wallMat]); m.receiveShadow = true; g.add(m);
    const top = bx(len + TH, .012, TH, TH / 2, s.h + .004, -TH / 2, cutMat); g.add(top);
    const cg = new THREE.Mesh(geo, ghost); cg.castShadow = true; c.add(cg);
    low.add(bx(len + TH, .05, TH, TH / 2, .025, -TH / 2, cutMat)); low.visible = false;
    let from = -len / 2; for (const o of [...ops.filter(o => !o.sill).sort((a, b) => a.u - b.u), { u: len / 2, w: 0 }]) { const to = o.u - o.w / 2 - (o.w ? .06 : 0); if (to - from > .02) g.add(bx(to - from, .075, .014, (from + to) / 2, .0375, .007, frameMat)); from = o.u + o.w / 2 + .06; }
    for (const o of ops) {
      const G = new THREE.Group(); G.position.set(o.u, o.sill, 0); G.userData.open = o.id; const d = o.type === 'door', t = d ? .06 : .045;
      const add = (...a) => { const e = bx(...a); G.add(e); return e; };
      if (d) {
        add(t, o.h + t, TH + .03, -o.w / 2 - t / 2 + .012, (o.h + t) / 2, -TH / 2, frameMat); add(t, o.h + t, TH + .03, o.w / 2 + t / 2 - .012, (o.h + t) / 2, -TH / 2, frameMat); add(o.w + 2 * t - .024, t, TH + .03, 0, o.h + t / 2 - .012, -TH / 2, frameMat);
        add(o.w - .02, o.h - .012, .04, 0, o.h / 2, -.05, doorMat); for (const [y, hh] of [[.52, .72], [1.45, .95]]) if (o.h > 1.9) add(o.w - .24, hh, .008, 0, y, -.028, doorMat).receiveShadow = true;
        add(.12, .018, .018, o.w / 2 - .13, 1.02, .01, steel); add(.018, .018, .05, o.w / 2 - .08, 1.02, -.01, steel); add(.04, .16, .006, o.w / 2 - .08, 1, -.027, steel);
        const k = bx(o.w, o.h, .04, o.u, o.h / 2, -.05, ghost); k.castShadow = true; c.add(k);
      } else {
        const z = -TH * .62, bars = [[t, o.h, -o.w / 2 + t / 2, o.h / 2], [t, o.h, o.w / 2 - t / 2, o.h / 2], [o.w, t, 0, t / 2], [o.w, t, 0, o.h - t / 2]]; const k = Math.max(1, Math.round(o.w / .75)); for (let j = 1; j < k; j++) bars.push([t * 1.1, o.h, -o.w / 2 + o.w * j / k, o.h / 2]);
        for (const [w, h, x, y] of bars) { add(w, h, .055, x, y, z, frameMat); const q = bx(w, h, .055, o.u + x, o.sill + y, z, ghost); q.castShadow = true; c.add(q); }
        const p = add(o.w, o.h, .004, 0, o.h / 2, z, sky); p.receiveShadow = false; add(o.w + .1, .03, TH * .6 + .06, 0, -.012, -TH * .3 + .05, frameMat);
      }
      g.add(G);
    }
    shell.add(g, low); ghosts.add(c); walls.push({ g, low });
  }
  scene.add(shell, ghosts); lights(); hideWalls(); if (refit) frame(true); touch();
}
function lights() {
  const s = S, r = Math.hypot(s.w, s.l, s.h) / 2 + .3;
  for (const L of [dome, sun]) { const c = L.shadow.camera; c.left = c.bottom = -r; c.right = c.top = r; c.near = .1; c.far = 30; c.updateProjectionMatrix(); L.target.position.set(0, s.h / 2, 0); L.target.updateMatrixWorld(); }
  const wd = s.openings.filter(o => o.type === 'window').sort((a, b) => b.w * b.h - a.w * a.h)[0];
  if (wd) { const [nx, nz] = wallNormal(wd.wall), a = Math.atan2(-nx, -nz) + (wd.u > 0 ? -.45 : .45); sun.userData.dir = new THREE.Vector3(Math.sin(a), Math.tan(.62), Math.cos(a)).normalize(); }
  sun.intensity = wd && !night ? 5 : 0; dome.intensity = night ? .1 : 2.5; dome.color.set(night ? '#9fb4d8' : '#fdfaf4'); scene.environmentIntensity = night ? .13 : .42; sky.color.set(night ? '#16213a' : '#dfeaf2');
  aim(0);
  const L = []; for (const [, o] of items) { const k = KINDS[o.kind].lamp ?? (o.kind === 'nightstand' ? o.h + .25 : null); if (k != null) L.push([o.g.position.x, o.kind === 'pendant' ? o.g.position.y - .02 : Math.min(k, o.h + .25), o.g.position.z]); }
  if (!L.length) L.push([0, s.h - .25, 0]); L.length = Math.min(3, L.length);
  spots.forEach((p, i) => { p.intensity = night && L[i] ? 5.5 / Math.sqrt(L.length) : 0; if (L[i]) p.position.set(...L[i]); }); ceilMat.emissiveIntensity = night ? .05 : .42; lampGlow.emissiveIntensity = night ? 2.6 : .25;
}
export const setNight = v => { night = v; lights(); touch(); }, isNight = () => night;
const hal = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
function aim(i) {
  const d = new THREE.Vector3(.18, 1, .12);
  if (i) { const a = hal(i, 2) * Math.PI * 2, c = 1 - hal(i, 3) * .68, q = Math.sqrt(1 - c * c); d.set(Math.cos(a) * q, c, Math.sin(a) * q); }
  dome.position.copy(d.normalize().multiplyScalar(14)).add(dome.target.position);
  if (sun.userData.dir) { d.copy(sun.userData.dir); if (i) d.add(new THREE.Vector3(hal(i, 5) - .5, hal(i, 7) - .5, hal(i, 11) - .5).multiplyScalar(.05)); sun.position.copy(d.normalize().multiplyScalar(14)).add(sun.target.position); }
}

// ---------- items ----------
export function syncItems(list) { // [{id, key, kind, w, d, h, color, x, y, z, r}]
  const seen = new Set();
  for (const i of list) {
    seen.add(i.id); let o = items.get(i.id);
    if (!o || o.key !== i.key) { if (o) { itemsG.remove(o.g); free(o.g); } o = { key: i.key, g: buildItem(i.kind, i.w, i.d, i.h, i.color, i.photo, i.model, i.turn) }; o.g.userData.item = i.id; itemsG.add(o.g); items.set(i.id, o); }
    o.kind = i.kind; o.h = i.h; o.wall = i.wall; o.g.position.set(i.x, i.y, i.z); o.g.rotation.y = i.r;
  }
  for (const [id, o] of items) if (!seen.has(id)) { itemsG.remove(o.g); free(o.g); items.delete(id); }
  lights(); hideWalls(); touch();
}
const lineM = new THREE.MeshBasicMaterial({ color: '#0d8f86', toneMapped: false }), badM = new THREE.MeshBasicMaterial({ color: '#e5341d', toneMapped: false });
export function setOutline(rects, bad) { // [{x, y, z, r, w, d, up}] frames on the floor, or upright on a wall
  free(outline); outline.clear(); const m = bad ? badM : lineM;
  for (const q of rects || []) { const g = new THREE.Group(), e = .035, t = .018, w = q.w + 2 * e, d = q.d + 2 * e, k = (W, D, x, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(W, .008, D), m); b.position.set(x, 0, z); g.add(b); }; k(w, t, 0, d / 2); k(w, t, 0, -d / 2); k(t, d, w / 2, 0); k(t, d, -w / 2, 0); if (q.up) g.rotation.set(Math.PI / 2, 0, 0); const o = new THREE.Group(); o.add(g); o.position.set(q.x, q.y, q.z); o.rotation.y = q.r; outline.add(o); }
  touch(false);
}

// ---------- camera ----------
export function frame(reset, edge = 120) { // edge: space kept free for buttons, in pixels
  if (!S || !stageW) return; const a = stageW / stageH;
  ctl.enabled = mode !== 'inside'; ctl.enableRotate = mode === '3d'; cam.near = .05;
  ctl.touches.ONE = mode === 'plan' ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE; ctl.mouseButtons.LEFT = mode === 'plan' ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
  if (mode === 'inside') { cam.fov = a < 1 ? 78 : 60; cam.updateProjectionMatrix(); look(); }
  else {
    cam.fov = mode === 'plan' ? 12 : 30; cam.updateProjectionMatrix(); const f = Math.tan(cam.fov * Math.PI / 360), fv = Math.max(.5, 1 - edge / stageH);
    if (mode === 'plan') { const D = Math.max((S.l / 2 + .5) / f, (S.w / 2 + .5) / f / a) + S.h; ctl.target.set(0, 0, 0); cam.position.set(0, D, .001); ctl.minPolarAngle = 0; }
    else if (reset) {
      const dir = new THREE.Vector3(.62, .74, 1).normalize(), r = new THREE.Vector3(), u = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0); r.crossVectors(up, dir).normalize(); u.crossVectors(dir, r); let D = 0; const c = new THREE.Vector3(0, S.h * .36, 0);
      for (const x of [-1, 1]) for (const y of [0, 1]) for (const z of [-1, 1]) { if (y && x > 0 && z > 0) continue; const p = new THREE.Vector3(x * (S.w / 2 + .15), y * S.h, z * (S.l / 2 + .15)).sub(c); D = Math.max(D, Math.abs(p.dot(r)) / f / a / .94 + p.dot(dir), Math.abs(p.dot(u)) / f / fv + p.dot(dir)); }
      ctl.target.copy(c); cam.position.copy(c).addScaledVector(dir, D);
    }
    ctl.maxDistance = 60; ctl.update();
  }
  hideWalls(); touch(false);
}
export function setMode(m, at) { mode = m; if (m === 'inside') { [eye.x, eye.z] = at || [S.w * .28, S.l * .3]; eye.yaw = at ? at[2] ?? 0 : Math.atan2(eye.x, eye.z); eye.pitch = -.16; } frame(true); }
export function lookAt(yaw) { const a = eye.yaw, d = Math.atan2(Math.sin(yaw - a), Math.cos(yaw - a)), t0 = performance.now(), go = () => { const q = Math.min(1, (performance.now() - t0) / 350); eye.yaw = a + d * q * q * (3 - 2 * q); look(); if (q < 1 && mode === 'inside') requestAnimationFrame(go); }; go(); }
export const getEye = () => ({ ...eye });
// one walking step; `free(x, z)` says where a person can stand. Trying each axis alone lets you slide along furniture
export function stepEye(dx, dz, free) {
  const stuck = !free(eye.x, eye.z), x = eye.x, z = eye.z, lx = S.w / 2 - .25, lz = S.l / 2 - .25;
  const nx = Math.max(-lx, Math.min(lx, x + dx)), nz = Math.max(-lz, Math.min(lz, z + dz)); if (stuck || free(nx, z)) eye.x = nx; if (stuck || free(eye.x, nz)) eye.z = nz; look(); return Math.hypot(eye.x - x, eye.z - z);
}
function look() { cam.position.set(eye.x, 1.55, eye.z); cam.rotation.set(eye.pitch, eye.yaw, 0, 'YXZ'); cam.updateMatrixWorld(); touch(false); }
export function turn(dx, dy) { const k = cam.fov * Math.PI / 180 / stageH; eye.yaw += dx * k; eye.pitch = Math.max(-1.2, Math.min(1, eye.pitch + dy * k)); look(); }
// a slow look around, for the home screen and the first steps
let sway = null; const falls = new Map();
export function look2(on) { sway = on && !matchMedia('(prefers-reduced-motion:reduce)').matches ? { t0: 0, yaw: eye.yaw, at: null } : null; }
function swing(t) {
  if (!sway.t0) { sway.t0 = t; sway.at = cam.position.clone().sub(ctl.target); } const q = (t - sway.t0) / 14000, a = Math.sin(Math.min(1, q) * Math.PI * 2) * (mode === 'inside' ? .6 : .5);
  if (mode === 'inside') { eye.yaw = sway.yaw + a; look(); } else if (mode === '3d') { const v = sway.at.clone().applyAxisAngle(cam.up, a); cam.position.copy(ctl.target).add(v); cam.lookAt(ctl.target); touch(false); } if (q >= 1) sway = null;
}
export function dropIn(id) { const o = items.get(id); if (o && !matchMedia('(prefers-reduced-motion:reduce)').matches) { falls.set(o, { t0: 0, y: o.g.position.y }); o.g.position.y += .5; } }
function fall(t) { for (const [o, f] of falls) { f.t0 ||= t; const q = Math.min(1, (t - f.t0) / 380), e = 1 - (1 - q) ** 3; o.g.position.y = f.y + .5 * (1 - e); if (q >= 1) falls.delete(o); } touch(); }
export const orbitOn = v => { ctl.enabled = v && mode !== 'inside'; };
export const wallSeen = i => { if (mode === 'inside') return true; if (mode === 'plan') return true; const [nx, nz] = wallNormal(i), [x, z] = onWall(S, i, 0); return (cam.position.x - x) * nx + (cam.position.z - z) * nz > 0; };
function hideWalls() {
  walls.forEach((w, i) => { const v = wallSeen(i); w.g.visible = v; w.low.visible = !v; });
  for (const [, o] of items) o.g.visible = !(o.wall != null && !wallSeen(o.wall)) && !(mode === 'plan' && o.kind === 'pendant');
  if (ceiling) ceiling.visible = mode === 'inside';
}

// ---------- picking ----------
const ndc = (x, y) => { const r = canvas.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((x - r.left) / r.width * 2 - 1, 1 - (y - r.top) / r.height * 2), cam); };
export function pick(x, y) {
  ndc(x, y); const L = [...itemsG.children.filter(g => g.visible), ...walls.filter(w => w.g.visible).map(w => w.g)]; const h = ray.intersectObjects(L, true)[0]; if (!h) return null;
  for (let o = h.object; o; o = o.parent) { if (o.userData.item) return { type: 'item', id: o.userData.item }; if (o.userData.open) return { type: 'open', id: o.userData.open }; } return null;
}
const pl = new THREE.Plane(), hit = new THREE.Vector3();
export function planePoint(x, y, h = 0) { ndc(x, y); pl.set(new THREE.Vector3(0, 1, 0), -h); return ray.ray.intersectPlane(pl, hit) ? [hit.x, hit.z] : null; }
export function wallPoint(x, y, only) { // nearest visible wall under the pointer
  ndc(x, y); let best = null; const cz = v => Math.max(0, v);
  for (let i = 0; i < 4; i++) { if (only != null ? i !== only : !wallSeen(i)) continue; const [nx, nz] = wallNormal(i), [px, pz] = onWall(S, i, 0); if (ray.ray.direction.x * nx + ray.ray.direction.z * nz >= 0) continue; pl.setFromNormalAndCoplanarPoint(new THREE.Vector3(nx, 0, nz), new THREE.Vector3(px, 0, pz)); if (!ray.ray.intersectPlane(pl, hit)) continue; const u = toU(i, hit.x, hit.z), L = wallLen(S, i) / 2, out = cz(Math.abs(u) - L) + cz(-hit.y) + cz(hit.y - S.h); if (!best || out < best.out) best = { wall: i, u, y: hit.y, out }; }
  return best;
}
export function project(x, y, z) { hit.set(x, y, z).project(cam); return [(hit.x + 1) / 2 * stageW, (1 - hit.y) / 2 * stageH, hit.z < 1]; }

// ---------- drawing ----------
let slow = 0, last = 0, moving = false;
function direct() { aim(0); if (shadowsDirty) { R.shadowMap.needsUpdate = true; shadowsDirty = false; } R.setRenderTarget(null); R.render(scene, cam); }
function sample() {
  // the still picture is the average of many frames with the light and the pixel grid moved a little: real soft shadows
  const i = n; aim(i); if (i) { cam.setViewOffset(canvas.width, canvas.height, hal(i, 2) - .5, hal(i, 3) - .5, canvas.width, canvas.height); }
  R.shadowMap.needsUpdate = true; R.setRenderTarget(sampleRT); scene.background = softBg; R.render(scene, cam); scene.background = plainBg; cam.clearViewOffset(); shadowsDirty = true;
  quad.material = copyMat; copyMat.uniforms.t.value = sampleRT.texture; copyMat.uniforms.a.value = 1 / (n + 1); R.autoClear = false; R.setRenderTarget(accum); R.render(quad, quadCam); R.setRenderTarget(null); n++;
}
function show() { quad.material = showMat; showMat.uniforms.t.value = accum.texture; R.setRenderTarget(null); R.autoClear = false; R.render(quad, quadCam); R.autoClear = true; }
let thumbs = [];
function loop(t) {
  requestAnimationFrame(loop); if (!S || !stageW || document.hidden) return;
  if (mode !== 'inside') ctl.update(); if (sway) swing(t); if (falls.size) fall(t);
  R.info.reset();
  if (dirty) {
    dirty = false; hideWalls(); direct(); onFrame.f && onFrame.f();
    const dt = t - last; if (moving && dt > 45 && dt < 400) { if (++slow > 12 && pr > 1) { pr = Math.max(1, pr - .5); slow = 0; applySize(); } } else slow = Math.max(0, slow - 1); moving = true;
  } else if (thumbs.length) { thumb(thumbs.shift()); direct(); if (n) n = 0; }
  else if (n < SAMPLES) { moving = false; sample(); if (n >= 6) show(); }
  last = t;
}
// catalogue pictures, drawn by the same furniture code
let ts, tc;
export function queueThumb(p, color, cb) { thumbs.push({ p, color, cb }); }
export const clearThumbs = () => { thumbs = []; };
function thumb({ p, color, cb }) {
  if (!ts) { ts = new THREE.Scene(); ts.environment = scene.environment; ts.environmentIntensity = .42; tc = new THREE.PerspectiveCamera(20, 1, .1, 60); const L = new THREE.DirectionalLight('#fff6ea', 2.0); L.position.set(3, 5, 4); ts.add(L); }
  const g = buildItem(p.kind, p.w, p.d, p.h, color, p.photo, p.model, p.turn); ts.add(g);
  const bb = new THREE.Box3().setFromObject(g), c = bb.getCenter(new THREE.Vector3()), r = bb.getSize(new THREE.Vector3()).length() / 2, flat = p.kind === 'rug';
  tc.position.copy(c).add(new THREE.Vector3(.55, flat ? 1.3 : .5, 1).setLength(r / Math.sin(10 * Math.PI / 180) * .93)); tc.lookAt(c);
  R.setPixelRatio(1); R.setSize(200, 200, false); R.setRenderTarget(null); R.setClearColor(0, 0); const bg = ts.background; ts.background = new THREE.Color('#f1e4e0'); R.render(ts, tc); ts.background = bg; const u = canvas.toDataURL('image/jpeg', .88);
  ts.remove(g); free(g); R.setPixelRatio(pr); R.setSize(stageW, stageH, false); shadowsDirty = true; cb(u);
}
export function picture(soft = 32) { // finish the soft picture, then hand it over
  const old = pr; pr = Math.max(2, pr); applySize(); outline.visible = false; n = 0; for (let i = 0; i < soft; i++) sample(); show(); const u = canvas.toDataURL('image/jpeg', .93); outline.visible = true; pr = old; applySize(); touch(); return u;
}
