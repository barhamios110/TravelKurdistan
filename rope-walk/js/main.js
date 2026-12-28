import * as THREE from 'three';
import { loadCity, makePigeon, rnd } from './city.js';
import { Walker } from './walker.js';
import { Post } from './env.js';
import { Sound } from './audio.js';

const $ = id => document.getElementById(id), Q = new URLSearchParams(location.search), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const touch = matchMedia('(pointer: coarse)').matches, store = { get(k) { try { return localStorage.getItem('rope.' + k); } catch { return null; } }, set(k, v) { try { localStorage.setItem('rope.' + k, v); } catch {} } };

// ---------- picture quality ----------
const LEVELS = { low: { pr: 1, msaa: 2, bloom: false, shadow: 512, dust: 60, floor: .7 }, medium: { pr: 1.5, msaa: 4, bloom: true, shadow: 1024, dust: 140, floor: .7 }, high: { pr: 2, msaa: 4, bloom: true, shadow: 2048, dust: 260, floor: .8 } };
let choice = Q.get('q') || store.get('quality') || 'auto', scale = 1;
const quality = () => LEVELS[choice] ? choice : touch ? 'medium' : 'high';
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: false, powerPreference: 'high-performance', stencil: false }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.info.autoReset = false;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1, .08, 900), post = new Post(renderer), sound = new Sound();
let city, walker, rope, dust, pigeons = [];
function resize() {
  const q = LEVELS[quality()], w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, q.pr) * scale); renderer.setSize(w, h, false); post.bloom = q.bloom; const s = renderer.getDrawingBufferSize(new THREE.Vector2()); post.size(s.x, s.y, q.msaa);
  camera.aspect = w / h; camera.fov = camera.aspect < 1 ? lerp(68, 60, clamp((camera.aspect - .45) / .55, 0, 1)) : lerp(60, 50, clamp(camera.aspect - 1, 0, 1)); camera.updateProjectionMatrix();
  if (city && city.light.shadow.mapSize.x !== q.shadow) { city.light.shadow.mapSize.set(q.shadow, q.shadow); city.light.shadow.map?.dispose(); city.light.shadow.map = null; } if (dust) dust.geometry.setDrawRange(0, q.dust);
}
addEventListener('resize', resize);

// ---------- rope ----------
const L = 36, TOP = 1.05, R = .03, sway = { x: 0, v: 0, y: 0, vy: 0 };
const START = .35, END = -L - .35;
function base(z) { const t = clamp(-z / L, 0, 1); return TOP - .55 * 4 * t * (1 - t); }
function ropeAt(z, out = {}) {   // the rope sinks under the walker and swings a little
  const t = clamp(-z / L, 0, 1), w = clamp(-G.z / L, .001, .999), load = 4 * w * (1 - w), k = t < w ? t / w : (1 - t) / (1 - w);
  out.y = base(z) - load * k * (.16 + sway.y); out.x = sway.x * load * k; return out;
}
const ground = z => { const r = ropeAt(z); return z > .08 ? { x: 0, y: TOP - .05 } : z < -L - .08 ? { x: 0, y: TOP - .05 } : { x: r.x, y: r.y + R }; };
function makeRope(S, grey) {
  const N = 520, K = 6, P = [], NN = [], U = [], CC = [], I = [], len = L + 3.1; for (let s = 0; s < 3; s++) { const b = P.length / 3; for (let i = 0; i <= N; i++) for (let k = 0; k <= K; k++) { const a = k / K * 6.2832, tw = i / N * len * 21 + s * 2.0944, cx = Math.cos(tw) * .0165, cy = Math.sin(tw) * .0165, nx = Math.cos(a), ny = Math.sin(a); P.push(cx + nx * .0175, cy + ny * .0175, 1.55 - i / N * len); NN.push(nx, ny, 0); U.push(k / K * .5, i / N * len * 3); const o = Math.hypot(cx + nx * .0175, cy + ny * .0175) / .034, sh = (.22 + .78 * o * o) * (.82 + .3 * rnd()); CC.push(sh, sh * .97, sh * .9); } for (let i = 0; i < N; i++) for (let k = 0; k < K; k++) { const j = b + i * (K + 1) + k; I.push(j, j + 1, j + K + 1, j + 1, j + K + 2, j + K + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(NN, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(CC, 3)); g.setIndex(I.flatMap((_, i) => i % 3 ? [] : [I[i], I[i + 2], I[i + 1]]));
  const m = new THREE.MeshStandardMaterial({ color: grey ? 0x777777 : new THREE.Color(1.2, .84, .47), map: grey ? null : S.fabric.c, roughness: .92, vertexColors: !grey }), u = { wz: { value: 0 }, dy: { value: 0 }, dx: { value: 0 } };
  m.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float wz, dy, dx;').replace('#include <begin_vertex>', `float t = clamp(-position.z / ${L}.0, 0.0, 1.0), w = clamp(-wz / ${L}.0, .001, .999), k = 4.0*w*(1.0-w) * (t < w ? t/w : (1.0-t)/(1.0-w)); vec3 transformed = position + vec3(dx*k, ${TOP} - 2.2*t*(1.0-t) - dy*k, 0.0);`)
    // strands shade each other
    s.fragmentShader = s.fragmentShader; };
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.receiveShadow = true; scene.add(mesh); return { u };
}
function makeDust() {
  const n = 260, p = new Float32Array(n * 3).map((_, i) => (rnd() - .5) * [12, 7, 14][i % 3]), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, c: { value: V() }, wind: { value: 0 }, s: { value: 1 } }, vertexShader: 'uniform float t, s, wind; uniform vec3 c; varying float a; void main(){ vec3 b = vec3(12.0,7.0,14.0), p = position + vec3(sin(t*.3+position.y*4.0)*.4 + wind, sin(t*.21+position.x*3.0)*.3 + t*.03, cos(t*.17+position.y)*.4); p = c + mod(p - c + b*.5, b) - b*.5; vec4 v = viewMatrix*vec4(p,1.0); float d = -v.z; a = smoothstep(.6,2.0,d)*smoothstep(8.0,4.0,d)*(.5+.5*sin(t*.9+position.x*20.0)); gl_PointSize = s*clamp(9.0/d, 1.0, 5.0); gl_Position = projectionMatrix*v; }', fragmentShader: 'varying float a; void main(){ float r = length(gl_PointCoord-.5); gl_FragColor = vec4(vec3(1.0,.72,.42)*a*smoothstep(.5,.0,r)*.42, 1.0); }' });
  dust = new THREE.Points(g, m); dust.frustumCulled = false; scene.add(dust);
}

// ---------- game ----------
const G = { state: 'menu', level: +(store.get('level') || 1), z: .9, lean: 0, w: 0, pole: 0, push: 0, speed: 0, steady: 0, falls: 0, saves: 0, saveLeft: 1, hang: 0, grip: 0, wind: 0, gust: 0, t: 0, danger: 0, load: 0, pos: V(), vel: V(), spin: V(), polePos: V(), poleRoll: 0, fade: 1, cheer: false, stand: true, auto: Q.has('bot') };
const keys = new Set(), fingers = new Map(); let cam = { p: V(), l: V(), init: false }, birds = [], nextBird = 6, nextGust = 5, beat = 0, lastStep = 0, tip = '', tipT = 0, paused = false;
const LIMIT = .60;
function input() {
  let l = keys.has('ArrowLeft') || keys.has('KeyA'), r = keys.has('ArrowRight') || keys.has('KeyD'), s = keys.has('ArrowDown') || keys.has('KeyS'); for (const x of fingers.values()) x < innerWidth / 2 ? l = true : r = true;
  if (G.auto) { const e = G.lean * 3 + G.w * 1.3; l = e > .1; r = e < -.1; } if (l && r) s = true; return { x: s ? 0 : (r ? 1 : 0) - (l ? 1 : 0), s };
}
const say = (t, s = 2.4) => { if (tip !== t) { tip = t; $('tip').textContent = t; } tipT = s; $('tip').classList.add('on'); };
function begin() { Object.assign(G, { state: 'walk', z: .75, lean: 0, w: 0, pole: 0, push: 0, speed: 0, steady: 0, saveLeft: 1, hang: 0, grip: 0, gust: 0, t: 0, danger: 0, cheer: false, stand: true, load: 0 }); birds.forEach(b => { b.on = false; b.o.visible = false; }); nextBird = Math.max(4, 11 - G.level); nextGust = 5; walker.phase = 0; $('level').textContent = `Level ${G.level}`; stats(); show(null); say(G.level === 1 ? touch ? 'Hold the left or right side to balance' : 'Hold A or D to balance' : ['More wind today', 'The birds are hungry', 'Keep the pole level', 'Do not look down'][G.level % 4], 4); }
const stats = () => { $('falls').textContent = G.falls; $('saves').textContent = G.saves; };
function show(id) { for (const s of ['menu', 'pause', 'done', 'fell']) $(s).hidden = s !== id; $('hud').classList.toggle('on', !id || id === 'pause'); }
function win() { G.state = 'win'; G.cheer = true; sound.win(); G.level++; store.set('level', G.level); $('doneText').textContent = `${Math.round(G.t)} seconds, ${G.saves} ${G.saves === 1 ? 'save' : 'saves'}`; setTimeout(() => G.state === 'win' && show('done'), 1500); }
function drop() { G.state = 'fall'; G.falls++; stats(); sound.fall(); const g = ground(G.z); G.pos.set(g.x, g.y, G.z); const s = Math.sign(G.lean) || 1; G.vel.set(s * 1.7, G.hang > .5 ? -1 : .6, -.3); if (G.hang > .5) G.pos.y -= 1.9; G.spin.set(0, 0, -G.lean); G.polePos.copy(walker.pole.getWorldPosition(V())); G.poleRoll = G.pole; G.hang = 0; G.t = 0; $('grab').hidden = true; }

function bird() { let b = birds.find(b => !b.on); if (!b) { if (birds.length > 5) return; b = { o: makePigeon() }; scene.add(b.o); birds.push(b); } const side = Math.random() < .5 ? -1 : 1; Object.assign(b, { on: true, side, mode: 'in', t: 0, ph: Math.random() * 6, hit: Math.random() < Math.min(.55, .15 + G.level * .05), stay: 2.6 + Math.random() * 1.6, from: V(side * (5 + Math.random() * 5), 3 + Math.random() * 4, G.z - 17), x: side * (1.9 + Math.random() * 1.0) }); b.o.visible = true; b.p = b.from.clone(); b.v = V(); sound.coo(); }
const tmp = V(), tmp2 = V();
function stepBirds(dt) {
  G.load = 0;
  for (const b of birds) {
    if (!b.on) continue; b.t += dt; b.ph += dt * (b.mode === 'sit' ? 3 : 27); const P = walker.pole; P.updateWorldMatrix(true, false);
    if (b.mode === 'in') {
      P.localToWorld(tmp.set(b.hit ? b.side * .5 : b.x, b.hit ? .5 : .02 - .2 * (b.x / 3.2) ** 2, 0)); const k = clamp(b.t / 2.6, 0, 1), e = k * k * (3 - 2 * k); tmp2.copy(b.p); b.p.lerpVectors(b.from, tmp, e); b.p.y += Math.sin(k * Math.PI) * .9; b.v.subVectors(b.p, tmp2).divideScalar(dt || .016);
      if (k >= 1) { sound.flap(); if (b.hit) { G.w += b.side * -lerp(.3, .55, clamp(G.level / 14, 0, 1)); b.mode = 'out'; b.v.set(-b.side * 3, 2, 5); } else { b.mode = 'sit'; b.t = 0; G.w += b.side * .1; } if (G.state !== 'walk') b.mode = 'out'; }
    } else if (b.mode === 'sit') { P.localToWorld(b.p.set(b.x, .02 - .2 * (b.x / 3.2) ** 2, 0)); G.load += b.x / 3; if (b.t > b.stay || G.state !== 'walk' || Math.abs(G.lean) > .42) { b.mode = 'out'; b.t = 0; b.v.set(b.side * 2.5, 2.4, -2); sound.flap(); } }
    else { b.v.y += dt * 1.2; b.v.multiplyScalar(1 + dt * .5); b.p.addScaledVector(b.v, dt); if (b.t > 7) { b.on = false; b.o.visible = false; } }
    b.o.position.copy(b.p); if (b.mode === 'sit') { b.o.rotation.set(.15 * Math.max(0, Math.sin(b.t * 6)) - .1, b.side * -.5 + Math.sin(b.t * 1.7) * .5, -G.pole); b.o.flap(0, 0, 1); } else { b.o.rotation.set(clamp(b.v.y * .07, -.5, .5), Math.atan2(-b.v.x, -b.v.z), 0); b.o.flap(b.ph, .95); }
  }
}

function step(dt) {
  const i = input(), lv = G.level; G.t += dt; G.push = lerp(G.push, i.x, 1 - Math.exp(-dt * 9)); G.steady = lerp(G.steady, i.s && G.state === 'walk' ? 1 : 0, 1 - Math.exp(-dt * 6));
  if (G.state === 'walk') {
    const on = G.z < -.05 && G.z > -L + .05, amp = on ? 1 : .12;
    nextGust -= dt; if (nextGust < 0) { nextGust = 4.5 + Math.random() * 4; G.gustDir = Math.random() < .5 ? -1 : 1; G.gustT = 1.7; } G.gustT = Math.max(0, (G.gustT || 0) - dt); G.gust = lerp(G.gust, G.gustT > 0 ? G.gustDir * Math.min(1.7, .5 + lv * .1) : 0, 1 - Math.exp(-dt * 3));
    if (on) { nextBird -= dt; if (nextBird < 0) { nextBird = Math.max(3.2, 9.5 - lv * .6) * (.7 + Math.random() * .6); if (G.z > -L + 6) bird(); } }
    const n = Math.sin(G.t * 1.13) * .5 + Math.sin(G.t * 2.31 + 1) * .3 + Math.sin(G.t * .57 + 2) * .5, calm = 1 - .45 * G.steady, foot = Math.sin(walker.phase * Math.PI) * .12;
    const hard = Math.min(1, (lv - 1) / 14), acc = lerp(1.0, 2.1, hard) * Math.sin(G.lean) + G.push * lerp(2.1, 2.7, hard) + (n * lerp(.30, .62, hard) + foot + G.gust * lerp(.55, .8, hard) + G.load * lerp(.6, .95, hard)) * calm - G.w * (lerp(1.5, 1.0, hard) + 1.5 * G.steady);
    G.w += acc * dt * (on ? 1 : .5); if (!on) { G.w *= 1 - dt * 5; G.lean *= 1 - dt * 5; } G.lean += G.w * dt * 1; G.lean = clamp(G.lean, -.8, .8);
    G.pole = lerp(G.pole, clamp(-G.lean * .55 - G.push * .26 - G.load * .09, -.6, .6), 1 - Math.exp(-dt * 7));
    G.danger = clamp((Math.abs(G.lean) - .18) / (LIMIT - .18), 0, 1); const v = G.t < .7 ? 0 : (.92 + .015 * lv) * (1 - .92 * G.steady) * (1 - .45 * G.danger); G.speed = lerp(G.speed, v, 1 - Math.exp(-dt * 4)); G.z -= G.speed * dt; if (G.speed > .05) G.stand = false;
    walker.phase += G.speed * dt / walker.stepL; if (Math.floor(walker.phase) !== lastStep) { lastStep = Math.floor(walker.phase); sound.step(); sway.vy += .16; }
    sway.v += (-sway.x * 14 - sway.v * 1.6 + (G.push * .5 - G.w * .6 + G.gust * .35) * amp) * dt; sway.x += sway.v * dt; sway.vy += (-sway.y * 60 - sway.vy * 5) * dt; sway.y += sway.vy * dt;
    if (G.danger > .45) { beat -= dt; if (beat < 0) { beat = 1.05 - G.danger * .55; sound.heart(); if (navigator.vibrate) try { navigator.vibrate(18); } catch {} } }
    if (Math.abs(G.lean) > LIMIT) { sound.slip(); if (G.saveLeft > 0) { G.saveLeft--; G.state = 'hang'; tipT = .01; G.grip = .35; G.ht = 0; $('grab').hidden = false; $('grabText').textContent = touch ? 'Tap fast to climb back!' : 'Press Space fast to climb back!'; } else drop(); }
    if (G.z < -L - 1.05) { G.speed = 0; G.stand = true; win(); }
  } else if (G.state === 'hang') {
    G.ht += dt; G.speed = 0; G.hang = Math.min(1, G.hang + dt * 4.5); if (G.hang >= 1 && !G.grabbed) { G.grabbed = true; sound.grab(); sway.vy += 1.4; } sway.vy += (-sway.y * 60 - sway.vy * 5) * dt; sway.y += sway.vy * dt; sway.v += (-sway.x * 14 - sway.v * 1.6) * dt; sway.x += sway.v * dt;
    if (G.auto && G.ht % .15 < dt) tap(); G.grip -= dt * (.17 + lv * .012); G.danger = .7; $('grip').style.transform = `scaleX(${clamp(G.grip, 0, 1)})`; if (G.grip <= 0 && G.ht > .7) { G.grabbed = false; drop(); }
    else if (G.grip >= 1) { G.state = 'climb'; G.saves++; stats(); G.grabbed = false; $('grab').hidden = true; say('Saved! Find your balance'); }
  } else if (G.state === 'climb') { G.hang = Math.max(0, G.hang - dt * 1.3); G.lean = 0; G.w = 0; G.pole *= .9; G.danger *= .97; if (G.hang <= 0) { G.state = 'walk'; G.t = 0; nextGust = 3; } }
  else if (G.state === 'fall') { G.vel.y -= 9.81 * dt; G.vel.multiplyScalar(1 - .1 * dt); G.pos.addScaledVector(G.vel, dt); G.spin.x -= dt * 1.5; G.spin.z -= Math.sign(G.vel.x) * dt * 1.1; G.polePos.addScaledVector(tmp.set(-G.vel.x * .5, G.vel.y * .92, .4), dt); G.poleRoll += dt * 1.8; G.danger = 0; sway.vy += (-sway.y * 60 - sway.vy * 3) * dt; sway.y += sway.vy * dt; if (G.t > 1.75) G.fade = Math.max(0, G.fade - dt * 2.6); if (G.t > 2.35) { G.state = 'fell'; $('fellText').textContent = `You made it ${clamp(Math.round(-G.z / L * 100), 0, 99)}% of the way`; show('fell'); } }
  else if (G.state === 'win' || G.state === 'menu') { G.lean *= 1 - dt * 3; G.w = 0; G.pole = lerp(G.pole, G.cheer ? .07 : 0, dt * 3); G.danger = 0; G.gust *= .99; }
  if (G.state !== 'fell') G.fade = G.state === 'fall' ? G.fade : Math.min(1, G.fade + dt * 1.8); G.wind += (.25 + G.gust * 2.4) * dt;
}
function tap() { if (G.state === 'hang' && G.hang > .6) G.grip += .115; }

// ---------- camera ----------
const want = V(), look = V();
function moveCamera(dt, now) {
  const port = clamp(1.15 - camera.aspect, 0, .7), g = ground(G.z); let k = 5;
  if (G.state === 'menu') { const a = 2.62 + Math.sin(now * .12) * .3; want.set(Math.sin(a) * (2.9 + port), TOP + 1.15, G.z + Math.cos(a) * (3.1 + port * 1.2)); look.set(port ? 0 : -.55, TOP + 1.12 - port * .1, G.z); k = 2; }
  else if (G.state === 'win') { const a = 2.7 + Math.sin(now * .2) * .3; want.set(Math.sin(a) * 2.9, TOP + 1.7, G.z + Math.cos(a) * 3.4); look.set(0, TOP + 1.05, G.z); k = 1.6; }
  else if (G.state === 'fall') { want.set(g.x + .4, TOP + 2.1, G.z + 1.9); look.copy(G.pos).setY(G.pos.y + .8); k = 4; }
  else { const h = G.hang; want.set(g.x + .38 - G.lean * .7, g.y + 2.32 + port * .55 - h * .4, G.z + 3.35 + port * 1.0 + h * .5); look.set(g.x + G.lean * .55, g.y + .92 - port * .35 - h * .8, G.z - 2.3); }
  if (!cam.init) { cam.p.copy(want); cam.l.copy(look); cam.init = true; } const e = 1 - Math.exp(-dt * k); cam.p.lerp(want, e); cam.l.lerp(look, 1 - Math.exp(-dt * (G.state === 'fall' ? 9 : k * 1.3)));
  camera.position.copy(cam.p); const s = G.danger * .012 + Math.abs(G.gust) * .006; camera.position.x += Math.sin(now * 9.1) * s; camera.position.y += Math.sin(now * 11.7) * s + Math.sin(now * 1.3) * .008; camera.lookAt(cam.l); camera.rotateZ(-G.lean * .16);
}

// ---------- loop ----------
let last = 0, acc = 0, frames = 0, ft = 0, slow = 0, fast = 0, info = {}, manual = false; const stat = { fps: 0, cpu: 0 };
function frame(now, dt) {
  const run = !paused; if (run) { acc += dt; let n = 0; while (acc >= 1 / 120 && n++ < 12) { step(1 / 120); acc -= 1 / 120; } if (n > 12) acc = 0; }
  const d = run ? dt : 0; const mode = G.state === 'fall' || G.state === 'fell' ? 'fall' : 'rope'; ropeU();
  walker.pose({ mode, z: G.z, lean: G.lean, push: G.push, speed: G.speed, steady: G.steady, pole: G.pole, danger: G.danger, hang: G.hang, cheer: G.cheer, stand: G.stand, ground, pos: G.pos, spin: G.spin, polePos: G.polePos, poleRoll: G.poleRoll }, d); stepBirds(d); moveCamera(run ? dt : 0, now);
  const w = mode === 'fall' ? G.pos : tmp.set(0, ground(G.z).y, G.z); city.probeAt(w.z); city.light.target.position.set(w.x, w.y + .5, w.z); city.light.position.copy(city.light.target.position).addScaledVector(city.sun, 25); city.light.intensity = city.info.sunE * clamp((w.y + 22) / 18, .1, 1); city.foliage.value = now;
  const u = dust.material.uniforms; u.t.value = now; u.c.value.copy(camera.position); u.wind.value = G.wind; u.s.value = renderer.getPixelRatio(); sound.gust(Math.abs(G.gust)); post.fin.uniforms.fade.value = G.fade; post.fin.uniforms.danger.value = G.danger;
  $('prog').style.transform = `scaleX(${clamp(-G.z / L, 0, 1)})`; $('needle').style.transform = `translateX(${clamp(G.lean / LIMIT, -1, 1) * 50}cqw)`; $('meter').classList.toggle('hot', G.danger > .5); if (tipT > 0 && (tipT -= d) <= 0) { $('tip').classList.remove('on'); tip = ''; }
  renderer.info.reset(); info = post.render(scene, camera, now);
}
const ropeU = () => { rope.u.wz.value = G.z; rope.u.dy.value = .16 + sway.y; rope.u.dx.value = sway.x; };
function loop(ms) {
  requestAnimationFrame(loop); if (manual) return; const now = ms / 1000, dt = Math.min(.1, now - last); last = now; const t0 = performance.now(); frame(now, dt); stat.cpu = lerp(stat.cpu, performance.now() - t0, .05);
  frames++; ft += dt; if (ft >= .5) { stat.fps = frames / ft; frames = ft = 0; if (!$('fps').hidden) $('fps').textContent = `${Math.round(stat.fps)} fps`;
    // keep it smooth: lower or raise the resolution when the phone struggles or has time to spare
    if (choice === 'auto' && document.visibilityState === 'visible' && now > 4) { if (stat.fps < 50) { if (++slow > 2 && scale > LEVELS[quality()].floor) { scale = Math.max(LEVELS[quality()].floor, scale - .1); slow = 0; resize(); } } else { slow = 0; if (stat.fps > 58 && scale < 1 && ++fast > 24) { scale = Math.min(1, scale + .05); fast = 0; resize(); } } } }
}

// ---------- controls ----------
addEventListener('keydown', e => { if (e.repeat) return; keys.add(e.code); if (['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'Space'].includes(e.code) && e.target.tagName !== 'BUTTON' && e.target.tagName !== 'SELECT') e.preventDefault(); if (e.code === 'Escape' || e.code === 'KeyP') pause(!paused); if (e.code === 'Space' || e.code === 'KeyA' || e.code === 'KeyD' || e.code.startsWith('Arrow')) tap(); if ((e.code === 'Enter' || e.code === 'Space') && e.target.tagName !== 'BUTTON') { if (!$('menu').hidden) $('play').click(); else if (!$('fell').hidden) $('again').click(); else if (!$('done').hidden) $('next').click(); } });
addEventListener('keyup', e => keys.delete(e.code)); addEventListener('blur', () => { keys.clear(); fingers.clear(); });
const v = $('view'); v.addEventListener('pointerdown', e => { e.preventDefault(); fingers.set(e.pointerId, e.clientX); tap(); }); v.addEventListener('pointermove', e => fingers.has(e.pointerId) && fingers.set(e.pointerId, e.clientX)); for (const t of ['pointerup', 'pointercancel', 'pointerleave']) v.addEventListener(t, e => fingers.delete(e.pointerId)); addEventListener('contextmenu', e => e.preventDefault()); addEventListener('touchmove', e => e.target === v && e.preventDefault(), { passive: false });
function pause(p) { if (!['walk', 'hang', 'climb', 'fall'].includes(G.state)) return; paused = p; show(p ? 'pause' : null); keys.clear(); fingers.clear(); }
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(true); sound.c?.suspend(); } else sound.c?.resume(); });
$('play').onclick = () => { sound.start(); begin(); }; $('again').onclick = () => { G.fade = 0; cam.init = false; begin(); }; $('next').onclick = () => { G.fade = 0; cam.init = false; begin(); }; $('resume').onclick = () => pause(false); $('pauseBtn').onclick = () => pause(true); $('restart').onclick = () => { paused = false; G.fade = 0; cam.init = false; begin(); };
$('soundBtn').onclick = () => { sound.toggle(!sound.on); store.set('sound', sound.on ? 1 : 0); $('soundBtn').textContent = sound.on ? 'Sound on' : 'Sound off'; }; if (store.get('sound') === '0') $('soundBtn').click();
$('quality').value = LEVELS[choice] ? choice : 'auto'; $('quality').onchange = e => { choice = e.target.value; store.set('quality', choice); scale = 1; resize(); }; $('fpsBtn').onclick = () => { $('fps').hidden = !$('fps').hidden; $('fpsBtn').textContent = $('fps').hidden ? 'Show fps' : 'Hide fps'; };

// ---------- start ----------
try {
  city = await loadCity(renderer, scene, p => { $('bar').style.transform = `scaleX(${p})`; }, Q.has('grey')); walker = new Walker(city.walker, city.WT); scene.add(walker.root); rope = makeRope(city.S, Q.has('grey')); makeDust(); resize();
  if (Q.has('grey')) walker.body.traverse(o => { if (o.isMesh) o.material = new THREE.MeshStandardMaterial({ color: 0x8a8a8a, roughness: .8 }); });
  for (let i = 0; i < 2; i++) { const o = makePigeon(); o.visible = false; scene.add(o); birds.push({ o, on: false, mode: 'out', p: V(), v: V() }); }
  $('best').textContent = G.level > 1 ? `Level ${G.level}` : 'First crossing'; frame(0, .016); await renderer.compileAsync(scene, camera); $('load').hidden = true; show('menu'); requestAnimationFrame(loop);
  window.game = { G, stat, begin, frame, camera, cam, renderer, scene, city, walker, post, birds, bird, drop, win, info: () => info, manual: m => manual = m, step, stepBirds, tap, setLevel: n => G.level = n };
} catch (e) { console.error(e); $('loadText').textContent = 'The game could not load. Please reload the page.'; }
