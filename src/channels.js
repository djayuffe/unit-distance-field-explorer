/* ── Dimensions → channels, and glyph signatures ──
   A reduction of the vertices' features (any embedding method over any feature source) gives two components and
   an outlier score per vertex. They drive colour (a one-hue ramp, or a bivariate map of both components), vertex
   size, the category order of glyph axes, queries, Copy CSV, the field-dimensions layout and the Data fields view.
   Glyphs draw each vertex's fields as a star (one polygon through every axis) or a rose (one wedge per field);
   the median of every field is the reference signature. Field signatures in the Data fields view draw each field's
   relationships to all the others as a rose. */
S.dimc=null;S.dimcVer=0;S.dimPending=false;S.glyph={mode:'off',fields:[],auto:true};
const DIM_METHODS=[['pca','PCA (linear, exact)'],['umap','UMAP'],['tsne','t-SNE'],['spectral','Laplacian eigenmaps'],['diffusion','diffusion map'],['kernel','kernel PCA'],['mds','classical MDS'],['landmark','landmark MDS'],['isomap','Isomap']];
const DIM_SRC=[['auto','auto (exact graphs: Galois conjugates; otherwise fields + structure)'],['mixed','imported fields + graph structure'],['attributes','imported fields'],['structure','graph structure'],['conjugates','Galois conjugates (exact graphs)'],['coefficients','field coefficients (exact graphs)'],['coords','coordinates'],['sketch','adjacency sketch']];
const DIM_NAMES={'dim:1':'embedding 1','dim:2':'embedding 2','dim:out':'embedding outlier score','dim:rad':'embedding distance from centre'};
Object.assign(SIZE_NAMES,DIM_NAMES);
JOBNAME.chan='dimensions';
const GLYPH_MAX=2500,GLYPH_SKIP=new Set(['x','y','component','colour class']),EMB_FIELDS=['embedding 1','embedding 2','embedding outlier'];
const dimLabel=m=>(DIM_METHODS.find(d=>d[0]===m)||[m,m])[1];
const srcLabel=s=>(DIM_SRC.find(d=>d[0]===s)||[s,s])[1];
const dimReady=()=>!!(S.dimc&&S.g&&S.dimc.gen===S.gen);
const clamp01=t=>t<0?0:t>1?1:t;
const okVal=x=>x!==undefined&&x!==null&&x!=='';
const qSorted=(a,p)=>a.length?a[Math.min(a.length-1,Math.max(0,Math.floor(p*(a.length-1))))]:NaN;
function medianOf(a){const s=Float64Array.from(a).filter(Number.isFinite).sort();return qSorted(s,.5);}

/* ── computing the reduction ── */
function computeDim(then){
 if(!S.g)return;let method=$('#dimm').value;const pick=$('#dims').value,src=pick==='auto'?(exactGens()?'conjugates':'mixed'):pick,n=S.g.vertices.length,meta=Embed.METHODS[method];
 if(meta&&n>meta.limit){toast(`${dimLabel(method)} is limited to ${I(meta.limit)} vertices: using PCA`,'warn');method='pca';$('#dimm').value='pca';}
 const gen=S.gen,st=$('#dimstat');st.textContent=`${dimLabel(method)}: starting…`;S.dimPending=true;
 job('chan',{cmd:'project',keys:[method],verts:S.g.vertices,edges:S.g.edges,gens:exactGens(),opts:{[method]:{src,standardize:'auto',seed:1}}},d=>{
  if(gen!==S.gen)return;
  if(d.type==='progress'){st.textContent=`${dimLabel(method)}: ${Math.round(100*(d.f||0))} %`;return;}
  if(d.type==='layout'){S.dimPending=false;if(d.error){st.textContent=d.error;toast('Dimensions: '+d.error,'error');return;}setDim(method,src,d.pos,d.info,d.quality);if(then)then();}
  else if(d.type==='error'){S.dimPending=false;st.textContent=d.m;}
 });
}
/* the sign of a component is arbitrary: point the long tail to the positive side, so "high" reads the same each run */
function orient(a){const s=Float64Array.from(a).sort(),lo=qSorted(s,.02),hi=qSorted(s,.98),m=qSorted(s,.5);if(m-lo>hi-m)for(let i=0;i<a.length;i++)a[i]=-a[i];}
function setDim(method,src,pos,info,quality){
 const n=pos.length,c1=new Float32Array(n),c2=new Float32Array(n);
 for(let i=0;i<n;i++){c1[i]=pos[i].x;c2[i]=-pos[i].y;}
 orient(c1);orient(c2);
 const out=knnOutlier(c1,c2,Math.min(10,n-1)),mx=medianOf(c1),my=medianOf(c2),rad=new Float32Array(n);for(let i=0;i<n;i++)rad[i]=Math.hypot(c1[i]-mx,c2[i]-my);
 S.dimc={gen:S.gen,method,src,c1,c2,out,rad,u:rankNorm(c1),v:rankNorm(c2),input:info&&info.input||srcLabel(src),seconds:info&&info.seconds,quality};
 S.dimc.explain=dimExplain();
 S.dimcVer++;S.colorCache=null;S.sizeCache=null;S.glyphCache=null;S.miniCache=null;
 renderDimStatus();renderGlyphFields();if(S.tab==='Analysis')selCard();
}
/* outlier score: distance to the k-th nearest neighbour in the embedding, over its median (1 = typical density) */
function knnOutlier(x,y,k){
 const n=x.length,out=new Float32Array(n);if(n<3||k<1)return out;
 let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;for(let i=0;i<n;i++){if(x[i]<x0)x0=x[i];if(x[i]>x1)x1=x[i];if(y[i]<y0)y0=y[i];if(y[i]>y1)y1=y[i];}
 const area=Math.max(1e-12,(x1-x0||1e-6)*(y1-y0||1e-6)),h=Math.max(1e-9,Math.sqrt(area*k/n)),gw=Math.min(4096,Math.floor((x1-x0)/h)+1),gh=Math.min(4096,Math.floor((y1-y0)/h)+1);
 const cell=(v,o,g)=>Math.min(g-1,Math.max(0,Math.floor((v-o)/h))),head=new Int32Array(gw*gh).fill(-1),next=new Int32Array(n);
 for(let i=0;i<n;i++){const c=cell(y[i],y0,gh)*gw+cell(x[i],x0,gw);next[i]=head[c];head[c]=i;}
 const best=new Float64Array(k),maxR=Math.max(gw,gh);let i=0;
 const scan=(gx,gy)=>{if(gx<0||gy<0||gx>=gw||gy>=gh)return;for(let j=head[gy*gw+gx];j>=0;j=next[j]){if(j===i)continue;const d=(x[j]-x[i])**2+(y[j]-y[i])**2;if(d<best[k-1]){let p=k-1;while(p>0&&best[p-1]>d){best[p]=best[p-1];p--;}best[p]=d;}}};
 for(i=0;i<n;i++){
  best.fill(Infinity);const cx=cell(x[i],x0,gw),cy=cell(y[i],y0,gh);
  for(let r=0;r<=maxR;r++){
   if(r===0)scan(cx,cy);
   else{for(let gx=cx-r;gx<=cx+r;gx++){scan(gx,cy-r);scan(gx,cy+r);}for(let gy=cy-r+1;gy<=cy+r-1;gy++){scan(cx-r,gy);scan(cx+r,gy);}}
   if(best[k-1]<=r*h*r*h)break;
  }
  out[i]=Math.sqrt(best[k-1]);
 }
 const med=medianOf(out)||1;for(let i=0;i<n;i++)out[i]/=med;return out;
}
function rankNorm(a){const n=a.length,o=Array.from({length:n},(_,i)=>i).sort((p,q)=>a[p]-a[q]),r=new Float32Array(n);for(let k=0;k<n;k++)r[o[k]]=n>1?k/(n-1):.5;return r;}
/* which vertex fields each component follows: |Spearman ρ| for numbers, correlation ratio η for categories */
function dimExplain(){
 const D=S.dimc,n=D.c1.length,step=Math.max(1,Math.floor(n/4000)),idx=[];for(let i=0;i<n;i+=step)idx.push(i);
 const F=vertexFields().filter(f=>!/^embedding /.test(f.name)),ranks=a=>{const o=a.map((_,k)=>k).sort((p,q)=>a[p]-a[q]),r=new Float64Array(a.length);for(let k=0;k<o.length;){let j=k;while(j+1<o.length&&a[o[j+1]]===a[o[k]])j++;for(let t=k;t<=j;t++)r[o[t]]=(k+j)/2;k=j+1;}return r;};
 const corr=(a,b)=>{const n=a.length;let ma=0,mb=0;for(let i=0;i<n;i++){ma+=a[i];mb+=b[i];}ma/=n;mb/=n;let s=0,sa=0,sb=0;for(let i=0;i<n;i++){const x=a[i]-ma,y=b[i]-mb;s+=x*y;sa+=x*x;sb+=y*y;}return sa&&sb?s/Math.sqrt(sa*sb):0;};
 const res=[[],[]];
 for(const f of F.slice(0,40)){
  const vals=idx.map(i=>f.get(i)),keep=[];vals.forEach((v,k)=>{if(okVal(v))keep.push(k);});if(keep.length<12)continue;
  const nums=keep.map(k=>Number(vals[k])),isNum=nums.every(Number.isFinite);
  for(const[ci,C]of[[0,D.c1],[1,D.c2]]){
   const cs=keep.map(k=>C[idx[k]]);let s=0,how='';
   if(isNum){if(new Set(nums).size<3)continue;s=Math.abs(corr(ranks(nums),ranks(cs)));how='ρ';}
   else{const g=new Map();keep.forEach((k,t)=>{const key=String(vals[k]);let a=g.get(key);if(!a)g.set(key,a=[]);a.push(cs[t]);});if(g.size<2||g.size>40)continue;
    const m=cs.reduce((a,b)=>a+b,0)/cs.length,nn=cs.length,kk=g.size;if(nn-kk<5)continue;let tot=0,btw=0;for(const c of cs)tot+=(c-m)**2;for(const a of g.values()){const mg=a.reduce((x,y)=>x+y,0)/a.length;btw+=a.length*(mg-m)**2;}
    const e2=tot?btw/tot:0,adj=1-(1-e2)*(nn-1)/(nn-kk);s=Math.sqrt(Math.max(0,adj));how='η';} // η adjusted for the number of categories, so many small groups do not look related by chance
   res[ci].push({name:f.name,s,how});
  }
 }
 return res.map(r=>r.sort((a,b)=>b.s-a.s).filter(x=>x.s>=.3).slice(0,2));
}
const explainText=k=>{const e=dimReady()&&S.dimc.explain&&S.dimc.explain[k];return e&&e.length?' · follows '+e.map(x=>`${x.name} (${x.how} ${x.s.toFixed(2)})`).join(', '):'';};
function renderDimStatus(){
 const st=$('#dimstat'),ex=$('#dimexplain');if(!st)return;
 if(!dimReady()){st.textContent=S.dimPending?st.textContent:'not computed for this graph';ex.textContent='';return;}
 const D=S.dimc,q=D.quality;st.textContent=`${dimLabel(D.method)} of ${D.input}${D.seconds!==undefined?' · '+Charts.fmt(D.seconds,'s'):''}${q&&Number.isFinite(q.np)?' · neighbour recall '+q.np.toFixed(2):''}`;
 ex.textContent=['Embedding 1'+(explainText(0)||': no single field explains it'),'embedding 2'+(explainText(1)||': no single field explains it')].join(' · ');
}

/* ── colour and size from the components ── */
const BIV=[[58,74,90],[51,140,237],[231,102,36],[243,217,166]]; // low-low, high 1, high 2, high both
const bivRGB=(u,v)=>BIV[0].map((_,c)=>Math.round(BIV[0][c]*(1-u)*(1-v)+BIV[1][c]*u*(1-v)+BIV[2][c]*(1-u)*v+BIV[3][c]*u*v));
const BIVQ=Array.from({length:16},(_,a)=>Array.from({length:16},(_,b)=>`rgb(${bivRGB(a/15,b/15).join(',')})`));
function robustRange(a,plo,phi){const s=Float64Array.from(a).filter(Number.isFinite).sort();const lo=qSorted(s,plo),hi=qSorted(s,phi);return[lo,hi>lo?hi:lo+1e-12];}
function dimColours(m){
 const n=S.g.vertices.length;
 if(!dimReady()){if(!S.dimPending)computeDim(()=>{S.colorCache=null;});S.legend={note:`Computing the dimensions (${dimLabel($('#dimm').value)} of ${srcLabel($('#dims').value)}): change them under Dimensions ▾`};return new Array(n).fill(NONE);}
 const D=S.dimc,lab=`${dimLabel(D.method)} of ${D.input}`;
 if(m==='dim:biv'){S.legend={biv:true,title:`embedding 1 × 2 (${lab}; percentile ranks)`,xl:'embedding 1'+explainText(0),yl:'embedding 2'+explainText(1)};
  return Array.from({length:n},(_,i)=>BIVQ[Math.round(D.u[i]*15)][Math.round(D.v[i]*15)]);}
 const a=m==='dim:1'?D.c1:m==='dim:2'?D.c2:D.out,[lo,hi]=m==='dim:out'?[0,robustRange(a,0,.98)[1]]:robustRange(a,.02,.98),tr=m==='dim:out'?Math.sqrt:t=>t;
 S.legend={ramp:true,lo:Charts.fmt(lo),hi:Charts.fmt(hi),title:`${DIM_NAMES[m]} (${lab}${m==='dim:out'?'; 1 = typical density, √ scale':''})${m==='dim:1'?explainText(0):m==='dim:2'?explainText(1):''}`};
 return Array.from(a,x=>ramp(Math.round(tr(clamp01((x-lo)/(hi-lo)))*47)/47));
}
function bivLegend(lg,L){
 const s=el('span',undefined,lg);s.className='bivlegend';const cv=el('canvas',undefined,s);cv.width=cv.height=32;cv.setAttribute('aria-hidden','true');
 const c=cv.getContext('2d');for(let a=0;a<16;a++)for(let b=0;b<16;b++){c.fillStyle=BIVQ[a][b];c.fillRect(a*2,30-b*2,2,2);}
 const t=el('span',undefined,s);t.append('→ '+L.xl);el('br',undefined,t);t.append('↑ '+L.yl);
}
function dimSizeGetter(m){
 if(!dimReady()){if(!S.dimPending)computeDim(()=>{S.sizeCache=null;S.colorCache=null;});return null;}
 const D=S.dimc,a=m==='dim:1'?D.c1:m==='dim:2'?D.c2:m==='dim:out'?D.out:D.rad;return i=>a[i];
}

/* ── glyph signatures ── */
function glyphCandidates(){return vertexFields().filter(f=>!GLYPH_SKIP.has(f.name));}
/* up to 8 informative fields: numbers with 3+ values or categories with 2 to 16 values, filled in 30 %+ of
   vertices; imported fields before structural ones; ranked by their strongest relationship when the Data fields
   view has analysed the graph's vertices */
function autoGlyphFields(){
 const F=glyphCandidates().filter(f=>!EMB_FIELDS.includes(f.name)),n=S.g.vertices.length,step=Math.max(1,Math.floor(n/3000)),seen=Math.ceil(n/step),out=[];
 const rel=new Map();if(typeof FD!=='undefined'&&FD.res&&FD.res.fields){const r=FD.res,N=r.fields.length;r.fields.forEach((f,i)=>{let m=0;for(let j=0;j<N;j++)if(j!==i)m=Math.max(m,r.matrix[i*N+j]||0);rel.set(f,m);});}
 const structural=new Set(['degree','core number','local clustering']);
 for(const f of F){let fill=0,num=0,ints=0;const vals=new Set(),all=new Set();for(let i=0;i<n;i+=step){const v=f.get(i);if(!okVal(v))continue;fill++;const x=Number(v);if(Number.isFinite(x)){num++;if(Number.isInteger(x))ints++;}if(vals.size<=64)vals.add(String(v));all.add(String(v));}
  if(fill<seen*.3)continue;const isNum=num>=fill*.9;if(isNum?vals.size<3:vals.size<2||vals.size>16)continue;
  if(isNum&&ints===num&&all.size>=fill*.95&&!structural.has(f.name))continue; // a unique integer per vertex is an identifier
  out.push({name:f.name,s:(structural.has(f.name)?0:2)+(rel.get(f.name)||0)+fill/seen*.5});}
 out.sort((a,b)=>b.s-a.s);
 const r=typeof FD!=='undefined'&&FD.res&&FD.res.fields?FD.res:null,ix=f=>r?r.fields.indexOf(f):-1,pick=[];
 for(const x of out){if(pick.length>=8)break;const i=ix(x.name);if(r&&i>=0&&pick.some(p=>{const j=ix(p);return j>=0&&Math.max(r.matrix[i*r.fields.length+j]||0,r.matrix[j*r.fields.length+i]||0)>=.9;}))continue;
  if(/^net\./.test(x.name)&&!r)continue; // derived from a field already on the list
  pick.push(x.name);}
 // vertex-transitive and other uniform graphs leave nothing that varies: fall back on the embedding, which always does
 if(pick.length<3&&dimReady())for(const f of EMB_FIELDS)if(pick.length<8&&!pick.includes(f))pick.push(f);
 return pick;
}
function glyphAxis(f,n){
 const raw=new Array(n),v=new Float32Array(n).fill(NaN);let fill=0,num=0;
 for(let i=0;i<n;i++){const x=f.get(i);raw[i]=x;if(!okVal(x))continue;fill++;if(Number.isFinite(Number(x)))num++;}
 if(fill&&num>=fill*.9){
  const xs=[];for(let i=0;i<n;i++)if(okVal(raw[i])&&Number.isFinite(Number(raw[i])))xs.push(Number(raw[i]));xs.sort((a,b)=>a-b);
  const lo=qSorted(xs,.02),hi=qSorted(xs,.98),log=lo>0&&hi/lo>=1000,tr=log?Math.log10:x=>x,L=tr(lo),H=tr(hi),sp=H-L||1;
  for(let i=0;i<n;i++){const x=Number(raw[i]);if(okVal(raw[i])&&Number.isFinite(x))v[i]=clamp01((tr(log?Math.max(x,lo):x)-L)/sp);}
  return{name:f.name,kind:'num',v,raw,xs,log,med:clamp01((tr(qSorted(xs,.5))-L)/sp),scale:`${Charts.fmt(lo)} … ${Charts.fmt(hi)}${log?' (log)':''}`};
 }
 const cnt=new Map();for(let i=0;i<n;i++)if(okVal(raw[i])){const k=String(raw[i]);cnt.set(k,(cnt.get(k)||0)+1);}
 const byFreq=[...cnt.entries()].sort((a,b)=>b[1]-a[1]),top=byFreq.slice(0,15).map(e=>e[0]),hasOther=byFreq.length>15,keyOf=k=>top.includes(k)?k:'(other)';
 let order=hasOther?[...top,'(other)']:top,by='frequency, most common first';
 if(dimReady()){const s=new Map();for(let i=0;i<n;i++)if(okVal(raw[i])){const k=keyOf(String(raw[i]));const a=s.get(k)||[0,0];a[0]+=S.dimc.c1[i];a[1]++;s.set(k,a);}
  order=[...order].sort((a,b)=>(s.get(a)?s.get(a)[0]/s.get(a)[1]:0)-(s.get(b)?s.get(b)[0]/s.get(b)[1]:0));by='mean of embedding 1';}
 const pos=new Map(order.map((k,i)=>[k,order.length>1?i/(order.length-1):.5]));
 for(let i=0;i<n;i++)if(okVal(raw[i]))v[i]=pos.get(keyOf(String(raw[i])));
 return{name:f.name,kind:'cat',v,raw,cats:order,by,med:byFreq.length?pos.get(keyOf(byFreq[0][0])):.5,scale:`${order.length} categories by ${by}`};
}
function glyphData(fields){
 const want=fields||(S.glyph.auto?null:S.glyph.fields),flags=[S.gen,S.dimcVer,!!S.stats.coreNumbers,!!S.stats.localClustering].join('|');
 const names=want||(S.glyphAuto&&S.glyphAuto.flags===flags?S.glyphAuto.names:(S.glyphAuto={flags,names:autoGlyphFields()}).names);
 const key=flags+'|'+names.join('\u0001');S.glyphCaches=S.glyphCaches||new Map();if(S.glyphCaches.has(key))return S.glyphCaches.get(key);
 if(S.glyphCaches.size>6)S.glyphCaches.clear();
 const F=vertexFields(),n=S.g.vertices.length,axes=[];for(const nm of names){const f=F.find(x=>x.name===nm);if(f)axes.push(glyphAxis(f,n));}
 const D={key,axes,K:axes.length};S.glyphCaches.set(key,D);return D;
}
const glyphAngles=K=>Array.from({length:K},(_,k)=>-Math.PI/2+2*Math.PI*k/K);
/* geometry into anything with moveTo/lineTo/arc/closePath (a Path2D, or the SVG recorder below) */
function glyphShape(p,x,y,R,i,D,mode,ang){
 const K=D.K,r0=.14;
 if(mode==='rose'||K<3){const half=Math.PI/K*.82;for(let k=0;k<K;k++){const t=D.axes[k].v[i];if(!(t>=0))continue;const rr=R*(r0+(1-r0)*t);p.moveTo(x,y);p.arc(x,y,rr,ang[k]-half,ang[k]+half);p.closePath();}}
 else{for(let k=0;k<K;k++){const t=D.axes[k].v[i],rr=R*(r0+(1-r0)*(t>=0?t:0)),px=x+Math.cos(ang[k])*rr,py=y+Math.sin(ang[k])*rr;if(k)p.lineTo(px,py);else p.moveTo(px,py);}p.closePath();}
}
class SvgPath{constructor(){this.d=[];this.x=0;this.y=0;}
 moveTo(x,y){this.d.push(`M${x.toFixed(1)} ${y.toFixed(1)}`);this.x=x;this.y=y;}
 lineTo(x,y){this.d.push(`L${x.toFixed(1)} ${y.toFixed(1)}`);this.x=x;this.y=y;}
 arc(cx,cy,r,a0,a1){const sx=cx+r*Math.cos(a0),sy=cy+r*Math.sin(a0),ex=cx+r*Math.cos(a1),ey=cy+r*Math.sin(a1);this.d.push(`L${sx.toFixed(1)} ${sy.toFixed(1)}A${r.toFixed(1)} ${r.toFixed(1)} 0 ${a1-a0>Math.PI?1:0} 1 ${ex.toFixed(1)} ${ey.toFixed(1)}`);this.x=ex;this.y=ey;}
 closePath(){this.d.push('Z');}toString(){return this.d.join('');}}
/* which vertices get glyphs, and how big: everything in view up to the limit, sized to the space each one has */
function glyphPlan(X,Y,w,h){
 const n=X.length;let vis=[];for(let i=0;i<n;i++)if(X[i]>-30&&X[i]<w+30&&Y[i]>-30&&Y[i]<h+30)vis.push(i);let note='';
 if(vis.length>GLYPH_MAX){const keep=new Set();if(S.pin>=0)keep.add(S.pin);if(S.hover>=0)keep.add(S.hover);for(const i of S.sel){if(keep.size>=GLYPH_MAX)break;keep.add(i);}
  note=`${I(vis.length)} vertices in view (limit ${I(GLYPH_MAX)}): ${keep.size?'glyphs for the pinned, hovered and selected ones; ':''}zoom in or select to see more`;vis=vis.filter(i=>keep.has(i));}
 const R=Math.max(7,Math.min(30,.42*Math.sqrt(w*h/Math.max(1,vis.length))))*Math.sqrt(S.vsize);
 return{vis,R,note};
}
function drawGlyphs(c,X,Y,w,h){
 const G=S.glyph;if(G.mode==='off'||!S.g)return'';const D=glyphData();if(!D.K){if(G.auto&&!dimReady()){if(!S.dimPending)computeDim();return'no vertex field varies here: computing the dimensions to use as glyph axes…';}return'no field qualifies: choose fields under Dimensions ▾';}
 const{vis,R,note}=glyphPlan(X,Y,w,h),{cols}=colours(),ang=glyphAngles(D.K),by=new Map();
 for(const i of vis){let a=by.get(cols[i]);if(!a)by.set(cols[i],a=[]);a.push(i);}
 c.save();c.lineJoin='round';
 if(R>=12){c.strokeStyle='rgba(142,166,184,.2)';c.lineWidth=.8;c.beginPath();for(const i of vis){c.moveTo(X[i]+R,Y[i]);c.arc(X[i],Y[i],R,0,6.2832);}c.stroke();}
 for(const[col,idx]of by){const p=new Path2D();for(const i of idx)glyphShape(p,X[i],Y[i],R,i,D,G.mode,ang);
  c.globalAlpha=G.mode==='rose'?.6:.24;c.fillStyle=col;c.fill(p);c.globalAlpha=.92;c.strokeStyle=col;c.lineWidth=1;c.stroke(p);}
 c.restore();return note;
}
function glyphSvgPaths(X,Y,w,h){
 const G=S.glyph;if(G.mode==='off'||!S.g)return[];const D=glyphData();if(!D.K)return[];
 const{vis,R}=glyphPlan(X,Y,w,h),{cols}=colours(),ang=glyphAngles(D.K),by=new Map();for(const i of vis){let a=by.get(cols[i]);if(!a)by.set(cols[i],a=[]);a.push(i);}
 const out=[];for(const[col,idx]of by){const p=new SvgPath();for(const i of idx)glyphShape(p,X[i],Y[i],R,i,D,G.mode,ang);out.push(`<path d="${p}" fill="${col}" fill-opacity="${G.mode==='rose'?.6:.24}" stroke="${col}" stroke-opacity=".92" stroke-width="1" stroke-linejoin="round"/>`);}
 return out;
}
/* an SVG signature: axes, labels and one polygon per series (vertex, selection, median) */
const SVGNS='http://www.w3.org/2000/svg';
function svgEl(tag,attrs,parent){const e=document.createElementNS(SVGNS,tag);for(const k in attrs)e.setAttribute(k,attrs[k]);if(parent)parent.append(e);return e;}
function glyphSVG(D,series,{size=170,labels=true}={}){
 const pad=labels?92:6,W=size+2*pad,H=size+(labels?34:12),cx=W/2,cy=H/2,R=size/2-4,ang=glyphAngles(D.K),r0=.14;
 const svg=svgEl('svg',{viewBox:`0 0 ${W} ${H}`,width:W,height:H,role:'img','aria-label':'Signature over '+D.axes.map(a=>a.name).join(', ')});
 svgEl('circle',{cx,cy,r:R,fill:'none',stroke:'#2b4558'},svg);svgEl('circle',{cx,cy,r:R*(r0+(1-r0)*.5),fill:'none',stroke:'#1c3242','stroke-dasharray':'2 3'},svg);
 D.axes.forEach((a,k)=>{const x=cx+Math.cos(ang[k])*R,y=cy+Math.sin(ang[k])*R;svgEl('line',{x1:cx,y1:cy,x2:x,y2:y,stroke:'#1f3647'},svg);
  if(labels){const lx=cx+Math.cos(ang[k])*(R+7),ly=cy+Math.sin(ang[k])*(R+7),co=Math.cos(ang[k]),t=svgEl('text',{x:lx,y:ly+3.5,'text-anchor':Math.abs(co)<.3?'middle':co>0?'start':'end','font-size':10.5,fill:'#a9bfcf','font-family':'ui-monospace,Menlo,monospace'},svg);t.textContent=a.name.length>14?a.name.slice(0,13)+'…':a.name;
   const ti=svgEl('title',{},t);ti.textContent=`${a.name}: ${a.scale}`;}});
 for(const s of series){const pts=s.vals.map((t,k)=>{const rr=R*(r0+(1-r0)*(Number.isFinite(t)?clamp01(t):0));return`${(cx+Math.cos(ang[k])*rr).toFixed(1)},${(cy+Math.sin(ang[k])*rr).toFixed(1)}`;}).join(' ');
  svgEl('polygon',{points:pts,fill:s.fill?s.colour:'none','fill-opacity':s.fill?.28:0,stroke:s.colour,'stroke-width':s.width||1.6,'stroke-dasharray':s.dash||'','stroke-linejoin':'round'},svg);}
 return svg;
}
const glyphMedian=D=>D.axes.map(a=>a.med);
function seriesFor(D,idx){ // per-axis median of a set of vertices (categories: the most common one)
 return D.axes.map(a=>{if(a.kind==='num'){const s=[];for(const i of idx){const t=a.v[i];if(t>=0)s.push(t);}s.sort((x,y)=>x-y);return s.length?qSorted(s,.5):NaN;}
  const c=new Map();for(const i of idx){const t=a.v[i];if(t>=0)c.set(t,(c.get(t)||0)+1);}let best=NaN,bc=-1;for(const[t,k]of c)if(k>bc){bc=k;best=t;}return best;});
}
const pctOf=(a,x)=>{let lo=0,hi=a.xs.length;while(lo<hi){const m=lo+hi>>1;if(a.xs[m]<x)lo=m+1;else hi=m;}return Math.round(100*lo/Math.max(1,a.xs.length-1));};
function glyphTip(i){
 if(S.glyph.mode==='off'||!S.g)return'';const D=glyphData();if(!D.K)return'';
 return'\n— glyph —\n'+D.axes.map(a=>{const x=a.raw[i];if(!okVal(x))return`${a.name}: (missing)`;return a.kind==='num'?`${a.name}: ${Charts.fmt(Number(x))} (p${pctOf(a,Number(x))})`:`${a.name}: ${x}`;}).join('\n');
}
function glyphInspector(box,i){
 if(S.glyph.mode==='off')return;const D=glyphData();if(D.K<3)return;
 el('div','Signature: this vertex against the median',box).className='ins-sub';
 const col=colours().cols[i],svg=glyphSVG(D,[{vals:glyphMedian(D),colour:'#8ea6b8',dash:'4 3',width:1.2},{vals:D.axes.map(a=>a.v[i]),colour:col,fill:true}],{size:150});
 svg.setAttribute('aria-label',`Signature of ${S.g.vertices[i].label??'v'+i}: `+D.axes.map(a=>`${a.name} ${okVal(a.raw[i])?a.raw[i]:'missing'}`).join(', '));box.append(svg);
}
function selSignature(card){
 const host=$('#selsig');if(!host)return;host.replaceChildren();const k=S.sel.size;if(!k||!S.g)return;
 const names=S.glyph.mode!=='off'&&!S.glyph.auto?S.glyph.fields:null,D=glyphData(names);if(D.K<3){host.hidden=true;return;}host.hidden=false;
 el('h4','Signature: selection median against all vertices',host);
 const svg=glyphSVG(D,[{vals:glyphMedian(D),colour:'#8ea6b8',dash:'4 3',width:1.2},{vals:seriesFor(D,S.sel),colour:'#e76624',fill:true}],{size:170});
 svg.setAttribute('aria-label','Selection signature: '+D.axes.map((a,j)=>a.name).join(', '));host.append(svg);
 const lg=el('div',undefined,host);lg.className='legendrow mono';const a=el('span',undefined,lg),b=el('span',undefined,lg);const sa=el('i',undefined,a);sa.className='swline';sa.style.borderColor='#e76624';a.append('selection ('+I(k)+')');const sb=el('i',undefined,b);sb.className='swline dash';sb.style.borderColor='#8ea6b8';b.append('all vertices');
 el('p','Each axis runs from the field’s 2nd to its 98th percentile (log scale for numbers spanning three decades); categories sit in the order named in the axis tooltip.',host).className='hint';
}
function renderGlyphKey(note){
 const box=$('#glyphkey');if(!box)return;const on=S.glyph.mode!=='off'&&S.g&&S.tab==='Graph';
 if(!on){if(!box.hidden)box.hidden=true;return;}
 const D=glyphData(),key=D.key+'|'+S.glyph.mode+'|'+note+'|'+!!S.glyphKeyMin;if(box.__k===key&&!box.hidden)return;box.__k=key;box.hidden=false;box.replaceChildren();
 const head=el('div',undefined,box);head.className='gk-head';el('b','Glyph',head);el('span',S.glyph.mode==='rose'?'one wedge per field':'star through every field',head).className='hint';
 const mn=el('button',S.glyphKeyMin?'+':'−',head);mn.setAttribute('aria-label',S.glyphKeyMin?'Show the glyph key':'Collapse the glyph key');mn.setAttribute('aria-expanded',String(!S.glyphKeyMin));mn.onclick=()=>{S.glyphKeyMin=!S.glyphKeyMin;box.__k='';};
 const x=el('button','×',head);x.setAttribute('aria-label','Turn glyphs off');x.onclick=()=>{S.glyph.mode='off';$('#glyphmode').value='off';savePrefs();};
 if(S.glyphKeyMin)return;
 if(!D.K){el('p',note,box).className='hint';return;}
 box.append(glyphSVG(D,[{vals:glyphMedian(D),colour:'#8ea6b8',fill:true}],{size:118}));
 el('p','Grey: the median vertex. Hover a vertex for its values; pin it to compare.'+(note?' '+note:''),box).className='hint';
}

/* ── controls ── */
function renderGlyphFields(){
 const box=$('#glyphfields');if(!box||!S.g)return;box.replaceChildren();
 const F=glyphCandidates(),cur=new Set(glyphData().axes.map(a=>a.name));
 for(const f of F.slice(0,40)){const l=el('label',undefined,box),cb=el('input',undefined,l);cb.type='checkbox';cb.value=f.name;cb.checked=cur.has(f.name);l.append(' '+f.name);
  cb.onchange=()=>{const pick=[...box.querySelectorAll('input:checked')].map(x=>x.value);S.glyph.auto=false;S.glyph.fields=pick.slice(0,12);if(pick.length>12)toast('Glyphs use at most 12 fields','warn');if(S.glyph.mode==='off'){S.glyph.mode='star';$('#glyphmode').value='star';}$('#glyphauto').setAttribute('aria-pressed','false');savePrefs();};}
 $('#glyphauto').setAttribute('aria-pressed',String(S.glyph.auto));
}
function mapEveryChannel(){
 if(!S.g)return;const n=S.g.vertices.length;
 if(!dimReady()&&$('#dimm').value==='pca'&&n<=20000&&!S.dimTouched)$('#dimm').value='umap';
 const go=()=>{
  $('#cmode').value='dim:biv';S.colorCache=null;
  S.sizeBy='dim:out';sizeOptions();$('#sizeby').value='dim:out';S.sizeBy='dim:out';S.sizeCache=null;
  S.glyph.mode=S.glyph.mode==='off'?'star':S.glyph.mode;$('#glyphmode').value=S.glyph.mode;S.glyphAuto=null;renderGlyphFields();
  const D=glyphData();savePrefs();show('Graph');
  toast(`Colour: embedding 1 × 2 · size: outlier score · glyphs: ${D.K} field${D.K===1?'':'s'}${D.K?' ('+D.axes.map(a=>a.name).join(', ')+')':''}`);
 };
 if(dimReady())go();else computeDim(go);
}
function channelsReset(){ // a new graph
 S.glyphAuto=null;S.glyphCaches=null;
 if(!S.glyph.auto&&S.glyph.fields.length){const names=new Set(glyphCandidates().map(f=>f.name));if(!S.glyph.fields.some(f=>names.has(f))){S.glyph.auto=true;S.glyph.fields=[];}}
 renderDimStatus();renderGlyphFields();
}
{
 const fill=(sel,list)=>{for(const[v,l]of list)el('option',l,sel).value=v;};fill($('#dimm'),DIM_METHODS);fill($('#dims'),DIM_SRC);
 $('#dimm').onchange=$('#dims').onchange=()=>{S.dimTouched=true;savePrefs();};
 $('#dimrun').onclick=()=>computeDim(()=>{const m=$('#cmode').value;if(!m.startsWith('dim:')){$('#cmode').value='dim:biv';S.colorCache=null;}toast('Dimensions ready: colour, size, glyphs and queries can use embedding 1, 2 and the outlier score');});
 $('#glyphmode').onchange=e=>{S.glyph.mode=e.target.value;renderGlyphFields();savePrefs();};
 $('#glyphauto').onclick=()=>{S.glyph.auto=true;S.glyph.fields=[];S.glyphAuto=null;if(S.glyph.mode==='off'){S.glyph.mode='star';$('#glyphmode').value='star';}renderGlyphFields();savePrefs();};
 $('#glyphnone').onclick=()=>{S.glyph.mode='off';$('#glyphmode').value='off';savePrefs();};
 $('#mapall').onclick=mapEveryChannel;
 try{const p=JSON.parse(localStorage.getItem(PREF_KEY)||'null');
  if(p&&p.glyph&&typeof p.glyph==='object'){const g=p.glyph;if(['off','star','rose'].includes(g.mode))S.glyph.mode=g.mode;S.glyph.auto=g.auto!==false;S.glyph.fields=Array.isArray(g.fields)?g.fields.filter(x=>typeof x==='string').slice(0,12):[];$('#glyphmode').value=S.glyph.mode;}
  if(p&&p.dim&&typeof p.dim==='object'){if(DIM_METHODS.some(d=>d[0]===p.dim.m))$('#dimm').value=p.dim.m;if(DIM_SRC.some(d=>d[0]===p.dim.s))$('#dims').value=p.dim.s;S.dimTouched=!!p.dim.touched;}
 }catch{}
}

/* ── field signatures (Data fields view): each field's relationships to all the others, as a rose ── */
function drawFieldSignatures(){
 const host=$('#fsig');if(!host||typeof FD==='undefined'||!FD.res)return;const r=FD.res,N=r.fields.length,ord=r.order;
 const key=[r.rows,r.seconds,r.fields.join('\u0001'),FD.lens,FD.sel?FD.sel.a+'\u0001'+FD.sel.b:''].join('|');if(host.__k===key)return;host.__k=key;host.replaceChildren();
 const lens=FD.lens==='stability'?'stability':FD.lens==='determines'?'how much it determines':'relationship';
 const vf=S.g?new Set(vertexFields().map(f=>f.name)):new Set(),useBtn=$('#fsigglyph');
 for(let a=0;a<N;a++){
  const i=ord[a],others=ord.filter(j=>j!==i),vals=others.map(j=>Math.max(0,Math.min(1,lensValue(i,j)||0)));
  let best=-1,bv=-1,sum=0;others.forEach((j,t)=>{sum+=vals[t];if(vals[t]>bv){bv=vals[t];best=j;}});
  const fig=el('button',undefined,host);fig.className='fsigcell'+(FD.sel&&(r.fields[i]===FD.sel.a||r.fields[i]===FD.sel.b)?' cur':'');fig.type='button';
  const S0=84,c0=S0/2,R=S0/2-3,K=others.length,half=Math.PI/Math.max(1,K)*.86,svg=svgEl('svg',{viewBox:`0 0 ${S0} ${S0}`,width:S0,height:S0,'aria-hidden':'true'},fig);
  svgEl('circle',{cx:c0,cy:c0,r:R,fill:'none',stroke:'#1f3647'},svg);
  others.forEach((j,t)=>{const v=vals[t];if(v<.02)return;const a0=-Math.PI/2+2*Math.PI*t/K-half,a1=a0+2*half,rr=R*(.12+.88*Math.sqrt(v)),p=new SvgPath();p.moveTo(c0,c0);p.arc(c0,c0,rr,a0,a1);p.closePath();
   svgEl('path',{d:String(p),fill:ramp(Math.pow(v,.6)),stroke:j===best?'#ffd183':'none','stroke-width':j===best?1:0},svg);});
  svgEl('circle',{cx:c0,cy:c0,r:2.2,fill:'#8ea6b8'},svg);
  const nm=el('span',r.fields[i],fig);nm.className='fsigname';
  el('small',best>=0&&bv>=.02?`→ ${r.fields[best]} ${bv.toFixed(2)}`:'no strong partner',fig);
  fig.title=`${r.fields[i]}: ${lens} with each other field, in matrix order (wedge area ∝ value). Strongest: ${best>=0?r.fields[best]+' '+bv.toFixed(2):'none'}; mean ${(sum/Math.max(1,K)).toFixed(2)}. Click to open the pair.`;
  fig.setAttribute('aria-label',`${r.fields[i]}, strongest ${lens}: ${best>=0?r.fields[best]+' '+bv.toFixed(2):'none'}`);
  fig.onclick=()=>{if(best>=0)selectPair(r.fields[i],r.fields[best]);};
 }
 const usable=r.fields.filter(f=>vf.has(f));useBtn.disabled=usable.length<3;
 useBtn.title=usable.length<3?'These fields are not fields of the graph’s vertices (analyse the graph vertices, or import with node attributes)':'Draw a glyph on every vertex over the most related of these fields';
}
function glyphFromFields(){
 const r=FD.res;if(!r||!S.g)return;const N=r.fields.length,vf=new Set(vertexFields().map(f=>f.name));
 const ranked=r.fields.map((f,i)=>{let s=0;for(let j=0;j<N;j++)if(j!==i)s+=r.matrix[i*N+j]||0;return{f,i,s};}).filter(x=>vf.has(x.f)&&!GLYPH_SKIP.has(x.f)).sort((a,b)=>b.s-a.s),cent=[],used=[];
 for(const x of ranked){if(cent.length>=8)break;if(used.some(j=>Math.max(r.matrix[x.i*N+j]||0,r.matrix[j*N+x.i]||0)>=.9))continue;cent.push(x.f);used.push(x.i);} // skip near-copies (role and net.role)
 if(cent.length<3)return toast('Fewer than three of these fields belong to the graph’s vertices','warn');
 S.glyph={mode:S.glyph.mode==='off'?'star':S.glyph.mode,auto:false,fields:cent};$('#glyphmode').value=S.glyph.mode;renderGlyphFields();savePrefs();show('Graph');
 toast('Glyphs: '+cent.join(', '));
}
$('#fsigglyph').onclick=glyphFromFields;
