"""Paints the evening sky (own work, no outside pictures). Writes sky.npy: linear light, 2048x1024, Blender axes."""
import sys, numpy as np
AZ, EL = np.radians(41), np.radians(23)     # sun: to the right of the walking direction (+y), low
SUN = np.array([np.sin(AZ) * np.cos(EL), np.cos(AZ) * np.cos(EL), np.sin(EL)])

def noise(rs, n, lo, slope):
    """Noise that repeats without a seam."""
    f = np.hypot(np.fft.fftfreq(n)[:, None], np.fft.fftfreq(n)[None]) * n
    k = np.where(f < lo, 0, np.maximum(f, 1) ** -slope); r = np.fft.ifft2(np.fft.fft2(rs.standard_normal((n, n))) * k).real
    return r / r.std()

def make(W=2048, H=1024):
    v, u = np.mgrid[0:H, 0:W]; el = (0.5 - (v + .5) / H) * np.pi; az = ((u + .5) / W - .5) * 2 * np.pi   # centre column looks along +y
    d = np.stack([np.sin(az) * np.cos(el), np.cos(az) * np.cos(el), np.sin(el)], -1); mu = np.clip(d @ SUN, -1, 1); z = np.maximum(d[..., 2], 0)
    L = lambda a, b, t: np.array(a) * (1 - t[..., None]) + np.array(b) * t[..., None]
    low = L((.50, .47, .56), (1.45, .82, .40), np.clip(mu * .5 + .5, 0, 1) ** 2.6)
    sky = L((.10, .19, .40), (0, 0, 0), np.zeros_like(z)); t = np.exp(-z * 4.2); sky = sky * (1 - t[..., None]) + low * t[..., None]
    sky = sky + np.array([1.0, .62, .30]) * (np.exp((mu - 1) * 9) * .55 + np.exp((mu - 1) * 70) * 1.1 + np.exp((mu - 1) * 900) * 5)[..., None]
    # clouds on a flat layer, stretched toward the horizon
    rs = np.random.default_rng(11); T = 1024; n = noise(rs, T, 5, 1.75); n2 = noise(rs, T, 2, 2.2)
    zz = np.maximum(d[..., 2], .02) + .12; px = (d[..., 0] / zz * 85 + 500) % T; py = (d[..., 1] / zz * 190 + 200) % T
    from scipy.ndimage import map_coordinates as mc
    s = lambda a, ox=0, oy=0: mc(a, [(py + oy) % T, (px + ox) % T], order=1, mode='grid-wrap')
    dens = np.clip((s(n) + .55 * s(n2) - .55) * .42, 0, 1); toward = np.clip((s(n, 9 * SUN[0], 14 * SUN[1]) + .55 * s(n2, 9 * SUN[0], 14 * SUN[1]) - .55) * .42, 0, 1)
    edge = np.clip(z * 9, 0, 1) ; a = (1 - np.exp(-dens * 2.6)) * edge * .8
    lit = np.exp(-toward * 1.7) * (.35 + .9 * np.exp((mu - 1) * 2.2))
    cloud = np.array([.33, .34, .44]) + np.array([1.7, 1.0, .58]) * lit[..., None]
    sky = sky * (1 - a[..., None]) + cloud * a[..., None]
    g = np.clip(-d[..., 2] * 14, 0, 1)[..., None]; sky = sky * (1 - g) + np.array([.17, .15, .14]) * g     # below the horizon
    return sky.astype(np.float32)

if __name__ == '__main__':
    s = make(); np.save(sys.argv[1], s)
    from PIL import Image
    x = s * .62; x = x * (2.51 * x + .03) / (x * (2.43 * x + .59) + .14); Image.fromarray((np.clip(x, 0, 1) ** (1 / 2.2) * 255).astype('uint8')).save(sys.argv[1] + '.png')
