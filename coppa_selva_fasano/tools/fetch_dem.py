# Downloads AWS Terrain Tiles (z15) -> dem.npz (run inside data/)
import math, os, sys, urllib.request, numpy as np
from PIL import Image
Z=15
def tile(lon,lat,z=Z):
    n=2**z; x=(lon+180)/360*n; y=(1-math.asinh(math.tan(math.radians(lat)))/math.pi)/2*n; return x,y
x0,y0=tile(17.28,40.86); x1,y1=tile(17.42,40.76)
xs=range(int(x0),int(x1)+1); ys=range(int(y0),int(y1)+1)
mosaic=np.zeros((len(ys)*256,len(xs)*256),np.float32)
for j,ty in enumerate(ys):
  for i,tx in enumerate(xs):
    p=f'tiles/{Z}_{tx}_{ty}.png'
    if not os.path.exists(p):
      urllib.request.urlretrieve(f'https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{Z}/{tx}/{ty}.png',p)
    a=np.asarray(Image.open(p).convert('RGB')).astype(np.float32)
    mosaic[j*256:(j+1)*256,i*256:(i+1)*256]=a[...,0]*256+a[...,1]+a[...,2]/256-32768
np.savez('dem.npz',dem=mosaic,tx0=xs[0],ty0=ys[0],z=Z)
print(mosaic.shape, mosaic.min(), mosaic.max())
