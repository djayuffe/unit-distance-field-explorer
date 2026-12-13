/* ── Data fields: how the fields of a table relate (Dabaru's VIX, exact and bias-corrected) ── */
const FD={res:null,sel:null,source:'',contra:null,lens:'score',sort:{k:'score',dir:-1},pairDetail:null,gen:-1};
const FW={w:null,seq:0,wait:new Map()};
JOBNAME.fields='field analysis';
function fwReset(msg){if(FW.w)FW.w.terminate();FW.w=null;for(const p of FW.wait.values())p.rej(Error(msg));FW.wait.clear();delete jobs.fields;jobsChanged();}
/* one long-lived worker keeps the parsed table, so pair details and contradictions answer at once */
function fcall(cmd,payload,onProgress){
 if(!FW.w){try{FW.w=new Worker(LIBURL);}catch(e){return Promise.reject(Error('cannot start a background worker: '+e.message));}
  FW.w.onmessage=({data})=>{const p=FW.wait.get(data.id);if(!p)return;if(data.type==='progress'){p.prog&&p.prog(data.m);return;}FW.wait.delete(data.id);if(!FW.wait.size){delete jobs.fields;jobsChanged();}data.type==='error'?p.rej(Error(data.m)):p.res(data);};
  FW.w.onerror=e=>{e.preventDefault();fwReset('the field worker stopped ('+(e.message||'possibly out of memory')+')');FD.res=null;};}
 const id=++FW.seq;jobs.fields={stop:()=>{fwReset('stopped');FD.res=null;fmsg('Stopped');}};jobsChanged();
 return new Promise((res,rej)=>{FW.wait.set(id,{res,rej,prog:onProgress});FW.w.postMessage({...payload,cmd,id});});
}
const fmsg=m=>$('#fmsg').textContent=m;
function fieldSources(){
 const out=[];if(IM.sum)IM.sum.tables.forEach((t,i)=>out.push(['im:'+i,`Imported records · ${t.path} · ${I(t.rows)} rows · ${t.columns.length} fields`]));
 if(S.g)out.push(['v',`Vertices of the graph · ${I(S.g.vertices.length)} · imported fields, degree, core number, clustering, component, colour`]);return out;
}
function fieldsTab(){
 const sel=$('#fsrc'),cur=sel.value,opts=fieldSources();fillSelect(sel,opts,opts.some(([v])=>v===cur)?cur:IM.sum&&S.meta.title===IM.name?'im:'+IM.spec.edgeTable:'v');
 if(!FD.res){$('#fbody').hidden=true;$('#fempty').hidden=false;}else if(FD.gen!==S.gen&&FD.source==='v')fmsg('The graph changed since this analysis: press Analyse to refresh');
 if(FD.res)drawHeat();
}
async function analyseFields(){
 if(!$('#fsrc').value)fieldsTab();const src=$('#fsrc').value,scope=$('#fscope').value;if(!src)return toast('Load a graph or import a file first','warn');
 let source;
 if(src.startsWith('im:')){if(!IM.sum)return toast('Import a file first','warn');source={text:IM.text,name:IM.name,opt:IM.opt,table:+src.slice(3)};}
 else{const F=vertexFields(),n=S.g.vertices.length;source={path:'vertices',columns:F.map(f=>f.name),rows:Array.from({length:n},(_,i)=>F.map(f=>{const v=f.get(i);return v===undefined?null:v;}))};}
 $('#frun').disabled=$('#fauto').disabled=true;fmsg('Analysing…');const t0=performance.now();
 try{
  const d=await fcall('fields.load',{source,opt:{includeIds:scope==='ids',maxFields:scope==='all'?96:48}},m=>fmsg('Analysing… '+m));
  FD.res=d.res;FD.source=src;FD.gen=S.gen;FD.sel=null;FD.contra=null;FD.path=d.path;
  const r=FD.res;fmsg(`${I(r.rowsUsed)} of ${I(r.rows)} rows · ${r.fields.length} fields · ${I(r.fields.length*(r.fields.length-1)/2)} pairs · ${Charts.fmt((performance.now()-t0)/1000,'s')}`);
  $('#fbody').hidden=false;$('#fempty').hidden=true;renderFields();
  if(r.pairs.length)await selectPair(r.pairs[0].a,r.pairs[0].b);
  return r;
 }catch(e){fmsg('Analysis failed: '+e.message);if(e.message!=='stopped')toast('Field analysis: '+e.message,'error');}
 finally{$('#frun').disabled=$('#fauto').disabled=false;}
}
function renderFields(){
 const r=FD.res,t=$('#ftiles');t.replaceChildren();
 const tile=(v,k,tip)=>{const d=el('div',v,t);el('small',k,d);if(tip)d.title=tip;};
 tile(I(r.rows),'rows'+(r.rowsUsed<r.rows?` (sample ${I(r.rowsUsed)})`:''));tile(`${r.fields.length} / ${r.profiles.length}`,'fields scored','Identifiers, empty and constant fields are left out unless you include them');
 const top=r.pairs[0];tile(top?top.score.toFixed(2):'—','strongest relationship','Normalised mutual information adjusted for chance, weighted by coverage');
 tile(r.pairs.filter(p=>p.aToB>=.95||p.bToA>=.95).length,'functional dependencies','Pairs where one field fixes the other (uncertainty coefficient ≥ 0.95)');
 tile(Charts.fmt(r.seconds,'s'),'time');
 suggestions();drawHeat();pairTable();fieldTable2();insightList();bundleView();
}
const vfield=name=>vertexFields().find(f=>f.name===name);
function colourBy(name){
 const opt=[...$('#cmode').options].find(o=>o.value==='attr:'+name||o.value==='num:'+name);
 if(opt){$('#cmode').value=opt.value;S.colorCache=null;toast('Graph coloured by '+name);return true;}
 if(name==='degree'||name==='core number'||name==='local clustering'||name==='component'){$('#cmode').value={degree:'degree','core number':'core','local clustering':'clustering',component:'comp'}[name];S.colorCache=null;toast('Graph coloured by '+name);return true;}
 toast(name+' is not a vertex field of this graph, so it cannot colour vertices','warn');return false;
}
function layoutBy(x,y){
 if(!vfield(x)||y&&!vfield(y))return toast('Both fields must be vertex fields of the graph to lay it out by them','warn');
 S.lopt.fx=x;S.lopt.fy=y||'';delete S.layouts.fields;S.autoProj=false;mainThreadLayout('fields');selectProj('fields');toast(`Layout: ${x} across${y?', '+y+' up':''}`);
}
function suggestions(){
 const sg=FD.res.suggest,box=$('#fsuggest');box.replaceChildren();el('b','Suggested mapping ',box);
 const parts=[['X',sg.x],['Y',sg.y],['colour',sg.colour],['size',sg.size]].filter(([,v])=>v);
 if(!parts.length){box.append('none: no field qualifies');return;}
 box.append(parts.map(([k,v])=>`${k} = ${v}`).join(' · ')+' ');
 const canXY=sg.x&&vfield(sg.x)&&(!sg.y||vfield(sg.y));
 if(canXY){const b=el('button','Lay out by '+sg.x+(sg.y?' × '+sg.y:''),box);b.onclick=()=>{layoutBy(sg.x,sg.y);show('Graph');};}
 if(sg.colour&&vfield(sg.colour)){const b=el('button','Colour by '+sg.colour,box);b.onclick=()=>colourBy(sg.colour);}
 if(!canXY&&FD.source!=='v')el('span',' · these are record fields; analyse the graph’s vertices to map them onto the layout',box).className='hint';
}
/* relationship matrix: fields in spectral order so related fields sit together; one-hue ramp, light = strong */
function lensValue(i,j){const r=FD.res,N=r.fields.length;return FD.lens==='stability'?r.stability[i*N+j]:FD.lens==='determines'?r.uncertainty[i*N+j]:r.matrix[i*N+j];}
function drawHeat(){
 const cv=$('#fheat');if(!cv||!FD.res||S.tab!=='Data fields')return;const r=FD.res,N=r.fields.length,ord=r.order;
 const host=cv.parentElement,Wd=host.clientWidth||600,lab=Math.min(170,Math.max(70,Wd*.28)),cell=Math.max(6,Math.min(26,Math.floor((Wd-lab-10)/Math.max(1,N)))),top=Math.min(120,lab*.75),H=top+cell*N+6;
 cv.style.height=H+'px';const{c,w}=fit(cv);c.clearRect(0,0,w,H);c.font='11px ui-monospace,Menlo,monospace';c.textBaseline='middle';
 const cut=(s,px)=>{s=String(s);while(s.length>3&&c.measureText(s).width>px)s=s.slice(0,-2);return s===String(s)?s:s+'…';};
 for(let a=0;a<N;a++){const i=ord[a];c.fillStyle=FD.sel&&(r.fields[i]===FD.sel.a||r.fields[i]===FD.sel.b)?'#ffd183':'#8ea6b8';c.textAlign='right';c.fillText(cut(r.fields[i],lab-8),lab-6,top+a*cell+cell/2);
  c.save();c.translate(lab+a*cell+cell/2,top-6);c.rotate(-Math.PI/3);c.textAlign='left';c.fillText(cut(r.fields[i],top*1.1),0,0);c.restore();}
 for(let a=0;a<N;a++)for(let b=0;b<N;b++){const i=ord[a],j=ord[b];const x=lab+b*cell,y=top+a*cell;
  if(i===j){c.fillStyle='#16293a';c.fillRect(x+.5,y+.5,cell-1,cell-1);continue;}
  const v=Math.max(0,Math.min(1,lensValue(i,j)));c.fillStyle=v<.02?'#0f1f2c':ramp(Math.pow(v,.6));c.fillRect(x+.5,y+.5,cell-1,cell-1);}
 if(FD.sel){const ia=r.fields.indexOf(FD.sel.a),ib=r.fields.indexOf(FD.sel.b),pa=ord.indexOf(ia),pb=ord.indexOf(ib);if(pa>=0&&pb>=0){c.strokeStyle='#ffd183';c.lineWidth=2;for(const[p,q]of[[pa,pb],[pb,pa]])c.strokeRect(lab+q*cell+1,top+p*cell+1,cell-2,cell-2);}}
 cv.__heat={lab,top,cell,N};
 drawFieldSignatures();
 const lg=$('#fheatlegend');lg.replaceChildren();el('span',FD.lens==='stability'?'stability 0':FD.lens==='determines'?'row determines column 0':'relationship 0',lg);const bar=el('i',undefined,lg);bar.className='rampbar';bar.style.background=`linear-gradient(90deg,#0f1f2c,${[.1,.3,.55,.8,1].map(ramp).join(',')})`;el('span','1',lg);
}
function heatHit(e){const cv=$('#fheat'),G=cv.__heat;if(!G||!FD.res)return null;const b=cv.getBoundingClientRect(),x=e.clientX-b.left,y=e.clientY-b.top,col=Math.floor((x-G.lab)/G.cell),row=Math.floor((y-G.top)/G.cell);if(col<0||row<0||col>=G.N||row>=G.N)return null;const o=FD.res.order;return{i:o[row],j:o[col],x,y};}
function pairOf(a,b){return FD.res.pairs.find(p=>p.a===a&&p.b===b||p.a===b&&p.b===a);}
function pairTable(){
 const t=$('#fpairs');t.replaceChildren();const r=FD.res,cols=[['a','Field A'],['b','Field B'],['kind','kind'],['score','score','num'],['aToB','A → B','num'],['bToA','B → A','num'],['rho','ρ','num'],['stability','stability','num'],['coverage','both present','num']];
 const hr=el('tr',undefined,el('thead',undefined,t));
 for(const[k,l,cls]of cols){const th=el('th',undefined,hr);if(cls)th.className=cls;const b=el('button',l+(FD.sort.k===k?FD.sort.dir<0?' ▾':' ▴':''),th);b.className='sortbtn';b.onclick=()=>{FD.sort.dir=FD.sort.k===k?-FD.sort.dir:k==='a'||k==='b'||k==='kind'?1:-1;FD.sort.k=k;pairTable();};
  th.title={score:'Normalised mutual information adjusted for chance (shuffled baseline) × coverage',aToB:'Uncertainty coefficient U(B|A): share of B’s entropy explained by A; 1 = A determines B',bToA:'U(A|B)',rho:'Spearman rank correlation (numeric pairs)',stability:'Agreement of the score between two random halves of the rows',coverage:'Rows where both fields have a value'}[k]||'';}
 const k=FD.sort.k,d=FD.sort.dir,rows=[...r.pairs].sort((p,q)=>{const x=p[k],y=q[k];if(typeof x==='string')return d*x.localeCompare(y);const fx=Number.isFinite(x),fy=Number.isFinite(y);return fx&&fy?d*(x-y):fx?-1:fy?1:0;}).slice(0,120);
 const tb=el('tbody',undefined,t);
 for(const p of rows){const tr=el('tr',undefined,tb);tr.tabIndex=0;if(FD.sel&&pairOf(FD.sel.a,FD.sel.b)===p)tr.className='sel';
  el('td',p.a,tr);el('td',p.b,tr);el('td',p.kind,tr);
  for(const[key,kind]of[['score'],['aToB'],['bToA'],['rho'],['stability'],['coverage','pct']]){const v=p[key],td=el('td',Number.isFinite(v)?kind==='pct'?Math.round(v*100)+'%':v.toFixed(2):'',tr);td.className='num';if((key==='aToB'||key==='bToA')&&v>=.95)td.style.color='#ffd183';}
  const go=()=>selectPair(p.a,p.b);tr.onclick=go;tr.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();go();}};}
}
function fieldTable2(){
 const t=$('#ffields');t.replaceChildren();const r=FD.res,inf=new Map(r.influence.map(x=>[x.field,x.score]));
 const h=el('tr',undefined,el('thead',undefined,t));['field','type','suggested use','coverage','distinct','entropy (bits)','influence','range or top values',''].forEach((x,i)=>{const th=el('th',x,h);if(i>=3&&i<=6)th.className='num';});
 const tb=el('tbody',undefined,t);
 for(const p of r.profiles){const tr=el('tr',undefined,tb);if(!p.used)tr.style.opacity=.55;
  el('td',p.name,tr);el('td',p.type,tr);el('td',p.hint,tr);
  for(const v of[Math.round(p.coverage*100)+'%',I(p.distinct),p.entropy.toFixed(2),inf.has(p.name)?inf.get(p.name).toFixed(2):'—']){const td=el('td',v,tr);td.className='num';}
  el('td',p.stats?(p.type==='time'?`${new Date(p.stats.min).toISOString().slice(0,10)} … ${new Date(p.stats.max).toISOString().slice(0,10)}`:`${Charts.fmt(p.stats.min)} … ${Charts.fmt(p.stats.max)} · median ${Charts.fmt(p.stats.median)}`):p.top.map(x=>`${String(x.v).slice(0,24)} (${I(x.c)})`).join(' · '),tr);
  const td=el('td',undefined,tr);if(vfield(p.name)&&p.type!=='id'&&p.distinct>1){const b=el('button','Colour',td);b.onclick=()=>colourBy(p.name);}}
}
function insightList(){
 const ol=$('#finsights');ol.replaceChildren();const L=FD.res.insights;if(!L.length){el('li','No relationship stands out (all scores below 0.05).',ol);return;}
 for(const x of L){const li=el('li',undefined,ol);const b=el('button',x.text,li);b.className='linkbtn';b.onclick=()=>selectPair(x.a,x.b);if(x.caveat){el('span',' · '+x.caveat,li).className='hint';}}
}
async function bundleView(){
 const fields=FieldML.bundle(FD.res,6);$('#fbundlename').textContent=fields.join(' · ');
 try{const d=await fcall('fields.parallel',{fields});FD.par=d.par;drawParallel();}catch(e){$('#fpar').replaceChildren();}
}
function drawParallel(){
 const svg=$('#fpar'),P=FD.par;svg.replaceChildren();if(!P||!P.axes.length)return;
 const W=svg.parentElement.clientWidth||700,H=300,m={l:30,r:30,t:34,b:22},A=P.axes.length,NS='http://www.w3.org/2000/svg';
 svg.setAttribute('viewBox',`0 0 ${W} ${H}`);svg.setAttribute('width',W);svg.setAttribute('height',H);
 const X=k=>m.l+(A>1?k*(W-m.l-m.r)/(A-1):(W-m.l-m.r)/2),Y=v=>m.t+(1-v)*(H-m.t-m.b),mk=(t,a,p)=>{const e=document.createElementNS(NS,t);for(const k in a)e.setAttribute(k,a[k]);(p||svg).append(e);return e;};
 let d='';for(const L of P.lines){let pen=false;L.forEach((v,k)=>{if(v===null){pen=false;return;}d+=(pen?'L':'M')+X(k).toFixed(1)+','+Y(v).toFixed(1);pen=true;});}
 mk('path',{d,fill:'none',stroke:PAL[0],'stroke-opacity':Math.max(.05,Math.min(.3,30/P.lines.length)),'stroke-width':1});
 P.axes.forEach((a,k)=>{const x=X(k);mk('line',{x1:x,x2:x,y1:m.t,y2:H-m.b,stroke:'#4a6275','stroke-width':1});
  const t=mk('text',{x,y:14,'text-anchor':k===0?'start':k===A-1?'end':'middle',class:'chart-axis'});t.textContent=a.name.slice(0,22)+(a.kind==='cat'?' (by frequency)':'');
  const labs=a.kind==='num'?[[0,a.labels[0]],[1,a.labels[1]]]:a.labels.map((l,i)=>[a.labels.length>1?i/(a.labels.length-1):.5,l]).filter((_,i,arr)=>arr.length<=8||i%Math.ceil(arr.length/8)===0);
  for(const[v,l]of labs){const s=mk('text',{x:x+(k===A-1?-4:4),y:Y(v)+3,'text-anchor':k===A-1?'end':'start',class:'chart-tick'});s.textContent=String(l).slice(0,14);}});
 svg.setAttribute('aria-label',`Parallel coordinates of ${P.lines.length} sampled rows over ${P.axes.map(a=>a.name).join(', ')}`);
}
async function selectPair(a,b){
 FD.sel={a,b};FD.contra=null;const p=pairOf(a,b);drawHeat();pairTable();
 $('#fpairtitle').textContent=`${a} ↔ ${b}`;$('#fpairsub').textContent=p?`${p.kind} · score ${p.score.toFixed(3)} · ${a} → ${b} ${p.aToB.toFixed(2)} · ${b} → ${a} ${p.bToA.toFixed(2)}${p.rho!==null&&p.rho!==undefined?' · ρ '+p.rho.toFixed(2):''} · stability ${p.stability.toFixed(2)}`:'';
 $('#fcmsg').textContent='';$('#fcon').replaceChildren();$('#fcopy').disabled=$('#fmark').disabled=true;
 const both=vfield(a)&&vfield(b);$('#fmap').disabled=!both;$('#fmap').title=both?'':'Both fields must be vertex fields of the graph';
 try{const d=await fcall('fields.pair',{a,b});if(!FD.sel||FD.sel.a!==a||FD.sel.b!==b)return;FD.pairDetail=d.detail;pairView(d.detail);}catch(e){fmsg('Pair detail failed: '+e.message);}
}
function pairView(D){
 const ct=$('#fcross');ct.replaceChildren();ct.hidden=true;$('#ch-fpair').hidden=false;
 if(D.points){CH.fpair.setOptions({kind:'dots',x:{title:D.a,kind:undefined},y:{title:D.b,kind:undefined}});CH.fpair.setTitle(`${D.b} against ${D.a}`);CH.fpair.set({series:[{name:'rows',color:PAL[0],points:D.points}],summary:`${I(D.points.length)} sampled rows`,note:D.points.length>=1500?'A sample of 1,500 rows':''});}
 else if(D.groups){CH.fpair.setOptions({kind:'columns',x:{title:D.cat},y:{title:'median '+D.num,kind:undefined}});CH.fpair.setTitle(`${D.num} by ${D.cat}`);
  CH.fpair.set({categories:D.groups.map(g=>String(g.label).slice(0,18)),categoryLabel:D.cat,series:[{name:'median',color:PAL[0],points:D.groups.map(g=>({y:g.median,extra:`${I(g.n)} rows · quartiles ${Charts.fmt(g.q1)} … ${Charts.fmt(g.q3)}`}))}],summary:`median ${D.num} for the ${D.groups.length} most common ${D.cat} values`,note:'Hover a column for its quartiles and row count'});}
 else{$('#ch-fpair').hidden=true;ct.hidden=false;const mx=Math.max(1,...D.counts.flat()),cap=el('caption',`Rows by ${D.a} (rows) and ${D.b} (columns), 10 most common values each`,ct);cap.className='hint';
  const h=el('tr',undefined,ct);el('th','',h);for(const c of D.cols)el('th',String(c).slice(0,16),h).className='num';
  D.rows.forEach((rw,i)=>{const tr=el('tr',undefined,ct);el('th',String(rw).slice(0,20),tr);D.counts[i].forEach(v=>{const td=el('td',v?I(v):'',tr);td.className='num';if(v){const t=v/mx;td.style.background=ramp(.15+.85*Math.pow(t,.6));td.style.color=t>.45?'#06222a':'#dce9f2';}});});}
 const pm=$('#fpmi');pm.replaceChildren();
 const sec=(title,list,note)=>{if(!list.length)return;const h=el('tr',undefined,pm);const th=el('th',title,h);th.colSpan=5;th.className='grouprow';th.title=note;
  const hh=el('tr',undefined,pm);[D.a,D.b,'rows','expected','PMI'].forEach((x,i)=>{const t=el('th',x,hh);if(i>=2)t.className='num';});
  for(const x of list){const tr=el('tr',undefined,pm);el('td',String(x.va).slice(0,28),tr);el('td',String(x.vb).slice(0,28),tr);for(const v of[I(x.count),x.expected.toFixed(1),x.pmi.toFixed(2)]){const td=el('td',v,tr);td.className='num';}}};
 sec('Seen together more than chance',D.over,'Pointwise mutual information log₂(observed / expected) for value pairs with at least a few rows');
 sec('Seen together less than chance',D.under,'Common values on both sides that rarely or never co-occur');
 if(!D.over.length&&!D.under.length)el('caption','No value pair stands out',pm).className='hint';
}
async function contradictionsFor(){
 if(!FD.sel)return;const{a,b}=FD.sel;$('#fcmsg').textContent='Scanning every row…';
 try{const d=await fcall('fields.contra',{a,b});const o=d.out;FD.contra=o;
  $('#fcmsg').textContent=`${I(o.total)} of ${I(o.scanned||0)} rows break the pattern${o.total>o.rows.length?` (first ${I(o.rows.length)} kept)`:''} · ${o.reason}`;
  const t=$('#fcon');t.replaceChildren();if(!o.rows.length)return;
  const h=el('tr',undefined,t);['row',a,b,'expected','z'].forEach((x,i)=>{const th=el('th',x,h);if(i===0||i===4)th.className='num';});
  for(const r of o.rows.slice(0,60)){const tr=el('tr',undefined,t);const c0=el('td',I(r.row+1),tr);c0.className='num';el('td',typeof r.a==='number'?Charts.fmt(r.a):String(r.a).slice(0,30),tr);el('td',typeof r.b==='number'?Charts.fmt(r.b):String(r.b).slice(0,30),tr);el('td',r.expected,tr);const z=el('td',r.z??'',tr);z.className='num';}
  $('#fcopy').disabled=$('#fmark').disabled=false;
 }catch(e){$('#fcmsg').textContent='Failed: '+e.message;}
}
/* vertices behind contradiction rows. Vertex table: the row is the vertex. Imported records: fetch the full rows, then
   a node-table graph matches the vertex carrying all of the row's values; an edge or chain graph marks the row's endpoints */
async function markContradictions(){
 const o=FD.contra;if(!o||!FD.sel)return;const{a,b}=FD.sel,set=new Set(),vs=S.g.vertices;
 if(FD.source==='v'){if(FD.gen!==S.gen)return toast('The graph changed since the analysis: analyse again','warn');for(const r of o.rows)set.add(r.row);}
 else{
  if(!IM.sum||S.meta.title!==IM.name)return toast('The current graph was not built from these records','warn');
  const d=await fcall('fields.rows',{rows:o.rows.map(r=>r.row)}),C=d.columns,ti=+FD.source.slice(3),roles=IM.spec.roles[ti]||{};
  const key=(f,v)=>f+'\u0001'+String(v).trim(),idx=new Map(),add=(k,i)=>{let l=idx.get(k);if(!l)idx.set(k,l=[]);l.push(i);},lab=new Map();
  vs.forEach((v,i)=>{if(S.meta.groupField==='field'&&v.group!==undefined)add(key(v.group,v.label),i);if(v.attrs)for(const f of C)if(v.attrs[f]!==undefined&&v.attrs[f]!==null)add(key(f,v.attrs[f]),i);if(S.meta.groupField&&C.includes(S.meta.groupField)&&v.group!==undefined)add(key(S.meta.groupField,v.group),i);const L=String(v.label);if(!lab.has(L))lab.set(L,[]);lab.get(L).push(i);});
  const attrCols=C.filter(f=>vs.some(v=>v.attrs&&f in v.attrs)),nodeTable=attrCols.length>=2&&S.meta.groupField!=='field',ends=C.filter(c=>roles[c]==='source'||roles[c]==='target');
  for(const row of d.rows){
   if(nodeTable){let cand=null;row.forEach((v,ci)=>{if(v===null||v===undefined||!attrCols.includes(C[ci]))return;const l=new Set(idx.get(key(C[ci],v))||[]);cand=cand?new Set([...cand].filter(x=>l.has(x))):l;});if(cand)for(const x of cand)set.add(x);}
   else row.forEach((v,ci)=>{if(v===null||v===undefined)return;for(const x of idx.get(key(C[ci],v))||[])set.add(x);if(ends.includes(C[ci]))for(const x of lab.get(String(v).trim())||[])set.add(x);});
  }
 }
 if(!set.size)return toast('None of these rows maps to a vertex of the current graph','warn');
 S.mark={set,title:'contradictions',label:`${a} ↔ ${b}`};S.markVer=(S.markVer||0)+1;S.colorCache=null;$('#cmode').value='mark';toast(`Marked ${I(set.size)} vertices; the Graph view highlights them`);
}
async function automagic(){
 const r=FD.res&&(FD.source===$('#fsrc').value)?FD.res:await analyseFields();if(!r||!r.pairs.length)return;
 const p=r.pairs[0];await selectPair(p.a,p.b);
 const sg=r.suggest;
 if(sg.x&&vfield(sg.x)&&(!sg.y||vfield(sg.y)))layoutBy(sg.x,sg.y);else if(vfield(p.a)&&vfield(p.b))layoutBy(p.a,p.b);
 if(sg.colour&&vfield(sg.colour))colourBy(sg.colour);
 await contradictionsFor();if(FD.contra&&FD.contra.total)await markContradictions();
 toast(`Strongest relationship: ${p.a} ↔ ${p.b} (${p.score.toFixed(2)})`);
}
/* wiring */
CH.fpair=new Charts.Chart($('#ch-fpair'),{title:'Pair',kind:'dots',height:260,x:{title:''},y:{title:''}});
$('#frun').onclick=analyseFields;$('#fauto').onclick=automagic;
$('#flens').onchange=e=>{FD.lens=e.target.value;drawHeat();};
$('#fcontra').onclick=contradictionsFor;$('#fmark').onclick=markContradictions;
$('#fmap').onclick=()=>{if(FD.sel){layoutBy(FD.sel.a,FD.sel.b);show('Graph');}};
$('#fcolour').onclick=()=>{if(FD.sel)colourBy(FD.sel.a)||colourBy(FD.sel.b);};
$('#fcopy').onclick=()=>{const o=FD.contra;if(!o)return;const{a,b}=FD.sel,q=s=>/[",\n]/.test(String(s))?'"'+String(s).replace(/"/g,'""')+'"':String(s);copy(`row,${q(a)},${q(b)},expected,z\n`+o.rows.map(r=>[r.row+1,q(r.a),q(r.b),q(r.expected),r.z??''].join(',')).join('\n'),'Contradictions CSV');};
{const cv=$('#fheat'),tip=$('#fheattip');
 cv.addEventListener('pointermove',e=>{const h=heatHit(e);if(!h||h.i===h.j){tip.hidden=true;return;}const r=FD.res,N=r.fields.length,A=r.fields[h.i],B=r.fields[h.j];
  tip.hidden=false;tip.textContent=`${A} ↔ ${B}\nscore ${r.matrix[h.i*N+h.j].toFixed(3)} · stability ${r.stability[h.i*N+h.j].toFixed(2)}\n${A} → ${B} ${r.uncertainty[h.i*N+h.j].toFixed(2)} · ${B} → ${A} ${r.uncertainty[h.j*N+h.i].toFixed(2)}\nclick for details`;
  tip.style.left=Math.min(h.x+14,cv.clientWidth-220)+'px';tip.style.top=(h.y+12)+'px';});
 cv.addEventListener('pointerleave',()=>tip.hidden=true);
 cv.addEventListener('click',e=>{const h=heatHit(e);if(h&&h.i!==h.j)selectPair(FD.res.fields[h.i],FD.res.fields[h.j]);});}
