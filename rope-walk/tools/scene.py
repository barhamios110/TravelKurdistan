"""The first area: two rooftops, one rope, a street 38 m below."""
import math
import numpy as np
from geo import Kit

STREET = -38.0
ROPE_Y0, ROPE_Y1, ROPE_Z, SAG = 0.0, 36.0, 1.05, 0.55
X, Y, Z = (1, 0, 0), (0, 1, 0), (0, 0, 1)
neg = lambda v: tuple(-a for a in v)

def rope_z(y):
    t = (y - ROPE_Y0) / (ROPE_Y1 - ROPE_Y0)
    return ROPE_Z - SAG * 4 * t * (1 - t)

def facade(k, o, u, W, top, bottom, st):
    """One wall with real window openings. o = lower left corner seen from outside, u = to the right."""
    o = np.array(o, float); u = np.array(u, float); n = np.cross(u, Z); H = top - bottom; rg = k.rng
    fh = st['fh']; bays = max(1, round(W / st['bay'])); bw = W / bays; ww, wh = st['win']; sill = st['sill']; dep = .2
    wall = k.chart(W, H, 'far', st.get('dens', 1)); mat = st['wall']; trim = st['trim']
    P = lambda a, b, d=0: tuple(o + u * a + np.array(Z) * b + n * d)
    def wq(a, b, w, h):
        if w > 1e-4 and h > 1e-4: k.quad(mat, P(a, b), u, Z, w, h, ch=wall, co=(a, b), uvo=(a + o[0] + o[1], b))
    back = 'x' if n[0] > .5 else 'X' if n[0] < -.5 else 'y' if n[1] > .5 else 'Y'      # nobody sees the side that touches the wall
    bx = lambda m, a, b, d, w, h, t, bev=0., **kw: k.box(m, P(a, b, d), (w, t, h) if abs(u[0]) > .5 else (t, w, h), bev, skip=back, **kw)
    base, head = 4.4, st.get('head', 1.25); floors = round((H - base - head) / fh); fh = (H - base - head) / floors
    wq(0, H - head, W, head)
    # street level: shop fronts
    for i in range(bays):
        a = i * bw; pw = .45
        wq(a, 0, pw, base); wq(a + bw - pw, 0, pw, base); wq(a + pw, base - .9, bw - 2 * pw, .9)
        k.quad('glass', P(a + pw, .5, -dep), u, Z, bw - 2 * pw, base - 1.4, 'none', cell=rg.randrange(8)); wq(a + pw, 0, bw - 2 * pw, .5)
        if rg.random() < .6:
            t = np.array([[1, 0, 0], [0, 1, 0], [0, 0, 1.]])
            bx(rg.choice(['cloth_red', 'cloth_cream', 'cloth_green']), a + bw / 2, base - 1.0, .7, bw - .5, .08, 1.3)
    if st.get('belt'): bx(trim, W / 2, base + .1, .06, W, .34, .3, .03)
    for f in range(floors):
        z0 = base + f * fh; fromtop = floors - 1 - f; hi = fromtop < st.get('detail', 7)
        wq(0, z0, W, sill); wq(0, z0 + sill + wh, W, fh - sill - wh)
        for i in range(bays):
            a0 = i * bw; a = a0 + (bw - ww) / 2; b = z0 + sill
            wq(a0, b, a - a0, wh); wq(a + ww, b, a0 + bw - a - ww, wh)
            # reveals: the inside faces of the opening
            I = -dep
            k.quad(mat, P(a, b, I), n, Z, dep, wh, uvo=(a, b)); k.quad(mat, P(a + ww, b, 0), neg(n), Z, dep, wh, uvo=(a, b))
            k.quad(mat, P(a, b + wh, 0), u, neg(n), ww, dep); k.quad(trim, P(a, b, I), u, n, ww, dep)
            v = rg.random(); cell = 7 if v < st.get('lit', .1) else rg.randrange(7)
            if cell == 7 and v > .06: cell = int(v * 1000) % 7        # fewer lamps, same layout as the light bake
            k.quad('glass', P(a, b, I + .03), u, Z, ww, wh, 'none', cell=cell)
            if not hi: 
                bx(trim, a + ww / 2, b - .05, .05, ww + .24, .1, .16); continue
            fr = 'frame_' + st['frame']; t = .07
            for (x, y, w, h) in ((ww / 2, t / 2, ww, t), (ww / 2, wh - t / 2, ww, t), (t / 2, wh / 2, t, wh - 2 * t), (ww - t / 2, wh / 2, t, wh - 2 * t)):
                bx(fr, a + x, b + y, I + .06, w, h, .07, dens=.6)
            if st['sash'] == 'cross': 
                bx(fr, a + ww / 2, b + wh / 2, I + .05, .06, wh - 2 * t, .05, dens=.6); bx(fr, a + ww / 2, b + wh * .68, I + .05, ww - 2 * t, .05, .05, dens=.6)
            elif st['sash'] == 'hung': bx(fr, a + ww / 2, b + wh * .5, I + .06, ww - 2 * t, .07, .06, dens=.6)
            bx(trim, a + ww / 2, b - .06, .05, ww + .3, .12, .26, .02)                       # sill
            if st['lintel'] == 'stone': bx(trim, a + ww / 2, b + wh + .13, .02, ww + .36, .26, .1, .02)
            elif st['lintel'] == 'hood': bx(trim, a + ww / 2, b + wh + .1, .02, ww + .3, .2, .08, .02); bx(trim, a + ww / 2, b + wh + .26, .08, ww + .5, .1, .24, .02)
            r = rg.random()
            if r < st.get('ac', 0): bx('metal_white', a + ww / 2, b + .22, .18, .62, .42, .5, .02, dens=1.6)
            elif r < st.get('ac', 0) + st.get('flower', 0):
                bx('terracotta', a + ww / 2, b + .1, .16, ww * .8, .2, .2, .015); k.plants.append((P(a + ww / 2, b + .2, .17), .28, ww * .7, 1 if abs(u[0]) > .5 else 0))
            if st.get('shutter') and rg.random() < .85:
                for sd in (-1, 1): bx('shutter', a + ww / 2 + sd * (ww / 2 + .3), b + wh / 2, .04, .5, wh, .05, .01, uvs=1)
        if st.get('band') and f % st['band'] == 0: bx(trim, W / 2, z0 - .02, .04, W, .22, .16, .02)
    # cornice with brackets
    if st.get('cornice', 1):
        bx(trim, W / 2, H - .16, .22, W + .3, .32, .62, .04); bx(trim, W / 2, H - .5, .1, W + .1, .36, .3, .03)
        for i in range(int(W / .9)): bx(trim, .45 + i * W / int(W / .9), H - .46, .3, .16, .3, .3, .02, dens=.7)
    x = st.get('pipe')
    if x is not None:
        k.tube('metal_dark', [P(x, .3, .12), P(x, H * .5, .12), P(x, H - .7, .12)], .06, 8)
        for z in np.arange(2, H - 1, 3): bx('metal_dark', x, z, .08, .2, .05, .16)

def fire_escape(k, x, y, w, z0, n, fh, side):
    """Iron stairs on a side wall. side: +1 when the wall faces +x."""
    d = 1.1; M = 'iron'
    for i in range(n):
        z = z0 + i * fh; cx = x + side * d / 2
        for j in range(9): k.box(M, (x + side * (.06 + j * .125), y, z), (.05, w, .03), dens=.6)       # slats: you can see through
        for yy in (-w / 2, 0, w / 2): k.box(M, (cx, y + yy, z - .05), (d, .05, .08), dens=.6)
        for h in (.5, 1.0): k.box(M, (x + side * d, y, z + h), (.035, w, .035), dens=.6)
        for yy in (-1, 1): k.box(M, (cx, y + yy * w / 2, z + 1.0), (d, .035, .035), dens=.6)
        for j in range(8): k.box(M, (x + side * d, y - w / 2 + w * j / 7, z + .5), (.02, .02, 1.0), dens=.5)
        for yy in (-w / 2, w / 2): k.tube(M, [(x, y + yy, z - .75), (x + side * d * .8, y + yy, z - .06)], .02, 5, dens=.6, caps=False)
        if i < n - 1:
            run = w * .72; s = 1 if i % 2 else -1; L = math.hypot(run, fh); a = math.atan2(fh, run) * s
            ti = np.array([[1, 0, 0], [0, math.cos(a), -math.sin(a)], [0, math.sin(a), math.cos(a)]])
            for dx in (.62, .98): k.box(M, (x + side * dx, y, z + fh / 2), (.03, L, .14), tilt=ti, dens=.6)
            for j in range(1, 13):
                t = j / 13 - .5; k.box(M, (x + side * .8, y + s * run * t, z + fh / 2 + fh * t), (.36, .2, .025), dens=.6)

def roof(k, x0, x1, y0, y1, z, mat='roof', par=1.0, wall='brick_red', cap='concrete', open_y=None, at='near'):
    W, D, t = x1 - x0, y1 - y0, .32
    k.quad(mat, (x0, y0, z), X, Y, W, D, at, uvo=(x0, y0))
    if not par: return
    for (cx, cy, w, d) in ((x0 + W / 2, y0 + t / 2, W, t), (x0 + W / 2, y1 - t / 2, W, t), (x0 + t / 2, y0 + D / 2, t, D - 2 * t), (x1 - t / 2, y0 + D / 2, t, D - 2 * t)):
        k.box(wall, (cx, cy, z + par / 2 - .04), (w, d, par - .08), atlas=at, skip='z')
        n = max(1, round(max(w, d) / 1.5)); L = max(w, d) / n                                      # coping stones with joints
        for i in range(n):
            o = -max(w, d) / 2 + (i + .5) * L; j = k.rng.uniform(-.006, .006)
            k.box(cap, (cx + (o if w > d else j), cy + (o if d >= w else j), z + par - .01 + k.rng.uniform(-.003, .003)), (L - .012 if w > d else w + .12, L - .012 if d >= w else d + .12, .11), .018, atlas=at)

def ac_unit(k, x, y, z, s=1., rot=0., at='near'):
    c, sn = math.cos(rot), math.sin(rot); T = lambda a, b: (x + a * c - b * sn, y + a * sn + b * c)
    for a in (-.45, .45): k.box('metal_dark', (*T(a * s, 0), z + .06), (.09, .95 * s, .12), .01, rot, at)
    k.box('metal_white', (x, y, z + .12 + .5 * s), (1.25 * s, .9 * s, s), .025, rot, at)
    for i in range(9): k.box('metal_dark', (*T(0, -.46 * s), z + .3 + i * .085 * s), (1.02 * s, .02, .035), 0, rot, at)
    k.tube('metal_dark', [(x, y, z + .1 + s), (x, y, z + .2 + s)], .36 * s, 20, at)
    for r in (.12, .2, .28): k.tube('metal_white', [(x + r * s * math.cos(a), y + r * s * math.sin(a), z + .215 + s) for a in np.linspace(0, 2 * math.pi, 17)], .008, 4, at, caps=False, dens=.5)

def vent(k, x, y, z, h, r=.11, at='near'):
    k.tube('metal_dark', [(x, y, z), (x, y, z + .05)], r * 1.7, 12, at); k.tube('metal_galv', [(x, y, z), (x, y, z + h)], r, 12, at)
    k.tube('metal_galv', [(x, y, z + h + .06), (x, y, z + h + .16)], r * 1.7, 12, at, r2=r * .3); k.tube('metal_dark', [(x, y, z + h - .02), (x, y, z + h + .07)], r * .6, 8, at)

def duct(k, pts, s, at='near'):
    for p, q in zip(pts, pts[1:]):
        p, q = np.array(p, float), np.array(q, float); L = np.linalg.norm(q - p); m = (p + q) / 2; ax = int(np.argmax(abs(q - p)))
        size = [s, s, s]; size[ax] = L + s; k.box('metal_galv', m, size, .01, atlas=at)
        for t in np.arange(.6, L, 1.2):
            f = [s + .05] * 3; f[ax] = .035; k.box('metal_galv', p + (q - p) * t / L, f, .006, atlas=at, dens=.6)

def water_tower(k, x, y, z, at='near'):
    r, h, leg = 1.45, 2.7, 2.2
    for a in range(4):
        ca, sa = math.cos(a * math.pi / 2 + .78) * 1.15, math.sin(a * math.pi / 2 + .78) * 1.15
        k.box('iron', (x + ca, y + sa, z + leg / 2), (.13, .13, leg), .01, atlas=at)
        cb, sb = math.cos((a + 1) * math.pi / 2 + .78) * 1.15, math.sin((a + 1) * math.pi / 2 + .78) * 1.15
        k.tube('iron', [(x + ca, y + sa, z + .3), (x + cb, y + sb, z + leg - .2)], .02, 5, at, caps=False); k.tube('iron', [(x + cb, y + sb, z + .3), (x + ca, y + sa, z + leg - .2)], .02, 5, at, caps=False)
    for i in range(5): k.box('wood', (x, y - 1.2 + i * .6, z + leg + .07), (3.0, .16, .14), .01, atlas=at)
    n = 26
    for i in range(n):
        a = 2 * math.pi * i / n; w = 2 * math.pi * r / n - .008
        k.box('wood', (x + r * math.cos(a), y + r * math.sin(a), z + leg + .14 + h / 2 + k.rng.uniform(-.015, .015)), (.06, w, h), .008, a, at, uvs=1)
    for i in range(6): 
        zz = z + leg + .35 + i * .46; k.tube('iron', [(x + (r + .04) * math.cos(a), y + (r + .04) * math.sin(a), zz) for a in np.linspace(0, 2 * math.pi, 33)], .016, 5, at, caps=False)
    k.tube('metal_dark', [(x, y, z + leg + h + .12), (x, y, z + leg + h + 1.05)], r + .16, 26, at, r2=.06)
    k.tube('metal_dark', [(x + .5, y, z), (x + .5, y, z + leg)], .06, 8, at)

def chair(k, x, y, z, rot, col, at='near'):
    c, s = math.cos(rot), math.sin(rot); T = lambda a, b: (x + a * c - b * s, y + a * s + b * c)
    k.box(col, (*T(0, 0), z + .45), (.42, .42, .035), .012, rot, at); k.box(col, (*T(0, .2), z + .78), (.42, .03, .26), .012, rot, at)
    for a in (-.18, .18):
        k.tube('metal_dark', [(*T(a, -.18), z), (*T(a, -.17), z + .44)], .013, 6, at); k.tube('metal_dark', [(*T(a, .22), z), (*T(a, .19), z + .45), (*T(a, .22), z + .9)], .013, 6, at)

def planter(k, x, y, z, w, d, h, plant=.6, at='near'):
    k.box('wood', (x, y, z + h / 2), (w, d, h), .012, atlas=at); k.quad('soil', (x - w / 2 + .04, y - d / 2 + .04, z + h + .002), X, Y, w - .08, d - .08, at)
    k.plants.append(((x, y, z + h), plant, max(w, d) * .85, 1 if w > d else 0))

def anchor(k, y, s):
    """Steel frame that holds the rope and the wooden step at the roof edge. s = +1 on the start roof."""
    at = 'near'; b = y - s * 1.55
    for i in range(9): k.box('wood', (k.rng.uniform(-.012, .012), y - s * (.12 + i * .147), ROPE_Z - .075), (1.9 + k.rng.uniform(-.03, .03), .138, .045), .006, k.rng.uniform(-.006, .006), at)
    for x in (-.8, .8):
        k.box('wood', (x, y - s * .7, ROPE_Z - .16), (.09, 1.3, .12), .008, atlas=at)
        for yy in (.45, 1.25): k.box('wood', (x, y - s * yy, (ROPE_Z - .22) / 2), (.09, .09, ROPE_Z - .22), .008, atlas=at)
    for x in (-.55, .55): k.tube('iron', [(x, b - s * .5, 0), (0, b, ROPE_Z + .02)], .035, 10, at)
    k.tube('iron', [(0, b - s * 1.5, .02), (0, b, ROPE_Z)], .03, 10, at)
    k.tube('metal_galv', [(-.14, b, ROPE_Z), (.14, b, ROPE_Z)], .06, 16, at)
    for i in range(3): k.box('wood', (0, b + s * -.22 - s * i * .26, .74 - i * .28), (1.0, .27, .05), .008, atlas=at)
    for i in range(3): k.tube('rope', [(.95 + (.24 - i * .012) * math.cos(a), b + (.24 - i * .012) * math.sin(a), .03 + i * .045) for a in np.linspace(0, 6.28, 21)], .022, 6, at, caps=False)
    # sandbags hold the frame down
    for x in (-.75, .7): k.box('cloth_cream', (x, b - s * 1.0, .09), (.5, .3, .18), .07, k.rng.uniform(-.4, .4), at)

def car(k, x, y, z, rot, col):
    c, s = math.cos(rot), math.sin(rot); T = lambda a, b: (x + a * c - b * s, y + a * s + b * c)
    k.box(col, (*T(0, 0), z + .62), (1.78, 4.3, .62), .16, rot, dens=.6); k.box('car_glass', (*T(0, -.2), z + 1.1), (1.56, 2.3, .52), .2, rot, dens=.5)
    k.box(col, (*T(0, -.25), z + 1.38), (1.4, 1.6, .06), .03, rot, dens=.5)
    for a in (-.82, .82):
        for b in (-1.35, 1.35):
            p, q = T(a - .1, b), T(a + .1, b); k.tube('rubber', [(*p, z + .33), (*q, z + .33)], .33, 12, dens=.4)

def tree(k, x, y, z, h):
    k.tube('bark', [(x, y, z), (x + .1, y, z + h * .35), (x + .05, y + .1, z + h * .7)], .16, 7, r2=.07)
    k.trees.append((x, y, z + h * .72, h * .36))

def build():
    k = Kit(); k.plants = []; k.trees = []; S = STREET
    brick = dict(wall='brick_red', trim='limestone', frame='white', sash='hung', lintel='stone', fh=3.45, bay=2.6, win=(1.15, 1.85), sill=.85, ac=.16, flower=.1, belt=1, lit=.12)
    cream = dict(wall='plaster', trim='limestone', frame='wood', sash='cross', lintel='hood', fh=3.5, bay=2.75, win=(1.1, 2.0), sill=.75, flower=.2, shutter=1, band=3, belt=1, lit=.1)
    stone = dict(wall='limestone', trim='concrete', frame='dark', sash='cross', lintel='stone', fh=3.6, bay=2.5, win=(1.3, 2.05), sill=.8, belt=1, band=2, lit=.12)
    brown = dict(wall='brick_brown', trim='concrete', frame='dark', sash='hung', lintel='stone', fh=3.45, bay=2.35, win=(1.25, 1.8), sill=.85, ac=.12, belt=1, lit=.14, detail=6)
    grey = dict(wall='brick_grey', trim='concrete', frame='dark', sash='cross', lintel='stone', fh=3.6, bay=2.9, win=(1.9, 2.1), sill=.75, belt=1, lit=.16, detail=8, ac=.05, dens=1.1)
    low = dict(detail=3, dens=.6)
    # end building (you walk towards its front) and start building
    facade(k, (-13, 36, S), X, 26, -.02, S, {**grey, 'pipe': 11.7}); facade(k, (-13, 58, S), neg(Y), 22, -.02, S, {**grey, **low}); facade(k, (13, 36, S), Y, 22, -.02, S, {**grey, **low})
    facade(k, (12, 0, S), neg(X), 24, -.02, S, {**brown, 'detail': 4, 'dens': .7})
    # left: red brick with a fire escape, then cream plaster with shutters
    facade(k, (-8.5, 5, S), Y, 13, 12, S, {**brick, 'pipe': 12.6}); facade(k, (-24, 5, S), X, 15.5, 12, S, brick)
    facade(k, (-8.9, 18, S), Y, 11, 5, S, {**cream, 'pipe': 10.6}); facade(k, (-8.9, 29, S), neg(X), 15, 5, S, {**cream, **low})
    k.quad('brick_red', (-8.5, 18, 4.5), neg(X), Z, 15.5, 7.5, uvo=(0, 0))
    fh = (50 - 4.4 - 1.25) / 13; fire_escape(k, -8.5, 11.5, 3.6, S + 4.4 + fh + .7, 12, fh, 1)
    # right: limestone, then a lower brown brick house whose roof you look down on
    facade(k, (8.5, 15, S), neg(Y), 10, 6, S, {**stone, 'pipe': 9.6}); facade(k, (8.5, 5, S), X, 15.5, 6, S, {**stone, 'pipe': 15})
    facade(k, (8.9, 29, S), neg(Y), 14, -3, S, {**brown, 'pipe': .5}); facade(k, (24, 29, S), neg(X), 15.1, -3, S, {**brown, **low})
    k.quad('limestone', (24, 15, -3.2), neg(X), Z, 15.5, 9.2)
    # roofs
    roof(k, -12, 12, -16, 0, 0, wall='brick_brown'); roof(k, -13, 13, 36, 58, 0, wall='brick_grey')
    roof(k, 8.9, 24, 15, 29, -3, mat='gravel', par=.7, wall='brick_brown'); roof(k, -24, -8.5, 5, 18, 12, mat='gravel', par=.6, at='far'); roof(k, -24, -8.9, 18, 29, 5, mat='gravel', par=.6, at='far'); roof(k, 8.5, 24, 5, 15, 6, mat='gravel', par=.6, at='far')
    anchor(k, 0, 1); anchor(k, 36, -1)
    # start roof: the walker's things
    k.box('metal_red', (-1.7, -1.6, .13), (.46, .22, .22), .015, .3, 'near'); k.tube('iron', [(-1.86, -1.66, .24), (-1.84, -1.65, .31), (-1.58, -1.57, .31), (-1.54, -1.55, .24)], .011, 6, 'near')
    chair(k, 2.5, -2.2, 0, 2.4, 'cloth_green'); k.box('cloth_red', (2.5, -2.2, .485), (.36, .3, .03), .012, 2.7, 'near')
    ac_unit(k, -7, -6, 0, 1.1, .02); ac_unit(k, -9, -6.1, 0, 1.1, -.03); vent(k, 6, -3, 0, .9); vent(k, 7.2, -8, 0, .6, .15); duct(k, [(9.5, -12, .5), (9.5, -4, .5), (6.5, -4, .5)], .42)
    # end roof: a small lived-in terrace
    hx, hy = 6.2, 49
    k.box('plaster', (hx, hy, 1.5), (5, 5.4, 3.0), .02, atlas='near', skip='z'); k.box('concrete', (hx, hy, 3.06), (5.4, 5.8, .16), .02, atlas='near')
    k.box('door', (hx - 1.2, hy - 2.72, 1.05), (.92, .06, 2.1), .012, atlas='near'); k.box('metal_dark', (hx - .86, hy - 2.78, 1.02), (.05, .06, .16), .01, atlas='near')
    for a, w in ((-1.72, .08), (-.68, .08)): k.box('frame_wood', (hx + a, hy - 2.73, 1.08), (w, .1, 2.18), .008, atlas='near')
    k.box('frame_wood', (hx - 1.2, hy - 2.73, 2.18), (1.12, .1, .09), .008, atlas='near'); k.box('metal_dark', (hx - 1.2, hy - 2.95, 2.5), (.2, .3, .1), .02, atlas='near')
    k.box('frame_wood', (hx + 1, hy - 2.72, 1.5), (1.3, .08, 1.1), .01, atlas='near'); k.quad('glass', (hx + .42, hy - 2.77, 1.02), X, Z, 1.16, .96, 'none', cell=7)
    water_tower(k, -7.6, 51, 0); ac_unit(k, -2.2, 47, 0, 1.15, .04); ac_unit(k, -.3, 47.1, 0, 1.15, -.03)
    duct(k, [(-2.2, 47.6, .5), (-2.2, 55, .5), (3, 55, .5)], .5); vent(k, 2.0, 44, 0, 1.0); vent(k, -4.6, 44.5, 0, .7, .15); vent(k, -4.0, 45.3, 0, .9)
    k.tube('wood', [(-3.6, 41, .72), (-3.6, 41, .755)], .48, 24, 'near'); k.tube('metal_dark', [(-3.6, 41, 0), (-3.6, 41, .72)], .03, 8, 'near'); k.tube('metal_dark', [(-3.6, 41, 0), (-3.6, 41, .03)], .24, 16, 'near')
    chair(k, -4.35, 41.2, 0, 1.3, 'cloth_red'); chair(k, -2.9, 40.7, 0, -1.75, 'cloth_red'); chair(k, -3.3, 42.1, 0, .35, 'cloth_green')
    k.tube('terracotta', [(-3.5, 41.1, .755), (-3.5, 41.1, .86)], .045, 12, 'near', r2=.055); k.box('cloth_cream', (-3.78, 40.86, .77), (.17, .24, .025), .004, .5, 'near')
    for x in (-10.2, -7.4, 4.2, 7.2, 10.2): planter(k, x, 37.0, 0, 1.7, .5, .48, k.rng.uniform(.5, .8))
    for x, y, r in ((3.0, 38.2, .24), (3.6, 38.0, .18), (-5.9, 38.4, .22), (9.6, 45.4, .28)): k.tube('terracotta', [(x, y, 0), (x, y, r * 1.8)], r * .72, 16, 'near', r2=r); k.plants.append(((x, y, r * 1.7), r * 2.6, r * 1.6, 0))
    for x in (-5.4, 5.4): k.tube('iron', [(x, 37.4, 0), (x, 37.4, 3.3)], .035, 8, 'near')
    for x in (-5.4, 1.2): k.tube('iron', [(x, 43.4, 0), (x, 43.4, 3.1)], .035, 8, 'near')
    # lower right roof
    ac_unit(k, 12, 19, -3, 1.3, .03); ac_unit(k, 12, 21.2, -3, 1.3); duct(k, [(13.2, 20, -2.4), (19, 20, -2.4), (19, 26, -2.4)], .55)
    for x, y, h in ((10.5, 24.5, .8), (11.4, 25.3, .6), (15.4, 17.5, 1.0), (10.2, 16.6, .7)): vent(k, x, y, -3, h)
    k.box('brick_brown', (16.5, 24.5, -1.7), (3, 3.4, 2.6), .02, atlas='near', skip='z'); k.box('concrete', (16.5, 24.5, -.33), (3.3, 3.7, .14), .02, atlas='near'); k.box('door', (14.98, 24.2, -1.95), (.06, .92, 2.1), .012, atlas='near')
    # street
    k.quad('asphalt', (-45, -25, S), X, Y, 90, 90, dens=.3, uvo=(0, 0))
    for (x0, y0, x1, y1) in ((-8.6, 5, -5.6, 29), (5.6, 5, 8.6, 29), (-40, 2.6, -5.6, 5.02), (5.6, 2.6, 40, 5.02), (-40, 28.98, -5.6, 31.2), (5.6, 28.98, 40, 31.2), (-40, 33.8, 40, 36.1), (-40, -.1, 40, 1.0)):
        k.box('paving', ((x0 + x1) / 2, (y0 + y1) / 2, S + .07), (x1 - x0, y1 - y0, .16), .03, skip='z', dens=.6)
    for i in range(6): k.quad('paint', (-.07, 6.5 + i * 3.8, S + .012), X, Y, .14, 2.2, dens=.5)
    for i in range(9): k.quad('paint', (-4.9 + i * 1.15, 26.6, S + .012), X, Y, .55, 2.2, dens=.5)
    for i in range(9): k.quad('paint', (-4.9 + i * 1.15, 5.6, S + .012), X, Y, .55, 2.0, dens=.5)
    cols = ['car_white', 'car_blue', 'car_grey', 'car_red', 'car_grey', 'car_white']
    for i, (x, y, r) in enumerate(((-4.4, 12, 0), (-4.45, 17.6, .02), (-4.38, 23.4, 0), (4.4, 10.5, 3.14), (4.45, 20.8, 3.12), (15, 1.9, 1.57), (-19, 32.6, 1.57), (18, 32.5, 1.57))): car(k, x, y, S, r, cols[i % 6])
    for x, y in ((-6.5, 9), (-6.5, 15.4), (-6.6, 21.6), (6.5, 7.6), (6.5, 14.8), (6.6, 22.6), (-12, 34.6), (11, 34.6)): tree(k, x, y, S + .1, k.rng.uniform(5.5, 7.5))
    for x, y, s in ((-6.0, 12.4, 1), (6.0, 18.4, -1), (-6.0, 25.2, 1)): k.tube('iron', [(x, y, S), (x, y, S + 5.6), (x + s * .5, y, S + 6.1), (x + s * 1.4, y, S + 6.2)], .07, 8); k.box('metal_dark', (x + s * 1.5, y, S + 6.16), (.6, .24, .12), .03)
    # cables across the street
    for y, zl, zr in ((16.2, -6.5, -8.0), (21.5, -11.2, -9.6)):
        k.tube('rubber', [(-8.6 + 17.4 * t, y, zl + (zr - zl) * t - 1.0 * 4 * t * (1 - t)) for t in np.linspace(0, 1, 13)], .018, 5, caps=False)
    return k

if __name__ == '__main__':
    k = build(); o, pos = k.pack(2048, 60)
    print({a: round(d, 1) for a, d in o.items()}, 'px per m; charts', len(k.charts))
    t = {}
    for (m, a), d in k.m.items(): t[a] = t.get(a, 0) + sum(len(f) - 2 for f in d['f'])
    print('triangles', t, 'materials', len({m for m, a in k.m}))
