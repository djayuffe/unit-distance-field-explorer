// Dimensionality reduction: exactness, multiplicities, monotone optimisers, faithful layouts of known shapes.
import{load}from './lib.mjs';
const M=load(),E=M.Embed;let bad=0;
const ok=(c,msg)=>{console.log((c?'ok  ':'FAIL')+' '+msg);if(!c)bad++;};
const sd=a=>{const m=a.reduce((s,x)=>s+x,0)/a.length;return Math.sqrt(a.reduce((s,x)=>s+(x-m)**2,0)/a.length);};
const V=n=>Array.from({length:n},(_,i)=>({x:0,y:0,label:'v'+i}));
const grid=(a,b)=>{const e=[];for(let i=0;i<a;i++)for(let j=0;j<b;j++){const v=i*b+j;if(j+1<b)e.push([v,v+1]);if(i+1<a)e.push([v,v+b]);}return{n:a*b,edges:e};};
// PCA equals the covariance eigendecomposition (checked against the closed form of a 2-D sample)
{const X=[[2,0],[-2,0],[0,1],[0,-1]].map(r=>Float64Array.from(r)),p=E.pca(X,false);ok(Math.abs(p.info.scree[0]-0.8)<1e-12&&Math.abs(p.info.scree[1]-0.2)<1e-12,'PCA explained variance 80/20');}
// symmetric graphs keep both axes (eigenvalue multiplicities)
const P={n:10,edges:[[0,1],[1,2],[2,3],[3,4],[4,0],[0,5],[1,6],[2,7],[3,8],[4,9],[5,7],[7,9],[9,6],[6,8],[8,5]]};
for(const k of['mds','spectral','diffusion','kernel','isomap','lle']){const r=E.run(k,V(10),P.edges,{});const a=sd(r.pos.map(p=>p.x)),b=sd(r.pos.map(p=>p.y));ok(Math.min(a,b)>.25*Math.max(a,b),`Petersen ${k}: both axes used (${a.toFixed(2)}, ${b.toFixed(2)})`);}
// a grid comes out as a grid
for(const[s,keys]of[[12,['mds','landmark','spectral','isomap','stress','kamada','tsne','umap']],[60,['spectral','landmark','diffusion']]]){const g=grid(s,s);for(const k of keys){const r=E.run(k,V(g.n),g.edges,{}),q=E.quality(r.pos,g.edges);ok(q.spearman>.9,`grid ${s}×${s} ${k}: ρ ${q.spearman.toFixed(3)}`);}}
// optimisers never increase their objective
const d=M.Datasets.all.find(d=>d.name==='de Grey Sa'),r=M.Construct.run(d.script),g=M.Construct.graph(r.F,r.points);
for(const k of['stress','kamada','sammon']){const x=E.run(k,g.vertices,g.edges,{gens:r.F.gens}),t=x.info.trace.map(p=>p.y);ok(t.every((v,i)=>!i||v<=t[i-1]*(1+1e-9)),`${k} objective is monotone (${t[0].toFixed(4)} → ${t[t.length-1].toFixed(4)})`);}
// every Galois conjugate of an exact unit-distance graph is again a unit-distance drawing
for(let m=1;m<1<<r.F.gens.length;m++){const x=E.run('galois'+m,g.vertices,g.edges,{gens:r.F.gens}),q=E.quality(x.pos,g.edges);ok(q.edgeCV<1e-9,`conjugate mask ${m}: edge length CV ${q.edgeCV.toExponential(1)}`);}
// UMAP curve parameters match the reference fit for min_dist = 0.1
{const[a,b]=E.fitAB(.1);ok(Math.abs(a-1.577)<.01&&Math.abs(b-.895)<.01,`UMAP a, b = ${a.toFixed(3)}, ${b.toFixed(3)}`);}
// normalisation keeps the aspect ratio
{const p=E.normalize([{x:0,y:0},{x:4,y:0},{x:4,y:1}]);ok(Math.abs(p[1].x-p[0].x-2)<1e-12&&Math.abs(p[2].y-p[1].y-.5)<1e-12,'normalize preserves aspect ratio');}
// Procrustes: a rotated, reflected, scaled copy aligns back exactly
{let a=3;const r=()=>{a=(a*16807)%2147483647;return a/2147483647;};const R=Array.from({length:50},()=>({x:r(),y:r()})),th=1.1,P=R.map(p=>({x:3*(Math.cos(th)*p.x-Math.sin(th)*p.y)+5,y:-3*(Math.sin(th)*p.x+Math.cos(th)*p.y)}));
 const al=E.align(P,R),N=E.normalize(R),err=Math.max(...al.pos.map((p,i)=>Math.hypot(p.x-N[i].x,p.y-N[i].y)));ok(al.disparity<1e-12&&al.reflected&&err<1e-9,`Procrustes recovers rotation + reflection (error ${err.toExponential(1)})`);}
// per-vertex distortion is zero for a path drawn on a line, and t-SNE switches to Barnes–Hut above 1,500 vertices
{const n=30,e=Array.from({length:n-1},(_,i)=>[i,i+1]),q=E.quality(Array.from({length:n},(_,i)=>({x:i,y:0})),e);ok(q.localMean<1e-12,`path on a line: mean distortion ${q.localMean.toExponential(1)}`);}
{const g=grid(45,45),r=E.run('tsne',V(g.n),g.edges,{}),q=E.quality(r.pos,g.edges);ok(/Barnes/.test(r.info.variant)&&q.spearman>.9,`grid 45×45 t-SNE (${r.info.variant}): ρ ${q.spearman.toFixed(3)}`);}
process.exit(bad?1:0);
