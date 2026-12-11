/* Field relationships for tabular data (from Dabaru's VIX engine, made exact and bias-aware).
   Profiles every field, encodes it (quantile bins for numbers and times, top categories otherwise), and scores every pair
   by normalised mutual information corrected for chance (shuffled baseline), weighted by coverage. Adds uncertainty
   coefficients (does A determine B?), Spearman ρ for numeric pairs, split-half stability, PMI value pairs,
   rule violations ("contradictions"), a greedy field bundle, plain-language insights and mapping suggestions.
   Input: {columns:[name], rows:[[value]]}, values number | string | boolean | null. */
const FieldML=(()=>{
const DATE=/^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?$/;
const LN2=Math.LN2,empty=v=>v===null||v===undefined||v===''||(typeof v==='number'&&!Number.isFinite(v));
const asNum=v=>{if(typeof v==='number')return v;if(typeof v==='boolean')return v?1:0;if(typeof v!=='string')return NaN;const s=v.trim();if(!s)return NaN;if(/^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(s))return Number(s);if(/^[+-]?\d+,\d+$/.test(s))return Number(s.replace(',','.'));return NaN;};
const asTime=v=>typeof v==='string'&&DATE.test(v.trim())?Date.parse(v.trim().replace(' ','T')):NaN;
const hash=i=>{let h=Math.imul(i^0x9e3779b9,0x85ebca6b);h^=h>>>13;h=Math.imul(h,0xc2b2ae35);return(h^h>>>16)>>>0;};
function sample(n,max){if(n<=max)return Int32Array.from({length:n},(_,i)=>i);const out=new Int32Array(max),step=n/max;for(let i=0;i<max;i++)out[i]=Math.floor(i*step);return out;}

/* ── profile and encoder of one field ── */
function encodeField(name,vals){
 const R=vals.length;let filled=0,nums=0,times=0;const freq=new Map();
 for(const v of vals){if(empty(v))continue;filled++;if(Number.isFinite(asNum(v)))nums++;else if(Number.isFinite(asTime(v)))times++;
  if(freq.size<200000){const k=typeof v==='string'?v.trim():String(v);freq.set(k,(freq.get(k)||0)+1);}}
 const distinct=freq.size,cov=filled/Math.max(1,R);
 let type=!filled?'empty':nums>=filled*.9?'numeric':times+nums>=filled*.9&&times>0?'time':'categorical';
 if(type==='categorical'&&distinct>=filled*.9&&distinct>30)type='id';
 if(type==='numeric'&&distinct>=filled*.98&&distinct>1000&&[...freq.keys()].slice(0,200).every(k=>/^\d+$/.test(k)))type='id';
 const codes=new Uint16Array(R);let labels=['missing'],K=1,stats=null;
 if(type==='numeric'||type==='time'){
  const f=type==='time'?v=>{const t=asTime(v);return Number.isFinite(t)?t:asNum(v);}:asNum;
  const xs=[];for(const v of vals){if(empty(v))continue;const x=f(v);if(Number.isFinite(x))xs.push(x);}
  xs.sort((a,b)=>a-b);const n=xs.length;
  let mean=0;for(const x of xs)mean+=x/n;let m2=0;for(const x of xs)m2+=(x-mean)**2;
  stats={min:xs[0],max:xs[n-1],mean,std:Math.sqrt(m2/Math.max(1,n-1)),q1:xs[Math.floor(.25*(n-1))],median:xs[Math.floor(.5*(n-1))],q3:xs[Math.floor(.75*(n-1))]};
  const B=Math.min(16,distinct),edges=[];for(let b=1;b<B;b++){const e=xs[Math.min(n-1,Math.floor(b/B*n))];if(!edges.length||e>edges[edges.length-1])edges.push(e);}
  const fmt=x=>type==='time'?new Date(x).toISOString().slice(0,16).replace('T',' '):Math.abs(x)>=1e4||Math.abs(x)<1e-3&&x!==0?x.toExponential(2):+x.toPrecision(4)+'';
  labels=['missing'];for(let b=0;b<=edges.length;b++)labels.push(b===0?'< '+fmt(edges[0]??stats.max):b===edges.length?'≥ '+fmt(edges[b-1]):fmt(edges[b-1])+' … '+fmt(edges[b]));
  if(!edges.length)labels=['missing',fmt(stats.min)];
  K=labels.length;
  for(let r=0;r<R;r++){const v=vals[r];if(empty(v))continue;const x=f(v);if(!Number.isFinite(x))continue;let lo=0,hi=edges.length;while(lo<hi){const mid=(lo+hi)>>1;if(x<edges[mid])hi=mid;else lo=mid+1;}codes[r]=1+lo;}
  return{name,type,filled,coverage:cov,distinct,stats,codes,K,labels,num:f,top:[]};
 }
 const top=[...freq.entries()].sort((a,b)=>b[1]-a[1]),keep=top.slice(0,1022),map=new Map();keep.forEach(([k],i)=>map.set(k,i+1));
 labels=['missing',...keep.map(([k])=>k)];const other=keep.length<top.length;if(other)labels.push('(other)');K=labels.length;
 for(let r=0;r<R;r++){const v=vals[r];if(empty(v))continue;const k=typeof v==='string'?v.trim():String(v);codes[r]=map.get(k)||(other?K-1:0);}
 return{name,type,filled,coverage:cov,distinct,stats:null,codes,K,labels,top:top.slice(0,6).map(([k,c])=>({v:k,c}))};
}
function entropy(counts,R){let H=0;for(const c of counts)if(c){const p=c/R;H-=p*Math.log2(p);}return H;}
function roleHint(f){
 if(f.type==='empty')return'empty';if(f.type==='id')return'identifier (label or vertex id)';if(f.type==='time')return'time (dimension)';
 if(f.distinct<=2)return'binary flag (colour, filter)';
 if(f.type==='numeric')return f.distinct<8?'level or enum (colour)':'measure (dimension, size)';
 return f.distinct<=12?'category (colour)':f.distinct<=64?'category (group)':'high-cardinality text';
}
/* mutual information of two code columns over the given rows (B read through rowsB: a permutation gives the null) */
function mutual(A,B,rows,buf,rowsB=rows){
 // joint counts in a reused dense buffer; only the touched cells are visited and cleared
 const KA=A.K,KB=B.K,R=rows.length,J=buf.J.length>=KA*KB?buf.J:(buf.J=new Int32Array(KA*KB)),T=buf.T.length>=R?buf.T:(buf.T=new Int32Array(R));
 const ca=new Int32Array(KA),cb=new Int32Array(KB),a=A.codes,b=B.codes;let nt=0;
 for(let t=0;t<R;t++){const x=a[rows[t]],y=b[rowsB[t]],k=x*KB+y;if(!J[k])T[nt++]=k;J[k]++;ca[x]++;cb[y]++;}
 let mi=0;const nz=nt;for(let q=0;q<nt;q++){const k=T[q],c=J[k],x=(k/KB)|0,y=k-x*KB;mi+=c/R*Math.log2(c*R/(ca[x]*cb[y]));J[k]=0;}
 return{mi,Ha:entropy(ca,R),Hb:entropy(cb,R)};
}
/* chance-corrected: subtract the mean mutual information of B shuffled against A (two fixed permutations). Sparse,
   high-cardinality pairs have large raw MI even when independent; this removes it (a cheap adjusted MI) */
function adjusted(A,B,rows,buf,perms){
 const r=mutual(A,B,rows,buf);let base=0;for(const P of perms)base+=mutual(A,B,rows,buf,P).mi;base/=perms.length;
 return{mi:Math.max(0,r.mi-base),raw:r.mi,base,Ha:r.Ha,Hb:r.Hb};
}
function shuffled(rows,seed){const P=Int32Array.from(rows);let s=seed>>>0||1;for(let i=P.length-1;i>0;i--){s=Math.imul(s^s>>>15,2246822519)+0x9e3779b9>>>0;const j=s%(i+1);const t=P[i];P[i]=P[j];P[j]=t;}return P;}
function spearman(A,B,rows){
 const xs=[],ys=[];for(const r of rows){const x=A.codes[r],y=B.codes[r];if(!x||!y)continue;xs.push(A.raw[r]);ys.push(B.raw[r]);}
 const n=xs.length;if(n<8)return null;
 const rank=v=>{const o=[...v.keys()].sort((p,q)=>v[p]-v[q]),rk=new Float64Array(n);for(let i=0;i<n;){let j=i;while(j+1<n&&v[o[j+1]]===v[o[i]])j++;for(let t=i;t<=j;t++)rk[o[t]]=(i+j)/2;i=j+1;}return rk;};
 const ra=rank(xs),rb=rank(ys),m=(n-1)/2;let s=0,p=0,q=0;for(let i=0;i<n;i++){const a=ra[i]-m,b=rb[i]-m;s+=a*b;p+=a*a;q+=b*b;}return p&&q?s/Math.sqrt(p*q):null;
}

/* ── full analysis ── */
function analyze(table,opt={},progress){
 const t0=Date.now(),R0=table.rows.length,rowsAll=sample(R0,opt.maxRows||20000),R=rowsAll.length,cols=table.columns;
 const tick=m=>progress&&progress(m);
 tick('profiling '+cols.length+' fields');
 const F=cols.map((name,c)=>{const vals=new Array(R);for(let i=0;i<R;i++){const v=table.rows[rowsAll[i]][c];vals[i]=Array.isArray(v)?(v.length?v.join(','):null):v;}const f=encodeField(name,vals);f.col=c;
  if(f.num){f.raw=new Float64Array(R);for(let i=0;i<R;i++){const x=empty(vals[i])?NaN:f.num(vals[i]);f.raw[i]=x;}}
  const cnt=new Int32Array(f.K);for(const x of f.codes)cnt[x]++;f.H=entropy(cnt,R);f.hint=roleHint(f);return f;});
 const idx=Int32Array.from({length:R},(_,i)=>i);
 let use=F.filter(f=>f.type!=='empty'&&f.H>1e-9&&(opt.includeIds||f.type!=='id'));
 if(opt.fields&&opt.fields.length){const want=new Set(opt.fields);use=F.filter(f=>want.has(f.name)&&f.type!=='empty');}
 const cap=opt.maxFields||48;if(use.length>cap)use=use.sort((a,b)=>b.coverage*b.H-a.coverage*a.H).slice(0,cap).sort((a,b)=>a.col-b.col);
 const N=use.length,M=new Float32Array(N*N),ST=new Float32Array(N*N),UA=new Float32Array(N*N),pairs=[],buf={J:new Int32Array(1),T:new Int32Array(1)};
 const half=[[],[]];for(let i=0;i<R;i++)half[hash(i)&1].push(i);const H0=Int32Array.from(half[0]),H1=Int32Array.from(half[1]);
 const PA=[shuffled(idx,11),shuffled(idx,23)],P0=[shuffled(H0,31)],P1=[shuffled(H1,47)];
 // adjusted for chance in the AMI form (MI − E)/(max − E): 0 for independence, 1 for a perfect relationship
 const adj=(mi,base,max)=>max-base>1e-12?Math.max(0,Math.min(1,mi/(max-base))):0,nmi=r=>r.Ha>0&&r.Hb>0?adj(r.mi,r.base,Math.sqrt(r.Ha*r.Hb)):0;
 let done=0;const total=N*(N-1)/2;
 for(let i=0;i<N;i++){M[i*N+i]=1;ST[i*N+i]=1;
  for(let j=i+1;j<N;j++){
   const A=use[i],B=use[j],r=adjusted(A,B,idx,buf,PA),cov=Math.sqrt(Math.max(1e-4,A.coverage)*Math.max(1e-4,B.coverage)),s=nmi(r)*cov;
   const h0=nmi(adjusted(A,B,H0,buf,P0))*cov,h1=nmi(adjusted(A,B,H1,buf,P1))*cov,stab=Math.max(0,1-Math.abs(h0-h1)/Math.max(h0,h1,.05));
   const uab=r.Hb>0?adj(r.mi,r.base,r.Hb):0,uba=r.Ha>0?adj(r.mi,r.base,r.Ha):0;
   M[i*N+j]=M[j*N+i]=s;ST[i*N+j]=ST[j*N+i]=stab;UA[i*N+j]=uab;UA[j*N+i]=uba;
   let both=0;for(let k=0;k<R;k++)if(A.codes[k]&&B.codes[k])both++;
   const numA=A.type==='numeric'||A.type==='time',numB=B.type==='numeric'||B.type==='time',kind=numA&&numB?'num↔num':!numA&&!numB?'cat↔cat':'cat↔num';
   pairs.push({a:A.name,b:B.name,i,j,score:s,nmi:nmi(r),mi:r.mi,coverage:both/R,stability:stab,aToB:uab,bToA:uba,kind,rho:kind==='num↔num'?spearman(A,B,idx):null});
   if(++done%64===0)tick(`relationships ${done} of ${total}`);
  }}
 pairs.sort((p,q)=>q.score-p.score);
 const influence=use.map((f,i)=>{let s=0;for(let j=0;j<N;j++)if(j!==i)s+=M[i*N+j];return{field:f.name,score:s};});
 // seriation: order fields by the Fiedler vector of the similarity graph so related fields sit together
 let order=use.map((_,i)=>i);
 if(N>2&&typeof Embed!=='undefined'){try{const deg=new Float64Array(N);for(let i=0;i<N;i++)for(let j=0;j<N;j++)if(i!==j)deg[i]+=M[i*N+j]+1e-6;
  const s=Float64Array.from(deg,d=>1/Math.sqrt(d)),mul=v=>{const o=new Float64Array(N);for(let i=0;i<N;i++){let a=0;for(let j=0;j<N;j++)if(i!==j)a+=(M[i*N+j]+1e-6)*s[j]*v[j];o[i]=s[i]*a;}return o;};
  const q0=Float64Array.from(deg,d=>Math.sqrt(d)),nq=Math.hypot(...q0);for(let i=0;i<N;i++)q0[i]/=nq;
  const e=Embed.eigs(N,mul,1,{which:'LA',deflate:[q0]});if(e.vectors[0]){const f=Float64Array.from(e.vectors[0],(x,i)=>x*s[i]);order.sort((a,b)=>f[a]-f[b]);}}catch{}}
 const profiles=F.map(f=>({name:f.name,type:f.type,coverage:f.coverage,distinct:f.distinct,entropy:f.H,hint:f.hint,stats:f.stats,top:f.top,used:use.includes(f)}));
 const res={rows:R0,rowsUsed:R,fields:use.map(f=>f.name),matrix:M,stability:ST,uncertainty:UA,order,pairs:pairs.slice(0,400),influence,profiles,seconds:(Date.now()-t0)/1000};
 res.insights=insights(res);res.suggest=suggest(res,use);
 return{res,enc:{F,use,idx}};
}
function sentence(p){
 const pct=x=>Math.round(x*100)+'%';
 if(p.aToB>=.98&&p.bToA>=.98)return`${p.a} and ${p.b} are one-to-one: each value of one fixes the other`;
 if(p.aToB>=.95)return`${p.a} determines ${p.b} (uncertainty coefficient ${p.aToB.toFixed(2)})`;
 if(p.bToA>=.95)return`${p.b} determines ${p.a} (uncertainty coefficient ${p.bToA.toFixed(2)})`;
 if(p.kind==='num↔num'&&p.rho!==null&&Math.abs(p.rho)>=.5)return`${p.a} and ${p.b} ${p.rho>0?'rise together':'move in opposite directions'} (Spearman ρ ${p.rho.toFixed(2)})`;
 return`${p.a} and ${p.b} are associated (NMI ${p.nmi.toFixed(2)}, ${p.kind}, both present in ${pct(p.coverage)} of rows)`;
}
function insights(res,max=12){
 const out=[],used=new Map();
 for(const p of res.pairs){if(out.length>=max)break;if(p.score<.05)break;const u=(used.get(p.a)||0)+(used.get(p.b)||0);if(u>=3)continue;
  out.push({a:p.a,b:p.b,score:p.score,stability:p.stability,text:sentence(p),caveat:p.stability<.7?'unstable between halves of the data: treat with care':p.coverage<.3?'few rows have both fields':''});
  used.set(p.a,(used.get(p.a)||0)+1);used.set(p.b,(used.get(p.b)||0)+1);}
 return out;
}
function suggest(res,use){
 const inf=new Map(res.influence.map(x=>[x.field,x.score])),byName=new Map(use.map(f=>[f.name,f]));
 const numeric=f=>(f.type==='numeric'||f.type==='time')&&f.distinct>4;
 const xy=res.pairs.find(p=>numeric(byName.get(p.a))&&numeric(byName.get(p.b)));
 const nums=use.filter(numeric).sort((a,b)=>(inf.get(b.name)||0)-(inf.get(a.name)||0));
 const coord=/^(x|y|lat|lon|lng|latitude|longitude)$/i,x=xy?xy.a:nums[0]&&nums[0].name,y=xy?xy.b:nums[1]&&nums[1].name;
 const colour=use.filter(f=>f.distinct>=2&&f.distinct<=12&&f.type!=='id'&&!coord.test(f.name)).sort((a,b)=>(inf.get(b.name)||0)-(inf.get(a.name)||0))[0];
 const size=nums.find(f=>f.name!==x&&f.name!==y&&!coord.test(f.name));
 return{x:x||null,y:y||null,colour:colour?colour.name:null,size:size?size.name:null};
}
/* greedy bundle: the strongest pair, then the field adding most relationship mass to the set (Dabaru), averaged */
function bundle(res,max=6){
 const N=res.fields.length,M=res.matrix;if(N<2)return res.fields.slice();
 const p=res.pairs[0];const S=[p.i,p.j];
 while(S.length<max){let best=-1,gain=.08;for(let i=0;i<N;i++){if(S.includes(i))continue;let s=0;for(const j of S)s+=M[i*N+j];s/=S.length;if(s>gain){gain=s;best=i;}}if(best<0)break;S.push(best);}
 return S.map(i=>res.fields[i]);
}

/* ── one pair in detail: chart data, PMI value pairs, violations ── */
function pairDetail(state,a,b,opt={}){
 const{F,idx}=state,A=F.find(f=>f.name===a),B=F.find(f=>f.name===b);if(!A||!B)throw Error('Unknown field');
 const numA=!!A.raw,numB=!!B.raw,R=idx.length,out={a,b,kind:numA&&numB?'num↔num':!numA&&!numB?'cat↔cat':'cat↔num'};
 // chart data
 if(numA&&numB){const pts=[];const step=Math.max(1,Math.floor(R/1500));for(let r=0;r<R;r+=step){const x=A.raw[r],y=B.raw[r];if(Number.isFinite(x)&&Number.isFinite(y))pts.push({x,y});}out.points=pts;}
 else if(numA!==numB){const C=numA?B:A,X=numA?A:B,by=new Map();for(let r=0;r<R;r++){const c=C.codes[r],x=X.raw[r];if(!c||!Number.isFinite(x))continue;let l=by.get(c);if(!l)by.set(c,l=[]);l.push(x);}
  out.cat=C.name;out.num=X.name;out.groups=[...by.entries()].sort((p,q)=>q[1].length-p[1].length).slice(0,14).map(([c,l])=>{l.sort((p,q)=>p-q);const q=f=>l[Math.min(l.length-1,Math.floor(f*(l.length-1)))];return{label:C.labels[c],n:l.length,q1:q(.25),median:q(.5),q3:q(.75)};});}
 else{const ta=topCodes(A,R,10),tb=topCodes(B,R,10),cell=new Map();for(let r=0;r<R;r++){const x=A.codes[r],y=B.codes[r];if(!x||!y)continue;const k=x*65536+y;cell.set(k,(cell.get(k)||0)+1);}
  out.rows=ta.map(c=>A.labels[c]);out.cols=tb.map(c=>B.labels[c]);out.counts=ta.map(x=>tb.map(y=>cell.get(x*65536+y)||0));}
 // PMI of value pairs (bins for numbers)
 const ca=new Int32Array(A.K),cb=new Int32Array(B.K),joint=new Map();let n=0;
 for(let r=0;r<R;r++){const x=A.codes[r],y=B.codes[r];if(!x||!y)continue;ca[x]++;cb[y]++;n++;const k=x*65536+y;joint.set(k,(joint.get(k)||0)+1);}
 const minC=Math.max(3,Math.ceil(n*.002)),list=[];
 for(const[k,c]of joint){if(c<minC)continue;const x=Math.floor(k/65536),y=k%65536,e=ca[x]*cb[y]/n;list.push({va:A.labels[x],vb:B.labels[y],count:c,expected:e,pmi:Math.log2(c/e)});}
 list.sort((p,q)=>q.pmi-p.pmi);out.over=list.slice(0,10);
 // most strongly avoided combinations: frequent on both sides, rare together
 const avoid=[];const ta=topCodes(A,R,12),tb=topCodes(B,R,12);for(const x of ta)for(const y of tb){const e=ca[x]*cb[y]/Math.max(1,n);if(e<5)continue;const c=joint.get(x*65536+y)||0;avoid.push({va:A.labels[x],vb:B.labels[y],count:c,expected:e,pmi:Math.log2((c+.5)/e)});}
 avoid.sort((p,q)=>p.pmi-q.pmi);out.under=avoid.filter(x=>x.pmi<-1).slice(0,8);
 out.n=n;return out;
}
function topCodes(f,R,k){const c=new Int32Array(f.K);for(let r=0;r<R;r++)c[f.codes[r]]++;return[...c.keys()].filter(x=>x&&c[x]).sort((p,q)=>c[q]-c[p]).slice(0,k);}
/* rows that break the dominant pattern between two fields (Dabaru v18 contradictions, on the full table):
   cat↔cat: value of B differs from the mode of B given A; cat→num: robust z (median, MAD per category) > 4;
   num→cat: B differs from the mode within the quintile of A; num↔num: residual of a robust line > 5 MAD */
function contradictions(table,a,b,limit=5000){
 const ca=table.columns.indexOf(a),cb=table.columns.indexOf(b);if(ca<0||cb<0)throw Error('Unknown field');
 const rows=table.rows,n=Math.min(rows.length,400000),val=(r,c)=>{const v=rows[r][c];return empty(v)?null:v;};
 const numeric=c=>{let s=0,k=0;for(let r=0;r<n&&s<2000;r+=Math.max(1,Math.floor(n/2000))){const v=val(r,c);if(v===null)continue;s++;if(Number.isFinite(asNum(v)))k++;}return s>0&&k/s>=.8;};
 const an=numeric(ca),bn=numeric(cb),out=[];let reason='';
 const push=(r,x,y,exp,z)=>{if(out.length<limit)out.push({row:r,a:x,b:y,expected:exp,z});};let total=0;
 const median=l=>{l.sort((p,q)=>p-q);const m=l.length>>1;return l.length&1?l[m]:(l[m-1]+l[m])/2;};
 const scaleOf=(l,md)=>{const d=l.map(v=>Math.abs(v-md));const mad=median(d.slice())*1.4826;if(mad>0)return mad;const mean=d.reduce((s,x)=>s+x,0)/d.length*1.2533;return mean>0?mean:Math.abs(md)*1e-9+1e-12;};
 if(!an&&!bn){
  const m=new Map();for(let r=0;r<n;r++){const x=val(r,ca),y=val(r,cb);if(x===null||y===null)continue;const kx=String(x);let mm=m.get(kx);if(!mm)m.set(kx,mm=new Map());const ky=String(y);mm.set(ky,(mm.get(ky)||0)+1);}
  const mode=new Map();for(const[k,mm]of m){let best=null,bc=-1,tot=0;for(const[v,c]of mm){tot+=c;if(c>bc){bc=c;best=v;}}if(bc/tot>=.6&&tot>=3)mode.set(k,best);}
  for(let r=0;r<n;r++){const x=val(r,ca),y=val(r,cb);if(x===null||y===null)continue;const e=mode.get(String(x));if(e!==undefined&&String(y)!==e){total++;push(r,x,y,e,null);}}
  reason=`${a} usually fixes ${b} (the most common ${b} covers at least 60% of each ${a} value); these rows disagree`;
 }else if(!an&&bn||an&&!bn){
  const[cc,nc,cn,nn]=an?[cb,ca,b,a]:[ca,cb,a,b];
  const g=new Map();for(let r=0;r<n;r++){const x=val(r,cc),y=asNum(val(r,nc));if(x===null||!Number.isFinite(y))continue;const k=String(x);let l=g.get(k);if(!l)g.set(k,l=[]);if(l.length<5000)l.push(y);}
  const st=new Map();for(const[k,l]of g){if(l.length<8)continue;const md=median(l.slice()),mad=scaleOf(l,md);st.set(k,{md,mad});}
  for(let r=0;r<n;r++){const x=val(r,cc),y=asNum(val(r,nc));if(x===null||!Number.isFinite(y))continue;const s=st.get(String(x));if(!s)continue;const z=Math.abs(y-s.md)/s.mad;if(z>4){total++;push(r,an?y:x,an?x:y,`${nn} ≈ ${+s.md.toPrecision(4)} for ${cn} = ${x}`,+z.toFixed(1));}}
  reason=`${nn} is far from its usual value for the row's ${cn} (robust z > 4: median and MAD per ${cn})`;
 }else{
  const xs=[],ys=[];const step=Math.max(1,Math.floor(n/20000));for(let r=0;r<n;r+=step){const x=asNum(val(r,ca)),y=asNum(val(r,cb));if(Number.isFinite(x)&&Number.isFinite(y)){xs.push(x);ys.push(y);}}
  if(xs.length<20)return{reason:'too few rows with both numbers',total:0,rows:[]};
  // Theil–Sen slope on a subsample: robust to the outliers being looked for
  const m=Math.min(xs.length,400),sl=[];for(let i=0;i<m;i++)for(let j=i+1;j<m;j++){const dx=xs[j]-xs[i];if(dx)sl.push((ys[j]-ys[i])/dx);}
  const slope=sl.length?median(sl):0,icpt=median(ys.map((y,i)=>y-slope*xs[i])),res=ys.map((y,i)=>y-icpt-slope*xs[i]),mad=scaleOf(res,0);
  for(let r=0;r<n;r++){const x=asNum(val(r,ca)),y=asNum(val(r,cb));if(!Number.isFinite(x)||!Number.isFinite(y))continue;const z=Math.abs(y-icpt-slope*x)/mad;if(z>5){total++;push(r,x,y,`${b} ≈ ${+(icpt+slope*x).toPrecision(4)}`,+z.toFixed(1));}}
  reason=`${b} is far from the robust line ${b} ≈ ${+icpt.toPrecision(4)} + ${+slope.toPrecision(4)}·${a} (residual > 5 MAD)`;
 }
 return{reason,total,rows:out,scanned:n};
}
/* rows for parallel coordinates of a bundle: numbers scaled to [0,1], categories by frequency rank */
function parallel(state,fields,max=700){
 const{F,idx}=state,use=fields.map(n=>F.find(f=>f.name===n)).filter(Boolean),R=idx.length,step=Math.max(1,Math.floor(R/max));
 const axes=use.map(f=>{if(f.raw){const s=f.stats;return{name:f.name,kind:'num',lo:s.min,hi:s.max,labels:[f.type==='time'?new Date(s.min).toISOString().slice(0,10):+s.min.toPrecision(4)+'',f.type==='time'?new Date(s.max).toISOString().slice(0,10):+s.max.toPrecision(4)+'']};}
  const tc=topCodes(f,R,16);return{name:f.name,kind:'cat',codes:tc,labels:tc.map(c=>f.labels[c])};});
 const lines=[];
 for(let r=0;r<R;r+=step){const pt=use.map((f,k)=>{const a=axes[k];if(a.kind==='num'){const x=f.raw[r];return Number.isFinite(x)?(a.hi>a.lo?(x-a.lo)/(a.hi-a.lo):.5):null;}const p=a.codes.indexOf(f.codes[r]);return p<0?null:a.codes.length>1?p/(a.codes.length-1):.5;});lines.push(pt);}
 return{axes:axes.map(({codes,...a})=>a),lines};
}
return{analyze,pairDetail,contradictions,bundle,parallel,encodeField};
})();
