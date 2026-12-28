// Turns a shop's photos into a 3D model with the Meshy API (v2), and keeps the finished files here,
// because Meshy deletes them after 3 days. Each new model costs about 30 Meshy credits.
import { promises as fs, mkdirSync } from 'node:fs';
import path from 'node:path';

const KEY = process.env.MESHY_API_KEY || '', URL0 = process.env.MESHY_URL || 'https://api.meshy.ai', PER_SHOP = +(process.env.MODELS_PER_SHOP || 10), PER_MONTH = +(process.env.MODELS_PER_MONTH || 60), EVERY = +(process.env.MESHY_POLL_MS || 10000);
const PHOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/, SAFE = ['KHR_materials_unlit', 'KHR_materials_specular', 'KHR_materials_ior', 'KHR_materials_clearcoat', 'KHR_materials_sheen', 'KHR_materials_transmission', 'KHR_texture_transform', 'KHR_mesh_quantization', 'EXT_texture_webp'];

// a model file must be one closed GLB: nothing fetched from other sites, and light enough for a phone
export function checkGlb(b) {
  if (b.length < 40 || b.readUInt32LE(0) !== 0x46546c67 || b.readUInt32LE(4) !== 2 || b.readUInt32LE(8) !== b.length || b.readUInt32LE(16) !== 0x4e4f534a) return 'not a GLB 3D file';
  let j; try { j = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')); } catch { return 'damaged 3D file'; }
  if ([...(j.buffers || []), ...(j.images || [])].some(x => x.uri)) return 'the 3D file must have its pictures inside';
  if ((j.extensionsRequired || []).some(x => !SAFE.includes(x))) return 'save the 3D file without compression';
  let tri = 0; for (const m of j.meshes || []) for (const p of m.primitives || []) tri += (j.accessors?.[p.indices ?? p.attributes?.POSITION]?.count || 0) / 3;
  return !tri ? 'the 3D file is empty' : tri > 200000 ? 'the 3D file is too heavy, 200,000 triangles at most' : '';
}

export function make3d({ DATA, read, write, all, rid, locked, Bad }) {
  mkdirSync(path.join(DATA, 'jobs'), { recursive: true }); mkdirSync(path.join(DATA, 'models'), { recursive: true });
  const glb = id => path.join(DATA, 'models', id + '.glb'), month = t => new Date(t).toISOString().slice(0, 7), busy = new Set();
  const save = async (id, b) => { const why = checkGlb(b); if (why) throw new Bad(400, why); const tmp = `${glb(id)}.${rid(6)}.tmp`; await fs.writeFile(tmp, b, { mode: 0o600 }); await fs.rename(tmp, glb(id)); };
  const patch = (id, v) => locked('job' + id, async () => { const j = await read('jobs', id); if (!j) return; Object.assign(j, v); await write('jobs', id, j); return j; });
  const used = async shop => { const now = month(Date.now()), L = (await all('jobs')).filter(j => j.src === 'photos' && j.status !== 'failed' && month(j.at) === now); return [L.filter(j => j.shop === shop).length, L.length]; };
  const left = async shop => { if (!KEY) return 0; const [a, b] = await used(shop); return Math.max(0, Math.min(PER_SHOP - a, PER_MONTH - b)); };
  const ask = (p, o = {}) => fetch(URL0 + '/openapi/v2/' + p, { ...o, headers: { Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(60e3) });

  async function start(shop, b) {
    if (!KEY) throw new Bad(503, 'making 3D from photos is not switched on yet');
    const photos = Array.isArray(b.photos) ? b.photos : [], sku = String(b.sku || '').slice(0, 60); if (!photos.length || photos.length > 4 || photos.some(p => typeof p !== 'string' || p.length > 3e6 || !PHOTO.test(p))) throw new Bad(400, 'send 1 to 4 photos');
    // one at a time for everybody, so two quick taps cannot pass the limit. The job is written before the money is spent
    const job = await locked('spend', async () => { if (await left(shop) < 1) throw new Bad(429, 'no 3D models left this month'); if ((await all('jobs')).some(j => j.shop === shop && j.sku === sku && ['sending', 'making'].includes(j.status))) throw new Bad(409, 'this item is already being made'); const j = { id: rid(12), shop, sku, src: 'photos', at: Date.now(), status: 'sending', progress: 0 }; await write('jobs', j.id, j); return j; });
    let r, v; try { r = await ask('multi-image-to-3d', { method: 'POST', body: JSON.stringify({ image_urls: photos, ai_model: 'latest', texture_model: 'meshy-7', texture_resolution: '2k', should_remesh: true, topology: 'triangle', target_polycount: 20000, target_formats: ['glb'], moderation: true }) }); v = await r.json(); } catch (e) { console.error('Meshy:', e.message); }
    if (r?.ok && v?.id) return show(await patch(job.id, { status: 'making', task: String(v.id) }));
    if (r) console.error('Meshy said', r.status, v?.message); // never sent again by itself: that could pay twice
    return show(await patch(job.id, { status: 'failed', error: r?.status === 402 ? 'credits' : r?.status === 400 || r?.status === 403 ? 'photos' : 'service' }));
  }
  const show = j => ({ id: j.id, sku: j.sku, status: j.status === 'sending' ? 'making' : j.status, progress: j.progress, error: j.error, src: j.src });

  async function check(j) {
    if (busy.has(j.id)) return; busy.add(j.id);
    try {
      if (j.status === 'sending') { if (Date.now() - j.at > 180e3) await patch(j.id, { status: 'failed', error: 'service' }); return; }
      const r = await ask('tasks/' + encodeURIComponent(j.task)), v = await r.json().catch(() => null);
      if (r.status === 404 || Date.now() - j.at > 2 * 864e5) return void await patch(j.id, { status: 'failed', error: 'service' }); if (!r.ok || !v) return;
      if (['FAILED', 'CANCELED'].includes(v.status)) { console.error('Meshy task failed:', v.task_error?.type, v.task_error?.message); return void await patch(j.id, { status: 'failed', error: 'photos' }); }
      if (v.status !== 'SUCCEEDED') return void await patch(j.id, { progress: Math.min(99, Number(v.progress) || 0) });
      const u = new URL(v.output?.model_urls?.glb); if (!(u.protocol === 'https:' && u.hostname.endsWith('.meshy.ai')) && u.origin !== new URL(URL0).origin) throw new Error('unexpected file address');
      const f = await fetch(u, { signal: AbortSignal.timeout(120e3) }); if (!f.ok || +f.headers.get('content-length') > 80e6) throw new Error('download ' + f.status);
      try { await save(j.id, Buffer.from(await f.arrayBuffer())); } catch (e) { if (!(e instanceof Bad)) throw e; console.error('Meshy file:', e.message); return void await patch(j.id, { status: 'failed', error: 'service' }); }
      await patch(j.id, { status: 'ready', progress: 100 });
    } catch (e) { console.error('3D', j.id, e.message); } finally { busy.delete(j.id); } // tried again on the next round
  }
  setInterval(async () => { try { for (const j of await all('jobs')) if (['sending', 'making'].includes(j.status)) check(j); } catch (e) { console.error(e); } }, EVERY).unref();

  const mine = async (shop, id) => { const j = await read('jobs', id); if (!j || j.shop !== shop || !['ready'].includes(j.status)) throw new Bad(404, 'no such 3D model'); return j; };
  return {
    start, owns: async (shop, id) => { const j = await read('jobs', id); return !!j && j.shop === shop && j.status === 'ready'; },
    list: async shop => ({ on: !!KEY, left: await left(shop), jobs: (await all('jobs')).filter(j => j.shop === shop && j.status !== 'dropped').sort((a, b) => b.at - a.at).slice(0, 300).map(show) }),
    upload: async (shop, sku, b) => { if ((await all('jobs')).filter(j => j.shop === shop && j.src === 'file' && j.status !== 'dropped').length >= 200) throw new Bad(429, 'too many 3D files'); const j = { id: rid(12), shop, sku: String(sku || '').slice(0, 60), src: 'file', at: Date.now(), status: 'ready', progress: 100 }; await save(j.id, b); await write('jobs', j.id, j); return show(j); },
    replace: async (shop, id, b) => { await mine(shop, id); await save(id, b); return { ok: true }; },
    drop: async (shop, id) => { const j = await read('jobs', id); if (!j || j.shop !== shop || !['ready', 'failed'].includes(j.status)) throw new Bad(404, 'no such 3D model'); await patch(id, { status: j.status === 'failed' ? 'failed' : 'dropped', sku: '' }); await fs.rm(glb(id), { force: true }); return { ok: true }; },
    file: glb, wipe: async shop => { for (const j of await all('jobs')) if (j.shop === shop) { await fs.rm(glb(j.id), { force: true }); await fs.rm(path.join(DATA, 'jobs', j.id + '.json'), { force: true }); } },
  };
}
