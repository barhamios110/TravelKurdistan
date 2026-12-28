import * as V from './view.js';
import { KINDS, PRODUCTS, GROUPS, FLOORS, PAINTS, PAINT_PRICE, FABRICS, WOODS, METALS, RUGS, swatch } from './catalog.js';
import { t, lang, setLang, nameOf, num } from './i18n.js';

const $ = s => document.querySelector(s), esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const load = (k, d) => { try { return JSON.parse(localStorage.getItem('room.' + k)) ?? d; } catch { return d; } }, save = (k, v) => { try { localStorage.setItem('room.' + k, JSON.stringify(v)); } catch { /* private mode: keep going without saving */ } };
const uid = () => Math.random().toString(36).slice(2, 9), clone = o => JSON.parse(JSON.stringify(o)), clamp = (v, a, b) => a > b ? (a + b) / 2 : Math.max(a, Math.min(b, v));

// ---------- data ----------
const set = { lang: 'en', cur: 'IQD', rate: 1400, extras: true, ...load('settings', {}) };
let shop = load('shop', null) || { name: '', phone: '', products: clone(PRODUCTS) };
const P = sku => shop.products.find(p => p.sku === sku);
const it = (sku, o) => ({ id: uid(), sku, color: P(sku)?.colors[0], x: 0, z: 0, r: 0, ...o });
function blank(w, l, h) {
  const s = { name: '', w, l, h, wall: PAINTS[0], floor: 'laminate', budget: 0, openings: [], items: [] };
  s.openings.push({ id: uid(), type: 'window', wall: 3, u: 0, w: Math.min(1.5, l - .6), h: 1.35, sill: .85 }, { id: uid(), type: 'door', wall: 1, u: l / 2 - .65, w: .9, h: 2.05, sill: 0 });
  return s;
}
function furnished(w, l, h) {
  const s = blank(w, l, h); st = s; const add = (sku, color, place) => { const i = P(sku) && P(sku).on ? it(sku) : null; if (!i) return; if (color && P(sku).colors.includes(color)) i.color = color; if (place) place(i); if (!fits(i) || problems(i).length) { if (!autoPlace(i) || problems(i).length) return; } s.items.push(i); };
  const big = w * l;
  add(w >= 3 ? 'sofa3' : 'sofa2', 'olive', i => { i.x = 0; i.z = -l / 2 + size(i).d / 2 + .02; });
  add(big > 8 ? 'rug' : 'rugS', 'red', i => { i.x = 0; i.z = .1; }); add('coffee', 'walnut', i => { i.x = 0; i.z = -l / 2 + 1.55; });
  add('picture', 'oak', i => { i.wall = 0; i.u = -.42; i.y = 1.3; }); add('picture', 'oak', i => { i.wall = 0; i.u = .42; i.y = 1.3; });
  add('curtain', 'sand', i => { i.win = s.openings[0].id; });
  add('plant', 'white', i => { i.x = -w / 2 + .32; i.z = -l / 2 + .32; }); add('floorlamp', 'brass', i => { i.x = w / 2 - .3; i.z = -l / 2 + .3; });
  if (l >= 2.8) { add('tvunit', 'walnut', i => { i.x = 0; i.z = l / 2 - .22; i.r = Math.PI; }); add('tv55', 'black', i => { i.wall = 2; i.u = 0; i.y = .95; }); }
  add('pendant', 'brass'); return s;
}
let st, rooms, cur, sel = null, undoS = [], redoS = [], mark = '', shopOpen = false, group = 'all', query = '', tab = 'items', budgetNow = 0;

const size = i => { const p = P(i.sku); return p || { w: .5, d: .5, h: .5, kind: 'coffee', price: 0, colors: ['oak'], name: { en: '?' }, place: 'floor' }; };
const K = i => KINDS[size(i).kind];
const half = i => { const p = size(i), c = Math.abs(Math.cos(i.r)), s = Math.abs(Math.sin(i.r)); return [c * p.w / 2 + s * p.d / 2, s * p.w / 2 + c * p.d / 2]; };
const fits = i => { const p = size(i), k = K(i).place; if (p.h > st.h + .001) return false; if (k === 'wall') return p.w <= V.wallLen(st, i.wall ?? 0); if (k === 'window') return true; const [a, b] = half(i); return 2 * a <= st.w + .001 && 2 * b <= st.l + .001; };
const winOf = i => st.openings.find(o => o.id === i.win);
function pose(i) { // where the item really stands
  const p = size(i), k = K(i).place;
  if (k === 'wall') { const [x, z] = V.onWall(st, i.wall, i.u, p.d / 2 + .004); return { x, z, y: i.y, r: V.wallR[i.wall], h: p.h, wall: i.wall }; }
  if (k === 'window') { const o = winOf(i); const [x, z] = V.onWall(st, o.wall, o.u, p.d / 2 + .02); return { x, z, y: 0, r: V.wallR[o.wall], h: Math.min(st.h - .04, o.sill + o.h + .2), w: Math.min(V.wallLen(st, o.wall), Math.max(p.w, o.w + .5)), wall: o.wall }; }
  return { x: i.x, z: i.z, y: k === 'ceiling' ? st.h - p.h : 0, r: i.r, h: p.h };
}
function settle(i) { // keep it inside the room
  const p = size(i), k = K(i).place;
  if (k === 'wall') { const L = V.wallLen(st, i.wall) / 2; i.u = clamp(i.u, -L + p.w / 2, L - p.w / 2); i.y = clamp(i.y, .02, st.h - p.h - .02); }
  else if (k !== 'window') { const [a, b] = half(i); i.x = clamp(i.x, -st.w / 2 + a + .005, st.w / 2 - a - .005); i.z = clamp(i.z, -st.l / 2 + b + .005, st.l / 2 - b - .005); }
}
// footprints as rectangles; the corner sofa has two
function rects(i) {
  const p = size(i), L = [];
  if (p.kind === 'corner') { const D = .92 * Math.min(1, p.d / 1.4), a = Math.min(.2, p.w * .13), n = Math.max(1, Math.round((p.w - 2 * a) / .72)), c = (p.w - 2 * a) / n + a; L.push([0, -p.d / 2 + D / 2, p.w, D], [p.w / 2 - c / 2, 0, c, p.d]); } else L.push([0, 0, p.w, p.d]);
  const c = Math.cos(i.r), s = Math.sin(i.r); return L.map(([x, z, w, d]) => ({ x: i.x + c * x + s * z, z: i.z - s * x + c * z, w, d, r: i.r }));
}
function hit(a, b) {
  for (const q of [a, b]) for (const e of [0, Math.PI / 2]) { const ax = Math.cos(q.r + e), az = -Math.sin(q.r + e), ext = r => { const c = Math.cos(r.r), s = Math.sin(r.r); return Math.abs(ax * c - az * s) * r.w / 2 + Math.abs(ax * s + az * c) * r.d / 2; }; if (Math.abs((a.x - b.x) * ax + (a.z - b.z) * az) >= ext(a) + ext(b) - .015) return false; } return true;
}
const doorRect = o => { const [x, z] = V.onWall(st, o.wall, o.u, .35); return { x, z, w: o.w, d: .7, r: V.wallR[o.wall] }; };
function problems(i, quick) {
  const out = [], p = size(i), k = K(i).place; if (!fits(i)) out.push('tooBig');
  if (k === 'floor') {
    const A = rects(i); if (st.items.some(j => j.id !== i.id && K(j).place === 'floor' && rects(j).some(b => A.some(a => hit(a, b))))) out.push('overlap'); if (quick && out.length) return out;
    if (st.openings.some(o => !o.sill && A.some(a => hit(a, doorRect(o))))) out.push('blocks');
    if (KINDS[p.kind].back) for (const o of st.openings) if (o.sill && p.h > o.sill + .12) { const [x, z] = V.onWall(st, o.wall, o.u, .1); if (A.some(a => hit(a, { x, z, w: o.w, d: .2, r: V.wallR[o.wall] }))) { out.push('tallWin'); break; } }
  } else if (k === 'wall') {
    const o1 = (a, b) => Math.abs(a.u - b.u) < (a.w + b.w) / 2 - .005 && a.y < b.y + b.h - .005 && b.y < a.y + a.h - .005, me = { u: i.u, y: i.y, w: p.w, h: p.h };
    if (st.openings.some(o => o.wall === i.wall && o1(me, { u: o.u, y: o.sill, w: o.w, h: o.h })) || st.items.some(j => j.id !== i.id && K(j).place === 'wall' && j.wall === i.wall && o1(me, { u: j.u, y: j.y, w: size(j).w, h: size(j).h }))) out.push('overlap');
    else for (const j of st.items) if (K(j).place === 'floor' && size(j).h > i.y + .03) { const q = pose(i); if (rects(j).some(b => hit({ x: q.x, z: q.z, w: p.w, d: p.d, r: q.r }, b))) { out.push('overlap'); break; } }
  } return out;
}
function autoPlace(i) {
  const p = size(i), k = K(i), ok = () => { settle(i); return fits(i) && !problems(i, true).length; };
  if (k.place === 'window') { const used = new Set(st.items.map(j => j.win)), o = st.openings.find(o => o.sill && !used.has(o.id)) || st.openings.find(o => o.sill); if (!o) return false; i.win = o.id; return true; }
  if (k.place === 'ceiling' || k.place === 'flat') { if (k.place === 'flat' && p.w > st.w && p.w <= st.l) i.r = Math.PI / 2; i.x = i.z = 0; settle(i); return fits(i); }
  if (k.place === 'wall') {
    const near = st.items.find(j => size(j).kind === (p.kind === 'tv' ? 'tvunit' : p.kind === 'picture' ? 'sofa' : '')), order = [0, 3, 1, 2]; i.y = Math.min(k.y, st.h - p.h - .1);
    if (near) { const w = V.wallR.findIndex(r => Math.abs(Math.cos(r - near.r) - 1) < .01); if (w >= 0) { i.wall = w; i.u = V.toU(w, near.x, near.z); if (ok()) return true; order.unshift(w); } }
    for (const w of order) { i.wall = w; const L = V.wallLen(st, w) / 2; for (let d = 0; d <= L; d += .1) for (const s of [1, -1]) { i.u = d * s; if (ok() && Math.abs(i.u - d * s) < .06) return true; } } return false;
  }
  if (p.kind === 'chair') for (const T of st.items.filter(j => ['table', 'desk'].includes(size(j).kind))) { const q = size(T), n = Math.max(1, Math.floor(q.w / .62)); for (const side of q.kind === 'desk' ? [1] : [1, -1]) for (let a = 0; a < n; a++) { const lx = (a - (n - 1) / 2) * (q.w / n), lz = side * (q.d / 2 + p.d / 2 + .03), c = Math.cos(T.r), s = Math.sin(T.r); const X = T.x + c * lx + s * lz, Z = T.z - s * lx + c * lz; i.x = X; i.z = Z; i.r = T.r + (side > 0 ? Math.PI : 0); if (ok() && Math.hypot(i.x - X, i.z - Z) < .05) return true; } }
  if (p.kind === 'coffee') { const s = st.items.find(j => ['sofa', 'corner'].includes(size(j).kind)); if (s) { const D = size(s).d / 2 + p.d / 2 + .38; i.r = s.r; i.x = s.x + Math.sin(s.r) * D; i.z = s.z + Math.cos(s.r) * D; if (ok()) return true; } }
  if (k.back || ['armchair', 'plant', 'floorlamp'].includes(p.kind)) for (const w of [0, 3, 1, 2]) { i.r = V.wallR[w]; const L = V.wallLen(st, w) / 2, edge = !k.back; for (let d = 0; d <= L; d += .08) for (const s of [1, -1]) { const u = edge ? (L - p.w / 2 - .05 - d) * s : d * s;[i.x, i.z] = V.onWall(st, w, u, p.d / 2 + .01); if (ok() && !problems(i).length && Math.abs(V.toU(w, i.x, i.z) - u) < .06) return true; } }
  let best = null; for (const r of [i.r, i.r + Math.PI / 2]) { i.r = r; for (let x = -st.w / 2; x <= st.w / 2; x += .15) for (let z = -st.l / 2; z <= st.l / 2; z += .15) { i.x = x; i.z = z; if (ok()) { const q = problems(i).length * 9 + Math.hypot(i.x, i.z); if (!best || q < best.q) best = { q, x: i.x, z: i.z, r }; } } }
  if (best) { Object.assign(i, { x: best.x, z: best.z, r: best.r }); return true; } i.x = i.z = 0; i.r = 0; settle(i); return true;
}

// ---------- saving, undo ----------
function commit() { const j = JSON.stringify(st); if (j === mark) return; undoS.push(mark); if (undoS.length > 60) undoS.shift(); redoS = []; mark = j; store(); render(); }
function store() { rooms[cur] = st; save('rooms', rooms); save('current', cur); }
function step(a, b) { if (!a.length) return; b.push(mark); mark = a.pop(); st = JSON.parse(mark); sel = null; store(); draw3d(true); render(); }
function open(id) { cur = id; st = rooms[id]; mark = JSON.stringify(st); undoS = []; redoS = []; sel = null; draw3d(true, true); render(); store(); }

// ---------- 3D ----------
function draw3d(room, refit) {
  st.items = st.items.filter(i => P(i.sku) && (K(i).place !== 'window' || winOf(i)));
  if (room) V.setRoom(st, refit);
  V.syncItems(st.items.map(i => { const p = size(i), q = pose(i), w = q.w || p.w; return { id: i.id, key: [p.kind, w, p.d, q.h, i.color].join(), kind: p.kind, w, d: p.d, h: q.h, color: i.color, x: q.x, y: q.y, z: q.z, r: q.r, wall: q.wall }; }));
  outline();
}
const picked = () => sel && (sel.type === 'item' ? st.items : st.openings).find(o => o.id === sel.id);
function outline() {
  const o = picked(); if (!o) { V.setOutline(null); $('#warn').hidden = true; return; } let bad = [], R;
  if (sel.type === 'open') { const [x, z] = V.onWall(st, o.wall, o.u, .012); R = [{ x, z, y: o.sill + o.h / 2, r: V.wallR[o.wall], w: o.w + .08, d: o.h + .06, up: true }]; }
  else { const k = K(o).place; bad = problems(o); if (k === 'wall') { const [x, z] = V.onWall(st, o.wall, o.u, .012), p = size(o); R = [{ x, z, y: o.y + p.h / 2, r: V.wallR[o.wall], w: p.w, d: p.h, up: true }]; } else if (k === 'window') { const q = pose(o), [x, z] = V.onWall(st, q.wall, winOf(o).u, .1); R = [{ x, z, y: .008, r: q.r, w: q.w, d: .16 }]; } else R = rects(o).map(r => ({ ...r, y: k === 'flat' ? .02 : .012 })); if (R.length > 1) R = [{ x: o.x, z: o.z, r: o.r, w: size(o).w, d: size(o).d, y: .012 }]; }
  V.setOutline(R, bad.length > 0); $('#warn').hidden = !bad.length; $('#warn').textContent = bad.map(t).join(' · ');
}
function select(s) { sel = s; outline(); bar(); }

const pts = new Map(); let drag = null, tap = null;
function pointers() {
  const c = $('#view');
  c.addEventListener('pointerdown', e => {
    pts.set(e.pointerId, e); $('#hint').hidden = true; if (document.activeElement?.blur) document.activeElement.blur();
    if (pts.size > 1) { if (drag) drop(); tap = null; V.orbitOn(true); return; }
    const h = V.pick(e.clientX, e.clientY); tap = { x: e.clientX, y: e.clientY, h, t: performance.now() };
    const same = h && sel && h.id === sel.id; if (h && (same || (e.pointerType === 'mouse' && e.button === 0))) { V.orbitOn(false); if (!same) select(h); c.setPointerCapture(e.pointerId); start(e); }
  }, true);
  c.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId); if (!p) { if (e.pointerType === 'mouse') c.style.cursor = V.pick(e.clientX, e.clientY) ? 'grab' : ''; return; }
    if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 7) { tap = null; if (drag) drag.on = true; }
    if (drag?.on) move(e); else if (!drag && V.getMode() === 'inside' && pts.size === 1 && !tap) V.turn(e.clientX - p.clientX, e.clientY - p.clientY); pts.set(e.pointerId, e);
  });
  const up = e => { pts.delete(e.pointerId); if (drag) drop(); V.orbitOn(true); if (tap && e.type === 'pointerup' && performance.now() - tap.t < 600) { if (tap.h) select(tap.h); else if (sel) select(null); else if (V.getMode() === 'inside') { const p = V.planePoint(e.clientX, e.clientY); if (p) V.walkTo(...p); } } tap = null; };
  c.addEventListener('pointerup', up); c.addEventListener('pointercancel', up);
}
function start(e) {
  const o = picked(); if (!o) return; drag = { on: false, dx: 0, dz: 0 };
  if (sel.type === 'open' || ['wall', 'window'].includes(K(o).place)) { if (K2(o) === 'window') { drag = null; return; } const w = V.wallPoint(e.clientX, e.clientY, o.wall); if (w) { drag.dx = o.u - w.u; drag.dz = (o.y ?? 0) - w.y; } }
  else { drag.y = K(o).place === 'ceiling' ? st.h - .6 : Math.min(.4, size(o).h / 2); const p = V.planePoint(e.clientX, e.clientY, drag.y); if (p) { drag.dx = o.x - p[0]; drag.dz = o.z - p[1]; } }
}
const K2 = o => sel.type === 'item' ? K(o).place : '';
function move(e) {
  const o = picked(); if (!o) return;
  if (sel.type === 'open') {
    const w = V.wallPoint(e.clientX, e.clientY); if (!w) return; const old = [o.wall, o.u], L = V.wallLen(st, w.wall) / 2; if (o.w + .1 > 2 * L) return; o.wall = w.wall; o.u = clamp(w.u + (w.wall === old[0] ? drag.dx : 0), -L + o.w / 2 + .05, L - o.w / 2 - .05);
    if (w.wall !== old[0]) drag.dx = 0; if (clash(o)) { [o.wall, o.u] = old; return; } draw3d(true); return;
  }
  const k = K(o);
  if (k.place === 'wall') { const w = V.wallPoint(e.clientX, e.clientY); if (!w || size(o).w > V.wallLen(st, w.wall)) return; if (w.wall !== o.wall) drag.dx = 0; o.wall = w.wall; o.u = w.u + drag.dx; o.y = w.y + drag.dz; settle(o); }
  else {
    const p = V.planePoint(e.clientX, e.clientY, drag.y); if (!p) return; const x = clamp(p[0] + drag.dx, -st.w / 2, st.w / 2), z = clamp(p[1] + drag.dz, -st.l / 2, st.l / 2); o.x = x; o.z = z;
    if (k.back) { const D = size(o).d; let best = null; for (let i = 0; i < 4; i++) { const [nx, nz] = V.wallNormal(i), dist = x * nx + z * nz + (i % 2 ? st.w : st.l) / 2 - (Math.abs(Math.cos(V.wallR[i] - o.r) - 1) < .01 ? .12 : 0); if (dist < D / 2 + .28 && (!best || dist < best.d) && size(o).w <= V.wallLen(st, i)) best = { d: dist, i }; } if (best) { o.r = V.wallR[best.i];[o.x, o.z] = V.onWall(st, best.i, V.toU(best.i, x, z), D / 2 + .01); } }
    settle(o);
  } draw3d(false);
}
function drop() { if (drag?.on) commit(); drag = null; }
const clash = o => st.openings.some(q => q !== o && q.wall === o.wall && Math.abs(q.u - o.u) < (q.w + o.w) / 2 + .1);

function addItem(sku) {
  const i = it(sku); if (!autoPlace(i)) return toast(t(K(i).place === 'window' ? 'needWindow' : fits(i) ? 'noSpace' : 'tooBig')); if (!fits(i)) toast(t('tooBig'));
  st.items.push(i); sel = { type: 'item', id: i.id }; draw3d(); commit(); bar();
}
function addOpening(type) {
  const o = { id: uid(), type, u: 0, ...(type === 'door' ? { w: .9, h: Math.min(2.05, st.h - .15), sill: 0 } : { w: 1.2, h: Math.min(1.35, st.h - 1), sill: .85 }) };
  for (const w of type === 'door' ? [1, 2, 0, 3] : [0, 3, 1, 2]) { o.wall = w; const L = V.wallLen(st, w) / 2 - o.w / 2 - .05; for (let d = 0; d <= L; d += .1) for (const s of [1, -1]) { o.u = d * s; if (!clash(o)) { st.openings.push(o); sel = { type: 'open', id: o.id }; draw3d(true); commit(); bar(); return; } } } toast(t('noSpace'));
}
function resizeRoom(w, l, h) {
  st.w = w; st.l = l; st.h = h;
  st.openings = st.openings.filter(o => { const L = V.wallLen(st, o.wall) / 2; if (o.w + .1 > 2 * L) o.w = Math.max(.5, 2 * L - .2); if (o.sill + o.h > h - .1) o.h = h - .1 - o.sill; o.u = clamp(o.u, -L + o.w / 2 + .05, L - o.w / 2 - .05); return o.h > .3; });
  st.items = st.items.filter(i => K(i).place !== 'window' || winOf(i)); for (const i of st.items) { const k = K(i); if (k.back) { let best = 9, bi = -1; for (let j = 0; j < 4; j++) if (Math.abs(Math.cos(V.wallR[j] - i.r) - 1) < .01) bi = j; if (bi >= 0) { const u = V.toU(bi, i.x, i.z); const p = size(i);[i.x, i.z] = V.onWall(st, bi, u, p.d / 2 + .01); } } settle(i); }
  sel = null; draw3d(true, true);
}

// ---------- money ----------
const fmt = q => set.cur === 'USD' ? '$' + Math.round(q / set.rate).toLocaleString('en-US') : Math.round(q).toLocaleString('en-US') + (lang === 'ckb' ? ' د.ع' : ' IQD');
function bill() {
  const m = new Map(); for (const i of st.items) { const p = P(i.sku); if (!p) continue; const e = m.get(p.sku) || { p, n: 0 }; e.n++; m.set(p.sku, e); }
  const L = [...m.values()].map(e => ({ name: nameOf(e.p), n: e.n, unit: e.p.price, sum: e.p.price * e.n, ex: e.p.ex, sku: e.p.sku }));
  if (set.extras) { const A = st.w * st.l, W = 2 * (st.w + st.l) * st.h - st.openings.reduce((a, o) => a + o.w * o.h, 0); L.push({ name: t(st.floor), area: A, unit: FLOORS[st.floor].price, sum: A * FLOORS[st.floor].price, ex: true }, { name: t('paint'), area: W, unit: PAINT_PRICE, sum: W * PAINT_PRICE, ex: true }); }
  return { L, total: L.reduce((a, b) => a + b.sum, 0), ex: L.some(l => l.ex) };
}
function listText() { const b = bill(); return [`${st.name || t('myRoom')}, ${st.w} × ${st.l} m` + (shop.name ? ` (${shop.name})` : ''), ...b.L.map(l => `${l.area ? l.area.toFixed(1) + ' m²' : l.n + ' ×'} ${l.name}: ${fmt(l.sum)}`), `${t('total')}: ${fmt(b.total)}`, ...(b.ex ? [t('example')] : [])].join('\n'); }

// ---------- interface ----------
let toastT; function toast(m) { const e = $('#toast'); e.textContent = m; e.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { e.hidden = true; }, 2800); }
const pics = {}; const picKey = p => [p.kind, p.w, p.d, p.h, p.colors[0]].join();
const card = p => `<button class="card" data-add="${esc(p.sku)}"><img alt="" ${pics[picKey(p)] ? `src="${pics[picKey(p)]}"` : ''} data-pic="${esc(picKey(p))}"><b>${esc(nameOf(p))}</b><span class="dim" dir="ltr">${Math.round(p.w * 100)} × ${Math.round(p.d * 100)} × ${Math.round(p.h * 100)} cm</span><span class="price">${fmt(p.price)}${p.ex ? ` <i>${t('exTag')}</i>` : ''}</span></button>`;
function thumbs() { for (const p of shop.products) { const k = picKey(p); if (k in pics) continue; pics[k] = ''; V.queueThumb({ ...p }, p.colors[0], u => { pics[k] = u; document.querySelectorAll('[data-pic]').forEach(e => { if (e.dataset.pic === k) e.src = u; }); }); } }
function itemsTab() { $('#t-items').innerHTML = `<input id="q" type="search" placeholder="${t('search')}" aria-label="${t('search')}" value="${esc(query)}"><div class="chips">${['all', ...GROUPS].map(g => `<button data-group="${g}" aria-pressed="${g === group}">${t(g)}</button>`).join('')}</div><div id="grid"></div>`; grid(); }
function grid() { const q = query.trim().toLowerCase(), L = shop.products.filter(p => p.on && (group === 'all' || p.group === group) && (!q || (p.name.en + ' ' + p.name.ckb).toLowerCase().includes(q))); $('#grid').innerHTML = L.map(card).join('') || `<p class="mute">${t('noItems')}</p>`; }
const sw = (c, on, d) => `<button class="sw" style="--c:${esc(c)}" ${d} aria-pressed="${on}" aria-label="${esc(d.split('"')[1] || c)}"></button>`;
function roomTab() {
  const f = (k, v, a) => `<label>${t(k)}<span class="unit"><input id="r-${a}" data-size="${a}" inputmode="decimal" value="${v}" dir="ltr"><em>${t('m')}</em></span></label>`;
  $('#t-room').innerHTML = `<h2>${t('size')}</h2><div class="three">${f('width', st.w, 'w')}${f('length', st.l, 'l')}${f('height', st.h, 'h')}</div><p class="mute">${t('area')}: <bdi>${(st.w * st.l).toFixed(1)} m²</bdi></p>
  <h2>${t('doorsWindows')}</h2><div class="row"><button class="btn" data-open="door">${t('addDoor')}</button><button class="btn" data-open="window">${t('addWindow')}</button></div><p class="mute">${t('owTip')}</p>
  <h2>${t('wall')}</h2><div class="sws">${PAINTS.map(c => sw(c, st.wall === c, `data-wall="${c}"`)).join('')}<label class="sw pick" style="--c:${esc(st.wall)}"><input id="wallpick" type="color" value="${esc(st.wall)}" aria-label="${t('other')}"></label></div>
  <h2>${t('floor')}</h2><div class="floors">${Object.entries(FLOORS).map(([k, v]) => `<button data-floor="${k}" aria-pressed="${st.floor === k}"><s style="background:${k === 'porcelain' ? v.c : `url(assets/${k}.webp) center/180%`}"></s><b>${t(k)}</b><span>${fmt(v.price)} / m²</span></button>`).join('')}</div>
  <h2>${t('rooms')}</h2><label>${t('roomName')}<input id="r-name" value="${esc(st.name)}" placeholder="${t('myRoom')}"></label><div class="chips wrap">${Object.entries(rooms).map(([id, r]) => `<button data-room="${esc(id)}" aria-pressed="${id === cur}">${esc(r.name || t('myRoom'))} <bdi>${r.w} × ${r.l}</bdi></button>`).join('')}</div><div class="row"><button class="btn" id="newroom">${t('newRoom')}</button>${Object.keys(rooms).length > 1 ? `<button class="btn" id="delroom">${t('deleteRoom')}</button>` : ''}</div>`;
}
function costTab() {
  const b = bill(), left = st.budget - b.total, wa = 'https://wa.me/' + (shop.phone || '').replace(/\D/g, '') + '?text=' + encodeURIComponent(listText());
  $('#t-list').innerHTML = `<p class="sum"><span>${t('total')}</span><b>${fmt(b.total)}</b></p>${b.ex ? `<p class="note">${t('example')}</p>` : ''}
  <label>${t('budget')}<span class="unit"><input id="budget" inputmode="numeric" dir="ltr" value="${st.budget ? (set.cur === 'USD' ? Math.round(st.budget / set.rate) : st.budget).toLocaleString('en-US') : ''}"><em>${set.cur === 'USD' ? '$' : lang === 'ckb' ? 'د.ع' : 'IQD'}</em></span></label>
  ${st.budget ? `<div class="bar ${left < 0 ? 'bad' : ''}"><i style="width:${Math.min(100, b.total / st.budget * 100)}%"></i></div><p class="mute"><bdi>${fmt(Math.abs(left))}</bdi> ${t(left < 0 ? 'over' : 'left')}</p>` : ''}
  <ul class="bill">${b.L.map(l => `<li><span><b>${esc(l.name)}</b><small>${l.area ? `<bdi>${l.area.toFixed(1)} m²</bdi> × ` : l.n > 1 ? `${l.n} × ` : ''}<bdi>${fmt(l.unit)}</bdi></small></span><bdi>${fmt(l.sum)}</bdi></li>`).join('') || `<li class="mute">${t('empty')}</li>`}</ul>
  <label class="check"><input type="checkbox" id="extras" ${set.extras ? 'checked' : ''}>${t('include')}</label>
  <label>${t('rate')}<input id="rate" inputmode="numeric" dir="ltr" value="${set.rate}"></label>
  <div class="acts"><a class="btn main" href="${esc(wa)}" target="_blank" rel="noopener">${t('whatsapp')}</a><button class="btn" id="copy">${t('copy')}</button><button class="btn" id="pic">${t('picture')}</button></div><textarea id="plain" readonly hidden rows="8"></textarea>`;
}
function bar() {
  const o = picked(), b = $('#bar'); b.hidden = !o; document.body.classList.toggle('sel', !!o); if (!o) return; const B = (a, k, ic) => `<button data-act="${a}" title="${t(k)}" aria-label="${t(k)}"><svg viewBox="0 0 24 24"><path d="${ic}"/></svg></button>`;
  const ok = `<button class="btn main ok" data-act="ok">${t('done')}</button>`;
  const I = { rot: 'M20 12a8 8 0 1 1-2.6-5.9M20 3v5h-5', bit: 'M4 20h16M4 20 16 7M12 20a9 9 0 0 0-2.4-5.8', dup: 'M8 8h12v12H8zM4 16V4h12', del: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', less: 'M5 12h14', more: 'M5 12h14M12 5v14', up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M6 13l6 6 6-6' };
  if (sel.type === 'open') b.innerHTML = `<div class="who"><b>${t(o.type)}</b><bdi>${Math.round(o.w * 100)} × ${Math.round(o.h * 100)} cm</bdi></div><div class="tools">${B('less', 'narrower', I.less)}${B('more', 'wider', I.more)}${B('del', 'remove', I.del)}</div>${ok}`;
  else { const p = size(o), k = K(o).place, f = k === 'floor' || k === 'flat'; b.innerHTML = `<div class="who"><b>${esc(nameOf(p))}</b><bdi>${fmt(p.price)}</bdi></div>${p.colors.length > 1 ? `<div class="sws">${p.colors.map(c => sw(swatch(c), c === o.color, `data-color="${esc(c)}"`)).join('')}</div>` : ''}<div class="tools">${f ? B('rot', 'rotate', I.rot) + B('bit', 'turnLittle', I.bit) : ''}${k === 'wall' ? B('up', 'up', I.up) + B('down', 'down', I.down) : ''}${k === 'window' ? '' : B('dup', 'duplicate', I.dup)}${B('del', 'remove', I.del)}</div>${ok}`; }
}
function render() {
  document.documentElement.lang = lang; document.documentElement.dir = t('dir'); document.querySelectorAll('[data-t]').forEach(e => { e.textContent = t(e.dataset.t); }); document.querySelectorAll('[data-l]').forEach(e => { e.setAttribute('aria-label', t(e.dataset.l)); e.title = t(e.dataset.l); });
  $('#lang').textContent = lang === 'en' ? 'کوردی' : 'English'; $('#cur').textContent = set.cur === 'IQD' ? 'USD' : 'IQD'; $('#undo').disabled = !undoS.length; $('#redo').disabled = !redoS.length;
  $('#total b').textContent = fmt(bill().total); $('#daynight').textContent = t(V.isNight() ? 'day' : 'night');
  document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === tab)); for (const k of ['items', 'room', 'list']) $('#t-' + k).hidden = k !== tab;
  document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === V.getMode()));
  if (tab === 'items') { if (!$('#grid') || $('#t-items').dataset.s !== lang + set.cur) { itemsTab(); $('#t-items').dataset.s = lang + set.cur; } } else if (tab === 'room') roomTab(); else costTab(); bar(); if (shopOpen) shopView();
}
function labels() { // room sizes along the two near edges
  const e = [$('#lw'), $('#ll')], show = V.getMode() !== 'inside'; const c = V.camera().position, f = (el, p, v) => { const [x, y, ok] = V.project(...p); el.hidden = !show || !ok; el.textContent = `${v.toFixed(2)} m`; el.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`; };
  f(e[0], [0, 0, (c.z >= 0 ? 1 : -1) * (st.l / 2 + .32)], st.w); f(e[1], [(c.x >= 0 ? 1 : -1) * (st.w / 2 + .32), 0, 0], st.l);
}

// ---------- shop side ----------
function shopView() {
  const kinds = PRODUCTS.filter((p, i) => PRODUCTS.findIndex(q => q.kind === p.kind) === i), cm = v => Math.round(v * 100);
  $('#shop-body').innerHTML = `<p class="mute">${t('shopIntro')} ${t('local')}</p><div class="two"><label>${t('shopName')}<input id="s-name" value="${esc(shop.name)}"></label><label>${t('shopPhone')}<input id="s-phone" inputmode="tel" dir="ltr" value="${esc(shop.phone)}" placeholder="${t('shopPhoneTip')}"></label></div>
  <details id="newitem"><summary class="btn main">${t('newItem')}</summary><form id="f-new"><label>${t('type')}<select id="n-kind">${kinds.map(p => `<option value="${p.sku}">${esc(nameOf(p))}</option>`).join('')}</select></label><label>${t('nameKu')}<input id="n-ku" dir="rtl"></label><label>${t('nameEn')}<input id="n-en" dir="ltr"></label><label>${t('price')}<input id="n-price" inputmode="numeric" dir="ltr"></label><label>${t('dims')}<span class="xyz"><input dir="ltr" id="n-w" inputmode="numeric" aria-label="${t('width')}"><input dir="ltr" id="n-d" inputmode="numeric" aria-label="${t('length')}"><input dir="ltr" id="n-h" inputmode="numeric" aria-label="${t('height')}"></span></label><label>${t('colour')}<select id="n-color"></select></label><button class="btn main">${t('save')}</button></form></details>
  <ul class="stock">${shop.products.map(p => `<li data-sku="${esc(p.sku)}"><img alt="" src="${pics[picKey(p)] || ''}" data-pic="${esc(picKey(p))}"><div><b>${esc(nameOf(p))}</b>${p.ex ? ` <i>${t('exTag')}</i>` : ''}</div><label>${t('price')}<input data-f="price" id="p-${esc(p.sku)}" inputmode="numeric" dir="ltr" value="${p.price.toLocaleString('en-US')}"></label><label>${t('dims')}<span class="xyz">${['w', 'd', 'h'].map(k => `<input dir="ltr" data-f="${k}" id="${k}-${esc(p.sku)}" inputmode="decimal" aria-label="${k}" value="${cm(p[k])}">`).join('')}</span></label><label class="check"><input type="checkbox" data-f="on" id="on-${esc(p.sku)}" ${p.on ? 'checked' : ''}>${t('show')}</label></li>`).join('')}</ul>
  <div class="row"><button class="btn" id="s-export">${t('exportB')}</button><button class="btn" id="s-reset">${t('reset')}</button></div><label>${t('importB')}<textarea id="s-in" rows="3" dir="ltr" placeholder="${t('importTip')}"></textarea></label><button class="btn" id="s-load">${t('load')}</button>`;
  newColors();
}
function newColors() { const b = P($('#n-kind').value) || PRODUCTS.find(p => p.sku === $('#n-kind').value); $('#n-color').innerHTML = b.colors.map(c => `<option>${esc(c)}</option>`).join(''); for (const k of ['w', 'd', 'h']) $('#n-' + k).value = Math.round(b[k] * 100); }
const known = c => c in FABRICS || c in WOODS || c in METALS || c in RUGS;
function clean(p) { // a pasted catalogue is untrusted
  const k = KINDS[p?.kind], n = v => Number(v); if (!k || !(n(p.price) >= 0) || !['w', 'd', 'h'].every(q => n(p[q]) >= .005 && n(p[q]) <= 6)) return null; const base = PRODUCTS.find(q => q.kind === p.kind), colors = (Array.isArray(p.colors) ? p.colors : []).filter(c => base.colors.includes(c) || (known(c) && c in FABRICS && base.colors.includes('sand')));
  return { sku: String(p.sku || uid()).replace(/[^\w-]/g, '').slice(0, 24) || uid(), kind: p.kind, group: GROUPS.includes(p.group) ? p.group : base.group, name: { en: String(p.name?.en || '').slice(0, 60), ckb: String(p.name?.ckb || '').slice(0, 60) }, w: n(p.w), d: n(p.d), h: n(p.h), price: n(p.price), colors: colors.length ? colors : [...base.colors], on: p.on !== false, ex: !!p.ex };
}
function stockChanged(redraw) { save('shop', shop); thumbs(); $('#t-items').dataset.s = ''; if (redraw) { for (const i of st.items) if (P(i.sku)) settle(i); draw3d(); } }
async function copy(txt) { try { await navigator.clipboard.writeText(txt); toast(t('copied')); return true; } catch { return false; } }

async function savePic() {
  const u = V.picture(), blob = await (await fetch(u)).blob().catch(() => null), name = 'room.jpg';
  try { if (window.claude?.use) { const d = await Promise.race([claude.use('downloads'), new Promise(r => setTimeout(r, 2500, null))]); if (d) { await d.save({ filename: name, data: blob }); return; } } else { const a = document.createElement('a'); a.href = u; a.download = name; a.click(); return; } } catch { /* declined: show it instead */ }
  $('#shot img').src = u; $('#shot').showModal();
}
function startBox(first) { const d = $('#start'); d.dataset.first = first ? 1 : ''; $('#start-x').hidden = first; d.showModal(); }
const readSize = pre => { const [w, l, h] = ['w', 'l', 'h'].map(k => num($(`#${pre}-${k}`).value)); return w >= 1.5 && w <= 12 && l >= 1.5 && l <= 12 && h >= 2.2 && h <= 4.5 ? [w, l, h].map(v => Math.round(v * 100) / 100) : null; };
function create(full) { const s = readSize('s'); if (!s) { $('#s-err').textContent = t('sizeErr'); return; } const id = uid(), r = full ? furnished(...s) : blank(...s); if ($('#start').dataset.first) for (const k in rooms) if (rooms[k].demo) delete rooms[k]; rooms[id] = r; $('#start').close(); save('seen', 1); open(id); tab = 'items'; render(); }

function wire() {
  const on = (s, e, f) => $(s).addEventListener(e, f);
  on('#lang', 'click', () => { setLang(lang === 'en' ? 'ckb' : 'en'); set.lang = lang; save('settings', set); render(); });
  on('#cur', 'click', () => { set.cur = set.cur === 'IQD' ? 'USD' : 'IQD'; save('settings', set); render(); });
  on('#undo', 'click', () => step(undoS, redoS)); on('#redo', 'click', () => step(redoS, undoS));
  on('#daynight', 'click', () => { V.setNight(!V.isNight()); render(); }); on('#total', 'click', () => { tab = 'list'; document.body.classList.remove('min'); render(); });
  document.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { if (tab === b.dataset.tab) document.body.classList.toggle('min'); else document.body.classList.remove('min'); tab = b.dataset.tab; render(); $('#panel').scrollTop = 0; }));
  document.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => { V.setMode(b.dataset.mode); $('#hint').dataset.t = b.dataset.mode === 'inside' ? 'hintIn' : 'hint3d'; $('#hint').hidden = b.dataset.mode === 'plan'; render(); }));
  on('#go-full', 'click', () => create(true)); on('#go-empty', 'click', () => create(false)); on('#start-x', 'click', () => $('#start').close()); on('#start', 'cancel', e => { if ($('#start').dataset.first) e.preventDefault(); }); on('#start form', 'submit', e => { e.preventDefault(); create(true); });
  on('#start-lang', 'click', () => $('#lang').click()); on('#start', 'input', () => { $('#s-err').textContent = ''; });
  on('#shot button', 'click', () => $('#shot').close());
  on('#bar', 'click', e => {
    const b = e.target.closest('button'), o = picked(); if (!b || !o) return; const a = b.dataset.act, isO = sel.type === 'open'; if (a === 'ok') return select(null);
    if (b.dataset.color) o.color = b.dataset.color;
    if (a === 'rot') o.r = (Math.round(o.r / (Math.PI / 2)) * Math.PI / 2 - Math.PI / 2) % (Math.PI * 2); if (a === 'bit') o.r = (o.r - Math.PI / 12) % (Math.PI * 2); if (a === 'up') o.y += .1; if (a === 'down') o.y -= .1;
    if (a === 'less' || a === 'more') { const old = o.w, L = V.wallLen(st, o.wall), u = o.u; o.w = clamp(Math.round((o.w + (a === 'more' ? .1 : -.1)) * 100) / 100, .6, Math.min(4, L - .2)); o.u = clamp(o.u, -L / 2 + o.w / 2 + .05, L / 2 - o.w / 2 - .05); if (clash(o)) { o.w = old; o.u = u; } }
    if (a === 'dup') { const c = { ...clone(o), id: uid() }, p = size(c); if (K(c).place === 'wall') { c.u += p.w + .06; settle(c); if (problems(c).length && !autoPlace(c)) return toast(t('noSpace')); } else { const c1 = Math.cos(c.r), s1 = Math.sin(c.r), D = p.w + .03; let ok = false; for (const s of [1, -1]) { const x = o.x + c1 * D * s, z = o.z - s1 * D * s; c.x = x; c.z = z; settle(c); if (Math.hypot(c.x - x, c.z - z) < .02 && !problems(c).length) { ok = true; break; } } if (!ok) autoPlace(c); } st.items.push(c); sel = { type: 'item', id: c.id }; }
    if (a === 'del') { if (isO) { st.openings = st.openings.filter(q => q !== o); st.items = st.items.filter(i => i.win !== o.id); } else st.items = st.items.filter(q => q !== o); sel = null; }
    if (sel && !isO) settle(picked()); draw3d(isO); commit(); bar();
  });
  on('#panel', 'click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.add) addItem(d.add); else if (d.group) { group = d.group; itemsTab(); } else if (d.open) addOpening(d.open); else if (d.wall) { st.wall = d.wall; draw3d(true); commit(); } else if (d.floor) { st.floor = d.floor; draw3d(true); commit(); }
    else if (d.room) open(d.room); else if (b.id === 'newroom') startBox(false); else if (b.id === 'delroom') { const old = cur, r = st; delete rooms[old]; open(Object.keys(rooms)[0]); toast(t('deleteRoom') + ': ' + (r.name || t('myRoom'))); }
    else if (b.id === 'copy') copy(listText()).then(ok => { if (!ok) { const a = $('#plain'); a.hidden = false; a.value = listText(); a.select(); toast(t('copyFail')); } }); else if (b.id === 'pic') savePic();
  });
  on('#panel', 'input', e => { const i = e.target; if (i.id === 'q') { query = i.value; grid(); } if (i.id === 'wallpick') { st.wall = i.value; draw3d(true); } });
  on('#panel', 'change', e => {
    const i = e.target; if (i.dataset.size) { const s = readSize('r'); if (s) { resizeRoom(...s); commit(); } else { toast(t('sizeErr')); roomTab(); } }
    if (i.id === 'wallpick') commit(); if (i.id === 'r-name') { st.name = i.value.trim().slice(0, 40); commit(); } if (i.id === 'budget') { const v = num(i.value); st.budget = v > 0 ? Math.round(set.cur === 'USD' ? v * set.rate : v) : 0; commit(); }
    if (i.id === 'extras') { set.extras = i.checked; save('settings', set); render(); } if (i.id === 'rate') { const v = num(i.value); if (v > 100 && v < 100000) set.rate = v; save('settings', set); render(); }
  });
  on('#shopbtn', 'click', () => { shopOpen = true; shopView(); $('#shop').showModal(); }); on('#shop', 'close', () => { shopOpen = false; render(); }); on('#shop-x', 'click', () => $('#shop').close());
  on('#shop', 'change', e => {
    const i = e.target, li = i.closest('[data-sku]'); if (i.id === 'n-kind') return newColors(); if (i.id === 's-name') { shop.name = i.value.trim().slice(0, 60); return save('shop', shop); } if (i.id === 's-phone') { shop.phone = i.value.replace(/[^\d+ ]/g, '').slice(0, 20); return save('shop', shop); }
    if (!li) return; const p = P(li.dataset.sku), f = i.dataset.f; if (f === 'on') p.on = i.checked; else if (f === 'price') { const v = num(i.value); if (v >= 0) { p.price = Math.round(v); p.ex = false; li.querySelector('i')?.remove(); } i.value = p.price.toLocaleString('en-US'); } else { const v = num(i.value) / 100; if (v >= .02 && v <= 6) p[f] = v; i.value = Math.round(p[f] * 100); li.querySelector('img').dataset.pic = picKey(p); } stockChanged(true);
  });
  on('#shop', 'submit', e => { if (e.target.id !== 'f-new') return; e.preventDefault(); const b = PRODUCTS.find(p => p.sku === $('#n-kind').value), v = k => $('#n-' + k).value.trim(), p = clean({ sku: 'my-' + uid(), kind: b.kind, group: b.group, name: { en: v('en') || v('ku'), ckb: v('ku') || v('en') }, w: num(v('w')) / 100, d: num(v('d')) / 100, h: num(v('h')) / 100, price: v('price') === '' ? NaN : num(v('price')), colors: [v('color'), ...b.colors.filter(c => c !== v('color'))] }); if (!p || !p.name.en) return toastShop(t('need')); shop.products.unshift(p); stockChanged(); shopView(); });
  on('#shop', 'click', e => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.id === 's-export') { const x = JSON.stringify({ app: 'room-planner', name: shop.name, phone: shop.phone, products: shop.products }); copy(x).then(ok => { if (ok) toastShop(t('copied')); else { $('#s-in').value = x; $('#s-in').select(); toastShop(t('copyFail')); } }); }
    if (b.id === 's-load') { try { const j = JSON.parse($('#s-in').value), L = (Array.isArray(j.products) ? j.products : []).slice(0, 500).map(clean).filter(Boolean); if (j.app !== 'room-planner' || !L.length) throw 0; shop = { name: String(j.name || '').slice(0, 60), phone: String(j.phone || '').replace(/[^\d+ ]/g, '').slice(0, 20), products: [...new Map(L.map(p => [p.sku, p])).values()] }; stockChanged(true); shopView(); toastShop(t('loaded')); } catch { toastShop(t('badImport')); } }
    if (b.id === 's-reset') { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = t('resetSure'); return; } shop = { name: '', phone: '', products: clone(PRODUCTS) }; stockChanged(true); shopView(); }
  });
  addEventListener('keydown', e => { if (e.target.matches('input,textarea,select') || document.querySelector('dialog[open]')) return; const z = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z'; if (z) { e.preventDefault(); e.shiftKey ? step(redoS, undoS) : step(undoS, redoS); } else if (sel && ['Delete', 'Backspace'].includes(e.key)) $('#bar [data-act=del]')?.click(); else if (sel && e.key.toLowerCase() === 'r') $('#bar [data-act=rot]')?.click(); else if (e.key === 'Escape') select(null); });
}
const toastShop = m => { const e = $('#shop-msg'); e.textContent = m; setTimeout(() => { if (e.textContent === m) e.textContent = ''; }, 4000); };

// ---------- start ----------
setLang(set.lang);
try { V.init($('#view')); } catch (e) { $('#loading').textContent = t('noGl'); throw e; }
const stage = () => V.setStage(getComputedStyle($('#stage')).backgroundColor); stage(); new MutationObserver(stage).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); matchMedia('(prefers-color-scheme: dark)').addEventListener('change', stage);
rooms = load('rooms', null); cur = load('current', null); const first = !load('seen', 0);
if (!rooms || !Object.keys(rooms).length) { const r = furnished(4, 3, 2.8); r.demo = 1; cur = uid(); rooms = { [cur]: r }; } if (!rooms[cur]) cur = Object.keys(rooms)[0];
V.onFrame.f = labels; pointers(); wire(); open(cur); $('#loading').remove(); thumbs(); if (first) startBox(true);
window.app = { V, get st() { return st; }, get sel() { return sel; }, addItem, problems, bill, listText, select, open, size };
