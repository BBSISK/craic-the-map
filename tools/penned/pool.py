import json,random,sys
from gen2 import build
from clus import cluster,names
n=int(sys.argv[1]);rnd=random.Random(n*101+int(sys.argv[3]) if len(sys.argv)>3 else n*101)
seen=set();out=[];tried=0
while tried<int(sys.argv[2]):
    cl=cluster(n,rnd)
    if not cl or cl in seen: continue
    seen.add(cl);tried+=1
    b=build(cl,n,rnd)
    if b: out.append({'n':n,'changes':b[0],'reg':b[1],'col':b[2],'land':b[3],'geo':[round(v,4) for v in b[4]],'counties':sorted(names[c] for c in cl)})
json.dump(out,default=int,fp=open(f'pool{n}'+(sys.argv[3] if len(sys.argv)>3 else '')+'.json','w'))
print(n,len(out),'from',tried)
