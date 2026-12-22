/* ── layouts: catalogue, computation, quality and the Layouts view ── */
const PROJ_BASE=[
 ['geometric','Geometric','Coordinates','Exact algebraic coordinates; imported graphs use their own x and y'],
 ['force','Force (live)','Graph layouts','Live damped springs with grid-accelerated repulsion'],
 ['fr','Fruchterman–Reingold','Graph layouts','Annealed spring embedder'],
 ['groups','Group circles','Graph layouts','Each current colour group (communities, a categorical field, colour classes) on its own disc, discs packed by size; pair with Group outlines'],
 ['fa2','ForceAtlas2','Graph layouts','graphology ForceAtlas2 (Barnes–Hut above 2,000 vertices, settings inferred from the graph), then noverlap; ForceAtlas2 ▶ in the Graph view runs it live'],
 ['circular','Circle','Graph layouts','Equal-angle circular arrangement'],
 ['spindle','Gadget','Graph layouts','Moser vertices grouped inside an outer ring'],
 ['radial','Radial BFS','Graph layouts','Shortest-path distance rings from a high-degree root'],
 ['shell','Degree shells','Graph layouts','Concentric shells grouped by vertex degree'],
 ['tree','BFS tree','Graph layouts','Layered breadth-first spanning forest'],
 ['hyperbolic','Poincaré tree','Graph layouts','BFS hierarchy placed in a Poincaré disk (not a fitted hyperbolic model)'],
 ['fields','Field dimensions','Data fields','X and Y from vertex fields: numbers scaled (log when they span decades), categories as bands by frequency'],
 ['pca','PCA','Linear methods','Exact principal components: eigendecomposition of the feature covariance'],
 ['random','Random projection','Linear methods','Seeded Gaussian projection onto an orthonormal pair of directions'],
 ['mds','Classical MDS','Distance methods','Torgerson MDS of all-pairs hop distances; landmark MDS above 2,500 vertices'],
 ['landmark','Landmark MDS','Distance methods','de Silva–Tenenbaum MDS from farthest-point landmarks; any size'],
 ['stress','Stress majorisation','Distance methods','SMACOF with weights d⁻², started from classical MDS; stress never increases'],
 ['kamada','Kamada–Kawai','Distance methods','Spring energy Σ(|pᵢ−pⱼ|−dᵢⱼ)²/dᵢⱼ², per-vertex Newton with line search'],
 ['sammon','Sammon mapping','Distance methods','Sammon stress on feature distances, step-controlled pseudo-Newton'],
 ['spectral','Spectral','Spectral methods','Laplacian eigenmaps: normalised Laplacian, Chebyshev-filtered Lanczos that keeps multiplicities'],
 ['diffusion','Diffusion map','Spectral methods','Gaussian kNN kernel with α = 1 normalisation, scaled by λᵗ'],
 ['kernel','Kernel PCA','Spectral methods','Centred Gaussian (RBF) kernel; width from the median feature distance'],
 ['isomap','Isomap','Manifold learning','kNN geodesics (Dijkstra) followed by classical or landmark MDS'],
 ['lle','LLE','Manifold learning','Locally linear embedding: regularised weights, shift-invert eigensolver'],
 ['tsne','t-SNE','Manifold learning','t-SNE with perplexity calibration, early exaggeration 12, gains and momentum; exact below 1,500 vertices, Barnes–Hut above'],
 ['umap','UMAP','Manifold learning','Fuzzy kNN graph, a and b fitted to min_dist, SGD with negative sampling'],
 ['grid','Grid','Space-filling','Degree-ordered square grid'],
 ['spiral','Sunflower','Space-filling','Golden-angle area-preserving spiral'],
 ['hilbert','Hilbert curve','Space-filling','Degree-ordered Hilbert space-filling curve'],
].map(([key,label,group,desc])=>({key,label,group,desc}));
let PROJECTIONS=PROJ_BASE;
const MAIN_THREAD=new Set(['geometric','circular','spindle','fields','groups']);
/* hard limits (exact pairwise work) and the lower limits used by "compute all" */
const PLIMIT={fr:1600};for(const[k,m]of Object.entries(Embed.METHODS))PLIMIT[k]=m.limit;
PLIMIT.force=60000;const AUTO={...PLIMIT,force:20000,tsne:5000,umap:15000,diffusion:30000,isomap:6000,stress:2000,kamada:800,sammon:1200,kernel:2000,lle:1200};
const PARAMS={fields:['fx','fy','jitter'],pca:['input','std'],random:['input','std','seed'],sammon:['input','std'],kernel:['input','std','sigma'],lle:['input','std','k'],isomap:['input','std','k','landmarks'],
 tsne:['input','std','perplexity','seed'],umap:['input','std','k','minDist','epochs','seed'],diffusion:['input','std','k','t'],mds:['landmarks'],landmark:['landmarks']};
const LOPT={fx:['fx',''],fy:['fy',''],jitter:['jitter',.3],input:['src','auto'],std:['standardize','auto'],perplexity:['perplexity',30],k:['k',''],minDist:['minDist',.1],epochs:['epochs',''],landmarks:['landmarks',''],sigma:['sigma',1],t:['t',1],seed:['seed',1]};
S.lopt=Object.fromEntries(Object.values(LOPT));S.linfo={};S.lkey='pca';S.lcmp='';S.lcolor='graph';S.lcache={};S.lhover=-1;
const projLabel=k=>(PROJECTIONS.find(p=>p.key===k)||{label:k}).label;
function exactGens(){const v=S.g&&S.g.vertices[0];return S.F&&S.F.k&&!S.abstract&&v&&v.exact&&v.fieldVec&&v.fieldVec.length===2*S.F.dim?S.F.gens:null;}
function galoisList(){
 const g=exactGens();if(!g)return[];const out=[];
 for(let m=1;m<1<<g.length;m++){const f=g.filter((_,j)=>m>>j&1).map(x=>'√'+x);out.push({key:'galois'+m,label:'Conjugate '+f.map(x=>'−'+x).join(', '),group:'Galois conjugates',
  desc:`Field automorphism sending ${f.join(', ')} to ${f.length>1?'their negatives':'its negative'}: another exact unit-distance drawing of the same graph, since |σ(u)−σ(v)|² = σ(1) = 1`});}
 return out;
}
function fillProjSelects(){
 for(const sel of[$('#proj'),$('#lmethod')]){const v=sel.value;sel.replaceChildren();const groups={};
  for(const p of PROJECTIONS){let g=groups[p.group];if(!g){g=groups[p.group]=el('optgroup',undefined,sel);g.label=p.group;}el('option',p.label,g).value=p.key;}
  if(PROJECTIONS.some(p=>p.key===v))sel.value=v;}
}
function projList(){
 const next=[...PROJ_BASE,...galoisList()],sig=next.map(p=>p.key).join();
 if(sig!==projList.sig){projList.sig=sig;PROJECTIONS=next;fillProjSelects();$('#gallery').replaceChildren();}
 if(!PROJECTIONS.some(p=>p.key===S.lkey))S.lkey='pca';$('#lmethod').value=S.lkey;
}
/* options that matter for one method; the signature decides whether a cached layout is still current */
function optFor(key){const o={};for(const p of PARAMS[key]||[]){const[name]=LOPT[p],v=S.lopt[name];if(v===''||v===null||v===undefined)continue;o[name]=typeof v==='string'&&['src','standardize','fx','fy'].includes(name)?v:+v;}return o;}
const optSig=key=>key+JSON.stringify(optFor(key));
function projectMsg(keys){const opts={};for(const k of keys)opts[k]=optFor(k);return{cmd:'project',keys,verts:S.g.vertices,edges:S.g.edges,gens:exactGens(),opts};}
/* every layout is rotated or reflected onto one reference (the coordinates when the graph has them, otherwise the
   first data-driven layout), so switching layouts morphs instead of spinning, and thumbnails share an orientation */
const NO_ALIGN=new Set(['groups','fields','circular','spindle','grid','spiral','hilbert','radial','shell','tree','hyperbolic']);
const hasCoords=()=>!S.abstract||!!(S.g&&S.g.info&&S.g.info.hasCoords);
function alignLayout(key,pos,info){
 if(!S.alignKey&&hasCoords())S.alignKey='geometric';
 if(key===S.alignKey||NO_ALIGN.has(key))return pos;
 const ref=S.alignKey&&S.layouts[S.alignKey];
 if(!ref){if(key!=='random')S.alignKey=key;return pos;}
 const a=Embed.align(pos,ref);info.alignedTo=projLabel(S.alignKey);info.disparity=a.disparity;info.reflected=a.reflected;return a.pos;
}
function storeLayout(key,d){
 const info=d.info||{},old=S.layouts[key],pos=alignLayout(key,d.pos,info);
 if(old&&key===S.lkey&&S.tab==='Layouts'&&!reduceMotion.matches)S.lmorph={from:old,t0:performance.now()};
 S.layouts[key]=pos;S.linfo[key]={info,quality:d.quality||null,sig:optSig(key)};S.layoutTime[key]=d.info?d.info.seconds:undefined;delete S.layoutErr[key];
 thumb(key);if(S.proj===key)projDesc();
 if(S.tab==='Layouts'){layoutTable();fillCompare();if(S.lkey===key||S.lcmp===key){drawPreview();layoutCharts();}}
 if(S.proj==='distort'||$('#cmode').value==='distort')S.colorCache=null;
}
function layoutFailed(key,m){S.layoutErr[key]='failed: '+m;thumb(key);if(S.lkey===key&&S.tab==='Layouts'){$('#lmsg').textContent=projLabel(key)+': '+m;drawPreview();}}
/* Graph view: pick a layout, computing it in a worker if needed */
function selectProj(key){
 if(!PROJECTIONS.some(p=>p.key===key))key='geometric';
 S.proj=key;$('#proj').value=key;
 if(tooHeavy(key)){$('#pdesc').textContent=projLabel(key)+': limited to '+I(PLIMIT[key])+' vertices; showing the previous layout';return;}
 if(key==='fields'&&!S.layouts.fields)mainThreadLayout('fields');
 if(key==='groups')mainThreadLayout('groups');
 if(key==='force'||S.layouts[key]){projDesc();if(key==='force')$('#pdesc').textContent='Force (live): springs settle while you watch; the Layouts view computes a settled copy';return;}
 $('#pdesc').textContent=projLabel(key)+': computing…';const gen=S.gen;
 job('project',projectMsg([key]),d=>{
  if(gen!==S.gen)return;
  if(d.type==='progress'&&d.key){if(S.proj===d.key)$('#pdesc').textContent=projLabel(d.key)+': computing… '+Math.round(d.f*100)+'%';return;}
  if(d.type==='error')return $('#pdesc').textContent=projLabel(key)+': '+d.m;
  if(d.type!=='layout')return;
  if(d.error){layoutFailed(d.key,d.error);if(S.proj===d.key)$('#pdesc').textContent=projLabel(d.key)+': '+d.error;return;}
  storeLayout(d.key,d);
 },300000);
}
function projDesc(){
 const key=S.proj,p=PROJECTIONS.find(p=>p.key===key)||{desc:''},L=S.linfo[key];
 if(key==='geometric'&&S.abstract)return $('#pdesc').textContent=S.g.info&&S.g.info.hasCoords?'Imported coordinates':'Placeholder spiral: this graph has no coordinates (try Force, Spectral, PCA or UMAP)';
 const bits=[p.desc];
 if(L&&L.info){if(Number.isFinite(L.info.explained))bits.push(`two axes hold ${(L.info.explained*100).toFixed(1)}% of the variance`);}
 if(L&&L.quality&&Number.isFinite(L.quality.spearman))bits.push('ρ '+L.quality.spearman.toFixed(2));
 $('#pdesc').textContent=bits.join(' · ');
}
/* every per-vertex quantity the page knows: graph invariants, colour class, coordinates and imported fields */
function vertexFields(){
 const g=S.g,n=g.vertices.length,out=[{name:'degree',get:i=>S.adj[i].length}];
 if(S.stats.coreNumbers)out.push({name:'core number',get:i=>S.stats.coreNumbers[i]});
 if(S.stats.localClustering)out.push({name:'local clustering',get:i=>{const x=S.stats.localClustering[i];return Number.isFinite(x)?x:null;}});
 {let comp=null;out.push({name:'component',get:i=>{if(!comp)comp=Engine.components(n,S.adj).comp;return comp[i];}});}
 out.push({name:'colour class',get:i=>(S.coloring||S.color)[i]+1});
 if(hasCoords())out.push({name:'x',get:i=>g.vertices[i].x},{name:'y',get:i=>g.vertices[i].y});
 if(S.meta.groupField)out.push({name:S.meta.groupField,get:i=>g.vertices[i].group});
 const keys=new Set();for(let i=0;i<Math.min(n,5000);i++){const a=g.vertices[i].attrs;if(a)for(const k in a)if(k!==S.meta.groupField)keys.add(k);}
 for(const k of keys)out.push({name:k,get:i=>{const a=g.vertices[i].attrs;return a?a[k]:undefined;}});
 if(typeof commReady==='function'&&commReady()){const C=S.comm;out.push({name:'community',get:i=>'C'+(C.labels[i]+1)});}
 if(S.btw&&S.btw.gen===S.gen){const B=S.btw.v;out.push({name:'betweenness',get:i=>B[i]});}
 if(typeof dimReady==='function'&&dimReady()){const D=S.dimc;out.push({name:'embedding 1',get:i=>D.c1[i]},{name:'embedding 2',get:i=>D.c2[i]},{name:'embedding outlier',get:i=>D.out[i]});}
 return out;
}
const hashU=(i,s)=>{let h=Math.imul(i^Math.imul(s,0x9e3779b1),0x85ebca6b);h^=h>>>13;h=Math.imul(h,0xc2b2ae35);return((h^h>>>16)>>>0)/4294967296;};
/* one layout axis from a field: numbers to [−1, 1] (log scale when positive and spanning three decades or more),
   categories to frequency-ranked bands with deterministic jitter, missing values to a strip outside the range */
function fieldAxis(f,n,jit,seed){
 const vals=Array.from({length:n},(_,i)=>f.get(i)),ok=v=>v!==undefined&&v!==null&&v!=='',filled=vals.filter(ok),nums=filled.map(Number).filter(Number.isFinite),out=new Float64Array(n);
 if(!filled.length){for(let i=0;i<n;i++)out[i]=(hashU(i,seed)-.5)*2;return{a:out,desc:f.name+' (empty: spread)'};}
 if(nums.length>=filled.length*.9){
  let lo=Math.min(...nums),hi=Math.max(...nums);const log=lo>0&&hi/lo>=1000,tr=log?Math.log10:x=>x;lo=tr(lo);hi=tr(hi);const span=hi-lo||1,distinct=new Set(nums).size,jj=distinct<=12?jit*.5/Math.max(1,distinct-1):jit*.02;
  for(let i=0;i<n;i++){const x=Number(vals[i]);out[i]=ok(vals[i])&&Number.isFinite(x)?(tr(x)-lo)/span*2-1+(hashU(i,seed)-.5)*2*jj*2:-1.2+(hashU(i,seed)-.5)*.08;}
  return{a:out,desc:`${f.name} (${log?'log scale':'linear'}${nums.length<n?', missing at the edge':''})`};}
 const freq=new Map();for(const v of filled){const k=String(v);freq.set(k,(freq.get(k)||0)+1);}
 const cats=[...freq.entries()].sort((a,b)=>b[1]-a[1]).slice(0,40).map(([k])=>k),pos=new Map(cats.map((k,i)=>[k,i])),B=cats.length+(freq.size>40?1:0),w=2/Math.max(1,B);
 for(let i=0;i<n;i++){const v=vals[i];const b=!ok(v)?-1:pos.has(String(v))?pos.get(String(v)):B-1;out[i]=b<0?-1.2+(hashU(i,seed)-.5)*.08:-1+w*(b+.5)+(hashU(i,seed)-.5)*w*jit;}
 return{a:out,desc:`${f.name} (${cats.length}${freq.size>40?'+other':''} categories by frequency)`};
}
function fieldDims(){
 const F=vertexFields(),n=S.g.vertices.length,jit=Math.max(0,Math.min(1,+S.lopt.jitter||0)),by=k=>F.find(f=>f.name===k);
 const fx=by(S.lopt.fx)||F[0],fy=by(S.lopt.fy)||null;
 const X=fieldAxis(fx,n,jit,1),Y=fy?fieldAxis(fy,n,jit,2):{a:Float64Array.from({length:n},(_,i)=>(hashU(i,7)-.5)*2*Math.max(.15,jit)),desc:'jitter'};
 return{pos:Embed.normalize(Array.from({length:n},(_,i)=>({x:X.a[i],y:-Y.a[i]}))),desc:`x: ${X.desc} · y: ${Y.desc}`};
}
function mainThreadLayout(key){
 const t0=performance.now();let input=key==='geometric'?'vertex coordinates':'vertex order';
 if(key==='groups'){S.layouts.groups=groupLayout();input='current colour groups';S.glDirty=true;}
 if(key==='fields'){const d=fieldDims(),old=S.layouts.fields;if(old&&S.lkey==='fields'&&S.tab==='Layouts'&&!reduceMotion.matches)S.lmorph={from:old,t0:performance.now()};S.layouts.fields=d.pos;input=d.desc;if(S.proj==='fields')S.glDirty=true;}
 S.linfo[key]={info:{seconds:(performance.now()-t0)/1000,input},quality:null,sig:optSig(key)};S.layoutTime[key]=S.linfo[key].info.seconds;
 thumb(key);ensureQuality();
}
/* quality of layouts made in the page (geometric, circle, gadget, force) is scored in a worker */
function ensureQuality(){
 const keys=Object.keys(S.layouts).filter(k=>S.layouts[k]&&!(S.linfo[k]&&S.linfo[k].quality)&&!jobs.lrun);if(!keys.length||jobs.lquality)return;const gen=S.gen;
 job('lquality',{cmd:'quality',items:keys.map(key=>({key,pos:S.layouts[key]})),edges:S.g.edges},d=>{
  if(gen!==S.gen||d.type!=='quality')return;S.linfo[d.key]={info:{},sig:optSig(d.key),...(S.linfo[d.key]||{}),quality:d.quality};
  if(S.proj===d.key){projDesc();S.colorCache=null;}thumb(d.key);if(S.tab==='Layouts'){layoutTable();if(S.lkey===d.key||S.lcmp===d.key)layoutCharts(),drawPreview();}
 },120000);
}

/* ── Layouts view ── */
function layoutParams(){
 const key=S.lkey,show=new Set(PARAMS[key]||[]),n=S.g?S.g.vertices.length:0;
 document.querySelectorAll('#lctl [data-p]').forEach(l=>l.hidden=!show.has(l.dataset.p));
 $('#lparams').hidden=!show.size;
 const p=PROJECTIONS.find(p=>p.key===key)||{desc:''},lim=PLIMIT[key],m=Embed.METHODS[key];
 $('#ldesc').textContent=p.desc+(lim&&lim<Infinity?` · up to ${I(lim)} vertices`:'')+(m&&m.input==='either'?' · uses graph neighbourhoods when the input is the graph structure':'');
 $('#lrun').disabled=!!(lim&&n>lim);$('#lmsg').textContent=lim&&n>lim?`This graph has ${I(n)} vertices; ${p.label} works on up to ${I(lim)}.`:'';
 if(show.has('fx')){const F=vertexFields().map(f=>f.name);for(const[id,blank]of[['#lfx',null],['#lfy','jitter only']]){const sel=$(id),v=S.lopt[id==='#lfx'?'fx':'fy'];sel.replaceChildren();if(blank)el('option',blank,sel).value='';for(const f of F)el('option',f,sel).value=f;sel.value=F.includes(v)?v:blank?'':F[0];S.lopt[id==='#lfx'?'fx':'fy']=sel.value;}}
 const hasAttr=S.g&&S.g.vertices.some(v=>v.attrs&&Object.keys(v.attrs).length);{const o=[...$('#linput').options].find(o=>o.value==='attributes');if(o)o.disabled=!hasAttr;}if(!hasAttr&&S.lopt.src==='attributes'){S.lopt.src='auto';$('#linput').value='auto';}
 const ex=!!exactGens();for(const o of $('#linput').options)if(['conjugates','coefficients'].includes(o.value))o.disabled=!ex;
 if(!ex&&['conjugates','coefficients'].includes(S.lopt.src)){S.lopt.src='auto';$('#linput').value='auto';}
}
function layoutsTab(){layoutParams();gallery();layoutTable();fillCompare();drawPreview();layoutCharts();ensureQuality();}
function computeLayout(){
 const key=S.lkey;if(!S.g)return;
 if(MAIN_THREAD.has(key)){mainThreadLayout(key);drawPreview();layoutTable();return;}
 const gen=S.gen,t0=performance.now();$('#lprog').hidden=false;$('#lprog').value=0;$('#lrun').disabled=true;$('#lstop').disabled=false;$('#lmsg').textContent=projLabel(key)+': computing…';
 const end=()=>{$('#lprog').hidden=true;$('#lrun').disabled=false;$('#lstop').disabled=true;};
 job('lrun',projectMsg([key]),d=>{
  if(gen!==S.gen){end();return;}
  if(d.type==='progress'&&d.key){$('#lprog').value=d.f;$('#lmsg').textContent=`${projLabel(d.key)}: ${Math.round(d.f*100)}% · ${Charts.fmt((performance.now()-t0)/1000,'s')}`;return;}
  if(d.type==='error'){end();$('#lmsg').textContent=projLabel(key)+': '+d.m;toast(projLabel(key)+': '+d.m,'warn');return;}
  if(d.type==='layout'){if(d.error){layoutFailed(d.key,d.error);toast(projLabel(d.key)+': '+d.error,'warn');}else{storeLayout(d.key,d);$('#lmsg').textContent=`${projLabel(d.key)}: done in ${Charts.fmt(d.info.seconds,'s')}`;}}
  if(d.type==='done')end();
 },600000);
}
const QTILES=[['np','neighbour recall','pct','Share of each vertex’s graph neighbours that are also among its nearest points in the layout (sampled). Exact unit-distance drawings score low: neighbours sit at distance 1, not nearest.'],
 ['spearman','rank correlation ρ','num','Spearman correlation between hop distance and layout distance over sampled pairs. 1 means distances keep their order.'],
 ['stress','normalised stress','num','Weighted stress Σ(d−αD)²/d² against hop distances after the best scale α. 0 is perfect.'],
 ['edgeCV','edge length CV','num','Coefficient of variation of edge lengths. 0 means every edge has the same length, as in an exact unit-distance drawing.']];
const reduceMotion=matchMedia('(prefers-reduced-motion: reduce)');
const objIds=new WeakMap();let objNext=0;const idOf=o=>{if(!o||typeof o!=='object')return 0;let v=objIds.get(o);if(!v){v=++objNext;objIds.set(o,v);}return v;};
const distMemo=new WeakMap();
/* per-vertex distortion of a scored layout as colours on the one-hue ramp: light = distorted; the scale ends at the 95th percentile */
function distortColors(key){
 const q=S.linfo[key]&&S.linfo[key].quality,L=q&&q.local;if(!L)return null;let d=distMemo.get(q);if(d)return d;
 const fin=Array.from(L).filter(Number.isFinite).sort((a,b)=>a-b),at=f=>fin.length?fin[Math.floor(f*(fin.length-1))]:0,lo=at(.05),hi=Math.max(at(.95),lo+1e-9);
 d={cols:Array.from(L,x=>Number.isFinite(x)?ramp((x-lo)/(hi-lo)):NONE),lo:'≤ '+Charts.fmt(lo),hi:Charts.fmt(hi)+'+',mean:q.localMean};distMemo.set(q,d);return d;
}
const paneCols=key=>S.lcolor==='distort'&&distortColors(key)?distortColors(key).cols:colours().cols;
function paintBase(c,P,cols,n){
 const E=S.g.edges,stp=Math.max(1,Math.ceil(E.length/120000));
 c.strokeStyle='#7fb4cc';c.globalAlpha=Math.max(.04,Math.min(.55,40/Math.sqrt(E.length/stp+1)));c.lineWidth=.7;c.beginPath();for(let k=0;k<E.length;k+=stp){const i=E[k][0],j=E[k][1];c.moveTo(P[2*i],P[2*i+1]);c.lineTo(P[2*j],P[2*j+1]);}c.stroke();c.globalAlpha=1;
 const s=n<200?3.2:n<2000?2.2:n<20000?1.5:1;for(let i=0;i<n;i++){c.fillStyle=cols[i];c.fillRect(P[2*i]-s,P[2*i+1]-s,2*s,2*s);}
}
/* one preview pane: cached base layer (edges and vertices) plus the hover overlay (vertex, its edges and neighbours) */
function drawPane(cv,key,P0,hv,live){
 const{c,w,h}=fit(cv);c.clearRect(0,0,w,h);
 if(!P0){c.fillStyle='#7893a6';c.font='12px system-ui';c.textAlign='center';c.fillText(S.layoutErr[key]||(tooHeavy(key)?`limited to ${I(PLIMIT[key])} vertices`:'Not computed yet: press Compute'),w/2,h/2);return null;}
 const n=P0.length,r=Math.min(w,h)*.46,cx=w/2,cy=h/2,P=new Float32Array(2*n);for(let i=0;i<n;i++){P[2*i]=cx+P0[i].x*r;P[2*i+1]=cy+P0[i].y*r;}
 const cols=paneCols(key),sig=[w,h,idOf(P0),idOf(cols),S.gen].join();
 if(live)paintBase(c,P,cols,n);
 else{let B=S.lcache[cv.id];if(!B||B.sig!==sig){const d=Math.min(devicePixelRatio||1,2),bc=document.createElement('canvas');bc.width=Math.max(1,Math.round(w*d));bc.height=Math.max(1,Math.round(h*d));const g=bc.getContext('2d');g.setTransform(d,0,0,d,0,0);paintBase(g,P,cols,n);B=S.lcache[cv.id]={sig,cv:bc};}c.drawImage(B.cv,0,0,w,h);}
 if(hv>=0&&hv<n){const x=P[2*hv],y=P[2*hv+1],nb=S.adj[hv];
  c.strokeStyle='#ffd183';c.globalAlpha=.9;c.lineWidth=1.2;c.beginPath();for(const j of nb){c.moveTo(x,y);c.lineTo(P[2*j],P[2*j+1]);}c.stroke();c.globalAlpha=1;
  c.strokeStyle='#ffd183';c.lineWidth=1.2;for(const j of nb.length>400?nb.slice(0,400):nb){c.beginPath();c.arc(P[2*j],P[2*j+1],4,0,7);c.stroke();}
  c.strokeStyle='#fff';c.lineWidth=2;c.beginPath();c.arc(x,y,7,0,7);c.stroke();}
 return P;
}
function fillCompare(){
 const sel=$('#lcmp');if(!sel)return;const v=S.lcmp||'';sel.replaceChildren();el('option','none',sel).value='';
 for(const p of PROJECTIONS)if(p.key!==S.lkey&&S.layouts[p.key])el('option',p.label,sel).value=p.key;
 S.lcmp=[...sel.options].some(o=>o.value===v)?v:'';sel.value=S.lcmp;
}
function drawPreview(){
 if(S.tab!=='Layouts'||!S.g||!$('#lcv'))return;
 const key=S.lkey,L=S.linfo[key],stale=L&&L.sig!==optSig(key),cmp=S.lcmp&&S.layouts[S.lcmp]?S.lcmp:'',LB=cmp&&S.linfo[cmp];
 $('#lprevtitle').textContent=projLabel(key)+(stale?' · parameters changed, press Compute':'');
 const tiles=$('#ltiles');tiles.replaceChildren();const q=L&&L.quality,qb=LB&&LB.quality;
 const f=(qq,k,kind)=>qq&&Number.isFinite(qq[k])?(kind==='pct'?(qq[k]*100).toFixed(1)+'%':qq[k].toFixed(3)):'—';
 for(const[k,label,kind,tip]of QTILES){const d=el('div',f(q,k,kind),tiles);d.title=tip;el('small',label+(cmp?' · B '+f(qb,k,kind):''),d);}
 {const d=el('div',q&&Number.isFinite(q.localMean)?q.localMean.toFixed(3):'—',tiles);d.title='Mean per-vertex distortion |αℓ − d|/d over the vertices within two hops. 0 is perfect. Colour the preview by distortion to see where it sits.';el('small','mean distortion'+(cmp?' · B '+f(qb,'localMean'):''),d);}
 {const d=el('div',L&&Number.isFinite(L.info.seconds)?Charts.fmt(L.info.seconds,'s'):'—',tiles);el('small','time'+(cmp&&LB&&Number.isFinite(LB.info.seconds)?' · B '+Charts.fmt(LB.info.seconds,'s'):''),d);}
 infoTable(L);
 $('#lstageB').hidden=!cmp;$('#lpanes').classList.toggle('two',!!cmp);$('#lcapA').hidden=$('#lcapB').hidden=!cmp;
 if(cmp){$('#lcapA').textContent='A · '+projLabel(key);$('#lcapB').textContent='B · '+projLabel(cmp);}
 let A=S.layouts[key],live=false;
 if(S.lmorph&&A&&S.lmorph.from.length===A.length){const t=(performance.now()-S.lmorph.t0)/450;
  if(t<1){const e=t<.5?2*t*t:1-(-2*t+2)**2/2,F=S.lmorph.from;A=A.map((p,i)=>({x:F[i].x+(p.x-F[i].x)*e,y:F[i].y+(p.y-F[i].y)*e}));live=true;cancelAnimationFrame(S.lraf);S.lraf=requestAnimationFrame(drawPreview);}else S.lmorph=null;}
 S.lpaneP=[drawPane($('#lcv'),key,A,S.lhover,live),cmp?drawPane($('#lcv2'),cmp,S.layouts[cmp],S.lhover,false):null];
 const lg=$('#llegend');lg.replaceChildren();
 if(S.lcolor==='distort'){const d=distortColors(key);if(d){el('span','distortion '+d.lo,lg);const bar=el('i',undefined,lg);bar.className='rampbar';bar.style.background=`linear-gradient(90deg,${[0,.25,.5,.75,1].map(ramp).join(',')})`;el('span',d.hi,lg);el('span',' · light vertices sit at the wrong distance from their 2-hop neighbourhood',lg);}else el('span','Distortion appears once the layout is scored.',lg);}
}
function infoTable(L){
 const t=$('#linfo');t.replaceChildren();if(!L)return;const i=L.info||{};
 const row=(k,v)=>{if(v===undefined||v===null||v==='')return;const r=el('tr',undefined,t);el('th',k,r);el('td',String(v),r);};
 row('input',i.input);row('variant',i.variant);row('init',i.init);
 if(Number.isFinite(i.explained))row('variance in 2 axes',(i.explained*100).toFixed(2)+'%');
 row('dimensions',i.dims);if(i.standardized!==undefined)row('standardised',i.standardized?'yes (z-scores)':'no (centred)');
 row('perplexity',i.perplexity&&+i.perplexity.toFixed(2));row('neighbours k',i.k);row('min_dist',i.minDist);if(i.a)row('a, b',i.a+', '+i.b);row('epochs',i.epochs);row('fuzzy edges',i.edges&&I(i.edges));
 row('landmarks',i.landmarks);row('kernel width σ',i.sigma&&+i.sigma.toPrecision(4));row('diffusion time',i.t);row('components',i.components);row('regularisation τ',i.regularisation||undefined);
 row('Lanczos steps',i.lanczosSteps);if(Number.isFinite(i.residual))row('Ritz residual',i.residual.toExponential(1));
 row('iterations',i.iterations);row('sweeps',i.sweeps);if(Number.isFinite(i.kl))row('KL divergence',i.kl.toFixed(4));if(Number.isFinite(i.stress))row('final stress',i.stress.toPrecision(4));if(Number.isFinite(i.energy))row('final energy',i.energy.toPrecision(5));
 if(i.alignedTo)row('aligned to',`${i.alignedTo}${i.reflected?' (reflected)':''}`);if(Number.isFinite(i.disparity))row('Procrustes disparity',i.disparity.toFixed(4));
 row('seed',i.seed);if(i.flipped)row('negated',i.flipped.map(g=>'√'+g).join(', '));row('note',i.note);
 const q=L.quality;if(q)row('quality sample',`${I(q.pairs)} pairs from ${q.sources} sources`);
}
function layoutCharts(){
 if(!CH.shepard)return;const key=S.lkey,L=S.linfo[key],q=L&&L.quality,i=L&&L.info||{};
 // only the charts that apply to this method are shown
 $('#ch-scree').hidden=!(i.scree&&i.scree.length);$('#ch-trace').hidden=!(i.trace&&i.trace.length>1);$('#ch-load').hidden=!(i.loadings&&i.names);
 if(q&&q.shepard&&q.shepard.d.length){const sh=q.shepard,pt=a=>sh.d.map((d,j)=>({x:d,y:a[j],extra:I(sh.count[j])+' pairs'}));
  const cmp=S.lcmp&&S.linfo[S.lcmp]&&S.linfo[S.lcmp].quality;
  if(cmp&&cmp.shepard){const sb=cmp.shepard,ptb=sb.d.map((d,j)=>({x:d,y:sb.p50[j],extra:I(sb.count[j])+' pairs'}));
   CH.shepard.set({series:[{name:'A median · '+projLabel(key),color:PAL[0],points:pt(sh.p50)},{name:'B median · '+projLabel(S.lcmp),color:PAL[1],points:ptb}],summary:`A ρ ${q.spearman.toFixed(3)} · B ρ ${cmp.spearman.toFixed(3)}`,note:'Medians of layout distance (median edge = 1) for the two layouts being compared.'});}
  else CH.shepard.set({series:[{name:'median',color:PAL[0],points:pt(sh.p50)},{name:'10th percentile',color:PAL[1],points:pt(sh.p10)},{name:'90th percentile',color:PAL[2],points:pt(sh.p90)}],summary:projLabel(key)+': ρ '+q.spearman.toFixed(3),note:'Layout distances in units of the median edge length. A faithful layout rises steadily with a narrow band.'});}
 else CH.shepard.set({series:[],empty:L?'Scoring…':'Compute a layout to compare it with graph distances.'});
 if(i.scree&&i.scree.length){const v=i.scree.slice(0,16),pct=i.screeKind!=='num';CH.scree.setOptions({y:{title:i.screeLabel||'share of variance',kind:pct?'pct':undefined}});
  const cum=pct?v.slice(0,2).reduce((a,b)=>a+b,0):null;
  CH.scree.set({categories:v.map((_,j)=>String(j+1)),categoryLabel:'component',series:[{name:i.screeLabel||'value',points:v.map((y,j)=>({y,color:j<2?PAL[0]:'#3c5a70'}))}],note:pct?`The first two (highlighted) hold ${(cum*100).toFixed(1)}%`+(i.scree.length>16?` · ${i.scree.length} in total`:''):'Highlighted: the two used for the layout',summary:projLabel(key)+' spectrum'});}
 else CH.scree.set({series:[],empty:'PCA, MDS, kernel PCA, Isomap, spectral, diffusion maps and LLE show their spectrum here.'});
 if(i.trace&&i.trace.length>1){CH.trace.setOptions({y:{title:i.traceLabel||'objective'}});CH.trace.set({series:[{name:i.traceLabel||'objective',color:PAL[0],points:i.trace}],refs:i.traceRefs||[],summary:`${i.traceLabel}: ${Charts.fmt(i.trace[0].y)} → ${Charts.fmt(i.trace[i.trace.length-1].y)}`});}
 else CH.trace.set({series:[],empty:'t-SNE, stress majorisation, Kamada–Kawai and Sammon show their objective here.'});
 if(i.loadings&&i.names){const d=i.names.length,ord=[...Array(d).keys()].sort((a,b)=>Math.hypot(i.loadings[0][b],i.loadings[1][b])-Math.hypot(i.loadings[0][a],i.loadings[1][a])).slice(0,14);
  CH.load.set({categories:ord.map(j=>i.names[j]),categoryLabel:'feature',series:[{name:'PC1',color:PAL[0],points:ord.map(j=>({y:i.loadings[0][j]}))},{name:'PC2',color:PAL[1],points:ord.map(j=>({y:i.loadings[1][j]}))}],note:d>14?`The ${14} strongest of ${d} features`:'',summary:'PCA loadings'});}
 else CH.load.set({series:[],empty:'PCA shows how much each input feature weighs on its two axes.'});
}
const LT={k:'spearman',dir:-1};
function layoutTable(){
 const t=$('#ltab');if(!t||!S.g)return;t.replaceChildren();
 const cols=[['label','Layout'],['group','Family'],['seconds','Time','num'],['np','Neighbour recall','num'],['spearman','ρ','num'],['stress','Stress','num'],['edgeCV','Edge CV','num']];
 const hr=el('tr',undefined,el('thead',undefined,t));
 for(const[k,label,cls]of cols){const th=el('th',undefined,hr);if(cls)th.className=cls;const b=el('button',label+(LT.k===k?LT.dir<0?' ▾':' ▴':''),th);b.className='sortbtn';b.onclick=()=>{LT.dir=LT.k===k?-LT.dir:k==='label'||k==='group'||k==='stress'||k==='edgeCV'||k==='seconds'?1:-1;LT.k=k;layoutTable();};th.setAttribute('aria-sort',LT.k===k?LT.dir<0?'descending':'ascending':'none');}
 const rows=Object.keys(S.layouts).filter(k=>S.layouts[k]&&PROJECTIONS.some(p=>p.key===k)).map(k=>{const p=PROJECTIONS.find(p=>p.key===k),L=S.linfo[k]||{},q=L.quality||{};return{key:k,label:p.label,group:p.group,seconds:L.info&&L.info.seconds,np:q.np,spearman:q.spearman,stress:q.stress,edgeCV:q.edgeCV};});
 rows.sort((a,b)=>{const x=a[LT.k],y=b[LT.k];if(typeof x==='string')return LT.dir*x.localeCompare(y);const fx=Number.isFinite(x),fy=Number.isFinite(y);return fx&&fy?LT.dir*(x-y):fx?-1:fy?1:0;});
 const tb=el('tbody',undefined,t);
 for(const r of rows){const tr=el('tr',undefined,tb);tr.tabIndex=0;if(r.key===S.lkey)tr.className='sel';
  const n0=el('td',r.label,tr);if(r.key===S.proj){const b=el('span','Graph view',n0);b.className='badge';b.style.marginLeft='6px';}if(r.key===S.lcmp){const b=el('span','B',n0);b.className='badge';b.style.marginLeft='6px';b.style.background=PAL[1];}
  el('td',r.group,tr);
  for(const[k,kind]of[['seconds','s'],['np','pct'],['spearman','f'],['stress','f'],['edgeCV','f']]){const v=r[k],td=el('td',Number.isFinite(v)?kind==='s'?Charts.fmt(v,'s'):kind==='pct'?(v*100).toFixed(1)+'%':v.toFixed(3):kind==='s'?'—':'…',tr);td.className='num';}
  const pick=()=>pickKey(r.key);tr.onclick=pick;tr.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();pick();}};}
 if(!rows.length){const tr=el('tr',undefined,tb);const td=el('td','No layouts yet. Compute one above or fill the gallery below.',tr);td.colSpan=cols.length;td.className='pending';}
}
function thumb(key){
 const b=$(`#gallery [data-key="${key}"]`);if(!b)return;const cv=b.querySelector('canvas'),st=b.querySelector('.gstate');b.setAttribute('aria-pressed',String(S.lkey===key));
 if(tooHeavy(key)){st.textContent='limited to '+I(PLIMIT[key])+' vertices';b.classList.add('skip');return;}
 b.classList.remove('skip');if(!S.layouts[key]){st.textContent=S.layoutErr?.[key]||'not computed';const{c,w}=fit(cv);c.clearRect(0,0,w,w);return;}
 const L=S.linfo[key],q=L&&L.quality;st.textContent=[S.layoutTime?.[key]!==undefined?Charts.fmt(S.layoutTime[key],'s'):'ready',q&&Number.isFinite(q.spearman)?'ρ '+q.spearman.toFixed(2):''].filter(Boolean).join(' · ');
 const{c,w}=fit(cv);if(!w)return;c.clearRect(0,0,w,w);
 const P=S.layouts[key].map(p=>({x:w/2+p.x*w*.45,y:w/2+p.y*w*.45})),E=S.g.edges,stp=Math.ceil(E.length/20000);c.strokeStyle='#7fb4cc';c.globalAlpha=Math.min(.5,.16*stp);c.lineWidth=.6;c.beginPath();for(let k=0;k<E.length;k+=stp){const[i,j]=E[k];c.moveTo(P[i].x,P[i].y);c.lineTo(P[j].x,P[j].y);}c.stroke();c.globalAlpha=1;
 const{cols}=colours();P.forEach((p,i)=>{c.fillStyle=cols[i];c.fillRect(p.x-1.2,p.y-1.2,2.4,2.4);});
}
function gallery(){
 const g=$('#gallery');
 if(!g.children.length)for(const p of PROJECTIONS){const b=el('button',undefined,g);b.type='button';b.dataset.key=p.key;b.title=p.desc+' (double-click: show in Graph view)';el('canvas',undefined,b);const cap=el('span',undefined,b);el('b',p.label,cap);el('small','',cap).className='gstate';
  b.onclick=()=>{pickKey(p.key);$('#lctl').scrollIntoView({block:'nearest',behavior:reduceMotion.matches?'auto':'smooth'});};
  b.ondblclick=()=>{S.autoProj=false;selectProj(p.key);show('Graph');};}
 if(S.tab==='Layouts')PROJECTIONS.forEach(p=>thumb(p.key));
}
function renderAll(){
 const n=S.g.vertices.length;
 for(const k of['geometric','circular','spindle'])if(S.layouts[k]&&!S.linfo[k])mainThreadLayout(k);
 const keys=PROJECTIONS.map(p=>p.key).filter(k=>!MAIN_THREAD.has(k)&&!S.layouts[k]&&n<=(AUTO[k]??Infinity)),gen=S.gen,total=keys.length,bar=$('#galprog'),t0=performance.now();let done=0;
 const skipped=PROJECTIONS.filter(p=>!MAIN_THREAD.has(p.key)&&!S.layouts[p.key]&&n>(AUTO[p.key]??Infinity));
 if(!total){$('#galmsg').textContent='Every layout that suits this graph size is computed'+(skipped.length?` · ${skipped.length} left for Compute above (slow at this size)`:'');ensureQuality();return;}
 $('#galmsg').textContent=`Computing ${total} layouts…`;bar.hidden=false;bar.max=total;bar.value=0;$('#renderall').disabled=true;
 for(const k of keys){const st=$(`#gallery [data-key="${k}"] .gstate`);if(st)st.textContent='queued';}
 job('gallery',projectMsg(keys),d=>{
  if(gen!==S.gen)return;
  if(d.type==='progress'&&d.key){const st=$(`#gallery [data-key="${d.key}"] .gstate`);if(st)st.textContent=Math.round(d.f*100)+'%';return;}
  if(d.type==='layout'){done++;bar.value=done;if(d.error)layoutFailed(d.key,d.error);else storeLayout(d.key,d);$('#galmsg').textContent=`${done} of ${total} computed`;}
  if(d.type==='done'||d.type==='error'){bar.hidden=true;$('#renderall').disabled=false;
   $('#galmsg').textContent=d.type==='error'?'Stopped: '+d.m:`Done in ${Charts.fmt((performance.now()-t0)/1000,'s')}`+(skipped.length?` · ${skipped.length} left for Compute above (slow at ${I(n)} vertices)`:'');ensureQuality();}
 },900000);
}
/* wiring */
fillProjSelects();
{const C=(sel,o)=>new Charts.Chart($(sel),o);
 CH.shepard=C('#ch-shepard',{title:'Shepard diagram',subtitle:'layout distance against graph distance',kind:'line',x:{title:'graph distance (hops)',kind:'int'},y:{title:'layout distance (median edge = 1)',zero:true}});
 CH.scree=C('#ch-scree',{title:'Spectrum',subtitle:'explained variance or eigenvalues',kind:'columns',x:{title:'component'},y:{title:'share of variance',kind:'pct'}});
 CH.trace=C('#ch-trace',{title:'Convergence',subtitle:'objective during optimisation',kind:'line',x:{title:'iteration',kind:'int'},y:{title:'objective'}});
 CH.load=C('#ch-load',{title:'PCA loadings',subtitle:'weight of each input feature on PC1 and PC2',kind:'columns',x:{title:'feature'},y:{title:'loading'}});}
function pickKey(k){
 if(k!==S.lkey){const from=S.layouts[S.lkey];if(from&&S.layouts[k]&&!reduceMotion.matches)S.lmorph={from,t0:performance.now()};}
 S.lkey=k;$('#lmethod').value=k;layoutParams();fillCompare();layoutTable();drawPreview();layoutCharts();
 PROJECTIONS.forEach(p=>{const x=$(`#gallery [data-key="${p.key}"]`);x&&x.setAttribute('aria-pressed',String(p.key===k));});
}
$('#lmethod').onchange=e=>pickKey(e.target.value);
$('#lcmp').onchange=e=>{S.lcmp=e.target.value;layoutTable();drawPreview();layoutCharts();};
$('#lcolor').onchange=e=>{S.lcolor=e.target.value;drawPreview();};
for(const[p,[name]]of Object.entries(LOPT)){const inp=$(`#lctl [data-p="${p}"] input, #lctl [data-p="${p}"] select`);if(!inp)continue;inp.value=S.lopt[name];
 inp.addEventListener('change',()=>{let v=inp.value.trim();if(inp.type==='number'&&v!==''){const x=+v;if(!Number.isFinite(x)){inp.value=S.lopt[name];return;}const lo=inp.min!==''?+inp.min:-Infinity,hi=inp.max!==''?+inp.max:Infinity;v=String(Math.min(hi,Math.max(lo,x)));inp.value=v;}S.lopt[name]=v;drawPreview();});}
$('#lfy').onchange=e=>{S.lopt.fy=e.target.value;drawPreview();};
$('#lrun').onclick=computeLayout;$('#lstop').onclick=()=>{jobs.lrun?.stop();$('#lprog').hidden=true;$('#lrun').disabled=false;$('#lstop').disabled=true;$('#lmsg').textContent='Stopped';};
$('#luse').onclick=()=>{S.autoProj=false;const k=S.lkey;if(S.layouts[k]&&S.linfo[k]&&S.linfo[k].sig!==optSig(k)&&!MAIN_THREAD.has(k))delete S.layouts[k];selectProj(k);show('Graph');};
$('#renderall').onclick=renderAll;
$('#lcopy').onclick=()=>{const P=S.layouts[S.lkey];if(!P)return toast('Compute the layout first','warn');const q=s=>/[",\n]/.test(s)?'"'+String(s).replace(/"/g,'""')+'"':String(s);
 copy('id,label,x,y\n'+P.map((p,i)=>`${i},${q(S.g.vertices[i].label||'v'+i)},${p.x.toPrecision(9)},${(-p.y).toPrecision(9)}`).join('\n'),projLabel(S.lkey)+' coordinates');};
{const tip=$('#ltip'),box=$('#lpanes');let raf=0,ev=null;
 const hover=(pane,e)=>{ev={pane,x:e.clientX,y:e.clientY};if(raf)return;raf=requestAnimationFrame(()=>{raf=0;const{pane,x:ex,y:ey}=ev,P=S.lpaneP&&S.lpaneP[pane],cv=pane?$('#lcv2'):$('#lcv');
  if(!P||P.length>60000){tip.hidden=true;return;}const r=cv.getBoundingClientRect(),x=ex-r.left,y=ey-r.top;let best=-1,bd=100;
  for(let i=0,n=P.length/2;i<n;i++){const dx=P[2*i]-x,dy=P[2*i+1]-y,d=dx*dx+dy*dy;if(d<bd){bd=d;best=i;}}
  if(best!==S.lhover){S.lhover=best;drawPreview();}
  if(best<0){tip.hidden=true;return;}
  const v=S.g.vertices[best],qa=S.linfo[S.lkey]&&S.linfo[S.lkey].quality,qb=S.lcmp&&S.linfo[S.lcmp]&&S.linfo[S.lcmp].quality,dv=q=>q&&q.local&&Number.isFinite(q.local[best])?q.local[best].toFixed(3):'—';
  tip.hidden=false;tip.textContent=`${v.label||'v'+best}\ndegree ${S.adj[best].length}`+(S.color[best]!==undefined?` · colour ${S.color[best]+1}`:'')+`\ndistortion ${S.lcmp?'A '+dv(qa)+' · B '+dv(qb):dv(qa)}`;
  const b=box.getBoundingClientRect();tip.style.left=Math.min(ex-b.left+14,b.width-180)+'px';tip.style.top=Math.max(0,ey-b.top-10)+'px';});};
 const leave=()=>{tip.hidden=true;if(S.lhover>=0){S.lhover=-1;drawPreview();}};
 const click=()=>{if(S.lhover>=0){S.pin=S.lhover;S.inspected=-2;toast(`Pinned ${S.g.vertices[S.lhover].label||'v'+S.lhover}; it is highlighted in the Graph view`);}};
 [$('#lcv'),$('#lcv2')].forEach((cv,pane)=>{cv.addEventListener('pointermove',e=>hover(pane,e));cv.addEventListener('pointerleave',leave);cv.addEventListener('click',click);});}
