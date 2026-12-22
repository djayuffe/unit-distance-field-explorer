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
  labelColor:{color:'#dce9f2'},labelFont:'ui-monospace,Menlo,monospace',labelSize:11,labelWeight:'400',defaultEdgeType:S.sigEdge,defaultNodeType:S.sigNode==='border'?'border':'circle',
  edgeLabelFont:'ui-monospace,Menlo,monospace',edgeLabelSize:9,edgeLabelColor:{color:'#94a3b8'},minCameraRatio:.01,maxCameraRatio:20,
  nodeProgramClasses:{border:SigmaKit.createNodeBorderProgram({borders:[{size:{value:.2},color:{attribute:'borderColor',defaultValue:'#04090f'}},{size:{fill:true},color:{attribute:'color'}}]})},
  edgeProgramClasses:{curve:SigmaKit.EdgeCurveProgram,arrow:SigmaKit.EdgeArrowProgram,curvedArrow:SigmaKit.EdgeCurvedArrowProgram},defaultDrawNodeHover:drawHoverRing,
  nodeReducer:(k,d)=>nodeRed(K,+k,d),edgeReducer:(k,d)=>edgeRed(K,+k.slice(1),d)});}
 catch(e){box.hidden=true;S.sigFailed=true;toast('Sigma.js could not start ('+e.message+'): using the built-in renderer','error');return null;}
 K.R=R;SIG.K=K;$('#gc').style.pointerEvents='none';
 R.on('enterNode',({node})=>{if(K.drag<0)S.hover=+node;});
 R.on('leaveNode',()=>{if(K.drag<0)S.hover=-1;});
 R.on('clickNode',({node,event})=>{if(K.dragMoved)return;const i=+node,o=event&&event.original;
  if(o&&(o.ctrlKey||o.metaKey||o.shiftKey)){toggleSel(i);return;}
  if(pathTarget(i))return;S.pin=i===S.pin?-1:i;S.colorCache=null;S.edgeCols=null;});
 R.on('clickStage',()=>{if(!K.dragMoved){S.pin=-1;S.colorCache=null;S.edgeCols=null;}hideCtx();});
 const rc=f=>e=>{const o=e.event&&e.event.original;if(o){o.preventDefault();f(e,o.clientX,o.clientY);}};
 R.on('rightClickNode',rc((e,x,y)=>openCtx(+e.node,-1,x,y)));R.on('rightClickEdge',rc((e,x,y)=>openCtx(-1,+e.edge.slice(1),x,y)));R.on('rightClickStage',rc((e,x,y)=>openCtx(-1,-1,x,y)));
 box.oncontextmenu=e=>e.preventDefault();
 if(K.m<=50000){R.on('enterEdge',({edge})=>{K.hoverEdge=+edge.slice(1);});R.on('leaveEdge',()=>{K.hoverEdge=-1;});}
 // drag a vertex: the layout keeps the new position; the camera bounding box is frozen meanwhile so the view does not rescale
 R.on('downNode',({node,event})=>{const o=event&&event.original;if(o&&o.button>0)return;K.drag=+node;K.dragMoved=false;if(!R.getCustomBBox())R.setCustomBBox(R.getBBox());});
 R.on('moveBody',({event})=>{if(K.drag<0)return;const p=R.viewportToGraph(event),i=K.drag,q={x:p.x,y:-p.y};
  G.mergeNodeAttributes(String(i),{x:p.x,y:p.y});S.pos[i]=q;fa2Hold(i,q,true);const L=S.layouts[S.proj];if(L&&L[i])L[i]={...q};K.dragMoved=true;S.glDirty=true;S.edgeLayer=null;
  event.preventSigmaDefault();if(event.original){event.original.preventDefault();event.original.stopPropagation();}});
 const up=()=>{if(K.drag>=0){fa2Hold(K.drag,null,false);K.drag=-1;setTimeout(()=>{K.dragMoved=false;},0);}};R.on('upNode',up);R.on('upStage',up);
 return K;
}
function nodeRed(K,i,d){
 if(S.path&&S.path.gen===S.gen&&S.path.set.has(i))return{...d,color:'#ffd183',zIndex:3,forceLabel:true,size:d.size*1.3};
 if(K.hovN){if(!K.hovN.has(i))return{...d,color:'#1e2a35',label:'',zIndex:0};return{...d,zIndex:2,forceLabel:true};}
 const bc=S.sel.has(i)?'#ffffff':S.fixed.has(i)?'#ffd183':i===S.pin?'#d8fffb':null;
 if(i===S.pin||i===K.drag)return{...d,highlighted:true,zIndex:2,forceLabel:true,...(bc?{borderColor:bc}:{})};
 return bc?{...d,borderColor:bc,zIndex:1}:d;
}
function edgeRed(K,k,d){
 if(K.elab)d={...d,label:K.elab[k]};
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
 const lk=S.labels+'|'+S.sigEdge+'|'+S.sigNode;if(K.lk!==lk){K.lk=lk;R.setSetting('renderLabels',S.labels!=='off');R.setSetting('labelRenderedSizeThreshold',S.labels==='on'?0:8);R.setSetting('labelDensity',S.labels==='on'?1:.07);R.setSetting('defaultEdgeType',S.sigEdge);R.setSetting('defaultNodeType',S.sigNode==='border'?'border':'circle');}
 const elk=S.sigLabels+'|'+(S.sigLabels==='length'?S.proj+'|'+S.gen+'|'+(S.fixVer||0):'');if(K.elk!==elk&&!(S.sigLabels==='length'&&moved>=1e-6)){K.elk=elk;const on=S.sigLabels!=='off'&&K.m<=5000;if(S.sigLabels!=='off'&&K.m>5000&&!K.elWarn){K.elWarn=1;toast('Edge labels are limited to 5,000 edges','warn');}
  K.elab=on?S.g.edges.map(e=>S.sigLabels==='weight'?(e[2]!==undefined?String(e[2]):''):Charts.fmt(Math.hypot(S.pos[e[0]].x-S.pos[e[1]].x,S.pos[e[0]].y-S.pos[e[1]].y))):null;R.setSetting('renderEdgeLabels',on);K.hk=null;}
 const hk=[S.hover,S.pin,S.pathVer,K.hoverEdge,K.drag,S.gen,S.selVer,S.fixVer||0].join();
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
 const F={G,settings,gen:S.gen,t0:performance.now(),buf:new Array(n),pins:new Map(),hold:null};
 F.pin=(k,a)=>{const p=F.pins.get(+k);if(p){a.x=p.x;a.y=p.y;}return a;};
 try{fa2Spawn(F);}catch(e){return toast('ForceAtlas2 could not start: '+e.message,'error');}
 delete S.layouts.fa2;S.proj='fa2';$('#proj').value='fa2';S.fa2Run=F;
 $('#fa2live').textContent='■ ForceAtlas2';$('#fa2live').setAttribute('aria-pressed','true');
 toast(`ForceAtlas2 running${settings.barnesHutOptimize?' (Barnes–Hut)':''}: press the button again to keep the layout`);
}
function fa2Pull(){
 const F=S.fa2Run;if(F.gen!==S.gen||S.proj!=='fa2'){fa2Stop(false);return;}
 let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;F.G.forEachNode((k,a)=>{const x=a.x,y=-a.y;F.buf[+k]={x,y};if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;});
 const sc=2/Math.max(x1-x0,y1-y0,1e-9),cx=(x0+x1)/2,cy=(y0+y1)/2;F.tr={sc,cx,cy};const hold=F.hold;
 for(let i=0;i<F.buf.length;i++){if(hold&&hold.i===i)continue;S.pos[i]={x:(F.buf[i].x-cx)*sc,y:(F.buf[i].y-cy)*sc};}S.glDirty=true;S.edgeLayer=null;
}
function fa2Hold(i,q,on){ // dragging during live ForceAtlas2: pin the vertex where the pointer is; on release it stays pinned only if fixed
 const F=S.fa2Run;if(!F||!F.tr)return;
 if(on){F.hold={i};const p={x:q.x/F.tr.sc+F.tr.cx,y:-(q.y/F.tr.sc+F.tr.cy)};F.pins.set(i,p);F.G.mergeNodeAttributes(String(i),p);}else{F.hold=null;if(!S.fixed.has(i))F.pins.delete(i);}
}
/* fixed vertices are flagged for the solver, which reads the flags once per worker, and pinned on every update; a change to the fixed set respawns the worker from the current positions */
function fa2Spawn(F){
 const G=F.G;G.updateEachNodeAttributes((k,a)=>{a.fixed=S.fixed.has(+k);return a;},{attributes:['fixed']});
 const h=F.hold&&F.pins.get(F.hold.i);F.pins=new Map();for(const i of S.fixed){const k=String(i);if(G.hasNode(k))F.pins.set(i,{x:G.getNodeAttribute(k,'x'),y:G.getNodeAttribute(k,'y')});}if(h)F.pins.set(F.hold.i,h);
 F.L=new SigmaKit.FA2Layout(G,{settings:F.settings,outputReducer:F.pin});F.L.start();
}
function fa2Refix(){const F=S.fa2Run;if(!F)return;try{F.L.kill();}catch(e){}try{fa2Spawn(F);}catch(e){toast('ForceAtlas2 stopped: '+e.message,'error');S.fa2Run=null;}}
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
 drawFixed(c,X,Y);const P=S.path;if(!P||P.gen!==S.gen)return;c.save();c.lineCap=c.lineJoin='round';c.strokeStyle='#ffd183';c.lineWidth=2.2;
 if(!sigma){c.beginPath();P.nodes.forEach((v,k)=>k?c.lineTo(X[v],Y[v]):c.moveTo(X[v],Y[v]));c.strokeStyle='rgba(255,209,131,.3)';c.lineWidth=8;c.stroke();c.strokeStyle='#ffd183';c.lineWidth=2.2;c.stroke();}
 for(const v of[P.from,P.to]){c.beginPath();c.arc(X[v],Y[v],8,0,7);c.stroke();}c.restore();
}
function drawFixed(c,X,Y){if(!S.fixed.size)return;c.save();c.strokeStyle='#ffd183';c.lineWidth=1.5;for(const i of S.fixed){if(i>=X.length)continue;const x=X[i],y=Y[i]-9;c.beginPath();c.moveTo(x,y-4);c.lineTo(x+3.5,y);c.lineTo(x,y+4);c.lineTo(x-3.5,y);c.closePath();c.stroke();}c.restore();}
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

/* ── more of the network mapper's sigma usage, for the Graph view ──
   Context menus on vertices, edges and the background; zoom to a vertex, an edge or the selection; isolate or hide
   k-hop neighbourhoods and groups; fixed positions that live ForceAtlas2 respects; noverlap on demand; group
   outlines drawn under the graph; group-circle layout; in Sigma: bordered vertices, arrows, curved arrows and edge
   labels, camera limits. */
S.fixed=new Set();S.hulls='off';S.sigNode='flat';S.sigLabels='off';
function kHop(i,k){const seen=new Set([i]);let fr=[i];for(let d=0;d<k;d++){const nx=[];for(const u of fr)for(const v of S.adj[u])if(!seen.has(v)){seen.add(v);nx.push(v);}fr=nx;}return seen;}
function subgraph(ids,title){
 ids=[...ids].sort((a,b)=>a-b);if(!ids.length)return toast('Nothing would be left','warn');const map=new Map(ids.map((v,k)=>[v,k])),E=[];
 for(const[a,b]of S.g.edges){const x=map.get(a),y=map.get(b);if(x!==undefined&&y!==undefined)E.push([x,y]);}
 S.sel=new Set();showGraph({vertices:ids.map(i=>({...S.g.vertices[i]})),edges:E,info:{...(S.g.info||{})}},{title,abstract:S.abstract,F:S.F,attrFields:S.meta.attrFields,groupField:S.meta.groupField,dirs:S.dirs});
}
function isolateHop(i,k){subgraph(kHop(i,k),`${lbl(i)} · ${k}-hop neighbourhood`);}
function hideSet(set,what){const keep=[];for(let i=0;i<S.g.vertices.length;i++)if(!set.has(i))keep.push(i);subgraph(keep,`${S.meta.title||'graph'} without ${what}`);toast(`Hid ${what}: ◀ Back shows it again`);}
function groupOf(i){const gf=S.meta.groupField,v=S.g.vertices[i];if(gf&&v.group!==undefined&&v.group!==null)return[gf,String(v.group)];if(commReady())return['community','C'+(S.comm.labels[i]+1)];return null;}
/* zoom so that a set of vertices fills the view */
function fitSet(ids,pad=1.3){
 ids=[...ids];if(!ids.length||!S.g)return;const K=SIG.K;
 if(sigmaOn()&&K){let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;for(const i of ids){const d=K.R.getNodeDisplayData(String(i));if(!d)continue;x0=Math.min(x0,d.x);x1=Math.max(x1,d.x);y0=Math.min(y0,d.y);y1=Math.max(y1,d.y);}
  if(x0===Infinity)return;K.R.getCamera().animate({x:(x0+x1)/2,y:(y0+y1)/2,ratio:Math.max(.02,Math.max(x1-x0,y1-y0)*pad||.1)},{duration:450});return;}
 const cv=$('#gc'),w=cv.clientWidth,h=cv.clientHeight;let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;for(const i of ids){const p=S.pos[i];x0=Math.min(x0,p.x);x1=Math.max(x1,p.x);y0=Math.min(y0,p.y);y1=Math.max(y1,p.y);}
 const base=Math.min(w,h)*.45,span=Math.max((x1-x0)*base/w,(y1-y0)*base/h)*pad||.05,s=Math.min(60,Math.max(.2,1/span/1.1));S.view={s,x:-(x0+x1)/2*base*s,y:-(y0+y1)/2*base*s};
}
/* noverlap on the current layout: vertex radius in layout units from the current zoom */
function untangle(){
 if(!S.g)return;const n=S.pos.length;if(n>20000)return toast('Untangle is limited to 20,000 vertices','warn');if(S.fa2Run)fa2Stop(true);
 const K=SIG.K,P0=sigmaOn()&&K?K.R.graphToViewport({x:0,y:0}):null,P1=P0&&K.R.graphToViewport({x:1,y:0});
 const cv=$('#gc'),scale=P0?Math.hypot(P1.x-P0.x,P1.y-P0.y):Math.min(cv.clientWidth,cv.clientHeight)*.45*S.view.s,r=vRadius(n)/scale,sz=vertexSizes(),G=GraphOps.toGraph(n,[],S.pos);
 G.forEachNode(k=>G.setNodeAttribute(k,'size',r*(sz?sz[+k]:1)*1.15));GraphKit.noverlap.assign(G,{maxIterations:150,settings:{margin:r*.5,ratio:1}});
 let moved=0;G.forEachNode((k,a)=>{const i=+k;moved+=Math.hypot(a.x-S.pos[i].x,a.y-S.pos[i].y);S.pos[i]={x:a.x,y:a.y};});
 if(S.layouts[S.proj]&&S.proj!=='force')S.layouts[S.proj]=S.pos.map(p=>({...p}));S.glDirty=true;S.edgeLayer=null;
 toast(`Untangled: vertices moved ${Charts.fmt(moved/n*scale)} px on average`);
}
function toggleFixed(i){if(S.fixed.has(i))S.fixed.delete(i);else S.fixed.add(i);fa2Refix();S.fixVer=(S.fixVer||0)+1;}
function unfixAll(){S.fixed.clear();fa2Refix();S.fixVer=(S.fixVer||0)+1;toast('All positions released');}

/* ── context menus ── */
function showCtx(items,cx,cy){
 $('#tip').style.display='none';S.hover=-1;
 const m=$('#ctx'),st=$('.stage').getBoundingClientRect();m.replaceChildren();
 for(const it of items){if(it==='-'){el('hr',undefined,m);continue;}if(it.h){el('div',it.h,m).className='ctx-h';continue;}
  const b=el('button',it.label,m);b.type='button';b.setAttribute('role','menuitem');if(it.disabled)b.disabled=true;b.onclick=()=>{hideCtx();it.fn();};}
 m.hidden=false;const w=m.offsetWidth,h=m.offsetHeight;m.style.left=Math.max(4,Math.min(st.width-w-4,cx-st.left))+'px';m.style.top=Math.max(4,Math.min(st.height-h-4,cy-st.top))+'px';
 const f=m.querySelector('button:not(:disabled)');if(f)f.focus();
}
function hideCtx(){$('#ctx').hidden=true;}
function nodeCtx(i,cx,cy){
 const g=groupOf(i),fixed=S.fixed.has(i),v=S.g.vertices[i];
 showCtx([{h:`${lbl(i)} · degree ${I(S.adj[i].length)}`},
  {label:'Pin and show details',fn:()=>{S.pin=i;S.colorCache=null;S.edgeCols=null;}},
  {label:'Zoom to vertex',fn:()=>{S.pin=i;sigmaOn()&&SIG.K?sigmaFocus(i):focusVertex(i);}},
  {label:'Zoom to its neighbourhood',fn:()=>fitSet(kHop(i,1))},
  {label:'Select 1-hop neighbourhood',fn:()=>{S.sel=kHop(i,1);selChanged();}},
  {label:'Select 2-hop neighbourhood',fn:()=>{S.sel=kHop(i,2);selChanged();}},
  {label:'Isolate 1-hop neighbourhood',fn:()=>isolateHop(i,1)},
  {label:'Isolate 2-hop neighbourhood',fn:()=>isolateHop(i,2)},
  '-',
  {label:'Shortest path from here',fn:()=>{S.pin=i;pathStart();}},
  {label:S.pin>=0&&S.pin!==i?`Shortest path from ${lbl(S.pin)} to here`:'Shortest path to here (pin a start first)',disabled:!(S.pin>=0&&S.pin!==i),fn:()=>{S.pathPick=S.pin;pathTarget(i);}},
  {label:fixed?'Release position':'Fix position (ForceAtlas2 keeps it)',fn:()=>toggleFixed(i)},
  '-',
  {label:'Hide vertex',fn:()=>hideSet(new Set([i]),lbl(i))},
  ...(g?[{label:`Hide ${g[0]} “${g[1]}”`,fn:()=>{const s=new Set();for(let k=0;k<S.g.vertices.length;k++){const h=groupOf(k);if(h&&h[1]===g[1])s.add(k);}hideSet(s,`${g[0]} ${g[1]}`);}},
   {label:`Select ${g[0]} “${g[1]}”`,fn:()=>{const s=new Set();for(let k=0;k<S.g.vertices.length;k++){const h=groupOf(k);if(h&&h[1]===g[1])s.add(k);}S.sel=s;selChanged();}}]:[]),
  '-',
  {label:'Copy label',fn:()=>copy(lbl(i),'label')},
  {label:'Copy as JSON',fn:()=>copy(JSON.stringify({index:i,label:v.label??null,group:v.group??null,degree:S.adj[i].length,x:S.pos[i].x,y:-S.pos[i].y,...(v.exact?{exact:v.exact}:{}),...(v.attrs||{})},null,2),'vertex JSON')}],cx,cy);
}
function edgeCtx(k,cx,cy){
 const[a,b]=S.g.edges[k];
 showCtx([{h:`${lbl(a)} ↔ ${lbl(b)}`},
  {label:'Zoom to edge',fn:()=>fitSet([a,b],2.5)},
  {label:'Select both ends',fn:()=>{S.sel=new Set([a,b]);selChanged();}},
  {label:`Pin ${lbl(a)}`,fn:()=>{S.pin=a;}},{label:`Pin ${lbl(b)}`,fn:()=>{S.pin=b;}},
  {label:'Copy as JSON',fn:()=>copy(JSON.stringify({edge:k,source:lbl(a),target:lbl(b),weight:S.g.edges[k][2]??null},null,2),'edge JSON')}],cx,cy);
}
function stageCtx(cx,cy){
 showCtx([{h:S.meta.title||'Graph'},
  {label:'Fit view',fn:resetView},
  {label:`Zoom to selection (${I(S.sel.size)})`,disabled:!S.sel.size,fn:()=>fitSet(S.sel)},
  {label:S.fa2Run?'Stop live ForceAtlas2 and keep it':'Start live ForceAtlas2',fn:fa2Toggle},
  {label:'Untangle overlaps (noverlap)',fn:untangle},
  {label:`Release fixed positions (${I(S.fixed.size)})`,disabled:!S.fixed.size,fn:unfixAll},
  {label:S.hulls==='on'?'Hide group outlines':'Show group outlines',fn:()=>{S.hulls=S.hulls==='on'?'off':'on';$('#hulls').value=S.hulls;savePrefs();}},
  '-',
  {label:'Clear selection and path',fn:()=>{clearSel();pathClear();}},
  {label:'◀ Back to the previous graph',disabled:$('#back').disabled,fn:()=>$('#back').click()},
  {label:'Copy view link',fn:()=>$('#copylink').click()}],cx,cy);
}
function openCtx(i,k,cx,cy){if(i>=0)nodeCtx(i,cx,cy);else if(k>=0)edgeCtx(k,cx,cy);else stageCtx(cx,cy);}
document.addEventListener('pointerdown',e=>{const m=$('#ctx');if(!m.hidden&&!m.contains(e.target))hideCtx();},true);
$('#ctx').addEventListener('keydown',e=>{const bs=[...$('#ctx').querySelectorAll('button:not(:disabled)')],j=bs.indexOf(document.activeElement);
 if(e.key==='Escape'){e.preventDefault();e.stopPropagation();hideCtx();}else if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const d=e.key==='ArrowDown'?1:-1;bs[(j+d+bs.length)%bs.length].focus();}});

/* ── group outlines under the graph (all renderers): the categorical colour groups, as padded convex hulls ── */
function hull(idx){
 const P=idx.map(i=>[S.pos[i].x,S.pos[i].y,i]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]);if(P.length<3)return P.map(p=>p[2]);
 const cr=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]),lo=[],up=[];
 for(const p of P){while(lo.length>1&&cr(lo[lo.length-2],lo[lo.length-1],p)<=0)lo.pop();lo.push(p);}
 for(let k=P.length-1;k>=0;k--){const p=P[k];while(up.length>1&&cr(up[up.length-2],up[up.length-1],p)<=0)up.pop();up.push(p);}
 return lo.slice(0,-1).concat(up.slice(0,-1)).map(p=>p[2]);
}
const scratch=document.createElement('canvas');
function drawUnder(X,Y,w,h,cols,moved){
 const cv=$('#gu'),{c}=fit(cv);c.clearRect(0,0,w,h);const L=S.legend;if(S.hulls!=='on'||!S.g||!L||!L.cat)return;
 const key=[S.gen,S.proj,S.colorCache&&S.colorCache.key].join('|');S.hullTick=(S.hullTick||0)+1;
 if(!S.hullC||S.hullC.key!==key||moved>1e-5||(S.fa2Run&&S.hullTick%6===0)||(SIG.K&&SIG.K.drag>=0)){
  const name=new Map(L.items.map(([k,col])=>[col,k])),by=new Map();cols.forEach((col,i)=>{if(name.has(col)){let a=by.get(col);if(!a)by.set(col,a=[]);a.push(i);}});
  S.hullC={key,groups:[...by].filter(([,a])=>a.length).slice(0,24).map(([col,a])=>({col,label:name.get(col),idx:hull(a),n:a.length}))};
 }
 const r=vRadius(X.length)+7;scratch.width=cv.width;scratch.height=cv.height;const sc=scratch.getContext('2d'),d=cv.width/Math.max(1,w);sc.setTransform(d,0,0,d,0,0);
 c.save();c.font='600 11px ui-monospace,Menlo,monospace';c.textBaseline='bottom';
 for(const g of S.hullC.groups){
  const pts=g.idx.map(i=>[X[i],Y[i]]);if(!pts.some(([x,y])=>x>-r&&y>-r&&x<w+r&&y<h+r))continue;
  sc.clearRect(0,0,w,h);sc.beginPath();pts.forEach(([x,y],k)=>k?sc.lineTo(x,y):sc.moveTo(x,y));sc.closePath();sc.fillStyle=sc.strokeStyle=g.col;sc.lineJoin=sc.lineCap='round';sc.lineWidth=2*r;sc.stroke();sc.fill();
  c.setTransform(1,0,0,1,0,0);c.globalAlpha=.11;c.drawImage(scratch,0,0);c.globalAlpha=1;c.setTransform(d,0,0,d,0,0);
  let top=pts[0];for(const p of pts)if(p[1]<top[1])top=p;const t=`${g.label}`;
  c.lineWidth=3;c.strokeStyle='#070e18';c.strokeText(t,top[0]-c.measureText(t).width/2,top[1]-r+2);c.fillStyle=g.col;c.fillText(t,top[0]-c.measureText(t).width/2,top[1]-r+2);
 }
 c.restore();
}

/* ── group-circle layout: each colour group on its own disc, discs packed by size ── */
function groupLayout(){
 const n=S.pos.length,{cols}=colours(),by=new Map();for(let i=0;i<n;i++){let a=by.get(cols[i]);if(!a)by.set(cols[i],a=[]);a.push(i);}
 const groups=[...by.values()].sort((a,b)=>b.length-a.length),discs=[],pos=new Array(n),ga=Math.PI*(3-Math.sqrt(5));
 for(const g of groups){const R=Math.sqrt(g.length)*.6+.4;let x=0,y=0;
  for(let t=0;;t++){const rr=t?Math.sqrt(t)*1.1:0;x=rr*Math.cos(t*ga);y=rr*Math.sin(t*ga);if(discs.every(d=>Math.hypot(d.x-x,d.y-y)>=d.R+R+.35))break;}
  discs.push({x,y,R});
  g.sort((a,b)=>S.adj[b].length-S.adj[a].length).forEach((v,k)=>{const rr=(R-.25)*Math.sqrt((k+.5)/g.length);pos[v]={x:x+rr*Math.cos(k*ga),y:y+rr*Math.sin(k*ga)};});}
 return Embed.normalize(pos);
}

{
 $('#hulls').onchange=e=>{S.hulls=e.target.value;savePrefs();};
 $('#signode').onchange=e=>{S.sigNode=e.target.value;savePrefs();};
 $('#siglabels').onchange=e=>{S.sigLabels=e.target.value;if(SIG.K)SIG.K.elk='';savePrefs();};
 try{const p=JSON.parse(localStorage.getItem(PREF_KEY)||'null');if(p){if(['off','on'].includes(p.hulls)){S.hulls=p.hulls;$('#hulls').value=p.hulls;}if(['flat','border'].includes(p.sigNode)){S.sigNode=p.sigNode;$('#signode').value=p.sigNode;}if(['off','weight','length'].includes(p.sigLabels)){S.sigLabels=p.sigLabels;$('#siglabels').value=p.sigLabels;}if(['line','curve','arrow','curvedArrow'].includes(p.sigEdge)){S.sigEdge=p.sigEdge;$('#sigedge').value=p.sigEdge;}}}catch(e){}
}

function graphToolsReset(){if(S.fa2Run&&S.fa2Run.gen!==S.gen)fa2Stop(false);S.fixed=new Set();S.fixVer=(S.fixVer||0)+1;S.hullC=null;hideCtx();}
new MutationObserver(()=>{const p=$('#pdesc');p.title=p.textContent;}).observe($('#pdesc'),{childList:true,characterData:true,subtree:true}); // the layout note truncates instead of wrapping the toolbar
