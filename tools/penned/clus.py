import json, numpy as np, random, sys
z=np.load('fine.npz'); lab=z['lab']; xs=z['xs']; ys=z['ys']
N=json.load(open('names.json')); names=N['names']
H,W=lab.shape; C=len(names)
adj={i:set() for i in range(C)}
a=lab[:,:-1];b=lab[:,1:];m=(a>=0)&(b>=0)&(a!=b)
for p,q in zip(a[m],b[m]): adj[p].add(q);adj[q].add(p)
a=lab[:-1];b=lab[1:];m=(a>=0)&(b>=0)&(a!=b)
for p,q in zip(a[m],b[m]): adj[p].add(q);adj[q].add(p)
KMX=66/111  # lon degree scale vs lat at 53.5
def raster(cl,n,pad=0.0):
    mask=np.isin(lab,list(cl))
    rr,cc=np.where(mask)
    r0,r1,c0,c1=rr.min(),rr.max()+1,cc.min(),cc.max()+1
    # make square in km: rows are DY*111, cols DX*66
    hk=(r1-r0)*0.009*111; wk=(c1-c0)*0.015*66
    side=max(hk,wk)
    # center
    rc=(r0+r1)/2; ccn=(c0+c1)/2
    hr=side/(0.009*111); wc=side/(0.015*66)
    reg=[-1]*(n*n)
    for y in range(n):
        for x in range(n):
            ya=int(rc-hr/2+y*hr/n); yb=int(rc-hr/2+(y+1)*hr/n)
            xa=int(ccn-wc/2+x*wc/n); xb=int(ccn-wc/2+(x+1)*wc/n)
            blk=lab[max(0,ya):max(0,yb),max(0,xa):max(0,xb)].ravel()
            if blk.size==0: continue
            inn=blk[np.isin(blk,list(cl))]
            if inn.size<0.35*blk.size: continue
            v,cnt=np.unique(inn,return_counts=True); reg[y*n+x]=int(v[cnt.argmax()])
    return reg
def ok(reg,n,cl):
    for y in range(n):
        if all(reg[y*n+x]<0 for x in range(n)): return False
    for x in range(n):
        if all(reg[y*n+x]<0 for y in range(n)): return False
    for c in cl:
        cells=[k for k in range(n*n) if reg[k]==c]
        if not cells: return False
        seen={cells[0]};st=[cells[0]]
        while st:
            k=st.pop();y,x=divmod(k,n)
            for dy,dx in((1,0),(-1,0),(0,1),(0,-1)):
                yy,xx=y+dy,x+dx
                if 0<=yy<n and 0<=xx<n and reg[yy*n+xx]==c and yy*n+xx not in seen: seen.add(yy*n+xx);st.append(yy*n+xx)
        if len(seen)!=len(cells): return False
    return True
def solve(reg,n,lim=50):
    sols=[];pos=[];cu=set();ru=set()
    def go(r):
        if len(sols)>=lim:return
        if r==n: sols.append(pos[:]);return
        for c in range(n):
            g=reg[r*n+c]
            if g<0 or c in cu or g in ru: continue
            if r and abs(pos[-1]-c)<=1: continue
            cu.add(c);ru.add(g);pos.append(c);go(r+1);pos.pop();cu.discard(c);ru.discard(g)
    go(0);return sols
def cluster(n,rnd):
    s=rnd.randrange(C);cl={s}
    while len(cl)<n:
        fr=[q for p in cl for q in adj[p] if q not in cl]
        if not fr: return None
        cl.add(rnd.choice(fr))
    return frozenset(cl)
if __name__=='__main__':
    rnd=random.Random(1)
    for n in (5,6,7,8):
        seen=set();stats={'bad':0,0:0,1:0,'many':0}
        for t in range(400):
            cl=cluster(n,rnd)
            if not cl or cl in seen: continue
            seen.add(cl);reg=raster(cl,n)
            if not ok(reg,n,cl): stats['bad']+=1;continue
            s=len(solve(reg,n))
            stats[0 if s==0 else 1 if s==1 else 'many']+=1
        print(n,len(seen),stats)
