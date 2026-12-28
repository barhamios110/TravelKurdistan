"""Own pictures: rooms behind the windows, dirt noise, sky. python small.py SKY.npy TEX_DIR ASSET_DIR"""
import sys, json, os, numpy as np
from PIL import Image, ImageDraw, ImageFilter
from sky import noise
rs = np.random.default_rng(5); SKY, T, A = sys.argv[1:4]
n = np.stack([noise(rs, 512, a, b) for a, b in ((2, 1.6), (4, 1.3), (6, .9))], -1); Image.fromarray(np.clip(127 + n * 48, 0, 255).astype('uint8')).save(T + '/noise.png')
s = np.load(SKY); s = np.roll(s, -s.shape[1] // 4, 1); mx = 2.5; e = np.clip(s / mx, 0, 1); e = np.where(e <= .0031308, e * 12.92, 1.055 * e ** (1 / 2.4) - .055); e = e * 255 + rs.random(e.shape) - .5
Image.fromarray(np.clip(e, 0, 255).astype('uint8')).save(A + '/sky.jpg', quality=92, subsampling=0)
j = json.load(open(A + '/scene.json')); j['skyMax'] = mx; json.dump(j, open(A + '/scene.json', 'w'), separators=(',', ':'))
W = Image.new('RGB', (2048, 512))
def room(k):
    im = Image.new('RGB', (256, 512), (17, 18, 21)); d = ImageDraw.Draw(im); R = lambda a, b: int(rs.integers(a, b))
    lit = k == 7; b = (92, 66, 42) if lit else (26, 25, 27); d.rectangle((0, 0, 256, 512), b); d.rectangle((0, 0, 256, 70), tuple(int(c * (1.35 if lit else .6)) for c in b)); d.rectangle((0, 430, 256, 512), tuple(int(c * .5) for c in b))
    if lit: d.rectangle((60, 170, 120, 250), (60, 42, 30)); d.rectangle((66, 176, 114, 244), (120, 92, 60)); d.ellipse((150, 120, 210, 170), (255, 214, 140)); d.rectangle((177, 170, 183, 430), (40, 28, 20)); d.rectangle((20, 340, 140, 440), (56, 34, 26))
    elif k in (2, 5): d.rectangle((40, 250, 150, 440), (34, 30, 28)); d.rectangle((170, 140, 230, 230), (44, 42, 40))
    im = im.filter(ImageFilter.GaussianBlur(5 if lit else 4)); d = ImageDraw.Draw(im)
    if k in (0, 3, 7):   # curtains
        c0 = [(150, 142, 128), 0, 0, (104, 66, 54), 0, 0, 0, (168, 140, 100)][k]; w = [92, 0, 0, 70, 0, 0, 0, 56][k]
        for x in range(256):
            if x < w or x > 256 - w: f = .62 + .3 * np.sin(x * .42 + np.sin(x * .1) * 2) + rs.random() * .03; d.line((x, 0, x, 505), tuple(int(c * f) for c in c0))
    if k in (1, 6):      # blinds
        h = 512 if k == 1 else 290
        for y in range(0, h, 13): d.rectangle((0, y, 256, y + 9), (128, 124, 114) if k == 1 else (112, 100, 84)); d.line((0, y + 9, 256, y + 9), (70, 66, 60))
    if k == 4: d.rectangle((0, 0, 256, 210), (142, 134, 118)); d.rectangle((0, 204, 256, 212), (96, 88, 76))
    return im
for k in range(8): W.paste(room(k), (k * 256, 0))
W = np.asarray(W).astype(float); W *= .95 + rs.random(W.shape[:2])[..., None] * .1; Image.fromarray(np.clip(W, 0, 255).astype('uint8')[::-1]).save(T + '/rooms.png')
