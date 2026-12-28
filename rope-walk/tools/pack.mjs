// PNG -> KTX2 (Basis) and GLB -> meshopt. node pack.mjs SRC_DIR OUT_DIR [name filter]
import fs from 'fs'; import { fork } from 'child_process'; import { PNG } from 'pngjs';
const [, , SRC, OUT, FILTER = '.'] = process.argv, re = new RegExp(FILTER);
async function one(f) {
  const { encodeToKTX2 } = await import('ktx2-encoder'); const n = f.slice(0, -4), png = PNG.sync.read(fs.readFileSync(`${SRC}/${f}`)), t = Date.now();
  const color = /_c$|^walker_(body|head)$|^rooms$|^lm_/.test(n), light = /^(lm|sun)_/.test(n), fine = /^lm_near|_n$|^walker_(body|head)$/.test(n);
  const out = await encodeToKTX2(new Uint8Array([0]), { isUASTC: fine, needSupercompression: true, isNormalMap: false, isPerceptual: color, isSetKTX2SRGBTransferFunc: color, generateMipmap: !light, qualityLevel: 200, compressionLevel: 2, enableRDO: fine, rdoQualityLevel: 2.5, uastcLDRQualityLevel: 1, imageDecoder: async () => ({ width: png.width, height: png.height, data: new Uint8Array(png.data) }) });
  const o = /^walker_(body|head)$/.test(n) ? n + '_c' : n; fs.writeFileSync(`${OUT}/${o}.ktx2`, out); console.log(o, png.width, (out.length / 1024 | 0) + ' KB', Date.now() - t + ' ms');
}
if (process.env.ONE) { await one(process.env.ONE); process.exit(0); }
const jobs = fs.readdirSync(SRC).filter(f => f.endsWith('.png') && re.test(f)); let k = 0; const next = () => new Promise(r => { if (k >= jobs.length) return r(); const f = jobs[k++], c = fork(process.argv[1], process.argv.slice(2), { env: { ...process.env, ONE: f } }); c.on('exit', e => { if (e) console.log('FAILED', f); next().then(r); }); });
await Promise.all([1, 2, 3, 4].map(next));
if (re.test('glb')) { const { NodeIO } = await import('@gltf-transform/core'), { EXTMeshoptCompression, KHRMeshQuantization } = await import('@gltf-transform/extensions'), { reorder, quantize, prune, dedup, weld } = await import('@gltf-transform/functions'), { MeshoptEncoder } = await import('meshoptimizer'); await MeshoptEncoder.ready;
  const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder });
  for (const g of ['scene', 'walker']) { if (!fs.existsSync(`${SRC}/${g}.glb`)) continue; const d = await io.read(`${SRC}/${g}.glb`); await d.transform(weld(), reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: 16, quantizeNormal: 10, quantizeTexcoord: 16, quantizationVolume: 'scene' })); d.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE }); await io.write(`${OUT}/${g}.glb`, d); console.log(g, (fs.statSync(`${OUT}/${g}.glb`).size / 1024 | 0) + ' KB'); } }
