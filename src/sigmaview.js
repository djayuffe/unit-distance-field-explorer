/* ── Sigma.js renderer and graphology tools ──
   Renderer "Sigma.js" draws the graph with sigma v3 on a graphology graph: hover highlights a vertex's
   neighbourhood, vertices can be dragged, edges have tooltips, edges can be straight or curved, labels are
   placed by sigma. Our overlay (glyphs, selection rings, shortest path, pinned ring, tooltips) stays on top,
   mapped through sigma's camera. Graphology tools for every renderer: live ForceAtlas2 (web worker),
   ForceAtlas2 + noverlap as a layout, Louvain communities, betweenness centrality, shortest paths. */
const SIG={K:null};S.sigEdge='line';S.path=null;S.pathVer=0;S.pathPick=-1;S.fa2Run=null;S.comm=null;S.btw=null;
JOBNAME.comm='communities';JOBNAME.btw='betweenness';
SIZE_NAMES.betweenness='betweenness centrality';
const sigmaOn=()=>S.renderer==='sigma'&&typeof SigmaKit!=='undefined'&&!S.sigFailed&&!!S.g;
const lbl=i=>String(S.g.vertices[i].label??'v'+i);
const cssCache=new Map(),cssCtx=document.createElement('canvas').getContext('2d');
function sigCol(c,alpha){ // sigma parses hex and rgb(a); normalise any CSS colour (hsl, names) through a canvas
 const k=c+'|'+(alpha??'');let v=cssCache.get(k);if(v)return v;
 cssCtx.fillStyle='#000';cssCtx.fillStyle=c;v=cssCtx.fillStyle;
 if(alpha!==undefined&&alpha<1){if(v[0]==='#'){const r=parseInt(v.slice(1,3),16),g=parseInt(v.slice(3,5),16),b=parseInt(v.slice(5,7),16);v=`rgba(${r},${g},${b},${+alpha.toFixed(3)})`;}
  else v=v.replace(/rgba?\(([^)]+)\)/,(_,a)=>{const p=a.split(',').map(x=>x.trim());return`rgba(${p[0]},${p[1]},${p[2]},${+((p[3]?+p[3]:1)*alpha).toFixed(3)})`;});}
 if(cssCache.size>4000)cssCache.clear();cssCache.set(k,v);return v;
}

/* ── the sigma renderer ── */
function sigmaKill(){const K=SIG.K;if(!K)return;try{K.R.kill();}catch(e){}SIG.K=null;$('#sigbox').hidden=true;$('#gc').style.pointerEvents='';}
function drawHoverRing(ctx,d){ctx.beginPath();ctx.arc(d.x,d.y,d.size+3,0,Math.PI*2);ctx.strokeStyle='#d8fffb';ctx.lineWidth=2;ctx.stroke();}
function sigmaBuild(){
 sigmaKill();const box=$('#sigbox');box.hidden=false;
 const n=S.pos.length,E=S.g.edges,G=new GraphKit.Graph({type:'undirected',multi:true,allowSelfLoops:true});
 for(let i=0;i<n;i++)G.addNode(String(i),{x:S.pos[i].x,y:-S.pos[i].y,size:3,color:'#7fb4cc',label:lbl(i)});
 for(let k=0;k<E.length;k++)G.addEdgeWithKey('e'+k,String(E[k][0]),String(E[k][1]),{size:.6,color:'#33586b'});
 const K={gen:S.gen,G,n,m:E.length,lastView:{...S.view},hoverEdge:-1,drag:-1,dragMoved:false};
 let R;
 try{R=new SigmaKit.Sigma(G,box,{allowInvalidContainer:true,renderEdgeLabels:false,enableEdgeEvents:E.length<=50000,hideEdgesOnMove:E.length>30000,zIndex:true,
  labelColor:{color:'#dce9f2'},labelFont:'ui-monospace,Menlo,monospace',labelSize:11,labelWeight:'400',defaultEdgeType:S.sigEdge,
  edgeProgramClasses:{curve:SigmaKit.EdgeCurveProgram},defaultDrawNodeHover:drawHoverRing,
  nodeReducer:(k,d)=>nodeRed(K,+k,d),edgeReducer:(k,d)=>edgeRed(K,+k.slice(1),d)});}
 catch(e){box.hidden=true;S.sigFailed=true;toast('Sigma.js could not start ('+e.message+'): using the built-in renderer','error');return null;}
 K.R=R;SIG.K=K;$('#gc').style.pointerEvents='none';
 R.on('enterNode',({node})=>{if(K.drag<0)S.hover=+node;});
 R.on('leaveNode',()=>{if(K.drag<0)S.hover=-1;});
 R.on('clickNode',({node,event})=>{if(K.dragMoved)return;const i=+node,o=event&&event.original;
  if(o&&(o.ctrlKey||o.metaKey||o.shiftKey)){toggleSel(i);return;}
  if(pathTarget(i))return;S.pin=i===S.pin?-1:i;S.colorCache=null;S.edgeCols=null;});
 R.on('clickStage',()=>{if(!K.dragMoved){S.pin=-1;S.colorCache=null;S.edgeCols=null;}});
 if(K.m<=50000){R.on('enterEdge',({edge})=>{K.hoverEdge=+edge.slice(1);});R.on('leaveEdge',()=>{K.hoverEdge=-1;});}
 // drag a vertex: the layout keeps the new position; the camera bounding box is frozen meanwhile so the view does not rescale
 R.on('downNode',({node})=>{K.drag=+node;K.dragMoved=false;if(!R.getCustomBBox())R.setCustomBBox(R.getBBox());});
 R.on('moveBody',({event})=>{if(K.drag<0)return;const p=R.viewportToGraph(event),i=K.drag,q={x:p.x,y:-p.y};
  G.mergeNodeAttributes(String(i),{x:p.x,y:p.y});S.pos[i]=q;const L=S.layouts[S.proj];if(L&&L[i])L[i]={...q};K.dragMoved=true;S.glDirty=true;S.edgeLayer=null;
  event.preventSigmaDefault();if(event.original){event.original.preventDefault();event.original.stopPropagation();}});
 const up=()=>{if(K.drag>=0){K.drag=-1;setTimeout(()=>{K.dragMoved=false;},0);}};R.on('upNode',up);R.on('upStage',up);
 return K;
}
function nodeRed(K,i,d){
 if(S.path&&S.path.gen===S.gen&&S.path.set.has(i))return{...d,color:'#ffd183',zIndex:3,forceLabel:true,size:d.size*1.3};
 if(K.hovN){if(!K.hovN.has(i))return{...d,color:'#1e2a35',label:'',zIndex:0};return{...d,zIndex:2,forceLabel:true};}
 if(i===S.pin||i===K.drag)return{...d,highlighted:true,zIndex:2,forceLabel:true};
 return d;
}
function edgeRed(K,k,d){
 if(K.pathE&&K.pathE.has(k))return{...d,color:'#ffd183',size:2.4,zIndex:2};
 if(K.hovN){const e=S.g.edges[k];if(e[0]!==S.hover&&e[1]!==S.hover)return{...d,hidden:true};return{...d,color:'#bfe9ff',size:Math.max(d.size,1),zIndex:1};}
 if(k===K.hoverEdge)return{...d,color:'#ffffff',size:2,zIndex:2};
 return d;
}
function pathEdgeKeys(){
 const P=S.path;if(!P||P.gen!==S.gen)return null;const want=new Set();for(let k=1;k<P.nodes.length;k++){const a=P.nodes[k-1],b=P.nodes[k];want.add(a<b?a+'|'+b:b+'|'+a);}
 const out=new Set(),E=S.g.edges;for(let k=0;k<E.length&&out.size<want.size;k++){const a=E[k][0],b=E[k][1];if(want.has(a<b?a+'|'+b:b+'|'+a))out.add(k);}return out;
}
/* our camera controls (buttons, keys, focus) drive sigma's camera; sigma's own wheel and drag move it directly */
function camSync(K,w,h){
 const v=S.view,l=K.lastView;if(v.s===l.s&&v.x===l.x&&v.y===l.y)return;K.lastView={...v};const cam=K.R.getCamera();
 if(v.s===1&&v.x===0&&v.y===0){K.R.setCustomBBox(null);cam.animatedReset({duration:300});return;}
 const k=v.s/l.s,px=v.x-l.x*k,py=v.y-l.y*k;cam.setState({ratio:Math.max(1e-4,cam.getState().ratio/k)});
 const c=K.R.viewportToFramedGraph({x:w/2-px,y:h/2-py});cam.setState({x:c.x,y:c.y});
}
function sigmaView(w,h,moved,{cols,ckey,ecols,alpha,r,sz,szk}){
 let K=SIG.K;if(!K||K.gen!==S.gen){K=sigmaBuild();if(!K)return null;}
 const R=K.R,G=K.G,n=K.n,box=$('#sigbox');
 if(K.w!==box.clientWidth||K.h!==box.clientHeight){K.w=box.clientWidth;K.h=box.clientHeight;R.resize();}
 const pk=S.proj+'|'+!!S.fa2Run;
 if(moved>1e-7||K.pk!==pk||S.proj==='force'||S.fa2Run){if(K.pk!==pk&&K.drag<0)R.setCustomBBox(null);K.pk=pk;G.updateEachNodeAttributes((k,a)=>{const p=S.pos[+k];a.x=p.x;a.y=-p.y;return a;},{attributes:['x','y']});}
 if(K.ck!==ckey){K.ck=ckey;G.updateEachNodeAttributes((k,a)=>{a.color=sigCol(cols[+k]);return a;},{attributes:['color']});}
 const sk=szk+'|'+r;if(K.sk!==sk){K.sk=sk;G.updateEachNodeAttributes((k,a)=>{a.size=Math.max(1.2,r*(sz?sz[+k]:1));return a;},{attributes:['size']});}
 const ek=[S.gen,S.emode,focusKey(),alpha.toFixed(3)].join('|');
 if(K.ek!==ek){K.ek=ek;const hide=S.emode==='off',ea=Math.min(.9,alpha*1.6);G.updateEachEdgeAttributes((k,a)=>{const j=+k.slice(1);a.color=sigCol(ecols?ecols[j]:'#7fb4cc',ea);a.hidden=hide;return a;},{attributes:['color','hidden']});}
 const lk=S.labels+'|'+S.sigEdge;if(K.lk!==lk){K.lk=lk;R.setSetting('renderLabels',S.labels!=='off');R.setSetting('labelRenderedSizeThreshold',S.labels==='on'?0:8);R.setSetting('labelDensity',S.labels==='on'?1:.07);R.setSetting('defaultEdgeType',S.sigEdge);}
 const hk=[S.hover,S.pin,S.pathVer,K.hoverEdge,K.drag,S.gen].join();
 if(K.hk!==hk){K.hk=hk;K.hovN=S.hover>=0&&S.hover<n&&K.drag<0?new Set([S.hover,...S.adj[S.hover]]):null;K.pathE=pathEdgeKeys();R.refresh({skipIndexation:true});}
 camSync(K,w,h);
 const P0=R.graphToViewport({x:0,y:0}),P1=R.graphToViewport({x:1,y:0}),P2=R.graphToViewport({x:0,y:1}),ax=P1.x-P0.x,ay=P1.y-P0.y,bx=P2.x-P0.x,by=P2.y-P0.y,X=new Float32Array(n),Y=new Float32Array(n);
 for(let i=0;i<n;i++){const x=S.pos[i].x,y=-S.pos[i].y;X[i]=P0.x+x*ax+y*bx;Y[i]=P0.y+x*ay+y*by;}
 return{X,Y,s:Math.hypot(ax,ay),ox:P0.x,oy:P0.y,sigma:true,zoom:1/R.getCamera().ratio};
}
function sigmaEdgeTip(tip,X,Y,w,h){
 const K=SIG.K;if(!K||K.hoverEdge<0||K.hoverEdge>=S.g.edges.length)return false;const e=S.g.edges[K.hoverEdge],a=e[0],b=e[1];
 const len=Math.hypot(S.pos[a].x-S.pos[b].x,S.pos[a].y-S.pos[b].y),ex=S.F&&S.g.vertices[a].exact?'\nexact unit edge (‖u − v‖² = 1)':'';
 tip.style.display='block';tip.textContent=`${lbl(a)} — ${lbl(b)}\nedge ${I(K.hoverEdge)} · degrees ${I(S.adj[a].length)} and ${I(S.adj[b].length)}${e.length>2&&e[2]!==undefined?'\nweight '+e[2]:''}${ex}\nlength in this layout ${Charts.fmt(len)}`;
 const mx=(X[a]+X[b])/2,my=(Y[a]+Y[b])/2,tw=tip.offsetWidth,th=tip.offsetHeight;tip.style.left=Math.max(4,Math.min(w-tw-4,mx+12))+'px';tip.style.top=Math.max(4,Math.min(h-th-4,my+10))+'px';return true;
}
function sigmaFocus(i){const K=SIG.K;if(!K)return false;const d=K.R.getNodeDisplayData(String(i));if(!d)return false;const cam=K.R.getCamera();cam.animate({x:d.x,y:d.y,ratio:Math.min(cam.getState().ratio,.25)},{duration:450});K.lastView={...S.view};return true;}
function resetView(){S.view={s:1,x:0,y:0};const K=SIG.K;if(sigmaOn()&&K){K.lastView={...S.view};K.R.setCustomBBox(null);K.R.getCamera().animatedReset({duration:350});}}

/* ── live ForceAtlas2 (graphology worker), for every renderer ── */
function fa2Toggle(){
 if(S.fa2Run)return fa2Stop(true);
 if(!S.g||!S.g.edges.length)return toast('ForceAtlas2 needs a graph with edges','warn');
 const n=S.pos.length,G=GraphOps.toGraph(n,S.g.edges,S.pos.map(p=>({x:p.x*100,y:-p.y*100}))),settings=GraphKit.forceAtlas2.inferSettings(G);
 let L;try{L=new SigmaKit.FA2Layout(G,{settings});L.start();}catch(e){return toast('ForceAtlas2 could not start: '+e.message,'error');}
 delete S.layouts.fa2;S.proj='fa2';$('#proj').value='fa2';S.fa2Run={L,G,gen:S.gen,t0:performance.now(),buf:new Array(n)};
 $('#fa2live').textContent='■ ForceAtlas2';$('#fa2live').setAttribute('aria-pressed','true');
 toast(`ForceAtlas2 running${settings.barnesHutOptimize?' (Barnes–Hut)':''}: press the button again to keep the layout`);
}
function fa2Pull(){
 const F=S.fa2Run;if(F.gen!==S.gen||S.proj!=='fa2'){fa2Stop(false);return;}
 F.G.forEachNode((k,a)=>{F.buf[+k]={x:a.x,y:-a.y};});const p=Embed.normalize(F.buf);for(let i=0;i<p.length;i++)S.pos[i]=p[i];S.glDirty=true;S.edgeLayer=null;
}
function fa2Stop(keep){
 const F=S.fa2Run;if(!F)return;try{F.L.kill();}catch(e){}S.fa2Run=null;$('#fa2live').textContent='ForceAtlas2 ▶';$('#fa2live').setAttribute('aria-pressed','false');
 if(keep&&F.gen===S.gen){S.layouts.fa2=S.pos.map(p=>({x:p.x,y:p.y}));S.linfo.fa2={info:{input:'live ForceAtlas2 (graphology worker)',seconds:(performance.now()-F.t0)/1000},quality:Embed.quality(S.layouts.fa2,S.g.edges)};toast('ForceAtlas2 layout kept');}
}

/* ── Louvain communities and betweenness centrality (worker jobs) ── */
const commReady=()=>!!(S.comm&&S.g&&S.comm.gen===S.gen);
function computeComm(then){
 if(!S.g)return;const gen=S.gen;S.commPending=true;
 job('comm',{cmd:'communities',n:S.g.vertices.length,edges:S.g.edges,opt:{resolution:1}},d=>{
  if(gen!==S.gen)return;
  if(d.type==='done'){S.commPending=false;S.comm={gen,labels:d.labels,count:d.count,sizes:d.sizes,modularity:d.modularity,seconds:d.seconds};S.colorCache=null;S.glyphAuto=null;S.glyphCaches=null;
   toast(`Louvain: ${I(d.count)} communit${d.count===1?'y':'ies'}, modularity Q = ${d.modularity.toFixed(3)}`);if(then)then();}
  else if(d.type==='error'){S.commPending=false;toast('Communities: '+d.m,'error');}});
}
function commColours(){
 const n=S.g.vertices.length;if(!commReady()){if(!S.commPending)computeComm();S.legend={note:'Finding communities (Louvain)…'};return new Array(n).fill(NONE);}
 const C=S.comm,other='#5b6b78',items=[];for(let k=0;k<Math.min(8,C.count);k++)items.push([`C${k+1} (${I(C.sizes[k])})`,PAL[k]]);
 if(C.count>8){let rest=0;for(let k=8;k<C.count;k++)rest+=C.sizes[k];items.push([`${I(C.count-8)} smaller (${I(rest)})`,other]);}
 S.legend={cat:true,items,title:`Louvain communities: ${I(C.count)}, modularity Q = ${C.modularity.toFixed(3)}`};
 return Array.from(C.labels,c=>c<8?PAL[c]:other);
}
function btwGetter(){
 if(S.btw&&S.btw.gen===S.gen)return i=>S.btw.v[i];const n=S.g.vertices.length;
 if(n>8000){if(S.btwWarned!==S.gen){S.btwWarned=S.gen;toast('Betweenness centrality is limited to 8,000 vertices','warn');}return null;}
 if(!S.btwPending){const gen=S.gen;S.btwPending=true;job('btw',{cmd:'betweenness',n,edges:S.g.edges},d=>{if(gen!==S.gen)return;if(d.type==='done'){S.btwPending=false;S.btw={gen,v:d.values};S.sizeCache=null;S.colorCache=null;S.glyphAuto=null;S.glyphCaches=null;}else if(d.type==='error'){S.btwPending=false;toast('Betweenness: '+d.m,'error');}});}
 return null;
}

/* ── shortest path between two vertices (all renderers) ── */
function bfsPath(s,t){const n=S.adj.length,prev=new Int32Array(n).fill(-1);prev[s]=s;const q=[s];for(let h=0;h<q.length;h++){const u=q[h];if(u===t)break;for(const v of S.adj[u])if(prev[v]<0){prev[v]=u;q.push(v);}}
 if(prev[t]<0)return null;const p=[t];while(p[p.length-1]!==s)p.push(prev[p[p.length-1]]);return p.reverse();}
function pathStart(){if(!S.g)return;if(S.pin<0)return toast('Pin the start vertex first, then press p','warn');S.pathPick=S.pin;S.inspected=-2;toast(`Path from ${lbl(S.pin)}: click the target vertex`);}
function pathTarget(i){
 if(S.pathPick<0||i<0)return false;const s=S.pathPick;S.pathPick=-1;if(i===s)return false;const p=bfsPath(s,i);
 if(!p){toast('No path: the two vertices are in different components','warn');return true;}
 S.path={gen:S.gen,nodes:p,set:new Set(p),from:s,to:i};S.pathVer++;S.pin=i;S.colorCache=null;
 toast(`Shortest path ${lbl(s)} → ${lbl(i)}: ${p.length-1} edge${p.length===2?'':'s'} through ${I(p.length-2)} vert${p.length===3?'ex':'ices'}`);return true;
}
function pathClear(){if(!S.path&&S.pathPick<0)return false;S.path=null;S.pathPick=-1;S.pathVer++;S.inspected=-2;return true;}
function drawPath(c,X,Y,sigma){ // sigma draws the path's edges itself (straight or curved); the overlay adds the end rings
 const P=S.path;if(!P||P.gen!==S.gen)return;c.save();c.lineCap=c.lineJoin='round';c.strokeStyle='#ffd183';c.lineWidth=2.2;
 if(!sigma){c.beginPath();P.nodes.forEach((v,k)=>k?c.lineTo(X[v],Y[v]):c.moveTo(X[v],Y[v]));c.strokeStyle='rgba(255,209,131,.3)';c.lineWidth=8;c.stroke();c.strokeStyle='#ffd183';c.lineWidth=2.2;c.stroke();}
 for(const v of[P.from,P.to]){c.beginPath();c.arc(X[v],Y[v],8,0,7);c.stroke();}c.restore();
}
function pathButton(box,i){const b=el('button',S.pathPick===i?'Click the target vertex…':'Shortest path from here (p)',box);b.className='pathbtn';b.onclick=()=>{S.pin=i;pathStart();b.textContent='Click the target vertex…';};
 if(S.path&&S.path.gen===S.gen&&S.path.to===i){const c=el('button',`Clear path (${S.path.nodes.length-1} edges)`,box);c.className='pathbtn';c.onclick=()=>{pathClear();};}}

/* ── controls ── */
{
 const sel=$('#selmode'),old=sel.onclick;sel.onclick=e=>{if(sigmaOn())return toast('With Sigma.js, Ctrl- or Shift-click vertices, or select with a query; box selection is in the WebGL and 2D renderers');old&&old.call(sel,e);};
 $('#fa2live').onclick=fa2Toggle;
 $('#sigedge').onchange=e=>{S.sigEdge=e.target.value;savePrefs();};
 $('#fit').onclick=resetView;
 try{const p=JSON.parse(localStorage.getItem(PREF_KEY)||'null');if(p&&['line','curve'].includes(p.sigEdge)){S.sigEdge=p.sigEdge;$('#sigedge').value=p.sigEdge;}if(p&&p.renderer==='sigma'){S.renderer='sigma';$('#renderer').value='sigma';}}catch(e){}
 if(typeof SigmaKit==='undefined'){const o=$('#renderer').querySelector('option[value=sigma]');if(o)o.disabled=true;}
}
