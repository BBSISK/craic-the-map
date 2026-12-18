# Combine the searched pools into public/penned/boards.js: one 6x6, 7x7 and 8x8 board per day.
import json,glob,random,sys
names=json.load(open('names.json'))['names']
pools={}
for n in (6,7,8):
    seen={};
    for f in sorted(glob.glob(f'pool{n}*.json')):
        for p in json.load(open(f)):
            k=tuple(p['counties'])
            if k not in seen or p['changes']<seen[k]['changes']: seen[k]=p
    P=list(seen.values());random.Random(2026+n).shuffle(P);pools[n]=P
    print(n,len(P))
def enc(p):
    n=p['n'];ids=sorted({g for g in p['reg'] if g>=0})
    g=''.join('.' if r<0 and not p['land'][k] else '-' if r<0 else str(ids.index(r)) for k,r in enumerate(p['reg']))
    return {'c':ids,'g':g,'s':''.join(map(str,p['col'])),'geo':p['geo']}
D=min(len(v) for v in pools.values())
days=[]
left={n:pools[n][:] for n in pools}
for d in range(D):
    day=[]
    for n in (6,7,8):
        cands=left[n]
        # prefer a board sharing few counties with today's other boards and yesterday's big board
        prev=set(c for q in day for c in q['counties'])|(set(days[-1][2]['counties']) if days else set())
        best=min(cands[:40],key=lambda p:len(set(p['counties'])&prev))
        cands.remove(best);day.append(best)
    days.append(day)
out={'names':names,'days':[[enc(p) for p in d] for d in days]}
js='/* Penned In county boards, built by tools/penned/build_boards.py. Day N uses days[(N-1) % length].\n   g: one char per cell, digit = index into c (county ids into names), "." sea, "-" a county outside the pen. s: the answer column for each row. */\nwindow.PENNED='+json.dumps(out,separators=(',',':'))+';\n'
open(sys.argv[1],'w').write(js);print('days',D,len(js))
