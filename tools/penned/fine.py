import json, numpy as np
from matplotlib.path import Path
d=json.load(open(__import__('os').path.join(__import__('os').path.dirname(__file__),'../../public/counties.json')))
names=[f['properties']['n'] for f in d['features']]
prov=[f['properties']['p'] for f in d['features']]
LON0,LON1,LAT0,LAT1=-10.7,-5.4,51.38,55.42
DX,DY=0.015,0.009
xs=np.arange(LON0,LON1,DX)+DX/2; ys=np.arange(LAT1,LAT0,-DY)-DY/2
X,Y=np.meshgrid(xs,ys); pts=np.c_[X.ravel(),Y.ravel()]
lab=np.full(len(pts),-1,np.int16)
for i,f in enumerate(d['features']):
    g=f['geometry'];cs=g['coordinates']
    if g['type']=='Polygon': cs=[cs]
    for poly in cs:
        m=Path(poly[0]).contains_points(pts); lab[m]=i
lab=lab.reshape(X.shape)
np.savez('fine.npz',lab=lab,xs=xs,ys=ys)
json.dump({'names':names,'prov':prov},open('names.json','w'))
print(lab.shape,(lab>=0).mean())
