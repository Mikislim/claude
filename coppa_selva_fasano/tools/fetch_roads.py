# Downloads Overture Maps road segments around Fasano/Selva -> roads.parquet (run inside data/)
import pyarrow.dataset as ds, pyarrow.fs as pfs, pyarrow.parquet as pq, pyarrow.compute as pc
import os
kw={}
if os.environ.get('HTTPS_PROXY'): kw['proxy_options']=os.environ['HTTPS_PROXY']
fs=pfs.S3FileSystem(anonymous=True, region='us-west-2', **kw)
d=ds.dataset('overturemaps-us-west-2/release/2026-11-18.0/theme=transportation/type=segment/', filesystem=fs, format='parquet')
f=(pc.field('bbox','xmin')>17.28)&(pc.field('bbox','xmax')<17.42)&(pc.field('bbox','ymin')>40.76)&(pc.field('bbox','ymax')<40.86)
t=d.to_table(filter=f, columns=['id','names','class','subtype','geometry','connectors'])
pq.write_table(t,'roads.parquet'); print(t.num_rows)
