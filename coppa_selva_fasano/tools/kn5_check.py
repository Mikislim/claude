"""Parse a KN5 file back (validates structure) and optionally dump geometry to .npz."""
import struct, sys, numpy as np
b = open(sys.argv[1], 'rb').read(); o = 0
def rd(fmt):
    global o; v = struct.unpack_from('<' + fmt, b, o); o += struct.calcsize('<' + fmt); return v
def rs():
    global o; n, = rd('i'); s = b[o:o + n].decode(); o += n; return s
assert b[:6] == b'sc6969'; o = 6; ver, = rd('i'); print('version', ver)
nt, = rd('i')
for _ in range(nt): rd('i'); n = rs(); sz, = rd('i'); o += sz; print(' tex', n, sz)
nm, = rd('i'); mats = []
for _ in range(nm):
    n = rs(); sh = rs(); rd('BBi'); np_, = rd('i')
    for _ in range(np_): rs(); rd('10f')
    nx, = rd('i')
    for _ in range(nx): rs(); rd('i'); rs()
    mats.append(n)
print('materials', mats)
out = {}; stats = []
def node():
    global o
    cls, = rd('i'); name = rs(); nc, act = rd('iB')
    if cls == 1:
        m = np.array(rd('16f')).reshape(4, 4)
        if name.startswith('AC_'): stats.append((name, m[3, :3].round(1), m[2, :3].round(2)))
    else:
        rd('BBB'); nv, = rd('I'); v = np.frombuffer(b, '<f4', nv * 11, o).reshape(nv, 11); o += nv * 44
        ni, = rd('I'); ix = np.frombuffer(b, '<u2', ni, o); o += ni * 2
        mat, layer, li, lo = rd('IIff'); rd('4f'); rd('B')
        assert ix.max() < nv; out[name] = (v.copy(), ix.copy(), mat)
    for _ in range(nc): node()
node(); assert o == len(b), (o, len(b))
print('meshes', len(out), 'verts', sum(len(v[0]) for v in out.values()), 'tris', sum(len(v[1]) // 3 for v in out.values()))
for s in stats[:6] + stats[-8:]: print(*s)
if len(sys.argv) > 2:
    np.savez(sys.argv[2], **{k + '__v': v[0] for k, v in out.items()}, **{k + '__i': v[1] for k, v in out.items()},
             **{k + '__m': np.array(v[2]) for k, v in out.items()})
