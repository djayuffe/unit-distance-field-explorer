// ForceAtlas2, Louvain and betweenness through the bundled graphology (vendor-graphkit.js + graphops.js)
import fs from 'fs';
const src=new URL('../src/',import.meta.url);globalThis.self=globalThis;
const {GraphOps}=new Function(fs.readFileSync(new URL('vendor-graphkit.js',src),'utf8')+'\n'+fs.readFileSync(new URL('graphops.js',src),'utf8')+';return {GraphOps}')();
let bad=0;const ok=(c,m)=>{console.log((c?'ok   ':'FAIL ')+m);if(!c)bad++;};
// two 8-cliques joined by one edge
const n=16,E=[];for(const o of[0,8])for(let i=0;i<8;i++)for(let j=i+1;j<8;j++)E.push([o+i,o+j]);E.push([7,8]);
const C=GraphOps.communities(n,E);
ok(C.count===2&&C.labels.slice(0,8).every(x=>x===C.labels[0])&&C.labels[0]!==C.labels[8],'Louvain splits two joined cliques into 2 communities');
ok(Math.abs(C.modularity-2*(28/57-1/4))<1e-9,'modularity '+C.modularity.toFixed(4)+' = 2(28/57 − 1/4), the optimum for this graph');
const verts=Array.from({length:n},()=>({}));const L=GraphOps.fa2(verts,E,{seed:3});
const d=(a,b)=>Math.hypot(L.pos[a].x-L.pos[b].x,L.pos[a].y-L.pos[b].y);let intra=0,inter=0,ni=0,nx=0;
for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){if((i<8)===(j<8)){intra+=d(i,j);ni++;}else{inter+=d(i,j);nx++;}}
ok(inter/nx>1.8*intra/ni,`ForceAtlas2 separates the cliques: mean distance between ${(inter/nx).toFixed(2)} vs within ${(intra/ni).toFixed(2)}`);
ok(L.pos.every(p=>Number.isFinite(p.x)&&Number.isFinite(p.y))&&L.settings.noverlap,'finite positions, noverlap pass applied');
const L2=GraphOps.fa2(verts,E,{seed:3});ok(L2.pos.every((p,i)=>p.x===L.pos[i].x&&p.y===L.pos[i].y),'deterministic for a given seed');
const P=[[0,1],[1,2],[2,3],[3,4]],B=GraphOps.betweenness(5,P);
ok(B[0]===0&&B[4]===0&&B[2]>B[1]&&Math.abs(B[2]-B[1]*4/3)<1e-9,'betweenness on a path: ends 0, middle '+B[2].toFixed(3)+' > next '+B[1].toFixed(3));
process.exit(bad?1:0);
