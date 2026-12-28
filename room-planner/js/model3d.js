// Real 3D models of shop items: loading, fitting to the item's true size, making files light for phones, and the check view.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { BASE } from './online.js';

const L = new GLTFLoader(), got = new Map(); let ready = () => {};
export const onModel = f => { ready = f; };
export const parse = async buf => {
  const { scene } = await L.parseAsync(buf, ''); scene.traverse(m => { if (!m.isMesh) return; m.castShadow = m.receiveShadow = true; m.geometry.userData.shared = true; for (const x of [m.material].flat()) { if (!x.metalnessMap) x.metalness = Math.min(x.metalness, .1); if (!x.roughnessMap) x.roughness = Math.max(x.roughness, .75); if (x.map) x.map.anisotropy = 8; } }); return scene;
};
export const fetchModel = async id => { const r = await fetch(`${BASE}models/${id}.glb`); if (!r.ok) throw new Error('3D ' + r.status); return r.arrayBuffer(); };
export const loaded = id => got.get(id)?.scene;
export function want(id) { // starts loading once; until it arrives the drawn furniture stands in
  let g = got.get(id); if (!g) { g = {}; g.p = fetchModel(id).then(parse).then(s => { g.scene = s; ready(id); return s; }).catch(() => null); got.set(id, g); } return g.p;
}
export const forget = id => got.delete(id);
// stands the model on the floor at exactly w × d × h metres; `off` says how far its own shape was from those sizes
export function fit(scene, w, d, h, turn = 0) {
  const G = new THREE.Group(), s = scene.clone(); const T = new THREE.Group(); T.add(s); T.rotation.y = turn * Math.PI / 2; T.updateMatrixWorld(true);
  const b = new THREE.Box3().setFromObject(T, true), q = b.getSize(new THREE.Vector3()), c = b.getCenter(new THREE.Vector3()), k = [w / (q.x || 1), h / (q.y || 1), d / (q.z || 1)]; T.position.set(-c.x, -b.min.y, -c.z); const Z = new THREE.Group(); Z.add(T); Z.scale.set(...k); G.add(Z); G.userData.off = Math.max(...k) / Math.min(...k) - 1; G.userData.ratio = [q.x, q.z, q.y]; return G;
}

// smaller pictures inside the file, so a phone can show a room full of items. Works in the shop's own browser
export async function slim(buf, max = 1024) {
  const v = new DataView(buf), jl = v.getUint32(12, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl))), bin = 28 + jl, clear = new Set();
  for (const m of j.materials || []) if (m.alphaMode && m.alphaMode !== 'OPAQUE') { const x = j.textures?.[m.pbrMetallicRoughness?.baseColorTexture?.index]?.source; if (x != null) clear.add(x); }
  const parts = (j.bufferViews || []).map(b => new Uint8Array(buf, bin + (b.byteOffset || 0), b.byteLength));
  for (const [n, i] of (j.images || []).entries()) { if (i.bufferView == null) continue; const old = parts[i.bufferView], im = await createImageBitmap(new Blob([old], { type: i.mimeType })), k = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); im.close(); const type = clear.has(n) ? 'image/png' : 'image/jpeg', b = await new Promise(r => c.toBlob(r, type, .86)); if (b && b.size < old.length) { parts[i.bufferView] = new Uint8Array(await b.arrayBuffer()); i.mimeType = type; } }
  let at = 0; const pos = parts.map((p, n) => { const o = at; j.bufferViews[n].byteOffset = o; j.bufferViews[n].byteLength = p.length; at += p.length + 3 & ~3; return o; }); j.buffers = [{ byteLength: at }];
  let t = new TextEncoder().encode(JSON.stringify(j)); const tl = t.length + 3 & ~3, out = new Uint8Array(28 + tl + at), o = new DataView(out.buffer); out.fill(32, 20, 20 + tl); out.set(t, 20); [0x46546c67, 2, out.length, tl, 0x4e4f534a].forEach((x, n) => o.setUint32(n * 4, x, true)); o.setUint32(20 + tl, at, true); o.setUint32(24 + tl, 0x004e4942, true); parts.forEach((p, n) => out.set(p, 28 + tl + pos[n])); return out.buffer;
}

// the shop turns the new model around and compares it with the photo
export function viewer(cv, scene, w, d, h, turn) {
  const R = new THREE.WebGLRenderer({ canvas: cv, antialias: true }), S = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, .05, 60), C = new OrbitControls(cam, cv); let g, on = true;
  R.toneMapping = THREE.NeutralToneMapping; const pm = new THREE.PMREMGenerator(R); S.environment = pm.fromScene(new RoomEnvironment(), .04).texture; S.environmentIntensity = .5; pm.dispose(); S.background = new THREE.Color('#f1e4e0'); const sun = new THREE.DirectionalLight('#fff6ea', 2); sun.position.set(3, 5, 4); S.add(sun);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(w, .012, .035), new THREE.MeshBasicMaterial({ color: '#8e1f3a' })); bar.position.set(0, .006, d / 2 + .12); S.add(bar); // this line marks the front
  const put = n => { if (g) S.remove(g); g = fit(scene, w, d, h, n); S.add(g); return g.userData; }; const info = put(turn);
  const r = Math.hypot(w, d, h) / 2; C.target.set(0, h / 2, 0); cam.position.set(.6, .55, 1).setLength(r / Math.sin(14 * Math.PI / 180) * 1.08).add(C.target); C.enablePan = false; C.minDistance = r * 1.4; C.maxDistance = r * 9;
  (function loop() { if (!on) return; requestAnimationFrame(loop); const W = cv.clientWidth, H = cv.clientHeight; if (!W) return; const p = Math.min(2, devicePixelRatio); if (cv.width !== Math.round(W * p) || cv.height !== Math.round(H * p)) { R.setPixelRatio(p); R.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); } C.update(); R.render(S, cam); })();
  return { info, turn: put, stop() { on = false; C.dispose(); R.dispose(); R.forceContextLoss(); } };
}
