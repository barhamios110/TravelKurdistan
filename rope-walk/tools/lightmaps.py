"""Cleans the baked light (Open Image Denoise) and packs it: python lightmaps.py BAKE_DIR OUT_DIR"""
import sys, json, numpy as np
from PIL import Image
B, O = sys.argv[1:3]; MAXI = .9
def denoise(a):
    import oidn
    a = np.ascontiguousarray(a, np.float32); out = np.zeros_like(a); d = oidn.NewDevice(); oidn.CommitDevice(d); f = oidn.NewFilter(d, 'RTLightmap')
    oidn.SetSharedFilterImage(f, 'color', a, oidn.FORMAT_FLOAT3, a.shape[1], a.shape[0]); oidn.SetSharedFilterImage(f, 'output', out, oidn.FORMAT_FLOAT3, a.shape[1], a.shape[0])
    oidn.CommitFilter(f); oidn.ExecuteFilter(f); e = oidn.GetDeviceError(d); oidn.ReleaseFilter(f); oidn.ReleaseDevice(d)
    assert out.any(), e
    return out
srgb = lambda x: np.where(x <= .0031308, x * 12.92, 1.055 * np.maximum(x, 1e-9) ** (1 / 2.4) - .055)
for at in ('far', 'near'):
    z = np.load(f'{B}/lm_{at}.npz'); ind = denoise(z['ind']); vis = denoise(np.repeat(z['vis'][..., None], 3, 2))[..., 0]
    Image.fromarray((srgb(np.clip(ind / MAXI, 0, 1)) * 255 + .5).astype('uint8')[::-1]).save(f'{O}/lm_{at}.png')
    Image.fromarray((np.clip(vis, 0, 1) * 255 + .5).astype('uint8')[::-1]).convert('RGB').save(f'{O}/sun_{at}.png')
    print(at, 'mean', ind.mean((0, 1)), 'max', ind.max(), 'p99', np.percentile(ind, 99))
z = np.load(f'{B}/lm_probe.npz'); I, V = z['ind'], z['vis']; j = json.load(open(f'{B}/scene.json')); j['maxI'] = MAXI; j['cube'] = []; j['vis'] = []
for i in range(I.shape[1] // 4):
    c = [I[a * 4 + 1:a * 4 + 3, i * 4 + 1:i * 4 + 3].mean((0, 1)).round(4).tolist() for a in range(6)]; j['cube'].append(c)
    j['vis'].append(round(float(max(V[a * 4 + 1:a * 4 + 3, i * 4 + 1:i * 4 + 3].mean() for a in range(6))), 3))
json.dump(j, open(f'{O}/scene.json', 'w'), separators=(',', ':')); print('sun on the rope', j['vis']); print(j['cube'][5])
