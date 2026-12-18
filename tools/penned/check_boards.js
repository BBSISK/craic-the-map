const fs=require('fs');global.window={};eval(fs.readFileSync(process.argv[2],'utf8'));
const B=window.PENNED;let bad=0,tot=0;
for(const day of B.days)for(const b of day){tot++;const n=b.s.length;const reg=[...b.g].map(ch=>ch==='.'?-1:ch==='-'?-2:b.c[+ch]);
 let sols=[];const pos=[],cu=new Set(),ru=new Set();
 (function go(r){if(sols.length>1)return;if(r===n){sols.push(pos.join(''));return}
  for(let c=0;c<n;c++){const g=reg[r*n+c];if(g<0||cu.has(c)||ru.has(g))continue;if(r&&Math.abs(pos[r-1]-c)<=1)continue;cu.add(c);ru.add(g);pos[r]=c;go(r+1);cu.delete(c);ru.delete(g)}})(0);
 // each county contiguous and n counties
 const ok=sols.length===1&&sols[0]===b.s&&b.c.length===n;
 if(!ok){bad++;console.log('BAD',b.c,sols)}}
console.log('boards',tot,'bad',bad,'days',B.days.length);
