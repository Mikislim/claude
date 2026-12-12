# Extracts the SS172 dei Trulli centreline -> ss172.json (run inside data/)
import pyarrow.parquet as pq, numpy as np, math, networkx as nx, json
from shapely import wkb
D=np.load('dem.npz'); dem=D['dem']; tx0=int(D['tx0']); ty0=int(D['ty0']); Z=int(D['z'])
def px(lon,lat):
    n=2**Z; x=(lon+180)/360*n; y=(1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n
    return (x-tx0)*256,(y-ty0)*256
G=nx.Graph(); R0=6371000
def key(c): return (round(c[0],7),round(c[1],7))
for r in pq.read_table('roads.parquet').to_pylist():
    nm=(r['names'] or {}).get('primary') or ''
    if 'Trulli' not in nm and r['class']!='primary': continue
    cs=list(wkb.loads(r['geometry']).coords)
    for a,b in zip(cs,cs[1:]):
        d=math.hypot((b[0]-a[0])*math.cos(math.radians(a[1])),b[1]-a[1])*math.pi/180*R0
        G.add_edge(key(a),key(b),w=d)
# endpoints: pick nodes nearest px positions
def near(X,Y):
    return min(G.nodes,key=lambda n:(px(*n)[0]-X)**2+(px(*n)[1]-Y)**2)
s=near(1980,400); e=near(1400,3050)
p=nx.shortest_path(G,s,e,weight='w')
pts=np.array(p)
d=[0]
for a,b in zip(p,p[1:]): d.append(d[-1]+G[a][b]['w'])
def h(lon,lat):
    X,Y=px(lon,lat); return float(dem[int(round(Y)),int(round(X))])
for i in range(0,len(p),max(1,len(p)//80)):
    X,Y=px(*p[i]); print(f"{d[i]:7.0f}m  {h(*p[i]):6.1f}  px=({X:.0f},{Y:.0f}) {p[i][1]:.5f},{p[i][0]:.5f}")
json.dump({'pts':p,'d':d},open('ss172.json','w'))
