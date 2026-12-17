import json, numpy as np, random, itertools, sys
from clus import lab, names, adj, cluster, ok, solve, C
def raster(cl,n,jit=(0,0,1.0)):
    cl=list(cl);mask=np.isin(lab,cl)
    rr,cc=np.where(mask);r0,r1,c0,c1=rr.min(),rr.max()+1,cc.min(),cc.max()+1
    hk=(r1-r0)*0.999;wk=(c1-c0)*0.015*66/(0.009*111)
    # keep aspect within 1.35 by padding the short side
    if wk>hk*1.35: d=(wk/1.35-hk)/2; r0-=d; r1+=d
    elif hk>wk*1.35: d=(hk/1.35-wk)/2*(0.009*111)/(0.015*66); c0-=d; c1+=d
    jy,jx,sc=jit;hr=(r1-r0)*sc;wc=(c1-c0)*sc;rc=(r0+r1)/2+jy*hr/n;ccn=(c0+c1)/2+jx*wc/n
    frac=np.zeros((n*n,C+1))
    for y in range(n):
        for x in range(n):
            ya,yb=int(rc-hr/2+y*hr/n),int(rc-hr/2+(y+1)*hr/n);xa,xb=int(ccn-wc/2+x*wc/n),int(ccn-wc/2+(x+1)*wc/n)
            blk=lab[max(0,ya):max(1,yb),max(0,xa):max(1,xb)].ravel()
            if blk.size==0: continue
            for c in cl: frac[y*n+x,c]=(blk==c).mean()
    land=[0]*(n*n)
    for y in range(n):
        for x in range(n):
            ya,yb=int(rc-hr/2+y*hr/n),int(rc-hr/2+(y+1)*hr/n);xa,xb=int(ccn-wc/2+x*wc/n),int(ccn-wc/2+(x+1)*wc/n)
            blk=lab[max(0,ya):max(1,yb),max(0,xa):max(1,xb)].ravel()
            land[y*n+x]=int(blk.size>0 and (blk>=0).mean()>=0.4)
    z0=np.load('fine.npz');XS,YS=z0['xs'],z0['ys']
    fy=lambda r:float(YS[0]+(r)*(YS[1]-YS[0]));fx=lambda c:float(XS[0]+(c)*(XS[1]-XS[0]))
    geo=[fx(ccn-wc/2),fy(rc-hr/2),fx(ccn+wc/2),fy(rc+hr/2)]
    reg=[-1]*(n*n)
    for k in range(n*n):
        c=int(frac[k].argmax())
        if frac[k,c]>=0.3 and c in cl: reg[k]=c
    for c in cl:
        if c not in reg:
            k=int(frac[:,c].argmax())
            if frac[k,c]>0.05: reg[k]=c
    return reg,frac,land,geo
def placements(reg,n):
    out=[];pos=[];cu=set()
    def go(r):
        if r==n: out.append(pos[:]);return
        for c in range(n):
            if reg[r*n+c]<0 or c in cu: continue
            if r and abs(pos[-1]-c)<=1: continue
            cu.add(c);pos.append(c);go(r+1);pos.pop();cu.discard(c)
    go(0);return out
def connected(reg,n,c,without=None,plus=None):
    cells=[k for k in range(n*n) if (reg[k]==c and k!=without) or k==plus]
    if not cells: return False
    seen={cells[0]};st=[cells[0]];S=set(cells)
    while st:
        k=st.pop();y,x=divmod(k,n)
        for dy,dx in((1,0),(-1,0),(0,1),(0,-1)):
            yy,xx=y+dy,x+dx;kk=yy*n+xx
            if 0<=yy<n and 0<=xx<n and kk in S and kk not in seen: seen.add(kk);st.append(kk)
    return len(seen)==len(cells)
def nb(k,n):
    y,x=divmod(k,n)
    return [yy*n+xx for dy,dx in((1,0),(-1,0),(0,1),(0,-1)) for yy,xx in [(y+dy,x+dx)] if 0<=yy<n and 0<=xx<n]
def build(cl,n,rnd):
    best=None
    for jit in [(0,0,1.0)]+[(rnd.uniform(-.3,.3),rnd.uniform(-.3,.3),rnd.uniform(.95,1.08)) for _ in range(12)]:
        reg,frac,land,geo=raster(cl,n,jit)
        if not ok(reg,n,cl): continue
        pls=placements(reg,n);rnd.shuffle(pls)
        for pl in pls[:400]:
            pl=[int(v) for v in pl]
            cells=[r*n+c for r,c in enumerate(pl)]
            # assign counties to sheep cells: brute force over perms when the sheep cell's own county is used
            owners=[reg[k] for k in cells]
            if len(set(owners))!=n: continue   # need each county to own exactly one sheep cell (no reassign yet)
            r2=reg[:];changed=0
            for step in range(200):
                s=solve(r2,n,lim=2)
                if len(s)==1: break
                alt=[r*n+c for r,c in enumerate(s[0] if s[0]!=pl else s[1])]
                moved=False
                for k in rnd.sample([k for k in alt if k not in cells],len([k for k in alt if k not in cells])):
                    opts=[r2[j] for j in nb(k,n) if r2[j]>=0 and r2[j]!=r2[k]]
                    # prefer a county that actually covers part of that cell
                    opts=sorted(set(opts),key=lambda c:-frac[k,c])
                    for c in opts:
                        if frac[k,c]<0.08: continue
                        if connected(r2,n,r2[k],without=k):
                            r2[k]=c;changed+=1;moved=True;break
                    if moved:break
                if not moved:break
            if len(solve(r2,n,lim=2))==1:
                if best is None or changed<best[0]: best=(changed,r2,pl,land,geo)
                if changed<=2: return best
    return best
if __name__=='__main__':
    rnd=random.Random(int(sys.argv[1]) if len(sys.argv)>1 else 3)
    for n in (6,7,8):
        got=0;tried=0;ch=[]
        seen=set()
        while tried<60:
            cl=cluster(n,rnd)
            if not cl or cl in seen: continue
            seen.add(cl);tried+=1
            b=build(cl,n,rnd)
            if b: got+=1;ch.append(b[0])
        print(n,got,'/',tried,'changes',sorted(ch))
