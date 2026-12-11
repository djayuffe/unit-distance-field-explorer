/* SVG charts for the dark UI: columns, lines and dots on linear or log axes, reference lines,
   one shared tooltip (per-bar hover, crosshair on lines, nearest point on dots), keyboard navigation,
   legend for two or more series, and a table view with CSV copy. All text goes in through textContent. */
const Charts=(()=>{
const NS='http://www.w3.org/2000/svg';
const SERIES=['#338ced','#e76624','#00a888','#d28e05','#e24d8b','#0aac23','#9887ef','#eb6263']; // validated on #0c1724
const INK={text:'#dce9f2',mut:'#8ea6b8',grid:'#182b3b',axis:'#36506a',ref:'#8ea6b8',surface:'#0c1724',band:'#ffffff0f'};
const nf=new Intl.NumberFormat('en'),cf=new Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1});
const S=(tag,a,p)=>{const e=document.createElementNS(NS,tag);for(const k in a)e.setAttribute(k,a[k]);p&&p.append(e);return e;};
const H=(tag,cls,p,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!==undefined)e.textContent=text;p&&p.append(e);return e;};
const measure=(()=>{const c=document.createElement('canvas').getContext('2d');c.font='10.5px ui-monospace,Menlo,monospace';return s=>c.measureText(String(s)).width;})();
/* value formatting: full under 10,000, compact above; small values to 3 significant digits */
function fmt(v,kind){
 if(v===null||v===undefined||Number.isNaN(v))return'—';if(!Number.isFinite(v))return v>0?'∞':'−∞';
 if(kind==='pct')return(v*100).toFixed(Math.abs(v)<.1?2:1)+'%';
 if(kind==='int')return nf.format(Math.round(v));
 if(kind==='s')return v<1?(v*1000).toFixed(0)+' ms':v<60?v.toFixed(v<10?2:1)+' s':Math.floor(v/60)+' min '+Math.round(v%60)+' s';
 const a=Math.abs(v);if(a>=1e4)return cf.format(v);if(a===0)return'0';if(Number.isInteger(v))return nf.format(v);if(a>=100)return nf.format(+v.toFixed(1));if(a>=1)return String(+v.toFixed(3));return String(+v.toPrecision(3));
}
function tick(v,step,kind,log){
 if(!log&&step&&Math.abs(v)<step*1e-6)v=0; // no "-0.0" from floating-point drift
 if(kind==='pct')return log?+(v*100).toPrecision(2)+'%':(v*100).toFixed(step*100<1?1:0)+'%';
 if(kind==='s')return log||v===0&&!step?fmt(v,'s'):v===0?'0':step>=1?nf.format(v)+' s':step>=.1?v.toFixed(1)+' s':Math.round(v*1000)+' ms';
 const a=Math.abs(v);if(a>=1e4)return cf.format(v);
 if(log)return a>=1?nf.format(v):String(+v.toPrecision(2));
 const d=Math.max(0,Math.min(8,-Math.floor(Math.log10(step)+1e-9)));if(v===0)return d?(0).toFixed(d):'0';return v.toLocaleString('en',{minimumFractionDigits:d,maximumFractionDigits:d});
}
function linear(lo,hi,n=5){
 if(!(hi>lo)){const c=lo||0;lo=c-(Math.abs(c)||1)*.5;hi=c+(Math.abs(c)||1)*.5;if(c>=0&&lo<0)lo=0;}
 const raw=(hi-lo)/n,p=10**Math.floor(Math.log10(raw)),f=raw/p,step=(f<1.5?1:f<3?2:f<7?5:10)*p,a=Math.floor(lo/step+1e-9)*step,b=Math.ceil(hi/step-1e-9)*step,t=[];
 for(let v=a;v<=b+step*1e-6;v+=step)t.push(+v.toPrecision(12));
 return{lo:a,hi:b,ticks:t,step};
}
function logarithmic(lo,hi){
 const a=Math.floor(Math.log10(lo)),b=Math.max(a+1,Math.ceil(Math.log10(hi))),t=[];
 for(let e=a;e<=b;e++){t.push(10**e);if(b-a<=2)t.push(2*10**e,5*10**e);}
 return{lo:10**a,hi:10**b,ticks:t.filter(v=>v<=10**b).map(v=>+v.toPrecision(6)),step:1,log:true};
}
let copyHook=null;

class Chart{
 /* host: a card. opt: {title, subtitle, kind:'columns'|'line'|'dots', height, x:{title,log,kind}, y:{title,log,kind,zero},
    modes:[[key,label]], mode, onMode(key), empty} */
 constructor(host,opt={}){
  this.o={kind:'columns',height:210,x:{},y:{},...opt};this.host=host;host.classList.add('chart');
  const head=H('div','chart-head',host);this.titleEl=H('h3','',head,opt.title||'');this.subEl=H('span','chart-sub',head,opt.subtitle||'');
  const tools=H('div','chart-tools',head);
  if(opt.modes){this.modeBtns=opt.modes.map(([k,l])=>{const b=H('button','seg',tools,l);b.type='button';b.setAttribute('aria-pressed',String(k===opt.mode));b.onclick=()=>{this.o.mode=k;this.modeBtns.forEach((x,i)=>x.setAttribute('aria-pressed',String(opt.modes[i][0]===k)));opt.onMode&&opt.onMode(k);};return b;});}
  this.tableBtn=H('button','seg',tools,'Table');this.tableBtn.type='button';this.tableBtn.setAttribute('aria-pressed','false');this.tableBtn.onclick=()=>this.toggleTable();
  this.fig=H('div','chart-fig',host);this.fig.tabIndex=0;this.fig.setAttribute('role','img');
  this.tip=H('div','chart-tip',host);this.tip.hidden=true;
  this.legend=H('div','chart-legend',host);this.noteEl=H('div','chart-note',host);
  this.tableBox=H('div','chart-table',host);this.tableBox.hidden=true;
  this.data=null;this.focus=-1;this.lastW=0;
  let raf=0;new ResizeObserver(()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(()=>{const w=this.fig.clientWidth;if(w&&w!==this.lastW)this.render();});}).observe(this.fig);
  this.fig.addEventListener('pointermove',e=>{const r=this.fig.getBoundingClientRect();this.hover(e.clientX-r.left,e.clientY-r.top);});
  this.fig.addEventListener('pointerleave',()=>{if(document.activeElement!==this.fig)this.hideTip();});
  this.fig.addEventListener('blur',()=>this.hideTip());
  this.fig.addEventListener('keydown',e=>{const n=this.keys?this.keys.length:0;if(!n)return;
   if(e.key==='ArrowRight'||e.key==='ArrowUp'){e.preventDefault();this.select(Math.min(n-1,this.focus+1));}
   else if(e.key==='ArrowLeft'||e.key==='ArrowDown'){e.preventDefault();this.select(Math.max(0,this.focus<0?0:this.focus-1));}
   else if(e.key==='Home'){e.preventDefault();this.select(0);}else if(e.key==='End'){e.preventDefault();this.select(n-1);}
   else if(e.key==='Escape')this.hideTip();});
 }
 set(data){this.data=data;this.focus=-1;this.render();if(!this.tableBox.hidden)this.renderTable();}
 setTitle(t,sub){this.titleEl.textContent=t;if(sub!==undefined)this.subEl.textContent=sub;}
 setOptions(o){for(const k in o)this.o[k]=k==='x'||k==='y'?{...this.o[k],...o[k]}:o[k];this.render();if(!this.tableBox.hidden)this.renderTable();}
 toggleTable(on=this.tableBox.hidden){this.tableBox.hidden=!on;this.tableBtn.setAttribute('aria-pressed',String(on));if(on)this.renderTable();}
 hideTip(){this.tip.hidden=true;this.cross&&this.cross.setAttribute('visibility','hidden');this.band&&this.band.setAttribute('visibility','hidden');}
 render(){
  const fig=this.fig,W=fig.clientWidth,o=this.o,d=this.data;this.lastW=W;fig.replaceChildren();this.legend.replaceChildren();this.noteEl.textContent='';this.keys=null;this.hideTip();
  fig.style.height=o.height+'px';if(!W)return;
  const series=(d&&d.series||[]).map((s,i)=>({...s,color:s.color||SERIES[i%SERIES.length]}));
  let omitted=0;const xlog=!!o.x.log,ylog=!!o.y.log;
  const pts=series.map(s=>(s.points||[]).filter(p=>{const ok=Number.isFinite(p.y)&&(o.kind==='columns'||Number.isFinite(p.x))&&!(ylog&&p.y<=0)&&!(xlog&&p.x<=0);if(!ok&&(Number.isFinite(p.y)||p.y===undefined))omitted++;return ok;}));
  const all=pts.flat();
  fig.setAttribute('aria-label',(this.titleEl.textContent||'Chart')+(d&&d.summary?'. '+d.summary:''));
  if(!all.length){const m=H('div','chart-empty',fig,d&&d.empty||o.empty||'No data');m.style.height=o.height+'px';this.note(d);return;}
  // scales
  const refs=(d.refs||[]).filter(r=>Number.isFinite(r.v));
  let ys=all.map(p=>p.y).concat(refs.filter(r=>r.axis==='y').map(r=>r.v));if(o.kind==='columns'&&!ylog||o.y.zero)ys.push(0);
  const Y=ylog?logarithmic(Math.min(...ys),Math.max(...ys)):linear(Math.min(...ys),Math.max(...ys),Math.max(3,Math.round(o.height/48)));
  let X,cats=null;
  if(o.kind==='columns'){cats=d.categories||pts[0].map(p=>p.x);X={lo:0,hi:cats.length};}
  else{const xs=all.map(p=>p.x).concat(refs.filter(r=>r.axis==='x').map(r=>r.v));X=xlog?logarithmic(Math.min(...xs),Math.max(...xs)):linear(Math.min(...xs),Math.max(...xs),Math.max(3,Math.round(W/110)));}
  const yl=Y.ticks.map(v=>tick(v,Y.step,o.y.kind,ylog)),ml=Math.ceil(Math.max(...yl.map(measure),measure(o.y.title||'')*0))+12,mt=o.y.title?20:10,mb=o.x.title?38:24,mr=Math.max(14,refs.some(r=>r.axis==='y')?Math.min(120,Math.max(...refs.filter(r=>r.axis==='y').map(r=>measure(r.label||'')))+10):14);
  const pw=Math.max(40,W-ml-mr),ph=Math.max(40,o.height-mt-mb);
  const sx=xlog?v=>ml+pw*(Math.log10(v)-Math.log10(X.lo))/(Math.log10(X.hi)-Math.log10(X.lo)):v=>ml+pw*(v-X.lo)/((X.hi-X.lo)||1);
  const sy=ylog?v=>mt+ph*(1-(Math.log10(v)-Math.log10(Y.lo))/(Math.log10(Y.hi)-Math.log10(Y.lo))):v=>mt+ph*(1-(v-Y.lo)/((Y.hi-Y.lo)||1));
  const g=S('svg',{width:W,height:o.height,viewBox:`0 0 ${W} ${o.height}`,'aria-hidden':'true'},fig);
  // grid and y ticks
  Y.ticks.forEach((v,i)=>{const y=Math.round(sy(v))+.5;S('line',{x1:ml,x2:ml+pw,y1:y,y2:y,stroke:v===0&&!ylog?INK.axis:INK.grid,'stroke-width':1},g);const t=S('text',{x:ml-6,y:y+3.5,'text-anchor':'end',class:'chart-tick'},g);t.textContent=yl[i];});
  if(o.y.title){const t=S('text',{x:ml,y:11,class:'chart-axis'},g);t.textContent=o.y.title;}
  // x axis
  const base=Math.round(mt+ph)+.5;S('line',{x1:ml,x2:ml+pw,y1:base,y2:base,stroke:INK.axis,'stroke-width':1},g);
  if(cats){
   const band=pw/cats.length,lw=Math.max(...cats.map(c=>measure(c)))+8,every=Math.max(1,Math.ceil(lw/band));
   cats.forEach((c,i)=>{if(i%every)return;const t=S('text',{x:ml+band*(i+.5),y:base+15,'text-anchor':'middle',class:'chart-tick'},g);t.textContent=c;});
  }else{
   let lastEnd=-Infinity;for(const v of X.ticks){const x=sx(v);if(x<ml-1||x>ml+pw+1)continue;const s=tick(v,X.step,o.x.kind,xlog),w=measure(s);if(x-w/2<lastEnd+6)continue;lastEnd=x+w/2;
    if(o.kind!=='columns')S('line',{x1:Math.round(x)+.5,x2:Math.round(x)+.5,y1:mt,y2:base,stroke:INK.grid,'stroke-width':1},g);const t=S('text',{x,y:base+15,'text-anchor':'middle',class:'chart-tick'},g);t.textContent=s;}
  }
  if(o.x.title){const t=S('text',{x:ml+pw,y:o.height-4,'text-anchor':'end',class:'chart-axis'},g);t.textContent=o.x.title;}
  // hover layers under the data
  this.band=S('rect',{fill:INK.band,visibility:'hidden'},g);
  this.cross=S('line',{stroke:INK.mut,'stroke-width':1,visibility:'hidden'},g);
  // marks
  this.geom={sx,sy,ml,mt,pw,ph,base,series,pts,cats};
  if(o.kind==='columns'){
   const band=pw/cats.length,ns=series.length,bw=Math.max(1,Math.min(24,(band-2)/ns-(ns>1?2:0)));
   series.forEach((s,si)=>pts[si].forEach((p,i)=>{
    const x=ml+band*i+(band-(bw*ns+2*(ns-1)))/2+si*(bw+2),y0=sy(ylog?Y.lo:Math.max(Y.lo,0)),y1=sy(p.y),top=Math.min(y0,y1),h=Math.abs(y0-y1);if(h<.5&&p.y!==0){S('rect',{x,y:y0-1,width:bw,height:1,fill:p.color||s.color},g);return;}
    const r=Math.min(4,bw/2,h),up=y1<=y0;
    S('path',{d:up?`M${x},${y0}V${top+r}Q${x},${top} ${x+r},${top}H${x+bw-r}Q${x+bw},${top} ${x+bw},${top+r}V${y0}Z`:`M${x},${y0}V${y1-r}Q${x},${y1} ${x+r},${y1}H${x+bw-r}Q${x+bw},${y1} ${x+bw},${y1-r}V${y0}Z`,fill:p.color||s.color},g);
   }));
   this.keys=cats.map((c,i)=>i);
  }else{
   const many=all.length>400||all.length>pw/9; // dense: small dots without the surface ring, which would hide neighbours
   series.forEach((s,si)=>{
    const P=pts[si];if(!P.length)return;
    if(o.kind==='line'){const sorted=[...P].sort((a,b)=>a.x-b.x);S('path',{d:sorted.map((p,i)=>(i?'L':'M')+sx(p.x).toFixed(1)+','+sy(p.y).toFixed(1)).join(''),fill:'none',stroke:s.color,'stroke-width':2,'stroke-linejoin':'round','stroke-linecap':'round'},g);
     if(sorted.length<=40)for(const p of sorted)S('circle',{cx:sx(p.x),cy:sy(p.y),r:4,fill:s.color,stroke:INK.surface,'stroke-width':2},g);}
    else{const r=many?(all.length>2000?1.6:2.4):4,path=P.map(p=>{const x=sx(p.x),y=sy(p.y);return`M${(x-r).toFixed(1)},${y.toFixed(1)}a${r},${r} 0 1,0 ${2*r},0a${r},${r} 0 1,0 ${-2*r},0`;}).join('');S('path',{d:path,fill:s.color,stroke:many?'none':INK.surface,'stroke-width':many?0:2,'fill-opacity':many?.85:1},g);}
   });
   if(o.kind==='line'){const xs=[...new Set(all.map(p=>p.x))].sort((a,b)=>a-b);this.keys=xs;}
   else{const flat=[];series.forEach((s,si)=>pts[si].forEach(p=>flat.push({s:si,p})));flat.sort((a,b)=>a.p.x-b.p.x||a.p.y-b.p.y);this.flat=flat;this.keys=flat.map((_,i)=>i);}
  }
  this.hl=S('g',{},g);
  // reference lines: dashed, secondary ink, named with their value
  for(const r of refs){
   if(r.axis==='y'){const y=sy(r.v);if(y<mt-1||y>base+1)continue;S('line',{x1:ml,x2:ml+pw,y1:y,y2:y,stroke:INK.ref,'stroke-width':1.5,'stroke-dasharray':'6 4'},g);const t=S('text',{x:ml+pw+4,y:y+3.5,class:'chart-ref'},g);t.textContent=r.label;}
   else{const x=sx(r.v);if(x<ml-1||x>ml+pw+1)continue;S('line',{x1:x,x2:x,y1:mt,y2:base,stroke:INK.ref,'stroke-width':1.5,'stroke-dasharray':'6 4'},g);const t=S('text',{x:Math.min(x+4,ml+pw-measure(r.label)),y:mt+9,class:'chart-ref'},g);t.textContent=r.label;}
  }
  // legend for two or more series
  if(series.length>1)for(const s of series){const it=H('span','',this.legend);const k=H('i',o.kind==='line'?'line':'',it);k.style.background=s.color;it.append(s.name);}
  this.note(d,omitted);
 }
 note(d,omitted=0){const parts=[];if(d&&d.note)parts.push(d.note);if(omitted)parts.push(omitted+' value'+(omitted>1?'s':'')+(this.o.x.log||this.o.y.log?' ≤ 0 not shown on the log axis':' not shown'));this.noteEl.textContent=parts.join(' · ');}
 hover(px,py){
  const G=this.geom;if(!G||!this.keys||!this.keys.length)return;
  if(this.o.kind==='columns'){const i=Math.floor((px-G.ml)/(G.pw/G.cats.length));if(i<0||i>=G.cats.length||px<G.ml||px>G.ml+G.pw)return this.hideTip();this.select(i,px,py);}
  else if(this.o.kind==='line'){let best=0,bd=Infinity;this.keys.forEach((x,i)=>{const dd=Math.abs(G.sx(x)-px);if(dd<bd){bd=dd;best=i;}});this.select(best,px,py);}
  else{let best=-1,bd=24*24;this.flat.forEach((f,i)=>{const dd=(G.sx(f.p.x)-px)**2+(G.sy(f.p.y)-py)**2;if(dd<bd){bd=dd;best=i;}});if(best<0)return this.hideTip();this.select(best,px,py);}
 }
 select(i,px,py){
  const G=this.geom,o=this.o;if(!G)return;this.focus=i;const tip=this.tip;tip.replaceChildren();this.hl.replaceChildren();let ax,ay;
  const row=(color,value,label,line)=>{const r=H('div','tip-row',tip);if(color){const k=H('i',line?'line':'',r);k.style.background=color;}H('b','',r,value);if(label)H('span','',r,label);};
  if(o.kind==='columns'){
   const band=G.pw/G.cats.length;this.band.setAttribute('x',G.ml+band*i);this.band.setAttribute('y',G.mt);this.band.setAttribute('width',band);this.band.setAttribute('height',G.ph);this.band.setAttribute('visibility','visible');
   H('div','tip-head',tip,(this.data.categoryLabel?this.data.categoryLabel+' ':'')+G.cats[i]);
   G.series.forEach((s,si)=>{const p=G.pts[si][i];if(p)row(G.series.length>1?s.color:null,fmt(p.y,o.y.kind),G.series.length>1?s.name:p.label||o.y.title||'');if(p&&p.extra)H('div','tip-extra',tip,p.extra);});
   ax=G.ml+band*(i+.5);ay=G.mt+10;
  }else if(o.kind==='line'){
   const x=this.keys[i],X=G.sx(x);this.cross.setAttribute('x1',X);this.cross.setAttribute('x2',X);this.cross.setAttribute('y1',G.mt);this.cross.setAttribute('y2',G.base);this.cross.setAttribute('visibility','visible');
   H('div','tip-head',tip,(o.x.title?o.x.title+' ':'')+fmt(x,o.x.kind));
   G.series.forEach((s,si)=>{const p=G.pts[si].find(q=>q.x===x);if(!p)return;S('circle',{cx:X,cy:G.sy(p.y),r:5,fill:s.color,stroke:INK.surface,'stroke-width':2},this.hl);row(s.color,fmt(p.y,o.y.kind),G.series.length>1?s.name:o.y.title||'',true);if(p.extra)H('div','tip-extra',tip,p.extra);});
   ax=X;ay=G.mt+10;
  }else{
   const f=this.flat[i],s=G.series[f.s],X=G.sx(f.p.x),Yp=G.sy(f.p.y);S('circle',{cx:X,cy:Yp,r:6,fill:s.color,stroke:INK.text,'stroke-width':1.5},this.hl);
   if(f.p.label)H('div','tip-head',tip,f.p.label);row(G.series.length>1?s.color:null,fmt(f.p.y,o.y.kind),o.y.title||'');H('div','tip-extra',tip,(o.x.title||'x')+' '+fmt(f.p.x,o.x.kind)+(G.series.length>1?' · '+s.name:''));if(f.p.extra)H('div','tip-extra',tip,f.p.extra);
   ax=X;ay=Yp;
  }
  tip.hidden=false;const W=this.fig.clientWidth,tw=tip.offsetWidth,th=tip.offsetHeight,fx=this.fig.offsetLeft,fy=this.fig.offsetTop;
  let left=(px??ax)+14;if(left+tw>W-4)left=(px??ax)-tw-14;tip.style.left=fx+Math.max(4,left)+'px';tip.style.top=fy+Math.max(4,Math.min(this.o.height-th-4,(py??ay)-th/2))+'px';
 }
 rows(){
  const d=this.data,o=this.o;if(!d||!d.series)return{head:[],body:[]};
  const names=d.series.map(s=>s.name||o.y.title||'value');
  if(o.kind==='columns'){const cats=d.categories||d.series[0].points.map(p=>p.x);return{head:[d.categoryLabel||o.x.title||'',...names],body:cats.map((c,i)=>[c,...d.series.map(s=>s.points[i]?fmt(s.points[i].y,o.y.kind):'')])};}
  if(o.kind==='line'){const xs=[...new Set(d.series.flatMap(s=>s.points.map(p=>p.x)))].sort((a,b)=>a-b);return{head:[o.x.title||'x',...names],body:xs.map(x=>[fmt(x,o.x.kind),...d.series.map(s=>{const p=s.points.find(q=>q.x===x);return p?fmt(p.y,o.y.kind):'';})])};}
  const lab=d.series.some(s=>s.points.some(p=>p.label));
  return{head:[...(lab?['label']:[]),...(d.series.length>1?['series']:[]),o.x.title||'x',o.y.title||'y'],body:d.series.flatMap(s=>s.points.map(p=>[...(lab?[p.label||'']:[]),...(d.series.length>1?[s.name]:[]),fmt(p.x,o.x.kind),fmt(p.y,o.y.kind)]))};
 }
 renderTable(){
  const box=this.tableBox;box.replaceChildren();const{head,body}=this.rows();
  const bar=H('div','row',box);H('span','chart-note',bar,body.length.toLocaleString('en')+' rows'+(body.length>500?' · first 500 shown':''));
  const b=H('button','',bar,'Copy CSV');b.type='button';b.onclick=()=>{const q=s=>/[",\n]/.test(s)?'"'+String(s).replace(/"/g,'""')+'"':String(s);const text=[head,...body].map(r=>r.map(q).join(',')).join('\n');copyHook?copyHook(text,'Chart data (CSV)'):navigator.clipboard?.writeText(text);};
  const t=H('table','',box),hr=H('tr','',t);head.forEach(x=>H('th','',hr,x));for(const r of body.slice(0,500)){const tr=H('tr','',t);r.forEach(x=>H('td','',tr,x));}
 }
}
return{Chart,fmt,SERIES,INK,setCopy:f=>copyHook=f};
})();
