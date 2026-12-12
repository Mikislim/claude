"""Minimal KN5 (Assetto Corsa model, version 5) writer."""
import struct, numpy as np

def _s(b, s):
    e = s.encode('utf-8'); b += struct.pack('<i', len(e)); b += e

class Material:
    def __init__(self, name, shader='ksPerPixel', textures=None, props=None, blend=0, alpha_tested=False, depth=0):
        self.name, self.shader = name, shader
        self.textures = textures or {}  # slot name -> texture name
        self.props = {'ksAmbient': 0.45, 'ksDiffuse': 0.55, 'ksSpecular': 0.05, 'ksSpecularEXP': 10.0,
                      'ksEmissive': (0, 0, 0), 'ksAlphaRef': 0.5 if alpha_tested else 0.0}
        self.props.update(props or {})
        self.blend, self.alpha_tested, self.depth = blend, alpha_tested, depth

class Node:
    def __init__(self, name, matrix=None, children=None):
        self.name = name; self.children = children or []
        self.matrix = np.eye(4, dtype=np.float32) if matrix is None else np.asarray(matrix, np.float32)

class Mesh:
    def __init__(self, name, material_id, pos, nrm, uv, tan, idx, cast_shadows=True, transparent=False):
        assert len(pos) <= 65535, (name, len(pos))
        self.name, self.mat = name, material_id
        self.pos = np.asarray(pos, np.float32); self.nrm = np.asarray(nrm, np.float32)
        self.uv = np.asarray(uv, np.float32); self.tan = np.asarray(tan, np.float32)
        self.idx = np.asarray(idx, np.uint16).ravel()
        self.cast_shadows, self.transparent = cast_shadows, transparent
        self.children = []

def _node(b, n):
    if isinstance(n, Mesh):
        b += struct.pack('<i', 2); _s(b, n.name); b += struct.pack('<iB', 0, 1)
        b += struct.pack('<BBB', int(n.cast_shadows), 1, int(n.transparent))
        b += struct.pack('<I', len(n.pos))
        v = np.concatenate([n.pos, n.nrm, n.uv, n.tan], axis=1).astype('<f4')
        b += v.tobytes()
        b += struct.pack('<I', len(n.idx)); b += n.idx.astype('<u2').tobytes()
        lo, hi = n.pos.min(0), n.pos.max(0); c = (lo + hi) / 2
        r = float(np.sqrt(((n.pos - c) ** 2).sum(1)).max())
        b += struct.pack('<IIff', n.mat, 0, 0.0, 0.0)
        b += struct.pack('<4f', *c, r); b += struct.pack('<B', 1)
    else:
        b += struct.pack('<i', 1); _s(b, n.name); b += struct.pack('<iB', len(n.children), 1)
        b += n.matrix.astype('<f4').tobytes()
        for c in n.children: _node(b, c)

def write(path, textures, materials, root):
    """textures: list of (name, bytes); materials: list of Material; root: Node"""
    b = bytearray(b'sc6969'); b += struct.pack('<i', 5)
    b += struct.pack('<i', len(textures))
    for name, data in textures:
        b += struct.pack('<i', 1); _s(b, name); b += struct.pack('<i', len(data)); b += data
    b += struct.pack('<i', len(materials))
    for m in materials:
        _s(b, m.name); _s(b, m.shader); b += struct.pack('<BBi', m.blend, int(m.alpha_tested), m.depth)
        b += struct.pack('<i', len(m.props))
        for k, v in m.props.items():
            _s(b, k); vals = list(v) if isinstance(v, (tuple, list)) else [v]
            a = [vals[0] if len(vals) == 1 else 0.0, 0.0, 0.0] + [0.0] * 3 + [0.0] * 4
            if len(vals) == 3: a[3:6] = vals
            b += struct.pack('<10f', *a)
        b += struct.pack('<i', len(m.textures))
        for slot, (k, tex) in enumerate(m.textures.items()):
            _s(b, k); b += struct.pack('<i', slot); _s(b, tex)
    _node(b, root)
    open(path, 'wb').write(bytes(b))
