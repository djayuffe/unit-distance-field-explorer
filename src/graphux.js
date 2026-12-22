/* ── Graph view: selection, focus, size by field, minimap, saved settings, view links, error reporting ── */
const DIMC='#17232e',DIME='rgba(127,180,204,0.05)';
S.sel=new Set();S.selVer=0;S.focusK=0;S.sizeBy='uniform';S.selectMode=false;S.band=null;S.pendingLink=null;

/* focus: vertices kept bright. k hops around the pinned vertex when that is on, otherwise the selection */
const focusKey=()=>S.focusK>0&&S.pin>=0?`k${S.focusK}:${S.pin}:${S.gen}`:S.sel.size?`s${S.selVer}:${S.gen}`:'';
function focusSet(){
 const key=focusKey();if(!key)return null;if(S.focusCache&&S.focusCache.key===key)return S.focusCache.set;let set;
 if(S.focusK>0&&S.pin>=0&&S.pin<S.g.vertices.length){set=new Set([S.pin]);let fr=[S.pin];for(let d=0;d<S.focusK&&fr.length;d++){const nx=[];for(const u of fr)for(const w of S.adj[u])if(!set.has(w)){set.add(w);nx.push(w);}fr=nx;}}
 else set=S.sel;
 S.focusCache={key,set};return set;
}
function focusEdgeColours(base){ // edges inside the focus keep their colour, the rest fade
 const F=focusSet();if(!F)return base;const E=S.g.edges,out=new Array(E.length);
 for(let k=0;k<E.length;k++){const[i,j]=E[k];out[k]=F.has(i)&&F.has(j)?(base?base[k]:'#7fb4cc'):DIME;}return out;
}

/* size by a quantity: robust range (2nd–98th percentile), square-root scale, 0.45× … 2.85× the base radius */
const SIZE_NAMES={degree:'degree',core:'core number',clustering:'local clustering',distort:'layout distortion'};
function sizeOptions(){
 const sel=$('#sizeby');if(!sel||!S.g)return;const cur=S.sizeBy;sel.replaceChildren();
 el('option','uniform',sel).value='uniform';for(const[k,v]of Object.entries(SIZE_NAMES))el('option',v,sel).value=k;
 const vs=S.g.vertices;for(const f of[...new Set([S.meta.groupField,...(S.meta.attrFields||[])].filter(Boolean))].slice(0,16)){
  const get=f===S.meta.groupField?v=>v.group:v=>v.attrs?.[f];let seen=0,num=0;for(let i=0;i<vs.length&&seen<400;i+=Math.max(1,Math.floor(vs.length/400))){const x=get(vs[i]);if(x===undefined||x===null||x==='')continue;seen++;if(Number.isFinite(Number(x)))num++;}
  if(seen&&num>=seen*.9)el('option',f,sel).value='num:'+f;}
 S.sizeBy=[...sel.options].some(o=>o.value===cur)?cur:'uniform';sel.value=S.sizeBy;
}
const sizeKey=()=>S.sizeBy==='uniform'||!S.g?'':[S.gen,S.sizeBy,S.sizeBy==='core'?!!S.stats.coreNumbers:S.sizeBy==='clustering'?!!S.stats.localClustering:S.sizeBy==='distort'?S.proj+':'+!!(S.linfo[S.proj]&&S.linfo[S.proj].quality&&S.linfo[S.proj].quality.local):S.sizeBy.startsWith('dim:')?S.dimcVer+':'+dimReady():S.sizeBy==='betweenness'?String(!!(S.btw&&S.btw.gen===S.gen)):''].join('|');
function vertexSizes(){
 const key=sizeKey();if(!key)return null;if(S.sizeCache&&S.sizeCache.key===key)return S.sizeCache.sz;
 const n=S.g.vertices.length,m=S.sizeBy;let get=null;
 if(m==='degree')get=i=>S.adj[i].length;else if(m==='core'&&S.stats.coreNumbers)get=i=>S.stats.coreNumbers[i];else if(m==='clustering'&&S.stats.localClustering)get=i=>S.stats.localClustering[i];
 else if(m==='distort'){const q=S.linfo[S.proj]&&S.linfo[S.proj].quality;if(q&&q.local)get=i=>q.local[i];}
 else if(m.startsWith('dim:'))get=dimSizeGetter(m);
 else if(m==='betweenness')get=btwGetter();
 else if(m.startsWith('num:')){const f=m.slice(4),g=f===S.meta.groupField?v=>v.group:v=>v.attrs?.[f];get=i=>{const x=g(S.g.vertices[i]);return x===undefined||x===null||x===''?NaN:Number(x);};}
 let sz=null;
 if(get){const vals=new Float64Array(n);for(let i=0;i<n;i++)vals[i]=get(i);const fin=Array.from(vals).filter(Number.isFinite).sort((a,b)=>a-b);
  if(fin.length){const lo=fin[Math.floor(.02*(fin.length-1))],hi=Math.max(fin[Math.floor(.98*(fin.length-1))],lo+1e-12);sz=new Float32Array(n);
   for(let i=0;i<n;i++){const v=vals[i];sz[i]=Number.isFinite(v)?.45+2.4*Math.sqrt(Math.max(0,Math.min(1,(v-lo)/(hi-lo)))):.5;}
   S.sizeRange=[lo,hi];}}
 S.sizeCache={key,sz};return sz;
}
const sizeLabel=()=>S.sizeBy==='uniform'?'':S.sizeBy.startsWith('num:')?S.sizeBy.slice(4):SIZE_NAMES[S.sizeBy]+(S.sizeBy.startsWith('dim:')&&dimReady()?` (${dimLabel(S.dimc.method)})`:'');

/* selection: Shift-drag (or Select mode) draws a box, Shift- or Ctrl-click toggles a vertex */
function selChanged(){S.selVer++;S.colorCache=null;S.edgeCols=null;S.edgeLayer=null;renderSelbar();if(S.tab==='Analysis'){updateCharts();selCard();}}
function selectIn(x0,y0,x1,y1,add){
 const cv=$('#gc'),w=cv.clientWidth,h=cv.clientHeight,{X,Y}=viewArrays(w,h),lx=Math.min(x0,x1),hx=Math.max(x0,x1),ly=Math.min(y0,y1),hy=Math.max(y0,y1);
 if(!add)S.sel=new Set();let k=0;for(let i=0;i<X.length;i++)if(X[i]>=lx&&X[i]<=hx&&Y[i]>=ly&&Y[i]<=hy){S.sel.add(i);k++;}selChanged();return k;
}
function toggleSel(i){if(i<0)return;if(S.sel.has(i))S.sel.delete(i);else S.sel.add(i);selChanged();}
function renderSelbar(){
 const bar=$('#selbar');if(!bar)return;const n=S.sel.size;bar.hidden=!n;bar.replaceChildren();if(!n)return;
 let inside=0;for(const[a,b]of S.g.edges)if(S.sel.has(a)&&S.sel.has(b))inside++;
 el('b',`${I(n)} selected`,bar);el('span',` · ${I(inside)} edges inside`,bar).className='hint';
 const B=(t,f,tip)=>{const b=el('button',t,bar);b.type='button';b.onclick=f;if(tip)b.title=tip;return b;};
 B('+ neighbours',expandSel,'Add every neighbour of the selection (N)');B('Invert',()=>{const s=new Set();for(let i=0;i<S.g.vertices.length;i++)if(!S.sel.has(i))s.add(i);S.sel=s;selChanged();});
 B('Isolate',isolateSel,'Show only the selected vertices and the edges among them (I); Back returns');
 B('Mark',()=>{S.mark={set:new Set(S.sel),title:'selection',label:'selected'};S.markVer=(S.markVer||0)+1;S.colorCache=null;$('#cmode').value='mark';toast(`Marked ${I(n)} vertices`);});
 B('Zoom to',()=>fitSet(S.sel),'Zoom so the selection fills the view');
 B('Copy CSV',copySelCsv,'id, label, x, y, degree and every imported field of the selected vertices');
 B('Copy labels',()=>copy([...S.sel].sort((a,b)=>a-b).map(i=>String(S.g.vertices[i].label??i)).join('\n'),`${I(n)} vertex labels`));
 B('Clear',clearSel,'Esc');
}
function clearSel(){if(!S.sel.size)return;S.sel=new Set();selChanged();}
function expandSel(){if(!S.sel.size)return;const add=[];for(const u of S.sel)for(const w of S.adj[u])if(!S.sel.has(w))add.push(w);for(const w of add)S.sel.add(w);selChanged();toast(`+${I(new Set(add).size)} neighbours`);}
function isolateSel(){
 if(!S.sel.size)return;const ids=[...S.sel].sort((a,b)=>a-b),map=new Map(ids.map((v,k)=>[v,k])),E=[];
 for(const[a,b]of S.g.edges){const x=map.get(a),y=map.get(b);if(x!==undefined&&y!==undefined)E.push([x,y]);}
 const V=ids.map(i=>({...S.g.vertices[i]})),info={...(S.g.info||{})};
 S.sel=new Set();showGraph({vertices:V,edges:E,info},{title:`${S.meta.title||'graph'} · ${I(ids.length)} selected`,abstract:S.abstract,F:S.F,attrFields:S.meta.attrFields,groupField:S.meta.groupField,dirs:S.dirs});
 toast(`Isolated ${I(ids.length)} vertices, ${I(E.length)} edges · Back returns`);
}

/* "Find" also takes queries over vertex fields, e.g. degree >= 6 and site = osl · label ~ ^cr · net.alarm in warning,critical */
const QUERY_RE=/(==|!=|<>|<=|>=|=|<|>|!~|~)|\s(contains|in|exists|empty)(\s|$)/i;
function vertexRows(){
 const F=vertexFields(),n=S.g.vertices.length,cols=['label','index',...F.map(f=>f.name)];
 const rows=Array.from({length:n},(_,i)=>[S.g.vertices[i].label??'v'+i,i,...F.map(f=>{const v=f.get(i);return v===undefined?null:v;})]);
 return{cols,rows};
}
function selectWhere(q,out){
 let fn,data;try{data=vertexRows();if(/(==|!=|<>|<=|>=|=|<|>|!~|~)\s*$/.test(q)||/(==|!=|<>|<=|>=|=|<|>|!~|~)\s*(and|or|&&|\|\|)\s/i.test(q))throw Error('Filter: a comparison is missing its value');fn=Ingest.compileFilter(q,data.cols);}catch(e){const msg=e.message.replace(/^Filter: /,'');S.queryHelp='Query fields: '+(data?data.cols.join(', '):'')+'\nOperators: = != < <= > >= ~ (regex) !~ contains in exists empty, joined with and / or';
  if(/unknown field/.test(msg)){S.queryErr=msg;return false;}out.textContent=msg;out.title=S.queryHelp;return true;}
 out.title='';
 if(!fn)return false;const m=[];data.rows.forEach((r,i)=>{if(fn(r))m.push(i);});
 if(!m.length){out.textContent='no vertex matches';return true;}
 if(!S.find||S.find.q!==q||S.find.gen!==S.gen){S.sel=new Set(m);selChanged();S.find={q,m,k:0,gen:S.gen};out.textContent=`${I(m.length)} selected · Enter steps through them`;return true;}
 const f=S.find,i=f.m[f.k%f.m.length];out.textContent=`${f.k%f.m.length+1} of ${I(f.m.length)} selected`;f.k++;S.pin=i;focusVertex(i);return true;
}
function copySelCsv(){
 if(!S.sel.size)return;const F=vertexFields(),q=v=>v===undefined||v===null?'':/[",\n]/.test(String(v))?'"'+String(v).replace(/"/g,'""')+'"':String(v);
 const ids=[...S.sel].sort((a,b)=>a-b),head=['index','label','x','y',...F.map(f=>f.name)];
 copy(head.map(q).join(',')+'\n'+ids.map(i=>[i,S.g.vertices[i].label??'v'+i,S.pos[i].x.toFixed(6),(-S.pos[i].y).toFixed(6),...F.map(f=>f.get(i))].map(q).join(',')).join('\n'),`${I(ids.length)} vertices as CSV`);
}
/* [ and ] walk round the neighbours of the pinned vertex; Enter makes the current neighbour the new centre */
function walkStep(d){
 if(!S.g||S.pin<0)return toast('Pin a vertex first (click it)','warn');
 if(!S.walk||S.walk.gen!==S.gen||S.walk.on!==S.pin)S.walk={gen:S.gen,from:S.pin,k:-1+(d<0?1:0),on:S.pin};
 const nb=[...S.adj[S.walk.from]].sort((a,b)=>String(S.g.vertices[a].label??a).localeCompare(String(S.g.vertices[b].label??b),'en',{numeric:true}));if(!nb.length)return toast('This vertex has no neighbours','warn');
 S.walk.k=(S.walk.k+d+nb.length)%nb.length;const v=nb[S.walk.k];S.walk.on=v;S.pin=v;S.colorCache=null;S.edgeCols=null;
 $('#gfind').textContent=`neighbour ${S.walk.k+1} of ${nb.length} of ${S.g.vertices[S.walk.from].label??'v'+S.walk.from} · Enter to move there`;
 S.focusCache=null;
}
function walkInto(){S.walk={gen:S.gen,from:S.pin,k:-1,on:S.pin};$('#gfind').textContent=`now at ${S.g.vertices[S.pin].label??'v'+S.pin} · [ ] for its ${S.adj[S.pin].length} neighbours`;}
/* Analysis: how the selection sits in the graph */
function selCard(){
 const card=$('#selcard');if(!card)return;const k=S.sel.size;card.hidden=!k;if(!k)return;const t=$('#selstats');t.replaceChildren();
 const n=S.g.vertices.length;let inside=0,cut=0,vol=0;for(const i of S.sel)vol+=S.adj[i].length;for(const[a,b]of S.g.edges){const x=S.sel.has(a),y=S.sel.has(b);if(x&&y)inside++;else if(x||y)cut++;}
 const totalVol=2*S.g.edges.length,cond=Math.min(vol,totalVol-vol)>0?cut/Math.min(vol,totalVol-vol):null;
 const sub=[...S.sel],map=new Map(sub.map((v,j)=>[v,j])),E=[];for(const[a,b]of S.g.edges){const x=map.get(a),y=map.get(b);if(x!==undefined&&y!==undefined)E.push([x,y]);}
 const comps=Engine.components(k,Engine.adjacency(k,E)).count,cols=new Set(sub.map(i=>(S.coloring||S.color)[i])).size,meanAll=totalVol/Math.max(1,n),meanIn=2*inside/k;
 const tile=(v,l,tip)=>{const d=el('div',v,t);el('small',l,d);if(tip)d.title=tip;};
 tile(I(k),'selected vertices',`${(k/n*100).toFixed(1)}% of the graph`);tile(I(inside),'edges inside');tile(k>1?(2*inside/(k*(k-1))).toFixed(3):'—','density inside','edges inside / possible pairs');
 tile(`${meanIn.toFixed(2)} / ${meanAll.toFixed(2)}`,'mean degree inside / overall');tile(I(cut),'boundary edges','edges with one end selected');
 tile(cond===null?'—':cond.toFixed(3),'conductance','boundary edges / smaller side’s edge volume: low means a well separated cluster');tile(I(comps),'components inside');tile(cols,'colour classes used');
 selSignature(card);
}
/* overlay drawn on top of either renderer: selection rings, the selection box, the minimap */
function drawOverlay(c,X,Y,w,h,V,moved){
 const n=X.length,gnote=drawGlyphs(c,X,Y,w,h);renderGlyphKey(gnote);drawPath(c,X,Y,V.sigma);
 if(S.sel.size&&S.sel.size<=8000){c.strokeStyle='#ffd183';c.lineWidth=1.3;c.beginPath();const r=vRadius(n)+2.5;for(const i of S.sel){if(X[i]<-10||X[i]>w+10||Y[i]<-10||Y[i]>h+10)continue;c.moveTo(X[i]+r,Y[i]);c.arc(X[i],Y[i],r,0,6.2832);}c.stroke();}
 const b=S.band;if(b){c.fillStyle='rgba(255,209,131,.08)';c.strokeStyle='#ffd183';c.lineWidth=1;c.setLineDash([4,3]);const x=Math.min(b.x0,b.x1),y=Math.min(b.y0,b.y1);c.fillRect(x,y,Math.abs(b.x1-b.x0),Math.abs(b.y1-b.y0));c.strokeRect(x,y,Math.abs(b.x1-b.x0),Math.abs(b.y1-b.y0));c.setLineDash([]);}
 if(V.sigma)$('#mini').hidden=true;else drawMinimap(w,h,V,moved);
}
function drawMinimap(w,h,V,moved){
 const mm=$('#mini');if(!mm)return;const out=S.view.s>1.3||Math.abs(S.view.x)>w*.35||Math.abs(S.view.y)>h*.35;
 if(mm.hidden===out)mm.hidden=!out;if(!out)return;
 const{c,w:mw,h:mh}=fit(mm),s=Math.min(mw,mh)/2.35,cx=mw/2,cy=mh/2,{key:ck,cols}=colours();
 const key=[mw,mh,S.gen,S.proj,ck].join();
 if(!S.miniCache||S.miniCache.key!==key||moved>1e-3&&performance.now()-S.miniCache.t>400){
  const d=Math.min(devicePixelRatio||1,2),off=S.miniCache?.cv||document.createElement('canvas');off.width=Math.round(mw*d);off.height=Math.round(mh*d);const o=off.getContext('2d');o.setTransform(d,0,0,d,0,0);o.clearRect(0,0,mw,mh);
  const P=S.pos,step=Math.max(1,Math.floor(P.length/12000));for(let i=0;i<P.length;i+=step){o.fillStyle=cols[i];o.fillRect(cx+P[i].x*s-.75,cy+P[i].y*s-.75,1.5,1.5);}
  S.miniCache={key,cv:off,t:performance.now()};}
 c.clearRect(0,0,mw,mh);c.drawImage(S.miniCache.cv,0,0,mw,mh);
 const x0=(-w/2-S.view.x)/V.s,x1=(w/2-S.view.x)/V.s,y0=(-h/2-S.view.y)/V.s,y1=(h/2-S.view.y)/V.s;
 c.strokeStyle='#ffd183';c.lineWidth=1.2;c.strokeRect(cx+x0*s,cy+y0*s,(x1-x0)*s,(y1-y0)*s);
 S.miniGeom={s,cx,cy};
}

/* saved settings (per browser) */
const PREF_KEY='udfe.settings.v1';
function savePrefs(){clearTimeout(savePrefs.t);savePrefs.t=setTimeout(()=>{try{localStorage.setItem(PREF_KEY,JSON.stringify({vsize:S.vsize,ealpha:S.ealpha,labels:S.labels,renderer:S.renderer,fx:S.fx,emode:S.emode,sizeBy:S.sizeBy,focusK:S.focusK,lopt:S.lopt,lcolor:S.lcolor,sigEdge:S.sigEdge,sigNode:S.sigNode,sigLabels:S.sigLabels,hulls:S.hulls,glyph:S.glyph,dim:{m:$('#dimm').value,s:$('#dims').value,touched:!!S.dimTouched}}));}catch{}},250);}
function loadPrefs(){
 let p=null;try{p=JSON.parse(localStorage.getItem(PREF_KEY)||'null');}catch{}if(!p||typeof p!=='object')return;
 const num=(v,lo,hi,d)=>Number.isFinite(+v)?Math.min(hi,Math.max(lo,+v)):d;
 S.vsize=num(p.vsize,.4,4,1);$('#vsize').value=S.vsize;$('#vsizeval').textContent=S.vsize.toFixed(1)+'×';
 S.ealpha=num(p.ealpha,0,3,1);$('#ealpha').value=S.ealpha;$('#ealphaval').textContent=Math.round(S.ealpha*100)+'%';
 if(['auto','on','off'].includes(p.labels)){S.labels=p.labels;$('#labels').value=p.labels;}
 if(['auto','webgl','canvas','sigma'].includes(p.renderer)){S.renderer=p.renderer;$('#renderer').value=p.renderer;}
 if(typeof p.fx==='boolean'&&!matchMedia('(prefers-reduced-motion: reduce)').matches){S.fx=p.fx;$('#fx').checked=p.fx;}
 if(['plain','direction','off'].includes(p.emode)){S.emode=p.emode;$('#emode').value=p.emode;}
 if(typeof p.sizeBy==='string')S.sizeBy=p.sizeBy;S.focusK=num(p.focusK,0,3,0);$('#focusk').value=String(S.focusK);
 if(p.lopt&&typeof p.lopt==='object')for(const k of Object.keys(S.lopt))if(p.lopt[k]!==undefined&&typeof p.lopt[k]!=='object')S.lopt[k]=p.lopt[k];
 if(p.lcolor==='graph'||p.lcolor==='distort'){S.lcolor=p.lcolor;$('#lcolor').value=p.lcolor;}
 for(const[q,[name]]of Object.entries(LOPT)){const inp=$(`#lctl [data-p="${q}"] input, #lctl [data-p="${q}"] select`);if(inp)inp.value=S.lopt[name];}
}

/* links that reopen this view: dataset, layout, colouring, edges, size and pinned vertex */
function viewLink(){
 const q=new URLSearchParams(),pre=S.meta.preset;
 if(pre&&(PRESETS[pre]||Datasets.all.some(d=>d.name===pre)))q.set('preset',pre);
 q.set('layout',S.proj);q.set('colour',$('#cmode').value);if(S.emode!=='plain')q.set('edges',S.emode);if(S.sizeBy!=='uniform')q.set('size',S.sizeBy);if(S.pin>=0)q.set('pin',String(S.pin));
 if($('#cmode').value.startsWith('dim:')||S.sizeBy.startsWith('dim:')||dimReady())q.set('dim',$('#dimm').value+':'+$('#dims').value);
 if(S.glyph.mode!=='off'){q.set('glyph',S.glyph.mode);if(!S.glyph.auto)q.set('gf',S.glyph.fields.join('|'));}
 return{url:location.href.split('#')[0]+'#'+encodeURIComponent(S.tab)+'?'+q.toString(),dataset:q.has('preset')};
}
function parseHash(){
 const h=location.hash.slice(1),i=h.indexOf('?'),tab=decodeURIComponent(i<0?h:h.slice(0,i)),q=new URLSearchParams(i<0?'':h.slice(i+1));
 return{tab:tab||'Graph',preset:q.get('preset'),layout:q.get('layout'),colour:q.get('colour'),edges:q.get('edges'),size:q.get('size'),pin:q.get('pin'),dim:q.get('dim'),glyph:q.get('glyph'),gf:q.get('gf')};
}
function applyLink(L){
 if(L.edges&&['plain','direction','off'].includes(L.edges)){S.emode=L.edges;$('#emode').value=L.edges;}
 if(L.dim){const[m,src]=L.dim.split(':');if(DIM_METHODS.some(d=>d[0]===m))$('#dimm').value=m;if(DIM_SRC.some(d=>d[0]===src))$('#dims').value=src;S.dimTouched=true;}
 if(L.glyph&&['star','rose','off'].includes(L.glyph)){S.glyph.mode=L.glyph;$('#glyphmode').value=L.glyph;if(L.gf){S.glyph.auto=false;S.glyph.fields=L.gf.split('|').filter(Boolean).slice(0,12);}else{S.glyph.auto=true;S.glyph.fields=[];}S.glyphAuto=null;renderGlyphFields();}
 if(L.colour&&[...$('#cmode').options].some(o=>o.value===L.colour)){$('#cmode').value=L.colour;S.colorCache=null;}
 if(L.size&&[...$('#sizeby').options].some(o=>o.value===L.size)){S.sizeBy=L.size;$('#sizeby').value=L.size;}
 if(L.pin!==null&&L.pin!==undefined){const p=+L.pin;if(Number.isInteger(p)&&p>=0&&p<S.g.vertices.length){S.pin=p;}}
 if(L.layout&&PROJECTIONS.some(p=>p.key===L.layout)){S.autoProj=false;selectProj(L.layout);}
}

/* errors anywhere become a visible, deduplicated notice instead of a silent console line */
{const seen=new Map();const report=m=>{m=String(m||'unknown error').replace(/^Uncaught (\w*Error: )?/,'');if(/ResizeObserver loop|GL Driver Message|Script error\.?$/.test(m))return;const t=Date.now();if(seen.get(m)>t-15000)return;seen.set(m,t);toast('Something went wrong: '+m.slice(0,160),'error');};
 addEventListener('error',e=>report(e.message||(e.error&&e.error.message)));addEventListener('unhandledrejection',e=>{const r=e.reason;if(r&&r.message==='stopped')return;report(r&&r.message||r);});}

/* wiring */
$('#sizeby').onchange=e=>{S.sizeBy=e.target.value;S.colorCache=null;savePrefs();};
$('#focusk').onchange=e=>{S.focusK=+e.target.value;S.colorCache=null;S.edgeCols=null;S.edgeLayer=null;if(S.focusK&&S.pin<0)toast('Click a vertex to focus around it');savePrefs();};
$('#selmode').onclick=e=>{S.selectMode=!S.selectMode;e.currentTarget.classList.toggle('on',S.selectMode);e.currentTarget.setAttribute('aria-pressed',String(S.selectMode));$('#gc').style.cursor=S.selectMode?'crosshair':'grab';};
$('#selclear').onclick=clearSel;$('#selgo').onclick=()=>show('Graph');
$('#copylink').onclick=()=>{const L=viewLink();copy(L.url,L.dataset?'Link to this view':'Link (the imported data itself is not part of a link)');};
for(const id of['#vsize','#ealpha','#labels','#renderer','#fx','#emode'])$(id).addEventListener('change',savePrefs);
$('#lctl').addEventListener('change',savePrefs);$('#lcolor').addEventListener('change',savePrefs);
{const mm=$('#mini');const go=e=>{const G=S.miniGeom;if(!G)return;const r=mm.getBoundingClientRect(),cv=$('#gc'),Vs=Math.min(cv.clientWidth,cv.clientHeight)*.45*S.view.s,qx=(e.clientX-r.left-G.cx)/G.s,qy=(e.clientY-r.top-G.cy)/G.s;S.view.x=-qx*Vs;S.view.y=-qy*Vs;};
 mm.addEventListener('pointerdown',e=>{e.stopPropagation();mm.setPointerCapture(e.pointerId);go(e);});mm.addEventListener('pointermove',e=>{if(mm.hasPointerCapture(e.pointerId))go(e);});}
loadPrefs();
