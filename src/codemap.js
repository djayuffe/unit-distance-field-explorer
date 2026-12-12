/* ── code map: static function / call analysis of any JS sources ── */
const Code={files:{},fns:[],sel:null,nodes:[]};
function blank(src){ // replace comments, strings, template text and regex literals with spaces
 return src.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|`(?:\\.|[^`\\])*`|(?<=[=(,:;!&|?{}\n]\s*)\/(?![*\/])(?:\\.|\[(?:\\.|[^\]\\])*\]|[^\/\\\n])+\/[a-z]*/g,m=>m.replace(/[^\n]/g,' '));
}
function analyse(files){
 const fns=[],skip=new Set(['if','for','while','switch','catch','function','return','else']);
 for(const[file,src]of Object.entries(files)){
  const b=blank(src),re=/(?:\bfunction\s+([A-Za-z_$][\w$]*)\s*\()|(?:\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\([^()]*(?:\([^()]*\))?[^()]*\)|[A-Za-z_$][\w$]*)\s*=>)|(?:^[ \t]*(?:static\s+|async\s+)?([A-Za-z_$][\w$]*)\s*\([^()\n]*(?:\([^()\n]*\)[^()\n]*)*\)\s*\{)/gm;
  let m;while((m=re.exec(b))){
   const name=m[1]||m[2]||m[3];if(skip.has(name))continue;
   let i=m.index+m[0].length,depth=0,end=b.length;
   if(m[1]){let p=1;while(i<b.length&&p){if(b[i]==='(')p++;else if(b[i]===')')p--;i++;}i=b.indexOf('{',i);depth=1;i++;}
   else if(m[3])depth=1;else{while(/\s/.test(b[i]))i++;if(b[i]==='{'){depth=1;i++;}}
   const block=depth>0;
   for(;i<b.length;i++){const ch=b[i];if(ch==='{'||ch==='('||ch==='[')depth++;else if(ch==='}'||ch===')'||ch===']'){depth--;if(block&&depth===0){end=i+1;break;}if(depth<0){end=i;break;}}else if(!block&&depth===0&&(ch===';'||ch==='\n'||ch===',')){end=i;break;}}
   const start=m.index+(m[0].length-m[0].trimStart().length);
   fns.push({file,name,start,end,line:src.slice(0,start).split('\n').length,code:src.slice(start,end),body:b.slice(start+name.length,end),calls:new Set(),callers:new Set()});
  }
 }
 const by=Object.create(null);fns.forEach((f,i)=>(by[f.name]??=[]).push(i));
 fns.forEach((f,i)=>{for(const m of f.body.matchAll(/([A-Za-z_$][\w$]*)\s*\(/g)){const c=by[m[1]];if(!c)continue;const local=c.filter(j=>fns[j].file===f.file),t=(local.length?local:c)[0];if(t!==i){f.calls.add(t);fns[t].callers.add(i);}}});
 return fns;
}
const FEATURES=[
 ['Exact field arithmetic','zero one add sub mul div conjugate divExact evaluate format','Field lab'],
 ['Unit vectors from t','unitFromT generateDirections coupleDirections','Directions'],
 ['Unit-distance graph expansion','expandUnitGraph makeFieldVec addPt checkEdge','Graph'],
 ['Colouring','greedyColor canColor _cycleColoringMode _getDispColor','Analysis'],
 ['Graph invariants','computeDiameter computeClique computeClusteringCoeff computeOddGirth computeGirth estimateIndependence _computeComponents','Analysis'],
 ['Lovász estimate','lovaszTheta','Analysis'],
 ['Projections (original source; the page uses its own Embed engine)','spectralLayout mdsLayout pcaLayout normalizeLayout extraProjection manifold neighborEmbedding relax eigen','Layouts'],
 ['Force simulation','LiveForce step forceLayout','Graph'],
 ['GPU effects','init draw upload attributes begin finish','Directions'],
 ['Details panel / instruments','createDetails drawInstruments','Analysis'],
 ['Moser spindle','drawMoserSpindle','Graph']];
function drawCode(){
 const{c,w,h}=fit($('#cg'));if(!w)return;c.clearRect(0,0,w,h);const q=$('#fq').value.toLowerCase(),F=Code.fns;
 const order=F.map((_,i)=>i).sort((a,b)=>F[a].file.localeCompare(F[b].file)||F[a].line-F[b].line),files=[...new Set(order.map(i=>F[i].file))];
 const cx=w/2,cy=h/2,R=Math.max(40,Math.min(w,h)/2-80),gap=.03,unit=(2*Math.PI-gap*files.length)/Math.max(1,F.length);
 let a=-Math.PI/2,prev=null;Code.nodes=[];
 for(const i of order){if(F[i].file!==prev){if(prev!==null)a+=gap;prev=F[i].file;}Code.nodes[i]={x:cx+R*Math.cos(a),y:cy+R*Math.sin(a),a};a+=unit;}
 const sel=Code.sel,color=f=>`hsl(${files.indexOf(f)*137.5%360} 75% 66%)`;
 F.forEach((f,i)=>{for(const j of f.calls){const p=Code.nodes[i],r=Code.nodes[j],hot=sel===i||sel===j;c.strokeStyle=sel===i?'#79f4e8':sel===j?'#ffd183':color(f.file);c.globalAlpha=hot?1:sel===null?.28:.05;c.lineWidth=hot?1.6:.7;c.beginPath();c.moveTo(p.x,p.y);c.quadraticCurveTo(cx,cy,r.x,r.y);c.stroke();}});
 c.globalAlpha=1;c.font='9px ui-monospace,monospace';
 F.forEach((f,i)=>{const p=Code.nodes[i],match=q&&f.name.toLowerCase().includes(q),hot=sel===i||(sel!==null&&(F[sel].calls.has(i)||F[sel].callers.has(i)))||match;c.fillStyle=color(f.file);c.beginPath();c.arc(p.x,p.y,hot?5:2.5,0,7);c.fill();if(hot){c.save();c.translate(p.x,p.y);const flip=Math.cos(p.a)<0;c.rotate(flip?p.a+Math.PI:p.a);c.textAlign=flip?'right':'left';c.fillStyle='#dce9f2';c.fillText(f.name,flip?-8:8,3);c.restore();}});
 files.forEach((f,i)=>{c.fillStyle=color(f);c.textAlign='left';c.fillText(f+' ('+F.filter(x=>x.file===f).length+')',8,14+i*13);});
}
function pickFn(i){
 Code.sel=i;const f=Code.fns[i],names=s=>[...s].map(j=>Code.fns[j].name).join(', ')||'—';
 $('#ftitle').textContent=`${f.name} · ${f.file}:${f.line}`;$('#fsrc').textContent=`calls: ${names(f.calls)}\ncalled by: ${names(f.callers)}\n\n`+f.code.slice(0,12000);drawCode();
}
function codeTable(){
 const q=$('#fq').value.toLowerCase(),t=$('#ftab');t.replaceChildren();const h=el('tr',undefined,t);['function','module','in','out'].forEach(x=>el('th',x,h));
 Code.fns.forEach((f,i)=>{if(q&&!(f.name+f.file).toLowerCase().includes(q))return;const r=el('tr',undefined,t);r.style.cursor='pointer';[f.name,f.file+':'+f.line,f.callers.size,f.calls.size].forEach(x=>el('td',x,r));r.onclick=()=>pickFn(i);});
}
function loadCode(files){
 Code.files=files;Code.fns=analyse(files);Code.sel=null;$('#codesum').textContent=`${Object.keys(files).length} modules · ${Code.fns.length} functions · ${Code.fns.reduce((s,f)=>s+f.calls.size,0)} call links (static, name-based)`;
 codeTable();const t=$('#feat');t.replaceChildren();
 for(const[title,names,tab]of FEATURES){const hits=names.split(' ').map(n=>Code.fns.findIndex(f=>f.name===n)).filter(i=>i>=0);if(!hits.length)continue;const r=el('tr',undefined,t);el('td',title,r);const d=el('td',undefined,r);for(const i of hits){const b=el('button',Code.fns[i].name,d);b.onclick=()=>pickFn(i);}const g=el('td',undefined,r);el('button','Open '+tab,g).onclick=()=>show(tab);}
}
$('#cg').onclick=e=>{const r=e.target.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;let best=null,d=100;Code.nodes.forEach((p,i)=>{const dd=(p.x-x)**2+(p.y-y)**2;if(dd<d){d=dd;best=i;}});if(best!==null)pickFn(best);else{Code.sel=null;drawCode();}};
$('#fq').oninput=()=>{codeTable();drawCode();};
$('#codefiles').onchange=async e=>{const o={};for(const f of e.target.files)o[f.name]=await f.text();if(Object.keys(o).length){loadCode(o);drawCode();}};
loadCode(JSON.parse($('#srcdata').textContent));
{const L=parseHash(),ok=L.preset&&(PRESETS[L.preset]||Datasets.all.some(d=>d.name===L.preset));if(L.layout||L.colour||L.edges||L.size||L.pin)S.pendingLink=L;show(L.tab);applyPreset(ok?L.preset:Object.keys(PRESETS)[0]);}requestAnimationFrame(loop);
