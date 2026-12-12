"""Builds the Assetto Corsa track 'Coppa Selva di Fasano' (SS172 dei Trulli, Fasano -> Selva).
Inputs : data/ss172.json (road centreline lon/lat from Overture Maps / OSM),
         data/dem.npz    (AWS Terrain Tiles, z15)
Output : build/coppa_selva_fasano/  (copy into assettocorsa/content/tracks/)
"""
import json, math, os, sys, shutil, argparse
import numpy as np
from scipy.ndimage import gaussian_filter1d, map_coordinates
from scipy.spatial import cKDTree
from PIL import Image, ImageDraw
sys.path.insert(0, os.path.dirname(__file__))
import kn5, textures as T

ap = argparse.ArgumentParser()
ap.add_argument('--start', default='40.8301,17.3503', help='lat,lon of start line')
ap.add_argument('--length', type=float, default=5500.0, help='race length in metres (if --finish not given)')
ap.add_argument('--finish', default='40.7890,17.3445', help='lat,lon of finish line')
args = ap.parse_args()

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NAME = 'coppa_selva_fasano'
OUT = os.path.join(ROOT, 'build', NAME)
HW = 3.5            # road half width (m)
SHO = 1.6           # shoulder width
PRE, POST = 140.0, 260.0  # road before start / after finish

# ---------------------------------------------------------------- DEM
D = np.load(os.path.join(ROOT, 'data', 'dem.npz'))
DEM = D['dem']; TX0, TY0, Z = int(D['tx0']), int(D['ty0']), int(D['z'])
def ll2px(lon, lat):
    n = 2 ** Z
    x = (lon + 180) / 360 * n; y = (1 - np.arcsinh(np.tan(np.radians(lat))) / np.pi) / 2 * n
    return (x - TX0) * 256, (y - TY0) * 256
route = json.load(open(os.path.join(ROOT, 'data', 'ss172.json')))
P = np.array(route['pts'])  # lon, lat
LAT0, LON0 = map(float, args.start.split(','))
R = 6371000.0; KX = math.cos(math.radians(LAT0)) * math.pi / 180 * R; KY = math.pi / 180 * R
def ll2en(lon, lat): return (np.asarray(lon) - LON0) * KX, (np.asarray(lat) - LAT0) * KY
def en2ll(e, n): return LON0 + np.asarray(e) / KX, LAT0 + np.asarray(n) / KY
def dem_at(e, n):
    lon, lat = en2ll(e, n); x, y = ll2px(lon, lat)
    return map_coordinates(DEM, [np.asarray(y) - 0.5, np.asarray(x) - 0.5], order=1, mode='nearest')

# ---------------------------------------------------------------- centreline
E, N = ll2en(P[:, 0], P[:, 1])
seg = np.hypot(np.diff(E), np.diff(N)); s = np.r_[0, np.cumsum(seg)]
def resample(s, *arrs, step):
    t = np.arange(0, s[-1], step); return t, [np.interp(t, s, a) for a in arrs]
t, (E, N) = resample(s, E, N, step=1.0)
E = gaussian_filter1d(E, 5, mode='nearest'); N = gaussian_filter1d(N, 5, mode='nearest')
s = np.r_[0, np.cumsum(np.hypot(np.diff(E), np.diff(N)))]
s_start = s[np.argmin(np.hypot(E, N))]
if args.finish:
    la, lo = map(float, args.finish.split(',')); fe, fn = ll2en(lo, la)
    s_fin = s[np.argmin(np.hypot(E - fe, N - fn))]
else:
    s_fin = s_start + args.length
s0, s1 = max(0, s_start - PRE), min(s[-1], s_fin + POST)
t = np.arange(s0, s1, 2.0)
E, N = np.interp(t, s, E), np.interp(t, s, N); t = t - s_start   # t = distance from start line
H = gaussian_filter1d(dem_at(E, N), 12, mode='nearest')          # ~24 m smoothing of the profile
race_len = s_fin - s_start
print(f'race length {race_len:.0f} m, start alt {np.interp(0, t, H):.0f} m, finish alt {np.interp(race_len, t, H):.0f} m')

def ac(e, h, n):  # local (east, up, north) -> AC (x, y, z)  (AC is Y-up, right handed; north = -Z)
    return np.stack([e, h, -n], -1)
CL = ac(E, H, N)
d = np.gradient(CL, axis=0); d /= np.linalg.norm(d, axis=1, keepdims=True)
up = np.array([0, 1, 0.])
right = np.cross(d, up); right[:, 1] = 0; right /= np.linalg.norm(right, axis=1, keepdims=True)
# curvature check
ang = np.unwrap(np.arctan2(d[:, 2], d[:, 0])); curv = np.abs(np.gradient(ang, t))
print(f'min radius {1 / curv.max():.1f} m')

# ---------------------------------------------------------------- mesh helpers
def strip_mesh(rows_pos, rows_uv, nrm=None):
    """rows_pos: (L, K, 3) grid of vertices -> pos, nrm, uv, tan, tri index list (both windings)."""
    L, K, _ = rows_pos.shape
    pos = rows_pos.reshape(-1, 3); uv = rows_uv.reshape(-1, 2)
    if nrm is None:
        dl = np.gradient(rows_pos, axis=0); dk = np.gradient(rows_pos, axis=1)
        nr = np.cross(dk, dl) if K > 1 else np.zeros_like(rows_pos)
        nr /= np.linalg.norm(nr, axis=-1, keepdims=True) + 1e-9
        nr[nr[..., 1] < 0] *= -1
        nrm = nr.reshape(-1, 3)
    tan = np.gradient(rows_pos, axis=0).reshape(-1, 3); tan /= np.linalg.norm(tan, axis=1, keepdims=True) + 1e-9
    i = np.arange(L - 1)[:, None] * K + np.arange(K - 1)[None, :]
    a, b, c, dd = i, i + 1, i + K, i + K + 1
    tris = np.stack([a, c, b, b, c, dd], -1).reshape(-1, 3)
    # orient every triangle counter-clockwise seen from above (AC/three.js: right-handed, Y-up, CCW = front)
    A, B, C = pos[tris[:, 0]], pos[tris[:, 1]], pos[tris[:, 2]]
    flip = np.cross(B - A, C - A)[:, 1] < 0
    tris[flip] = tris[flip][:, ::-1]
    return pos, nrm, uv, tan, tris

def both_sides(tris): return np.concatenate([tris, tris[:, ::-1]], 0)

meshes = []
def add_mesh(name, mat, pos, nrm, uv, tan, tris, double=True, **kw):
    tris = both_sides(tris) if double else tris
    # split into <=65535-vertex chunks along triangle order
    if len(pos) <= 65000:
        meshes.append(kn5.Mesh(name, mat, pos, nrm, uv, tan, tris, **kw)); return
    order = np.arange(len(tris)); chunk = 0; start = 0
    while start < len(tris):
        used = {}; sel = []
        for ti in range(start, len(tris)):
            new = [v for v in tris[ti] if v not in used]
            if len(used) + len(new) > 64000: break
            for v in new: used[v] = len(used)
            sel.append(ti)
        start = sel[-1] + 1
        rev = np.array(list(used.keys()))
        remap = np.vectorize(used.get)(tris[sel])
        meshes.append(kn5.Mesh(f'{name}_{chunk}', mat, pos[rev], nrm[rev], uv[rev], tan[rev], remap, **kw)); chunk += 1

# ---------------------------------------------------------------- materials / textures
tex = [('asphalt.png', T.asphalt_road()), ('grass.png', T.grass()), ('dirt.png', T.dirt()), ('rock.png', T.rock()),
       ('sea.png', T.sea()), ('white.png', T.white()), ('guardrail.png', T.guardrail()), ('tree.png', T.tree())]
mats = [kn5.Material('road', textures={'txDiffuse': 'asphalt.png'}, props={'ksSpecular': 0.12, 'ksSpecularEXP': 25}),
        kn5.Material('grass', textures={'txDiffuse': 'grass.png'}),
        kn5.Material('shoulder', textures={'txDiffuse': 'dirt.png'}),
        kn5.Material('far', textures={'txDiffuse': 'rock.png'}),
        kn5.Material('sea', textures={'txDiffuse': 'sea.png'}, props={'ksSpecular': 0.4, 'ksSpecularEXP': 60}),
        kn5.Material('paint', textures={'txDiffuse': 'white.png'}),
        kn5.Material('guardrail', textures={'txDiffuse': 'guardrail.png'}, props={'ksSpecular': 0.5, 'ksSpecularEXP': 40}),
        kn5.Material('tree', shader='ksPerPixelAT', textures={'txDiffuse': 'tree.png'}, alpha_tested=True,
                     props={'ksAmbient': 0.5, 'ksDiffuse': 0.5, 'ksSpecular': 0.0})]
M = {m.name: i for i, m in enumerate(mats)}

# ---------------------------------------------------------------- road + shoulders
L = len(t)
camber = 0.02
offs = np.array([-HW, -HW / 2, 0, HW / 2, HW])
rows = CL[:, None, :] + offs[None, :, None] * right[:, None, :]
rows[..., 1] -= camber * np.abs(offs)[None, :]
uv = np.stack(np.broadcast_arrays(((offs + HW) / (2 * HW))[None, :], (t / 12.0)[:, None]), -1)
CH = 600  # rows per chunk (~1.2 km)
for k, a in enumerate(range(0, L - 1, CH)):
    sl = slice(a, min(L, a + CH + 1))
    add_mesh(f'1ROAD_{k}', M['road'], *strip_mesh(rows[sl], uv[sl]), double=False)
for side, sg in (('L', -1), ('R', 1)):
    o = np.array([HW, HW + SHO]) * sg
    rr = CL[:, None, :] + o[None, :, None] * right[:, None, :]
    rr[..., 1] -= np.array([camber * HW, camber * HW + 0.12])[None, :]
    if sg < 0: rr = rr[:, ::-1]
    u2 = np.stack(np.broadcast_arrays(np.array([0, 0.4])[None, :], (t / 4)[:, None]), -1)
    for k, a in enumerate(range(0, L - 1, CH)):
        sl = slice(a, min(L, a + CH + 1))
        add_mesh(f'1SHOULDER_{side}{k}', M['shoulder'], *strip_mesh(rr[sl], u2[sl]))

# ---------------------------------------------------------------- terrain (physics, 4 m grid, 320 m corridor)
dense_s = np.arange(t[0], t[-1], 1.0)
dense = np.stack([np.interp(dense_s, t, E), np.interp(dense_s, t, N)], 1)
dense_h = np.interp(dense_s, t, H)
kd = cKDTree(dense)
def terrain_h(ge, gn):
    dist, idx = kd.query(np.stack([ge.ravel(), gn.ravel()], 1))
    dem = dem_at(ge.ravel(), gn.ravel())
    road = dense_h[idx] - camber * HW - 0.18
    w = np.clip((dist - (HW + SHO)) / 30.0, 0, 1); w = w * w * (3 - 2 * w)
    h = road * (1 - w) + dem * w
    h[dist < HW + SHO] = road[dist < HW + SHO] - 0.25
    return h.reshape(ge.shape), dist.reshape(ge.shape)
CORR = 320.0; STEP = 4.0; TILE = 100  # cells per tile
e0, e1 = E.min() - CORR, E.max() + CORR; n0, n1 = N.min() - CORR, N.max() + CORR
ge_all = np.arange(e0, e1 + STEP, STEP); gn_all = np.arange(n0, n1 + STEP, STEP)
nt = 0
for ie in range(0, len(ge_all) - 1, TILE):
    for jn in range(0, len(gn_all) - 1, TILE):
        ge, gn = np.meshgrid(ge_all[ie:ie + TILE + 1], gn_all[jn:jn + TILE + 1])
        dist = kd.query(np.stack([ge.ravel(), gn.ravel()], 1))[0].reshape(ge.shape)
        if dist.min() > CORR: continue
        h, dist = terrain_h(ge, gn)
        grid = ac(ge, h, gn)                      # (rows=north, cols=east)
        uvg = np.stack([ge / 8.0, gn / 8.0], -1)
        pos, nrm, uvv, tan, tris = strip_mesh(grid, uvg)
        keep = dist.ravel() <= CORR + STEP * 2
        tris = tris[keep[tris].all(1)]
        if len(tris) == 0: continue
        add_mesh(f'1GRASS_{nt}', M['grass'], pos, nrm, uvv, tan, tris); nt += 1
print('terrain tiles', nt)

# ---------------------------------------------------------------- far terrain (visual only) + sea
FSTEP = 40.0
lon_a, lat_a = TX0 * 256, TY0 * 256
# DEM extent in local metres
def px2ll(X, Y):
    n = 2 ** Z; lon = (X / 256 + TX0) / n * 360 - 180
    lat = np.degrees(np.arctan(np.sinh(np.pi * (1 - 2 * (Y / 256 + TY0) / n)))); return lon, lat
lo0, la0 = px2ll(0, DEM.shape[0]); lo1, la1 = px2ll(DEM.shape[1], 0)
fe0, fn0 = ll2en(lo0, la0); fe1, fn1 = ll2en(lo1, la1)
ge_all = np.arange(fe0 + FSTEP, fe1 - FSTEP, FSTEP); gn_all = np.arange(fn0 + FSTEP, fn1 - FSTEP, FSTEP)
ge, gn = np.meshgrid(ge_all, gn_all)
fh = dem_at(ge.ravel(), gn.ravel()).reshape(ge.shape) - 1.5
fdist = kd.query(np.stack([ge.ravel(), gn.ravel()], 1))[0].reshape(ge.shape)
pos, nrm, uvv, tan, tris = strip_mesh(ac(ge, fh, gn), np.stack([ge / 30, gn / 30], -1))
fd = fdist.ravel()
tris = tris[(fd[tris].min(1) > CORR - 3 * FSTEP)]
add_mesh('far_terrain', M['far'], pos, nrm, uvv, tan, tris, cast_shadows=False)
sea = ac(np.array([[fe0 - 20000, fe1 + 20000], [fe0 - 20000, fe1 + 20000]]), np.full((2, 2), 0.8),
         np.array([[fn0 - 20000] * 2, [fn1 + 20000] * 2]))
add_mesh('sea', M['sea'], *strip_mesh(sea, np.array([[[0, 0], [400, 0]], [[0, 400], [400, 400]]], float),
                                      nrm=np.tile([0, 1, 0.], (4, 1))), cast_shadows=False)

# ---------------------------------------------------------------- guardrails (physics walls)
GR = (t > -60) & (t < race_len + POST - 10)
for side, sg in (('L', -1), ('R', 1)):
    o = (HW + SHO + 0.3) * sg
    base = CL[GR] + o * right[GR]; base[:, 1] -= camber * HW + 0.12
    rr = np.stack([base + [0, -0.3, 0], base + [0, 0.8, 0]], 1)
    u2 = np.stack(np.broadcast_arrays(np.array([0, 1.0])[None, :], (t[GR] / 4)[:, None]), -1)
    n_ = np.repeat(-right[GR] * sg, 2, 0)
    pos, _, uvv, tan, tris = strip_mesh(rr, u2[:, :, ::-1])
    add_mesh(f'1WALL_{side}', M['guardrail'], pos, n_, uvv, tan, tris)

# ---------------------------------------------------------------- start / finish lines (visual)
for nm, at in (('start_line', 0.0), ('finish_line', race_len)):
    i = np.argmin(np.abs(t - at)); c = CL[i] + [0, 0.02, 0]
    q = np.array([c - HW * right[i] - 0.25 * d[i], c + HW * right[i] - 0.25 * d[i],
                  c - HW * right[i] + 0.25 * d[i], c + HW * right[i] + 0.25 * d[i]]).reshape(2, 2, 3)
    add_mesh(nm, M['paint'], *strip_mesh(q, np.zeros((2, 2, 2)), nrm=np.tile([0, 1, 0.], (4, 1))), cast_shadows=False)

# ---------------------------------------------------------------- trees
rng = np.random.default_rng(3)
cand = np.stack([rng.uniform(E.min() - 250, E.max() + 250, 60000), rng.uniform(N.min() - 250, N.max() + 250, 60000)], 1)
cd = kd.query(cand)[0]
p_keep = np.where(cd < HW + SHO + 5, 0, np.where(cd < 60, 0.55, np.where(cd < 260, 0.22, 0)))
cand = cand[rng.random(len(cand)) < p_keep]
th, _ = terrain_h(cand[:, 0], cand[:, 1])
print('trees', len(cand))
tp, tn, tu, tt, ti = [], [], [], [], []
for k, ((te, tnn), h) in enumerate(zip(cand, th)):
    sz = rng.uniform(4, 9); a0 = rng.uniform(0, np.pi)
    for a in (a0, a0 + np.pi / 2):
        dx, dz = math.cos(a) * sz / 2, math.sin(a) * sz / 2
        p = ac(np.array([te - dx, te + dx, te - dx, te + dx]), np.array([h - .3, h - .3, h + sz, h + sz]),
               np.array([tnn - dz, tnn + dz, tnn - dz, tnn + dz]))
        b = len(tp) * 4; tp.append(p); tu.append([[0, 1], [1, 1], [0, 0], [1, 0]])
        tn.append(np.tile([0, 1, 0.], (4, 1))); tt.append(np.tile([1, 0, 0.], (4, 1)))
        ti.append([[b, b + 2, b + 1], [b + 1, b + 2, b + 3]])
tp, tn, tu, tt, ti = map(np.concatenate, (tp, tn, tu, tt, ti))
add_mesh('trees', M['tree'], tp, tn, tu.astype(float), tt, ti, cast_shadows=True)

# ---------------------------------------------------------------- dummies (spawn / timing)
def dummy(name, at, lateral=0.0, back=0.0):
    i = np.argmin(np.abs(t - at)); pos = CL[i] + lateral * right[i] + [0, 0.3, 0]
    fwd = d[i]; x = np.cross(up, fwd); x /= np.linalg.norm(x); y = np.cross(fwd, x)
    m = np.eye(4); m[0, :3], m[1, :3], m[2, :3], m[3, :3] = x, y, fwd, pos
    return kn5.Node(name, m)
dummies = [dummy('AC_START_0', -8), dummy('AC_HOTLAP_START_0', -8)]
NPIT = 10
for k in range(NPIT):
    dummies.append(dummy(f'AC_PIT_{k}', -12 - k * 11, lateral=(-1.6 if k % 2 else 1.6)))
    if k: dummies.append(dummy(f'AC_START_{k}', -12 - k * 11, lateral=(-1.6 if k % 2 else 1.6)))
dummies += [dummy('AC_AB_START_L', 0, -HW - 1), dummy('AC_AB_START_R', 0, HW + 1),
            dummy('AC_AB_FINISH_L', race_len, -HW - 1), dummy('AC_AB_FINISH_R', race_len, HW + 1),
            dummy('AC_TIME_0_L', 0, -HW - 1), dummy('AC_TIME_0_R', 0, HW + 1),
            dummy('AC_TIME_1_L', race_len, -HW - 1), dummy('AC_TIME_1_R', race_len, HW + 1)]

# ---------------------------------------------------------------- write
if os.path.exists(OUT): shutil.rmtree(OUT)
for sub in ('data', 'ui'): os.makedirs(os.path.join(OUT, sub), exist_ok=True)
root = kn5.Node(NAME, children=meshes + dummies)
kn5.write(os.path.join(OUT, NAME + '.kn5'), tex, mats, root)
print('meshes', len(meshes), 'kn5 MB', os.path.getsize(os.path.join(OUT, NAME + '.kn5')) / 1e6)

open(os.path.join(OUT, 'data', 'surfaces.ini'), 'w').write("""[SURFACE_0]
KEY=ROAD
FRICTION=0.97
DAMPING=0
WAV=
WAV_PITCH=0
FF_EFFECT=NULL
DIRT_ADDITIVE=0
IS_VALID_TRACK=1
BLACK_FLAG_TIME=0
SIN_HEIGHT=0
SIN_LENGTH=0
IS_PITLANE=0
VIBRATION_GAIN=0
VIBRATION_LENGTH=0

[SURFACE_1]
KEY=SHOULDER
FRICTION=0.82
DAMPING=0
WAV=
WAV_PITCH=0
FF_EFFECT=NULL
DIRT_ADDITIVE=0.3
IS_VALID_TRACK=1
BLACK_FLAG_TIME=0
SIN_HEIGHT=0.005
SIN_LENGTH=0.6
IS_PITLANE=0
VIBRATION_GAIN=0.1
VIBRATION_LENGTH=0.6

[SURFACE_2]
KEY=GRASS
FRICTION=0.6
DAMPING=0.1
WAV=grass.wav
WAV_PITCH=0
FF_EFFECT=NULL
DIRT_ADDITIVE=1
IS_VALID_TRACK=0
BLACK_FLAG_TIME=0
SIN_HEIGHT=0.02
SIN_LENGTH=0.5
IS_PITLANE=0
VIBRATION_GAIN=0.2
VIBRATION_LENGTH=1.5

[SURFACE_3]
KEY=WALL
FRICTION=0.3
DAMPING=0
WAV=
WAV_PITCH=0
FF_EFFECT=NULL
DIRT_ADDITIVE=0
IS_VALID_TRACK=0
BLACK_FLAG_TIME=0
SIN_HEIGHT=0
SIN_LENGTH=0
IS_PITLANE=0
VIBRATION_GAIN=0
VIBRATION_LENGTH=0
""")

# minimap: map.png + data/map.ini  (AC: px = (x + X_OFFSET) / SCALE_FACTOR)
SC, MARG = 2.0, 30
X, Zc = CL[:, 0], CL[:, 2]
w = int((X.max() - X.min()) / SC) + 2 * MARG; h = int((Zc.max() - Zc.min()) / SC) + 2 * MARG
xo, zo = -X.min() + MARG * SC, -Zc.min() + MARG * SC
img = Image.new('RGBA', (w, h), (0, 0, 0, 0)); dr = ImageDraw.Draw(img)
sel = (t >= 0) & (t <= race_len)
dr.line([((x + xo) / SC, (z + zo) / SC) for x, z in zip(X[sel], Zc[sel])], fill=(255, 255, 255, 255), width=8, joint='curve')
img.save(os.path.join(OUT, 'map.png'))
open(os.path.join(OUT, 'data', 'map.ini'), 'w').write(
    f"[PARAMETERS]\nWIDTH={w}\nHEIGHT={h}\nMARGIN={MARG}\nSCALE_FACTOR={SC}\nX_OFFSET={xo:.3f}\nZ_OFFSET={zo:.3f}\nDRAWING_SIZE=10\nMAX_SIZE=1000\n")
img.save(os.path.join(OUT, 'ui', 'outline.png'))

# preview: hillshade + route
pv = Image.new('RGB', (w, h), (30, 30, 30)); dp = ImageDraw.Draw(pv)
gx = np.arange(w) * SC - xo; gz = np.arange(h) * SC - zo
GX, GZ = np.meshgrid(gx, gz); hh = dem_at(GX.ravel(), -GZ.ravel()).reshape(GX.shape)
gy, gxx = np.gradient(hh, SC)
shade = np.clip(0.6 + 0.4 * (-gxx - gy) / np.sqrt(1 + gxx ** 2 + gy ** 2) * 3, 0, 1)
base = np.stack([90 + 60 * shade, 100 + 70 * shade, 60 + 40 * shade], -1)
pv = Image.fromarray(base.astype(np.uint8)); dp = ImageDraw.Draw(pv)
dp.line([((x + xo) / SC, (z + zo) / SC) for x, z in zip(X[sel], Zc[sel])], fill=(220, 30, 30), width=6, joint='curve')
pv.save(os.path.join(OUT, 'ui', 'preview.png'))

slat, slon = LAT0, LON0
json.dump({
    "name": "Coppa Selva di Fasano",
    "description": "Cronoscalata Fasano - Selva di Fasano lungo la SS172 dei Trulli (Puglia). "
                   f"Percorso A-B di {race_len / 1000:.2f} km, dislivello circa {np.interp(race_len, t, H) - np.interp(0, t, H):.0f} m. "
                   "Tracciato generato da dati OpenStreetMap/Overture Maps e modello altimetrico (AWS Terrain Tiles).",
    "tags": ["hillclimb", "point to point", "italy", "a2b", "cronoscalata"],
    "geotags": [f"{slat:.5f}", f"{slon:.5f}"],
    "country": "Italy", "city": "Fasano (BR)",
    "length": f"{race_len:.0f}", "width": f"{2 * HW:.0f}",
    "pitboxes": str(NPIT), "run": "A to B", "author": "generated", "version": "1.0", "year": 2026
}, open(os.path.join(OUT, 'ui', 'ui_track.json'), 'w'), indent=2, ensure_ascii=False)
print('done ->', OUT)
