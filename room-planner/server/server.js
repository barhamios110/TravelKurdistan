// Malakam server: serves the app, keeps shop catalogues, shared rooms and customer requests.
// No packages needed. Start:  INVITE_CODE=choose-a-secret node server/server.js
import http from 'node:http';
import { promises as fs, createReadStream, mkdirSync } from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { make3d } from './make3d.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), DATA = path.resolve(process.env.DATA_DIR || path.join(ROOT, 'server', 'data'));
const PORT = process.env.PORT || 8080, INVITE = process.env.INVITE_CODE || '', ADMIN = process.env.ADMIN_CODE || '', TRUST = process.env.TRUST_PROXY === '1';
for (const d of ['shops', 'orders', 'rooms', 'stats', 'reports', 'users', 'saves']) mkdirSync(path.join(DATA, d), { recursive: true });
const OPEN = ['index.html', 'privacy.html', 'admin.html', 'js', 'assets', 'vendor']; // the only things visitors can download
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', webp: 'image/webp', woff2: 'font/woff2', txt: 'text/plain; charset=utf-8', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', webmanifest: 'application/manifest+json' };
const ID = /^[a-z0-9]{6,24}$/, rid = (n = 10) => { const a = 'abcdefghijkmnpqrstuvwxyz23456789'; return [...crypto.randomBytes(n)].map(b => a[b % a.length]).join(''); };
const file = (k, id) => path.join(DATA, k, id + '.json');
const read = async (k, id) => { if (!ID.test(id)) return null; try { return JSON.parse(await fs.readFile(file(k, id), 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };
const write = async (k, id, v) => { const f = file(k, id), tmp = `${f}.${rid(6)}.tmp`; await fs.writeFile(tmp, JSON.stringify(v), { mode: 0o600 }); await fs.rename(tmp, f); };
const all = async k => (await Promise.all((await fs.readdir(path.join(DATA, k))).filter(f => f.endsWith('.json')).map(f => read(k, f.slice(0, -5))))).filter(Boolean);
// one change at a time per shop, so two saves cannot overwrite each other
const locks = new Map(); const locked = (k, f) => { const p = (locks.get(k) || Promise.resolve()).catch(() => {}).then(f); locks.set(k, p); return p.finally(() => { if (locks.get(k) === p) locks.delete(k); }); };

class Bad extends Error { constructor(code, msg) { super(msg); this.code = code; } }
const str = (v, n) => String(v ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
const scrypt = (p, salt) => new Promise((ok, no) => crypto.scrypt(p, salt, 32, (e, k) => e ? no(e) : ok(k)));
const sha = t => crypto.createHash('sha256').update(t).digest('hex');
const same = (a, b) => { const x = Buffer.from(sha(a)), y = Buffer.from(sha(b)); return crypto.timingSafeEqual(x, y); };
const hits = new Map(); setInterval(() => hits.clear(), 10 * 60e3).unref();
const limit = (req, what, max) => { const ip = TRUST ? String(req.headers['x-forwarded-for'] || '').split(',').pop().trim() : req.socket.remoteAddress, k = what + ip, n = (hits.get(k) || 0) + 1; hits.set(k, n); if (n > max) throw new Bad(429, 'too many tries, wait 10 minutes'); };
async function body(req, max) { if (!/^application\/json/.test(req.headers['content-type'] || '')) throw new Bad(415, 'json only'); let n = 0; const b = []; for await (const c of req) { n += c.length; if (n > max) throw new Bad(413, 'too large'); b.push(c); } try { const j = JSON.parse(Buffer.concat(b)); if (!j || typeof j !== 'object') throw 0; return j; } catch { throw new Bad(400, 'bad json'); } }
async function session(shop) { const t = rid(40); shop.tokens = (shop.tokens || []).filter(x => x.until > Date.now()).slice(-9); shop.tokens.push({ h: sha(t), until: Date.now() + 30 * 864e5 }); await write('shops', shop.id, shop); return { token: `${shop.id}.${t}`, id: shop.id }; }
async function auth(req) { const [id, t] = String(req.headers.authorization || '').replace(/^Bearer /, '').split('.'), s = id && t && await read('shops', id); if (!s || !(s.tokens || []).some(x => x.h === sha(t) && x.until > Date.now())) throw new Bad(401, 'please log in'); return s; }

// ---------- customers: a phone number and a password. Their rooms are kept in 'saves' ----------
const phoneNo = v => { let d = String(v ?? '').replace(/\D/g, '').replace(/^00/, '').replace(/^9640/, '964'); if (/^07/.test(d)) d = '964' + d.slice(1); else if (/^7\d{9}$/.test(d)) d = '964' + d; return (/^9647/.test(d) ? d.length === 13 : d.length >= 8 && d.length <= 15) ? d : ''; };
const userId = phone => sha('malakam-customer:' + phone).slice(0, 24), okPass = p => typeof p === 'string' && p.length >= 8 && p.length <= 200, isPass = async (p, u) => crypto.timingSafeEqual(await scrypt(String(p || '').slice(0, 200), u ? u.salt : 'none'), Buffer.from(u ? u.pass : '00'.repeat(32), 'hex'));
const newPass = async (u, p) => { u.salt = rid(20); u.pass = (await scrypt(p, u.salt)).toString('hex'); };
async function userSession(u) { const k = rid(40); u.tokens = (u.tokens || []).filter(x => x.until > Date.now()).slice(-9); u.tokens.push({ h: sha(k), until: Date.now() + 180 * 864e5 }); await write('users', u.id, u); return { token: `${u.id}.${k}`, id: u.id, name: u.name, phone: u.phone }; }
async function customer(req, must = true) { const [id, k] = String(req.headers.authorization || '').replace(/^Bearer /, '').split('.'), u = id && k && await read('users', id); if (u && (u.tokens || []).some(x => x.h === sha(k) && x.until > Date.now())) return u; if (must) throw new Bad(401, 'please log in'); return null; }
const tries = (id, add) => { const k = 'try' + id, n = hits.get(k) || 0; if (n >= 12) throw new Bad(429, 'too many tries, wait 10 minutes'); if (add) hits.set(k, n + 1); };
const still = async id => { const u = await read('users', id); if (!u) throw new Bad(401, 'please log in'); return u; };

function product(p, id) {
  const n = Number, ok = p && /^[a-z]{2,12}$/.test(p.kind) && ['w', 'd', 'h'].every(k => n(p[k]) >= .005 && n(p[k]) <= 6) && n(p.price) >= 0 && n(p.price) < 1e10; if (!ok) return null;
  const sku = str(p.sku, 60).replace(/[^\w-]/g, ''), photo = typeof p.photo === 'string' && p.photo.length < 150000 && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(p.photo) ? p.photo : undefined;
  return { sku: sku.startsWith(id + '-') ? sku : `${id}-${sku || rid(6)}`, kind: p.kind, group: str(p.group, 12), name: { en: str(p.name?.en, 60), ckb: str(p.name?.ckb, 60) }, w: n(p.w), d: n(p.d), h: n(p.h), price: Math.round(n(p.price)), colors: (Array.isArray(p.colors) ? p.colors : []).filter(c => typeof c === 'string' && /^(#[0-9a-f]{6}|[a-z]{2,12})$/i.test(c)).slice(0, 12), on: p.on === true, ex: p.ex === true, photo, ...(typeof p.model === 'string' && /^[a-z0-9]{12}$/.test(p.model) ? { model: p.model, turn: [1, 2, 3].includes(p.turn) ? p.turn : 0 } : {}) };
}
const pub = s => ({ id: s.id, name: s.name, city: s.city, phone: s.phone, products: s.off ? [] : s.products.filter(p => p.on && !p.ex && !s.banned?.includes(p.sku)) });
const boss = req => { const c = String(req.headers.authorization || '').replace(/^Admin /, ''); if (!ADMIN || !same(c, ADMIN)) { limit(req, 'admin', 10); throw new Bad(403, 'wrong admin code'); } }; // the owner of Malakam

const M = make3d({ DATA, read, write, all, rid, locked, Bad });
// how often customers put each item in a room, counted per day. No customer details are kept
let tally = {}; const day = (t = Date.now()) => new Date(t).toISOString().slice(0, 10);
async function flush() { const T = tally; tally = {}; for (const id in T) await locked('st' + id, async () => { const f = await read('stats', id) || { days: {} }, d = f.days[day()] ??= {}; for (const k in T[id]) d[k] = (d[k] || 0) + T[id][k]; for (const k of Object.keys(f.days)) if (k < day(Date.now() - 60 * 864e5)) delete f.days[k]; await write('stats', id, f); }); }
setInterval(() => flush().catch(console.error), 15e3).unref(); for (const s of ['SIGTERM', 'SIGINT']) process.once(s, () => flush().catch(() => {}).finally(() => process.exit(0)));
const raw = async (req, max) => { if (!/^model\/gltf-binary/.test(req.headers['content-type'] || '')) throw new Bad(415, 'GLB files only'); let n = 0; const b = []; for await (const c of req) { n += c.length; if (n > max) throw new Bad(413, 'the 3D file is too large, 25 MB at most'); b.push(c); } return Buffer.concat(b); };

const API = {
  'POST seen': async req => { limit(req, 'seen', 300); const b = await body(req, 500), s = ID.test(String(b.shop)) && await read('shops', b.shop); if (s && pub(s).products.some(p => p.sku === b.sku)) { const c = tally[s.id] ??= Object.create(null); c[b.sku] = (c[b.sku] || 0) + 1; } return { ok: true }; },
  'GET stats': async req => { const s = await auth(req); await flush(); const f = await read('stats', s.id), from = day(Date.now() - 29 * 864e5), n = {}; for (const [d, L] of Object.entries(f?.days || {})) if (d >= from) for (const k in L) n[k] = (n[k] || 0) + L[k]; return { adds: Object.values(n).reduce((a, b) => a + b, 0), top: Object.entries(n).sort((a, b) => b[1] - a[1]).slice(0, 5) }; },
  'GET models': async req => M.list((await auth(req)).id),
  'POST models': async req => { limit(req, 'model', 30); const s = await auth(req); return M.start(s.id, await body(req, 13e6)); },
  'POST modelfile': async req => { limit(req, 'model', 30); const s = await auth(req); return M.upload(s.id, new URL(req.url, 'http://x').searchParams.get('sku'), await raw(req, 25e6)); },
  'POST close': async req => { // the shop deletes its own account and everything in it
    limit(req, 'login', 20); const s = await auth(req), b = await body(req, 5e3), k = await scrypt(String(b.password || '').slice(0, 200), s.salt); if (!crypto.timingSafeEqual(k, Buffer.from(s.pass, 'hex'))) throw new Bad(403, 'wrong password');
    return locked(s.id, async () => { delete tally[s.id]; await M.wipe(s.id); for (const o of await all('orders')) if (o.shop === s.id) await fs.rm(file('orders', o.id), { force: true }); await fs.rm(file('stats', s.id), { force: true }); for (const q of await all('reports')) if (q.shop === s.id) await fs.rm(file('reports', q.id), { force: true }); await fs.rm(file('shops', s.id), { force: true }); return { ok: true }; });
  },
  'POST signup': async req => {
    limit(req, 'signup', 30); const b = await body(req, 5e3), name = str(b.name, 60), phone = phoneNo(b.phone); if (!name || !phone || !okPass(b.password)) throw new Bad(400, 'a name, a phone number and a password of 8 letters or more');
    const id = userId(phone); return locked(id, async () => { if (await read('users', id)) throw new Bad(409, 'this phone has an account'); const u = { id, name, phone, at: Date.now() }; await newPass(u, b.password); return userSession(u); });
  },
  'POST signin': async req => {
    limit(req, 'signin', 60); const b = await body(req, 5e3), id = userId(phoneNo(b.phone)); tries(id); const u = await read('users', id); if (!await isPass(b.password, u) || !u) { tries(id, true); throw new Bad(403, 'wrong phone or password'); }
    return locked(id, async () => userSession(await still(id)));
  },
  'POST signout': async req => { const { id } = await customer(req), h = sha(req.headers.authorization.split('.')[1]); return locked(id, async () => { const u = await still(id); u.tokens = u.tokens.filter(x => x.h !== h); await write('users', id, u); return { ok: true }; }); },
  'POST me': async req => { const { id } = await customer(req), b = await body(req, 5e3), name = str(b.name, 60); if (!name) throw new Bad(400, 'write your name'); return locked(id, async () => { const u = await still(id); u.name = name; await write('users', id, u); return { name }; }); },
  'POST mepass': async req => { // a new password logs out every other phone
    const { id } = await customer(req), b = await body(req, 5e3), h = sha(req.headers.authorization.split('.')[1]); if (!okPass(b.password)) throw new Bad(400, 'a name, a phone number and a password of 8 letters or more'); tries(id);
    return locked(id, async () => { const u = await still(id); if (!await isPass(b.old, u)) { tries(id, true); throw new Bad(403, 'wrong password'); } await newPass(u, b.password); u.tokens = u.tokens.filter(x => x.h === h); await write('users', id, u); return { ok: true }; });
  },
  'POST meclose': async req => { // a customer deletes the account, its rooms and its requests
    const { id } = await customer(req), b = await body(req, 5e3); tries(id);
    return locked(id, async () => { if (!await isPass(b.password, await still(id))) { tries(id, true); throw new Bad(403, 'wrong password'); } for (const o of await all('orders')) if (o.user === id) await fs.rm(file('orders', o.id), { force: true }); await fs.rm(file('saves', id), { force: true }); await fs.rm(file('users', id), { force: true }); return { ok: true }; });
  },
  'POST save': async req => { // the phone sends rooms it changed and the times of those it has, and gets back what is newer here
    const { id } = await customer(req), b = await body(req, 4e6), own = (o, k) => o && typeof o === 'object' && Object.hasOwn(o, k) ? o[k] : undefined, key = k => /^[a-z0-9]{1,24}$/.test(k), time = v => Math.min(Date.now(), Math.max(0, Number(v) || 0));
    return locked(id, async () => {
      await still(id); const f = await read('saves', id) || { rooms: {}, gone: {} };
      for (const [k, v] of Object.entries(b.gone && typeof b.gone === 'object' ? b.gone : {})) if (key(k)) { const at = time(v), old = own(f.rooms, k); if (!old || old.at <= at) { delete f.rooms[k]; f.gone[k] = Math.max(at, own(f.gone, k) || 0); } }
      for (const [k, v] of Object.entries(b.rooms && typeof b.rooms === 'object' ? b.rooms : {})) { if (!key(k) || !v || typeof v !== 'object' || !(v.w > 0) || !(v.l > 0)) continue; const at = time(v.at); if (at > (own(f.rooms, k)?.at || 0) && at > (own(f.gone, k) || 0)) { delete f.gone[k]; Object.defineProperty(f.rooms, k, { value: { ...v, at }, enumerable: true, configurable: true, writable: true }); } }
      if (Object.keys(f.rooms).length > 60 || JSON.stringify(f.rooms).length > 6e6) throw new Bad(413, 'too many rooms in this account'); f.gone = Object.fromEntries(Object.entries(f.gone).sort((x, y) => y[1] - x[1]).slice(0, 200)); await write('saves', id, f);
      return { rooms: Object.fromEntries(Object.entries(f.rooms).filter(([k, v]) => v.at > (Number(own(b.have, k)) || 0))), gone: f.gone };
    });
  },
  'GET myorders': async req => { const u = await customer(req), S = await all('shops'); return (await all('orders')).filter(o => o.user === u.id).sort((a, b) => b.at - a.at).slice(0, 100).map(o => { const s = S.find(x => x.id === o.shop); return { id: o.id, at: o.at, shop: s?.name || '', phone: s?.phone || '', lines: o.lines, total: o.total, done: o.done }; }); },
  'GET health': async () => ({ ok: true, app: 'malakam', join: !!INVITE }),
  'GET shops': async () => (await all('shops')).map(pub).filter(s => s.products.length),
  'POST join': async req => {
    limit(req, 'join', 10); const b = await body(req, 5e3); if (!INVITE || !same(str(b.code, 100), INVITE)) throw new Bad(403, 'wrong invite code');
    const name = str(b.name, 60), pass = String(b.password || ''); if (name.length < 2 || pass.length < 8 || pass.length > 200) throw new Bad(400, 'name, and a password of 8 letters or more');
    return locked('join', async () => { if ((await all('shops')).some(s => s.name.toLowerCase() === name.toLowerCase())) throw new Bad(409, 'this shop name is taken'); const salt = rid(20); return session({ id: rid(8), name, city: str(b.city, 40), phone: str(b.phone, 20).replace(/[^\d+ ]/g, ''), salt, pass: (await scrypt(pass, salt)).toString('hex'), products: [] }); });
  },
  'POST login': async req => {
    limit(req, 'login', 20); const b = await body(req, 5e3), name = str(b.name, 60).toLowerCase(), s = (await all('shops')).find(x => x.name.toLowerCase() === name), k = await scrypt(String(b.password || '').slice(0, 200), s ? s.salt : 'none');
    if (!s || !crypto.timingSafeEqual(k, Buffer.from(s.pass, 'hex'))) throw new Bad(403, 'wrong name or password'); return locked(s.id, async () => session(await read('shops', s.id)));
  },
  'POST logout': async req => { const s = await auth(req), h = sha(req.headers.authorization.split('.')[1]); return locked(s.id, async () => { const x = await read('shops', s.id); x.tokens = x.tokens.filter(t => t.h !== h); await write('shops', x.id, x); return { ok: true }; }); },
  'GET shop': async req => { const s = await auth(req); return { id: s.id, name: s.name, city: s.city, phone: s.phone, products: s.products, off: !!s.off, banned: s.banned || [] }; },
  'PUT shop': async req => {
    const id = (await auth(req)).id, b = await body(req, 12e6); if (!Array.isArray(b.products) || b.products.length > 500) throw new Bad(400, 'up to 500 items');
    const L = b.products.map(p => product(p, id)); if (L.some(p => !p)) throw new Bad(400, 'an item has a wrong size or price'); for (const p of L) if (p.model && !await M.owns(id, p.model)) { delete p.model; delete p.turn; }
    return locked(id, async () => { const s = await read('shops', id); if (!s) throw new Bad(401, 'please log in'); s.products = L; s.phone = str(b.phone, 20).replace(/[^\d+ ]/g, ''); s.city = str(b.city, 40); await write('shops', id, s); return { ok: true, saved: L.length }; });
  },
  'POST rooms': async req => { limit(req, 'room', 40); const b = await body(req, 2e5), id = rid(12); if (!b.room || typeof b.room !== 'object') throw new Bad(400, 'no room'); await write('rooms', id, { room: b.room, at: Date.now() }); return { id }; },
  'POST orders': async req => {
    limit(req, 'order', 15); const b = await body(req, 2e5), s = ID.test(String(b.shop)) && await read('shops', b.shop); if (!s) throw new Bad(404, 'no such shop');
    const name = str(b.name, 60), phone = str(b.phone, 20).replace(/[^\d+ ]/g, ''); if (!name || phone.replace(/\D/g, '').length < 7) throw new Bad(400, 'name and phone number');
    const have = pub(s).products, lines = []; for (const l of (Array.isArray(b.items) ? b.items : []).slice(0, 100)) { const p = have.find(q => q.sku === l.sku), n = Math.min(99, Math.max(1, Math.round(Number(l.n)) || 1)); if (p) lines.push({ sku: p.sku, name: p.name, n, price: p.price }); } if (!lines.length) throw new Bad(400, 'no items from this shop');
    const u = await customer(req, false), o = { id: rid(12), shop: s.id, ...(u ? { user: u.id } : {}), at: Date.now(), name, phone, note: str(b.note, 400), lines, total: lines.reduce((a, l) => a + l.n * l.price, 0), room: b.room && typeof b.room === 'object' ? b.room : null, done: false }; await write('orders', o.id, o); return { ok: true, total: o.total };
  },
  'POST reports': async req => { // a customer reports an item. We do not keep who did it
    limit(req, 'report', 10); const b = await body(req, 5e3), s = ID.test(String(b.shop)) && await read('shops', b.shop), p = s && pub(s).products.find(q => q.sku === b.sku); if (!p) throw new Bad(404, 'no such item'); if (!['photo', 'scam', 'bad', 'other'].includes(b.reason)) throw new Bad(400, 'no reason');
    const L = (await all('reports')).filter(q => q.shop === s.id && q.sku === p.sku); if (L.length < 20) { const id = rid(12); await write('reports', id, { id, shop: s.id, sku: p.sku, reason: b.reason, note: str(b.note, 300), at: Date.now() }); } return { ok: true };
  },
  'GET admin': async req => {
    boss(req); const S = await all('shops'); return { customers: (await fs.readdir(path.join(DATA, 'users'))).filter(f => f.endsWith('.json')).length, shops: S.map(s => ({ id: s.id, name: s.name, city: s.city, phone: s.phone, off: !!s.off, items: s.products.filter(p => p.on && !p.ex).length })), reports: (await all('reports')).sort((a, b) => b.at - a.at).slice(0, 200).map(q => { const s = S.find(x => x.id === q.shop), p = s?.products.find(x => x.sku === q.sku); return { ...q, shopName: s?.name, name: p?.name, price: p?.price, photo: p?.photo, gone: !p || !!s.banned?.includes(q.sku) }; }) };
  },
  'POST admin': async req => {
    boss(req); const b = await body(req, 5e3), shop = String(b.shop || '');
    if (b.do === 'done') { if (ID.test(String(b.report))) await fs.rm(file('reports', b.report), { force: true }); return { ok: true }; } if (b.do === 'newpass') { // someone forgot a password. Every phone is logged out
      const kind = b.phone ? 'users' : 'shops', id = b.phone ? userId(phoneNo(b.phone)) : shop, pass = rid(10); return locked(id, async () => { const x = await read(kind, id); if (!x) throw new Bad(404, 'no such account'); await newPass(x, pass); x.tokens = []; await write(kind, id, x); hits.delete('try' + id); return { pass, name: x.name }; });
    }
    if (!['remove', 'restore', 'pause', 'resume'].includes(b.do)) throw new Bad(400, 'unknown');
    return locked(shop, async () => { const s = await read('shops', shop); if (!s) throw new Bad(404, 'no such shop'); const sku = str(b.sku, 60), L = new Set(s.banned || []); if (b.do === 'remove') L.add(sku); if (b.do === 'restore') L.delete(sku); s.banned = [...L]; if (b.do === 'pause') s.off = true; if (b.do === 'resume') s.off = false; await write('shops', s.id, s); return { ok: true }; });
  },
  'GET orders': async req => { const s = await auth(req); return (await all('orders')).filter(o => o.shop === s.id).sort((a, b) => b.at - a.at).slice(0, 200).map(({ user, ...o }) => o); },
};
async function api(req, parts) {
  const key = `${req.method} ${parts[0]}`; if (parts.length === 1 && Object.hasOwn(API, key)) return API[key](req);
  if (key === 'GET rooms' && parts.length === 2) { const r = await read('rooms', parts[1]); if (!r) throw new Bad(404, 'no such room'); return r; }
  if (key === 'POST orders' && parts[2] === 'done') { const s = await auth(req), o = await read('orders', parts[1]); if (!o || o.shop !== s.id) throw new Bad(404, 'no such request'); const b = await body(req, 1e3); o.done = b.done === true; await write('orders', o.id, o); return { ok: true }; }
  if (parts[0] === 'models' && ID.test(parts[1] || '')) { const s = await auth(req); if (req.method === 'PUT' && parts.length === 2) return M.replace(s.id, parts[1], await raw(req, 25e6)); if (req.method === 'POST' && parts[2] === 'drop') return M.drop(s.id, parts[1]); }
  throw new Bad(404, 'not found');
}
const APPS = ['capacitor://localhost', 'https://localhost']; // the iPhone and Android apps
export const server = http.createServer(async (req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'same-origin');
  const from = req.headers.origin; if (APPS.includes(from)) { res.setHeader('Access-Control-Allow-Origin', from); res.setHeader('Vary', 'Origin'); if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Methods': 'GET, POST, PUT', 'Access-Control-Allow-Headers': 'Content-Type, Authorization', 'Access-Control-Max-Age': '86400' }); return res.end(); } }
  const json = (c, v) => { if (!res.headersSent) res.writeHead(c, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(v)); };
  try {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p.startsWith('/api/')) return json(200, await api(req, p.slice(5).split('/')));
    if (!['GET', 'HEAD'].includes(req.method)) throw new Bad(405, 'no');
    const m = /^\/models\/([a-z0-9]{12})\.glb$/.exec(p); if (m) { const f = M.file(m[1]), st = await fs.stat(f).catch(() => null); if (!st) throw new Bad(404, 'not found'); const tag = `"${st.size.toString(36)}-${Math.round(st.mtimeMs).toString(36)}"`; res.setHeader('ETag', tag); res.setHeader('Cache-Control', 'public, max-age=3600'); if (req.headers['if-none-match'] === tag) { res.writeHead(304); return res.end(); } res.writeHead(200, { 'Content-Type': 'model/gltf-binary', 'Content-Length': st.size }); if (req.method === 'HEAD') return res.end(); return void createReadStream(f).pipe(res); }
    const rel = path.posix.normalize(p).replace(/^\/+/, '') || 'index.html', f = path.resolve(ROOT, rel); if (!OPEN.includes(rel.split('/')[0]) || !f.startsWith(ROOT + path.sep) || rel.includes('\\')) throw new Bad(404, 'not found');
    const st = await fs.stat(f).catch(() => null); if (!st?.isFile()) throw new Bad(404, 'not found'); const tag = `"${st.size.toString(36)}-${Math.round(st.mtimeMs).toString(36)}"`;
    res.setHeader('ETag', tag); res.setHeader('Cache-Control', /^(assets|vendor)/.test(rel) ? 'public, max-age=604800' : 'no-cache'); if (req.headers['if-none-match'] === tag) { res.writeHead(304); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[f.split('.').pop()] || 'application/octet-stream', 'Content-Length': st.size }); if (req.method === 'HEAD') return res.end(); createReadStream(f).pipe(res);
  } catch (e) { if (e instanceof Bad) json(e.code, { error: e.message }); else if (e instanceof URIError) json(400, { error: 'bad address' }); else { console.error(e); json(500, { error: 'server error' }); } }
});
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) server.listen(PORT, process.env.HOST || '0.0.0.0', () => console.log(`Malakam is on http://localhost:${PORT}` + (INVITE ? '' : '\nSet INVITE_CODE to let shops join.')));
