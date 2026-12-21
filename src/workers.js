if(typeof document==='undefined')self.onmessage=({data})=>{
 const post=(type,v)=>self.postMessage({type,...v});
 const note=m=>post('progress',{m});
 const colour=(n,adj,k,ms,extra={})=>{const t0=Date.now();return Coloring.solve(n,adj,k,{ms,progress:S=>post('progress',{m:k+' colours · '+S.conflicts.toLocaleString('en')+' conflicts · '+S.restarts+' restarts',sat:{t:(Date.now()-t0)/1000,c:S.conflicts,r:S.restarts,l:S.learnts.length}}),...extra});};
 /* distinct exact unit directions carried by the edges of a construction */
 const edgeDirs=(F,points,edges)=>{
  const seen=new Map();
  for(const[i,j]of edges){
   if(seen.size>=400)break;
   for(const[a,b]of[[i,j],[j,i]]){const x=F.sub(points[b].x,points[a].x),y=F.sub(points[b].y,points[a].y),key=F.key(x)+'|'+F.key(y);
    if(!seen.has(key))seen.set(key,{name:'v'+a+'→v'+b,xVal:F.val(x),yVal:F.val(y),xLabel:F.format(x),yLabel:F.format(y),angle:Math.atan2(F.val(y),F.val(x)),unit:true,flag:false});}
  }
  return[...seen.values()];
 };
 const construct=text=>{const r=Construct.run(text,note),graph=Construct.graph(r.F,r.points);return{r,graph};};
 try{
  const n=data.n,adj=n!==undefined&&data.edges?Engine.adjacency(n,data.edges):null;
  if(data.cmd==='build'){
   const cfg=data.cfg,F=FieldCore.create(cfg.gens);
   const{dirs,errors}=Engine.directions(F,cfg.ts);
   const seeds=[{x:F.rat(0),y:F.rat(0),label:'O'}];
   let graph;
   if(cfg.points){
    const pts=cfg.points.map((p,i)=>({x:F.parse(p[0]),y:F.parse(p[1]),label:p[2]||'p'+i}));
    graph=Engine.graph(F,pts,{mode:'none',rounds:0,maxVerts:3000},null);
   }else{
    for(const d of dirs){seeds.push({x:d.x,y:d.y,label:d.name,flag:d.flag});seeds.push({x:F.neg(d.x),y:F.neg(d.y),label:'−'+d.name,flag:d.flag});}
    graph=Engine.graph(F,seeds,cfg,note);
   }
   post('built',{dirs:dirs.map(({x,y,...d})=>d),errors,graph});
  }else if(data.cmd==='script'){
   const{r,graph}=construct(data.text);
   post('built',{gens:r.F.gens,dirs:edgeDirs(r.F,r.points,graph.edges),errors:[],graph,log:r.log});
  }else if(data.cmd==='stats'){
   Engine.stats(n,adj,(k,v)=>post('stat',{k,v}),data.budget||6000);
   post('done',{});
  }else if(data.cmd==='inspect'){
   const t=Date.now(),p=Ingest.parse(data.text,data.name,data.opt||{});
   post('inspected',{summary:Ingest.summary(p),seconds:(Date.now()-t)/1000});
  }else if(data.cmd==='ingest'){
   const t=Date.now();note('parsing');const p=Ingest.parse(data.text,data.name,data.opt||{});
   const r=Ingest.build(p,data.spec,note);r.seconds=(Date.now()-t)/1000;
   if(r.gens){const F=FieldCore.create(r.gens),pts=r.graph.vertices.map(v=>v.exact?{x:F.parse(v.exact[0]),y:F.parse(v.exact[1])}:null);
    r.dirs=pts.every(Boolean)?edgeDirs(F,pts,r.graph.edges):[];}
   post('built',r);
  }else if(data.cmd&&data.cmd.startsWith('fields.')){
   /* persistent field-analysis worker: keeps the table and encoders between calls */
   const reply=(type,v)=>self.postMessage({type,id:data.id,...v});
   if(data.cmd==='fields.load'){
    const src=data.source;let table;
    if(src.text!==undefined){reply('progress',{m:'parsing'});const p=Ingest.parse(src.text,src.name,src.opt||{}),t=p.tables[src.table||0];if(!t)throw Error('No such table');table={columns:t.columns,rows:t.rows,path:t.path};}
    else table={columns:src.columns,rows:src.rows,path:src.path||'vertices'};
    const{res,enc}=FieldML.analyze(table,data.opt||{},m=>reply('progress',{m}));
    self.FIELDS_STATE={table,enc};reply('fields',{res,path:table.path});
   }else{
    const st=self.FIELDS_STATE;if(!st)throw Error('Analyse the fields first');
    if(data.cmd==='fields.pair')reply('pair',{detail:FieldML.pairDetail(st.enc,data.a,data.b)});
    else if(data.cmd==='fields.contra')reply('contra',{out:FieldML.contradictions(st.table,data.a,data.b)});
    else if(data.cmd==='fields.parallel')reply('parallel',{par:FieldML.parallel(st.enc,data.fields)});
    else if(data.cmd==='fields.rows'){const c=st.table.columns,rows=data.rows.map(r=>st.table.rows[r]);reply('rows',{columns:c,rows});}
   }
  }else if(data.cmd==='communities'){const t=Date.now();const r=GraphOps.communities(data.n,data.edges,data.opt||{});post('done',{...r,seconds:(Date.now()-t)/1000});
  }else if(data.cmd==='betweenness'){const t=Date.now();post('done',{values:GraphOps.betweenness(data.n,data.edges),seconds:(Date.now()-t)/1000});
  }else if(data.cmd==='project'){
   const gens=data.gens||null,v=data.verts,e=data.edges;
   for(const key of data.keys){
    const t=Date.now();let last=0;
    try{
     let res;
     const opt={...(data.opt||{}),...(data.opts&&data.opts[key]||{}),gens};
     if(Embed.METHODS[key]||/^galois\d+$/.test(key))res=Embed.run(key,v,e,opt,f=>{const now=Date.now();if(now-last>250){last=now;post('progress',{key,f});}});
     else if(key==='fa2'){const r=GraphOps.fa2(v,e,opt,f=>{const now=Date.now();if(now-last>250){last=now;post('progress',{key,f});}});res={pos:Embed.normalize(r.pos),info:{input:'graph structure',settings:r.settings}};}
     else{let raw;if(key==='force'){const l=new Dim.LiveForce(v,e),n=v.length,steps=n>20000?40:n>3000?150:600;for(let s=0;s<steps;s+=10){l.step(10);post('progress',{key,f:s/steps});}raw=l.getPositions();}else raw=key==='fr'?Dim.forceLayout(v,e):PM.extraProjection(key,v,e);if(!raw||raw.length!==v.length)throw Error('no layout produced');res={pos:Embed.normalize(raw),info:{input:'graph structure'}};}
     res.info.seconds=(Date.now()-t)/1000;
     post('layout',{key,pos:res.pos,info:res.info,quality:Embed.quality(res.pos,e)});
    }catch(err){post('layout',{key,error:err.message});}
   }
   post('done',{});
  }else if(data.cmd==='quality'){
   for(const it of data.items){try{post('quality',{key:it.key,quality:Embed.quality(it.pos,data.edges)});}catch(err){post('quality',{key:it.key,quality:null});}}
   post('done',{});
  }else if(data.cmd==='solve'){
   if(data.k){const r=colour(n,adj,data.k,data.ms,{proof:data.proof});post('solved',r);return;}
   const clique=Engine.maxClique(n,adj,false,2000),r=Coloring.chromatic(n,adj,clique.size,Engine.dsatur(n,adj),data.ms,note);
   post('solved',{chromatic:true,...r});
  }else if(data.cmd==='forced'){
   const r=colour(n,adj,data.k,data.ms,{pre:[[data.a,0],[data.b,1]]});post('solved',r);
  }else if(data.cmd==='critical'){
   post('solved',Coloring.critical(n,adj,data.k,data.ms,note));
  }else if(data.cmd==='spectrum'){
   if(n>1600)note('Lanczos iteration on '+n+' vertices');
   post('solved',n>1600?Bounds.extremes(n,adj):Bounds.spectrum(n,data.edges));
  }else if(data.cmd==='theta'){
   post('solved',Bounds.theta(n,data.edges,data.ms,note));
  }else if(data.cmd==='fractional'){
   post('solved',Bounds.fractional(n,adj,data.ms,note));
  }else if(data.cmd==='degrey'){
   const P=Datasets.proof,step=(m,ok)=>post('step',{m,ok});
   const Y=construct(P.lemma),G=construct(P.graph),close=(v,x,y)=>Math.abs(v.x-x)<1e-9&&Math.abs(v.y-y)<1e-9;
   const a=Y.graph.vertices.findIndex(v=>close(v,-2,0)),b=Y.graph.vertices.findIndex(v=>close(v,2,0));
   step(`Y built: ${Y.graph.vertices.length} vertices, ${Y.graph.edges.length} exact unit edges`,true);
   const tips=construct(P.tips);
   if(a<0||b<0||tips.graph.vertices.length!==2||tips.graph.edges.length!==1)throw Error('lemma points not found');
   step('Rotating (2,0) about (−2,0) both ways gives two points at distance exactly 1',true);
   step(`G = union of the two rotated copies of Y: ${G.graph.vertices.length} vertices, ${G.graph.edges.length} exact unit edges`,true);
   const adjG=Engine.adjacency(G.graph.vertices.length,G.graph.edges),upper=Engine.dsatur(G.graph.vertices.length,adjG),k5=maxOf(upper)+1;
   if(k5>5){const r=colour(G.graph.vertices.length,adjG,5,data.ms);if(r.result!=='SAT')throw Error('no 5-colouring found');}
   step('G has a proper 5-colouring, so χ(G) ≤ 5',true);
   step('SAT: is there a 4-colouring of Y with (−2,0) and (2,0) coloured differently? Searching (a few minutes)…');
   const r=colour(Y.graph.vertices.length,Engine.adjacency(Y.graph.vertices.length,Y.graph.edges),4,data.ms,{pre:[[a,0],[b,1]]});
   if(r.result!=='UNSAT'){step(r.result==='SAT'?'Found a counterexample colouring: lemma FAILS':'Time limit reached, nothing proven',false);post('solved',r);return;}
   step(`UNSAT after ${r.stats.conflicts} conflicts, ${r.stats.seconds.toFixed(0)} s: every 4-colouring of Y gives (−2,0) and (2,0) the same colour`,true);
   step('So in a 4-colouring of G both tips take the colour of (−2,0), yet they are at distance 1. Contradiction: χ(G) = 5, hence χ(plane) ≥ 5.',true);
   post('solved',r);
  }else if(data.cmd==='bench'){
   for(const d of Datasets.all){
    try{
     const t=Date.now(),g=d.script?construct(d.script).graph:null,{n,edges}=g?{n:g.vertices.length,edges:g.edges}:d.make();
     const a=Engine.adjacency(n,edges),clique=Engine.maxClique(n,a,false,1000),built=(Date.now()-t)/1000;
     const r=Coloring.chromatic(n,a,clique.size,Engine.dsatur(n,a),data.ms);
     post('row',{name:d.name,n,m:edges.length,clique:clique.size,lower:r.lower,upper:r.upper,conflicts:r.conflicts,built,seconds:(Date.now()-t)/1000});
    }catch(e){post('row',{name:d.name,error:e.message});}
   }
   post('done',{});
  }
 }catch(e){self.postMessage({type:'error',id:data.id,m:e.message});}
};
