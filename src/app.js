const $=s=>document.querySelector(s),el=(t,x,p)=>{const e=document.createElement(t);if(x!==undefined)e.textContent=x;p&&p.append(e);return e;};
const PAL=['#ff668e','#50caff','#57edc0','#ffd183','#b495ff','#ff91df','#a8e063','#ff9f5a','#7d9bff','#f2f27a','#35c9a0','#e0605c','#c9d6df','#b8865b'];
const PROJECTIONS=[...PROJ.PROJECTIONS,{key:'fr',label:'Fruchterman–Reingold',group:'Graph layouts',desc:'Annealed spring embedder (forceLayout)'}];
const ORIGINAL=JSON.parse($('#tsdata').textContent);
const lines=a=>a.map(x=>({t:x}));
const PRESETS={
 'ℚ(√3,√11) dense core':{gens:[3,11],ts:lines(['1/√11','√11','√3','1/√3','1']),mode:'core',maxv:350},
 'Original app: ℚ(√2,√3,√5,√11)':{gens:[2,3,5,11],ts:ORIGINAL,mode:'intersect'},
 'Original parameters, dense core':{gens:[2,3,5,11],ts:ORIGINAL,mode:'core'},
 'Moser spindle (exact, 7 vertices)':{gens:[3,11],ts:lines(['√3','1/√3','√11/11']),points:[['0','0','O'],['1','0','A'],['1/2','√3/2','B'],['3/2','√3/2','C'],['5/6','√11/6','A′'],['5/12-√33/12','5√3/12+√11/12','B′'],['5/4-√33/12','5√3/12+√11/4','C′']]},
 'ℚ(√3) triangular lattice':{gens:[3],ts:lines(['√3','1/√3']),mode:'intersect',rounds:3,maxv:220},
 'ℚ(√3,√11) auto t':{gens:[3,11],auto:true},
 'ℚ(√3,√5,√11)':{gens:[3,5,11],auto:true},
 'ℚ(√2)':{gens:[2],auto:true},
 'ℚ(√7)':{gens:[7],auto:true},
 'ℚ (rationals)':{gens:[],ts:lines(['1/2','1/3','2/3','1/4','3/4','1/5','2/5','1/7','2','3'])}
};
const S={F:null,g:null,dirs:[],sorted:[],pair:0,play:true,adj:[],color:[],exact:null,stats:{},layouts:{},proj:'geometric',pos:[],view:{s:1,x:0,y:0},hover:-1,pin:-1,tab:'Graph',gen:0,history:[],meta:{},colorCache:null,coloringVer:0,edgeLayer:null,live:null,coloring:null,proofText:null,spectrum:null,bounds:{},fx:true,plasma:true,abstract:false};
const LIBURL=URL.createObjectURL(new Blob([$('#lib').textContent],{type:'text/javascript'}));
const jobs={};
function job(name,msg,on,timeout){
 jobs[name]?.stop();
 const w=new Worker(LIBURL);let timer;
 const stop=()=>{w.terminate();clearTimeout(timer);delete jobs[name];};
 jobs[name]={stop};
 w.onmessage=({data})=>{on(data);if(['built','done','solved','error','inspected'].includes(data.type))stop();};
 w.onerror=e=>{on({type:'error',m:e.message});stop();};
 if(timeout)timer=setTimeout(()=>{on({type:'error',m:'timed out'});stop();},timeout);
 w.postMessage(msg);
}
const status=m=>$('#status').textContent=m;

/* ── configuration ── */
function autoTs(F){
 const out=['1','1/2','1/3','2/3'],roots=F.factor.slice(1).map(f=>'√'+f);
 for(const r of roots)out.push(r,'1/'+r,r+'/2',r+'/4');
 const prim=F.gens.map(g=>'√'+g);
 for(let i=0;i<prim.length;i++){out.push('('+prim[i]+'-1)/2','('+prim[i]+'+1)/4');for(let j=i+1;j<prim.length;j++)out.push('('+prim[j]+'-'+prim[i]+')/2','('+prim[j]+'+'+prim[i]+')/4');}
 return lines(out.slice(0,110));
}
const parseGens=()=>$('#gens').value.split(/[^0-9]+/).filter(Boolean).map(Number);
const tsText=ts=>ts.map(x=>(x.flag?'*':'')+x.t).join('\n');
const parseTs=()=>$('#ts').value.split('\n').map(s=>s.trim()).filter(Boolean).map(s=>s[0]==='*'?{t:s.slice(1),flag:true}:{t:s});
let presetPoints=null;
function applyPreset(name){
 const d=Datasets.all.find(d=>d.name===name);if(d)return loadDataset(d);
 const p=PRESETS[name];presetPoints=p.points||null;$('#params').open=true;$('#preset').value=name;
 $('#gens').value=p.gens.join(', ');
 $('#ts').value=tsText(p.auto?autoTs(FieldCore.create(p.gens)):p.ts);
 $('#mode').value=p.mode||'core';$('#rounds').value=p.rounds??2;$('#maxv').value=p.maxv??350;
 build();
}
function loadDataset(d){
 presetPoints=null;$('#preset').value=d.name;
 if(d.script){$('#script').value=d.script.trim();$('#scriptbox').open=true;$('#params').open=false;return runScript(d.name+(d.note?' · '+d.note:''));}
 jobs.build?.stop();$('#build').disabled=false;const g=d.make();
 showGraph(Ingest.fromEdges(g.n,g.edges),{abstract:true,title:d.name});
 status(d.name+(d.note?' · '+d.note:'')+'\n'+g.n+' vertices, '+g.edges.length+' edges (abstract graph)');
}
function runScript(title){
 const t0=performance.now();status('Constructing…');$('#build').disabled=true;
 job('build',{cmd:'script',text:$('#script').value},d=>{
  if(d.type==='progress')return status('Constructing… '+d.m);
  $('#build').disabled=false;
  if(d.type==='error')return status('Script failed: '+d.m);
  $('#gens').value=d.gens.join(', ');
  showGraph(d.graph,{dirs:d.dirs,abstract:false,F:FieldCore.create(d.gens),title:title||'Construction script'});
  status((title?title+'\n':'')+`Built in ${((performance.now()-t0)/1000).toFixed(2)} s\nAll ${d.graph.edges.length} edges verified exactly (‖u−v‖² = 1)`);
 },600000);
}
function setField(F){
 S.F=F;$('#fieldname').textContent=(F.k?'ℚ('+F.gens.map(g=>'√'+g).join(', ')+')':'ℚ')+'  ·  degree '+F.dim;
 fieldLab();
}
function build(){
 let cfg;
 try{
  const gens=parseGens();setField(FieldCore.create(gens));
  cfg={gens,ts:parseTs(),mode:$('#mode').value,rounds:Math.max(0,Math.min(4,+$('#rounds').value||0)),maxVerts:Math.max(3,Math.min(1500,+$('#maxv').value||350)),points:presetPoints};
 }catch(e){status(e.message);return;}
 $('#build').disabled=true;status('Building…');const t0=performance.now();
 job('build',{cmd:'build',cfg},d=>{
  if(d.type==='progress')return status('Building… '+d.m);
  $('#build').disabled=false;
  if(d.type==='error')return status('Build failed: '+d.m);
  const i=d.graph.info;
  showGraph(d.graph,{dirs:d.dirs,abstract:false,F:S.F,title:'Parameter generator'});
  status(`Built in ${((performance.now()-t0)/1000).toFixed(2)} s\n${i.tried?i.tried+' intersections tested, '+i.rejected+' outside K (discarded)\n':''}All ${d.graph.edges.length} edges verified exactly (‖u−v‖² = 1)${i.capped?'\nVertex cap reached':''}${d.errors.length?'\nSkipped:\n'+d.errors.slice(0,8).join('\n'):''}`);
 });
}
const LIMIT=Ingest.LIMIT.vertices;
/* largest vertex count each projection handles in reasonable time (measured); the rest are linear */
const PLIMIT={random:5000,mds:2500,landmark:1600,fr:1600,diffusion:1000,isomap:800,sammon:800,stress:800,kamada:800,kernel:800,lle:800,tsne:800,umap:800};

/* ── graph state and history ── */
function showGraph(g,ctx={}){
 if(S.g&&!ctx.noHistory){S.history.push({g:S.g,dirs:S.dirs,abstract:S.abstract,F:S.F,meta:S.meta});if(S.history.length>6)S.history.shift();}
 S.dirs=ctx.dirs||[];S.sorted=[...S.dirs].sort((a,b)=>a.angle-b.angle);S.pair=0;S.abstract=!!ctx.abstract;
 S.meta={title:ctx.title||'',attrFields:ctx.attrFields||[],groupField:ctx.groupField||null};
 if(ctx.F&&ctx.F!==S.F)setField(ctx.F);
 // a graph without coordinates gets a structural layout instead of the placeholder spiral, unless the user picked one
 const flat=S.abstract&&!(g.info&&g.info.hasCoords)&&g.vertices.length>12;
 if(flat&&S.proj==='geometric'){S.proj=g.vertices.length>2000?'spectral':'force';S.autoProj=true;}
 else if(!flat&&S.autoProj){S.proj='geometric';S.autoProj=false;}
 setGraph(g);pairInfo();
}
function back(){const p=S.history.pop();if(!p)return;showGraph(p.g,{...p.meta,dirs:p.dirs,abstract:p.abstract,F:p.F,noHistory:true});status('Back to '+(p.meta.title||'the previous graph'));}
function setGraph(g){
 S.gen++;for(const k of Object.keys(jobs))if(!['build','bench','proof','ingest'].includes(k))jobs[k].stop();
 const n=g.vertices.length;
 S.g=g;S.adj=Engine.adjacency(n,g.edges);S.color=Engine.dsatur(n,S.adj);S.exact=null;S.stats={};S.pin=S.hover=-1;S.coloring=null;S.proofText=null;S.spectrum=null;S.bounds={};S.colorCache=null;S.edgeLayer=null;S.live=null;
 if($('#cmode').value==='exact')$('#cmode').value='dsatur';
 colourOptions();
 const circle=g.vertices.map((_,i)=>({x:Math.cos(2*Math.PI*i/n),y:Math.sin(2*Math.PI*i/n)}));
 S.layouts={geometric:Dim.normalizeLayout(g.vertices.map(v=>({x:v.x,y:-v.y}))),circular:circle,
  spindle:g.vertices.map((v,i)=>{const a=v.moser?i*2.399:i/n*2*Math.PI,r=v.moser?.4:1;return{x:r*Math.cos(a),y:r*Math.sin(a)};})};
 S.pos=S.layouts.geometric.map(p=>({...p}));S.variance=null;
 $('#solvemsg').textContent='';$('#boundmsg').textContent='';$('#cnfbtn').disabled=$('#dratbtn').disabled=true;$('#pa').value=0;$('#pb').value=Math.max(0,Math.min(1,n-1));$('#galmsg').textContent='';$('#gallery').replaceChildren();
 $('#back').disabled=!S.history.length;$('#graphtitle').textContent=S.meta.title||'';
 tiles();analysis();gallery();selectProj(tooHeavy(S.proj)?'geometric':S.proj);
 job('stats',{cmd:'stats',n,edges:g.edges,budget:n>20000?8000:6000},d=>{if(d.type==='stat'){S.stats[d.k]=d.v;if(d.k==='clique'||d.k==='alpha')S.colorCache=null;analysis();if(d.k==='components'||d.k==='degeneracy')tiles();}});
}
const upperBound=()=>{const k=c=>c&&c.length?maxOf(c)+1:0,d=k(S.color);return S.coloring?Math.min(d,k(S.coloring)):d;};
function tiles(){
 const t=$('#tiles'),n=S.g.vertices.length,m=S.g.edges.length;t.replaceChildren();
 const third=S.dirs.length?['directions',S.dirs.length]:S.meta.groupField?['groups ('+S.meta.groupField+')',new Set(S.g.vertices.map(v=>v.group)).size]:['components',S.stats.components?S.stats.components.count:'…'];
 for(const[k,v]of[['vertices',n.toLocaleString('en')],[S.abstract?'edges':'unit edges',m.toLocaleString('en')],third,[S.exact?'χ(G) proven':'χ(G) ≤',S.exact?S.exact.chi:upperBound()]]){const d=el('div',v,t);el('small',k,d);}
}
const tooHeavy=k=>S.g&&S.g.vertices.length>(PLIMIT[k]||Infinity);
function selectProj(key){
 S.proj=key;$('#proj').value=key;const p=PROJECTIONS.find(p=>p.key===key);$('#pdesc').textContent=key==='geometric'&&S.abstract?(S.g.info&&S.g.info.hasCoords?'Imported coordinates':'Placeholder spiral: this graph has no coordinates (try Force, Spectral or PCA)'):p.desc;
 if(tooHeavy(key)){$('#pdesc').textContent=p.label+': not computed above '+PLIMIT[key]+' vertices (too slow); showing the previous layout';return;}
 if(key==='force'||S.layouts[key]){if(key==='pca'&&S.variance)showVariance();return;}
 $('#pdesc').textContent=p.label+': computing…';const gen=S.gen;
 job('project',{cmd:'project',keys:[key],verts:S.g.vertices,edges:S.g.edges},d=>{
  if(gen!==S.gen)return;
  if(d.type==='error')return $('#pdesc').textContent=p.label+': '+d.m;
  if(d.type!=='layout')return;
  if(d.error)return $('#pdesc').textContent=p.label+': '+d.error;
  S.layouts[d.key]=d.pos;if(d.variance)S.variance=d.variance;
  if(S.proj===d.key){$('#pdesc').textContent=p.desc;if(d.variance)showVariance();}
 },180000);
}
const showVariance=()=>$('#pdesc').textContent=`PCA variance: PC1 ${S.variance.pc1}% · PC2 ${S.variance.pc2}% · PC3 ${S.variance.pc3}%`;
const activeV=()=>S.pin>=0?S.pin:S.hover;
function colourOptions(){
 const sel=$('#cmode');for(const o of[...sel.querySelectorAll('[data-attr]')])o.remove();
 const vs=S.g.vertices,fields=[...new Set([S.meta.groupField,...(S.meta.attrFields||[])].filter(Boolean))].slice(0,12);
 for(const f of fields){
  const get=f===S.meta.groupField?v=>v.group:v=>v.attrs?.[f],vals=new Set();let numeric=true;
  for(const v of vs){const x=get(v);if(x===undefined||x===null||x==='')continue;vals.add(x);if(typeof x!=='number')numeric=false;if(vals.size>5000)break;}
  if(!vals.size)continue;
  if(vals.size<=64&&!(numeric&&vals.size>PAL.length)){const o=el('option','Colour: '+f+' ('+vals.size+')',sel);o.value='attr:'+f;o.dataset.attr=1;}
  else if(numeric){const o=el('option','Colour: '+f+' (gradient)',sel);o.value='num:'+f;o.dataset.attr=1;}
 }
 if(![...sel.options].some(o=>o.value===sel.value))sel.value='dsatur';
}
const cat=i=>i<PAL.length?PAL[i]:`hsl(${(i*137.508)%360} 68% 63%)`;
function vertexColors(m){
 const n=S.g.vertices.length;S.legend=null;
 if(m==='exact'&&S.coloring)return S.coloring.map(c=>PAL[c%PAL.length]);
 if(m==='degree'){const mx=Math.max(1,maxOf(S.adj.map(a=>a.length)));return S.adj.map(a=>`hsl(${210-190*Math.sqrt(a.length/mx)} 90% 65%)`);}
 if(m==='comp'){const c=Engine.components(n,S.adj).comp;return c.map(c=>PAL[c%PAL.length]);}
 if(m==='bfs'){const d=new Int32Array(n).fill(-1),s=Math.max(0,S.pin);const q=[s];d[s]=0;for(let z=0;z<q.length;z++)for(const j of S.adj[q[z]])if(d[j]<0){d[j]=d[q[z]]+1;q.push(j);}const mx=Math.max(1,maxOf(d));return Array.from(d,x=>x<0?'#33414d':`hsl(${300*x/mx} 85% 64%)`);}
 if(m==='clique'||m==='alpha'){const s=new Set(S.stats[m]?.set);return Array.from({length:n},(_,i)=>s.has(i)?'#ffd183':'#2c4556');}
 if(m.startsWith('attr:')||m.startsWith('num:')){
  const f=m.slice(m.indexOf(':')+1),get=f===S.meta.groupField?v=>v.group:v=>v.attrs?.[f];
  if(m[0]==='a'){const idx=new Map();const out=S.g.vertices.map(v=>{const x=get(v);if(x===undefined||x===null||x==='')return'#33414d';const k=String(x);if(!idx.has(k))idx.set(k,idx.size);return cat(idx.get(k));});S.legend=[...idx].map(([k,i])=>[k,cat(i)]);return out;}
  const xs=S.g.vertices.map(v=>+get(v)),fin=xs.filter(Number.isFinite),lo=minOf(fin),hi=maxOf(fin);S.legend=[[lo.toPrecision(4),'hsl(210 90% 65%)'],[hi.toPrecision(4),'hsl(20 90% 65%)']];
  return xs.map(x=>Number.isFinite(x)?`hsl(${210-190*(x-lo)/((hi-lo)||1)} 90% 65%)`:'#33414d');
 }
 return S.color.map(c=>PAL[c%PAL.length]);
}
function colours(){
 const m=$('#cmode').value,key=S.gen+'|'+m+'|'+(m==='bfs'?S.pin:'')+'|'+S.coloringVer;
 if(S.colorCache&&S.colorCache.key===key)return S.colorCache;
 const cols=vertexColors(m),groups=new Map();cols.forEach((c,i)=>{let a=groups.get(c);if(!a)groups.set(c,a=[]);a.push(i);});
 const lg=$('#legend');lg.replaceChildren();if(S.legend){const f=m.slice(m.indexOf(':')+1);el('b',f,lg);for(const[k,c]of S.legend.slice(0,24)){const s=el('span',undefined,lg),sw=el('i',undefined,s);sw.style.background=c;s.append(k===''?'(empty)':k);}if(S.legend.length>24)el('span','+'+(S.legend.length-24)+' more',lg);}
 lg.hidden=!S.legend;
 return S.colorCache={key,cols,groups:[...groups]};
}

/* ── canvas helpers ── */
function fit(cv){const r=cv.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,2),w=Math.round(r.width*d),h=Math.round(r.height*d);if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h;}const c=cv.getContext('2d');c.setTransform(d,0,0,d,0,0);return{c,w:r.width,h:r.height};}
const screen=(w,h)=>{const r=Math.min(w,h)*.45*S.view.s;return p=>({x:w/2+S.view.x+p.x*r,y:h/2+S.view.y+p.y*r});};
function drawGraph(t){
 const{c,w,h}=fit($('#gc'));c.clearRect(0,0,w,h);if(!S.g||!w)return;
 let target=S.layouts[S.proj];const n=S.pos.length;
 if(S.proj==='force'){if(!S.live)S.live=new Dim.LiveForce(S.g.vertices,S.g.edges);S.live.step(n>3000?1:3);target=Dim.normalizeLayout(S.live.getPositions());}
 const scale=Math.min(w,h)*.45*S.view.s,ox=w/2+S.view.x,oy=h/2+S.view.y;let moved=0;
 if(target&&n===target.length)for(let i=0;i<n;i++){const p=S.pos[i],dx=(target[i].x-p.x)*.14,dy=(target[i].y-p.y)*.14;p.x+=dx;p.y+=dy;const m=Math.abs(dx)+Math.abs(dy);if(m>moved)moved=m;}
 const still=S.proj==='force'?!!S.live.settled:moved*scale<.05;
 const X=new Float32Array(n),Y=new Float32Array(n);for(let i=0;i<n;i++){X[i]=ox+S.pos[i].x*scale;Y[i]=oy+S.pos[i].y*scale;}
 const E=S.g.edges,a=activeV(),alpha=Math.max(.06,Math.min(.55,350/(E.length+1))),{cols,groups}=colours();
 // edges: direct below 15k; above, a cached full layer when the view is still and a thinned sample while it moves
 if(E.length<=15000){c.lineWidth=.7;c.globalAlpha=a>=0?.08:alpha;c.strokeStyle='#7fb4cc';c.beginPath();for(const[i,j]of E){c.moveTo(X[i],Y[i]);c.lineTo(X[j],Y[j]);}c.stroke();}
 else{
  const key=[w,h,S.view.s,S.view.x,S.view.y,S.gen,S.proj].join();
  if(still&&(!S.edgeLayer||S.edgeLayer.key!==key)){
   const d=Math.min(devicePixelRatio||1,2),off=S.edgeLayer?.canvas||document.createElement('canvas');off.width=Math.round(w*d);off.height=Math.round(h*d);
   const o=off.getContext('2d');o.setTransform(d,0,0,d,0,0);o.clearRect(0,0,w,h);o.lineWidth=.5;o.globalAlpha=alpha;o.strokeStyle='#7fb4cc';o.beginPath();for(const[i,j]of E){o.moveTo(X[i],Y[i]);o.lineTo(X[j],Y[j]);}o.stroke();
   S.edgeLayer={canvas:off,key};
  }
  if(still&&S.edgeLayer?.key===key){c.globalAlpha=a>=0?.15:1;c.drawImage(S.edgeLayer.canvas,0,0,w,h);}
  else{const st=Math.ceil(E.length/15000);c.lineWidth=.5;c.globalAlpha=Math.min(.6,(a>=0?.08:alpha)*st);c.strokeStyle='#7fb4cc';c.beginPath();for(let k=0;k<E.length;k+=st){const[i,j]=E[k];c.moveTo(X[i],Y[i]);c.lineTo(X[j],Y[j]);}c.stroke();}
 }
 c.globalAlpha=1;
 if(a>=0){c.strokeStyle='#d8fffb';c.lineWidth=1.4;c.beginPath();for(const j of S.adj[a]){c.moveTo(X[a],Y[a]);c.lineTo(X[j],Y[j]);}c.stroke();}
 if(S.fx&&E.length){for(let k=0;k<Math.min(90,E.length);k++){const[i,j]=E[(k*37)%E.length],f=(t/2600+k*.618)%1;c.globalAlpha=Math.sin(f*Math.PI)*(a<0||i===a||j===a?.9:.05);c.fillStyle=cols[i];c.beginPath();c.arc(X[i]+(X[j]-X[i])*f,Y[i]+(Y[j]-Y[i])*f,1.7,0,7);c.fill();}c.globalAlpha=1;}
 // vertices: one path per colour
 const r=n>20000?1.1:n>3000?1.6:n>400?2.2:3.2;c.globalAlpha=a>=0?.2:1;
 for(const[colr,idx]of groups){c.fillStyle=colr;c.beginPath();if(n>3000)for(const i of idx)c.rect(X[i]-r,Y[i]-r,2*r,2*r);else for(const i of idx){c.moveTo(X[i]+r,Y[i]);c.arc(X[i],Y[i],r,0,6.2832);}c.fill();}
 c.globalAlpha=1;
 if(a>=0)for(const i of[...S.adj[a],a]){c.fillStyle=cols[i];c.beginPath();c.arc(X[i],Y[i],i===a?7:5,0,7);c.fill();}
 if(n<=40){c.fillStyle='#dce9f2';c.font='11px ui-monospace,monospace';for(let i=0;i<n;i++)c.fillText(S.g.vertices[i].label||i,X[i]+7,Y[i]-6);}
 const tip=$('#tip');
 if(a>=0){const v=S.g.vertices[a],at=v.attrs?Object.entries(v.attrs).filter(([k])=>k!==S.meta.groupField).slice(0,8).map(([k,x])=>k+': '+x).join('\n'):'';
  tip.style.display='block';tip.style.left=Math.max(0,Math.min(w-300,X[a]+14))+'px';tip.style.top=Math.max(0,Math.min(h-160,Y[a]+12))+'px';
  tip.textContent=`v${a}${S.pin===a?' [pinned]':''} · deg ${S.adj[a].length} · colour ${S.color[a]+1}\n${v.label}${S.meta.groupField&&v.group!==undefined?'\n'+S.meta.groupField+': '+v.group:''}${v.exact?'\nx = '+v.exact[0]+'\ny = '+v.exact[1]:''}${at?'\n'+at:''}`;tip.style.whiteSpace='pre-wrap';}else tip.style.display='none';
}
let gpu=null;try{gpu=new GPU($('#gl'));}catch(e){console.warn('GPU fallback',e.message);}
function drawDirections(t){
 const{c,w,h}=fit($('#dc'));c.clearRect(0,0,w,h);if(!w)return;
 const cx=w/2,cy=h/2,R=Math.max(20,Math.min(w,h)*.34),n=S.sorted.length;
 const a=n?S.sorted[S.pair%n]:null,b=n?S.sorted[(S.pair+1)%n]:null;
 const on=S.plasma&&gpu&&gpu.gl&&a&&gpu.draw(w,h,t/1000,[],[],[],-1,new Set(),{x:cx,y:cy,r:R,pair:{a,b}});
 $('#gl').style.display=on?'block':'none';
 c.strokeStyle='#4e8e9b';for(let r=.25;r<=1;r+=.25){c.globalAlpha=r===1?1:.35;c.beginPath();c.arc(cx,cy,R*r,0,7);c.stroke();}c.globalAlpha=1;
 if(!n){c.fillStyle='#7893a6';c.fillText('No directions for an imported abstract graph.',20,30);return;}
 const bins=new Array(72).fill(0);for(const d of S.sorted)bins[Math.floor(((d.angle+2*Math.PI)%(2*Math.PI))/(2*Math.PI)*72)%72]++;
 const mb=Math.max(...bins);c.fillStyle='#65e1df55';bins.forEach((v,i)=>{if(!v)return;const a0=-(i+1)/72*2*Math.PI,a1=-i/72*2*Math.PI;c.beginPath();c.arc(cx,cy,R*1.18,a0,a1);c.arc(cx,cy,R*(1.18+.2*v/mb),a1,a0,true);c.fill();});
 for(const d of S.sorted){c.strokeStyle=d.flag?'#76b8c988':'#45728455';c.beginPath();c.moveTo(cx,cy);c.lineTo(cx+d.xVal*R,cy-d.yVal*R);c.stroke();c.fillStyle=d.flag?'#9ad9e8':'#5b8799';c.beginPath();c.arc(cx+d.xVal*R,cy-d.yVal*R,2,0,7);c.fill();}
 const A={x:cx+a.xVal*R,y:cy-a.yVal*R},B={x:cx+b.xVal*R,y:cy-b.yVal*R};
 c.setLineDash([3,5]);c.strokeStyle='#bc9bff66';for(const p of[A,B]){c.beginPath();c.arc(p.x,p.y,R,0,7);c.stroke();}c.setLineDash([]);
 for(const[p,col,l]of[[A,'#79f4e8','a'],[B,'#ffd183','b']]){c.strokeStyle=c.fillStyle=col;c.lineWidth=2;c.beginPath();c.moveTo(cx,cy);c.lineTo(p.x,p.y);c.stroke();c.beginPath();c.arc(p.x,p.y,5,0,7);c.fill();c.font='13px ui-monospace,monospace';c.fillText(l,p.x+8,p.y-8);c.lineWidth=1;}
 const d=Math.hypot(A.x-B.x,A.y-B.y)/R;if(d>1e-6&&d<2){const hh=Math.sqrt(1-d*d/4),ux=(B.x-A.x)/(d*R),uy=(B.y-A.y)/(d*R);for(const s of[1,-1]){c.fillStyle='#fff';c.beginPath();c.arc((A.x+B.x)/2-s*uy*hh*R,(A.y+B.y)/2+s*ux*hh*R,4,0,7);c.fill();}}
}
function pairInfo(){
 const box=$('#pairinfo');box.replaceChildren();const n=S.sorted.length;$('#pairn').textContent=n?`pair ${S.pair%n+1} / ${n}`:'';if(!n)return;
 const a=S.sorted[S.pair%n],b=S.sorted[(S.pair+1)%n],cross=a.xVal*b.yVal-a.yVal*b.xVal,dot=a.xVal*b.xVal+a.yVal*b.yVal;
 const t=el('table',undefined,box),row=(...c)=>{const r=el('tr',undefined,t);c.forEach(x=>el('td',x,r));};
 row('','a','b');row('t',a.name,b.name);row('x',a.xLabel,b.xLabel);row('y',a.yLabel,b.yLabel);row('θ',(a.angle*180/Math.PI).toFixed(6)+'°',(b.angle*180/Math.PI).toFixed(6)+'°');row('x²+y² = 1 (exact)',String(a.unit),String(b.unit));row('Δθ',(Math.atan2(Math.abs(cross),dot)*180/Math.PI).toFixed(6)+'°','a·b = '+dot.toFixed(8));
}
const step=d=>{const n=S.sorted.length;if(n){S.pair=(S.pair+d+n)%n;pairInfo();}};

/* ── analysis ── */
function bars(cv,vals,labels,colors){const{c,w,h}=fit(cv);if(!w)return;c.clearRect(0,0,w,h);const mx=Math.max(1,...vals),bw=w/Math.max(1,vals.length);c.font='10px ui-monospace,monospace';c.textAlign='center';
 vals.forEach((v,i)=>{const bh=v/mx*(h-34);c.fillStyle=colors?colors[i]:'#65e1df';c.fillRect(i*bw+1,h-16-bh,Math.max(1,bw-2),bh);c.fillStyle='#7893a6';if(vals.length<=24||i%Math.ceil(vals.length/16)===0)c.fillText(labels[i],i*bw+bw/2,h-4);if(v&&bw>24){c.fillStyle='#dce9f2';c.fillText(v,i*bw+bw/2,h-20-bh);}});}
function analysis(){
 if(!S.g)return;
 const n=S.g.vertices.length,m=S.g.edges.length,s=S.stats,deg=S.adj.map(a=>a.length),md=n?maxOf(deg):0,t=$('#inv');t.replaceChildren();
 const row=(k,v)=>{const r=el('tr',undefined,t);el('th',k,r);el('td',v===undefined?'…':v,r);};
 const inf=x=>x===Infinity?'∞':x,cyc=o=>o&&(o.exact?inf(o.v):'≤ '+inf(o.v)+' (time limit)');
 row('vertices / edges',n.toLocaleString('en')+' / '+m.toLocaleString('en'));row('degree min / mean / max',n?`${minOf(deg)} / ${(2*m/n).toFixed(3)} / ${md}`:'—');row('density',n>1?(2*m/n/(n-1)).toExponential(3):'—');
 row('components (largest)',s.components&&`${s.components.count} (${s.components.largest})`);row('degeneracy (max k-core)',s.degeneracy);
 row('triangles',s.triangles);row('bipartite',s.bipartite===undefined?undefined:s.bipartite?'yes':'no');
 row('girth',cyc(s.girth));row('odd girth',cyc(s.oddGirth));row('max component diameter',s.diameter&&(s.diameter.exact?s.diameter.v:'≥ '+s.diameter.v+' (time limit)'));
 row('mean clustering / transitivity',s.clustering&&s.clustering+' / '+s.transitivity);
 row('clique number ω',s.clique&&(s.clique.proven?s.clique.size:'≥ '+s.clique.size));
 row('independence α',s.alpha&&(s.alpha.proven?s.alpha.size:'≥ '+Math.max(s.alpha.size,s.greedyAlpha)+(n>2500?' (greedy; exact search above 2500 vertices is skipped)':' (not proven)')));
 row('fractional bound χ ≥ n/α',s.alpha&&(s.alpha.proven&&s.alpha.size?(n/s.alpha.size).toFixed(3):'needs proven α'));
 row('DSATUR colours',n?maxOf(S.color)+1:0);
 boundsTable();
 const bw=Math.max(1,Math.ceil((md+1)/60)),hist=new Array(Math.ceil((md+1)/bw)).fill(0);deg.forEach(d=>hist[Math.floor(d/bw)]++);bars($('#hist'),hist,hist.map((_,i)=>bw>1?i*bw+'–'+(i*bw+bw-1):i));
 const col=S.coloring||S.color,k=col.length?maxOf(col)+1:0,pop=new Array(k).fill(0);col.forEach(c=>pop[c]++);bars($('#pop'),pop,pop.map((_,i)=>'c'+(i+1)),pop.map((_,i)=>PAL[i%PAL.length]));
 vertexTable(deg);
}
function vertexTable(deg){
 const v=$('#vtab'),q=$('#vq').value.trim().toLowerCase();if(v.dataset.gen==S.gen&&v.dataset.q===q)return;v.dataset.gen=S.gen;v.dataset.q=q;v.replaceChildren();
 const vs=S.g.vertices,extra=(S.meta.attrFields||[]).filter(f=>f!==S.meta.groupField).slice(0,3),h=el('tr',undefined,v);
 ['v','label','deg',...(S.meta.groupField?[S.meta.groupField]:[]),'x','y',...extra].forEach(x=>el('th',x,h));
 const hit=(p,i)=>!q||String(i)===q||String(p.label).toLowerCase().includes(q)||(p.group!==undefined&&String(p.group).toLowerCase().includes(q))||(p.attrs&&Object.values(p.attrs).some(x=>String(x).toLowerCase().includes(q)));
 let shown=0,total=0;const num=x=>Number.isFinite(x)?+x.toPrecision(8):'—';
 vs.forEach((p,i)=>{if(!hit(p,i))return;total++;if(shown>=300)return;shown++;const r=el('tr',undefined,v);r.style.cursor='pointer';
  [i,p.label,deg[i],...(S.meta.groupField?[p.group??'']:[]),p.exact?p.exact[0]:num(p.x),p.exact?p.exact[1]:num(p.y),...extra.map(f=>p.attrs?.[f]??'')].forEach(x=>el('td',x,r));r.onclick=()=>{S.pin=i;show('Graph');};});
 $('#vnote').textContent=total>shown?`showing ${shown} of ${total.toLocaleString('en')} ${q?'matches':'vertices'} · refine the search`:total+' '+(q?'matches':'vertices');
}
const seconds=()=>Math.max(1,+$('#budget').value||60)*1000;
const graphMsg=()=>({n:S.g.vertices.length,edges:S.g.edges});
function useColoring(c){
 if(!S.g.edges.every(([a,b])=>c[a]!==c[b]))throw Error('colouring failed validation');
 S.coloring=c;S.coloringVer++;$('#cmode').value='exact';tiles();
}
function engineJob(msg,on,out=$('#solvemsg')){
 const gen=S.gen;out.textContent='Working…';
 job(out.id==='boundmsg'?'bound':'solve',{...graphMsg(),...msg},d=>{
  if(gen!==S.gen)return;
  if(d.type==='progress'||d.type==='error')return out.textContent=d.m;
  try{out.textContent=on(d);}catch(e){out.textContent=e.message;}
  analysis();
 });
}
const effort=s=>`${s.conflicts} conflicts · ${s.seconds.toFixed(2)} s`;
function solve(k){
 engineJob({cmd:'solve',k,ms:seconds(),proof:!!k},d=>{
  if(d.chromatic){
   useColoring(d.coloring);
   if(d.exact){S.exact={chi:d.lower};S.bounds.chi=String(d.lower);tiles();return`χ(G) = ${d.lower} proven · ${d.conflicts} conflicts`;}
   S.bounds.chi=d.lower+' … '+d.upper;return`Time limit: ${d.lower} ≤ χ(G) ≤ ${d.upper}`;
  }
  if(d.coloring)useColoring(d.coloring);
  if(d.result==='UNSAT'&&d.cnf){S.proofText={cnf:d.cnf,drat:d.drat};$('#cnfbtn').disabled=$('#dratbtn').disabled=false;}
  return k+'-colourable: '+(d.result==='SAT'?'yes (validated)':d.result==='UNSAT'?'NO (UNSAT; CNF and DRAT proof available)':'undecided')+' · '+effort(d.stats);
 });
}
function forced(){
 const a=+$('#pa').value,b=+$('#pb').value,k=+$('#kk').value,n=S.g.vertices.length;
 if(![a,b].every(v=>Number.isInteger(v)&&v>=0&&v<n)||a===b)return $('#solvemsg').textContent='pick two different vertices';
 engineJob({cmd:'forced',a,b,k,ms:seconds()},d=>{
  if(d.coloring){useColoring(d.coloring);return`v${a} and v${b} can differ in a ${k}-colouring · ${effort(d.stats)}`;}
  return d.result==='UNSAT'?`No ${k}-colouring gives v${a}, v${b} different colours (forced equal, or G is not ${k}-colourable) · ${effort(d.stats)}`:'undecided · '+effort(d.stats);
 });
}
function critical(){
 const k=+$('#kk').value;
 engineJob({cmd:'critical',k,ms:seconds()},d=>{
  if(d.result!=='UNSAT')return d.result==='SAT'?`G is ${k}-colourable: no non-${k}-colourable core. Lower k.`:'undecided in time';
  const set=new Set(d.vertices),id=new Map(d.vertices.map((v,i)=>[v,i])),g={vertices:d.vertices.map(v=>S.g.vertices[v]),edges:S.g.edges.filter(([a,b])=>set.has(a)&&set.has(b)).map(([a,b])=>[id.get(a),id.get(b)])};
  const text=`${d.critical?'Vertex-critical':'Reduced (time limit)'} non-${k}-colourable subgraph: ${g.vertices.length} vertices, ${g.edges.length} edges`;
  setTimeout(()=>{showGraph(g,{abstract:S.abstract,F:S.F,title:'critical subgraph of '+(S.meta.title||'graph'),attrFields:S.meta.attrFields,groupField:S.meta.groupField});$('#solvemsg').textContent=text;status(text);});
  return text;
 });
}
function bound(kind){
 const n=S.g.vertices.length,limit={spectrum:Infinity,theta:150,fractional:200}[kind],out=$('#boundmsg');
 if(n>limit)return out.textContent=`${kind}: limited to ${limit} vertices`;
 engineJob({cmd:kind,ms:seconds()},d=>{
  if(kind==='spectrum'){S.spectrum=d.values||d.ritz;S.specApprox=!!d.approximate;const ap=d.approximate?'≈ ':'';S.bounds.hoffman=ap+d.hoffman.toFixed(4);S.bounds.lambda=ap+d.max.toFixed(4)+' / '+d.min.toFixed(4);return d.approximate?`Extreme eigenvalues by Lanczos (${d.steps} steps; Ritz values, so the Hoffman value is approximate)`:'Spectrum computed';}
  if(kind==='theta'){S.bounds.theta='≥ '+d.lower.toFixed(4)+(d.estimate-d.lower>5e-3?' (not converged)':'');return`ϑ(Ḡ) ≥ ${d.lower.toFixed(4)} after ${d.iterations} iterations`;}
  S.bounds.fractional=d.exact?d.lower.toFixed(4):d.lower.toFixed(4)+' … '+d.upper.toFixed(4);return`χf ${d.exact?'=':'in'} ${S.bounds.fractional} · ${d.sets} independent sets`;
 },out);
}
function boundsTable(){
 const t=$('#bounds');t.replaceChildren();const b=S.bounds,s=S.stats;
 for(const[k,v]of[['lower: clique ω',s.clique&&s.clique.size],['lower: Hoffman 1 − λmax/λmin',b.hoffman],['λmax / λmin',b.lambda],['lower: Lovász ϑ(Ḡ), certified',b.theta],['lower: fractional χf',b.fractional],['χ (SAT)',b.chi],['upper: best colouring found',upperBound()],['upper: degeneracy + 1',s.degeneracy===undefined?undefined:s.degeneracy+1]]){const r=el('tr',undefined,t);el('th',k,r);el('td',v??'—',r);}
 const{c,w,h}=fit($('#spec'));if(!w)return;c.clearRect(0,0,w,h);const v=S.spectrum;c.font='10px ui-monospace,monospace';if(!v){c.fillStyle='#7893a6';c.fillText('Press “Spectrum”.',8,16);return;}
 const hi=Math.max(maxOf(v),1),lo=Math.min(minOf(v),-1),Y=x=>10+(h-26)*(hi-x)/(hi-lo);c.strokeStyle='#29404f';c.beginPath();c.moveTo(0,Y(0));c.lineTo(w,Y(0));c.stroke();
 c.fillStyle='#65e1df';v.forEach((x,i)=>c.fillRect(4+(w-8)*i/Math.max(1,v.length-1),Y(x),2,2));c.fillStyle='#7893a6';c.fillText(hi.toFixed(3),4,9);c.fillText(lo.toFixed(3),4,h-3);if(S.specApprox)c.fillText('Lanczos Ritz values ('+v.length+')',w-150,9);
}

/* ── datasets and proof ── */
const results={};
function datasetTable(){
 const t=$('#dtab');t.replaceChildren();const h=el('tr',undefined,t);['dataset','note','vertices','edges','ω','χ (SAT)','conflicts','s',''].forEach(x=>el('th',x,h));
 let group;
 for(const d of Datasets.all){
  if(d.group!==group){group=d.group;const r=el('tr',undefined,t),c=el('th',group,r);c.colSpan=9;c.style.color='var(--acc)';}
  const r=el('tr',undefined,t),x=results[d.name]||{};
  [d.name,d.note,x.n??'',x.m??'',x.clique??'',x.error||(x.lower===undefined?'':x.lower===x.upper?x.lower:x.lower+' … '+x.upper),x.conflicts??'',x.seconds?.toFixed(2)??''].forEach(v=>el('td',v,r));
  el('button','Load',el('td',undefined,r)).onclick=()=>{loadDataset(d);show('Graph');};
 }
}
function bench(){
 let done=0;$('#benchmsg').textContent='Running…';
 job('bench',{cmd:'bench',ms:Math.max(1,+$('#bms').value||5)*1000},d=>{
  if(d.type==='row'){results[d.name]=d;done++;$('#benchmsg').textContent=done+' / '+Datasets.all.length;datasetTable();}
  if(d.type==='done')$('#benchmsg').textContent='Done: '+done+' datasets, '+Object.values(results).filter(r=>r.lower===r.upper&&!r.error).length+' exact';
  if(d.type==='error')$('#benchmsg').textContent=d.m;
 });
}
function proveDeGrey(){
 const box=$('#proof'),btn=$('#prove');box.replaceChildren();btn.disabled=true;let live=el('li','',null);const t0=Date.now(),clock=$('#prooftime');
 job('proof',{cmd:'degrey',ms:1800000},d=>{
  if(d.type==='step'){live.remove();box.querySelector('[data-wait]')?.remove();const li=el('li',(d.ok===true?'✓ ':d.ok===false?'✗ ':'… ')+d.m,box);if(d.ok===undefined)li.dataset.wait=1;}
  else if(d.type==='progress'){box.append(live);live.textContent=d.m;clock.textContent=Math.round((Date.now()-t0)/1000)+' s';}
  else{live.remove();btn.disabled=false;clock.textContent=Math.round((Date.now()-t0)/1000)+' s';if(d.type==='error')el('li','✗ '+d.m,box);}
 });
}

/* ── gallery ── */
function thumb(key){
 const b=$(`#gallery [data-key="${key}"]`);if(!b||!S.layouts[key])return;const cv=b.querySelector('canvas'),{c,w}=fit(cv);if(!w)return;c.clearRect(0,0,w,w);
 const P=S.layouts[key].map(p=>({x:w/2+p.x*w*.45,y:w/2+p.y*w*.45})),E=S.g.edges,st=Math.ceil(E.length/20000);c.strokeStyle='#7fb4cc';c.globalAlpha=Math.min(.5,.16*st);c.lineWidth=.6;c.beginPath();for(let k=0;k<E.length;k+=st){const[i,j]=E[k];c.moveTo(P[i].x,P[i].y);c.lineTo(P[j].x,P[j].y);}c.stroke();c.globalAlpha=1;
 P.forEach((p,i)=>{c.fillStyle=PAL[S.color[i]%PAL.length];c.fillRect(p.x-1.2,p.y-1.2,2.4,2.4);});
}
function gallery(){
 const g=$('#gallery');if(!g.children.length)for(const p of PROJECTIONS){const b=el('button',undefined,g);b.dataset.key=p.key;b.title=p.desc;el('canvas',undefined,b);el('span',p.label,b);b.onclick=()=>{selectProj(p.key);show('Graph');};}
 if(S.tab==='Gallery'){PROJECTIONS.forEach(p=>thumb(p.key));}
}
function renderAll(){
 const l=new Dim.LiveForce(S.g.vertices,S.g.edges);l.step(S.g.vertices.length>3000?40:600);S.layouts.force=Dim.normalizeLayout(l.getPositions());thumb('force');
 const keys=PROJECTIONS.map(p=>p.key).filter(k=>!S.layouts[k]&&!tooHeavy(k)),gen=S.gen,total=keys.length;let done=0;$('#galmsg').textContent=total?'Computing '+total+'…':'All computed';
 if(total)job('gallery',{cmd:'project',keys,verts:S.g.vertices,edges:S.g.edges},d=>{if(gen!==S.gen)return;if(d.type==='layout'){done++;if(d.error)$(`#gallery [data-key="${d.key}"] span`).textContent+=' (failed: '+d.error+')';else{S.layouts[d.key]=d.pos;thumb(d.key);}$('#galmsg').textContent=done+' / '+total;}if(d.type==='error')$('#galmsg').textContent=d.m;});
}

/* ── import ── */
const IM={text:'',name:'',opt:{},sum:null,spec:null,table:0,auto:false,stay:false};
const ROLES=[['','—'],['id','vertex id'],['source','edge source'],['target','edge target'],['x','x / longitude'],['y','y / latitude'],['label','label'],['group','group (colour)'],['weight','weight'],['neighbors','neighbour list']];
const bytes=n=>n>1e6?(n/1e6).toFixed(1)+' MB':n>1e3?(n/1e3).toFixed(1)+' kB':n+' B';
const fillSelect=(sel,items,value)=>{sel.replaceChildren();for(const[v,t]of items)el('option',t,sel).value=v;sel.value=value;};
async function readFile(f){
 if(!f)return;if(f.size>Ingest.LIMIT.bytes)return status(`${f.name} is ${bytes(f.size)}; the limit is ${bytes(Ingest.LIMIT.bytes)}`);
 status('Reading '+f.name+' ('+bytes(f.size)+')…');
 try{openText(await f.text(),f.name,{auto:true,stay:S.tab==='Import'});}catch(e){status('Could not read '+f.name+': '+e.message);}
}
function openText(text,name,{auto=true,stay=false}={}){IM.text=text;IM.name=name||'pasted.txt';IM.opt={};IM.auto=auto;IM.stay=stay;inspect();}
function inspect(){
 $('#imsum').textContent='Reading '+IM.name+' ('+bytes(IM.text.length)+')…';$('#imlog').replaceChildren();
 job('ingest',{cmd:'inspect',text:IM.text,name:IM.name,opt:IM.opt},d=>{
  if(d.type==='progress')return $('#imsum').textContent=d.m;
  if(d.type==='error'){IM.sum=null;$('#imsum').textContent='Could not read '+IM.name+': '+d.m;status('Import failed: '+d.m);renderImport();show('Import');return;}
  IM.sum=d.summary;const g=d.summary.guess;
  IM.spec={mode:g.mode,edgeTable:g.edgeTable,nodeTable:g.nodeTable,roles:g.roles.map(r=>({...r})),filter:'',unit:'1',tol:'1e-6',exact:'auto',threshold:0,kcore:0,largest:false,cap:LIMIT};
  IM.table=g.edgeTable;
  $('#imsum').textContent=`${IM.name} · ${bytes(IM.text.length)} · ${d.summary.format}${d.summary.detail?' · '+d.summary.detail:''} · read in ${d.seconds.toFixed(2)} s`;
  renderImport();if(IM.auto)ingest();else show('Import');
 },600000);
}
const roleCol=(ti,r)=>ti<0||!IM.spec.roles[ti]?null:Object.keys(IM.spec.roles[ti]).find(k=>IM.spec.roles[ti][k]===r)??null;
function mapping(){
 const sp=IM.spec,T=IM.sum.tables,e=T[sp.edgeTable];if(!e)return['Choose the records table',false];
 if(sp.mode==='edges'){
  const a=roleCol(sp.edgeTable,'source'),b=roleCol(sp.edgeTable,'target');if(!a||!b)return[`Mark one field of “${e.path}” as edge source and one as edge target`,false];
  let t=`Edges from “${e.path}”: ${a} — ${b}`;
  if(sp.nodeTable>=0){const N=T[sp.nodeTable],x=roleCol(sp.nodeTable,'x'),y=roleCol(sp.nodeTable,'y');t+=` · vertices from “${N.path}” keyed by ${roleCol(sp.nodeTable,'id')||'row number'}`;if(x&&y)t+=` · positions (${x}, ${y})`;}
  else t+=' · vertices are the distinct endpoint values';
  if(sp.nodeTable!==sp.edgeTable){const unused=Object.entries(sp.roles[sp.edgeTable]).filter(([,r])=>['label','group','x','y'].includes(r)).map(([k,r])=>k+' ('+r+')');if(unused.length)t+=` · ${unused.join(', ')} describe edges, not vertices, so they are only usable in the row filter`;}
  return[t,true];
 }
 if(sp.mode==='adjacency'){const nb=roleCol(sp.edgeTable,'neighbors');return nb?[`Adjacency lists from “${e.path}”: ${roleCol(sp.edgeTable,'id')||'row number'} → ${nb}`,true]:['Mark the field holding neighbour lists',false];}
 if(sp.mode==='points'){const x=roleCol(sp.edgeTable,'x'),y=roleCol(sp.edgeTable,'y');if(!x||!y)return['Mark the x and y fields',false];
  const ex=sp.exact!=='off'&&e.profile.some(f=>(f.name===x||f.name===y)&&f.type==='exact')||sp.exact==='on';
  return[`Points (${x}, ${y}) from “${e.path}” → edges between points at distance ${sp.unit==='auto'?'(estimated)':sp.unit}${ex?' exactly; the number field is inferred from the square roots':' ± '+sp.tol+' relative'}`,true];}
 if(sp.mode==='matrix')return e.matrix?[`Square matrix “${e.path}”: entries with |a| > ${sp.threshold} become edges`,true]:[`“${e.path}” is not a square numeric matrix`,false];
 return['Unknown interpretation',false];
}
function readSpec(){
 const sp=IM.spec;if(!sp)return;
 sp.mode=$('#immode').value;sp.edgeTable=+$('#imedge').value;sp.nodeTable=+$('#imnode').value;sp.filter=$('#imfilter').value;
 sp.unit=$('#imunit').value.trim()||'1';sp.tol=$('#imtol').value.trim()||'1e-6';sp.exact=$('#imexact').value;sp.threshold=+$('#imthr').value||0;
 sp.kcore=Math.max(0,+$('#imkcore').value||0);sp.largest=$('#imlargest').checked;sp.cap=Math.max(1,Math.min(LIMIT,+$('#imcap').value||LIMIT));
}
function setRole(ti,name,role){
 const sp=IM.spec,R=sp.roles[ti];
 if(role){for(const k in R)if(R[k]===role&&k!==name)delete R[k];R[name]=role;}else delete R[name];
 const has=r=>Object.values(R).includes(r);
 if(has('source')&&has('target')){sp.mode='edges';sp.edgeTable=ti;if(sp.nodeTable===ti&&!has('id'))sp.nodeTable=-1;}
 else if(has('neighbors')){sp.mode='adjacency';sp.edgeTable=ti;}
 else if(sp.mode==='edges'&&sp.edgeTable!==ti&&(has('id')||has('x')))sp.nodeTable=ti;
 else if(has('x')&&has('y')&&sp.mode!=='edges'){sp.mode='points';sp.edgeTable=ti;}
 renderImport();
}
function renderImport(){
 const s=IM.sum,sp=IM.spec;$('#imwork').hidden=!s;$('#imempty').hidden=!!s;if(!s)return;
 $('#imdelimrow').hidden=s.format!=='Delimited text';
 if(s.options){$('#imdelim').value=IM.opt.delimiter||'auto';$('#imhead').value=IM.opt.header===undefined?'auto':IM.opt.header?'yes':'no';$('#imdec').value=IM.opt.decimalComma===undefined?'auto':IM.opt.decimalComma?'yes':'no';}
 const names=s.tables.map(t=>`${t.path} · ${t.rows.toLocaleString('en')} rows · ${t.columns.length} fields`);
 fillSelect($('#imtable'),names.map((x,i)=>[i,x]),IM.table);fillSelect($('#imedge'),names.map((x,i)=>[i,x]),sp.edgeTable);
 fillSelect($('#imnode'),[[-1,'none: vertices are the endpoint values'],...names.map((x,i)=>[i,x])],sp.nodeTable);
 $('#immode').value=sp.mode;
 for(const e of document.querySelectorAll('#imwork [data-mode]'))e.hidden=!e.dataset.mode.split(' ').includes(sp.mode);
 $('#imfilter').value=sp.filter;$('#imunit').value=sp.unit;$('#imtol').value=sp.tol;$('#imexact').value=sp.exact;$('#imthr').value=sp.threshold;$('#imkcore').value=sp.kcore;$('#imlargest').checked=sp.largest;$('#imcap').value=sp.cap;
 const notes=s.notes&&s.notes.length?' · '+s.notes.join(' · '):'';$('#imnotes').textContent=notes.slice(3,400);
 fieldTable();previewTable();checkImport();
}
function fieldTable(){
 const t=$('#imfields'),T=IM.sum.tables[IM.table],R=IM.spec.roles[IM.table];t.replaceChildren();
 const h=el('tr',undefined,t);['field','type','filled','distinct','range / samples','role'].forEach(x=>el('th',x,h));
 for(const f of T.profile){
  const r=el('tr',undefined,t);el('td',f.name,r);el('td',f.type,r);el('td',f.filled===T.rows?'all':f.filled.toLocaleString('en'),r);el('td',f.distinct.toLocaleString('en')+(f.capped?'+':''),r);
  el('td',f.min!==null&&(f.type==='int'||f.type==='float')?`${+f.min.toPrecision(6)} … ${+f.max.toPrecision(6)}`:f.samples.join(' · '),r);
  const sel=el('select',undefined,el('td',undefined,r));sel.setAttribute('aria-label','Role of '+f.name);for(const[v,l]of ROLES)el('option',l,sel).value=v;sel.value=R[f.name]||'';sel.onchange=()=>setRole(IM.table,f.name,sel.value);
  if(R[f.name])r.classList.add('mapped');
 }
}
function previewTable(){
 const t=$('#impreview'),T=IM.sum.tables[IM.table],R=IM.spec.roles[IM.table];t.replaceChildren();
 const h=el('tr',undefined,t);for(const c of T.columns){const th=el('th',c,h);if(R[c]){th.append(' ');el('span',R[c],th).className='badge';}}
 for(const row of T.preview){const r=el('tr',undefined,t);row.forEach(v=>el('td',v,r));}
 $('#imprevnote').textContent=`first ${T.preview.length} of ${T.rows.toLocaleString('en')} rows`;
}
function checkImport(){
 const[txt,ok]=mapping();let filterErr='';
 try{if(IM.spec.filter)Ingest.compileFilter(IM.spec.filter,IM.sum.tables[IM.spec.edgeTable].columns);}catch(e){filterErr=e.message;}
 $('#imcheck').textContent=filterErr||txt;$('#imcheck').className=ok&&!filterErr?'ok':'bad';$('#imbuild').disabled=!ok||!!filterErr;
 return ok&&!filterErr;
}
function ingest(){
 if(!IM.sum)return;readSpec();
 if(!checkImport()){show('Import');return;}
 const log=$('#imlog'),t0=performance.now();log.replaceChildren();const live=el('li','Building…',log);$('#imbuild').disabled=true;
 job('ingest',{cmd:'ingest',text:IM.text,name:IM.name,opt:IM.opt,spec:IM.spec},d=>{
  if(d.type==='progress'){live.textContent='Building… '+d.m;return;}
  $('#imbuild').disabled=false;live.remove();
  if(d.type==='error'){el('li','✗ '+d.m,log).className='bad';status('Import failed: '+d.m);show('Import');return;}
  showGraph(d.graph,{dirs:d.dirs||[],abstract:d.abstract,F:d.gens?FieldCore.create(d.gens):null,title:IM.name,attrFields:d.attrFields,groupField:d.groupField});
  if(d.gens)$('#gens').value=d.gens.join(', ');
  if(d.groupField&&[...$('#cmode').options].some(o=>o.value==='attr:'+d.groupField)){$('#cmode').value='attr:'+d.groupField;S.colorCache=null;}
  for(const l of d.log)el('li','✓ '+l,log);for(const w of d.warn)el('li','⚠ '+w,log).className='warn';
  el('li',`done in ${((performance.now()-t0)/1000).toFixed(2)} s${d.graph.info.hasCoords?' · the Geometric layout uses the imported coordinates':''}`,log);
  status(IM.name+'\n'+d.log.join('\n')+(d.warn.length?'\n⚠ '+d.warn.join('\n⚠ '):''));
  if(!IM.stay)show('Graph');
 },600000);
}
{
 for(const s of Samples.list)el('option',s.name,$('#imsample'));
 $('#imsample').onchange=e=>{const v=e.target.value;e.target.value='';if(!v)return;const s=Samples.get(v);openText(s.text,s.file,{auto:true,stay:true});};
 const pick=async e=>{const f=e.target.files[0];e.target.value='';await readFile(f);};
 $('#imfile').onchange=pick;$('#openfile').onchange=pick;$('#toimport').onclick=()=>show('Import');
 $('#impastebtn').onclick=()=>{$('#impastecard').hidden=!$('#impastecard').hidden;if(!$('#impastecard').hidden)$('#impaste').focus();};
 $('#impasteparse').onclick=()=>{const t=$('#impaste').value;if(t.trim())openText(t,$('#impastename').value.trim()||'pasted.txt',{auto:true,stay:true});};
 $('#imtable').onchange=e=>{IM.table=+e.target.value;fieldTable();previewTable();};
 for(const id of['#immode','#imedge','#imnode'])$(id).onchange=()=>{readSpec();if(id==='#imedge')IM.table=IM.spec.edgeTable;renderImport();};
 for(const id of['#imfilter','#imunit','#imtol','#imexact','#imthr','#imkcore','#imlargest','#imcap'])$(id).addEventListener('input',()=>{readSpec();checkImport();});
 for(const id of['#imdelim','#imhead','#imdec'])$(id).onchange=()=>{const v=x=>$(x).value;IM.opt={delimiter:v('#imdelim')==='auto'?undefined:v('#imdelim'),header:v('#imhead')==='auto'?undefined:v('#imhead')==='yes',decimalComma:v('#imdec')==='auto'?undefined:v('#imdec')==='yes',format:'delimited'};IM.auto=false;inspect();};
 $('#imbuild').onclick=ingest;
 let depth=0;const files=e=>[...(e.dataTransfer?.types||[])].includes('Files');
 addEventListener('dragenter',e=>{if(!files(e))return;e.preventDefault();depth++;$('#drop').hidden=false;});
 addEventListener('dragover',e=>{if(files(e))e.preventDefault();});
 addEventListener('dragleave',e=>{if(!files(e))return;if(--depth<=0){depth=0;$('#drop').hidden=true;}});
 addEventListener('drop',e=>{if(!files(e))return;e.preventDefault();depth=0;$('#drop').hidden=true;readFile(e.dataTransfer.files[0]);});
}


/* ── field lab ── */
function calc(){
 const F=S.F,t=$('#calc');t.replaceChildren();const row=(k,v)=>{const r=el('tr',undefined,t);el('th',k,r);el('td',v,r);};
 try{const a=F.parse($('#expr').value),[nn,nd]=F.norm(a),sq=F.sqrt(a);
  row('canonical',F.format(a));row('≈',F.val(a).toPrecision(15));row('inverse',F.isZero(a)?'—':F.format(F.inv(a)));row('norm K/ℚ',nd===1n?String(nn):nn+'/'+nd);row('square',F.format(F.mul(a,a)));row('√ in K',sq?F.format(sq):'does not exist in K');
  const u=F.add(F.rat(1),F.mul(a,a));row('unit vector from t',`(${F.format(F.div(F.sub(F.rat(1),F.mul(a,a)),u))},  ${F.format(F.div(F.add(a,a),u))})`);
  row('Galois conjugates',Array.from({length:F.dim},(_,m)=>'σ'+m+' = '+F.val(a,m).toFixed(6)).join('   '));
 }catch(e){row('error',e.message);}
}
function fieldLab(){
 const F=S.F,t=$('#tower');t.replaceChildren();let name='ℚ';
 for(let i=0;i<=F.k;i++){const r=el('tr',undefined,t);if(i)name='ℚ('+F.gens.slice(0,i).map(g=>'√'+g)+')';el('td',name,r);el('td','degree '+(1<<i),r);}
 const m=$('#mtab');m.replaceChildren();const tab=el('table',undefined,m),head=el('tr',undefined,tab);el('th','×',head);F.labels.forEach(l=>el('th',l,head));
 for(let i=0;i<F.dim;i++){const r=el('tr',undefined,tab);el('th',F.labels[i],r);for(let j=0;j<F.dim;j++){const d=el('td',F.format(F.mul(F.basis(i),F.basis(j))),r);d.style.background=`hsl(${(i^j)*360/F.dim} 45% 17%)`;d.style.overflowWrap='normal';}}
 calc();
}

/* ── wiring ── */
const TABS=['Graph','Directions','Analysis','Import','Datasets','Proof','Gallery','Field lab','Code map'];
function show(tab){
 S.tab=tab;document.querySelectorAll('.view').forEach(v=>v.classList.toggle('on',v.dataset.v===tab));[...$('#tabs').children].forEach(b=>b.classList.toggle('on',b.textContent===tab));
 if(tab==='Analysis')analysis();if(tab==='Gallery')gallery();if(tab==='Directions')pairInfo();if(tab==='Code map')drawCode();if(tab==='Datasets')datasetTable();if(tab==='Import')renderImport();
}
TABS.forEach(t=>el('button',t,$('#tabs')).onclick=()=>show(t));
{const groups={};for(const p of PROJECTIONS){let g=groups[p.group];if(!g){g=groups[p.group]=el('optgroup',undefined,$('#proj'));g.label=p.group;}el('option',p.label,g).value=p.key;}}
{const add=(label,names)=>{const g=el('optgroup',undefined,$('#preset'));g.label=label;names.forEach(k=>el('option',k,g));};
 add('Parameter presets',Object.keys(PRESETS));for(const group of new Set(Datasets.all.map(d=>d.group)))add(group,Datasets.all.filter(d=>d.group===group).map(d=>d.name));}
$('#preset').onchange=e=>applyPreset(e.target.value);
$('#build').onclick=build;
for(const id of['#gens','#ts','#mode','#maxv','#rounds'])$(id).addEventListener('input',()=>presetPoints=null);
$('#auto').onclick=()=>{try{presetPoints=null;$('#ts').value=tsText(autoTs(FieldCore.create(parseGens())));}catch(e){status(e.message);}};
const copy=async(text,what)=>{try{await navigator.clipboard.writeText(text);status(what+' copied ('+text.length.toLocaleString('en')+' characters)');}catch{$('#impaste').value=text;$('#impastecard').hidden=false;status('Clipboard blocked: '+what+' placed in the paste box of the Import view');}};
$('#copy').onclick=()=>copy(JSON.stringify({gens:S.abstract?undefined:S.F.gens,n:S.g.vertices.length,labels:S.g.vertices.map(v=>v.label),points:S.abstract?undefined:S.g.vertices.map(v=>v.exact),edges:S.g.edges}),'JSON');
$('#csv').onclick=()=>{const q=s=>/[",\n]/.test(s)?'"'+String(s).replace(/"/g,'""')+'"':String(s),L=S.g.vertices.map(v=>q(v.label));copy('source,target\n'+S.g.edges.map(([a,b])=>L[a]+','+L[b]).join('\n'),'CSV edge list');};
$('#back').onclick=back;$('#vq').oninput=()=>vertexTable(S.adj.map(a=>a.length));
$('#dimacs').onclick=()=>copy(`p edge ${S.g.vertices.length} ${S.g.edges.length}\n`+S.g.edges.map(([a,b])=>`e ${a+1} ${b+1}`).join('\n'),'DIMACS');
$('#proj').onchange=e=>{S.autoProj=false;selectProj(e.target.value);};
$('#fx').onclick=e=>{S.fx=!S.fx;e.target.classList.toggle('on',S.fx);};
$('#plasma').onclick=e=>{S.plasma=!S.plasma;e.target.classList.toggle('on',S.plasma);};
$('#fit').onclick=()=>{S.view={s:1,x:0,y:0};S.pin=-1;};
$('#prev').onclick=()=>step(-1);$('#next').onclick=()=>step(1);
$('#play').onclick=e=>{S.play=!S.play;e.target.textContent=S.play?'Pause':'Play';};
$('#solve').onclick=()=>solve(0);document.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>solve(+b.dataset.k));
$('#renderall').onclick=renderAll;
$('#run').onclick=()=>runScript();$('#ksolve').onclick=()=>solve(Math.max(1,+$('#kk').value||4));$('#forced').onclick=forced;$('#critical').onclick=critical;
document.querySelectorAll('[data-bound]').forEach(b=>b.onclick=()=>bound(b.dataset.bound));
$('#stop').onclick=()=>{jobs.solve?.stop();jobs.bound?.stop();$('#solvemsg').textContent=$('#boundmsg').textContent='Stopped';};
$('#cnfbtn').onclick=()=>copy(S.proofText.cnf,'CNF');$('#dratbtn').onclick=()=>copy(S.proofText.drat,'DRAT proof');
$('#bench').onclick=bench;$('#prove').onclick=proveDeGrey;$('#proofstop').onclick=()=>{jobs.proof?.stop();$('#prove').disabled=false;$('#prooftime').textContent='stopped';};$('#expr').oninput=calc;
{const cv=$('#gc');let drag=null;
 const at=e=>{const r=cv.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top,w:r.width,h:r.height};};
 const hit=p=>{const T=screen(p.w,p.h);let best=-1,d=144;S.pos.forEach((q,i)=>{const s=T(q),dd=(s.x-p.x)**2+(s.y-p.y)**2;if(dd<d){d=dd;best=i;}});return best;};
 cv.onpointerdown=e=>{drag={...at(e),moved:false};cv.setPointerCapture(e.pointerId);};
 cv.onpointermove=e=>{const p=at(e);if(drag){const dx=p.x-drag.x,dy=p.y-drag.y;if(drag.moved||Math.hypot(dx,dy)>3){S.view.x+=dx;S.view.y+=dy;drag={...p,moved:true};}}else S.hover=hit(p);};
 cv.onpointerup=e=>{if(drag&&!drag.moved){const i=hit(at(e));S.pin=i===S.pin?-1:i;}drag=null;};
 cv.onpointerleave=()=>S.hover=-1;
 cv.addEventListener('wheel',e=>{e.preventDefault();const p=at(e),f=Math.exp(-e.deltaY*.0015),s=Math.max(.3,Math.min(30,S.view.s*f)),k=s/S.view.s,mx=p.x-p.w/2,my=p.y-p.h/2;S.view={s,x:mx-(mx-S.view.x)*k,y:my-(my-S.view.y)*k};},{passive:false});
}
addEventListener('keydown',e=>{if(/INPUT|TEXTAREA|SELECT|BUTTON/.test(e.target.tagName))return;if(e.key==='ArrowRight')step(1);else if(e.key==='ArrowLeft')step(-1);else if(e.key===' '){e.preventDefault();$('#play').click();}else if(e.key==='Escape')S.pin=-1;});
let last=0;const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;if(calm){S.play=false;S.fx=false;S.plasma=false;}
function loop(t){
 if(S.play&&S.tab==='Directions'&&t-last>3500){last=t;step(1);}
 if(S.tab==='Graph')drawGraph(t);else if(S.tab==='Directions')drawDirections(calm?0:t);
 requestAnimationFrame(loop);
}
addEventListener('resize',()=>show(S.tab));
