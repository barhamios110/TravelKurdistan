// Talks to server/server.js. Without that server (for example in a preview) everything stays on this device.
export const inApp = !!globalThis.Capacitor?.isNativePlatform?.(), SITE = 'https://malakam.com/', BASE = inApp ? SITE : ''; // the phone app carries its own pages and calls the site
let token = null; try { token = localStorage.getItem('room.token'); } catch { /* no storage */ }
export let online = false, canJoin = false;
export const logged = () => online && !!token;
const keep = v => { token = v; try { v ? localStorage.setItem('room.token', v) : localStorage.removeItem('room.token'); } catch { /* no storage */ } };
export async function call(method, path, body) {
  const file = body instanceof ArrayBuffer, r = await fetch(BASE + 'api/' + path, { method, headers: { ...(body ? { 'Content-Type': file ? 'model/gltf-binary' : 'application/json' } : {}), ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: file ? body : body && JSON.stringify(body) });
  const j = await r.json().catch(() => ({})); if (r.status === 401) keep(null); if (!r.ok) throw new Error(j.error || 'server error ' + r.status); return j;
}
export async function connect() { try { const r = await fetch(BASE + 'api/health', { signal: AbortSignal.timeout(6000) }), j = await r.json(); online = j.app === 'malakam'; canJoin = !!j.join; } catch { online = false; } return online; }
export const login = async b => keep((await call('POST', 'login', b)).token);
export const join = async b => keep((await call('POST', 'join', b)).token);
export const logout = async () => { await call('POST', 'logout').catch(() => {}); keep(null); };
export const close = async password => { await call('POST', 'close', { password }); keep(null); };
