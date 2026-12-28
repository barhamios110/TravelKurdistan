"""Poly Haven scans (CC0) -> colour + (normal.xy, roughness). python textures.py CACHE_DIR TEX_DIR"""
import sys, os, subprocess, numpy as np
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
C, T = sys.argv[1:3]
# set: (scan, download size, final size, neutral = grey it so that the game can tint it)
SETS = dict(brick=('brick_wall_006', '2k', 2048, 0), brickb=('red_bricks_04', '2k', 2048, 1), plaster=('painted_plaster_wall', '2k', 1024, 1), stone=('sandstone_blocks_04', '1k', 1024, 1), concrete=('concrete_wall_007', '1k', 1024, 1), roof=('bitumen', '2k', 1024, 0),
    gravel=('gravel_floor_02', '1k', 1024, 0), asphalt=('asphalt_02', '2k', 1024, 0), paving=('concrete_pavement_02', '1k', 1024, 0), wood=('rough_wood', '1k', 1024, 0), metal=('green_metal_rust', '1k', 1024, 1), fabric=('hessian_230', '1k', 512, 1))
def get(a):
    s, r, m = a; f = f'{C}/{s}_{m}_{r}.jpg'
    if not os.path.exists(f): subprocess.run(['curl', '-sfL', '-o', f, f'https://dl.polyhaven.org/file/ph-assets/Textures/jpg/{r}/{s}/{s}_{m}_{r}.jpg'])
    return f if os.path.exists(f) else None
def make(k):
    s, r, z, neutral = SETS[k]; L = lambda m, mode: (lambda f: np.asarray(Image.open(f).convert(mode).resize((z, z), Image.LANCZOS)).astype(np.float32) / 255 if f else None)(get((s, r, m)))
    d, n, ro, ao = L('diff', 'RGB'), L('nor_gl', 'RGB'), L('rough', 'L'), L('ao', 'L')
    d = d ** 2.2
    if neutral: g = d @ np.array([.3, .59, .11], np.float32); g = g[..., None]; d = (g * .85 + d / d.mean((0, 1)) * g.mean() * .15) ; d = d / d.mean() * .45
    if ao is not None: d = d * (.35 + .65 * ao[..., None])
    if neutral: d = d / d.mean() * .45
    Image.fromarray((np.clip(d, .004, .9) ** (1 / 2.2) * 255 + .5).astype('uint8')).save(f'{T}/{k}_c.png'); Image.fromarray((np.dstack([n[..., 0], n[..., 1], np.clip(ro, .05, 1)]) * 255 + .5).astype('uint8')).resize((min(z, 1024),) * 2, Image.LANCZOS).save(f'{T}/{k}_n.png')
    return k, s, 'mean', (d.mean((0, 1))).round(3).tolist(), 'rough', round(float(ro.mean()), 2), 'ao', ao is not None
with ThreadPoolExecutor(8) as p: list(p.map(get, [(s, r, m) for s, r, _, _ in SETS.values() for m in ('diff', 'nor_gl', 'rough', 'ao')]))
for k in SETS: print(*make(k))
