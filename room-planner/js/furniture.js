// Every item is built from its real size, so a shop can type 240 × 95 × 80 cm and get its own sofa.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { want, loaded, fit } from './model3d.js';
import { FABRICS, WOODS, METALS, RUGS } from './catalog.js';

const TL = new THREE.TextureLoader();
export let onTexture = () => {};
export const setOnTexture = f => { onTexture = f; };
const tex = (file, srgb) => {
  const t = TL.load(`assets/${file}.webp`, () => onTexture());
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
};
const cache = {};
const once = (k, f) => cache[k] ??= f();
const std = o => new THREE.MeshStandardMaterial(o);

export function floorMaterial(kind, size) {
  return once('floor-' + kind, () => {
    if (kind === 'porcelain') { const t = porcelain(); t.repeat.setScalar(1 / size); return std({ map: t, roughness: .22 }); }
    const a = tex(kind, true), n = tex(kind + '_n'), r = tex(kind + '_r');
    [a, n, r].forEach(t => t.repeat.setScalar(1 / size));
    return std({ map: a, normalMap: n, roughnessMap: r, roughness: 1 });
  });
}
// UVs are in metres, so a repeat of 1/size keeps every texture at its true scale
const wood = c => once('w-' + c, () => {
  if (c === 'white') return std({ color: '#e6e4df', roughness: .42 });
  const t = tex(c, true); t.repeat.set(1 / 1.1, 1 / 1.1);
  return std({ map: t, roughness: .55, color: '#f2f2f2' });
});
const fabric = (c, velvet) => once('f-' + c + !!velvet, () => {
  const n = tex(velvet ? 'velvet_n' : 'linen_n'); n.repeat.setScalar(velvet ? 2 : 3.2);
  return std({ color: FABRICS[c] || c, normalMap: n, normalScale: new THREE.Vector2(.9, .9), roughness: .95 });
});
const metal = c => once('m-' + c, () => std(c === 'brass' ? { color: METALS.brass, metalness: 1, roughness: .32 } : { color: METALS[c] || c, roughness: .45 }));
const plain = (c, r = .8, extra = {}) => once('p-' + c + r + JSON.stringify(extra), () => std({ color: c, roughness: r, ...extra }));
export const lampGlow = std({ color: '#f3e6cf', emissive: '#ffd9a0', emissiveIntensity: .25, roughness: .9, side: THREE.DoubleSide });
const cloth2 = c => once('c2-' + c, () => { const m = fabric(c).clone(); m.side = THREE.DoubleSide; return m; });

// soft box: rounded edges plus a puff, for cushions as well as boards
function box(w, h, d, r = .008, k = 2, m = 1, puff = 0) {
  r = Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4);
  const line = L => { const a = []; for (let i = 0; i <= k; i++) a.push(-L / 2 + r * i / k); for (let i = 1; i < m; i++) a.push(-L / 2 + r + (L - 2 * r) * i / m); for (let i = k; i >= 0; i--) a.push(L / 2 - r * i / k); return a; };
  const n = 2 * k + m, X = line(w), Y = line(h), Z = line(d);
  let g = new THREE.BoxGeometry(1, 1, 1, n, n, n); g.deleteAttribute('uv'); g.deleteAttribute('normal');
  const P = g.attributes.position, v = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) {
    v.set(X[Math.round((P.getX(i) + .5) * n)], Y[Math.round((P.getY(i) + .5) * n)], Z[Math.round((P.getZ(i) + .5) * n)]);
    const u = v.x / w * 2, s = v.y / h * 2, q = v.z / d * 2;
    c.set(THREE.MathUtils.clamp(v.x, -w / 2 + r, w / 2 - r), THREE.MathUtils.clamp(v.y, -h / 2 + r, h / 2 - r), THREE.MathUtils.clamp(v.z, -d / 2 + r, d / 2 - r));
    v.sub(c); if (v.lengthSq() > 1e-12) v.setLength(r); v.add(c);
    if (puff) {
      const b = (a, e) => (1 - a * a) * (1 - e * e);
      v.y += Math.sign(v.y) * puff * b(u, q) * Math.abs(s); v.z += Math.sign(v.z) * puff * b(u, s) * Math.abs(q); v.x += Math.sign(v.x) * puff * .5 * b(s, q) * Math.abs(u);
    }
    P.setXYZ(i, v.x, v.y, v.z);
  }
  g.setIndex(g.index); g = mergeVertices(g, 1e-5); g.computeVertexNormals();
  return g;
}
const cyl = (r1, r2, h, s = 20) => { const g = new THREE.CylinderGeometry(r1, r2, h, s); return g; };

class Build {
  constructor() { this.b = new Map(); }
  put(mat, g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, grain = 'y') {
    if (g.index) g = g.toNonIndexed();
    if (!g.attributes.normal) g.computeVertexNormals();
    if (grain !== 'keep') {
      // box-project the UVs in metres, wood grain running along `grain`
      const p = g.attributes.position, uv = new Float32Array(p.count * 2), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
      const o = (this.b.size * 7 + (this.n = (this.n || 0) + 1) * .37) % 1;
      for (let i = 0; i < p.count; i += 3) {
        a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a); b.cross(c);
        const ax = Math.abs(b.x), ay = Math.abs(b.y), az = Math.abs(b.z);
        for (let j = i; j < i + 3; j++) {
          const q = [p.getX(j), p.getY(j), p.getZ(j)], skip = ax >= ay && ax >= az ? 0 : ay >= az ? 1 : 2;
          let [e, f] = [0, 1, 2].filter(n => n !== skip);
          if (grain === 'x' && e === 0) [e, f] = [f, e];
          if (grain === 'z' && e === 2) [e, f] = [f, e];
          uv[j * 2] = q[e] + o; uv[j * 2 + 1] = q[f] + o;
        }
      }
      g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    }
    const M = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(M);
    if (!this.b.has(mat)) this.b.set(mat, []);
    this.b.get(mat).push(g); return this;
  }
  done() {
    const G = new THREE.Group();
    for (const [mat, gs] of this.b) { const m = new THREE.Mesh(mergeGeometries(gs), mat); m.castShadow = m.receiveShadow = true; G.add(m); }
    return G;
  }
}
const legs = (B, mat, w, d, h, r = .02, inset = .06) => { for (const x of [-1, 1]) for (const z of [-1, 1]) B.put(mat, cyl(r, r * .7, h, 12), x * (w / 2 - inset), h / 2, z * (d / 2 - inset)); };

function sofa(B, { w, d, h, c }, L = 0) {
  const f = fabric(c), a = Math.min(.2, w * .13), leg = .1, sh = .42, bd = .2, iw = w - 2 * a, D = L ? .92 * Math.min(1, d / 1.4) : d, z0 = -d / 2;
  for (const x of [-1, 1]) for (const z of [z0 + .07, z0 + D - .07]) B.put(wood('walnut'), cyl(.024, .017, leg, 12), x * (w / 2 - .07), leg / 2, z);
  if (L) for (const x of [w / 2 - .08, w / 2 - .8]) B.put(wood('walnut'), cyl(.024, .017, leg, 12), x, leg / 2, d / 2 - .08);
  B.put(f, box(w - .02, .16, D - .02, .03), 0, leg + .08, z0 + D / 2);
  const n = Math.max(1, Math.round(iw / .72)), cw = iw / n, sd = D - bd - .02;
  if (L) B.put(f, box(cw + a - .01, .16, d - .02, .03), w / 2 - (cw + a) / 2, leg + .08, 0);
  B.put(f, box(w - .02, h - leg - .1, bd * .8, .06, 3), 0, leg + (h - leg - .1) / 2, z0 + bd * .4);
  B.put(f, box(a, .62 - leg, D - .01, .055, 3), -w / 2 + a / 2, leg + (.62 - leg) / 2, z0 + D / 2);
  B.put(f, box(a, .62 - leg, D - .01, .055, 3), w / 2 - a / 2, leg + (.62 - leg) / 2, z0 + D / 2);
  for (let i = 0; i < n; i++) {
    const x = -iw / 2 + cw * (i + .5), long = L && i === n - 1, dd = long ? d - bd - .02 : sd;
    B.put(f, box(cw - .008, sh - .24, dd, .05, 3, 4, .022), x, .25 + (sh - .24) / 2, z0 + bd - .01 + dd / 2 + .015);
    B.put(f, box(cw - .015, h - sh + .02, .17, .07, 3, 4, .035), x, sh + (h - sh) / 2 + .01, z0 + bd + .06, -.17);
  }
  const t = c === 'pomegranate' || c === 'clay' ? 'sand' : 'clay', p = fabric(t, true);
  B.put(p, box(.42, .42, .1, .04, 3, 4, .05), -iw / 2 + .24, sh + .2, z0 + bd + .23, -.32, .25, .06);
  if (iw > 1.5) B.put(fabric('sand', true), box(.4, .4, .1, .04, 3, 4, .05), iw / 2 - .24, sh + .19, z0 + bd + .23, -.32, -.22, -.05);
}
function cabinet(B, m, w, d, h, cols, rows, foot = .08, knob = 'black') {
  const t = .02;
  B.put(m, box(w, h - foot, d - .02, .004, 1), 0, foot + (h - foot) / 2, -.01, 0, 0, 0, h > w ? 'y' : 'x');
  B.put(plain('#2a2623'), box(w - .06, foot, d - .06, .002, 1), 0, foot / 2, -.01);
  const cw = w / cols, rh = (h - foot) / rows;
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const x = -w / 2 + cw * (i + .5), y = foot + rh * (j + .5);
    B.put(m, box(cw - .006, rh - .006, t, .004, 1), x, y, d / 2 - t / 2, 0, 0, 0, rh > cw ? 'y' : 'x');
    if (rh > cw) B.put(metal(knob), box(.012, Math.min(.35, rh * .3), .022, .004, 1), x + (i % 2 ? -1 : 1) * (cw / 2 - .04), y, d / 2 + .012);
    else B.put(metal(knob), box(Math.min(.16, cw * .35), .012, .022, .004, 1), x, y + rh / 2 - .045, d / 2 + .012);
  }
}

const MAKE = {
  sofa, corner: (B, p) => sofa(B, p, 1),
  armchair: (B, p) => sofa(B, p),
  diwan(B, { w, d, h, c }) {
    const n = Math.max(2, Math.round(w / .65)), v = fabric(c, true);
    B.put(v, box(w, .16, d, .05, 3, 5, .012), 0, .085, 0);
    B.put(fabric('sand'), box(w + .003, .035, d + .003, .01, 1), 0, .085, 0);
    for (let i = 0; i < n; i++) { const x = -w / 2 + w / n * (i + .5); B.put(v, box(w / n - .02, h - .17, .16, .06, 3, 4, .03), x, .16 + (h - .17) / 2, -d / 2 + .11, -.14); B.put(fabric('sand'), box(.05, h - .2, .19, .02, 2, 4, .02), x, .16 + (h - .17) / 2, -d / 2 + .115, -.14); }
  },
  coffee(B, { w, d, h, c }) {
    const m = wood(c);
    B.put(m, box(w, .035, d, .012, 2), 0, h - .0175, 0, 0, 0, 0, 'x'); B.put(m, box(w - .16, .02, d - .16, .006, 1), 0, h * .38, 0, 0, 0, 0, 'x');
    for (const x of [-1, 1]) for (const z of [-1, 1]) B.put(m, box(.045, h - .035, .045, .008, 1), x * (w / 2 - .07), (h - .035) / 2, z * (d / 2 - .07));
    B.put(plain('#e9e5dc', .35), cyl(.05, .03, .12, 24), w * .2, h + .06, -d * .1); B.put(plain('#7c3a45', .7), box(.24, .03, .17, .003, 1), -w * .17, h + .016, d * .05, 0, .3); B.put(plain('#d8cdb8', .8), box(.21, .025, .15, .003, 1), -w * .17, h + .044, d * .05, 0, .1);
  },
  tvunit(B, { w, d, h, c }) {
    cabinet(B, wood(c), w, d, h, Math.max(2, Math.round(w / .6)), 1, .1);
    B.put(plain('#3f5a57', .4), cyl(.045, .07, .2, 24), -w * .38, h + .1, 0); B.put(plain('#cfc6b6', .8), box(.22, .05, .16, .004, 1), w * .37, h + .025, 0, 0, .2);
  },
  tv(B, { w, d, h }) { B.put(plain('#17171a', .4), box(w, h, d, .006, 1), 0, h / 2, 0); B.put(plain('#0c0d11', .12), box(w - .014, h - .02, .004, .001, 1), 0, h / 2 + .002, d / 2); },
  bed(B, { w, d, h, c }) {
    const f = fabric(c), W = plain('#ece8e0', .95, {}), two = w > 1.35;
    legs(B, wood('walnut'), w, d, .1, .028); B.put(f, box(w, .24, d - .06, .035, 2), 0, .22, .03);
    B.put(f, box(w + .02, h - .1, .1, .04, 3), 0, .1 + (h - .1) / 2, -d / 2 + .05);
    const n = Math.max(3, Math.round(w / .24)); for (let i = 0; i < n; i++) B.put(f, box(w / n - .006, h * .5, .06, .025, 3, 3, .012), -w / 2 + w / n * (i + .5), h * .7, -d / 2 + .11);
    B.put(W, box(w - .1, .2, d - .18, .06, 3), 0, .42, .05);
    B.put(fabric('sand'), box(w - .02, .23, d * .62, .07, 3, 6, .018), 0, .45, d * .17); B.put(W, box(w - .015, .235, .22, .07, 3, 4, .018), 0, .455, -d * .15);
    B.put(fabric(c, true), box(w + .005, .24, d * .2, .07, 3, 4, .018), 0, .458, d * .34);
    for (const x of two ? [-1, 1] : [0]) { B.put(W, box(two ? w * .42 : w * .66, .15, .42, .06, 3, 4, .045), x * w * .235, .59, -d / 2 + .36, .28); B.put(f, box(two ? w * .3 : w * .45, .12, .34, .05, 3, 4, .04), x * w * .235, .63, -d / 2 + .55, .6); }
  },
  nightstand(B, { w, d, h, c }) { cabinet(B, wood(c), w, d, h, 1, 2, .06); B.put(plain('#c9b8a0', .5), cyl(.05, .07, .16, 24), 0, h + .08, 0); B.put(lampGlow, new THREE.CylinderGeometry(.08, .12, .16, 28, 1, true), 0, h + .24, 0, 0, 0, 0, 'keep'); },
  wardrobe(B, { w, d, h, c }) { cabinet(B, wood(c), w, d, h, Math.max(2, Math.round(w / .45)), 1, .08); },
  dresser(B, { w, d, h, c }) { cabinet(B, wood(c), w, d, h, 2, 3, .1); B.put(plain('#b2664b', .6), cyl(.05, .035, .17, 24), w * .33, h + .085, 0); },
  table(B, { w, d, h, c }) {
    const m = wood(c); B.put(m, box(w, .035, d, .01, 2), 0, h - .0175, 0, 0, 0, 0, 'x'); B.put(m, box(w - .2, .07, d - .2, .004, 1), 0, h - .07, 0, 0, 0, 0, 'x');
    for (const x of [-1, 1]) for (const z of [-1, 1]) B.put(m, box(.06, h - .035, .06, .01, 1), x * (w / 2 - .08), (h - .035) / 2, z * (d / 2 - .08));
    B.put(plain('#e9e5dc', .35), cyl(.15, .08, .07, 32), 0, h + .035, 0); for (const [x, z, k] of [[-.05, .02, '#b8472f'], [.05, .03, '#c98a2f'], [0, -.05, '#9c2338']]) B.put(plain(k, .5), new THREE.SphereGeometry(.045, 14, 10), x, h + .085, z);
  },
  chair(B, { w, d, h, c }) {
    const m = wood('oak'), f = fabric(c), s = .46;
    for (const x of [-1, 1]) { B.put(m, cyl(.017, .013, s - .04, 12), x * (w / 2 - .035), (s - .04) / 2, d / 2 - .05); B.put(m, cyl(.015, .015, h - .03, 12), x * (w / 2 - .035), (h - .03) / 2, -d / 2 + .055, -.05); }
    B.put(f, box(w - .01, .065, d - .06, .025, 3, 3, .01), 0, s - .02, .01); B.put(f, box(w - .02, h * .34, .05, .022, 3, 3, .01), 0, h * .81, -d / 2 + .055, -.07);
  },
  shelf(B, { w, d, h, c }) {
    const m = wood(c), t = .022, n = Math.max(2, Math.round(h / .36)), col = ['#7c3a45', '#d8cdb8', '#33475e', '#5d6749', '#c98a2f', '#e9e5dc', '#3a3632'];
    for (const x of [-1, 1]) B.put(m, box(t, h, d, .003, 1), x * (w - t) / 2, h / 2, 0); B.put(m, box(w - t, h - .04, .008, .002, 1), 0, h / 2, -d / 2 + .006);
    for (let i = 0; i <= n; i++) { const y = .04 + (h - .06) * i / n; B.put(m, box(w - 2 * t, t, d - .01, .003, 1), 0, y, 0, 0, 0, 0, 'x'); if (i === n) break;
      let x = -w / 2 + .05, k = i * 3; const end = i % 3 === 1 ? 0 : w * .28; while (x < end) { const b = .022 + (k * 7 % 5) * .005, H = .19 + (k * 5 % 4) * .02; B.put(plain(col[k % 7]), box(b, Math.min(H, h / n - .06), .16, .002, 1), x, y + .011 + Math.min(H, h / n - .06) / 2, -.03); x += b + .002; k++; }
      B.put(plain(col[(i * 2 + 1) % 7], .5), i % 2 ? cyl(.05, .035, .14, 20) : new THREE.SphereGeometry(.06, 18, 12), w * .32 - (i % 3 === 1 ? .1 : 0), y + (i % 2 ? .081 : .068), 0); }
  },
  desk(B, { w, d, h, c }) {
    const m = wood(c); B.put(m, box(w, .03, d, .008, 2), 0, h - .015, 0, 0, 0, 0, 'x'); B.put(m, box(.38, .3, d - .06, .004, 1), w / 2 - .22, h - .18, 0); for (const j of [0, 1]) { B.put(m, box(.37, .14, .018, .004, 1), w / 2 - .22, h - .11 - j * .145, d / 2 - .025, 0, 0, 0, 'x'); B.put(metal('black'), box(.1, .01, .02, .003, 1), w / 2 - .22, h - .08 - j * .145, d / 2 - .01); }
    for (const x of [-1, 1]) for (const z of [-1, 1]) B.put(metal('black'), box(.03, h - .03, .03, .004, 1), x * (w / 2 - .04), (h - .03) / 2, z * (d / 2 - .04));
    B.put(plain('#b9bbbf', .35, { metalness: .7 }), box(.32, .014, .22, .005, 1), -w * .12, h + .007, .02); B.put(plain('#18191d', .2), box(.32, .21, .008, .004, 1), -w * .12, h + .11, -.11, -.25);
  },
  rug(B, { w, d, h, c, photo }) {
    const m = photo ? photoMat(photo) : once(`rug-${c}-${(w / d).toFixed(2)}`, () => { const n = tex('linen_n'); n.repeat.set(w * 3, d * 3); return std({ map: rugTexture(c, w / d), normalMap: n, normalScale: new THREE.Vector2(1.6, 1.6), roughness: 1 }); });
    const g = new THREE.BoxGeometry(w - .1, h * .8, d); B.put(m, g, 0, h * .4 + .001, 0, 0, 0, 0, 'keep');
    const fr = []; for (let z = -d / 2 + .012; z < d / 2; z += .022) for (const s of [-1, 1]) { const q = new THREE.BoxGeometry(.055, .004, .007); q.translate(s * (w / 2 - .025), .003, z); fr.push(q); }
    B.put(plain('#d9cfb9', 1), mergeGeometries(fr), 0, 0, 0);
  },
  curtain(B, { w, d, h, c }) {
    const m = cloth2(c), each = w * .3; B.put(metal('brass'), cyl(.012, .012, w, 12), 0, h - .03, 0, 0, 0, Math.PI / 2); for (const s of [-1, 1]) B.put(metal('brass'), new THREE.SphereGeometry(.026, 16, 12), s * w / 2, h - .03, 0);
    for (const s of [-1, 1]) { const g = new THREE.PlaneGeometry(each, h - .06, 60, 10), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i) / h + .5, a = x / each * Math.PI * 2 * 6; P.setX(i, x * (1 - .1 * Math.sin(y * Math.PI))); P.setZ(i, Math.sin(a + s) * .035 * (1.15 - y * .4) + Math.sin(a * .37 + y * 2) * .012); } g.computeVertexNormals(); B.put(m, g, s * (w / 2 - each / 2 - .02), (h - .06) / 2 + .012, 0); }
  },
  picture(B, { w, d, h, c, photo }) {
    const m = METALS[c] ? metal(c) : wood(c), f = .025; for (const s of [-1, 1]) { B.put(m, box(f, h, d, .003, 1), s * (w - f) / 2, h / 2, 0); B.put(m, box(w, f, d, .003, 1), 0, h / 2 + s * (h - f) / 2, 0, 0, 0, 0, 'x'); }
    B.put(photo ? photoMat(photo) : once('art', () => std({ map: art(), roughness: .6 })), new THREE.PlaneGeometry(w - .04, h - .04), 0, h / 2, d * .15, 0, 0, 0, 'keep');
  },
  mirror(B, { w, d, h, c }) {
    const m = METALS[c] ? metal(c) : wood(c), s = new THREE.Shape(), a = new THREE.Shape(), arch = (S, x, y0, y1) => { S.moveTo(-x, y0); S.lineTo(x, y0); S.lineTo(x, y1 - x); S.absarc(0, y1 - x, x, 0, Math.PI); S.lineTo(-x, y0); };
    arch(s, w / 2, 0, h); arch(a, w / 2 - .02, .02, h - .02); B.put(m, new THREE.ExtrudeGeometry(s, { depth: d * .6, bevelEnabled: false, curveSegments: 40 }), 0, 0, -d / 2);
    B.put(plain('#dfe4e6', .04, { metalness: 1 }), new THREE.ShapeGeometry(a, 40), 0, 0, d * .1 + .003);
  },
  plant(B, { w, h, c }) {
    const k = c === 'clay' ? '#a9583d' : METALS[c], ph = Math.min(.36, h * .3), leaf = once('leaf', () => std({ color: '#47683a', roughness: .5, side: THREE.DoubleSide })), l2 = once('leaf2', () => std({ color: '#5f8148', roughness: .5, side: THREE.DoubleSide }));
    B.put(plain(k, .6), cyl(w * .36, w * .27, ph, 32), 0, ph / 2, 0); B.put(plain('#3a2c22', 1), cyl(w * .34, w * .34, .01, 24), 0, ph + .002, 0);
    let s = 5; const R = () => (s = (s * 16807) % 2147483647) / 2147483647; R(); R();
    for (let i = 0; i < 26; i++) {
      const q = i / 26, a = i * 2.4, top = ph + (h - ph) * (.4 + .55 * q), out = w * (.5 - q * .28) * (.75 + R() * .25), L = .3 + R() * .1, W = .075 + R() * .03;
      const g = new THREE.PlaneGeometry(W, L, 4, 8), P = g.attributes.position; for (let j = 0; j < P.count; j++) { const v = P.getY(j) / L + .5, u = P.getX(j) / W * 2; P.setXYZ(j, u * W * Math.sin(Math.PI * Math.min(1, v * .93 + .05)) ** .7, v * L, -.35 * v * v * L + Math.abs(u) * .018); } g.computeVertexNormals();
      const tilt = .35 + (1 - q) * .75, bx = Math.sin(a) * out * .45, bz = Math.cos(a) * out * .45, by = top - L * .7; g.rotateX(tilt);
      B.put(i % 3 ? leaf : l2, g, bx, by, bz, 0, a, 0);
      const e = new THREE.CatmullRomCurve3([new THREE.Vector3(0, ph, 0), new THREE.Vector3(bx * .35, (ph + by) / 2, bz * .35), new THREE.Vector3(bx, by, bz)]); B.put(l2, new THREE.TubeGeometry(e, 6, .005, 5), 0, 0, 0);
    }
  },
  floorlamp(B, { w, h, c }) { const m = metal(c); B.put(m, cyl(.13, .14, .025, 36), 0, .0125, 0); B.put(m, cyl(.009, .009, h - .1, 12), 0, h / 2 - .03, 0); B.put(lampGlow, new THREE.CylinderGeometry(w * .33, w * .5, .27, 40, 1, true), 0, h - .135, 0, 0, 0, 0, 'keep'); },
  pendant(B, { w, h, c }) { const m = metal(c); B.put(m, cyl(.05, .05, .025, 24), 0, h - .0125, 0); B.put(m, cyl(.004, .004, h - .2, 8), 0, h / 2 + .1, 0); const g = new THREE.SphereGeometry(w / 2, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2); g.scale(1, .8, 1); const k = METALS[c]; B.put(plain(k, .4, { side: 2, ...(c === 'brass' ? { metalness: 1 } : {}) }), g, 0, 0, 0); B.put(lampGlow, new THREE.SphereGeometry(.055, 20, 14), 0, .07, 0, 0, 0, 0, 'keep'); },
  pouf(B, { w, d, h, c }) { const f = fabric(c, true), g = new THREE.SphereGeometry(.5, 36, 20), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i) * 2, a = Math.atan2(P.getZ(i), P.getX(i)), r = (1 - Math.abs(y) ** 4) ** .3 * (1 - .035 * Math.abs(Math.cos(a * 5))); P.setXYZ(i, Math.cos(a) * r * w / 2, y * h / 2, Math.sin(a) * r * d / 2); } g.computeVertexNormals(); B.put(f, g, 0, h / 2, 0); B.put(fabric('sand'), new THREE.SphereGeometry(.03, 14, 8), 0, h - .005, 0); },
  sidetable(B, { w, d, h, c }) { const top = cyl(.5, .5, .028, 48); top.scale(w, 1, d); B.put(wood(c), top, 0, h - .014, 0, 0, 0, 0, 'x'); for (let i = 0; i < 3; i++) { const a = i * 2.094; B.put(metal('black'), cyl(.009, .009, h, 10), Math.sin(a) * w * .33, h / 2 - .014, Math.cos(a) * d * .33, Math.cos(a) * -.08, 0, Math.sin(a) * .08); } B.put(plain('#3f5a57', .4), cyl(.035, .05, .15, 22), w * .1, h + .075, 0); },
  roundtable(B, { w, d, h, c }) { const top = cyl(.5, .485, .035, 64); top.scale(w, 1, d); B.put(wood(c), top, 0, h - .0175, 0, 0, 0, 0, 'x'); B.put(wood(c), cyl(.045, .06, h - .06, 28), 0, h / 2, 0); const f = cyl(.24, .27, .03, 48); B.put(wood(c), f, 0, .015, 0, 0, 0, 0, 'x'); B.put(plain('#e9e5dc', .35), cyl(.13, .07, .06, 32), 0, h + .03, 0); for (const [x, z] of [[-.04, .02], [.05, 0], [0, -.05]]) B.put(plain('#c98a2f', .5), new THREE.SphereGeometry(.04, 14, 10), x, h + .075, z); },
  clock(B, { w, d, h, c }) { const m = METALS[c] ? metal(c) : wood(c), r = Math.min(w, h) / 2; B.put(m, new THREE.TorusGeometry(r - .014, .014, 12, 56), 0, h / 2, 0); B.put(plain('#f1ede4', .5), cyl(r - .014, r - .014, d * .6, 48), 0, h / 2, -d * .2, Math.PI / 2); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; B.put(plain('#2a2623'), box(i % 3 ? .005 : .009, .028, .004, .001, 1), Math.sin(a) * r * .78, h / 2 + Math.cos(a) * r * .78, d * .12, 0, 0, -a); } for (const [a, L, t] of [[-1.05, .5, .011], [1.05, .72, .007]]) B.put(plain('#2a2623'), box(t, r * L, .004, .001, 1), Math.sin(a) * r * L / 2, h / 2 + Math.cos(a) * r * L / 2, d * .14, 0, 0, -a); },
  crib(B, { w, d, h, c }) {
    const m = wood(c), y = .3; for (const x of [-1, 1]) for (const z of [-1, 1]) B.put(m, box(.045, h, .045, .01, 1), x * (w / 2 - .023), h / 2, z * (d / 2 - .023));
    for (const z of [-1, 1]) { for (const q of [y - .04, h - .06]) B.put(m, box(w - .08, .04, .028, .006, 1), 0, q, z * (d / 2 - .023), 0, 0, 0, 'x'); const n = Math.round(w / .09); for (let i = 1; i < n; i++) B.put(m, cyl(.007, .007, h - y - .02, 8), -w / 2 + w * i / n, (h + y) / 2 - .05, z * (d / 2 - .023)); }
    for (const x of [-1, 1]) { for (const q of [y - .04, h - .06]) B.put(m, box(.028, .04, d - .08, .006, 1), x * (w / 2 - .023), q, 0, 0, 0, 0, 'z'); const n = Math.round(d / .09); for (let i = 1; i < n; i++) B.put(m, cyl(.007, .007, h - y - .02, 8), x * (w / 2 - .023), (h + y) / 2 - .05, -d / 2 + d * i / n); }
    B.put(plain('#ece8e0', .95), box(w - .07, .12, d - .07, .04, 3), 0, y + .05, 0); B.put(fabric('sand', true), box(w * .5, .05, d - .06, .022, 3, 4, .01), w * .18, y + .125, 0); B.put(plain('#ece8e0', .95), box(.2, .07, .34, .03, 3, 4, .02), -w / 2 + .18, y + .14, 0);
  },
  heater(B, { w, d, h, c }) { const m = metal(c); B.put(m, box(w, h - .1, d, .03, 3), 0, h / 2 + .05, 0); for (const x of [-1, 1]) for (const z of [-1, 1]) B.put(plain('#1d1d20', .5), cyl(.018, .014, .1, 12), x * (w / 2 - .07), .05, z * (d / 2 - .07)); B.put(plain('#1a1412', .6), box(w * .74, h * .42, .012, .012, 2), 0, h * .56, d / 2 + .001); for (let i = 0; i < 4; i++) B.put(once('glow', () => std({ color: '#ff8a3c', emissive: '#ff5a14', emissiveIntensity: 1.1, roughness: .6 })), box(w * .64, .02, .01, .005, 1), 0, h * (.42 + i * .092), d / 2 + .006); for (const s of [-1, 1]) B.put(plain('#c9c6bf', .3), cyl(.022, .022, .03, 20), s * w * .2, h * .24, d / 2 + .01, Math.PI / 2); },
  fridge(B, { w, d, h, c }) { const m = plain(c === 'black' ? '#2b2c30' : '#e9eae8', .32, c === 'black' ? { metalness: .3 } : {}); B.put(plain('#a9aaa8', .6), box(w - .01, h - .03, d - .06, .01, 1), 0, h / 2 + .015, -.03); const k = h * .3; B.put(m, box(w, k - .008, .06, .02, 3), 0, h - k / 2, d / 2 - .03); B.put(m, box(w, h - k - .04, .06, .02, 3), 0, (h - k) / 2 + .016, d / 2 - .03); for (const [y, L] of [[h - k + .16, .2], [h - k - .24, .36]]) B.put(metal('black'), box(.018, L, .025, .006, 1), -w / 2 + .06, y, d / 2 + .012); },
  ac(B, { w, d, h }) { const m = plain('#efefec', .35); B.put(m, box(w, h, d, .035, 3), 0, h / 2, 0); B.put(plain('#55585c', .6), box(w - .1, .03, .01, .004, 1), 0, .05, d / 2 - .012, .5); B.put(plain('#d5d6d4', .5), box(w - .06, .004, .006, .001, 1), 0, h * .42, d / 2); },
};
// a shop's own photo printed on its carpet or picture
const photoMat = u => once('ph-' + u.length + u.slice(-60), () => { const t = TL.load(u, () => onTexture()); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return std({ map: t, roughness: .9 }); });
export function buildItem(kind, w, d, h, color, photo, model, turn) { if (model) { const s = loaded(model); if (s) return fit(s, w, d, h, turn); want(model); } const B = new Build(); MAKE[kind](B, { w, d, h, c: color, photo }); return B.done(); }
export { METALS, WOODS, RUGS };

// ---------- drawn textures ----------
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const toTex = (c, rep) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };
const rng = s => () => (s = (s * 16807) % 2147483647) / 2147483647;
function porcelain() {
  const [c, x] = canvas(1024, 1024), R = rng(77);
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) {
    x.save(); x.beginPath(); x.rect(i * 512, j * 512, 512, 512); x.clip(); x.fillStyle = ['#e6e4e0', '#e3e1dc', '#e8e6e2', '#e4e2de'][i * 2 + j]; x.fillRect(i * 512, j * 512, 512, 512);
    for (let k = 0; k < 9; k++) { let px = i * 512 + R() * 512, py = j * 512 - 20, a = 1.1 + R() * .8; x.strokeStyle = `rgba(120,118,116,${.05 + R() * .1})`; x.lineWidth = 1 + R() * 7; x.filter = `blur(${1 + R() * 5}px)`; x.beginPath(); x.moveTo(px, py); while (py < j * 512 + 540) { a += (R() - .5) * .7; a = Math.max(.5, Math.min(2.4, a)); px += Math.cos(a) * 34; py += Math.sin(a) * 34; x.lineTo(px, py); } x.stroke(); }
    x.restore();
  }
  x.filter = 'none'; x.fillStyle = '#b9b5ae'; for (const p of [0, 512]) { x.fillRect(p - 1.5, 0, 3, 1024); x.fillRect(0, p - 1.5, 1024, 3); } x.fillRect(1022.5, 0, 1.5, 1024); x.fillRect(0, 1022.5, 1024, 1.5);
  return toTex(c, true);
}
// a kilim: stepped diamonds in a border, my own drawing
function rugTexture(kind, ratio) {
  const P = { red: ['#7e1f2d', '#e0d2b4', '#22384f', '#c0812f', '#3c1a1f'], blue: ['#26425d', '#dfd3ba', '#8a2b34', '#c59a4a', '#16283a'], natural: ['#cfc1a7', '#6d5a48', '#a8674a', '#e8dfcc', '#8d7b66'] }[kind] || ['#7e1f2d', '#e0d2b4', '#22384f', '#c0812f', '#3c1a1f'];
  const u = 8, ny = 96, nx = Math.round(ny * ratio / 2) * 2, [c, x] = canvas(nx * u, ny * u), R = rng(9), px = (i, j, k) => { x.fillStyle = P[k]; x.fillRect(i * u, j * u, u, u); };
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const e = Math.min(i, j, nx - 1 - i, ny - 1 - j); let k = 0;
    if (e < 2) k = 4; else if (e < 3) k = 1; else if (e < 11) { const s = (Math.min(i, nx - 1 - i) === e ? j : i), z = Math.abs((s % 12) - 6), y = Math.abs(e - 6.5); k = z + y < 3 ? 3 : z + y < 5 ? 1 : 2; } else if (e < 12) k = 1; else if (e < 13) k = 4;
    else {
      const M = Math.max(1, Math.round((nx - 26) / 44)), cw = (nx - 26) / M, a = Math.abs(((i - 13) % cw) - cw / 2 + .5), b = Math.abs(j - ny / 2 + .5), q = Math.floor(a / 2) * 2 + Math.floor(b / 2) * 2 * .62;
      k = q < 3 ? 3 : q < 6 ? 4 : q < 9 ? 1 : q < 14 ? 2 : q < 16 ? 1 : q < 18 ? 3 : 0;
      if (!k) { const s = Math.abs((i % 14) - 7) + Math.abs((j % 14) - 7); if (s < 2) k = 3; else if (s === 3) k = 1; }
    }
    px(i, j, k);
  }
  for (let j = 0; j < ny * u; j += 2) { x.fillStyle = `rgba(${R() > .5 ? '255,240,220' : '20,10,10'},${R() * .09})`; x.fillRect(0, j, nx * u, 2); }
  for (let i = 0; i < nx * u; i += 3) { x.fillStyle = `rgba(0,0,0,${R() * .07})`; x.fillRect(i, 0, 1, ny * u); }
  return toTex(c);
}
function art() { // evening mountains
  const [c, x] = canvas(560, 720), R = rng(31), g = x.createLinearGradient(0, 0, 0, 720); g.addColorStop(0, '#e9d9c0'); g.addColorStop(.6, '#dfa27c'); g.addColorStop(1, '#c67a5c'); x.fillStyle = '#f0ece4'; x.fillRect(0, 0, 560, 720); x.beginPath(); x.rect(60, 70, 440, 580); x.clip(); x.fillStyle = g; x.fillRect(0, 0, 560, 720);
  x.fillStyle = '#f5e8cf'; x.beginPath(); x.arc(360, 230, 52, 0, 7); x.fill();
  ['#b97f73', '#8d5b62', '#5a4252', '#33303f'].forEach((k, i) => { x.fillStyle = k; x.beginPath(); x.moveTo(0, 720); let y = 330 + i * 85; for (let p = 0; p <= 560; p += 28) { y += (R() - .5) * 62; y += (330 + i * 85 - y) * .22; x.lineTo(p, y); } x.lineTo(560, 720); x.fill(); });
  return toTex(c);
}
