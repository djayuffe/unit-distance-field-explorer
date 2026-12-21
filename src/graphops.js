/* ── Graph operations on graphology (GraphKit, bundled in vendor-graphkit.js; runs in the page and in workers) ──
   ForceAtlas2 layout (Barnes–Hut, settings inferred from the graph) with a noverlap pass, Louvain communities
   with modularity, and normalised betweenness centrality. */
const GraphOps=(()=>{
 const rng=seed=>{let s=(seed>>>0)||1;return()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296;};};
 function toGraph(n,edges,pos){
  const G=new GraphKit.Graph({type:'undirected',multi:false,allowSelfLoops:false});
  for(let i=0;i<n;i++)G.addNode(i,pos?{x:pos[i].x,y:pos[i].y}:{});
  for(const e of edges){const a=e[0],b=e[1];if(a!==b&&a>=0&&b>=0&&a<n&&b<n)G.mergeEdge(a,b);}
  return G;
 }
 /* ForceAtlas2 from the given positions (or a seeded scatter), iterations scaled to the size, then noverlap */
 function fa2(verts,edges,opt={},progress){
  const n=verts.length,r=rng(opt.seed||1),has=verts.every(v=>Number.isFinite(v.x)&&Number.isFinite(v.y));
  const pos=verts.map(v=>has?{x:v.x+(r()-.5)*1e-3,y:v.y+(r()-.5)*1e-3}:{x:r()*100,y:r()*100});
  const G=toGraph(n,edges,pos),settings={...GraphKit.forceAtlas2.inferSettings(G),...(opt.linlog?{linLogMode:true}:{}),...(opt.strong?{strongGravityMode:true}:{})};
  const total=opt.iterations||(n<=500?600:n<=5000?300:n<=20000?150:80),chunk=25;
  for(let it=0;it<total;it+=chunk){GraphKit.forceAtlas2.assign(G,{iterations:Math.min(chunk,total-it),settings});if(progress)progress(it/total);}
  if(opt.noverlap!==false&&n<=8000){let x0=Infinity,x1=-Infinity;G.forEachNode((k,a)=>{if(a.x<x0)x0=a.x;if(a.x>x1)x1=a.x;});const size=(x1-x0||1)/Math.sqrt(n)*.3;G.forEachNode(k=>G.setNodeAttribute(k,'size',size));GraphKit.noverlap.assign(G,{maxIterations:120,settings:{margin:size*.4,ratio:1}});}
  const out=new Array(n);G.forEachNode((k,a)=>{out[+k]={x:a.x,y:-a.y};});
  return{pos:out,settings:{...settings,iterations:total,barnesHut:!!settings.barnesHutOptimize,noverlap:opt.noverlap!==false&&n<=8000}};
 }
 /* Louvain: community per vertex, renumbered by size (0 = largest), and the modularity Q */
 function communities(n,edges,opt={}){
  const G=toGraph(n,edges),d=GraphKit.louvain.detailed(G,{resolution:opt.resolution||1,rng:rng(opt.seed||7)}),raw=new Int32Array(n),size=new Map();
  for(let i=0;i<n;i++){const c=d.communities[i];raw[i]=c;size.set(c,(size.get(c)||0)+1);}
  const order=[...size.entries()].sort((a,b)=>b[1]-a[1]||a[0]-b[0]),map=new Map(order.map(([c],k)=>[c,k])),labels=new Int32Array(n);
  for(let i=0;i<n;i++)labels[i]=map.get(raw[i]);
  return{labels,count:order.length,sizes:order.map(e=>e[1]),modularity:d.modularity,resolution:opt.resolution||1};
 }
 function betweenness(n,edges){const G=toGraph(n,edges),c=GraphKit.betweenness(G,{normalized:true}),out=new Float64Array(n);for(let i=0;i<n;i++)out[i]=c[i]||0;return out;}
 return{toGraph,fa2,communities,betweenness};
})();
