import json, sys
from shapely.geometry import shape, mapping, box
from shapely.ops import unary_union
D='/tmp/claude-0/-home-user/6e02c1de-7893-54a8-a0dd-f71594d7a199/scratchpad/dl/'
roi=json.load(open(D+'f.geojson'))
merge={'Dublin City':'Dublin','Dún Laoghaire-Rathdown':'Dublin','Fingal':'Dublin','South Dublin':'Dublin',
 'North Tipperary':'Tipperary','South Tipperary':'Tipperary'}
groups={}
for f in roi['features']:
    n=f['properties']['name']
    c=merge.get(n) or n.replace(' County','').replace(' City','')
    groups.setdefault(c,[]).append(shape(f['geometry']).buffer(0))
counties={k:unary_union(v) for k,v in groups.items()}
print(len(counties), sorted(counties))
roi_all=unary_union(list(counties.values()))
ne=json.load(open(D+'ne.json'))
isl=box(-11,51.3,-5.3,55.5)
land=[]
for f in ne['features']:
    if f['properties'].get('ADM0_A3')=='GBR':
        land.append(shape(f['geometry']).intersection(isl))
land=unary_union(land)
# keep only polygons on Ireland island (exclude Scotland/Isle of Man): those intersecting roi or west of -5.4 large
polys=[p for p in getattr(land,'geoms',[land])]
ni_land=unary_union([p for p in polys if p.representative_point().x<-5.35 and not (p.representative_point().x>-5.9 and p.representative_point().y>55.25)]).difference(roi_all.buffer(0.0005))
# remove scottish bits: Scotland near (-5.3..-5.0, 54.6..55.5) - isl box west edge -5.3 cut; Kintyre at -5.5..-5.6? check
coarse=json.load(open(D+'cs.json'))
ni_names=['Antrim','Armagh','Down','Fermanagh','Londonderry','Tyrone']
cz={f['properties']['NAME_TAG']:shape(f['geometry']).buffer(0) for f in coarse['features'] if f['properties']['NAME_TAG'] in ni_names}
pieces={k:v.intersection(ni_land) for k,v in cz.items()}
left=ni_land.difference(unary_union(list(pieces.values())))
for p in getattr(left,'geoms',[left]):
    if p.is_empty: continue
    best=min(cz,key=lambda k: cz[k].distance(p))
    pieces[best]=pieces[best].union(p)
for k,v in pieces.items(): counties[k]=v
# drop anything not near island (Kintyre check)
print('NI bounds',ni_land.bounds)
prov={'Leinster':['Carlow','Dublin','Kildare','Kilkenny','Laois','Longford','Louth','Meath','Offaly','Westmeath','Wexford','Wicklow'],
'Munster':['Clare','Cork','Kerry','Limerick','Tipperary','Waterford'],
'Connacht':['Galway','Leitrim','Mayo','Roscommon','Sligo'],
'Ulster':['Antrim','Armagh','Cavan','Donegal','Down','Fermanagh','Londonderry','Monaghan','Tyrone']}
p_of={c:p for p,cs in prov.items() for c in cs}
tol=float(sys.argv[1]) if len(sys.argv)>1 else 0.004
feats=[]
for k,g in sorted(counties.items()):
    g=g.simplify(tol,preserve_topology=True)
    g=unary_union([p for p in getattr(g,'geoms',[g]) if p.geom_type=='Polygon' and p.area>0.00002])
    m=mapping(g)
    def rnd(o):
        if isinstance(o,(list,tuple)):
            if o and isinstance(o[0],float): return [round(o[0],3),round(o[1],3)]
            return [rnd(x) for x in o]
        return o
    feats.append({'type':'Feature','properties':{'n':k,'p':p_of[k]},'geometry':{'type':m['type'],'coordinates':rnd(m['coordinates'])}})
out={'type':'FeatureCollection','features':feats}
s=json.dumps(out,separators=(',',':'))
open(D+'../build/counties.json','w').write(s)
print(len(feats),len(s))
