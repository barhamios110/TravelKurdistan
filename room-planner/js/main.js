import * as V from './view.js';
import { KINDS, PRODUCTS, GROUPS, FLOORS, PAINTS, PAINT_PRICE, SETS, FABRICS, WOODS, METALS, RUGS, swatch } from './catalog.js';
import { t, lang, setLang, nameOf, num, LANGS } from './i18n.js';
import * as N from './online.js';
import * as M from './model3d.js';
import * as Pg from './pages.js';

const $ = s => document.querySelector(s), esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const load = (k, d) => { try { return JSON.parse(localStorage.getItem('room.' + k)) ?? d; } catch { return d; } }, save = (k, v) => { try { localStorage.setItem('room.' + k, JSON.stringify(v)); return true; } catch { return false; } };
const uid = () => Math.random().toString(36).slice(2, 9), clone = o => JSON.parse(JSON.stringify(o)), clamp = (v, a, b) => a > b ? (a + b) / 2 : Math.max(a, Math.min(b, v));

// ---------- data ----------
const near = (navigator.language || '').slice(0, 2), set = { lang: near === 'ar' ? 'ar' : ['ku', 'ck'].includes(near) ? 'ckb' : 'en', cur: 'IQD', rate: 1400, extras: true, ...load('settings', {}) };
let shop = load('shop', null) || { name: '', phone: '', products: clone(PRODUCTS) };
let show = null, stash = null, bag = [];
const P = sku => shop.products.find(p => p.sku === sku) || st?.kept?.[sku] || PRODUCTS.find(p => p.sku === sku);
const it = (sku, o) => ({ id: uid(), sku, color: P(sku)?.colors[0], x: 0, z: 0, r: 0, ...o });
function blank(w, l, h) {
  const s = { name: '', w, l, h, wall: PAINTS[0], floor: 'laminate', budget: 0, openings: [], items: [], kept: {} };
  s.openings.push({ id: uid(), type: 'window', wall: 3, u: 0, w: Math.min(1.5, l - .6), h: 1.35, sill: .85 }, { id: uid(), type: 'door', wall: 1, u: l / 2 - .65, w: .9, h: 2.05, sill: 0 });
  return s;
}
function furnished(w, l, h) {
  const s = blank(w, l, h); st = s; const add = (sku, color, place) => { const i = P(sku) ? it(sku) : null; if (!i) return; if (color && P(sku).colors.includes(color)) i.color = color; if (place) place(i); if (!fits(i) || problems(i).length) { if (!autoPlace(i) || problems(i).length) return; } s.items.push(i); };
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
const floorItem = i => ['floor', 'flat'].includes(K(i).place);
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
  if (p.kind === 'corner' && !p.model) { const D = .92 * Math.min(1, p.d / 1.4), a = Math.min(.2, p.w * .13), n = Math.max(1, Math.round((p.w - 2 * a) / .72)), c = (p.w - 2 * a) / n + a; L.push([0, -p.d / 2 + D / 2, p.w, D], [p.w / 2 - c / 2, 0, c, p.d]); } else L.push([0, 0, p.w, p.d]);
  const c = Math.cos(i.r), s = Math.sin(i.r); return L.map(([x, z, w, d]) => ({ x: i.x + c * x + s * z, z: i.z - s * x + c * z, w, d, r: i.r }));
}
function hit(a, b) {
  for (const q of [a, b]) for (const e of [0, Math.PI / 2]) { const ax = Math.cos(q.r + e), az = -Math.sin(q.r + e), ext = r => { const c = Math.cos(r.r), s = Math.sin(r.r); return Math.abs(ax * c - az * s) * r.w / 2 + Math.abs(ax * s + az * c) * r.d / 2; }; if (Math.abs((a.x - b.x) * ax + (a.z - b.z) * az) >= ext(a) + ext(b) - .015) return false; } return true;
}
const doorRect = o => { const [x, z] = V.onWall(st, o.wall, o.u, .35); return { x, z, w: o.w, d: .7, r: V.wallR[o.wall] }; };
function problems(i, quick) {
  const out = [], p = size(i), k = K(i).place; if (!fits(i)) out.push('tooBig');
  if (k === 'floor') {
    const A = rects(i); if (st.items.some(j => j.id !== i.id && K(j).place === 'floor' && rects(j).some(b => A.some(a => hit(a, b))))) out.push('overlap'); if (!out.length) for (const j of st.items) if (K(j).place === 'wall' && p.h > j.y + .03) { const q = pose(j), v = size(j); if (A.some(a => hit(a, { x: q.x, z: q.z, w: v.w, d: v.d, r: q.r }))) { out.push('overlap'); break; } } if (quick && out.length) return out;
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
  if (p.kind === 'chair') for (const T of st.items.filter(j => ['table', 'desk', 'roundtable'].includes(size(j).kind))) { const q = size(T), n = Math.max(1, Math.floor(q.w / .62)); for (const side of q.kind === 'desk' ? [1] : [1, -1]) for (let a = 0; a < n; a++) { const lx = (a - (n - 1) / 2) * (q.w / n), lz = side * (q.d / 2 + p.d / 2 + .03), c = Math.cos(T.r), s = Math.sin(T.r); const X = T.x + c * lx + s * lz, Z = T.z - s * lx + c * lz; i.x = X; i.z = Z; i.r = T.r + (side > 0 ? Math.PI : 0); if (ok() && Math.hypot(i.x - X, i.z - Z) < .05) return true; } }
  if (p.kind === 'chair') for (const T of st.items.filter(j => ['table', 'roundtable'].includes(size(j).kind))) for (const e of [1, -1]) { const D = size(T).w / 2 + p.d / 2 + .03, X = T.x + Math.cos(T.r) * D * e, Z = T.z - Math.sin(T.r) * D * e; i.x = X; i.z = Z; i.r = T.r - e * Math.PI / 2; if (ok() && Math.hypot(i.x - X, i.z - Z) < .05) return true; }
  if (['nightstand', 'sidetable'].includes(p.kind)) for (const T of st.items.filter(j => (p.kind === 'nightstand' ? ['bed'] : ['sofa', 'armchair', 'bed']).includes(size(j).kind))) for (const e of [-1, 1]) { const q = size(T), lx = e * (q.w / 2 + p.w / 2 + .04), lz = -q.d / 2 + p.d / 2 + .02, c = Math.cos(T.r), s = Math.sin(T.r), X = T.x + c * lx + s * lz, Z = T.z - s * lx + c * lz; i.x = X; i.z = Z; i.r = T.r; if (ok() && Math.hypot(i.x - X, i.z - Z) < .05) return true; }
  if (p.kind === 'coffee') { const s = st.items.find(j => ['sofa', 'corner'].includes(size(j).kind)); if (s) { const D = size(s).d / 2 + p.d / 2 + .38; i.r = s.r; i.x = s.x + Math.sin(s.r) * D; i.z = s.z + Math.cos(s.r) * D; if (ok()) return true; } }
  if (k.back || ['armchair', 'plant', 'floorlamp', 'sidetable', 'pouf'].includes(p.kind)) for (const w of [0, 3, 1, 2]) { i.r = V.wallR[w]; const L = V.wallLen(st, w) / 2, edge = !k.back; for (let d = 0; d <= L; d += .08) for (const s of [1, -1]) { const u = edge ? (L - p.w / 2 - .05 - d) * s : d * s;[i.x, i.z] = V.onWall(st, w, u, p.d / 2 + .01); if (ok() && !problems(i).length && Math.abs(V.toU(w, i.x, i.z) - u) < .06) return true; } }
  let best = null; for (const r of [i.r, i.r + Math.PI / 2]) { i.r = r; for (let x = -st.w / 2; x <= st.w / 2; x += .15) for (let z = -st.l / 2; z <= st.l / 2; z += .15) { i.x = x; i.z = z; if (ok()) { const q = problems(i).length * 9 + Math.hypot(i.x, i.z); if (!best || q < best.q) best = { q, x: i.x, z: i.z, r }; } } }
  if (best) { Object.assign(i, { x: best.x, z: best.z, r: best.r }); return true; } i.x = i.z = 0; i.r = 0; settle(i); return true;
}

// ---------- saving, undo ----------
function commit() { if (show) return; const j = JSON.stringify(st); if (j === mark) return; delete st.demo; st.at = Date.now(); undoS.push(mark); if (undoS.length > 60) undoS.shift(); redoS = []; mark = JSON.stringify(st); store(); render(); syncSoon(); }
function store() { if (show) return; const used = new Set(st.items.map(i => i.sku)); st.kept = Object.fromEntries([...used].map(k => [k, P(k)]).filter(e => e[1] && !PRODUCTS.some(p => p.sku === e[0] && !shop.products.includes(p) && e[1] === p))); rooms[cur] = st; save('rooms', rooms); save('current', cur); }
function step(a, b) { if (!a.length) return; b.push(mark); mark = a.pop(); st = JSON.parse(mark); st.at = Date.now(); mark = JSON.stringify(st); sel = null; syncSoon(); store(); draw3d(true); render(); }
function open(id) { cur = id; st = rooms[id]; mark = JSON.stringify(st); undoS = []; redoS = []; sel = null; draw3d(true, true); render(); store(); }

// ---------- 3D ----------
function draw3d(room, refit) {
  st.items = st.items.filter(i => P(i.sku) && (K(i).place !== 'window' || winOf(i)));
  if (room) V.setRoom(st, refit);
  V.syncItems(st.items.map(i => { const p = size(i), q = pose(i), w = q.w || p.w; return { id: i.id, key: [p.kind, w, p.d, q.h, i.color, p.photo?.length, p.model, p.turn, p.model && !!M.loaded(p.model)].join(), kind: p.kind, w, d: p.d, h: q.h, color: i.color, photo: p.photo, model: p.model, turn: p.turn, x: q.x, y: q.y, z: q.z, r: q.r, wall: q.wall }; }));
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
    const same = h && sel && h.id === sel.id; if (h && (same || (e.pointerType === 'mouse' && e.button === 0 && V.getMode() !== 'inside')) && !show) { V.orbitOn(false); if (!same) select(h); c.setPointerCapture(e.pointerId); start(e); }
  }, true);
  c.addEventListener('pointermove', e => {
    const p = pts.get(e.pointerId); if (!p) { if (e.pointerType === 'mouse') c.style.cursor = V.pick(e.clientX, e.clientY) ? 'grab' : ''; return; }
    if (tap && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 7) { tap = null; if (drag) drag.on = true; }
    if (drag?.on) move(e); else if (!drag && V.getMode() === 'inside' && pts.size === 1 && !tap) V.turn(e.clientX - p.clientX, e.clientY - p.clientY); pts.set(e.pointerId, e);
  });
  const up = e => { pts.delete(e.pointerId); if (drag) drop(); V.orbitOn(true); if (tap && e.type === 'pointerup' && performance.now() - tap.t < 600) { if (tap.h) select(tap.h); else if (sel) select(null); else if (V.getMode() === 'inside') { const p = V.planePoint(e.clientX, e.clientY); if (p) goal = p; } } tap = null; };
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
  const i = it(sku), ahead = V.getMode() === 'inside' && floorItem(i) && placeAhead(i); if (!ahead && !autoPlace(i)) return toast(t(K(i).place === 'window' ? 'needWindow' : fits(i) ? 'noSpace' : 'tooBig')); if (!fits(i)) toast(t('tooBig'));
  const p = size(i); if (p.s && N.online) N.call('POST', 'seen', { shop: p.s, sku: p.sku }).catch(() => {}); st.items.push(i); sel = { type: 'item', id: i.id }; draw3d(); commit(); bar(); if (V.getMode() === 'inside') { document.body.classList.add('min'); faceItem(i); }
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
const fmt = q => set.cur === 'USD' ? '$' + Math.round(q / set.rate).toLocaleString('en-US') : Math.round(q).toLocaleString('en-US') + (lang === 'en' ? ' IQD' : ' د.ع');
function bill() {
  const m = new Map(); for (const i of st.items) { const p = P(i.sku); if (!p) continue; const e = m.get(p.sku) || { p, n: 0 }; e.n++; m.set(p.sku, e); }
  const L = [...m.values()].map(e => ({ name: nameOf(e.p), n: e.n, unit: e.p.price, sum: e.p.price * e.n, ex: e.p.ex, sku: e.p.sku }));
  if (set.extras) { const A = st.w * st.l, W = 2 * (st.w + st.l) * st.h - st.openings.reduce((a, o) => a + o.w * o.h, 0); L.push({ name: t(st.floor), area: A, unit: FLOORS[st.floor].price, sum: A * FLOORS[st.floor].price, ex: true }, { name: t('paint'), area: W, unit: PAINT_PRICE, sum: W * PAINT_PRICE, ex: true }); }
  return { L, total: L.reduce((a, b) => a + b.sum, 0), ex: L.some(l => l.ex) };
}
function listText() { const b = bill(); return [`${st.name || t('myRoom')}, ${st.w} × ${st.l} m` + (shop.name ? ` (${shop.name})` : ''), ...b.L.map(l => `${l.area ? l.area.toFixed(1) + ' m²' : l.n + ' ×'} ${l.name}: ${fmt(l.sum)}`), `${t('total')}: ${fmt(b.total)}`, ...(b.ex ? [t('example')] : [])].join('\n'); }

// ---------- interface ----------
let toastT; function toast(m) { const e = $('#toast'); e.textContent = m; e.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { e.hidden = true; }, 2800); }
const pics = {}; const picKey = p => [p.kind, p.w, p.d, p.h, p.colors[0], p.photo?.length, p.model, p.turn].join();
const card = p => p.s ? `<div class="cardw">${cardB(p)}<button class="dots" data-rep="${esc(p.sku)}" title="${t('more')}" aria-label="${t('more')}: ${esc(nameOf(p))}"><svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="12" r="2"/></svg></button></div>` : cardB(p);
const cardB = p => `<button class="card" data-add="${esc(p.sku)}"><img alt="" draggable="false" ${p.photo ? `src="${esc(p.photo)}"` : pics[picKey(p)] ? `src="${pics[picKey(p)]}"` : ''} data-pic="${p.photo ? '' : esc(picKey(p))}"><b>${esc(nameOf(p))}</b>${p.sn ? `<span class="from">${esc(p.sn)}</span>` : ''}<span class="dim" dir="ltr">${Math.round(p.w * 100)} × ${Math.round(p.d * 100)} × ${Math.round(p.h * 100)} cm</span><span class="price">${fmt(p.price)}${p.ex ? ` <i>${t('exTag')}</i>` : ''}</span></button>`;
async function thumbs() { for (const p of shop.products) { const k = picKey(p); if (k in pics || p.model && p.photo) continue; pics[k] = ''; if (p.model) await M.want(p.model); V.queueThumb({ ...p }, p.colors[0], u => { pics[k] = u; document.querySelectorAll('[data-pic]').forEach(e => { if (e.dataset.pic === k) e.src = u; }); }); } }
function itemsTab() { $('#t-items').innerHTML = `${shops.length ? `<label class="pickshop">${t('from')}<select id="shopsel">${[['', t('allShops')], ...shops.map(s => [s.id, s.name + (s.city ? ', ' + s.city : '')]), ['ex', t('examples')]].map(([v, n]) => `<option value="${esc(v)}" ${v === from ? 'selected' : ''}>${esc(n)}</option>`).join('')}</select></label>` : ''}${hidden.length ? `<p class="links"><button id="unhide">${t('unhide', { n: hidden.length })}</button></p>` : ''}<div class="row big"><button class="btn main" id="furnish">${t('furnish')}</button><button class="btn" id="showroom">${t('showroom')}</button></div><div class="chips"><input id="q" type="search" placeholder="${t('search')}" aria-label="${t('search')}" value="${esc(query)}">${['all', ...GROUPS].map(g => `<button data-group="${g}" aria-pressed="${g === group}">${t(g)}</button>`).join('')}</div><p class="mute tip">${t('dragTip')}</p><div id="grid"></div>`; grid(); }
function grid() { const q = query.trim().toLowerCase(), L = shop.products.filter(p => p.on && (group === 'all' || p.group === group) && (!q || (p.name.en + ' ' + p.name.ckb + ' ' + nameOf(p) + ' ' + (p.sn || '')).toLowerCase().includes(q))); $('#grid').innerHTML = L.map(card).join('') || `<p class="mute">${t('noItems')}</p>`; }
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
  <label>${t('budget')}<span class="unit"><input id="budget" inputmode="numeric" dir="ltr" value="${st.budget ? (set.cur === 'USD' ? Math.round(st.budget / set.rate) : st.budget).toLocaleString('en-US') : ''}"><em>${set.cur === 'USD' ? '$' : lang === 'en' ? 'IQD' : 'د.ع'}</em></span></label>
  ${st.budget ? `<div class="bar ${left < 0 ? 'bad' : ''}"><i style="width:${Math.min(100, b.total / st.budget * 100)}%"></i></div><p class="mute"><bdi>${fmt(Math.abs(left))}</bdi> ${t(left < 0 ? 'over' : 'left')}</p>` : ''}
  <ul class="bill">${b.L.map(l => `<li><span><b>${esc(l.name)}</b><small>${l.area ? `<bdi>${l.area.toFixed(1)} m²</bdi> × ` : l.n > 1 ? `${l.n} × ` : ''}<bdi>${fmt(l.unit)}</bdi></small></span><bdi>${fmt(l.sum)}</bdi></li>`).join('') || `<li class="mute">${t('empty')}</li>`}</ul>
  <label class="check"><input type="checkbox" id="extras" ${set.extras ? 'checked' : ''}>${t('include')}</label>
  <label>${t('rate')}<input id="rate" inputmode="numeric" dir="ltr" value="${set.rate}"></label>
 <div class="acts">${N.online ? sellers().map(s => `<button class="btn main" data-req="${esc(s.id)}">${esc(t('request', { s: s.name }))}</button>`).join('') : ''}<a class="btn main" href="${esc(wa)}" target="_blank" rel="noopener">${t('whatsapp')}</a><button class="btn" id="copy">${t('copy')}</button><button class="btn" id="pic">${t('picture')}</button>${N.online ? `<button class="btn" id="share">${t('shareRoom')}</button>` : ''}</div><textarea id="plain" readonly hidden rows="8"></textarea>`;
}
function bar() {
  const o = picked(), b = $('#bar'); b.hidden = !o; document.body.classList.toggle('sel', !!o); if (!o) return; const B = (a, k, ic) => `<button data-act="${a}" title="${t(k)}" aria-label="${t(k)}"><svg viewBox="0 0 24 24"><path d="${ic}"/></svg></button>`;
  const ok = `<button class="btn main ok" data-act="ok">${t('done')}</button>`;
  const I = { rot: 'M20 12a8 8 0 1 1-2.6-5.9M20 3v5h-5', bit: 'M4 20h16M4 20 16 7M12 20a9 9 0 0 0-2.4-5.8', dup: 'M8 8h12v12H8zM4 16V4h12', del: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', swap: 'M4 8h14l-4-4M20 16H6l4 4', less: 'M5 12h14', more: 'M5 12h14M12 5v14', up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M6 13l6 6 6-6' };
  if (show) { const p = size(o); b.innerHTML = `<div class="who"><b>${esc(nameOf(p))}</b><bdi>${fmt(p.price)}</bdi><span class="mute" dir="ltr">${Math.round(p.w * 100)} × ${Math.round(p.d * 100)} × ${Math.round(p.h * 100)} cm</span></div>${p.colors.length > 1 && !p.model ? `<div class="sws">${p.colors.map(c => sw(swatch(c), c === o.color, `data-color="${esc(c)}"`)).join('')}</div>` : ''}${show.own ? '' : `<button class="btn main" data-act="bag">${t('toRoom')}</button>`}<button class="btn" data-act="ok">${t('close')}</button>`; return; }
  if (sel.type === 'open') b.innerHTML = `<div class="who"><b>${t(o.type)}</b><bdi>${Math.round(o.w * 100)} × ${Math.round(o.h * 100)} cm</bdi></div><div class="tools">${B('less', 'narrower', I.less)}${B('more', 'wider', I.more)}${B('del', 'remove', I.del)}</div>${ok}`;
  else { const p = size(o), k = K(o).place, f = k === 'floor' || k === 'flat'; b.innerHTML = `<div class="who"><b>${esc(nameOf(p))}</b><bdi>${fmt(p.price)}</bdi></div>${p.colors.length > 1 && !p.model ? `<div class="sws">${p.colors.map(c => sw(swatch(c), c === o.color, `data-color="${esc(c)}"`)).join('')}</div>` : ''}<div class="tools">${f ? B('rot', 'rotate', I.rot) + B('bit', 'turnLittle', I.bit) : ''}${k === 'wall' ? B('up', 'up', I.up) + B('down', 'down', I.down) : ''}${others(p).length ? B('swap', 'swap', I.swap) : ''}${k === 'window' ? '' : B('dup', 'duplicate', I.dup)}${B('del', 'remove', I.del)}</div>${ok}`; }
}
function render() {
  if (intro) return; document.documentElement.lang = lang; document.title = t('brand'); document.documentElement.dir = t('dir'); document.querySelectorAll('[data-t]').forEach(e => { e.textContent = t(e.dataset.t); }); document.querySelectorAll('[data-l]').forEach(e => { e.setAttribute('aria-label', t(e.dataset.l)); e.title = t(e.dataset.l); });
  for (const e of document.querySelectorAll('.lang')) e.value = lang; $('#cur').textContent = set.cur === 'IQD' ? 'USD' : 'IQD'; $('#undo').disabled = !undoS.length; $('#redo').disabled = !redoS.length;
  if (show) { $('#bagn').textContent = bag.length ? t('inBag', { n: bag.length }) : ''; bar(); return; } $('#total b').textContent = $('#tcost').textContent = fmt(bill().total); $('#rname').textContent = st.name || t('myRoom'); $('#tabs').innerHTML = Pg.tabs(atHome() ? ({ mine: 'me', acc: 'me', item: 'shops' })[pg] || pg : 'room'); $('#daynight').textContent = t(V.isNight() ? 'day' : 'night');
  document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === tab)); for (const k of ['items', 'room', 'list']) $('#t-' + k).hidden = k !== tab;
  document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === V.getMode()));
  if (tab === 'items') { if (!$('#grid') || $('#t-items').dataset.s !== lang + set.cur) { itemsTab(); $('#t-items').dataset.s = lang + set.cur; } } else if (tab === 'room') roomTab(); else costTab(); bar(); if (atHome()) page();
}
function labels() { // room sizes along the two near edges
  const e = [$('#lw'), $('#ll')], on = V.getMode() !== 'inside'; const c = V.camera().position, f = (el, p, v) => { const [x, y, ok] = V.project(...p); el.hidden = !on || !ok; el.textContent = `${v.toFixed(2)} m`; el.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`; };
  f(e[0], [0, 0, (c.z >= 0 ? 1 : -1) * (st.l / 2 + .32)], st.w); f(e[1], [(c.x >= 0 ? 1 : -1) * (st.w / 2 + .32), 0, 0], st.l);
}

// ---------- which shop's items are on offer ----------
let shops = [], hidden = load('hidden', []), from = set.from ?? '', local = shop, ownEdit = false;
function useShops() { // items from every shop on the server, from one shop, or the examples
  if (ownEdit) return; const L = shops.filter(s => !from || s.id === from); if (from !== 'ex' && L.length) shop = { name: L.length === 1 ? L[0].name : '', phone: L.length === 1 ? L[0].phone : '', products: L.flatMap(s => s.products.map(p => ({ ...p, s: s.id, sn: s.name }))) }; else shop = local;
  $('#t-items').dataset.s = ''; thumbs(); if (!show && !intro) { draw3d(); render(); }
}
async function loadShops() { shops = (await N.call('GET', 'shops')).map(s => ({ id: String(s.id), name: String(s.name), city: String(s.city || ''), phone: String(s.phone || ''), products: (s.products || []).map(clean).filter(Boolean) })).filter(s => s.products.length && !hidden.includes(s.id)); if (from && from !== 'ex' && !shops.some(s => s.id === from)) from = ''; useShops(); }
async function goOnline() {
  if (!await N.connect()) return; sync().catch(() => {}); await loadShops().catch(() => {}); const id = new URLSearchParams(location.search).get('room');
  if (id && /^[a-z0-9]{12}$/.test(id)) { try { const r = cleanRoom((await N.call('GET', 'rooms/' + id)).room); if (r) { addRoom(r); toast(t('openCopy')); } } catch (e) { toast(e.message); } history.replaceState(null, '', location.pathname); }
}
const addRoom = r => { const id = uid(); r.at = Date.now(); syncSoon(); rooms[id] = r; for (const k in rooms) if (rooms[k].demo) delete rooms[k]; save('seen', 1); leaveHome(); open(id); };
const sellers = () => { const ids = new Set(st.items.map(i => P(i.sku)?.sku).filter(Boolean)); return shops.filter(s => s.products.some(p => ids.has(p.sku))); };
function cleanRoom(r) { // a room from a link or a request is untrusted
  const n = (v, a, b, d) => { v = Number(v); return v >= a && v <= b ? v : d; }; if (!r || !(r.w >= 1.5 && r.w <= 12 && r.l >= 1.5 && r.l <= 12)) return null; const hex = c => /^#[0-9a-f]{6}$/i.test(c);
  const s = { name: String(r.name || '').slice(0, 40), w: +r.w, l: +r.l, h: n(r.h, 2.2, 4.5, 2.8), wall: hex(r.wall) ? r.wall : PAINTS[0], floor: r.floor in FLOORS ? r.floor : 'laminate', budget: n(r.budget, 0, 1e10, 0), openings: [], items: [], kept: {} }, ids = {};
  for (const o of (Array.isArray(r.openings) ? r.openings : []).slice(0, 12)) if (['door', 'window'].includes(o?.type) && [0, 1, 2, 3].includes(o.wall)) { const id = uid(), L = V.wallLen(s, o.wall), w = n(o.w, .5, L - .1, .6), sill = o.type === 'door' ? 0 : n(o.sill, .1, 2, .85); ids[o.id] = id; s.openings.push({ id, type: o.type, wall: o.wall, w, h: Math.min(n(o.h, .3, 4, 1.2), s.h - .1 - sill), sill, u: clamp(n(o.u, -6, 6, 0), -L / 2 + w / 2 + .05, L / 2 - w / 2 - .05) }); }
  for (const k of Object.keys(r.kept || {}).slice(0, 80)) { const p = clean(r.kept[k]); if (p && p.sku === k) s.kept[k] = p; }
  for (const i of (Array.isArray(r.items) ? r.items : []).slice(0, 80)) { const p = s.kept[i?.sku] || P(i?.sku); if (!p) continue; const k = KINDS[p.kind].place, q = { id: uid(), sku: p.sku, color: okColor(i.color) ? i.color : p.colors[0], x: n(i.x, -6, 6, 0), z: n(i.z, -6, 6, 0), r: n(i.r, -7, 7, 0) }; if (k === 'wall') Object.assign(q, { wall: [0, 1, 2, 3].includes(i.wall) ? i.wall : 0, u: n(i.u, -6, 6, 0), y: n(i.y, 0, 4, 1) }); if (k === 'window') { q.win = ids[i.win]; if (!q.win) continue; } s.items.push(q); } return s;
}
const packRoom = () => { const r = clone(st); delete r.demo; for (const p of Object.values(r.kept)) if (!['rug', 'picture'].includes(p.kind)) delete p.photo; return r; };
async function shareRoom() { try { const { id } = await N.call('POST', 'rooms', { room: packRoom() }), u = (N.inApp ? N.SITE : location.origin + location.pathname) + '?room=' + id; if (window.native) return await native.share(u); if (!await copy(u)) { const a = $('#plain'); a.hidden = false; a.value = u; a.select(); toast(t('copyFail')); } else toast(t('linkCopied')); } catch (e) { toast(e.message); } }

// ---------- walking ----------
let goal = null, stick = [0, 0], walking = false, lastT = 0; const keys = new Set();
function freeAt(x, z) { const me = { x, z, w: .36, d: .36, r: 0 }; return !st.items.some(i => K(i).place === 'floor' && rects(i).some(b => hit(me, b))); }
const KEY = { KeyW: [0, 1], ArrowUp: [0, 1], KeyS: [0, -1], ArrowDown: [0, -1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
function walkKey(e, down) { if (V.getMode() !== 'inside' || !KEY[e.code] || e.ctrlKey || e.metaKey) return false; e.preventDefault(); if (down) { keys.add(e.code); $('#hint').hidden = true; goal = null; walkOn(); } else keys.delete(e.code); return true; }
function walkOn() { if (walking) return; walking = true; lastT = performance.now(); requestAnimationFrame(walkStep); }
function walkStep(now) {
  const dt = Math.min(.05, (now - lastT) / 1000); lastT = now; let [s, f] = stick; for (const k of keys) { s += KEY[k][0]; f += KEY[k][1]; } const m = Math.hypot(s, f); if (m > 1) { s /= m; f /= m; }
  const e = V.getEye(), sp = (show ? 2.6 : 1.7) * dt; if (V.getMode() !== 'inside' || (m < .05 && !goal)) { walking = false; return; }
  if (goal) { const dx = goal[0] - e.x, dz = goal[1] - e.z, d = Math.hypot(dx, dz), k = Math.min(1, sp * 1.3 / d); if (d < .08 || V.stepEye(dx * k, dz * k, freeAt) < sp * .2) goal = null; }
  else V.stepEye((-Math.sin(e.yaw) * f + Math.cos(e.yaw) * s) * sp, (-Math.cos(e.yaw) * f - Math.sin(e.yaw) * s) * sp, freeAt);
  requestAnimationFrame(walkStep);
}
function wireWalk() {
  addEventListener('keyup', e => walkKey(e, false)); addEventListener('blur', () => { keys.clear(); stick = [0, 0]; }); const j = $('#joy'), k = $('#joy i'); let id = null;
  const at = e => { const r = j.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R; const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; } stick = [x, -y]; k.style.transform = `translate(${x * R * .62}px,${y * R * .62}px)`; goal = null; walkOn(); };
  j.addEventListener('pointerdown', e => { id = e.pointerId; j.setPointerCapture(id); $('#hint').hidden = true; at(e); }); j.addEventListener('pointermove', e => { if (e.pointerId === id) at(e); }); for (const n of ['pointerup', 'pointercancel']) j.addEventListener(n, () => { id = null; stick = [0, 0]; k.style.transform = ''; });
  $('#view').addEventListener('pointerup', () => { if (goal) walkOn(); }); $('#plus').addEventListener('click', () => { document.body.classList.toggle('min'); tab = 'items'; render(); });
}
// put a new item where you are looking, as close as it fits
function placeAhead(i) {
  const e = V.getEye(), p = size(i), D = Math.min(2.6, 1.1 + p.d), tx = clamp(e.x - Math.sin(e.yaw) * D, -st.w / 2, st.w / 2), tz = clamp(e.z - Math.cos(e.yaw) * D, -st.l / 2, st.l / 2), me = { x: e.x, z: e.z, w: .4, d: .4, r: 0 }; let best = null;
  const see = (x, z, r) => { i.x = x; i.z = z; i.r = r; settle(i); const q = Math.hypot(i.x - tx, i.z - tz); if ((!best || q < best.q) && fits(i) && !problems(i).length && (K(i).place === 'flat' || !rects(i).some(b => hit(me, b)))) best = { q, x: i.x, z: i.z, r: i.r }; };
  if (K(i).back) for (let w = 0; w < 4; w++) { const L = V.wallLen(st, w) / 2; for (let u = -L; u <= L; u += .12) see(...V.onWall(st, w, u, p.d / 2 + .01), V.wallR[w]); } else { const r = V.wallR.reduce((a, b) => Math.cos(b - e.yaw) > Math.cos(a - e.yaw) ? b : a); for (let x = -st.w / 2; x <= st.w / 2; x += .15) for (let z = -st.l / 2; z <= st.l / 2; z += .15) see(x, z, r); }
  if (!best) return false; Object.assign(i, { x: best.x, z: best.z, r: best.r }); return true;
}
function faceItem(i) { const q = pose(i), e = V.getEye(), a = Math.atan2(e.x - q.x, e.z - q.z); let d = a - e.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); if (Math.abs(d) > .5) V.lookAt(a); }

// ---------- drag a card into the room ----------
let dragged = false;
function wireDrag() {
  const panel = $('#panel'), g = $('#ghost'); let c = null;
  const go = () => { c.live = true; dragged = true; g.src = c.el.querySelector('img').src; g.hidden = false; put(c.x, c.y); navigator.vibrate?.(12); }, put = (x, y) => { g.style.transform = `translate(${x}px,${y}px) translate(-50%,-60%)`; };
  const end = e => { if (!c || e.pointerId !== c.id) return; clearTimeout(c.timer); g.hidden = true; if (c.live) { const over = c.item && c.over; if (c.item && !over) { st.items = st.items.filter(i => i !== c.item); sel = null; draw3d(); } if (over) { drag = null; commit(); bar(); } else if (e.type === 'pointerup' && c.item) bar(); drag = null; } c = null; setTimeout(() => { dragged = false; }, 50); };
  panel.addEventListener('pointerdown', e => { const el = e.target.closest('.card'); if (!el || e.button) return; c = { el, id: e.pointerId, x: e.clientX, y: e.clientY, mouse: e.pointerType === 'mouse' }; if (!c.mouse) c.timer = setTimeout(go, 260); });
  addEventListener('pointermove', e => {
    if (!c || e.pointerId !== c.id) return; const far = Math.hypot(e.clientX - c.x, e.clientY - c.y); if (!c.live) { if (far > 8) { if (c.mouse) go(); else { clearTimeout(c.timer); c = null; } } if (!c?.live) return; }
    const r = $('#view').getBoundingClientRect(), side = $('#side').getBoundingClientRect(), s = e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom && !(e.clientX > side.left && e.clientX < side.right && e.clientY > side.top); put(e.clientX, e.clientY); g.hidden = s && !!c.item; c.over = s; if (!s) return;
    if (!c.item) { if (c.bad) return; const i = it(c.el.dataset.add); if (!autoPlace(i) || !fits(i)) { c.bad = true; toast(t(K(i).place === 'window' ? 'needWindow' : fits(i) ? 'noSpace' : 'tooBig')); return; } c.item = i; st.items.push(i); sel = { type: 'item', id: i.id }; drag = { on: true, dx: 0, dz: 0, y: K(i).place === 'ceiling' ? st.h - .6 : 0 }; if (K(i).place === 'wall') drag.dz = -size(i).h / 2; $('#hint').hidden = true; draw3d(); }
    if (K(c.item).place !== 'window') move(e);
  });
  addEventListener('pointerup', end); addEventListener('pointercancel', end); addEventListener('touchmove', e => { if (c?.live) e.preventDefault(); }, { passive: false }); panel.addEventListener('contextmenu', e => { if (e.target.closest('.card')) e.preventDefault(); });
}

// ---------- furnish for me ----------
const others = p => shop.products.filter(q => q.on && q.kind === p.kind && q.sku !== p.sku);
function furnish(kind, budget, clear) {
  if (clear) st.items = []; let rest = budget || Infinity; const want = SETS[kind], done = [], opt = k => shop.products.filter(p => p.on && p.kind === k).sort((a, b) => a.price - b.price);
  // first the cheapest of each kind that fits, most important first; then better ones with what is left
  for (const k of want) for (const p of opt(k)) { if (p.price > rest) break; const i = it(p.sku); if (k === 'rug' && st.items.some(j => size(j).kind === 'rug')) break; if (!autoPlace(i) || problems(i).length) continue; if (K(i).place === 'window' && st.items.some(j => j.win === i.win)) continue; st.items.push(i); done.push(i); rest -= p.price; break; }
  for (const i of done) for (const p of opt(size(i).kind).reverse()) { const old = size(i); if (p.price <= old.price) break; if (p.price - old.price > rest || (kind === 'baby' && p.kind === 'bed')) continue; const keep = { ...i }, D = old.d; i.sku = p.sku; i.color = p.colors[0]; if (K(i).back) { i.x += Math.sin(i.r) * (p.d - D) / 2; i.z += Math.cos(i.r) * (p.d - D) / 2; } settle(i); if (!fits(i) || st.items.some(j => problems(j).length)) { Object.assign(i, keep); continue; } rest -= p.price - old.price; break; }
  if (!budget) for (const i of done) { const q = size(i); i.color = q.kind === 'sofa' || q.kind === 'bed' || q.kind === 'corner' ? q.colors.find(c => ['olive', 'navy'].includes(c)) || i.color : i.color; }
  sel = null; draw3d(); commit(); render(); return done.length;
}
function furnishBox() { const d = $('#auto'); d.querySelector('.in').innerHTML = `<h2>${t('furnish')}</h2><p class="mute">${t('furnishTip')}</p><div class="chips wrap" id="a-kind">${Object.keys(SETS).map((k, n) => `<button type="button" data-set="${k}" aria-pressed="${!n}">${t(k)}</button>`).join('')}</div><label>${t('budget')} (${set.cur === 'USD' ? '$' : lang === 'en' ? 'IQD' : 'د.ع'})<input id="a-budget" inputmode="numeric" dir="ltr" placeholder="${t('noBudget')}" value="${st.budget ? (set.cur === 'USD' ? Math.round(st.budget / set.rate) : st.budget).toLocaleString('en-US') : ''}"></label><label class="check"><input type="checkbox" id="a-clear" checked>${t('clearFirst')}</label><div class="acts"><button class="btn main" id="a-go" type="button">${t('makeIt')}</button><button class="btn" data-x type="button">${t('close')}</button></div>`; d.showModal(); }

// ---------- showroom ----------
function startShow(own) {
  const L = shop.products.filter(p => p.on || own), W = 11, by = k => L.filter(p => k.includes(KINDS[p.kind].place)), rows = []; if (!L.length) return toast(t('noItems')); let row = [], x = 0;
  for (const p of [...by(['floor'])].sort((a, b) => b.h - a.h).concat(by(['flat']))) { if (x + p.w > W - 1.6) { rows.push(row); row = []; x = 0; } row.push(p); x += p.w + .8; } if (row.length) rows.push(row);
  const wall = by(['wall']), need = wall.reduce((a, p) => a + p.w + .5, 0) + by(['window']).length * 3; let l = 2.6; for (const r of rows) l += Math.max(...r.map(p => p.d)) + 1.25; l = Math.max(5, l, (need - W) / 2 + 1);
  stash = { st, cur, sel: null, mode: V.getMode() }; show = { own }; bag = []; sel = null; const s = { name: '', w: W, l, h: 3.4, wall: '#f4efe8', floor: 'laminate', budget: 0, openings: [], items: [], kept: {} }; st = s; let z = -l / 2 + .5, c = 0;
  const add = (p, o) => s.items.push({ id: uid(), sku: p.sku, color: p.colors[c++ % p.colors.length], x: 0, z: 0, r: 0, ...o });
  for (const r of rows) { const d = Math.max(...r.map(p => p.d)), w = r.reduce((a, p) => a + p.w + .8, -.8); let u = -w / 2; for (const p of r) { add(p, { x: u + p.w / 2, z: z + p.d / 2 }); u += p.w + .8; } z += d + 1.25; }
  let side = 0, u = -W / 2 + .5; for (const p of by(['window'])) { const o = { id: uid(), type: 'window', wall: 3, u: l / 2 - 1.6 - s.openings.length * 2.8, w: 1.5, h: 1.5, sill: .9 }; if (o.u < -l / 2 + 1.2) break; s.openings.push(o); add(p, { win: o.id }); }
  const path = [[0, W], [1, l], [3, l]]; let off = 0; for (const p of wall) { while (side < 3) { const [w, len] = path[side], lim = w === 3 ? len - s.openings.length * 2.8 - .3 : len - .3; if (off + p.w + .5 <= lim) break; side++; off = 0; } if (side > 2) break; const [w, len] = path[side]; add(p, { wall: w, u: -len / 2 + off + .4 + p.w / 2, y: Math.max(1.15, Math.min(2.3, KINDS[p.kind].y + .35)) }); off += p.w + .5; }
  by(['ceiling']).forEach((p, n, a) => add(p, { x: (n - (a.length - 1) / 2) * 1.8, z: l / 2 - 1.9 }));
  leaveHome(); document.body.classList.add('show', 'walk'); V.setRoom(st); V.syncItems([]); draw3d(); V.setMode('inside', [0, l / 2 - .5, 0]); $('#hint').dataset.t = 'hintIn'; $('#hint').hidden = false; render();
}
function endShow() {
  if (!show) return; const b = bag, own = show.own; show = null; st = stash.st; bag = []; sel = null; document.body.classList.remove('show', 'walk', 'min'); V.setMode('3d'); draw3d(true, true); let n = 0;
  for (const x of b) { const i = it(x.sku, { color: x.color }); if (autoPlace(i) && fits(i)) { st.items.push(i); n++; } } if (n) { draw3d(); commit(); } if (b.length) toast(n === b.length ? t('bagDone', { n }) : t('bagDone', { n }) + '. ' + t('noSpace')); tab = 'items'; render(); if (own) openShop();
}
function tags() { // price tags on the nearest items in the showroom
  const box = $('#tags'); if (!show) { if (box.childElementCount) box.replaceChildren(); return; } const e = V.getEye(), fx = -Math.sin(e.yaw), fz = -Math.cos(e.yaw);
  const L = st.items.map(i => { const q = pose(i), dx = q.x - e.x, dz = q.z - e.z, d = Math.hypot(dx, dz); return { i, q, d, f: (dx * fx + dz * fz) / (d || 1) }; }).filter(a => a.d < 5 && a.f > .6).sort((a, b) => a.d - b.d).slice(0, 6), out = [];
  for (const { i, q } of L) { const p = size(i), [x, y, ok] = V.project(q.x, p.kind === 'pendant' ? q.y - .1 : q.y + (KINDS[p.kind].place === 'floor' ? q.h + .12 : KINDS[p.kind].place === 'flat' ? .05 : -.08), q.z); if (!ok || x < 0 || y < 50) continue; const s = document.createElement('span'); s.className = 'lab'; s.textContent = fmt(p.price); s.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%)`; out.push(s); } box.replaceChildren(...out);
}

// ---------- shop side ----------
let part = 'home', stats = null, m3 = { on: false, left: 0, jobs: [] }, m3T, find = '', saveT, orders = []; const cm = v => Math.round(v * 100), shopMsg = (m, stay) => { const e = $('#shop-msg'); e.textContent = m; if (!stay) setTimeout(() => { if (e.textContent === m) e.textContent = ''; }, 4000); };
const okColor = c => typeof c === 'string' && (c in FABRICS || c in WOODS || c in METALS || c in RUGS || /^#[0-9a-f]{6}$/i.test(c)), okPhoto = u => typeof u === 'string' && u.length < 150000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(u);
function clean(p) { // catalogues from a server or a paste are untrusted
  const k = Object.hasOwn(KINDS, p?.kind) && KINDS[p.kind], n = v => Number(v); if (!k || !(n(p.price) >= 0) || !['w', 'd', 'h'].every(q => n(p[q]) >= .005 && n(p[q]) <= 6)) return null; const base = PRODUCTS.find(q => q.kind === p.kind), cloth = base.colors.includes('sand'), colors = (Array.isArray(p.colors) ? p.colors : []).filter(c => okColor(c) && (base.colors.includes(c) || cloth && (c in FABRICS || c[0] === '#')));
  return { sku: String(p.sku || '').replace(/[^\w-]/g, '').slice(0, 60) || 'my-' + uid(), kind: p.kind, group: GROUPS.includes(p.group) ? p.group : base.group, name: { en: String(p.name?.en || '').slice(0, 60), ckb: String(p.name?.ckb || '').slice(0, 60) }, w: n(p.w), d: n(p.d), h: n(p.h), price: Math.round(n(p.price)), colors: colors.length ? colors : [...base.colors], on: p.on !== false, ex: !!p.ex, ...(okPhoto(p.photo) ? { photo: p.photo } : {}), ...(typeof p.model === 'string' && /^[a-z0-9]{12}$/.test(p.model) ? { model: p.model, turn: [1, 2, 3].includes(p.turn) ? p.turn : 0 } : {}) };
}
async function openShop() {
  shopOpen = true; if (!$('#shop').open) $('#shop').showModal(); if (!N.online) { shop = local; ownEdit = true; shopView(); return; } if (!N.logged()) { doorView(); return; }
  try { const s = await N.call('GET', 'shop'); shop = { id: s.id, name: s.name, phone: s.phone, city: s.city, off: s.off, banned: s.banned || [], products: s.products.map(clean).filter(Boolean) }; ownEdit = true; const have = new Set(shop.products.map(p => p.sku)); for (const p of PRODUCTS) { const sku = s.id + '-' + p.sku; if (!have.has(sku) && !shop.products.some(q => q.kind === p.kind && !q.ex)) shop.products.push({ ...clone(p), sku, on: false }); } [orders, stats, m3] = await Promise.all([N.call('GET', 'orders'), N.call('GET', 'stats').catch(() => null), N.call('GET', 'models').catch(() => m3)]); shopView(); watch3d(); } catch (e) { if (N.logged()) shopMsg(e.message); else doorView(); }
}
let door = 'login';
const phoneOf = v => { let d = String(v).replace(/[٠-٩]/g, c => '٠١٢٣٤٥٦٧٨٩'.indexOf(c)).replace(/[۰-۹]/g, c => '۰۱۲۳۴۵۶۷۸۹'.indexOf(c)).replace(/\D/g, '').replace(/^00/, ''); if (/^9640/.test(d)) d = '964' + d.slice(4); if (/^07/.test(d)) d = '964' + d.slice(1); else if (/^7\d{9}$/.test(d)) d = '964' + d; return (/^9647/.test(d) ? d.length === 13 : d.length >= 8 && d.length <= 15) ? d : ''; }; // Iraqi mobiles become 9647…, which WhatsApp needs
const say = x => t(({ 'wrong name or password': 'e_login', 'wrong invite code': 'e_code', 'this shop name is taken': 'e_taken', 'name, and a password of 8 letters or more': 'e_need', 'too many tries, wait 10 minutes': 'e_many', 'wrong phone or password': 'm_login', 'this phone has an account': 'm_taken', 'a name, a phone number and a password of 8 letters or more': 'm_need', 'write your name': 'm_need', 'wrong password': 'm_old', 'too many rooms in this account': 'm_many' })[x.message] || (x instanceof TypeError ? 'e_net' : x.message));
function doorView() {
  const join = door === 'join' && N.canJoin, pw = (id, ac) => `<label for="${id}">${t('password')}</label><span class="pw"><input id="${id}" type="password" autocomplete="${ac}"><button type="button" data-eye>${t('peekShow')}</button></span>`, mail = k => `<p class="help">${t(k)} <a href="mailto:support@malakam.com">${t('writeUs')}</a></p>`;
  $('#shop-body').innerHTML = `<div class="gate"><div><h3>${t('gate')}</h3><p class="mute">${t('gateT')}</p><div class="peek" aria-hidden="true">${['sofa3', 'armchair', 'pendant'].map(k => PRODUCTS.find(p => p.sku === k)).filter(Boolean).map(p => `<span><img alt="" ${pics[picKey(p)] ? `src="${pics[picKey(p)]}"` : ''} data-pic="${esc(picKey(p))}">${fmt(p.price)}</span>`).join('')}</div></div>
  <div>${N.canJoin ? `<div class="seg" role="tablist"><button role="tab" data-door="login" aria-selected="${!join}">${t('login')}</button><button role="tab" data-door="join" aria-selected="${join}">${t('join')}</button></div>` : ''}
  ${join ? `<form id="f-join"><label>${t('code')}<input id="j-code" autocomplete="off" autocapitalize="off" spellcheck="false" dir="ltr"></label><p class="help" style="margin:-6px 0 0">${t('codeTip')}</p><label>${t('shopName')}<input id="j-name" autocomplete="username"></label><label>${t('city')}<input id="j-city" autocomplete="address-level2"></label><label>${t('shopPhone')}<input id="j-phone" type="tel" dir="ltr" autocomplete="tel" placeholder="0750 123 4567"></label><div>${pw('j-pass', 'new-password')}<p class="help" style="margin:4px 0 0">${t('passTip')}</p></div><p class="err" role="alert"></p><button class="btn main">${t('join')}</button></form>${mail('helpJoin')}`
    : `<form id="f-login"><label>${t('shopName')}<input id="l-name" autocomplete="username" autocapitalize="off"></label><div>${pw('l-pass', 'current-password')}</div><p class="err" role="alert"></p><button class="btn main">${t('login')}</button></form>${mail('helpLogin')}`}</div></div>`;
}
async function enterDoor(f) { // log in or open a new shop
  const val = k => $('#' + k).value.trim(), err = f.querySelector('.err'), b = f.querySelector('.btn.main'), join = f.id === 'f-join', name = b.textContent; err.textContent = '';
  if (join && (val('j-name').length < 2 || $('#j-pass').value.length < 8)) { err.textContent = t('e_need'); return; } const phone = join && phoneOf(val('j-phone')); if (join && !phone) { err.textContent = t('e_phone'); return; }
  b.disabled = true; b.textContent = t('wait');
  try { if (join) await N.join({ code: val('j-code'), name: val('j-name'), city: val('j-city'), phone, password: $('#j-pass').value }); else await N.login({ name: val('l-name'), password: $('#l-pass').value }); part = 'home'; door = 'login'; await openShop(); } catch (x) { err.textContent = say(x); } finally { b.disabled = false; b.textContent = name; }
}
function shopView() {
  const web = N.logged(), kinds = PRODUCTS.filter((p, i) => PRODUCTS.findIndex(q => q.kind === p.kind) === i), wait = orders.filter(o => !o.done).length;
  $('#shop-body').innerHTML = `${web && shop.off ? `<p class="note">${t('shopOff')}</p>` : ''}${web ? `<div class="chips wrap"><button data-part="home" aria-pressed="${part === 'home'}">${t('home')}</button><button data-part="items" aria-pressed="${part === 'items'}">${t('products')}</button><button data-part="orders" aria-pressed="${part === 'orders'}">${t('orders')}${wait ? ` (${wait})` : ''}</button></div>` : ''}${web && part === 'home' ? homeHtml() : web && part === 'orders' ? ordersHtml() : `<p class="mute">${web ? t('onlineNote') : t('shopIntro') + ' ' + t('local')}</p><div class="two"><label>${t('shopName')}<input id="s-name" value="${esc(shop.name)}" ${web ? 'readonly' : ''}></label><label>${t('shopPhone')}<input id="s-phone" inputmode="tel" dir="ltr" value="${esc(shop.phone)}" placeholder="${t('shopPhoneTip')}"></label></div>
  <div class="row big"><button class="btn main" id="s-new">${t('newItem')}</button><button class="btn" id="s-show">${t('mine')}</button></div>
  <form id="f-new" hidden><label>${t('type')}<select id="n-kind">${kinds.map(p => `<option value="${p.sku}">${esc(nameOf(p))}</option>`).join('')}</select></label><label>${t('nameKu')}<input id="n-ku" dir="rtl"></label><label>${t('nameEn')}<input id="n-en" dir="ltr"></label><label>${t('price')}<input id="n-price" inputmode="numeric" dir="ltr"></label><label>${t('dims')}<span class="xyz"><input dir="ltr" id="n-w" inputmode="numeric" aria-label="${t('width')}"><input dir="ltr" id="n-d" inputmode="numeric" aria-label="${t('length')}"><input dir="ltr" id="n-h" inputmode="numeric" aria-label="${t('height')}"></span></label><label>${t('colour')}<span class="xyz"><select id="n-color"></select><input type="color" id="n-own" value="#8a6f5a" aria-label="${t('own')}" hidden></span></label><label ${web && m3.on ? 'hidden' : ''}>${t('photo')}<input type="file" id="n-photo" accept="image/*"></label><button class="btn main">${t(web && m3.on ? 'saveNext' : 'save')}</button><p class="mute">${t(web && m3.on ? 'nextTip' : 'photoTip')}</p></form>
  <div class="two"><label>${t('search')}<input id="s-find" type="search" value="${esc(find)}"></label><label>${t('allPrices')}<span class="xyz"><input id="s-pct" inputmode="decimal" dir="ltr" placeholder="5"><button class="btn" id="s-apply">${t('apply')}</button></span></label></div><ul class="stock" id="stock"></ul>
  <div class="row"><button class="btn" id="s-export">${t('exportB')}</button>${web ? '' : `<button class="btn" id="s-reset">${t('reset')}</button>`}</div><label>${t('importB')}<textarea id="s-in" rows="3" dir="ltr" placeholder="${t('importTip')}"></textarea></label><button class="btn" id="s-load">${t('load')}</button>`}`;
  if ($('#stock')) { stock(); newColors(); }
}
function stock() { const q = find.trim().toLowerCase(); $('#stock').innerHTML = shop.products.filter(p => !q || (p.name.en + p.name.ckb + nameOf(p)).toLowerCase().includes(q)).map(p => { const own = p.sku.includes('my-'); return `<li data-sku="${esc(p.sku)}" class="${p.on ? '' : 'off'}"><label class="ph" title="${t('photo')}"><img alt="${t('photo')}" src="${p.photo ? esc(p.photo) : pics[picKey(p)] || ''}" data-pic="${p.photo ? '' : esc(picKey(p))}"><input type="file" accept="image/*" data-f="photo" aria-label="${t('photo')}"></label><div><b>${esc(nameOf(p))}</b>${p.ex ? ` <i>${t('exTag')}</i>` : ''}${shop.banned?.includes(p.sku) ? ` <em class="tag bad">${t('itemOff')}</em>` : ''}<span class="links">${p.photo ? `<button data-do="nophoto">${t('noPhoto')}</button>` : ''}<button data-do="copy">${t('copyItem')}</button>${N.logged() ? make3dLink(p) : ''}${own ? `<button data-do="del">${t('deleteItem')}</button>` : ''}</span></div><label>${t('price')}<input data-f="price" id="p-${esc(p.sku)}" inputmode="numeric" dir="ltr" value="${p.price.toLocaleString('en-US')}"></label><label>${t('dims')}<span class="xyz">${['w', 'd', 'h'].map(k => `<input dir="ltr" data-f="${k}" id="${k}-${esc(p.sku)}" inputmode="decimal" aria-label="${k}" value="${cm(p[k])}">`).join('')}</span></label><label class="check"><input type="checkbox" data-f="on" id="on-${esc(p.sku)}" ${p.on ? 'checked' : ''}>${t('show')}</label></li>`; }).join(''); }
const when = a => new Date(a).toLocaleString(lang === 'en' ? 'en-GB' : 'ar-IQ-u-nu-latn', { dateStyle: 'medium', timeStyle: 'short' });
const ordersHtml = () => orders.length ? `<ul class="orders">${orders.map(o => `<li class="${o.done ? 'off' : ''}"><div class="sumrow"><b>${esc(o.name)}</b><b>${fmt(Number(o.total) || 0)}</b></div><p class="mute"><bdi>${esc(when(Number(o.at)))}</bdi>, <a href="tel:${esc(String(o.phone).replace(/[^\d+]/g, ''))}" dir="ltr">${esc(o.phone)}</a></p>${o.note ? `<p>${esc(o.note)}</p>` : ''}<p>${(o.lines || []).map(l => `${Number(l.n)} × ${esc(nameOf({ sku: '', name: l.name || {} }) || l.sku)}`).join('، ')}</p><div class="row">${o.room ? `<button class="btn main" data-view="${esc(o.id)}">${t('openRoom')}</button>` : ''}<button class="btn" data-done="${esc(o.id)}">${t(o.done ? 'reopen' : 'markDone')}</button></div></li>`).join('')}</ul>` : `<p class="mute">${t('noOrders')}</p>`;
function newColors() { const b = PRODUCTS.find(p => p.sku === $('#n-kind').value), cloth = b.colors.includes('sand'); $('#n-color').innerHTML = b.colors.map(c => `<option>${esc(c)}</option>`).join('') + (cloth ? `<option value="own">${t('own')}</option>` : ''); $('#n-own').hidden = true; for (const k of ['w', 'd', 'h']) $('#n-' + k).value = cm(b[k]); }
function shrink(f) { return new Promise((ok, no) => { if (!f || !f.type.startsWith('image/')) return no(new Error(t('photo'))); const u = URL.createObjectURL(f), i = new Image(); i.onload = () => { const k = Math.min(1, 560 / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = Math.max(1, Math.round(i.width * k)); c.height = Math.max(1, Math.round(i.height * k)); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u); let q = .82, d; do { d = c.toDataURL('image/jpeg', q); q -= .15; } while (d.length > 140000 && q > .2); ok(d); }; i.onerror = () => { URL.revokeObjectURL(u); no(new Error(t('photo'))); }; i.src = u; }); }
function stockChanged() {
  thumbs(); $('#t-items').dataset.s = ''; if (!N.logged()) { local = shop; if (!save('shop', shop)) shopMsg(t('full')); return true; }
  clearTimeout(saveT); shopMsg(t('saving'), true); saveT = setTimeout(pushShop, 700);
}
async function pushShop() { saveT = null; try { await N.call('PUT', 'shop', { phone: shop.phone, city: shop.city, products: shop.products }); shopMsg(t('saved')); } catch (e) { shopMsg(t('saveFail') + ': ' + e.message, true); } }
async function copy(txt) { try { await navigator.clipboard.writeText(txt); toast(t('copied')); return true; } catch { return false; } }
async function closeShop() { shopOpen = false; clearTimeout(m3T); if (saveT) { clearTimeout(saveT); await pushShop(); } ownEdit = false; if (show) return; if (N.online) await loadShops().catch(() => useShops()); else { shop = local; for (const i of st.items) settle(i); draw3d(); render(); } }
function wireShop(on) {
  on('#shopbtn', 'click', openShop); on('#shop', 'close', closeShop); on('#shop-x', 'click', () => $('#shop').close());
  on('#shop', 'input', e => { if (e.target.id === 's-find') { find = e.target.value; stock(); } });
  on('#shop', 'change', async e => {
    const i = e.target, li = i.closest('[data-sku]'); if (i.id === 'n-kind') return newColors(); if (i.id === 'n-color') { $('#n-own').hidden = i.value !== 'own'; return; } if (i.id === 's-name') { shop.name = i.value.trim().slice(0, 60); return stockChanged(); } if (i.id === 's-phone') { const ph = phoneOf(i.value); if (!ph && i.value.trim()) return shopMsg(t('e_phone')); shop.phone = i.value = ph; return stockChanged(); }
    if (!li) return; const p = shop.products.find(q => q.sku === li.dataset.sku), f = i.dataset.f;
    if (f === 'on') { p.on = i.checked; li.classList.toggle('off', !p.on); } else if (f === 'photo') { try { p.photo = await shrink(i.files[0]); stock(); } catch (x) { shopMsg(x.message); } } else if (f === 'price') { const v = num(i.value); if (v >= 0) { if (p.ex && N.logged()) p.on = true; p.price = Math.round(v); p.ex = false; li.querySelector('i')?.remove(); li.classList.toggle('off', !p.on); li.querySelector('[data-f=on]').checked = p.on; } i.value = p.price.toLocaleString('en-US'); } else { const v = num(i.value) / 100; if (v >= .02 && v <= 6) p[f] = v; i.value = cm(p[f]); if (!p.photo) li.querySelector('img').dataset.pic = picKey(p); } stockChanged();
  });
  on('#shop', 'submit', async e => {
    e.preventDefault(); const val = k => $('#' + k).value.trim();
    if (['f-login', 'f-join'].includes(e.target.id)) return enterDoor(e.target);
    if (e.target.id !== 'f-new') return; const b = PRODUCTS.find(p => p.sku === $('#n-kind').value), v = k => val('n-' + k), c = v('color') === 'own' ? v('own') : v('color'); let photo; if ($('#n-photo').files[0]) try { photo = await shrink($('#n-photo').files[0]); } catch (x) { return shopMsg(x.message); }
    const p = clean({ sku: (N.logged() ? shop.id + '-' : '') + 'my-' + uid(), kind: b.kind, group: b.group, name: { en: v('en') || v('ku'), ckb: v('ku') || v('en') }, w: num(v('w')) / 100, d: num(v('d')) / 100, h: num(v('h')) / 100, price: v('price') === '' ? NaN : num(v('price')), colors: [c, ...b.colors.filter(q => q !== c)], photo }); if (!p || !p.name.en) return shopMsg(t('need')); shop.products.unshift(p); stockChanged(); shopView(); if (N.logged() && m3.on && !FLAT3.includes(p.kind)) makeBox(p.sku);
  });
  on('#shop', 'click', async e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset, li = b.closest('[data-sku]');
    if (d.door) { door = d.door; return doorView(); } if ('eye' in d) { const i = b.previousElementSibling, on = i.type === 'password'; i.type = on ? 'text' : 'password'; b.textContent = t(on ? 'peekHide' : 'peekShow'); return; }
    if (d.part) { part = d.part; if (part === 'orders') orders = await N.call('GET', 'orders').catch(() => orders); shopView(); } if (b.id === 'h-new') { part = 'items'; shopView(); $('#s-new').click(); } if (b.id === 'h-show') { $('#shop').close(); startShow(true); } if (b.id === 's-close') return closeBox(); if (b.id === 's-out') { if (saveT) { clearTimeout(saveT); await pushShop(); } await N.logout(); ownEdit = false; doorView(); } if (b.id === 's-new') { $('#f-new').hidden = !$('#f-new').hidden; if (!$('#f-new').hidden) $('#n-ku').focus(); } if (b.id === 's-show') { if (saveT) { clearTimeout(saveT); await pushShop(); } $('#shop').close(); shop = shop.id || !N.online ? shop : local; startShow(true); }
    if (d.do && li) { const n = shop.products.findIndex(q => q.sku === li.dataset.sku), p = shop.products[n]; if (d.do === '3d') return makeBox(p.sku); if (d.do === 'check') return checkBox(p.sku); if (d.do === 'no3d') { const id = p.model; delete p.model; delete p.turn; stockChanged(); if (!shop.products.some(q => q.model === id)) { m3.jobs = m3.jobs.filter(j => j.id !== id); clearTimeout(saveT); await pushShop(); N.call('POST', `models/${id}/drop`, {}).catch(() => {}); } return stock(); } if (d.do === 'nophoto') delete p.photo; if (d.do === 'del') shop.products.splice(n, 1); if (d.do === 'copy') shop.products.splice(n, 0, { ...clone(p), sku: (N.logged() ? shop.id + '-' : '') + 'my-' + uid() }); stockChanged(); stock(); }
    if (b.id === 's-apply') { const v = num($('#s-pct').value); if (v > -90 && v < 500 && v) { for (const p of shop.products) if (!p.ex) p.price = Math.round(p.price * (1 + v / 100) / 250) * 250; $('#s-pct').value = ''; stockChanged(); stock(); } }
    if (d.view) { const r = cleanRoom(orders.find(o => o.id === d.view).room); if (r) { r.name = orders.find(o => o.id === d.view).name; $('#shop').close(); addRoom(r); } } if (d.done) { const o = orders.find(q => q.id === d.done); try { await N.call('POST', `orders/${o.id}/done`, { done: !o.done }); o.done = !o.done; shopView(); } catch (x) { shopMsg(x.message); } }
    if (b.id === 's-export') { const x = JSON.stringify({ app: 'room-planner', name: shop.name, phone: shop.phone, products: shop.products }); if (await copy(x)) shopMsg(t('copied')); else { $('#s-in').value = x; $('#s-in').select(); shopMsg(t('copyFail')); } }
    if (b.id === 's-load') { try { const j = JSON.parse($('#s-in').value), L = (Array.isArray(j.products) ? j.products : []).slice(0, 500).map(clean).filter(Boolean); if (j.app !== 'room-planner' || !L.length) throw 0; if (N.logged()) for (const p of L) { const k = p.sku.replace(/^[a-z0-9]{8}-/, ''); p.sku = shop.id + '-' + k; } else { shop.name = String(j.name || '').slice(0, 60); shop.phone = String(j.phone || '').replace(/[^\d+ ]/g, '').slice(0, 20); } shop.products = [...new Map(L.map(p => [p.sku, p])).values()]; stockChanged(); shopView(); shopMsg(t('loaded')); } catch { shopMsg(t('badImport')); } }
    if (b.id === 's-reset') { if (!d.sure) { d.sure = 1; b.textContent = t('resetSure'); return; } shop = { name: '', phone: '', products: clone(PRODUCTS) }; stockChanged(); shopView(); }
  });
}
// ---------- a shop item's photos become a 3D model ----------
const FLAT3 = ['rug', 'picture', 'curtain', 'tv', 'ac'], jobOf = p => m3.jobs.find(j => j.sku === p.sku && (j.status !== 'failed' || !p.model));
const make3dLink = p => { const j = jobOf(p); if (p.model) return `<button data-do="check">${t('see3d')}</button><button data-do="no3d">${t('no3d')}</button>`; if (j?.status === 'making') return `<em class="tag">${t('making')} ${Number(j.progress) || 0}%</em>`; if (j?.status === 'ready') return `<button data-do="check" class="tag go">${t('ready3d')}</button>`; return FLAT3.includes(p.kind) ? '' : `<button data-do="3d">${t('make3d')}</button>${j?.status === 'failed' ? `<em class="tag bad">${t('err_' + (['credits', 'photos'].includes(j.error) ? j.error : 'service'))}</em>` : ''}`; };
function homeHtml() {
  const wait = orders.filter(o => !o.done), m = new Date(), now = orders.filter(o => { const d = new Date(o.at); return d.getMonth() === m.getMonth() && d.getFullYear() === m.getFullYear(); }), sale = shop.products.filter(p => p.on && !p.ex), name = sku => { const p = shop.products.find(q => q.sku === sku); return p && nameOf(p); }, box = (n, k, x = '') => `<li ${x}><b>${n}</b><span>${t(k)}</span></li>`, check = shop.products.filter(p => !p.model && jobOf(p)?.status === 'ready');
  return `<h3>${esc(shop.name)}</h3>${check.length ? `<button class="btn main wide" data-part="items">${t('toCheck', { n: check.length })}</button>` : ''}<ul class="nums">${box(wait.length, 'nWait', wait.length ? 'class="hot"' : '')}${box(fmt(now.reduce((a, o) => a + Number(o.total), 0)), 'nMonth')}${box(stats?.adds ?? 0, 'nAdds')}${box(sale.length, 'nSale')}${box(sale.filter(p => p.model).length, 'n3d')}${m3.on ? box(m3.left, 'nLeft') : ''}</ul>
  <div class="row big"><button class="btn main" id="h-new">${t('newItem')}</button><button class="btn" id="h-show">${t('mine')}</button></div>
  <h3>${t('topItems')}</h3>${stats?.top?.some(([k]) => name(k)) ? `<ol class="top">${stats.top.filter(([k]) => name(k)).map(([k, n]) => `<li><span>${esc(name(k))}</span><b>${Number(n)}</b></li>`).join('')}</ol>` : `<p class="mute">${t('noTop')}</p>`}
  <div class="row"><button class="btn" id="s-out">${t('logout')}</button><button class="btn" id="s-close">${t('closeAcc')}</button></div><p class="mute"><a href="${N.inApp ? N.SITE : ''}privacy.html" target="_blank">${t('privacy')}</a></p>`;
}
function watch3d() { clearTimeout(m3T); if (!shopOpen || !N.logged() || !m3.jobs.some(j => j.status === 'making')) return; m3T = setTimeout(async () => { const was = m3.jobs.map(j => j.status + j.progress).join(); try { m3 = await N.call('GET', 'models'); } catch { /* next round */ } if (shopOpen && m3.jobs.map(j => j.status + j.progress).join() !== was && !$('#shop-body').contains(document.activeElement?.closest('input,textarea,select'))) part === 'home' ? shopView() : part === 'items' && stock(); watch3d(); }, 5000); }
let shots = [], view3 = null, now3 = null; const three = () => $('#make'), in3 = h => { view3?.stop(); view3 = null; three().querySelector('.in').innerHTML = h; if (!three().open) three().showModal(); };
function bigPhoto(f, max = 1600) { return new Promise((ok, no) => { const u = URL.createObjectURL(f), i = new Image(); i.onload = () => { const k = Math.min(1, max / Math.max(i.width, i.height)), c = document.createElement('canvas'); c.width = Math.round(i.width * k); c.height = Math.round(i.height * k); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(i, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c.toDataURL('image/jpeg', .88)); }; i.onerror = () => { URL.revokeObjectURL(u); no(new Error(t('photo'))); }; i.src = u; }); }
function makeBox(sku) {
  const p = shop.products.find(q => q.sku === sku); now3 = sku; shots = []; in3(`<h2>${t('make3d')}</h2><p class="mute"><b>${esc(nameOf(p))}</b>, <bdi dir="ltr">${cm(p.w)} × ${cm(p.d)} × ${cm(p.h)} cm</bdi></p><div class="slots">${['front', 'leftSide', 'back', 'rightSide'].map((k, i) => `<label class="slot"><img alt="" hidden><span>${t(k)}${i ? '' : ' *'}</span><input type="file" accept="image/*" data-shot="${i}"></label>`).join('')}</div>
  <ul class="tips"><li>${t('tip1')}</li><li>${t('tip2')}</li><li>${t('tip3')}</li><li>${t('tip4')}</li></ul><p class="err" role="alert"></p><div class="acts">${m3.on ? `<button class="btn main" data-m="go" disabled>${t('makeIt3', { n: m3.left })}</button>` : `<p class="mute">${t('off3d')}</p>`}<label class="btn">${t('have3d')}<input type="file" accept=".glb,model/gltf-binary" data-m="file" class="hide"></label><button class="btn" data-m="x">${t('later')}</button></div>`);
}
async function checkBox(sku) {
  const p = shop.products.find(q => q.sku === sku), id = p.model || jobOf(p)?.id; if (!id) return; now3 = sku; in3(`<h2>${t('check3d')}</h2><p class="mute">${t('checkTip')}</p><div class="cmp ${p.photo ? '' : 'one'}"><canvas></canvas>${p.photo ? `<img alt="${t('photo')}" src="${esc(p.photo)}">` : ''}</div><p class="err" role="alert"></p><div class="acts"><button class="btn main" data-m="use" disabled>${t('use3d')}</button><div class="row"><button class="btn" data-m="turn" disabled>${t('turn3d')}</button><button class="btn" data-m="again">${t('again3d')}</button></div><button class="btn" data-m="x">${t('close')}</button></div>`);
  try { const buf = await M.fetchModel(id), sc = await M.parse(buf); if (now3 !== sku || !three().open) return; view3 = M.viewer(three().querySelector('canvas'), sc, p.w, p.d, p.h, p.turn || 0); Object.assign(view3, { id, buf, sc, n: p.turn || 0 }); three().querySelectorAll('[disabled]').forEach(b => { b.disabled = false; }); wrong(view3.info, p); } catch (e) { three().querySelector('.err').textContent = e.message; }
}
const wrong = (i, p) => { three().querySelector('.err').textContent = i.off > .3 ? t('sizeOff', { a: Math.round(i.ratio[0] / i.ratio[2] * p.h * 100), b: Math.round(i.ratio[1] / i.ratio[2] * p.h * 100), c: cm(p.h) }) : ''; };
function closeBox() { now3 = null; in3(`<h2>${t('closeAcc')}</h2><p>${t('closeTip')}</p><label>${t('password')}<input id="c-pass" type="password" autocomplete="current-password"></label><p class="err" role="alert"></p><div class="acts"><button class="btn main" data-m="kill">${t('closeAcc')}</button><button class="btn" data-m="x">${t('close')}</button></div>`); }
function wireMake(on) {
  const err = m => { three().querySelector('.err').textContent = m; }; on('#make', 'close', () => { view3?.stop(); view3 = null; now3 = null; });  on('#make', 'submit', e => e.preventDefault());
  on('#make', 'change', async e => {
    const i = e.target, f = i.files?.[0]; if (!f) return; err('');
    try { if (i.dataset.shot) { const u = await bigPhoto(f); shots[i.dataset.shot] = u; const s = i.closest('.slot'), im = s.querySelector('img'); im.src = u; im.hidden = false; three().querySelector('[data-m=go]')?.toggleAttribute('disabled', !shots[0] || m3.left < 1); if (i.dataset.shot === '0') { const p = shop.products.find(q => q.sku === now3); p.photo = await shrink(f); stockChanged(); stock(); } }
    else if (i.dataset.m === 'file') { if (f.size > 60e6) throw new Error(t('bigFile')); const b = await M.slim(await f.arrayBuffer()); await M.parse(b.slice(0)); const sku = now3, j = await N.call('POST', 'modelfile?sku=' + encodeURIComponent(sku), b); m3.jobs.unshift(j); const p = shop.products.find(q => q.sku === sku); delete p.model; delete p.turn; stock(); checkBox(sku); } } catch (x) { err(x instanceof RangeError || x instanceof SyntaxError ? t('badFile') : x.message); }
  });
  on('#make', 'click', async e => {
    const b = e.target.closest('button'), m = b?.dataset.m; if (!m) return; if (m === 'x') return three().close(); const p = shop.products.find(q => q.sku === now3);
    try {
      if (m === 'kill') { b.disabled = true; try { clearTimeout(saveT); saveT = null; await N.close($('#c-pass').value); } finally { b.disabled = false; } three().close(); ownEdit = false; doorView(); return shopMsg(t('closed')); }
      if (m === 'go') { b.disabled = true; if (saveT) { clearTimeout(saveT); await pushShop(); } const j = await N.call('POST', 'models', { sku: p.sku, photos: shots.filter(Boolean) }); m3.jobs.unshift(j); m3.left -= j.status === 'failed' ? 0 : 1; if (j.status === 'failed') { b.disabled = false; stock(); return err(t('err_' + j.error)); } three().close(); part = 'items'; shopView(); shopMsg(t('started3d')); watch3d(); }
      if (m === 'turn') { view3.n = (view3.n + 1) % 4; wrong(view3.turn(view3.n), p); }
      if (m === 'again') makeBox(p.sku);
      if (m === 'use') { b.disabled = true; const { id, buf, n } = view3; if (p.model !== id) await N.call('PUT', 'models/' + id, await M.slim(buf)); M.forget(id); const old = p.model; p.model = id; p.turn = n; await M.want(id); stockChanged(); clearTimeout(saveT); await pushShop(); if (old && old !== id && !shop.products.some(q => q.model === old)) N.call('POST', `models/${old}/drop`, {}).catch(() => {}); three().close(); stock(); shopMsg(t('live3d')); }
    } catch (x) { b.disabled = false; err(x.message); }
  });
}
function requestBox(id) { const s = shops.find(q => q.id === id); $('#auto').querySelector('.in').innerHTML = `<h2>${esc(t('request', { s: s.name }))}</h2><p class="mute">${t('reqTip')}</p><label>${t('yourName')}<input id="q-name" autocomplete="name" value="${esc(person()?.name || '')}"></label><label>${t('yourPhone')}<input id="q-phone" type="tel" dir="ltr" autocomplete="tel" value="${esc(person() ? '+' + me.phone : '')}"></label><label>${t('note')}<textarea id="q-note" rows="2"></textarea></label><p id="q-err" role="alert"></p><div class="acts"><button class="btn main" type="button" data-send="${esc(id)}">${t('send')}</button><button class="btn" data-x type="button">${t('close')}</button></div>`; $('#auto').showModal(); }
function wireBoxes(on) {
  on('#auto', 'submit', e => e.preventDefault());
  on('#auto', 'click', async e => {
    const b = e.target.closest('button'); if (!b) return; if ('x' in b.dataset) return $('#auto').close(); if (b.dataset.hide) { const s = shops.find(q => q.id === b.dataset.hide); hidden.push(s.id); save('hidden', hidden); $('#auto').close(); if (from === s.id) from = ''; shops = shops.filter(q => q !== s); useShops(); return toast(t('hidShop', { s: s.name })); }
    if (b.dataset.report) { b.disabled = true; try { await N.call('POST', 'reports', { sku: b.dataset.report, shop: b.dataset.shop, reason: $('#a-kind [aria-pressed=true]').dataset.set, note: $('#q-note').value }); $('#auto').close(); toast(t('repSent')); } catch (x) { $('#q-err').textContent = say(x); b.disabled = false; } return; }
    if (b.dataset.set) return document.querySelectorAll('#a-kind button').forEach(q => q.setAttribute('aria-pressed', q === b));
    if (b.id === 'a-go') { const v = num($('#a-budget').value), money = v > 0 ? Math.round(set.cur === 'USD' ? v * set.rate : v) : 0; st.budget = money || st.budget; const n = furnish($('#a-kind [aria-pressed=true]').dataset.set, money, $('#a-clear').checked); $('#auto').close(); toast(n ? t('furnished', { n }) : t('nothingFits')); }
    if (b.dataset.send) { const ph = phoneOf($('#q-phone').value); if (!ph) { $('#q-err').textContent = t('e_phone'); return; } b.disabled = true; const m = new Map(); for (const i of st.items) m.set(i.sku, (m.get(i.sku) || 0) + 1); try { await N.my('POST', 'orders', { shop: b.dataset.send, name: $('#q-name').value, phone: ph, note: $('#q-note').value, items: [...m].map(([sku, n]) => ({ sku, n })), room: packRoom() }); $('#auto').close(); toast(t('sent')); } catch (x) { $('#q-err').textContent = say(x); b.disabled = false; } }
  });
  on('#leave', 'click', endShow);
}

async function savePic() {
  const u = V.picture(), blob = await (await fetch(u)).blob().catch(() => null), name = 'malakam-room.jpg';
  if (window.native) return native.picture(u).catch(() => {});
  try { if (window.claude?.use) { const d = await Promise.race([claude.use('downloads'), new Promise(r => setTimeout(r, 2500, null))]); if (d) { await d.save({ filename: name, data: blob }); return; } } else { const a = document.createElement('a'); a.href = u; a.download = name; a.click(); return; } } catch { /* declined: show it instead */ }
  $('#shot img').src = u; $('#shot').showModal();
}
function startBox(first) { const d = $('#start'); d.dataset.first = first ? 1 : ''; $('#start-x').hidden = first; d.showModal(); }
const readSize = pre => { const [w, l, h] = ['w', 'l', 'h'].map(k => num($(`#${pre}-${k}`).value)); return w >= 1.5 && w <= 12 && l >= 1.5 && l <= 12 && h >= 2.2 && h <= 4.5 ? [w, l, h].map(v => Math.round(v * 100) / 100) : null; };
function create(full) { const s = readSize('s'); if (!s) { $('#s-err').textContent = t('sizeErr'); return; } const id = uid(), r = full ? furnished(...s) : blank(...s); for (const k in rooms) if (rooms[k].demo) delete rooms[k]; r.at = Date.now(); rooms[id] = r; syncSoon(); $('#start').close(); save('seen', 1); leaveHome(); open(id); tab = 'items'; render(); }

function wire() {
  const on = (s, e, f) => $(s).addEventListener(e, f);
  for (const e of document.querySelectorAll('.lang')) { e.innerHTML = Object.entries(LANGS).map(([k, v]) => `<option value="${k}">${v}</option>`).join(''); e.addEventListener('change', () => { setLang(e.value); set.lang = lang; save('settings', set); if (show) endShow(); render(); }); }
  on('#cur', 'click', () => { set.cur = set.cur === 'IQD' ? 'USD' : 'IQD'; save('settings', set); render(); });
  on('#undo', 'click', () => step(undoS, redoS)); on('#redo', 'click', () => step(redoS, undoS));
  on('#daynight', 'click', () => { V.setNight(!V.isNight()); render(); }); on('#total', 'click', () => { tab = 'list'; document.body.classList.remove('min'); render(); });
  document.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => { if (tab === b.dataset.tab) document.body.classList.toggle('min'); else document.body.classList.remove('min'); tab = b.dataset.tab; render(); $('#panel').scrollTop = 0; }));
  document.querySelectorAll('[data-mode]').forEach(b => b.addEventListener('click', () => { V.setMode(b.dataset.mode); goal = null; document.body.classList.toggle('walk', b.dataset.mode === 'inside'); document.body.classList.toggle('min', b.dataset.mode === 'inside'); $('#hint').dataset.t = b.dataset.mode === 'inside' ? 'hintIn' : 'hint3d'; $('#hint').hidden = b.dataset.mode === 'plan'; render(); }));
  on('#go-full', 'click', () => create(true)); on('#go-empty', 'click', () => create(false)); on('#start-x', 'click', () => $('#start').close()); on('#start', 'cancel', e => { if ($('#start').dataset.first) e.preventDefault(); }); on('#start form', 'submit', e => { e.preventDefault(); create(true); });
  on('#start', 'input', () => { $('#s-err').textContent = ''; });
  on('#s-quick', 'click', e => { const b = e.target.closest('button'); if (b) { [$('#s-w').value, $('#s-l').value] = b.textContent.match(/\d+/g); $('#s-err').textContent = ''; } });
  on('#shot button', 'click', () => $('#shot').close());
  on('#bar', 'click', e => {
    const b = e.target.closest('button'), o = picked(); if (!b || !o) return; const a = b.dataset.act, isO = sel.type === 'open'; if (a === 'ok') return select(null); if (a === 'bag') { bag.push({ sku: o.sku, color: o.color }); select(null); return render(); } if (show) { draw3d(); return bar(); }
    if (a === 'swap') { const L = others(size(o)), all = [...L, P(o.sku)].sort((x, y) => x.price - y.price || (x.sku > y.sku ? 1 : -1)), q = all[(all.findIndex(x => x.sku === o.sku) + 1) % all.length], D = size(o).d; o.sku = q.sku; if (!q.colors.includes(o.color)) o.color = q.colors[0]; if (K(o).back) { o.x += Math.sin(o.r) * (q.d - D) / 2; o.z += Math.cos(o.r) * (q.d - D) / 2; } }
    if (b.dataset.color) o.color = b.dataset.color;
    if (a === 'rot') o.r = (Math.round(o.r / (Math.PI / 2)) * Math.PI / 2 - Math.PI / 2) % (Math.PI * 2); if (a === 'bit') o.r = (o.r - Math.PI / 12) % (Math.PI * 2); if (a === 'up') o.y += .1; if (a === 'down') o.y -= .1;
    if (a === 'less' || a === 'more') { const old = o.w, L = V.wallLen(st, o.wall), u = o.u; o.w = clamp(Math.round((o.w + (a === 'more' ? .1 : -.1)) * 100) / 100, .6, Math.min(4, L - .2)); o.u = clamp(o.u, -L / 2 + o.w / 2 + .05, L / 2 - o.w / 2 - .05); if (clash(o)) { o.w = old; o.u = u; } }
    if (a === 'dup') { const c = { ...clone(o), id: uid() }, p = size(c); if (K(c).place === 'wall') { c.u += p.w + .06; settle(c); if (problems(c).length && !autoPlace(c)) return toast(t('noSpace')); } else { const c1 = Math.cos(c.r), s1 = Math.sin(c.r), D = p.w + .03; let ok = false; for (const s of [1, -1]) { const x = o.x + c1 * D * s, z = o.z - s1 * D * s; c.x = x; c.z = z; settle(c); if (Math.hypot(c.x - x, c.z - z) < .02 && !problems(c).length) { ok = true; break; } } if (!ok) autoPlace(c); } st.items.push(c); sel = { type: 'item', id: c.id }; }
    if (a === 'del') { if (isO) { st.openings = st.openings.filter(q => q !== o); st.items = st.items.filter(i => i.win !== o.id); } else st.items = st.items.filter(q => q !== o); sel = null; }
    if (sel && !isO) settle(picked()); draw3d(isO); commit(); bar();
  });
  on('#panel', 'click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.add) { if (!dragged) addItem(d.add); } else if (b.id === 'furnish') furnishBox(); else if (b.id === 'showroom') startShow(false); else if (d.rep) reportBox(d.rep); else if (b.id === 'unhide') { hidden = []; save('hidden', hidden); loadShops().catch(() => {}); } else if (d.req) requestBox(d.req); else if (b.id === 'share') shareRoom(); else if (d.group) { group = d.group; itemsTab(); } else if (d.open) addOpening(d.open); else if (d.wall) { st.wall = d.wall; draw3d(true); commit(); } else if (d.floor) { st.floor = d.floor; draw3d(true); commit(); }
    else if (d.room) open(d.room); else if (b.id === 'newroom') startBox(false); else if (b.id === 'delroom') { const old = cur, r = st; delete rooms[old]; gone[old] = Date.now(); save('gone', gone); syncSoon(); open(Object.keys(rooms)[0]); toast(t('deleteRoom') + ': ' + (r.name || t('myRoom'))); }
    else if (b.id === 'copy') copy(listText()).then(ok => { if (!ok) { const a = $('#plain'); a.hidden = false; a.value = listText(); a.select(); toast(t('copyFail')); } }); else if (b.id === 'pic') savePic();
  });
  on('#panel', 'input', e => { const i = e.target; if (i.id === 'q') { query = i.value; grid(); } if (i.id === 'wallpick') { st.wall = i.value; draw3d(true); } });
  on('#panel', 'change', e => {
    const i = e.target; if (i.id === 'shopsel') { from = i.value; set.from = from; save('settings', set); useShops(); return; } if (i.dataset.size) { const s = readSize('r'); if (s) { resizeRoom(...s); commit(); } else { toast(t('sizeErr')); roomTab(); } }
    if (i.id === 'wallpick') commit(); if (i.id === 'r-name') { st.name = i.value.trim().slice(0, 40); commit(); } if (i.id === 'budget') { const v = num(i.value); st.budget = v > 0 ? Math.round(set.cur === 'USD' ? v * set.rate : v) : 0; commit(); }
    if (i.id === 'extras') { set.extras = i.checked; save('settings', set); render(); } if (i.id === 'rate') { const v = num(i.value); if (v > 100 && v < 100000) set.rate = v; save('settings', set); render(); }
  });
  wireHome(on); wireShop(on); wireMake(on); wireWalk(); wireDrag(); wireBoxes(on);
  addEventListener('keydown', e => { if (e.target.matches('input,textarea,select') || document.querySelector('dialog[open]')) return; if (walkKey(e, true)) return; const z = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z'; if (z) { e.preventDefault(); e.shiftKey ? step(redoS, undoS) : step(undoS, redoS); } else if (sel && ['Delete', 'Backspace'].includes(e.key)) $('#bar [data-act=del]')?.click(); else if (sel && e.key.toLowerCase() === 'r') $('#bar [data-act=rot]')?.click(); else if (e.key === 'Escape') select(null); });
}
// ---------- home ----------
const atHome = () => document.body.classList.contains('home'), leaveHome = () => { document.body.classList.remove('home', 'enter'); V.look2(false); };
const plan = r => { // the room from above, drawn from its real sizes
  const m = .3, W = r.w + 2 * m, L = r.l + 2 * m, f = n => +n.toFixed(2), of = i => P(i.sku) || r.kept?.[i.sku], P2 = r.items.map(i => [i, of(i)]).filter(([, p]) => p && ['floor', 'flat'].includes(KINDS[p.kind].place)).sort((a, b) => (KINDS[b[1].kind].place === 'flat') - (KINDS[a[1].kind].place === 'flat'));
  return `<svg viewBox="${f(-W / 2)} ${f(-L / 2)} ${f(W)} ${f(L)}" aria-hidden="true"><rect x="${f(-r.w / 2)}" y="${f(-r.l / 2)}" width="${f(r.w)}" height="${f(r.l)}" fill="#e9dccb" stroke="${esc(r.wall)}" stroke-width=".3"/><rect x="${f(-r.w / 2 - .15)}" y="${f(-r.l / 2 - .15)}" width="${f(r.w + .3)}" height="${f(r.l + .3)}" fill="none" stroke="#7a6a64" stroke-width=".05"/>${r.openings.map(o => { const [x, z] = V.onWall(r, o.wall, o.u), side = o.wall % 2; return `<rect x="${f(x - (side ? .15 : o.w / 2))}" y="${f(z - (side ? o.w / 2 : .15))}" width="${f(side ? .3 : o.w)}" height="${f(side ? o.w : .3)}" fill="${o.type === 'door' ? '#e9dccb' : '#a9cfe0'}"/>`; }).join('')}${P2.map(([i, p]) => `<rect x="${f(-p.w / 2)}" y="${f(-p.d / 2)}" width="${f(p.w)}" height="${f(p.d)}" rx=".08" transform="translate(${f(i.x)} ${f(i.z)}) rotate(${f(-i.r * 180 / Math.PI)})" fill="${esc(swatch(i.color))}" stroke="#2a141866" stroke-width=".03"/>`).join('')}</svg>`;
};
const costOf = r => { const s = st; st = r; const v = bill().total; st = s; return v; };
let pg = 'home', seen1 = null, pq = '', pgroup = 'all'; // which page is open
const phone = matchMedia('(max-width:760px)'), siteOf = () => N.inApp ? N.SITE : '', calm = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
const pcard = p => `<button class="pcard" data-see="${esc(p.sku)}"><img alt="" loading="lazy" ${p.photo ? `src="${esc(p.photo)}"` : pics[picKey(p)] ? `src="${pics[picKey(p)]}"` : ''} data-pic="${p.photo ? '' : esc(picKey(p))}"><b>${esc(nameOf(p))}</b>${p.sn ? `<span class="from">${esc(p.sn)}</span>` : ''}<span class="price">${fmt(p.price)}${p.ex ? ` <i>${t('exTag')}</i>` : ''}</span></button>`;
const shopRows = () => shops.map(s => Pg.row(`data-hshop="${esc(s.id)}"`, esc(s.name), [esc(s.city), t('nItems', { n: s.products.length })].filter(Boolean).join(' · '), 'shops')).join('');
const onSale = () => shop.products.filter(p => p.on);
function pgrid() { const q = pq.trim().toLowerCase(); $('#p-grid').innerHTML = onSale().filter(p => (pgroup === 'all' || p.group === pgroup) && (!q || (p.name.en + ' ' + p.name.ckb + ' ' + nameOf(p) + ' ' + (p.sn || '')).toLowerCase().includes(q))).map(pcard).join('') || `<p class="mute">${t('noItems')}</p>`; }
// a still picture of the room for the home page and the way in, taken again only when the room changed
let shots1 = {}; function shot(w, h) { const k = [w, h, cur, mark, V.isNight(), getComputedStyle($('#stage')).backgroundColor].join('|'); if (shots1.k !== k) { const r = $('#stage').getBoundingClientRect(); V.fit(w, h, 26); shots1 = { k, u: V.picture(10) }; if (r.width > 2 && r.height > 2) V.fit(r.width, r.height); } return shots1.u; }
let shotT; function shotSoon() { clearTimeout(shotT); if (phone.matches) shotT = setTimeout(() => { if (atHome() && pg === 'home' && !show && !intro) { const u = shot(358, 230), i = $('.hero img'); if (i && i.src !== u) i.src = u; } }, 380); }
function page() {
  const H = $('#home'), keep = $('#home .plans')?.scrollLeft || 0, keep2 = $('#home .strip')?.scrollLeft || 0, top = H.scrollTop; if (!person() && ['mine', 'acc'].includes(pg)) pg = 'me'; if (pg === 'item' && !P(seen1)) pg = 'shops';
  if (pg === 'acc' && H.dataset.pg === 'acc' && H.dataset.lang === lang) return; H.dataset.pg = pg; H.dataset.lang = lang; // keep what is being typed
  if (pg === 'home') { const good = onSale(), pick = [...new Map(good.map(p => [p.kind, p])).values()].slice(0, 12); H.innerHTML = Pg.home({ me: person(), name: st.name || t('myRoom'), size: `${st.w} × ${st.l} m`, total: fmt(bill().total), shot: shots1.u, plans: Object.entries(rooms).map(([id, r]) => `<button class="plan" data-hroom="${esc(id)}" aria-pressed="${id === cur}">${plan(r)}<b>${esc(r.name || t('myRoom'))}</b><span><bdi dir="ltr">${r.w} × ${r.l} m</bdi></span><span><bdi>${fmt(costOf(r))}</bdi></span></button>`).join(''), items: pick.map(pcard).join(''), shops: shopRows() }); $('#home .plans').scrollLeft = keep; $('#home .strip').scrollLeft = keep2; shotSoon(); }
  if (pg === 'shops') { const typing = document.activeElement?.id === 'p-q'; if (typing) return pgrid(); H.innerHTML = Pg.shopsPage({ shops: shopRows(), query: pq, chips: ['all', ...GROUPS].map(g => `<button data-pgroup="${g}" aria-pressed="${g === pgroup}">${t(g)}</button>`).join('') }); pgrid(); }
  if (pg === 'item') { const p = P(seen1); H.innerHTML = Pg.itemPage({ img: `<img alt="" ${p.photo ? `src="${esc(p.photo)}"` : pics[picKey(p)] ? `src="${pics[picKey(p)]}"` : ''} data-pic="${p.photo ? '' : esc(picKey(p))}">`, name: esc(nameOf(p)), shop: p.sn && esc(p.sn), size: `${cm(p.w)} × ${cm(p.d)} × ${cm(p.h)} cm`, price: fmt(p.price), ex: p.ex, sku: esc(p.sku), rep: !!p.s }); }
  if (pg === 'me') { H.innerHTML = Pg.mePage({ me: person(), rooms: Object.values(rooms).filter(r => !r.demo).length, site: siteOf() }); syncNote(); }
  if (pg === 'set') H.innerHTML = Pg.setPage({ set, hidden: hidden.length });
  if (pg === 'acc') H.innerHTML = Pg.accPage(me);
  if (pg === 'mine') H.innerHTML = Pg.minePage(!asked ? `<p class="mute">${t('wait')}</p>` : asked.length ? `<ul class="orders">${asked.map(o => `<li><div class="sumrow"><b>${esc(o.shop)}</b><b>${fmt(Number(o.total) || 0)}</b></div><p class="mute"><bdi>${esc(when(Number(o.at)))}</bdi>. ${t(o.done ? 'reqDone' : 'reqWait')}</p><p>${(o.lines || []).map(l => `${Number(l.n)} × ${esc(l.name?.[lang === 'en' ? 'en' : 'ckb'] || l.name?.en || l.name?.ckb || '')}`).join('<br>')}</p>${phoneOf(o.phone) ? `<p><a href="tel:+${phoneOf(o.phone)}" dir="ltr">+${phoneOf(o.phone)}</a></p>` : ''}</li>`).join('')}</ul>` : `<p class="mute">${t('noReq')}</p>`);
  H.scrollTop = top;
}
let asked = null;
function goHome(to) {
  if (show || intro) return; pg = typeof to === 'string' ? to : 'home'; const was = atHome(); select(null); goal = null; document.body.classList.remove('walk', 'min'); document.body.classList.add('home'); if (!was) { V.setMode('3d'); $('#hint').dataset.t = 'hint3d'; } if (pg === 'mine') { asked = null; N.my('GET', 'myorders').then(L => { asked = L; }).catch(e => { asked = []; toast(say(e)); }).finally(() => { if (atHome() && pg === 'mine') page(); }); }
  render(); $('#home').scrollTop = 0; if (!calm() && !document.body.classList.contains('enter')) $('#home').animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 190, easing: 'ease-out' }); if (!was) refit(() => { if (!phone.matches && atHome()) V.look2(true); });
}
const refit = f => requestAnimationFrame(() => requestAnimationFrame(() => { V.frame(true); f?.(); })); // after the layout has its new size
function openRoom() { leaveHome(); tab = 'items'; render(); refit(); }
const go = to => to === 'room' ? atHome() && openRoom() : goHome(to);
function back() { // the Android back button. False: nothing to go back to
  if (!$('#auth').hidden) { if (authAt === 'hi') return false; if (authTo) authEnd(); else authPage('hi'); return true; } if (show) { endShow(); return true; } if (document.body.classList.contains('walk')) { $('[data-mode="3d"]').click(); return true; } if (sel) { select(null); return true; } if (intro) { if (introAt) step1(introAt - 1); return !!introAt; }
  if (!atHome()) { goHome(); return true; } if (pg !== 'home') { goHome({ mine: 'me', acc: 'me', item: 'shops' }[pg] || 'home'); return true; } return false;
}
function setLook() { if (set.theme) document.documentElement.dataset.theme = set.theme; else delete document.documentElement.dataset.theme; }
function wireHome(on) {
  on('#tabs', 'click', e => { const b = e.target.closest('button'); if (b) go(b.dataset.go); }); on('#stage', 'click', () => { if (atHome()) openRoom(); });
  on('#home', 'click', async e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset; if (d.go) return go(d.go);
    if (d.hroom) { if (d.hroom === cur) return openRoom(); open(d.hroom); if (phone.matches) $('#home').scrollTo({ top: 0, behavior: calm() ? 'auto' : 'smooth' }); else V.look2(true); } else if (b.id === 'h-add' || 'new' in d) startBox(false); else if (b.id === 'h-open' || 'open3d' in d) openRoom(); else if (b.id === 'h-furnish') { openRoom(); furnishBox(); } else if (b.id === 'h-in') { openRoom(); $('[data-mode=inside]').click(); } else if (b.id === 'h-walk') startShow(false); else if (b.id === 'h-shop') openShop();
    else if (d.hshop) { from = d.hshop; set.from = from; save('settings', set); useShops(); openRoom(); } else if (d.see) { seen1 = d.see; goHome('item'); } else if (d.put) { openRoom(); addItem(d.put); } else if (d.rep) reportBox(d.rep); else if (d.pgroup) { pgroup = d.pgroup; document.querySelectorAll('[data-pgroup]').forEach(x => x.setAttribute('aria-pressed', x === b)); pgrid(); }
    else if (d.set) { set[d.set] = d.v; if (d.set === 'lang') setLang(d.v); if (d.set === 'theme') setLook(); save('settings', set); render(); $(`#home [data-set=${d.set}][data-v="${d.v}"]`)?.focus({ preventScroll: true }); } else if (b.id === 'p-unhide') { hidden = []; save('hidden', hidden); render(); loadShops().catch(() => {}); }
    else if (d.auth) authPage(d.auth, 'me'); else if (b.id === 'p-out') { b.disabled = true; await logOut(); b.disabled = false; } else if ('eye' in d) eye(b);
  });
  on('#home', 'input', e => { if (e.target.id === 'p-q') { pq = e.target.value; pgrid(); } });
  on('#home', 'change', e => { const i = e.target; if (i.id === 'p-extras') { set.extras = i.checked; save('settings', set); } if (i.id === 'p-rate') { const v = num(i.value); if (v > 100 && v < 100000) set.rate = v; i.value = set.rate; save('settings', set); } });
  on('#home', 'submit', async e => { // name, password, delete account
    e.preventDefault(); const f = e.target, err = f.querySelector('.err'), b = f.querySelector('.btn'); err.textContent = ''; b.disabled = true;
    try { if (f.id === 'f-name') { me.name = (await N.my('POST', 'me', { name: $('#a-name').value })).name; save('me', me); toast(t('saveIt') + ' ✓'); goHome('me'); } if (f.id === 'f-pass') { if ($('#a-new').value.length < 8) throw new Error(t('m_need')); await N.my('POST', 'mepass', { old: $('#a-old').value, password: $('#a-new').value }); f.reset(); goHome('me'); toast(t('passDone')); }
    if (f.id === 'f-del') { clearTimeout(syncT); await N.closeMe($('#a-del').value); me = null; save('me', null); save('owner', null); known = {}; goHome('me'); toast(t('delDone')); } } catch (x) { if (N.isMe()) err.textContent = say(x); else goHome('me'); } finally { b.disabled = false; }
  });
  on('#auth', 'click', e => { const b = e.target.closest('button'); if (!b) return; const a = b.dataset.auth; if ('eye' in b.dataset) eye(b); else if (a === 'skip') authEnd(); else if (a === 'back') { if (authTo) authEnd(); else authPage('hi', authTo); } else if (a) authPage(a, authTo); });
  on('#auth', 'submit', e => { e.preventDefault(); enterMe(e.target); });
  on('#intro', 'click', e => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.lang) { set.lang = b.dataset.lang; setLang(set.lang); save('settings', set); return step1(1); } if (b.dataset.skip !== undefined || introAt === 3) return endIntro(); step1(introAt + 1); });
}

// ---------- the customer's account: rooms are kept on the phone and copied to the server ----------
let me = load('me', null), gone = load('gone', {}), known = {}, syncT, syncing = null, synced = null, authAt = 'hi', authTo = null; const person = () => N.isMe() && me;
const eye = b => { const i = b.previousElementSibling, on = i.type === 'password'; i.type = on ? 'text' : 'password'; b.textContent = t(on ? 'peekHide' : 'peekShow'); };
function syncNote() { const e = $('#synced'); if (e) e.textContent = synced === null ? '' : t(synced ? 'syncOk' : 'syncNo'); }
function syncSoon() { if (!N.isMe()) return; clearTimeout(syncT); syncT = setTimeout(() => sync().catch(() => {}), 2500); }
async function sync() { if (!person()) return; while (syncing) await syncing.catch(() => {}); syncing = sync1(); try { await syncing; synced = true; } catch (e) { synced = false; throw e; } finally { syncing = null; syncNote(); } }
async function sync1() {
  if (!N.online && !await N.connect()) throw new TypeError('offline'); const who = me.id, mineOnly = Object.entries(rooms).filter(([, r]) => !r.demo); for (const [, r] of mineOnly) r.at ??= Date.now();
  const lean = r => { const c = clone(r); for (const p of Object.values(c.kept || {})) if (!['rug', 'picture'].includes(p.kind)) delete p.photo; return c; }, out = Object.fromEntries(mineOnly.filter(([k, r]) => known[k] !== r.at).map(([k, r]) => [k, lean(r)]));
  const j = await N.my('POST', 'save', { rooms: out, gone, have: Object.fromEntries(mineOnly.map(([k, r]) => [k, r.at])) }); if (me?.id !== who) return; for (const k in out) known[k] = out[k].at; let redraw = false, list = false;
  for (const [k, x] of Object.entries(j.rooms)) if (!(rooms[k]?.at >= x.at) && !(gone[k] >= x.at)) { const r = cleanRoom(x); if (!r) continue; r.at = x.at; rooms[k] = r; known[k] = x.at; list = true; if (k === cur) redraw = true; }
  for (const [k, at] of Object.entries(j.gone)) { if (rooms[k] && rooms[k].at <= at) { delete rooms[k]; list = true; } gone[k] = Math.max(gone[k] || 0, at); }
  if (list) { if (Object.values(rooms).some(r => !r.demo)) for (const k in rooms) if (rooms[k].demo) delete rooms[k]; if (!Object.keys(rooms).length) demoRoom(); if (!show && !intro) { if (!rooms[cur]) { cur = Object.keys(rooms)[0]; redraw = true; } if (redraw) open(cur); else { save('rooms', rooms); render(); } } else if (!rooms[cur]) rooms[cur] = stash?.st || st; }
  save('gone', gone);
}
function demoRoom() { const r = furnished(4, 3, 2.8); r.demo = 1; cur = uid(); rooms = { [cur]: r }; }
let archPic; const behind = v => document.querySelectorAll('body>header,#stage,#home,#side,#tabs').forEach(e => { e.inert = v; });
function authPage(step, to = null) { // to: the page to go back to. Nothing: this is the first start
  authAt = step; authTo = to; const A = $('#auth'), was = !A.hidden; A.hidden = false; A.className = step === 'hi' ? '' : 'form1'; if (!was) archPic = shot(320, 400); A.innerHTML = Pg.auth(step, archPic, siteOf()); behind(true);
  if (!calm()) A.querySelector('.in').animate([{ opacity: 0, transform: was ? 'translateX(16px)' : 'translateY(24px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.16,1,.3,1)' }); A.scrollTop = 0; A.querySelector('h1').focus({ preventScroll: true });
}
function authEnd() { save('auth', 1); $('#auth').hidden = true; $('#auth').innerHTML = ''; behind(false); if (authTo) return goHome(authTo); if (Object.values(rooms).some(r => !r.demo)) { save('seen', 1); return goHome(); } startBox(true); }
async function enterMe(f) {
  const make = authAt === 'new', err = f.querySelector('.err'), b = f.querySelector('.btn.main'), was = b.textContent, no = m => { err.textContent = m; }, ph = phoneOf($('#m-phone').value), password = $('#m-pass').value, name = make && $('#m-name').value.trim(); no('');
  if (make && (!name || password.length < 8)) return no(t('m_need')); if (!ph) return no(t('e_phone')); b.disabled = true; b.textContent = t('wait');
  try { if (!N.online && !await N.connect()) throw new TypeError('offline'); me = await N.enter(make ? 'signup' : 'signin', make ? { name, phone: ph, password } : { phone: ph, password }); save('me', me); const old = load('owner', null); if (old && old !== me.id) { gone = {}; demoRoom(); open(cur); } save('owner', me.id); known = {}; await sync().catch(() => {}); authEnd(); } catch (x) { no(say(x)); } finally { b.disabled = false; b.textContent = was; }
}
async function logOut() { // the rooms leave this phone only after they are safe in the account
  try { clearTimeout(syncT); await sync(); } catch (x) { if (N.isMe()) return toast(t('syncNo')); } await N.signout(); me = null; save('me', null); save('owner', null); gone = {}; save('gone', gone); known = {}; synced = null; demoRoom(); open(cur); goHome('me');
}

// ---------- first steps: the real 3D room shows what the app does ----------
let intro = false, introAt = 0, introT;
function step1(n) {
  clearTimeout(introT); introAt = n; document.documentElement.lang = lang; document.documentElement.dir = t('dir'); const bars = `<div class="steps" aria-hidden="true">${[1, 2, 3].map(i => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</div>`;
  $('#intro').innerHTML = n ? `${bars}<h2 tabindex="-1">${t('i' + n)}</h2><p>${t(`i${n}t`)}</p>${n === 2 ? '<p class="sumup" aria-hidden="true"></p>' : ''}<div class="acts"><button class="btn main">${t(n === 3 ? 'makeMine' : 'next')}</button>${n < 3 ? `<button class="btn quiet" data-skip>${t('skip')}</button>` : ''}</div>`
    : `<h2 tabindex="-1" lang="ckb" dir="rtl">زمانەکەت هەڵبژێرە</h2><p><span lang="ar" dir="rtl">اختر لغتك</span> · <span lang="en">Choose your language</span></p><div class="langs">${['ckb', 'ar', 'en'].map(l => `<button class="btn ${l === lang ? 'main' : ''}" lang="${l}" data-lang="${l}">${LANGS[l]}</button>`).join('')}</div>`;
  if (n) $('#intro h2').focus({ preventScroll: true }); V.look2(false);
  if (n < 2) { st = blank(4, 3, 2.8); V.setMode('3d'); draw3d(true, true); V.look2(n === 1); }
  if (n === 2) { const full = furnished(4, 3, 2.8), L = full.items; st = { ...full, items: [] }; V.setMode('3d'); draw3d(true, true); const put = () => { const i = L.shift(); if (i) { st.items.push(i); draw3d(); V.dropIn(i.id); } const e = $('#intro .sumup'); if (e) e.textContent = fmt(bill().total); if (L.length) introT = setTimeout(put, 300); else introT = setTimeout(() => V.look2(true), 500); }; put(); }
  if (n === 3) { st = furnished(4, 3, 2.8); draw3d(true); V.setMode('inside', [-1.55, 1.1, -.85]); V.look2(true); }
}
function startIntro() { intro = true; document.body.classList.add('intro'); step1(0); }
function endIntro() { clearTimeout(introT); intro = false; V.look2(false); save('intro', 1); document.body.classList.remove('intro', 'enter'); V.setMode('3d'); open(cur); if (load('auth', 0)) startBox(true); else authPage('hi'); }

// ---------- reporting an item ----------
function reportBox(sku) { const p = P(sku), s = shops.find(q => q.id === p?.s); if (!s) return; $('#auto').querySelector('.in').innerHTML = `<h2>${t('repT')}</h2><p class="mute">${esc(nameOf(p))}, ${esc(s.name)}</p><div class="chips wrap" id="a-kind">${['photo', 'scam', 'bad', 'other'].map((k, n) => `<button type="button" data-set="${k}" aria-pressed="${!n}">${t('r_' + k)}</button>`).join('')}</div><label>${t('note')}<textarea id="q-note" rows="2" maxlength="300"></textarea></label><p id="q-err" role="alert"></p><div class="acts"><button class="btn main" type="button" data-report="${esc(sku)}" data-shop="${esc(s.id)}">${t('repSend')}</button><button class="btn" type="button" data-hide="${esc(s.id)}">${esc(t('hideShop', { s: s.name }))}</button><button class="btn" data-x type="button">${t('close')}</button></div>`; $('#auto').showModal(); }

// ---------- splash ----------
async function openDoor() { // the door in the logo opens and its light fills the screen
  const s = $('#splash'); if (!s) { document.body.classList.add('enter'); return; } s.dataset.go = 1; const still = matchMedia('(prefers-reduced-motion:reduce)').matches, fast = s.classList.contains('fast') || still; let skip; const tapped = new Promise(r => { skip = r; }); s.addEventListener('click', () => skip(true));
  const run = (e, k, o) => e.animate(k, { fill: 'forwards', ...o }).finished; await Promise.race([tapped, Promise.all(s.getAnimations({ subtree: true }).map(a => a.finished)).catch(() => {}).then(() => new Promise(r => setTimeout(r, fast ? 0 : 250)))]);
  if (!fast) { await Promise.race([tapped, run(s.querySelector('.leaf'), { transform: 'rotateY(-108deg)' }, { duration: 420, easing: 'cubic-bezier(.5,0,.2,1)' })]); const f = s.querySelector('.flood'), k = 22.5 / f.offsetWidth; s.querySelector('p').animate({ opacity: 0 }, { duration: 200, fill: 'forwards' }); await Promise.race([tapped, run(f, [{ transform: `scale(${k})`, opacity: 1 }, { transform: 'scale(1)', opacity: 1 }], { duration: 560, easing: 'cubic-bezier(.7,0,.3,1)' })]); }
  document.body.classList.add('enter'); await run(s, { opacity: 0 }, { duration: still ? 1 : 260 }); s.remove();
}

// ---------- start ----------
setLang(set.lang); setLook();
try { V.init($('#view')); } catch (e) { $('#loading').textContent = t('noGl'); $('#splash')?.remove(); throw e; }
const stage = () => V.setStage(getComputedStyle($('#stage')).backgroundColor); stage(); new MutationObserver(stage).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); matchMedia('(prefers-color-scheme: dark)').addEventListener('change', stage);
rooms = load('rooms', null); cur = load('current', null); const first = !load('seen', 0);
if (!rooms || !Object.keys(rooms).length) demoRoom(); if (!rooms[cur]) cur = Object.keys(rooms)[0];
M.onModel(id => { if (st?.items.some(i => size(i).model === id)) draw3d(); }); V.onFrame.f = () => { labels(); tags(); }; pointers(); wire(); open(cur); $('#loading').remove(); thumbs(); { const link = new URLSearchParams(location.search).get('room'); if (!link) { if (!first) goHome(); else if (!load('intro', 0)) startIntro(); else if (!load('auth', 0)) authPage('hi'); } openDoor().then(() => { if (!link && first && !intro && $('#auth').hidden) startBox(true); }); } goOnline();
window.app = { V, goHome, go, back, sync, get me() { return person(); }, get rooms() { return rooms; }, get page() { return pg; }, atHome, phoneOf, get show() { return show; }, get bag() { return bag; }, furnish, startShow, endShow, freeAt, useShops, get st() { return st; }, get sel() { return sel; }, addItem, problems, bill, listText, select, open, size };
