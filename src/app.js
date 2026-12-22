const APP_VERSION='%%VERSION%%';
const $=s=>document.querySelector(s),el=(t,x,p)=>{const e=document.createElement(t);if(x!==undefined)e.textContent=x;p&&p.append(e);return e;};
const PAL=['#338ced','#e76624','#00a888','#d28e05','#e24d8b','#0aac23','#9887ef','#eb6263','#65e1df','#f2f27a','#ff91df','#a8e063','#c9d6df','#b8865b']; // first 8: CVD-validated on the panel surface
const RAMP=[[23,87,172],[37,125,224],[81,156,237],[157,200,247],[204,227,253]]; // one-hue sequential ramp, dark → light
const ramp=t=>{t=Math.max(0,Math.min(1,Number.isFinite(t)?t:0))*(RAMP.length-1);const i=Math.min(RAMP.length-2,Math.floor(t)),f=t-i,a=RAMP[i],b=RAMP[i+1];return`rgb(${a.map((x,k)=>Math.round(x+(b[k]-x)*f)).join(',')})`;};
const N=v=>Charts.fmt(v),I=v=>Number(v).toLocaleString('en');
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
const S={F:null,g:null,dirs:[],sorted:[],pair:0,play:true,adj:[],color:[],exact:null,stats:{},layouts:{},proj:'geometric',pos:[],view:{s:1,x:0,y:0},hover:-1,pin:-1,tab:'Graph',gen:0,vsize:1,ealpha:1,labels:'auto',renderer:'auto',emode:'plain',dirHover:-1,glGen:-1,inspected:-1,history:[],meta:{},colorCache:null,coloringVer:0,edgeLayer:null,live:null,coloring:null,proofText:null,spectrum:null,bounds:{},fx:true,plasma:true,abstract:false};
const LIBURL=URL.createObjectURL(new Blob([$('#vgraph').textContent,'\n',$('#lib').textContent],{type:'text/javascript'}));
const jobs={};
const toast=(m,kind='info',ms)=>{const box=$('#toasts');if(!box)return;const t=el('div',undefined,box);t.className='toast '+kind;t.setAttribute('role',kind==='error'?'alert':'status');el('span',m,t);const x=el('button','×',t);x.setAttribute('aria-label','Dismiss');x.onclick=()=>t.remove();if(kind!=='error'||ms)setTimeout(()=>t.remove(),ms||(kind==='warn'?8000:4500));while(box.children.length>4)box.firstChild.remove();};
addEventListener('error',e=>{if(e.message&&!/ResizeObserver/.test(e.message))toast('Unexpected error: '+e.message,'error');});
addEventListener('unhandledrejection',e=>toast('Unexpected error: '+(e.reason&&e.reason.message||e.reason),'error'));
const JOBNAME={stats:'invariants',solve:'solver',bound:'bounds',build:'construction',ingest:'import',bench:'benchmark',proof:'proof',gallery:'projections',project:'layout'};
function jobsChanged(){
 const box=$('#jobs'),names=Object.keys(jobs);box.hidden=!names.length;box.replaceChildren();if(!names.length)return;
 el('i',undefined,box).className='spin';el('span','Running: '+names.map(k=>JOBNAME[k]||k).join(', '),box);
 const b=el('button','Stop all',box);b.onclick=()=>{for(const k of Object.keys(jobs))jobs[k].stop();$('#prove').disabled=false;toast('Stopped all background work');};
}
function job(name,msg,on,timeout){
 jobs[name]?.stop();
 let w;try{w=new Worker(LIBURL);}catch(e){on({type:'error',m:'cannot start a background worker: '+e.message});return;}
 let timer;
 const stop=()=>{w.terminate();clearTimeout(timer);if(jobs[name]&&jobs[name].w===w){delete jobs[name];jobsChanged();}};
 jobs[name]={stop,w};jobsChanged();
 w.onmessage=({data})=>{try{on(data);}catch(e){console.error(e);toast('Display error: '+e.message,'error');}if(['built','done','solved','error','inspected'].includes(data.type))stop();};
 w.onerror=e=>{e.preventDefault();on({type:'error',m:e.message||'the background worker stopped (possibly out of memory)'});stop();};
 w.onmessageerror=()=>{on({type:'error',m:'a result could not be transferred from the worker'});stop();};
 if(timeout)timer=setTimeout(()=>{on({type:'error',m:'timed out after '+Math.round(timeout/1000)+' s'});stop();},timeout);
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
 const p=PRESETS[name];presetPoints=p.points||null;$('#params').open=true;$('#preset').value=name;S.nextPreset=name;
 $('#gens').value=p.gens.join(', ');
 $('#ts').value=tsText(p.auto?autoTs(FieldCore.create(p.gens)):p.ts);
 $('#mode').value=p.mode||'core';$('#rounds').value=p.rounds??2;$('#maxv').value=p.maxv??350;
 build();
}
function loadDataset(d){
 presetPoints=null;$('#preset').value=d.name;S.nextPreset=d.name;
 if(d.script){$('#script').value=d.script.trim();$('#scriptbox').open=true;$('#params').open=false;return runScript(d.name+(d.note?' · '+d.note:''),true);}
 jobs.build?.stop();$('#build').disabled=false;const g=d.make();
 showGraph(Ingest.fromEdges(g.n,g.edges),{abstract:true,title:d.name});
 status(d.name+(d.note?' · '+d.note:'')+'\n'+g.n+' vertices, '+g.edges.length+' edges (abstract graph)');
}
function runScript(title,keepPreset){
 const t0=performance.now();status('Constructing…');$('#build').disabled=true;
 job('build',{cmd:'script',text:$('#script').value},d=>{
  if(d.type==='progress')return status('Constructing… '+d.m);
  $('#build').disabled=false;
  if(d.type==='error'){toast('Script failed: '+d.m,'error');return status('Script failed: '+d.m);}
  $('#gens').value=d.gens.join(', ');
  showGraph(d.graph,{dirs:d.dirs,abstract:false,F:FieldCore.create(d.gens),title:title||'Construction script',keepPreset});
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
  showGraph(d.graph,{dirs:d.dirs,abstract:false,F:S.F,title:'Parameter generator',keepPreset:true});
  status(`Built in ${((performance.now()-t0)/1000).toFixed(2)} s\n${i.tried?i.tried+' intersections tested, '+i.rejected+' outside K (discarded)\n':''}All ${d.graph.edges.length} edges verified exactly (‖u−v‖² = 1)${i.capped?'\nVertex cap reached':''}${d.errors.length?'\nSkipped:\n'+d.errors.slice(0,8).join('\n'):''}`);
 });
}
const LIMIT=Ingest.LIMIT.vertices;

/* ── graph state and history ── */
function showGraph(g,ctx={}){
 if(S.g&&!ctx.noHistory){S.history.push({g:S.g,dirs:S.dirs,abstract:S.abstract,F:S.F,meta:S.meta});if(S.history.length>6)S.history.shift();}
 S.dirs=ctx.dirs||[];S.sorted=[...S.dirs].sort((a,b)=>a.angle-b.angle);S.pair=0;S.abstract=!!ctx.abstract;
 S.meta={title:ctx.title||'',attrFields:ctx.attrFields||[],groupField:ctx.groupField||null,preset:ctx.preset!==undefined?ctx.preset:S.nextPreset||null};S.nextPreset=null;
 if(ctx.F&&ctx.F!==S.F)setField(ctx.F);
 // a graph without coordinates gets a structural layout instead of the placeholder spiral, unless the user picked one
 const flat=S.abstract&&!(g.info&&g.info.hasCoords)&&g.vertices.length>12;
 if(flat&&S.proj==='geometric'){S.proj=g.vertices.length>2000?'spectral':'force';S.autoProj=true;}
 else if(!flat&&S.autoProj){S.proj='geometric';S.autoProj=false;}
 const named=[...$('#preset').options].some(o=>o.value&&o.value===ctx.title);if(S.meta.preset)$('#preset').value=S.meta.preset;else if(!named&&!ctx.keepPreset)$('#preset').value='';
 setGraph(g);pairInfo();
}
function back(){const p=S.history.pop();if(!p)return;showGraph(p.g,{...p.meta,dirs:p.dirs,abstract:p.abstract,F:p.F,noHistory:true,keepPreset:false});status('Back to '+(p.meta.title||'the previous graph'));}
function setGraph(g){
 S.gen++;for(const k of Object.keys(jobs))if(!['build','bench','proof','ingest'].includes(k))jobs[k].stop();
 const n=g.vertices.length;
 S.g=g;S.adj=Engine.adjacency(n,g.edges);S.color=Engine.dsatur(n,S.adj);S.exact=null;S.stats={};S.pin=S.hover=-1;S.coloring=null;S.proofText=null;S.spectrum=null;S.specApprox=false;S.bounds={};S.colorCache=null;S.edgeLayer=null;S.live=null;S.inspected=-2;S.find=null;S.chartKeys={};S.layoutTime={};S.layoutErr={};S.edgeCols=null;S.view={s:1,x:0,y:0};
 if($('#cmode').value==='exact')$('#cmode').value='dsatur';
 colourOptions();
 const circle=g.vertices.map((_,i)=>({x:Math.cos(2*Math.PI*i/n),y:Math.sin(2*Math.PI*i/n)}));
 S.layouts={geometric:Embed.normalize(g.vertices.map(v=>({x:v.x,y:-v.y}))),circular:circle,
  spindle:g.vertices.map((v,i)=>{const a=v.moser?i*2.399:i/n*2*Math.PI,r=v.moser?.4:1;return{x:r*Math.cos(a),y:r*Math.sin(a)};})};
 S.pos=S.layouts.geometric.map(p=>({...p}));S.linfo={};S.lhover=-1;S.lpaneP=null;S.mark=null;S.markVer=(S.markVer||0)+1;S.alignKey=null;S.sel=new Set();S.selVer++;S.focusCache=null;S.sizeCache=null;S.miniCache=null;S.band=null;S.lmorph=null;S.lcache={};
 $('#solvemsg').textContent='';$('#boundmsg').textContent='';$('#cnfbtn').disabled=$('#dratbtn').disabled=true;$('#pa').value=0;$('#pb').value=Math.max(0,Math.min(1,n-1));$('#galmsg').textContent='';$('#gallery').replaceChildren();
 $('#back').disabled=!S.history.length;$('#graphtitle').textContent=S.meta.title||'';
 sizeOptions();renderSelbar();channelsReset();graphToolsReset();projList();tiles();analysis();gallery();selectProj(tooHeavy(S.proj)?'geometric':S.proj);if(S.tab==='Data fields')fieldsTab();if(S.pendingLink){const L=S.pendingLink;S.pendingLink=null;applyLink(L);}if(n<=3000&&n>1)setTimeout(()=>{if(S.g===g&&!S.spectrum&&!jobs.bound)bound('spectrum');},50);if(S.tab==='Layouts')layoutsTab();
 job('stats',{cmd:'stats',n,edges:g.edges,budget:n>20000?8000:6000},d=>{if(d.type==='stat'){S.stats[d.k]=d.v;if(['clique','alpha','coreNumbers','localClustering'].includes(d.k))S.colorCache=null;if(S.tab==='Analysis'||d.k==='alpha')analysis();if(d.k==='components'||d.k==='degeneracy')tiles();if(d.k==='coreNumbers'||d.k==='localClustering')S.inspected=-2;}else if(d.type==='error')toast('Invariants: '+d.m,'warn');});
}
const upperBound=()=>{const k=c=>c&&c.length?maxOf(c)+1:0,d=k(S.color);return S.coloring?Math.min(d,k(S.coloring)):d;};
function tiles(){
 const t=$('#tiles'),n=S.g.vertices.length,m=S.g.edges.length;t.replaceChildren();
 const third=S.dirs.length?['directions',S.dirs.length]:S.meta.groupField?['groups ('+S.meta.groupField+')',new Set(S.g.vertices.map(v=>v.group)).size]:['components',S.stats.components?S.stats.components.count:'…'];
 for(const[k,v]of[['vertices',I(n)],[S.abstract?'edges':'unit edges',I(m)],third,[S.exact?'χ(G) proven':'χ(G) ≤',S.exact?S.exact.chi:upperBound()]]){const d=el('div',v,t);el('small',k,d);}
}
const tooHeavy=k=>S.g&&S.g.vertices.length>(PLIMIT[k]||Infinity);
const activeV=()=>S.pin>=0?S.pin:S.hover;
function colourOptions(){
 const sel=$('#cmode');for(const o of[...sel.querySelectorAll('[data-attr]')])o.remove();
 const vs=S.g.vertices,fields=[...new Set([S.meta.groupField,...(S.meta.attrFields||[])].filter(Boolean))].slice(0,12);
 for(const f of fields){
  const get=f===S.meta.groupField?v=>v.group:v=>v.attrs?.[f],vals=new Set();let numeric=true;
  for(const v of vs){const x=get(v);if(x===undefined||x===null||x==='')continue;vals.add(x);if(typeof x!=='number')numeric=false;if(vals.size>5000)break;}
  if(!vals.size)continue;
  if(vals.size<=64&&!(numeric&&vals.size>PAL.length)){const o=el('option','Colour: '+f+' ('+vals.size+')',sel);o.value='attr:'+f;o.dataset.attr=1;}
  else if(numeric){const o=el('option','Colour: '+f+' (scale)',sel);o.value='num:'+f;o.dataset.attr=1;}
 }
 if(![...sel.options].some(o=>o.value===sel.value))sel.value='dsatur';
}
const cat=i=>i<PAL.length?PAL[i]:`hsl(${(i*137.508)%360} 68% 63%)`;
const NONE='#33414d';
function vertexColors(m){
 const n=S.g.vertices.length,scale=(lo,hi,title)=>{S.legend={ramp:true,lo,hi,title};};S.legend=null;
 if(m.startsWith('dim:'))return dimColours(m);
 if(m==='community')return commColours();
 if(m==='exact'&&S.coloring){S.legend={cat:true,title:'solver colouring',items:[...new Set(S.coloring)].sort((a,b)=>a-b).slice(0,24).map(c=>['c'+(c+1),cat(c)])};return S.coloring.map(c=>cat(c));}
 if(m==='degree'){const d=S.adj.map(a=>a.length),mx=Math.max(1,maxOf(d)),mn=minOf(d);scale(I(mn),I(mx),'degree (√ scale)');return d.map(x=>ramp(Math.sqrt((x-mn)/Math.max(1,mx-mn))));}
 if(m==='mark'){const M=S.mark;if(!M||!M.set.size){S.legend={note:'Nothing is marked yet: mark vertices from the Data fields view (pair focus or contradictions)'};return S.g.vertices.map(()=>NONE);}S.legend={cat:true,title:M.title,items:[[M.label+' ('+I(M.set.size)+')','#ffd183'],['other vertices','#2c4556']]};return Array.from({length:n},(_,i)=>M.set.has(i)?'#ffd183':'#2c4556');}
 if(m==='distort'){const key=S.proj,d=distortColors(key);if(!d){S.legend={note:key==='force'?'The live force layout keeps moving: compute Force in the Layouts view to score it':'Distortion appears once '+projLabel(key)+' is scored (Layouts view)'};return S.g.vertices.map(()=>NONE);}scale(d.lo,d.hi,'distortion of '+projLabel(key)+' (mean |αℓ−d|/d within 2 hops, 5th–95th percentile)');return d.cols;}
 if(m==='comp'){const c=Engine.components(n,S.adj).comp;S.legend={cat:true,title:'component',items:[...new Set(c)].slice(0,12).map(k=>['#'+(k+1),cat(k)])};return c.map(c=>cat(c));}
 if(m==='bfs'){if(S.pin<0){S.legend={note:'Pin a vertex (click it) to colour by distance from it'};return S.g.vertices.map(()=>NONE);}const d=new Int32Array(n).fill(-1),s=S.pin;const q=[s];d[s]=0;for(let z=0;z<q.length;z++)for(const j of S.adj[q[z]])if(d[j]<0){d[j]=d[q[z]]+1;q.push(j);}const mx=Math.max(1,maxOf(d));scale('0',I(mx),'hops from '+(S.g.vertices[s].label??'v'+s));return Array.from(d,x=>x<0?NONE:ramp(x/mx));}
 if(m==='core'){const c=S.stats.coreNumbers;if(!c){S.legend={note:'Core numbers are still being computed'};return S.g.vertices.map(()=>NONE);}const mx=Math.max(1,maxOf(c));scale('0',I(mx),'core number');return Array.from(c,x=>ramp(x/mx));}
 if(m==='clustering'){const c=S.stats.localClustering;if(!c){S.legend={note:'Clustering is still being computed'};return S.g.vertices.map(()=>NONE);}scale('0','1','local clustering (grey: degree < 2)');return Array.from(c,x=>Number.isFinite(x)?ramp(x):NONE);}
 if(m==='clique'||m==='alpha'){const st=S.stats[m],s=new Set(st?.set);S.legend={cat:true,title:'',items:[[m==='clique'?'max clique ('+(st?st.size:'…')+')':'independent set ('+(st?st.size:'…')+')','#ffd183'],['other vertices','#2c4556']]};return Array.from({length:n},(_,i)=>s.has(i)?'#ffd183':'#2c4556');}
 if(m.startsWith('attr:')||m.startsWith('num:')){
  const f=m.slice(m.indexOf(':')+1),get=f===S.meta.groupField?v=>v.group:v=>v.attrs?.[f];
  if(m[0]==='a'){const idx=new Map();const out=S.g.vertices.map(v=>{const x=get(v);if(x===undefined||x===null||x==='')return NONE;const k=String(x);if(!idx.has(k))idx.set(k,idx.size);return cat(idx.get(k));});S.legend={cat:true,title:f,items:[...idx].map(([k,i])=>[k,cat(i)])};return out;}
  const xs=S.g.vertices.map(v=>+get(v)),fin=xs.filter(Number.isFinite),lo=minOf(fin),hi=maxOf(fin);scale(Charts.fmt(lo),Charts.fmt(hi),f);
  return xs.map(x=>Number.isFinite(x)?ramp((x-lo)/((hi-lo)||1)):NONE);
 }
 return S.color.map(c=>cat(c));
}
function colours(){
 const m=$('#cmode').value,key=S.gen+'|'+m+'|'+(m==='bfs'?S.pin:'')+'|'+S.coloringVer+'|'+S.emode+'|'+(m==='core'?!!S.stats.coreNumbers:m==='clustering'?!!S.stats.localClustering:m==='distort'?S.proj+!!(S.linfo[S.proj]&&S.linfo[S.proj].quality&&S.linfo[S.proj].quality.local):m==='mark'?S.markVer:'')+'|'+focusKey()+'|'+sizeKey()+'|'+(m.startsWith('dim:')?S.dimcVer+':'+dimReady():'')+(m==='community'?'|'+commReady():'')+'|'+S.pathVer;
 if(S.colorCache&&S.colorCache.key===key)return S.colorCache;
 const base=vertexColors(m),F=focusSet(),cols=F?base.map((c,i)=>F.has(i)?c:DIMC):base,groups=new Map();cols.forEach((c,i)=>{let a=groups.get(c);if(!a)groups.set(c,a=[]);a.push(i);});
 const lg=$('#legend'),L=S.legend;lg.replaceChildren();
 if(L){
  if(L.title)el('b',L.title,lg);
  if(L.note)el('span',L.note,lg);
  if(L.ramp){el('span',L.lo,lg);const bar=el('i',undefined,lg);bar.className='rampbar';bar.style.background=`linear-gradient(90deg,${[0,.25,.5,.75,1].map(ramp).join(',')})`;el('span',L.hi,lg);}
  if(L.biv)bivLegend(lg,L);
  if(L.cat){for(const[k,c]of L.items.slice(0,24)){const s=el('span',undefined,lg),sw=el('i',undefined,s);sw.style.background=c;s.append(k===''?'(empty)':k);}if(L.items.length>24)el('span','+ '+(L.items.length-24)+' more',lg);}
 }
 if(F){const s=el('span',`focus: ${I(F.size)} of ${I(S.g.vertices.length)}${S.focusK>0&&S.pin>=0?` (${S.focusK} hop${S.focusK>1?'s':''} from the pinned vertex)`:' (selection)'}`,lg);s.className='hint';}
 if(S.sizeBy!=='uniform'){const s=el('span',undefined,lg);el('b','size',s);s.append(' '+sizeLabel()+(vertexSizes()&&S.sizeRange?` ${Charts.fmt(S.sizeRange[0])} … ${Charts.fmt(S.sizeRange[1])}`:' (not available yet)'));}
 if(S.emode==='direction'){const s=el('span',undefined,lg);s.className='legend-dir';el('b','edges',s);s.append('0°');const bar=el('i',undefined,s);bar.className='rampbar';bar.style.background=`linear-gradient(90deg,${EDGEHUE.filter((_,i)=>i%6===0).concat(EDGEHUE[0]).join(',')})`;s.append('180°');}
 lg.hidden=!L&&S.emode!=='direction'&&!F&&S.sizeBy==='uniform';
 return S.colorCache={key,cols,groups:[...groups]};
}

/* ── canvas helpers ── */
function fit(cv){const r=cv.getBoundingClientRect(),d=Math.min(devicePixelRatio||1,2),w=Math.round(r.width*d),h=Math.round(r.height*d);if(cv.width!==w||cv.height!==h){cv.width=w;cv.height=h;}const c=cv.getContext('2d');c.setTransform(d,0,0,d,0,0);return{c,w:r.width,h:r.height};}
const screen=(w,h)=>{const r=Math.min(w,h)*.45*S.view.s;return p=>({x:w/2+S.view.x+p.x*r,y:h/2+S.view.y+p.y*r});};
/* ── graph rendering: WebGL2 for large graphs, canvas 2D otherwise; the 2D canvas is also the overlay ── */
let GL=null,glFailed=false;
const glWanted=()=>{const r=S.renderer;if(r==='canvas'||glFailed)return false;if(r==='webgl')return true;if(GL&&GL.software)return false;return S.g.vertices.length>2000||S.g.edges.length>8000;};
function ensureGL(){
 if(GL&&!GL.lost)return GL;if(GL&&GL.lost){GL=null;S.glGen=-1;}
 if(glFailed)return null;try{GL=GLGraph.create($('#gg'));}catch(e){GL=null;}
 if(!GL){glFailed=true;toast('WebGL2 is not available here, so large graphs are drawn with the 2D canvas','warn');}
 else if(GL.software&&S.renderer!=='webgl'){$('#renderer').options[0].textContent='auto (2D: this browser renders WebGL in software)';return null;}
 S.glGen=-1;return GL;
}
const EDGEHUE=Array.from({length:36},(_,i)=>`hsl(${i*10} 72% 62%)`);
function edgeColours(){ // direction of each edge in the original coordinates, modulo 180°, in 5° steps (cyclic hue)
 const fk=focusKey(),ek=S.gen+'|'+S.emode+'|'+fk;if(S.edgeCols&&S.edgeCols.key===ek)return S.edgeCols.cols;
 if(S.emode!=='direction'){const c=fk?focusEdgeColours(null):null;S.edgeCols={key:ek,cols:c};return c;}
 const V=S.g.vertices,cols=S.g.edges.map(([a,b])=>{let t=Math.atan2(V[b].y-V[a].y,V[b].x-V[a].x);if(t<0)t+=Math.PI;if(t>=Math.PI)t-=Math.PI;return EDGEHUE[Math.min(35,Math.floor(t/Math.PI*36))];});
 const out=fk?focusEdgeColours(cols):cols;S.edgeCols={key:ek,cols:out};return out;
}
const vRadius=n=>(n>20000?1.1:n>3000?1.6:n>400?2.2:3.2)*S.vsize;
const eAlpha=m=>Math.min(.9,Math.max(.06,Math.min(.55,350/(m+1)))*S.ealpha);
function paintEdges(c,X,Y,E,alpha,cols,step=1){
 c.lineWidth=E.length>15000?.5:.7;c.globalAlpha=alpha;
 if(!cols){c.strokeStyle='#7fb4cc';c.beginPath();for(let k=0;k<E.length;k+=step){const[i,j]=E[k];c.moveTo(X[i],Y[i]);c.lineTo(X[j],Y[j]);}c.stroke();}
 else{const by=new Map();for(let k=0;k<E.length;k+=step){let a=by.get(cols[k]);if(!a)by.set(cols[k],a=[]);a.push(k);}for(const[col,ks]of by){c.strokeStyle=col;c.beginPath();for(const k of ks){const[i,j]=E[k];c.moveTo(X[i],Y[i]);c.lineTo(X[j],Y[j]);}c.stroke();}}
 c.globalAlpha=1;
}
function paintVertices(c,X,Y,groups,r,alpha,sz){
 c.globalAlpha=alpha;const sq=X.length>3000;
 for(const[colr,idx]of groups){c.fillStyle=colr;c.beginPath();if(sq)for(const i of idx){const q=sz?r*sz[i]:r;c.rect(X[i]-q,Y[i]-q,2*q,2*q);}else for(const i of idx){const q=sz?r*sz[i]:r;c.moveTo(X[i]+q,Y[i]);c.arc(X[i],Y[i],q,0,6.2832);}c.fill();}
 c.globalAlpha=1;
}
/* labels without overlaps: pinned, hovered and selected vertices first, then by degree; an occupancy grid rejects
   labels that would collide. Auto mode labels everything when few vertices are on screen, otherwise only the hubs */
function paintLabels(c,X,Y,w,h){
 const n=X.length;if(S.labels==='off'||!n)return;
 const vis=[];for(let i=0;i<n;i++)if(X[i]>=-20&&X[i]<=w+20&&Y[i]>=-20&&Y[i]<=h+20)vis.push(i);
 const deg=i=>S.adj[i].length,must=new Set();if(S.pin>=0)must.add(S.pin);if(S.hover>=0)must.add(S.hover);if(S.sel.size&&S.sel.size<=300)for(const i of S.sel)must.add(i);
 let cand;
 if(S.labels==='on'||vis.length<=60)cand=vis;
 else{const ds=vis.map(deg).sort((a,b)=>a-b),med=ds[ds.length>>1]||0,top=ds[ds.length-1]||0;cand=top>=Math.max(3*med,med+4)?vis.filter(i=>deg(i)>=Math.max(med*2,ds[Math.floor(ds.length*.97)])):[];}
 const order=[...must].filter(i=>i<n).concat([...cand].filter(i=>!must.has(i)).sort((a,b)=>deg(b)-deg(a))).slice(0,S.labels==='on'?1500:300);
 if(!order.length)return;
 c.font='11px ui-monospace,Menlo,monospace';c.lineWidth=3;c.strokeStyle='#070e18';
 const G=8,cw=Math.ceil(w/G)+2,ch=Math.ceil(h/G)+2,occ=new Uint8Array(cw*ch),W=S.labelW&&S.labelW.gen===S.gen?S.labelW:(S.labelW={gen:S.gen,m:new Map()});
 const box=(x0,y0,x1,y1,mark)=>{const a=Math.max(0,Math.floor(x0/G)+1),b=Math.min(cw-1,Math.floor(x1/G)+1),p=Math.max(0,Math.floor(y0/G)+1),q=Math.min(ch-1,Math.floor(y1/G)+1);for(let y=p;y<=q;y++)for(let x=a;x<=b;x++){const k=y*cw+x;if(mark)occ[k]=1;else if(occ[k])return false;}return true;};
 for(const i of order){
  const s=String(S.g.vertices[i].label??i).slice(0,48);let tw=W.m.get(s);if(tw===undefined){tw=c.measureText(s).width;W.m.set(s,tw);}
  // try right-above, right-below, left-above, left-below
  let placed=null;for(const[dx,dy]of[[6,-6],[6,14],[-6-tw,-6],[-6-tw,14]]){const x=X[i]+dx,y=Y[i]+dy;if(must.has(i)||box(x,y-10,x+tw,y+2,false)){placed=[x,y];break;}}
  if(!placed)continue;box(placed[0],placed[1]-10,placed[0]+tw,placed[1]+2,true);
  c.fillStyle=must.has(i)?'#ffd183':'#dce9f2';c.strokeText(s,placed[0],placed[1]);c.fillText(s,placed[0],placed[1]);
 }
}
function viewArrays(w,h){const n=S.pos.length,s=Math.min(w,h)*.45*S.view.s,ox=w/2+S.view.x,oy=h/2+S.view.y,X=new Float32Array(n),Y=new Float32Array(n);for(let i=0;i<n;i++){X[i]=ox+S.pos[i].x*s;Y[i]=oy+S.pos[i].y*s;}return{X,Y,s,ox,oy};}
function drawGraph(t){
 const{c,w,h}=fit($('#gc'));c.clearRect(0,0,w,h);if(!S.g||!w)return;
 let target=S.layouts[S.proj];const n=S.pos.length,E=S.g.edges,m=E.length;
 if(S.proj==='force'){if(!S.live)S.live=new Dim.LiveForce(S.g.vertices,S.g.edges);S.live.step(n>3000?1:3);target=Embed.normalize(S.live.getPositions());}
 if(S.fa2Run)fa2Pull();
 let moved=0;
 if(target&&n===target.length)for(let i=0;i<n;i++){const p=S.pos[i],dx=(target[i].x-p.x)*.14,dy=(target[i].y-p.y)*.14;p.x+=dx;p.y+=dy;const d=Math.abs(dx)+Math.abs(dy);if(d>moved)moved=d;}
 const a=activeV(),{cols,groups,key:ckey}=colours(),ecols=edgeColours(),alpha=eAlpha(m),r=vRadius(n),edges=S.emode!=='off',sz=vertexSizes(),szk=sizeKey();
 const sig=sigmaOn()?sigmaView(w,h,moved,{cols,ckey,ecols,alpha,r,sz,szk}):null;if(!sig&&SIG.K)sigmaKill();
 const V=sig||viewArrays(w,h),{X,Y}=V,still=S.proj==='force'?!!S.live.settled:moved*V.s<.05;
 drawUnder(X,Y,w,h,cols,moved);
 const gl=!sig&&glWanted()?ensureGL():null;$('#gg').style.display=gl?'block':'none';
 if(sig){}
 else if(gl){
  if(S.glGen!==S.gen){gl.setGraph(n,E);S.glGen=S.gen;S.glCol=S.glE=S.glSz=null;S.glDirty=true;}
  if(S.glSz!==szk){gl.setVertexSizes(sz);S.glSz=szk;}
  if(S.glCol!==ckey){gl.setVertexColors(cols);S.glCol=ckey;}
  const ek=S.gen+'|'+S.emode+'|'+focusKey();if(S.glE!==ek){gl.setEdgeColors(ecols,'#7fb4cc');S.glE=ek;}
  let posChanged=false;if(moved>1e-7||S.glDirty||S.proj==='force'){gl.setPositions(S.pos);S.glDirty=false;posChanged=true;}
  const dk=[w,h,V.s,V.ox,V.oy,S.glCol,S.glE,S.glSz,alpha,r,a>=0,edges,S.gen].join();
  if(posChanged||dk!==S.glDrawn){S.glDrawn=dk;gl.draw({w,h,dpr:Math.min(devicePixelRatio||1,2),s:V.s,ox:V.ox,oy:V.oy,edgeAlpha:Math.min(.9,alpha*1.5)*(a>=0?.3:1),pointSize:Math.max(1.5,2*r),vertexAlpha:a>=0?.3:1,showEdges:edges});}
 }else{
  if(edges){
   if(m<=15000)paintEdges(c,X,Y,E,a>=0?.08:alpha,ecols);
   else{
    const key=[w,h,S.view.s,S.view.x,S.view.y,S.gen,S.proj,S.emode,S.ealpha,focusKey()].join();
    if(still&&(!S.edgeLayer||S.edgeLayer.key!==key)){const d=Math.min(devicePixelRatio||1,2),off=S.edgeLayer?.canvas||document.createElement('canvas');off.width=Math.round(w*d);off.height=Math.round(h*d);const o=off.getContext('2d');o.setTransform(d,0,0,d,0,0);o.clearRect(0,0,w,h);paintEdges(o,X,Y,E,alpha,ecols);S.edgeLayer={canvas:off,key};}
    if(still&&S.edgeLayer?.key===key){c.globalAlpha=a>=0?.15:1;c.drawImage(S.edgeLayer.canvas,0,0,w,h);c.globalAlpha=1;}
    else{const st=Math.ceil(m/15000);paintEdges(c,X,Y,E,Math.min(.6,(a>=0?.08:alpha)*st),ecols,st);}
   }
  }
  paintVertices(c,X,Y,groups,r,a>=0?.2:1,sz);
 }
 if(a>=0&&!sig){
  c.strokeStyle='#d8fffb';c.lineWidth=1.4;c.beginPath();for(const j of S.adj[a]){c.moveTo(X[a],Y[a]);c.lineTo(X[j],Y[j]);}c.stroke();
  for(const i of[...S.adj[a],a]){c.fillStyle=cols[i];c.beginPath();c.arc(X[i],Y[i],i===a?7:5,0,7);c.fill();}
 }
 if(S.pin>=0&&S.pin<n){c.strokeStyle='#ffffff';c.lineWidth=2;c.beginPath();c.arc(X[S.pin],Y[S.pin],11,0,7);c.stroke();}
 if(S.fx&&m&&edges){for(let k=0;k<Math.min(90,m);k++){const[i,j]=E[(k*37)%m],f=(t/2600+k*.618)%1;c.globalAlpha=Math.sin(f*Math.PI)*(a<0||i===a||j===a?.9:.05);c.fillStyle=cols[i];c.beginPath();c.arc(X[i]+(X[j]-X[i])*f,Y[i]+(Y[j]-Y[i])*f,1.7,0,7);c.fill();}c.globalAlpha=1;}
 drawOverlay(c,X,Y,w,h,V,moved);
 if(!sig)paintLabels(c,X,Y,w,h);
 if(S.inspected!==S.pin||S.inspectedGen!==S.gen)renderInspector();
 const tip=$('#tip'),hv=S.hover,menu=!$('#ctx').hidden;
 if(menu)tip.style.display='none';
 else if(hv>=0&&hv!==S.pin&&hv<n){const v=S.g.vertices[hv],at=v.attrs?Object.entries(v.attrs).filter(([k])=>k!==S.meta.groupField).slice(0,6).map(([k,x])=>k+': '+x).join('\n'):'';
  tip.style.display='block';tip.textContent=`${v.label??'v'+hv}\nv${hv} · degree ${I(S.adj[hv].length)} · colour ${(S.coloring||S.color)[hv]+1}${S.meta.groupField&&v.group!==undefined?'\n'+S.meta.groupField+': '+v.group:''}${v.exact?'\nx = '+v.exact[0]+'\ny = '+v.exact[1]:''}${at?'\n'+at:''}${glyphTip(hv)}\nclick to pin`;
  const tw=tip.offsetWidth,th=tip.offsetHeight;tip.style.left=Math.max(4,Math.min(w-tw-4,X[hv]+14))+'px';tip.style.top=Math.max(4,Math.min(h-th-4,Y[hv]+12))+'px';}
 else if(!(sig&&sigmaEdgeTip(tip,X,Y,w,h)))tip.style.display='none';
 const zl=sig?sig.zoom:S.view.s;if(S.zoomShown!==zl){S.zoomShown=zl;$('#zoomlvl').textContent=Math.round(zl*100)+'%';}
}
function focusVertex(i){
 const cv=$('#gc'),w=cv.clientWidth,h=cv.clientHeight;if(!w||i<0)return;if(sigmaOn()&&sigmaFocus(i))return;
 S.view.s=Math.max(S.view.s,Math.min(60,2.5+Math.sqrt(S.g.vertices.length)/25));const r=Math.min(w,h)*.45*S.view.s,p=(S.layouts[S.proj]||S.pos)[i]||S.pos[i];
 S.view.x=-p.x*r;S.view.y=-p.y*r;
}
function zoomAt(mx,my,s,from){from=from||{s:S.view.s,x:S.view.x,y:S.view.y};s=Math.max(.2,Math.min(400,s));const k=s/from.s;S.view={s,x:mx-(mx-from.x)*k,y:my-(my-from.y)*k};}
function renderInspector(){
 const box=$('#inspector'),i=S.pin;S.inspected=i;S.inspectedGen=S.gen;box.hidden=i<0||!S.g||i>=S.g.vertices.length;if(box.hidden)return;box.replaceChildren();
 const v=S.g.vertices[i],head=el('div',undefined,box);head.className='ins-head';el('b',String(v.label??'v'+i),head);
 const close=el('button','×',head);close.setAttribute('aria-label','Unpin vertex');close.onclick=()=>{S.pin=-1;};
 const t=el('table',undefined,box),row=(k,x)=>{const r=el('tr',undefined,t);el('th',k,r);el('td',String(x),r);};
 row('index','v'+i);row('degree',I(S.adj[i].length));row('colour',(S.coloring||S.color)[i]+1);
 if(S.stats.coreNumbers)row('core number',S.stats.coreNumbers[i]);
 if(S.stats.localClustering&&Number.isFinite(S.stats.localClustering[i]))row('local clustering',S.stats.localClustering[i].toFixed(4));
 if(v.exact){row('x',v.exact[0]);row('y',v.exact[1]);}else if(!S.abstract||S.g.info&&S.g.info.hasCoords){row('x',N(v.x));row('y',N(v.y));}
 if(S.meta.groupField&&v.group!==undefined)row(S.meta.groupField,v.group);
 if(v.attrs)for(const[k,x]of Object.entries(v.attrs).slice(0,14))if(k!==S.meta.groupField)row(k,x);
 glyphInspector(box,i);pathButton(box,i);
 const nb=S.adj[i];el('div','Neighbours ('+I(nb.length)+')',box).className='ins-sub';const list=el('div',undefined,box);list.className='ins-nb';
 for(const j of nb.slice(0,60)){const b=el('button',String(S.g.vertices[j].label??'v'+j),list);b.title='v'+j;b.onclick=()=>{S.pin=j;focusVertex(j);};}
 if(nb.length>60)el('span','+ '+I(nb.length-60)+' more',list);
 const act=el('div',undefined,box);act.className='row';
 el('button','Centre',act).onclick=()=>focusVertex(i);
 el('button','Distances from here',act).onclick=()=>{$('#cmode').value='bfs';S.colorCache=null;};
}
function findVertex(q){
 q=q.trim();const out=$('#gfind');if(!q||!S.g){out.textContent='';return;}
 S.queryErr='';if(QUERY_RE.test(q)&&selectWhere(q,out))return;
 const lq=q.toLowerCase();
 if(!S.find||S.find.q!==lq||S.find.gen!==S.gen){
  const V=S.g.vertices,m=[],ix=/^v?(\d+)$/i.exec(q);
  for(let i=0;i<V.length&&m.length<10000;i++){const l=String(V[i].label??'').toLowerCase();if(l===lq)m.unshift(i);else if(l.includes(lq)||V[i].group!==undefined&&String(V[i].group).toLowerCase()===lq||V[i].attrs&&Object.values(V[i].attrs).some(x=>String(x).toLowerCase()===lq))m.push(i);}
  if(ix&&+ix[1]<V.length&&!m.includes(+ix[1]))m.splice(m.length&&String(V[m[0]].label).toLowerCase()===lq?1:0,0,+ix[1]);
  S.find={q:lq,m,k:0,gen:S.gen};
 }
 const f=S.find;if(!f.m.length){out.textContent=S.queryErr?S.queryErr+' · no label matches either':'no match';out.title=S.queryErr?S.queryHelp:'';return;}
 const i=f.m[f.k%f.m.length];out.textContent=(f.k%f.m.length+1)+' of '+I(f.m.length)+(f.m.length>1?' · Enter for next':'');f.k++;S.pin=i;focusVertex(i);
}
function exportView(kind){
 if(!S.g)return;const cv=$('#gc'),w=cv.clientWidth,h=cv.clientHeight;if(!w)return toast('Open the Graph view first','warn');
 const{X,Y}=viewArrays(w,h),{groups}=colours(),E=S.g.edges,ecols=edgeColours(),alpha=eAlpha(E.length),r=vRadius(X.length);
 const caption=`${S.meta.title||'graph'} · ${I(X.length)} vertices · ${I(E.length)} edges · ${PROJECTIONS.find(p=>p.key===S.proj)?.label||S.proj}`;
 const dlg=$('#exportdlg'),body=$('#exportbody');body.replaceChildren();
 if(kind==='png'){
  const sc=2,off=document.createElement('canvas');off.width=w*sc;off.height=h*sc;const c=off.getContext('2d');c.scale(sc,sc);c.fillStyle='#070e18';c.fillRect(0,0,w,h);
  if(S.emode!=='off')paintEdges(c,X,Y,E,alpha,ecols);paintVertices(c,X,Y,groups,r,1);drawGlyphs(c,X,Y,w,h);paintLabels(c,X,Y,w,h);c.fillStyle='#8ea6b8';c.font='12px system-ui,sans-serif';c.fillText(caption,12,h-12);
  off.toBlob(b=>{if(!b)return toast('The image could not be created (canvas too large)','error');const url=URL.createObjectURL(b),img=el('img',undefined,body);img.src=url;img.alt=caption;
   el('p',`PNG, ${w*sc} × ${h*sc} px, ${bytes(b.size)}. Right-click the image to save it, or copy it.`,body).className='hint';
   const row=el('div',undefined,body);row.className='row';const cp=el('button','Copy image',row);cp.className='pri';
   cp.onclick=async()=>{try{await navigator.clipboard.write([new ClipboardItem({'image/png':b})]);toast('Image copied');}catch(e){toast('This browser blocked copying images here: right-click the image instead','warn');}};
   $('#exporttitle').textContent='Export image';dlg.showModal();},'image/png');
 }else{
  if(E.length>200000)return toast('SVG export is limited to 200,000 edges; use the PNG export','warn');
  const f=v=>v.toFixed(1),parts=[`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="#070e18"/>`];
  if(S.emode!=='off'){const by=new Map();E.forEach(([i,j],k)=>{const col=ecols?ecols[k]:'#7fb4cc';let a=by.get(col);if(!a)by.set(col,a=[]);a.push(`M${f(X[i])} ${f(Y[i])}L${f(X[j])} ${f(Y[j])}`);});for(const[col,d]of by)parts.push(`<path d="${d.join('')}" stroke="${col}" stroke-opacity="${alpha.toFixed(3)}" stroke-width="0.7" fill="none"/>`);}
  const gl=glyphSvgPaths(X,Y,w,h);
  for(const[col,idx]of groups)parts.push(`<path fill="${col}" d="${idx.map(i=>`M${f(X[i]-r)} ${f(Y[i])}a${r} ${r} 0 1 0 ${f(2*r)} 0a${r} ${r} 0 1 0 ${f(-2*r)} 0`).join('')}"/>`);
  parts.push(...gl);
  const q=s=>String(s).replace(/[<>&]/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;'})[c]);
  parts.push(`<text x="12" y="${h-12}" fill="#8ea6b8" font-family="system-ui,sans-serif" font-size="12">${q(caption)}</text></svg>`);
  const svg=parts.join('\n');
  const ta=el('textarea',undefined,body);ta.value=svg;ta.readOnly=true;ta.setAttribute('aria-label','SVG source');
  el('p',`SVG, ${bytes(svg.length)}. Copy it into a file ending in .svg.`,body).className='hint';
  const row=el('div',undefined,body);row.className='row';const cp=el('button','Copy SVG',row);cp.className='pri';cp.onclick=()=>copy(svg,'SVG');
  $('#exporttitle').textContent='Export SVG';dlg.showModal();
 }
}
let gpu=null;try{gpu=new GPU($('#gl'));}catch(e){console.warn('GPU fallback',e.message);}
function drawDirections(t){
 const{c,w,h}=fit($('#dc'));c.clearRect(0,0,w,h);if(!w)return;
 const cx=w/2,cy=h/2,R=Math.max(20,Math.min(w,h)*.34),n=S.sorted.length;
 const a=n?S.sorted[S.pair%n]:null,b=n?S.sorted[(S.pair+1)%n]:null;
 const on=S.plasma&&gpu&&gpu.gl&&a&&gpu.draw(w,h,t/1000,[],[],[],-1,new Set(),{x:cx,y:cy,r:R,pair:{a,b}});
 $('#gl').style.display=on?'block':'none';
 c.strokeStyle='#4e8e9b';for(let r=.25;r<=1;r+=.25){c.globalAlpha=r===1?1:.35;c.beginPath();c.arc(cx,cy,R*r,0,7);c.stroke();}c.globalAlpha=1;
 c.fillStyle='#8ea6b8';c.font='11px ui-monospace,Menlo,monospace';c.textAlign='center';c.textBaseline='middle';
 for(const[deg,lab]of[[0,'0°'],[90,'90°'],[180,'180°'],[270,'270°']]){const ang=deg*Math.PI/180,r=Math.min(R*1.5,(deg%180?cy:cx)-12);c.fillText(lab,cx+Math.cos(ang)*r,cy-Math.sin(ang)*r);}
 c.textAlign='start';c.textBaseline='alphabetic';
 if(!n){c.fillStyle='#8ea6b8';c.font='13px system-ui,sans-serif';c.fillText('This graph has no exact unit directions (it was imported as an abstract graph).',20,30);return;}
 const bins=new Array(72).fill(0);for(const d of S.sorted)bins[Math.floor(((d.angle+2*Math.PI)%(2*Math.PI))/(2*Math.PI)*72)%72]++;
 const mb=maxOf(bins);c.fillStyle='#65e1df55';bins.forEach((v,i)=>{if(!v)return;const a0=-(i+1)/72*2*Math.PI,a1=-i/72*2*Math.PI;c.beginPath();c.arc(cx,cy,R*1.18,a0,a1);c.arc(cx,cy,R*(1.18+.2*v/mb),a1,a0,true);c.fill();});
 S.sorted.forEach((d,i)=>{const hot=i===S.dirHover;c.strokeStyle=hot?'#ffffff':d.flag?'#76b8c988':'#45728455';c.lineWidth=hot?2:1;c.beginPath();c.moveTo(cx,cy);c.lineTo(cx+d.xVal*R,cy-d.yVal*R);c.stroke();c.fillStyle=hot?'#ffffff':d.flag?'#9ad9e8':'#5b8799';c.beginPath();c.arc(cx+d.xVal*R,cy-d.yVal*R,hot?4:2,0,7);c.fill();});c.lineWidth=1;
 const A={x:cx+a.xVal*R,y:cy-a.yVal*R},B={x:cx+b.xVal*R,y:cy-b.yVal*R};
 c.setLineDash([3,5]);c.strokeStyle='#bc9bff66';for(const p of[A,B]){c.beginPath();c.arc(p.x,p.y,R,0,7);c.stroke();}c.setLineDash([]);
 for(const[p,col,l]of[[A,'#79f4e8','a'],[B,'#ffd183','b']]){c.strokeStyle=c.fillStyle=col;c.lineWidth=2;c.beginPath();c.moveTo(cx,cy);c.lineTo(p.x,p.y);c.stroke();c.beginPath();c.arc(p.x,p.y,5,0,7);c.fill();c.font='13px ui-monospace,monospace';c.fillText(l,p.x+8,p.y-8);c.lineWidth=1;}
 const d=Math.hypot(A.x-B.x,A.y-B.y)/R;if(d>1e-6&&d<2){const hh=Math.sqrt(1-d*d/4),ux=(B.x-A.x)/(d*R),uy=(B.y-A.y)/(d*R);for(const s of[1,-1]){c.fillStyle='#fff';c.beginPath();c.arc((A.x+B.x)/2-s*uy*hh*R,(A.y+B.y)/2+s*ux*hh*R,4,0,7);c.fill();}}
 S.dirGeom={cx,cy,R};
}
function pairInfo(){
 const box=$('#pairinfo');box.replaceChildren();const n=S.sorted.length;$('#pairn').textContent=n?`pair ${S.pair%n+1} of ${n}`:'';
 if(!n){el('p','No unit directions: this graph has no exact coordinates.',box).className='hint';return;}
 const a=S.sorted[S.pair%n],b=S.sorted[(S.pair+1)%n],cross=a.xVal*b.yVal-a.yVal*b.xVal,dot=a.xVal*b.xVal+a.yVal*b.yVal;
 const wrap=el('div',undefined,box);wrap.className='cards';
 const c1=el('div',undefined,wrap);c1.className='card';el('h3','Current pair (a, b)',c1);
 const t=el('table',undefined,c1),row=(...c)=>{const r=el('tr',undefined,t);c.forEach((x,i)=>el(i?'td':'th',x,r));};
 row('','a','b');row('parameter t',a.name,b.name);row('x (exact)',a.xLabel,b.xLabel);row('y (exact)',a.yLabel,b.yLabel);row('angle θ',(a.angle*180/Math.PI).toFixed(6)+'°',(b.angle*180/Math.PI).toFixed(6)+'°');row('x² + y² = 1, exact',String(a.unit),String(b.unit));row('angle between',(Math.atan2(Math.abs(cross),dot)*180/Math.PI).toFixed(6)+'°','a·b = '+dot.toFixed(8));
 el('p','White dots: the two points at distance 1 from both a and b.',c1).className='hint';
 const c2=el('div',undefined,wrap);c2.className='card';c2.style.gridColumn='span 2';el('h3',`All ${n} directions (click to select)`,c2);
 const tw=el('div',undefined,c2);tw.className='tablewrap';const t2=el('table',undefined,tw),hr=el('tr',undefined,el('thead',undefined,t2)),tb=el('tbody',undefined,t2);
 ['#','t','angle','x','y',''].forEach(x=>el('th',x,hr));
 S.sorted.slice(0,600).forEach((d,i)=>{const r=el('tr',undefined,tb);r.tabIndex=0;r.className=i===S.pair%n?'sel':'';[i+1,d.name,(d.angle*180/Math.PI).toFixed(4)+'°',d.xLabel,d.yLabel,d.flag?'flagged':''].forEach(x=>el('td',String(x),r));r.onclick=r.onkeydown=e=>{if(e.type==='keydown'&&e.key!=='Enter')return;S.pair=i;pairInfo();};});
 if(n>600)el('p','First 600 of '+I(n)+' directions shown.',c2).className='hint';
}
const step=d=>{const n=S.sorted.length;if(n){S.pair=(S.pair+d+n)%n;pairInfo();}};

/* ── analysis ── */
const TIPS={'vertices / edges':'Size of the graph','degree min / mean / max':'Number of neighbours per vertex','density':'Edges as a share of all possible vertex pairs','components (largest)':'Connected pieces, and the size of the largest','degeneracy (max k-core)':'Largest k such that some subgraph has minimum degree k; χ ≤ degeneracy + 1','triangles':'Number of 3-cycles','bipartite':'Two-colourable: no odd cycle','girth':'Length of the shortest cycle','odd girth':'Length of the shortest odd cycle','max component diameter':'Largest shortest-path distance inside a component','mean clustering / transitivity':'Average local triangle density, and 3 × triangles ÷ connected triples','clique number ω':'Largest set of pairwise adjacent vertices; a lower bound on χ','independence α':'Largest set of pairwise non-adjacent vertices','fractional bound χ ≥ n/α':'Every colour class is independent, so χ ≥ n/α','DSATUR colours':'Colours used by the DSATUR greedy heuristic: an upper bound on χ'};
function analysis(){
 if(!S.g)return;
 const n=S.g.vertices.length,m=S.g.edges.length,s=S.stats,deg=S.adj.map(a=>a.length),md=n?maxOf(deg):0,t=$('#inv');t.replaceChildren();
 const row=(k,v)=>{const r=el('tr',undefined,t),th=el('th',k,r);if(TIPS[k])th.title=TIPS[k];const td=el('td',v===undefined?'…':String(v),r);if(v===undefined)td.className='pending';};
 const inf=x=>x===Infinity?'∞':I(x),cyc=o=>o&&(o.exact?inf(o.v):'≤ '+inf(o.v)+' (time limit)');
 row('vertices / edges',I(n)+' / '+I(m));row('degree min / mean / max',n?`${I(minOf(deg))} / ${(2*m/n).toFixed(3)} / ${I(md)}`:'—');row('density',n>1?Charts.fmt(2*m/n/(n-1)):'—');
 row('components (largest)',s.components&&`${I(s.components.count)} (${I(s.components.largest)})`);row('degeneracy (max k-core)',s.degeneracy===undefined?undefined:I(s.degeneracy));
 row('triangles',s.triangles===undefined?undefined:I(s.triangles));row('bipartite',s.bipartite===undefined?undefined:s.bipartite?'yes':'no');
 row('girth',cyc(s.girth));row('odd girth',cyc(s.oddGirth));row('max component diameter',s.diameter&&(s.diameter.exact?I(s.diameter.v):'≥ '+I(s.diameter.v)+' (time limit)'));
 row('mean clustering / transitivity',s.clustering&&s.clustering+' / '+s.transitivity);
 row('clique number ω',s.clique&&(s.clique.proven?I(s.clique.size):'≥ '+I(s.clique.size)+' (time limit)'));
 row('independence α',s.alpha&&(s.alpha.proven?I(s.alpha.size):'≥ '+I(Math.max(s.alpha.size,s.greedyAlpha))+(n>2500?' (greedy; exact search stops at 2,500 vertices)':' (not proven)')));
 row('fractional bound χ ≥ n/α',s.alpha&&(s.alpha.proven&&s.alpha.size?(n/s.alpha.size).toFixed(3):'needs a proven α'));
 row('DSATUR colours',n?maxOf(S.color)+1:0);
 boundsTable();updateCharts();vertexTable(deg);
}
const VT={sort:'',dir:1};
function vertexTable(deg){
 const v=$('#vtab'),q=$('#vq').value.trim().toLowerCase(),key=S.gen+'|'+q+'|'+VT.sort+VT.dir+'|'+S.coloringVer;if(v.dataset.key===key)return;v.dataset.key=key;v.replaceChildren();
 deg=deg||S.adj.map(a=>a.length);
 const vs=S.g.vertices,extra=(S.meta.attrFields||[]).filter(f=>f!==S.meta.groupField).slice(0,3),col=S.coloring||S.color;
 const cols=[['i','v',i=>i],['label','label',i=>String(vs[i].label??'')],['deg','degree',i=>deg[i]],['col','colour',i=>col[i]+1],...(S.meta.groupField?[['group',S.meta.groupField,i=>vs[i].group??'']]:[]),['x','x',i=>vs[i].exact?vs[i].exact[0]:vs[i].x],['y','y',i=>vs[i].exact?vs[i].exact[1]:vs[i].y],...extra.map(f=>['a:'+f,f,i=>vs[i].attrs?.[f]??''])];
 const hr=el('tr',undefined,el('thead',undefined,v)),tb=el('tbody',undefined,v);
 for(const[k,l]of cols){const th=el('th',undefined,hr);th.setAttribute('aria-sort',VT.sort===k?(VT.dir>0?'ascending':'descending'):'none');const b=el('button',l+(VT.sort===k?(VT.dir>0?' ▲':' ▼'):''),th);b.className='sortbtn';b.onclick=()=>{if(VT.sort===k)VT.dir=-VT.dir;else{VT.sort=k;VT.dir=k==='deg'?-1:1;}vertexTable(deg);};}
 const hit=i=>{if(!q)return true;const p=vs[i];return String(i)===q||'v'+i===q||String(p.label).toLowerCase().includes(q)||(p.group!==undefined&&String(p.group).toLowerCase().includes(q))||(p.attrs&&Object.values(p.attrs).some(x=>String(x).toLowerCase().includes(q)));};
 let idx=[];for(let i=0;i<vs.length;i++)if(hit(i))idx.push(i);
 if(VT.sort){const f=cols.find(c=>c[0]===VT.sort)[2],num=idx.every(i=>typeof f(i)==='number');idx.sort((a,b)=>{const x=f(a),y=f(b);return(num?x-y:String(x).localeCompare(String(y),'en',{numeric:true}))*VT.dir||a-b;});}
 const shown=idx.slice(0,300),fmtc=x=>typeof x==='number'?(Number.isInteger(x)?I(x):+x.toPrecision(8)):String(x);
 for(const i of shown){const r=el('tr',undefined,tb);r.tabIndex=0;if(i===S.pin)r.className='sel';for(const c of cols)el('td',fmtc(c[2](i)),r);r.onclick=r.onkeydown=e=>{if(e.type==='keydown'&&e.key!=='Enter')return;S.pin=i;show('Graph');focusVertex(i);};}
 $('#vnote').textContent=idx.length>shown.length?`showing ${I(shown.length)} of ${I(idx.length)} ${q?'matches':'vertices'}; search or sort to find others`:`${I(idx.length)} ${q?'matches':'vertices'}`;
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
 const rows=[['lower','clique ω',s.clique&&I(s.clique.size),'largest clique found'],['lower','Hoffman 1 − λmax/λmin',b.hoffman,'needs the spectrum'],['','λmax / λmin',b.lambda,''],['lower','Lovász ϑ(Ḡ), certified',b.theta,'up to 150 vertices'],['lower','fractional χf',b.fractional,'up to 200 vertices'],['exact','χ by SAT',b.chi,'press Solve χ(G)'],['upper','best colouring found',upperBound(),''],['upper','degeneracy + 1',s.degeneracy===undefined?undefined:s.degeneracy+1,'']];
 const h=el('tr',undefined,t);['','bound','value'].forEach(x=>el('th',x,h));
 for(const[k,name,v,hint]of rows){const r=el('tr',undefined,t);el('td',k,r).className='kind '+k;el('th',name,r);const td=el('td',v??'—',r);if(v===undefined&&hint){td.title=hint;td.classList.add('pending');}}
}

/* ── charts ── */
const CH={};
function makeCharts(){
 Charts.setCopy((t,w)=>copy(t,w));
 const C=(id,o)=>new Charts.Chart($(id),o);
 CH.degree=C('#ch-degree',{title:'Degree distribution',kind:'columns',x:{title:'degree'},y:{title:'vertices',kind:'int'},modes:[['hist','Histogram'],['ccdf','Tail, log–log']],mode:'hist',onMode:()=>{CH.degree.user=true;updateCharts(true);}});
 CH.colour=C('#ch-colour',{title:'Colour class sizes',kind:'columns',x:{title:'colour class'},y:{title:'vertices',kind:'int'}});
 CH.spectrum=C('#ch-spectrum',{title:'Adjacency spectrum',kind:'dots',x:{title:'rank',kind:'int'},y:{title:'eigenvalue λ'},modes:[['sorted','Sorted'],['hist','Density']],mode:'sorted',onMode:()=>updateCharts(true),empty:'Press “Spectrum” above to compute the eigenvalues.'});
 CH.hop=C('#ch-hop',{title:'Distance distribution',kind:'columns',x:{title:'distance (hops)'},y:{title:'share of vertex pairs',kind:'pct'},empty:'Computing…'});
 CH.core=C('#ch-core',{title:'Core decomposition',kind:'columns',x:{title:'core number'},y:{title:'vertices',kind:'int'},empty:'Computing…'});
 CH.clust=C('#ch-clust',{title:'Clustering by degree',kind:'line',x:{title:'degree'},y:{title:'mean local clustering'},empty:'Computing…'});
 CH.comp=C('#ch-comp',{title:'Component sizes',kind:'columns',x:{title:'component, largest first'},y:{title:'vertices',kind:'int'},empty:'Computing…'});
 CH.bench=C('#ch-bench',{title:'Solve time against size',subtitle:'one dot per dataset',kind:'dots',height:230,x:{title:'vertices',log:true,kind:'int'},y:{title:'seconds',log:true,kind:'s'},empty:'Run the benchmark to fill this chart.'});
 CH.proof=C('#ch-proof',{title:'SAT search progress',kind:'line',height:200,x:{title:'seconds',kind:'s'},y:{title:'conflicts',kind:'int'},empty:'Run the proof to follow the solver.'});
}
function binned(vals,maxBins,label){ // integer values → counts, merged into ≤ maxBins equal-width bins
 const mx=vals.length?maxOf(vals):0,mn=vals.length?minOf(vals):0,bw=Math.max(1,Math.ceil((mx-mn+1)/maxBins)),k=Math.floor((mx-mn)/bw)+1,c=new Array(k).fill(0);
 for(const v of vals)c[Math.floor((v-mn)/bw)]++;
 return{categories:c.map((_,i)=>bw>1?(mn+i*bw)+'–'+(mn+i*bw+bw-1):String(mn+i)),counts:c,bw};
}
function updateCharts(force){
 if(!S.g||!CH.degree)return;const K=S.chartKeys||(S.chartKeys={});if(force)for(const k in K)K[k]=null;
 const n=S.g.vertices.length,deg=S.adj.map(a=>a.length),s=S.stats,key=(name,v)=>{if(K[name]===v)return false;K[name]=v;return true;};
 if(!CH.degree.user&&K.degreeAuto!==S.gen){K.degreeAuto=S.gen;const md=n?maxOf(deg):0,mean=n?deg.reduce((x,y)=>x+y,0)/n:0,mode=n>200&&md>12*Math.max(1,mean)?'ccdf':'hist';CH.degree.o.mode=mode;CH.degree.modeBtns.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===(mode==='hist'?0:1))));}
 if(key('degree',S.gen+CH.degree.o.mode+'|'+(S.sel.size?S.selVer:''))){
  if(CH.degree.o.mode==='hist'){const b=binned(deg,48);
   if(S.sel.size){const mn=minOf(deg),sc=new Array(b.counts.length).fill(0);for(const i of S.sel)sc[Math.floor((deg[i]-mn)/b.bw)]++;const k=S.sel.size;
    CH.degree.setOptions({kind:'columns',x:{title:'degree',log:false},y:{title:'share of vertices',kind:'pct',log:false}});
    CH.degree.set({categories:b.categories,categoryLabel:'degree',series:[{name:'all vertices',color:PAL[0],points:b.counts.map(y=>({y:y/n,extra:I(y)+' vertices'}))},{name:'selection',color:PAL[1],points:sc.map(y=>({y:y/k,extra:I(y)+' selected'}))}],summary:`degree shares: all ${I(n)} vertices against the ${I(k)} selected`});}
   else{CH.degree.setOptions({kind:'columns',x:{title:'degree',log:false},y:{title:'vertices',kind:'int',log:false}});
   CH.degree.set({categories:b.categories,categoryLabel:'degree',series:[{name:'vertices',points:b.counts.map(y=>({y}))}],summary:`degrees from ${minOf(deg)} to ${maxOf(deg)}`});}}
  else{const cnt=new Map();for(const d of deg)cnt.set(d,(cnt.get(d)||0)+1);const ks=[...cnt.keys()].filter(k=>k>0).sort((a,b)=>a-b);let tail=deg.filter(d=>d>0).length;const pts=[];for(const k of ks){pts.push({x:k,y:tail/n});tail-=cnt.get(k);}
   CH.degree.setOptions({kind:'line',x:{title:'degree k',log:true},y:{title:'share with degree ≥ k',kind:'pct',log:true}});
   CH.degree.set({series:[{name:'P(degree ≥ k)',points:pts}],note:'a straight line on these axes suggests a power-law tail',summary:'tail of the degree distribution'});}
 }
 const col=S.coloring||S.color;
 if(key('colour',S.gen+'|'+S.coloringVer+'|'+(S.coloring?1:0))){const k=col.length?maxOf(col)+1:0,pop=new Array(k).fill(0);col.forEach(c=>pop[c]++);
  CH.colour.setTitle('Colour class sizes',`${k} colours, ${S.coloring?'solver result':'DSATUR'}`);
  CH.colour.set({categories:pop.map((_,i)=>'c'+(i+1)),categoryLabel:'class',series:[{name:'vertices',points:pop.map((y,i)=>({y,color:PAL[i%PAL.length]}))}],note:k>PAL.length?'classes past '+PAL.length+' reuse colours; the labels identify them':'',summary:k+' colour classes'});}
 if(key('spectrum',S.gen+'|'+(S.spectrum?S.spectrum.length:0)+CH.spectrum.o.mode)){
  const v=S.spectrum;
  if(!v)CH.spectrum.set(null);
  else if(CH.spectrum.o.mode==='sorted'){const sorted=[...v].sort((a,b)=>b-a);CH.spectrum.setOptions({kind:'dots',x:{title:'rank',kind:'int'},y:{title:'eigenvalue λ'}});
   CH.spectrum.set({series:[{name:'λ',points:sorted.map((y,i)=>({x:i+1,y}))}],refs:[{axis:'y',v:sorted[0],label:'λmax '+N(sorted[0])},{axis:'y',v:sorted[sorted.length-1],label:'λmin '+N(sorted[sorted.length-1])}],note:S.specApprox?'Lanczos Ritz values: only the extreme eigenvalues are accurate':'all '+I(v.length)+' eigenvalues',summary:'eigenvalues from '+N(sorted[sorted.length-1])+' to '+N(sorted[0])});}
  else if(S.specApprox){CH.spectrum.setOptions({kind:'columns'});CH.spectrum.set({series:[],empty:'The density needs the full spectrum (up to 1,600 vertices); this graph has Lanczos extremes only.'});}
  else{const lo=minOf(v),hi=maxOf(v),B=Math.min(40,Math.max(8,Math.round(Math.sqrt(v.length)))),w=(hi-lo)/B||1,c=new Array(B).fill(0);for(const x of v)c[Math.min(B-1,Math.floor((x-lo)/w))]++;
   CH.spectrum.setOptions({kind:'columns',x:{title:'eigenvalue λ (bin centre)'},y:{title:'eigenvalues',kind:'int'}});
   CH.spectrum.set({categories:c.map((_,i)=>N(lo+(i+.5)*w)),categoryLabel:'λ ≈',series:[{name:'eigenvalues',points:c.map(y=>({y}))}],summary:'eigenvalue density'});}
 }
 if(key('hop',S.gen+'|'+!!s.hop)){
  if(!s.hop)CH.hop.set(null);
  else{const c=s.hop.counts.slice(1),tot=s.hop.pairs||1;let acc=0,d90=0;c.forEach((x,i)=>{acc+=x;if(!d90&&acc>=.9*tot)d90=i+1;});
   CH.hop.set({categories:c.map((_,i)=>String(i+1)),categoryLabel:'distance',series:[{name:'share of pairs',points:c.map(x=>({y:x/tot,extra:I(x)+' pairs'}))}],
    note:`${s.hop.exact?'all':I(s.hop.sources)+' evenly spread'} source vertices · ${I(s.hop.pairs)} reachable pairs · 90% of pairs within ${d90} hops`,empty:'No edges: no distances to show.',summary:'90% of pairs within '+d90+' hops'});}
 }
 if(key('core',S.gen+'|'+!!s.coreNumbers)){
  if(!s.coreNumbers)CH.core.set(null);else{const b=binned(Array.from(s.coreNumbers),40);CH.core.set({categories:b.categories,categoryLabel:'core number',series:[{name:'vertices',points:b.counts.map(y=>({y}))}],note:'vertices whose largest containing k-core has this k; χ ≤ max core + 1 = '+(s.degeneracy+1),summary:'degeneracy '+s.degeneracy});}
 }
 if(key('clust',S.gen+'|'+!!s.localClustering)){
  const lc=s.localClustering;
  if(!lc)CH.clust.set(null);
  else if(!s.triangles)CH.clust.set({series:[],empty:'No triangles, so every local clustering coefficient is 0.'});
  else{const acc=new Map();for(let v=0;v<n;v++){const d=deg[v];if(d<2||!Number.isFinite(lc[v]))continue;const a=acc.get(d)||[0,0];a[0]+=lc[v];a[1]++;acc.set(d,a);}
   let pts=[...acc].sort((a,b)=>a[0]-b[0]).map(([d,[sum,c]])=>({x:d,y:sum/c,c,extra:I(c)+' vertices'}));let merged=false;
   if(pts.length>120){const out=new Map();for(const p of pts){const b=Math.floor(Math.log(p.x)/Math.log(1.12));const a=out.get(b)||{x:0,y:0,c:0};const c=p.c;a.x+=p.x*c;a.y+=p.y*c;a.c+=c;out.set(b,a);}pts=[...out.values()].map(a=>({x:Math.round(a.x/a.c),y:a.y/a.c,extra:I(a.c)+' vertices in this bin'}));merged=true;}
   const md=maxOf(deg);CH.clust.setOptions({x:{title:'degree',log:md>60}});
   CH.clust.set({series:[{name:'mean local clustering',points:pts}],note:'vertices of degree ≥ 2'+(merged?' · degrees merged into logarithmic bins':''),summary:'mean clustering '+s.clustering});}
 }
 if(key('comp',S.gen+'|'+!!s.compSizes)){
  if(!s.compSizes)CH.comp.set(null);
  else if(s.compSizes.length<2)CH.comp.set({series:[],empty:`Connected: a single component of ${I(n)} vertices.`});
  else{const top=s.compSizes.slice(0,30);CH.comp.set({categories:top.map((_,i)=>'#'+(i+1)),categoryLabel:'component',series:[{name:'vertices',points:top.map(y=>({y}))}],note:`${I(s.components.count)} components`+(s.components.count>30?' · largest 30 shown':''),summary:s.components.count+' components'});}
 }
}
/* ── datasets and proof ── */
const results={},DS={sort:'',dir:1,q:''};
const DCOLS=[['name','dataset'],['group','group'],['n','vertices'],['m','edges'],['clique','ω'],['chi','χ'],['conflicts','conflicts'],['seconds','time'],['','']];
const dval=(d,k)=>{const x=results[d.name]||{};return k==='name'?d.name:k==='group'?d.group:k==='chi'?(x.error?Infinity:x.lower===undefined?undefined:x.lower===x.upper?x.lower:x.lower+.5):x[k];};
function datasetTable(){
 const t=$('#dtab');t.replaceChildren();const h=el('tr',undefined,el('thead',undefined,t)),tb=el('tbody',undefined,t);
 const cols=DS.sort?DCOLS:DCOLS.filter(c=>c[0]!=='group');
 for(const[k,l]of cols){const th=el('th',undefined,h);if(!k){th.textContent=l;continue;}th.setAttribute('aria-sort',DS.sort===k?(DS.dir>0?'ascending':'descending'):'none');const b=el('button',l+(DS.sort===k?(DS.dir>0?' ▲':' ▼'):''),th);b.className='sortbtn';b.title='Sort; a third click returns to the grouped list';b.onclick=()=>{if(DS.sort===k){if(DS.dir>0)DS.dir=-1;else DS.sort='';}else{DS.sort=k;DS.dir=1;}datasetTable();};}
 const q=DS.q.toLowerCase();let list=Datasets.all.filter(d=>!q||(d.name+' '+d.group+' '+(d.note||'')).toLowerCase().includes(q));
 if(DS.sort)list=[...list].sort((a,b)=>{const x=dval(a,DS.sort),y=dval(b,DS.sort);if(x===undefined)return 1;if(y===undefined)return-1;return(typeof x==='string'?x.localeCompare(y):x-y)*DS.dir;});
 let group;
 for(const d of list){
  if(!DS.sort&&d.group!==group){group=d.group;const r=el('tr',undefined,tb),c=el('th',group,r);c.colSpan=cols.length;c.className='grouprow';}
  const r=el('tr',undefined,tb),x=results[d.name]||{};
  const nm=el('td',undefined,r);el('div',d.name,nm);if(d.note)el('small',d.note,nm);
  if(DS.sort)el('td',d.group,r);
  const kn=(d.note||'').match(/([\d,]+)\s*v\b/),kc=(d.note||'').match(/χ\s*=\s*(\d+)/);
  for(const[v,known]of[[x.n,kn&&+kn[1].replace(/,/g,'')],[x.m],[x.clique]]){const td=el('td',v!==undefined?I(v):known?I(known):'',r);td.className='num';if(v===undefined&&known){td.classList.add('pending');td.title='from the dataset description; benchmark to measure';}}
  const chi=el('td',x.error?'error':x.lower===undefined?(kc?kc[1]:''):x.lower===x.upper?String(x.lower):x.lower+' … '+x.upper,r);if(x.lower===undefined&&!x.error&&kc){chi.classList.add('pending');chi.title='known value; benchmark to prove it here';}chi.className='num';if(x.error){chi.title=x.error;chi.classList.add('bad');}else if(x.lower!==undefined&&x.lower!==x.upper){chi.title='time limit reached: bounds only';chi.classList.add('open');}
  el('td',x.conflicts===undefined?'':I(x.conflicts),r).className='num';el('td',x.seconds===undefined?'':Charts.fmt(x.seconds,'s'),r).className='num';
  const b=el('button','Load',el('td',undefined,r));b.setAttribute('aria-label','Load '+d.name);b.onclick=()=>{loadDataset(d);show('Graph');};
 }
 if(!list.length){const r=el('tr',undefined,tb),c=el('td','No dataset matches “'+DS.q+'”.',r);c.colSpan=cols.length;}
 benchSummary();
}
function benchSummary(){
 const R=Object.values(results),ok=R.filter(r=>!r.error),exact=ok.filter(r=>r.lower===r.upper),t=$('#dtiles');t.replaceChildren();
 for(const[k,v]of[['datasets',I(Datasets.all.length)],['benchmarked',I(R.length)],['χ proven',I(exact.length)],['open (bounds only)',I(ok.length-exact.length)],['total time',R.length?Charts.fmt(R.reduce((s,r)=>s+(r.seconds||0),0),'s'):'—']]){const d=el('div',v,t);el('small',k,d);}
 const pt=r=>({x:r.n,y:Math.max(r.seconds,1e-3),label:r.name,extra:`χ ${r.lower===r.upper?'= '+r.lower:r.lower+' … '+r.upper} · ${I(r.m)} edges · ${I(r.conflicts)} conflicts`});
 CH.bench&&CH.bench.set(R.length?{series:[{name:'χ proven',points:exact.map(pt)},{name:'time limit (bounds only)',points:ok.filter(r=>r.lower!==r.upper).map(pt)}],note:'times include building the graph; times under 1 ms are drawn at 1 ms',summary:exact.length+' of '+ok.length+' solved'}:null);
}
function bench(){
 let done=0;const total=Datasets.all.length,bar=$('#benchprog');bar.hidden=false;bar.max=total;bar.value=0;$('#benchmsg').textContent='Running…';$('#bench').disabled=true;$('#benchstop').disabled=false;
 for(const k in results)delete results[k];datasetTable();
 const end=()=>{$('#bench').disabled=false;$('#benchstop').disabled=true;};
 job('bench',{cmd:'bench',ms:Math.max(1,+$('#bms').value||5)*1000},d=>{
  if(d.type==='row'){results[d.name]=d;done++;bar.value=done;$('#benchmsg').textContent=`${done} of ${total}: ${d.name}`;datasetTable();}
  if(d.type==='done'){end();bar.hidden=true;const ex=Object.values(results).filter(r=>r.lower===r.upper&&!r.error).length;$('#benchmsg').textContent=`Done: χ proven for ${ex} of ${done} datasets`;toast('Benchmark finished: χ proven for '+ex+' of '+done);}
  if(d.type==='error'){end();bar.hidden=true;$('#benchmsg').textContent='Stopped: '+d.m;toast('Benchmark failed: '+d.m,'error');}
 });
 $('#benchstop').onclick=()=>{jobs.bench?.stop();end();bar.hidden=true;$('#benchmsg').textContent=`Stopped after ${done} of ${total}`;};
}
function proveDeGrey(){
 const box=$('#proof'),btn=$('#prove');box.replaceChildren();btn.disabled=true;$('#proofstop').disabled=false;let live=el('li','',null);const t0=Date.now(),clock=$('#prooftime'),pts=[];let lastPlot=0;
 CH.proof.set(null);clearInterval(S.proofTimer);S.proofTimer=setInterval(()=>clock.textContent=Charts.fmt((Date.now()-t0)/1000,'s'),500);
 const end=()=>{clearInterval(S.proofTimer);btn.disabled=false;$('#proofstop').disabled=true;clock.textContent=Charts.fmt((Date.now()-t0)/1000,'s');};
 job('proof',{cmd:'degrey',ms:1800000},d=>{
  if(d.type==='step'){live.remove();box.querySelector('[data-wait]')?.remove();const li=el('li',undefined,box);li.className=d.ok===true?'ok':d.ok===false?'bad':'wait';el('span',d.ok===true?'✓':d.ok===false?'✗':'…',li).className='mark';li.append(d.m);if(d.ok===undefined)li.dataset.wait=1;}
  else if(d.type==='progress'){box.append(live);live.textContent=d.m;live.className='wait';if(d.sat){pts.push({x:d.sat.t,y:d.sat.c,extra:I(d.sat.r)+' restarts · '+I(d.sat.l)+' learnt clauses'});if(Date.now()-lastPlot>1500){lastPlot=Date.now();CH.proof.set({series:[{name:'conflicts',points:pts.length>800?pts.filter((_,i)=>i%Math.ceil(pts.length/800)===0||i===pts.length-1):pts}],summary:I(d.sat.c)+' conflicts'});}}}
  else{live.remove();end();if(pts.length)CH.proof.set({series:[{name:'conflicts',points:pts}],note:I(pts[pts.length-1].y)+' conflicts in total',summary:'search finished'});
   if(d.type==='error'){const li=el('li',undefined,box);li.className='bad';el('span','✗',li).className='mark';li.append(d.m);toast('Proof stopped: '+d.m,'error');}
   else if(d.result==='UNSAT')toast('Proof complete: χ(plane) ≥ 5');}
 });
 $('#proofstop').onclick=()=>{jobs.proof?.stop();live.remove();end();const li=el('li',undefined,box);li.className='bad';el('span','■',li).className='mark';li.append('Stopped by you');};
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
  if(d.type==='error'){IM.sum=null;$('#imsum').textContent='Could not read '+IM.name+': '+d.m;status('Import failed: '+d.m);toast('Could not read '+IM.name+': '+d.m,'error');renderImport();show('Import');return;}
  IM.sum=d.summary;const g=d.summary.guess;
  IM.spec={mode:g.mode,edgeTable:g.edgeTable,nodeTable:g.nodeTable,roles:g.roles.map(r=>({...r})),filter:'',unit:'1',tol:'1e-6',exact:'auto',threshold:0,kcore:0,largest:false,cap:LIMIT,chain:'multi',idMode:'auto',maxChain:10};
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
  const R=sp.roles[sp.edgeTable],SF=e.columns.filter(c=>R[c]==='source'),TF=e.columns.filter(c=>R[c]==='target');
  if(SF.length>1||TF.length>1||sp.idMode==='field-value'||sp.idMode==='role-field-value'){const id=sp.idMode==='value'?'the values':sp.idMode==='role-field-value'?'role:field=value':'field=value';
   return[`Chains from “${e.path}”: ${SF.join(' → ')} → ${TF.join(' → ')} · ${sp.chain==='single'?'one edge per row (first source value → first target value)':'each row becomes a path through its non-empty values, at most '+sp.maxChain+' long'} · vertex ids are ${id}`,true];}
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
 sp.chain=$('#imchain').value;sp.rollup=$('#imrollup').value;sp.idMode=$('#imidmode').value;sp.maxChain=Math.max(2,Math.min(32,+$('#immaxchain').value||10));
 sp.kcore=Math.max(0,+$('#imkcore').value||0);sp.largest=$('#imlargest').checked;sp.cap=Math.max(1,Math.min(LIMIT,+$('#imcap').value||LIMIT));
}
function setRole(ti,name,role){
 const sp=IM.spec,R=sp.roles[ti];
 if(role){if(role!=='source'&&role!=='target')for(const k in R)if(R[k]===role&&k!==name)delete R[k];R[name]=role;}else delete R[name];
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
 $('#imfilter').value=sp.filter;$('#imunit').value=sp.unit;$('#imtol').value=sp.tol;$('#imexact').value=sp.exact;$('#imthr').value=sp.threshold;$('#imchain').value=sp.chain||'multi';$('#imrollup').value=sp.rollup||'on';$('#imidmode').value=sp.idMode||'auto';$('#immaxchain').value=sp.maxChain||10;$('#imkcore').value=sp.kcore;$('#imlargest').checked=sp.largest;$('#imcap').value=sp.cap;
 const notes=s.notes&&s.notes.length?' · '+s.notes.join(' · '):'';$('#imnotes').textContent=notes.slice(3,400);
 fieldTable();previewTable();checkImport();
}
/* what a field is likely good for (Dabaru's role hints, on the import profile) */
function useHint(f,rows){
 if(f.type==='empty')return'—';if(f.type==='list')return'neighbour list';if(f.type==='exact')return'exact coordinate';
 if(f.distinct>=f.filled*.95&&f.filled>30)return'identifier';if(f.distinct<=2)return'flag';
 if(f.type==='int'||f.type==='float')return f.distinct<8?'level (colour)':'measure (size, axis)';
 return f.distinct<=12?'category (colour)':f.distinct<=64?'category (group)':f.distinct>=rows*.3?'endpoint or label':'text';
}
function fieldTable(){
 const t=$('#imfields'),T=IM.sum.tables[IM.table],R=IM.spec.roles[IM.table];t.replaceChildren();
 const h=el('tr',undefined,t);['field','type','filled','distinct','suggested use','range / samples','role'].forEach(x=>el('th',x,h));
 for(const f of T.profile){
  const r=el('tr',undefined,t);el('td',f.name,r);el('td',f.type,r);el('td',f.filled===T.rows?'all':f.filled.toLocaleString('en'),r);el('td',f.distinct.toLocaleString('en')+(f.capped?'+':''),r);
  el('td',useHint(f,T.rows),r).className='hint';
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
  if(d.type==='error'){el('li','✗ '+d.m,log).className='bad';status('Import failed: '+d.m);toast('Import failed: '+d.m,'error');show('Import');return;}
  showGraph(d.graph,{dirs:d.dirs||[],abstract:d.abstract,F:d.gens?FieldCore.create(d.gens):null,title:IM.name,attrFields:d.attrFields,groupField:d.groupField});
  if(d.gens)$('#gens').value=d.gens.join(', ');
  if(d.groupField&&[...$('#cmode').options].some(o=>o.value==='attr:'+d.groupField)){$('#cmode').value='attr:'+d.groupField;S.colorCache=null;}
  for(const l of d.log)el('li','✓ '+l,log);for(const w of d.warn)el('li','⚠ '+w,log).className='warn';
  el('li',`done in ${((performance.now()-t0)/1000).toFixed(2)} s${d.graph.info.hasCoords?' · the Geometric layout uses the imported coordinates':''}`,log);
  status(IM.name+'\n'+d.log.join('\n')+(d.warn.length?'\n⚠ '+d.warn.join('\n⚠ '):''));toast(`Imported ${IM.name}: ${I(d.graph.vertices.length)} vertices, ${I(d.graph.edges.length)} edges`+(d.warn.length?` (${d.warn.length} warning${d.warn.length>1?'s':''})`:''),d.warn.length?'warn':'info');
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
 for(const id of['#imfilter','#imunit','#imtol','#imexact','#imthr','#imkcore','#imlargest','#imcap','#imchain','#imidmode','#immaxchain','#imrollup'])$(id).addEventListener('input',()=>{readSpec();checkImport();});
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
const TABS=['Graph','Directions','Analysis','Import','Data fields','Datasets','Proof','Layouts','Field lab','Code map'];
function show(tab){
 if(tab==='Gallery')tab='Layouts';if(!TABS.includes(tab))tab='Graph';S.tab=tab;
 document.querySelectorAll('.view').forEach(v=>v.classList.toggle('on',v.dataset.v===tab));
 [...$('#tabs').children].forEach(b=>{const on=b.textContent===tab;b.classList.toggle('on',on);b.setAttribute('aria-selected',String(on));b.tabIndex=on?0:-1;});
 try{if(location.hash.slice(1)!==encodeURIComponent(tab))history.replaceState(null,'','#'+encodeURIComponent(tab));}catch{}
 if(tab==='Analysis')analysis();if(tab==='Layouts')layoutsTab();if(tab==='Data fields')fieldsTab();if(tab==='Analysis')selCard();if(tab==='Directions')pairInfo();if(tab==='Code map')drawCode();if(tab==='Datasets')datasetTable();if(tab==='Import')renderImport();
}
TABS.forEach((t,i)=>{const b=el('button',t,$('#tabs'));b.type='button';b.id='tab-'+i;b.setAttribute('role','tab');
 const v=document.querySelector(`.view[data-v="${t}"]`);if(v){v.id='view-'+i;v.setAttribute('role','tabpanel');v.setAttribute('aria-labelledby',b.id);b.setAttribute('aria-controls',v.id);}
 b.onclick=()=>show(t);
 b.onkeydown=e=>{const k={ArrowRight:1,ArrowLeft:-1,Home:-99,End:99}[e.key];if(!k)return;e.preventDefault();const j=k===-99?0:k===99?TABS.length-1:(i+k+TABS.length)%TABS.length;show(TABS[j]);$('#tab-'+j).focus();};});
addEventListener('hashchange',()=>{const t=parseHash().tab;if(TABS.includes(t)&&t!==S.tab)show(t);});
{const ph=el('option','Custom or imported graph',$('#preset'));ph.value='';ph.disabled=true;
 const add=(label,names)=>{const g=el('optgroup',undefined,$('#preset'));g.label=label;names.forEach(k=>el('option',k,g));};
 add('Parameter presets',Object.keys(PRESETS));for(const group of new Set(Datasets.all.map(d=>d.group)))add(group,Datasets.all.filter(d=>d.group===group).map(d=>d.name));}
$('#preset').onchange=e=>applyPreset(e.target.value);
$('#build').onclick=build;
for(const id of['#gens','#ts','#mode','#maxv','#rounds'])$(id).addEventListener('input',()=>presetPoints=null);
$('#auto').onclick=()=>{try{presetPoints=null;$('#ts').value=tsText(autoTs(FieldCore.create(parseGens())));}catch(e){status(e.message);toast(e.message,'error');}};
const copy=async(text,what)=>{try{await navigator.clipboard.writeText(text);toast(what+' copied ('+I(text.length)+' characters)');}catch{$('#impaste').value=text;$('#impastecard').hidden=false;toast('The browser blocked the clipboard: '+what+' is in the paste box of the Import view, ready to copy by hand','warn');}};
$('#copy').onclick=()=>copy(JSON.stringify({gens:S.abstract?undefined:S.F.gens,n:S.g.vertices.length,labels:S.g.vertices.map(v=>v.label),points:S.abstract?undefined:S.g.vertices.map(v=>v.exact),edges:S.g.edges}),'Graph JSON');
$('#csv').onclick=()=>{const q=s=>/[",\n]/.test(s)?'"'+String(s).replace(/"/g,'""')+'"':String(s),L=S.g.vertices.map(v=>q(v.label));copy('source,target\n'+S.g.edges.map(([a,b])=>L[a]+','+L[b]).join('\n'),'CSV edge list');};
$('#dimacs').onclick=()=>copy(`p edge ${S.g.vertices.length} ${S.g.edges.length}\n`+S.g.edges.map(([a,b])=>`e ${a+1} ${b+1}`).join('\n'),'DIMACS');
$('#back').onclick=back;$('#vq').oninput=()=>vertexTable();
$('#proj').onchange=e=>{S.autoProj=false;selectProj(e.target.value);};
$('#cmode').onchange=()=>{S.colorCache=null;if(S.tab==='Layouts'){gallery();drawPreview();}};
$('#emode').onchange=e=>{S.emode=e.target.value;S.edgeLayer=null;S.colorCache=null;};
$('#fx').onchange=e=>{S.fx=e.target.checked;};
$('#vsize').oninput=e=>{S.vsize=+e.target.value;$('#vsizeval').textContent=S.vsize.toFixed(1)+'×';};
$('#ealpha').oninput=e=>{S.ealpha=+e.target.value;S.edgeLayer=null;$('#ealphaval').textContent=Math.round(S.ealpha*100)+'%';};
$('#labels').onchange=e=>{S.labels=e.target.value;};
$('#renderer').onchange=e=>{S.renderer=e.target.value;S.sigFailed=false;if(S.renderer!=='canvas')glFailed=false;S.glGen=-1;S.glDrawn=null;S.edgeLayer=null;};
$('#fit').onclick=()=>{S.view={s:1,x:0,y:0};};
$('#zin').onclick=()=>zoomAt(0,0,S.view.s*1.5);$('#zout').onclick=()=>zoomAt(0,0,S.view.s/1.5);
$('#gsearch').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();findVertex(e.target.value);}else if(e.key==='Escape'){e.target.value='';$('#gfind').textContent='';e.target.blur();}};
$('#gsearch').oninput=()=>{S.find=null;$('#gfind').textContent='';};
$('#exportpng').onclick=()=>{$('.viewset').open=false;exportView('png');};$('#exportsvg').onclick=()=>{$('.viewset').open=false;exportView('svg');};
document.addEventListener('pointerdown',e=>{const v=$('.viewset');if(v.open&&!v.contains(e.target))v.open=false;});
$('.viewset').addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();$('.viewset').open=false;$('.viewset summary').focus();}});
$('#exportclose').onclick=()=>$('#exportdlg').close();$('#exportdlg').addEventListener('close',()=>{for(const i of $('#exportbody').querySelectorAll('img'))URL.revokeObjectURL(i.src);});
$('#helpbtn').onclick=()=>$('#help').showModal();$('#helpclose').onclick=()=>$('#help').close();
$('#plasma').onclick=e=>{S.plasma=!S.plasma;e.target.classList.toggle('on',S.plasma);e.target.setAttribute('aria-pressed',String(S.plasma));};
$('#prev').onclick=()=>step(-1);$('#next').onclick=()=>step(1);
$('#play').onclick=e=>{S.play=!S.play;e.target.textContent=S.play?'Pause':'Play';};
$('#solve').onclick=()=>solve(0);
$('#run').onclick=()=>runScript();$('#ksolve').onclick=()=>solve(Math.max(1,+$('#kk').value||4));$('#forced').onclick=forced;$('#critical').onclick=critical;
document.querySelectorAll('[data-bound]').forEach(b=>b.onclick=()=>bound(b.dataset.bound));
$('#stop').onclick=()=>{jobs.solve?.stop();jobs.bound?.stop();$('#solvemsg').textContent=$('#boundmsg').textContent='Stopped';};
$('#cnfbtn').onclick=()=>copy(S.proofText.cnf,'CNF');$('#dratbtn').onclick=()=>copy(S.proofText.drat,'DRAT proof');
$('#bench').onclick=bench;$('#prove').onclick=proveDeGrey;$('#expr').oninput=calc;
$('#dq').oninput=e=>{DS.q=e.target.value;datasetTable();};
$('#benchcsv').onclick=()=>{const R=Datasets.all.filter(d=>results[d.name]).map(d=>results[d.name]);if(!R.length)return toast('Run the benchmark first','warn');copy('dataset,vertices,edges,clique,chi_lower,chi_upper,conflicts,seconds\n'+R.map(r=>[JSON.stringify(r.name),r.n,r.m,r.clique,r.lower,r.upper,r.conflicts,r.seconds?.toFixed(3)].join(',')).join('\n'),'Benchmark results (CSV)');};
{const cv=$('#gc'),pts=new Map();let drag=null,pinch=null;
 const at=e=>{const r=cv.getBoundingClientRect();return{x:e.clientX-r.left,y:e.clientY-r.top,w:r.width,h:r.height};};
 const hit=p=>{if(!S.g)return-1;const s=Math.min(p.w,p.h)*.45*S.view.s,ox=p.w/2+S.view.x,oy=p.h/2+S.view.y,P=S.pos;const sz=vertexSizes(),r0=vRadius(P.length);let best=-1,bs=Infinity;for(let i=0;i<P.length;i++){const dx=ox+P[i].x*s-p.x,dy=oy+P[i].y*s-p.y,dd=dx*dx+dy*dy,lim=Math.max(64,((sz?r0*sz[i]:r0)+4)**2);if(dd<lim&&dd<bs){bs=dd;best=i;}}return best;};
 cv.addEventListener('contextmenu',e=>{e.preventDefault();openCtx(hit(at(e)),-1,e.clientX,e.clientY);});
 cv.onpointerdown=e=>{if(e.button===2)return;hideCtx();cv.setPointerCapture(e.pointerId);pts.set(e.pointerId,at(e));
  if(pts.size===2){const[a,b]=[...pts.values()];pinch={d:Math.hypot(a.x-b.x,a.y-b.y)||1,s:S.view.s,x:S.view.x,y:S.view.y,mx:(a.x+b.x)/2-a.w/2,my:(a.y+b.y)/2-a.h/2};drag=null;}
  else if(e.shiftKey||S.selectMode){const p=at(e);S.band={x0:p.x,y0:p.y,x1:p.x,y1:p.y,add:e.shiftKey||e.ctrlKey||e.metaKey||S.sel.size>0&&S.selectMode};drag=null;}
  else drag={...at(e),moved:false,toggle:e.ctrlKey||e.metaKey};};
 cv.onpointermove=e=>{const p=at(e);if(pts.has(e.pointerId))pts.set(e.pointerId,p);
  if(pinch&&pts.size===2){const[a,b]=[...pts.values()];zoomAt(pinch.mx,pinch.my,pinch.s*Math.hypot(a.x-b.x,a.y-b.y)/pinch.d,pinch);return;}
  if(S.band&&pts.has(e.pointerId)){S.band.x1=p.x;S.band.y1=p.y;return;}
  if(drag){const dx=p.x-drag.x,dy=p.y-drag.y;if(drag.moved||Math.hypot(dx,dy)>4){S.view.x+=dx;S.view.y+=dy;drag={...p,moved:true};cv.style.cursor='grabbing';}}else{S.hover=hit(p);cv.style.cursor=S.hover>=0?'pointer':'grab';}};
 const up=e=>{pts.delete(e.pointerId);cv.style.cursor=S.selectMode?'crosshair':'grab';if(pinch){if(pts.size<2)pinch=null;drag=null;return;}
  if(S.band){const b=S.band;S.band=null;if(e.type!=='pointerup')return;if(Math.abs(b.x1-b.x0)<4&&Math.abs(b.y1-b.y0)<4)toggleSel(hit(at(e)));else{const k=selectIn(b.x0,b.y0,b.x1,b.y1,b.add);if(!k)toast('No vertex inside the box');}return;}
  if(drag&&!drag.moved&&e.type==='pointerup'){const i=hit(at(e));if(drag.toggle)toggleSel(i);else if(!pathTarget(i)){S.pin=i===S.pin?-1:i;if(S.focusK>0){S.colorCache=null;S.edgeCols=null;S.edgeLayer=null;}}}drag=null;};
 cv.onpointerup=up;cv.onpointercancel=up;cv.onpointerleave=()=>{if(!drag)S.hover=-1;};
 cv.addEventListener('wheel',e=>{e.preventDefault();const p=at(e);zoomAt(p.x-p.w/2,p.y-p.h/2,S.view.s*Math.exp(-e.deltaY*(e.ctrlKey?.01:.0015)));},{passive:false});
 cv.addEventListener('dblclick',e=>{const p=at(e);zoomAt(p.x-p.w/2,p.y-p.h/2,S.view.s*2);});
}
{const dc=$('#dc'),tip=$('#dtip');
 dc.onpointermove=e=>{const G=S.dirGeom,n=S.sorted.length;if(!G||!n)return;const r=dc.getBoundingClientRect(),x=e.clientX-r.left-G.cx,y=G.cy-(e.clientY-r.top),rad=Math.hypot(x,y);
  if(rad<G.R*.25||rad>G.R*1.45){S.dirHover=-1;tip.hidden=true;return;}
  let ang=Math.atan2(y,x),best=-1,bd=.06;S.sorted.forEach((d,i)=>{let dd=Math.abs(d.angle-ang);dd=Math.min(dd,2*Math.PI-dd);if(dd<bd){bd=dd;best=i;}});
  S.dirHover=best;if(best<0){tip.hidden=true;return;}const d=S.sorted[best];tip.hidden=false;tip.textContent=`${d.name}\nθ = ${(d.angle*180/Math.PI).toFixed(4)}°\nx = ${d.xLabel}\ny = ${d.yLabel}${d.flag?'\nflagged':''}\nclick to make it a`;
  tip.style.left=Math.min(r.width-tip.offsetWidth-6,e.clientX-r.left+14)+'px';tip.style.top=Math.min(r.height-tip.offsetHeight-6,e.clientY-r.top+12)+'px';dc.style.cursor='pointer';};
 dc.onpointerleave=()=>{S.dirHover=-1;tip.hidden=true;};
 dc.onclick=()=>{if(S.dirHover>=0){S.pair=S.dirHover;S.play=false;$('#play').textContent='Play';pairInfo();}};
}
addEventListener('keydown',e=>{
 if(e.target.closest&&e.target.closest('input,textarea,select,dialog,[role=tab],.chart-fig'))return;if(e.ctrlKey||e.metaKey||e.altKey)return;
 if(e.key==='?'){e.preventDefault();$('#help').showModal();return;}
 if(S.tab==='Directions'){if(e.key==='ArrowRight')step(1);else if(e.key==='ArrowLeft')step(-1);else if(e.key===' '){e.preventDefault();$('#play').click();}return;}
 if(S.tab!=='Graph'||/BUTTON/.test(e.target.tagName))return;
 const pan=60;
 switch(e.key){
  case'+':case'=':zoomAt(0,0,S.view.s*1.5);break;case'-':case'_':zoomAt(0,0,S.view.s/1.5);break;case'0':resetView();break;
  case'Escape':if(pathClear())break;if(S.sel.size)clearSel();else{S.pin=-1;S.colorCache=null;}break;case'p':pathStart();break;case'n':expandSel();break;case'i':isolateSel();break;case's':$('#selmode').click();break;case'f':if(S.pin>=0)focusVertex(S.pin);break;case']':walkStep(1);break;case'[':walkStep(-1);break;case'Enter':if(S.walk&&S.walk.on===S.pin)walkInto();break;case'/':e.preventDefault();$('#gsearch').focus();break;
  case'ArrowLeft':S.view.x+=pan;break;case'ArrowRight':S.view.x-=pan;break;case'ArrowUp':S.view.y+=pan;break;case'ArrowDown':S.view.y-=pan;break;
  default:return;
 }
 e.preventDefault();
});
let last=0;const calm=matchMedia('(prefers-reduced-motion: reduce)').matches;if(calm){S.play=false;S.fx=false;S.plasma=false;$('#fx').checked=false;$('#play').textContent='Play';}
function loop(t){
 try{
  if(S.play&&S.tab==='Directions'&&t-last>3500){last=t;step(1);}
  if(S.tab==='Graph')drawGraph(t);else if(S.tab==='Directions')drawDirections(calm?0:t);
 }catch(e){if(!S.loopErr){S.loopErr=true;console.error(e);toast('Drawing failed: '+e.message+'. Switching to the 2D canvas.','error');glFailed=true;}}
 requestAnimationFrame(loop);
}
let resizeT=0;addEventListener('resize',()=>{clearTimeout(resizeT);resizeT=setTimeout(()=>{S.edgeLayer=null;if(S.tab==='Layouts'){gallery();drawPreview();}if(S.tab==='Data fields'&&FD.res){drawHeat();drawParallel();}if(S.tab==='Code map')drawCode();},150);});
makeCharts();
