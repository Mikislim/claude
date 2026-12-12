"""Procedural textures (PNG bytes) for the track."""
import io, numpy as np
from PIL import Image, ImageDraw, ImageFilter
rng = np.random.default_rng(7)

def _png(img):
    b = io.BytesIO(); img.save(b, 'PNG'); return b.getvalue()

def _noise(h, w, scales=(4, 16, 64), amp=(0.5, 0.3, 0.2)):
    out = np.zeros((h, w), np.float32)
    for s, a in zip(scales, amp):
        n = rng.random((max(2, h // s), max(2, w // s))).astype(np.float32)
        out += a * np.asarray(Image.fromarray((n * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC), np.float32) / 255
    return out

def asphalt_road():
    """512 px across the 7 m road, 1024 px along = 12 m. Edge lines + dashed centre line."""
    W, H = 512, 1024
    n = _noise(H, W, (2, 8, 64), (0.5, 0.3, 0.2)); g = 70 + 40 * (n - 0.5) + rng.normal(0, 6, (H, W))
    # wheel-track darkening
    x = np.linspace(-3.5, 3.5, W)
    for c in (-2.6, -0.9, 0.9, 2.6): g -= 8 * np.exp(-((x - c) / 0.35) ** 2)[None, :]
    img = np.stack([g, g, g * 1.02], -1)
    def paint(x0, x1, y0, y1, a=215):
        i0, i1 = int((x0 + 3.5) / 7 * W), int((x1 + 3.5) / 7 * W)
        sl = img[y0:y1, i0:i1]; sl[:] = sl * 0.15 + a * 0.85 + rng.normal(0, 8, sl.shape)
    paint(-3.4, -3.25, 0, H); paint(3.25, 3.4, 0, H)
    paint(-0.06, 0.06, 0, int(H * 4.5 / 12))  # 4.5 m dash, 7.5 m gap
    return _png(Image.fromarray(np.clip(img, 0, 255).astype(np.uint8)))

def _tile(base, var, scales=(2, 8, 32, 128), size=512):
    n = _noise(size, size, scales, (0.35, 0.3, 0.2, 0.15))
    rnd = rng.normal(0, 1, (size, size))[..., None]
    c = np.array(base, np.float32)[None, None] * (0.75 + 0.5 * n[..., None]) + var * rnd
    return _png(Image.fromarray(np.clip(c, 0, 255).astype(np.uint8)))

def grass():   return _tile((92, 104, 58), 9)       # dry Apulian grass / scrub
def dirt():    return _tile((128, 112, 88), 12)     # shoulders
def rock():    return _tile((104, 112, 70), 10)     # far terrain (distant scrub)
def sea():     return _tile((40, 80, 120), 3, (8, 32, 64, 128), 128)
def white():   return _png(Image.new('RGB', (16, 16), (235, 235, 235)))

def guardrail():
    W, H = 64, 256
    a = np.zeros((H, W, 3), np.float32) + 165
    y = np.arange(H)[:, None]
    a += (20 * np.sin(y / H * np.pi * 3))[..., None]  # W-profile shading
    a[:20] = 90; a[:, :]+= rng.normal(0, 4, (H, W, 1))
    return _png(Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)))

def tree():
    """RGBA tree billboard (olive / holm oak)."""
    S = 256; img = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(img)
    d.rectangle([S // 2 - 7, S * 0.55, S // 2 + 7, S], fill=(80, 60, 42, 255))
    for _ in range(260):
        r = rng.integers(10, 26); x = rng.normal(S / 2, S * 0.17); y = rng.normal(S * 0.38, S * 0.13)
        g = rng.integers(55, 95); d.ellipse([x - r, y - r, x + r, y + r], fill=(int(g * 0.55), g, int(g * 0.4), 255))
    return _png(img)
