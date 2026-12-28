"""Small mesh kit. Units are metres, z is up, the rope runs along +y.
Every face gets a tiling UV (in metres) and its own place in a lightmap atlas."""
import math, random
import numpy as np

class Kit:
    def __init__(s, seed=7):
        s.m = {}          # material -> dict of lists
        s.charts = []     # [w, h, density, atlas]
        s.rng = random.Random(seed)

    def chart(s, w, h, atlas, dens):
        s.charts.append([w, h, dens, atlas]); return len(s.charts) - 1

    def face(s, mat, pts, nrm, uv, luv, ch, atlas):
        d = s.m.setdefault((mat, atlas), dict(v=[], n=[], uv=[], lu=[], ch=[], f=[]))
        b = len(d['v'])
        d['v'] += pts; d['n'] += nrm; d['uv'] += uv; d['lu'] += luv; d['ch'] += [ch] * len(pts)
        d['f'].append(tuple(range(b, b + len(pts))))

    def quad(s, mat, o, u, v, w, h, atlas='far', dens=1.0, ch=None, co=(0, 0), uvo=(0, 0), cell=None):
        """Rectangle at o, along unit vectors u and v. Its normal is u x v."""
        o, u, v = map(np.asarray, (o, u, v)); n = tuple(np.cross(u, v))
        if ch is None: ch = s.chart(w, h, atlas, dens)
        P = [(0, 0), (w, 0), (w, h), (0, h)]
        # cell: this pane shows one of the 8 room pictures
        uv = [(a + uvo[0], b + uvo[1]) for a, b in P] if cell is None else [((cell + .02 + .96 * a / w) / 8, b / h) for a, b in P]
        s.face(mat, [tuple(o + u * a + v * b) for a, b in P], [n] * 4, uv, [(a + co[0], b + co[1]) for a, b in P], ch, atlas)

    def box(s, mat, c, size, bevel=0.0, rot=0.0, atlas='far', dens=1.0, skip='', tilt=None, uvs=1.0):
        """Box with rounded edges. c is its centre. skip: any of 'xXyYzZ' (lower case = minus side)."""
        hx = np.array(size) / 2; b = min(bevel, hx.min() * .45)
        R = np.array([[math.cos(rot), -math.sin(rot), 0], [math.sin(rot), math.cos(rot), 0], [0, 0, 1]])
        if tilt is not None: R = R @ tilt
        c = np.array(c); jit = (s.rng.random() * 3, s.rng.random() * 3); grain = mat in ('wood', 'door', 'shutter', 'frame_wood', 'frame_white', 'frame_dark')
        T = lambda p: tuple(R @ np.array(p) + c); N = lambda n: tuple(R @ np.array(n))
        ax = {'x': (0, -1), 'X': (0, 1), 'y': (1, -1), 'Y': (1, 1), 'z': (2, -1), 'Z': (2, 1)}
        inner = hx - b
        for k, (a, sg) in ax.items():
            if k in skip: continue
            p, q = [(1, 2), (2, 0), (0, 1)][a]
            if sg < 0: p, q = q, p
            ch = s.chart(2 * hx[p], 2 * hx[q], atlas, dens)
            def vert(i, j, lvl):  # lvl 0 on this face, 1/2 on the neighbour across p/q
                x = np.zeros(3); x[a] = sg * hx[a]; x[p] = i * inner[p]; x[q] = j * inner[q]
                n = np.zeros(3); n[a] = sg
                if lvl == 1: x[p] = i * hx[p]; x[a] = sg * inner[a]; n = np.zeros(3); n[p] = i
                if lvl == 2: x[q] = j * hx[q]; x[a] = sg * inner[a]; n = np.zeros(3); n[q] = j
                # horizontal faces map (x,y); vertical ones keep z as the up direction of the texture
                uv = {0: (x[1], x[2]), 1: (x[0], x[2]), 2: (x[0], x[1])}[a]
                if grain and ({0: hx[1] > hx[2], 1: hx[0] > hx[2], 2: hx[0] > hx[1]}[a]): uv = uv[::-1]      # wood grain runs along the board
                return T(x), N(n), (uv[0] * uvs + jit[0], uv[1] * uvs + jit[1]), (x[p] + hx[p], x[q] + hx[q])
            def add(vs): s.face(mat, [v[0] for v in vs], [v[1] for v in vs], [v[2] for v in vs], [v[3] for v in vs], ch, atlas)
            add([vert(-1, -1, 0), vert(1, -1, 0), vert(1, 1, 0), vert(-1, 1, 0)])
            if b <= 0: continue
            if a in (0, 1) or True:
                if a < p: add([vert(1, -1, 0), vert(1, -1, 1), vert(1, 1, 1), vert(1, 1, 0)]); add([vert(-1, 1, 0), vert(-1, 1, 1), vert(-1, -1, 1), vert(-1, -1, 0)])
                if a < q: add([vert(1, 1, 0), vert(1, 1, 2), vert(-1, 1, 2), vert(-1, 1, 0)]); add([vert(-1, -1, 0), vert(-1, -1, 2), vert(1, -1, 2), vert(1, -1, 0)])
                if a == 2:
                    add([vert(1, 1, 0), vert(1, 1, 1), vert(1, 1, 2)]); add([vert(-1, -1, 0), vert(-1, -1, 1), vert(-1, -1, 2)])
                    add([vert(1, -1, 0), vert(1, -1, 2), vert(1, -1, 1)]); add([vert(-1, 1, 0), vert(-1, 1, 2), vert(-1, 1, 1)])

    def tube(s, mat, pts, r, seg=8, atlas='far', dens=1.0, caps=True, r2=None):
        """Round pipe through the points."""
        pts = [np.array(p, float) for p in pts]; rings = []; L = 0
        ref = np.array([0, 0, 1.]) if abs((pts[1] - pts[0])[2]) < .9 * np.linalg.norm(pts[1] - pts[0]) else np.array([1., 0, 0])
        for i, p in enumerate(pts):
            t = pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]; t /= np.linalg.norm(t)
            x = np.cross(ref, t); x /= np.linalg.norm(x); y = np.cross(t, x)
            if i: L += np.linalg.norm(p - pts[i - 1])
            rr = r if r2 is None else r + (r2 - r) * i / (len(pts) - 1)
            rings.append([(tuple(p + rr * (x * math.cos(a) + y * math.sin(a))), tuple(x * math.cos(a) + y * math.sin(a)), (a * r, L))
                          for a in [2 * math.pi * k / seg for k in range(seg + 1)]])
        ch = s.chart(2 * math.pi * r, L, atlas, dens)
        for i in range(len(rings) - 1):
            for k in range(seg):
                q = [rings[i][k], rings[i][k + 1], rings[i + 1][k + 1], rings[i + 1][k]]
                s.face(mat, [v[0] for v in q], [v[1] for v in q], [v[2] for v in q], [v[2] for v in q], ch, atlas)
        if caps:
            for ring, sg in ((rings[0], -1), (rings[-1], 1)):
                c = np.mean([v[0] for v in ring[:-1]], 0); n = np.array(ring[0][1]); m = np.array(ring[seg // 4][1]); nn = tuple(sg * np.cross(n, m) / max(1e-6, np.linalg.norm(np.cross(n, m))))
                ch = s.chart(2 * r, 2 * r, atlas, dens); vs = ring[:-1] if sg > 0 else ring[:-1][::-1]
                uv = [(r + float(np.dot(np.array(v[0]) - c, n)), r + float(np.dot(np.array(v[0]) - c, m))) for v in vs]
                s.face(mat, [v[0] for v in vs], [nn] * seg, uv, uv, ch, atlas)

    def pack(s, size, base, pad=2):
        """Shelf packing. Returns pixels per metre used for each atlas and chart positions."""
        out = {}; pos = [None] * len(s.charts)
        for at in sorted({c[3] for c in s.charts}):
            ids = [i for i, c in enumerate(s.charts) if c[3] == at]; d = base
            while True:
                dim = {i: (max(1, math.ceil(s.charts[i][0] * d * s.charts[i][2])), max(1, math.ceil(s.charts[i][1] * d * s.charts[i][2]))) for i in ids}
                rot = {i: dim[i][1] > dim[i][0] for i in ids}
                order = sorted(ids, key=lambda i: -min(dim[i])); x = y = 0; sh = 0; ok = True
                for i in order:
                    w, h = max(dim[i]) + 1 + 2 * pad, min(dim[i]) + 1 + 2 * pad
                    if w > size: ok = False; break
                    if x + w > size: x = 0; y += sh; sh = 0
                    if y + h > size: ok = False; break
                    pos[i] = (x + pad, y + pad, rot[i], d * s.charts[i][2], dim[i]); x += w; sh = max(sh, h)
                if ok: break
                d *= .96
            out[at] = d
        return out, pos

    def arrays(s, size, pos):
        for (mat, atlas), d in s.m.items():
            lu = np.zeros((len(d['v']), 2))
            for k, (c, uv) in enumerate(zip(d['ch'], d['lu'])):
                X, Y, r, den, dim = pos[c]; w, h, _, _ = s.charts[c]
                # stretch to whole pixels so that every edge sits on a pixel centre
                a = uv[0] / max(w, 1e-6) * dim[0]; b = uv[1] / max(h, 1e-6) * dim[1]
                if r: a, b = b, a
                lu[k] = ((X + .5 + a) / size, (Y + .5 + b) / size)
            yield mat, atlas, np.array(d['v']), np.array(d['n']), np.array(d['uv']), lu, d['f']
