"""Renders the studio's sample media procedurally (no third-party imagery)."""
import os, subprocess, sys
import numpy as np
from PIL import Image

OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)
rng = np.random.default_rng(7)

def norm(v):
    return v / np.linalg.norm(v, axis=-1, keepdims=True)

def save(img, name, q=90):
    a = np.clip(img * 255, 0, 255).astype(np.uint8)
    Image.fromarray(a).save(os.path.join(OUT, name), quality=q)

def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)

# ---------------- Orbit (video) ----------------
W, H, FPS, SECS = 960, 540, 30, 8
ys, xs = np.mgrid[0:H, 0:W].astype(np.float32)
u = (xs - W / 2) / (H / 2)
v = (ys - H / 2) / (H / 2)
stars = np.zeros((H, W), np.float32)
idx = rng.integers(0, H * W, 900)
stars.flat[idx] = rng.random(900) ** 3
phase = rng.random(900) * 6.28

def planet_frame(t):
    img = np.zeros((H, W, 3), np.float32)
    # stars twinkle
    s = stars.copy()
    s.flat[idx] *= 0.6 + 0.4 * np.sin(phase + t * 3)
    img += s[..., None] * np.array([0.9, 0.92, 1.0])
    cx, cy, R = -0.15, 0.02, 0.62
    px, py = u - cx, v - cy
    r2 = px * px + py * py
    inside = r2 < R * R
    pz = np.sqrt(np.clip(R * R - r2, 0, None))
    n = np.stack([px, py, pz], -1) / R
    light = norm(np.array([-0.75, -0.45, 0.55]))
    lam = np.clip((n * light).sum(-1), 0, 1)
    # rotate surface coordinates around the y axis
    ang = t * (2 * np.pi / SECS)
    ca, sa = np.cos(ang), np.sin(ang)
    x2 = n[..., 0] * ca + n[..., 2] * sa
    z2 = -n[..., 0] * sa + n[..., 2] * ca
    y2 = n[..., 1]
    land = (np.sin(x2 * 5.1 + np.sin(y2 * 4 + z2 * 3) * 1.6) * np.cos(y2 * 3.3 - z2 * 4.4) + 0.45 * np.sin(z2 * 9 + x2 * 6)) > 0.25
    bands = 0.5 + 0.5 * np.sin(y2 * 18 + np.sin(x2 * 3 + z2 * 2) * 1.2)
    ocean = np.array([0.10, 0.22, 0.42]) + 0.05 * bands[..., None]
    ground = np.array([0.62, 0.55, 0.42]) * (0.75 + 0.35 * bands[..., None])
    alb = np.where(land[..., None], ground, ocean)
    cloud = smooth(0.55, 0.9, 0.5 + 0.5 * np.sin(x2 * 7 + y2 * 11 + np.cos(z2 * 5 + t * 0.6) * 2))
    alb = alb * (1 - cloud[..., None] * 0.8) + cloud[..., None] * 0.95
    spec = np.clip((n * norm(light + np.array([0, 0, 1]))).sum(-1), 0, 1) ** 40 * (~land) * 0.6
    col = alb * (0.03 + 1.05 * lam[..., None]) + spec[..., None]
    rim = (1 - n[..., 2]) ** 3 * (0.3 + 0.7 * lam)
    col += rim[..., None] * np.array([0.35, 0.6, 1.0]) * 0.8
    img = np.where(inside[..., None], col, img)
    # atmosphere halo outside the disc
    d = np.sqrt(r2)
    halo = np.clip(1 - (d - R) / 0.12, 0, 1) ** 2 * (d > R) * 0.45
    img += halo[..., None] * np.array([0.3, 0.55, 1.0])
    # moon orbiting on a tilted ellipse, passing in front and behind
    ma = ang * 1.0 + 1.2
    mx, my, mz = cx + np.cos(ma) * 1.15, cy + np.sin(ma) * 0.22 - 0.05, np.sin(ma)
    mr = 0.085 * (1 + 0.15 * mz)
    qx, qy = u - mx, v - my
    q2 = qx * qx + qy * qy
    mi = q2 < mr * mr
    mn = np.stack([qx, qy, np.sqrt(np.clip(mr * mr - q2, 0, None))], -1) / mr
    ml = np.clip((mn * light).sum(-1), 0, 1)
    crater = 0.8 + 0.2 * np.sin(mn[..., 0] * 13) * np.sin(mn[..., 1] * 11)
    mcol = np.array([0.78, 0.76, 0.72]) * (0.02 + ml[..., None]) * crater[..., None]
    front = mz > 0
    occl = inside & (not front)
    img = np.where((mi & ~occl)[..., None], mcol, img)
    return np.clip(img, 0, 1)

frames_dir = os.path.join(OUT, '_frames')
os.makedirs(frames_dir, exist_ok=True)
for f in range(FPS * SECS):
    im = planet_frame(f / FPS)
    save(im, f'_frames/f{f:04d}.png')
    if f == 45:
        save(im, 'orbit.jpg', 86)
subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-framerate', str(FPS), '-i', os.path.join(frames_dir, 'f%04d.png'),
                '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'slow', '-crf', '20', '-movflags', '+faststart',
                os.path.join(OUT, 'orbit.mp4')], check=True)
for fn in os.listdir(frames_dir):
    os.remove(os.path.join(frames_dir, fn))
os.rmdir(frames_dir)
print('orbit done')

# ---------------- Still life ----------------
W, H = 1200, 800
ys, xs = np.mgrid[0:H, 0:W].astype(np.float32)
cam = np.array([0, 1.25, -5.2])
d = norm(np.stack([(xs - W / 2) / H * 1.1, -(ys - H / 2) / H * 1.1 - 0.12, np.ones_like(xs)], -1))
spheres = [(np.array([-1.35, 0.8, 0.6]), 0.8, np.array([0.92, 0.9, 0.86])),
           (np.array([0.45, 1.15, 1.4]), 1.15, np.array([0.85, 0.85, 0.88])),
           (np.array([1.55, 0.45, -0.3]), 0.45, np.array([0.95, 0.93, 0.9]))]
lightp = np.array([-4.0, 6.0, -3.0])

def hit_spheres(o, dirs):
    tbest = np.full(dirs.shape[:-1], np.inf)
    sid = np.full(dirs.shape[:-1], -1)
    for i, (c, r, _) in enumerate(spheres):
        oc = o - c
        b = (oc * dirs).sum(-1)
        cc = (oc * oc).sum(-1) - r * r
        disc = b * b - cc
        t = -b - np.sqrt(np.clip(disc, 0, None))
        ok = (disc > 0) & (t > 1e-3) & (t < tbest)
        tbest = np.where(ok, t, tbest)
        sid = np.where(ok, i, sid)
    return tbest, sid

t_s, sid = hit_spheres(cam, d)
t_p = np.where(d[..., 1] < 0, -cam[1] / d[..., 1], np.inf)
img = np.zeros((H, W, 3), np.float32)
# backdrop: soft studio gradient
bgv = 0.06 + 0.10 * np.clip(1 - ys / H, 0, 1) ** 1.5
img[:] = bgv[..., None] * np.array([1.0, 0.98, 0.95])

def shadow(p, samples=10):
    acc = np.zeros(p.shape[:-1], np.float32)
    for k in range(samples):
        jitter = rng.normal(0, 0.55, 3)
        L = norm(lightp + jitter - p)
        ts, _ = hit_spheres(p + L * 1e-3, L)
        acc += np.isinf(ts)
    return acc / samples

floor = np.isfinite(t_p) & (t_p < t_s)
P = cam + d * np.where(floor, t_p, 0)[..., None]
sh = shadow(P[floor], 12)
fl = 0.18 + 0.55 * sh
ao = np.ones(floor.sum(), np.float32)
for c, r, _ in spheres:
    dist = np.linalg.norm(P[floor] - c, axis=-1) - r
    ao *= np.clip(0.35 + dist * 0.9, 0, 1) ** 0.5 * 0.65 + 0.35
fade = np.exp(-np.maximum(t_p[floor] - 4, 0) * 0.12)
img[floor] = (fl * ao * fade)[..., None] * np.array([0.86, 0.82, 0.76]) + (1 - fade)[..., None] * img[floor] * 0.6
sp = np.isfinite(t_s) & ~floor
P = cam + d * np.where(sp, t_s, 0)[..., None]
for i, (c, r, alb) in enumerate(spheres):
    m = sp & (sid == i)
    p = P[m]
    n = norm(p - c)
    L = norm(lightp - p)
    lam = np.clip((n * L).sum(-1), 0, 1)
    sh = shadow(p + n * 1e-3, 10)
    V = norm(cam - p)
    Hh = norm(L + V)
    spec = np.clip((n * Hh).sum(-1), 0, 1) ** 60
    bounce = np.clip(-n[..., 1], 0, 1) * 0.12
    rimv = (1 - np.clip((n * V).sum(-1), 0, 1)) ** 3 * 0.12
    col = alb * (0.05 + 0.9 * lam * sh + bounce)[..., None] + (spec * sh * 0.9 + rimv)[..., None]
    img[m] = col
save(np.clip(img, 0, 1) ** (1 / 1.1), 'still-life.jpg', 90)
print('still life done')

# ---------------- Dunes ----------------
W, H = 1200, 750
ys, xs = np.mgrid[0:H, 0:W].astype(np.float32)
X, Y = xs / W, ys / H
sky = np.stack([0.98 - 0.5 * Y, 0.62 - 0.45 * Y, 0.38 - 0.3 * Y], -1)
sky = np.clip(sky * (1 - 0.5 * (1 - Y) ** 2)[..., None] + np.array([0.02, 0.0, 0.06]) * (1 - Y)[..., None], 0, 1)
sx, sy = 0.68, 0.42
sd = np.sqrt(((X - sx) * W / H) ** 2 + (Y - sy) ** 2)
img = sky + np.clip(1 - sd / 0.075, 0, 1)[..., None] ** 0.4 * np.array([1.0, 0.95, 0.8])
img += (np.exp(-sd * 7) * 0.45)[..., None] * np.array([1.0, 0.7, 0.4])
layers = [(0.50, 0.05, 2.2, 0.62), (0.58, 0.07, 3.1, 0.45), (0.68, 0.09, 1.7, 0.3), (0.80, 0.11, 2.6, 0.16), (0.92, 0.12, 1.3, 0.06)]
for k, (base, amp, freq, haze) in enumerate(layers):
    ph = k * 1.7
    ridge = base - amp * (0.6 * np.abs(np.sin(X * freq * np.pi + ph)) + 0.4 * np.sin(X * freq * 2.3 + ph * 2))
    m = Y > ridge
    slope = np.cos(X * freq * np.pi + ph) * np.sign(np.sin(X * freq * np.pi + ph))
    lit = np.clip(0.5 + 0.7 * slope * (1 if X.mean() < sx else 1), 0, 1)
    depth = np.clip((Y - ridge) / 0.25, 0, 1)
    sand = np.array([0.80, 0.45, 0.22]) * (0.25 + 0.75 * lit)[..., None] * (1 - 0.55 * depth)[..., None]
    ripples = 0.04 * np.sin((Y - ridge) * 260 + X * 40 + k)[..., None]
    col = sand + ripples * (k > 2)
    col = col * (1 - haze) + np.array([0.95, 0.6, 0.38]) * haze
    img = np.where(m[..., None], col, img)
save(np.clip(img, 0, 1), 'dunes.jpg', 90)
print('dunes done')

# ---------------- Corridor ----------------
W = H = 1000
ys, xs = np.mgrid[0:H, 0:W].astype(np.float32)
dx = (xs - W / 2) / (W / 2) * 0.8
dy = -(ys - H / 2) / (H / 2) * 0.8
dz = np.ones_like(dx)
with np.errstate(divide='ignore', invalid='ignore'):
    tx = np.where(np.abs(dx) > 1e-6, 1.0 / np.abs(dx), np.inf)
    ty = np.where(np.abs(dy) > 1e-6, 1.0 / np.abs(dy), np.inf)
t = np.minimum(tx, ty)
z = t * dz
wallx = tx < ty
uu = np.where(wallx, dy * t, dx * t)
tile_u = np.abs(((uu + 1) * 2) % 1 - 0.5)
tile_z = np.abs((z * 0.75) % 1 - 0.5)
grout = (tile_u > 0.47) | (tile_z > 0.47)
arch = (np.abs((z % 4) - 2) < 0.12)
light = np.exp(-z * 0.11)
end = np.exp(-np.sqrt(dx * dx + dy * dy) * 9) * 1.4
base = np.where(grout, 0.25, 0.85)
base = np.where(arch, 1.0, base)
floorm = (~wallx) & (dy < 0)
ceil = (~wallx) & (dy > 0)
shade = np.where(floorm, 0.9, np.where(ceil, 0.45, 0.7))
col = (base * shade * light)[..., None] * np.array([0.85, 0.88, 0.95])
col += end[..., None] * np.array([1.0, 0.97, 0.9])
save(np.clip(col, 0, 1), 'corridor.jpg', 90)
print('corridor done')
