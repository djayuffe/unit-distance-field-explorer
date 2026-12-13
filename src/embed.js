/* Dimensionality reduction and graph embedding. Deterministic (seeded), size-aware, runs in a worker.
   Inputs: field conjugates (Minkowski embedding of exact coordinates), field coefficients, plain coordinates,
   or graph structure (hop distances, graph neighbourhoods, adjacency sketch).
   Every method returns {pos:[{x,y}], info}; quality() scores any layout against the graph. */
const Embed=(()=>{
const rng=seed=>{let a=(seed>>>0)||1;return()=>{a=a+0x6D2B79F5>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};};
const gauss=r=>{let u=0;while(!u)u=r();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*r());};
const dot=(a,b)=>{let s=0;for(let i=0;i<a.length;i++)s+=a[i]*b[i];return s;};
const parity=x=>{let p=0;while(x){p^=x&1;x>>=1;}return p;};
const now=()=>Date.now(),hyp=(x,y)=>Math.sqrt(x*x+y*y);

/* centre on the bounding box and scale both axes by the same factor: angles and distance ratios survive */
function normalize(P){
 let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
 for(const p of P){if(!Number.isFinite(p.x)||!Number.isFinite(p.y))throw Error('layout produced non-finite coordinates');if(p.x<x0)x0=p.x;if(p.x>x1)x1=p.x;if(p.y<y0)y0=p.y;if(p.y>y1)y1=p.y;}
 const s=2/(Math.max(x1-x0,y1-y0)||1),cx=(x0+x1)/2,cy=(y0+y1)/2;
 return P.map(p=>({x:(p.x-cx)*s,y:(p.y-cy)*s}));
}

/* ── linear algebra ── */
function sortedEig(A){ // dense symmetric (small): eigenpairs, largest first
 const n=A.length,{values,vectors}=Bounds.eigsym(A,true),idx=[...Array(n).keys()].sort((a,b)=>values[b]-values[a]);
 return{values:idx.map(i=>values[i]),vec:t=>Float64Array.from({length:n},(_,k)=>vectors[k][idx[t]])};
}
/* Lanczos with full re-orthogonalisation: k extreme eigenpairs of a symmetric operator (largest 'LA' or smallest 'SA') */
function lanczos(n,mul,k,opt={}){
 const deflate=opt.deflate||[],room=n-deflate.length;
 // length: enough for clustered spectra, capped so full re-orthogonalisation stays near 2·10⁹ flops
 const m=Math.min(room,opt.steps||Math.max(3*k+40,Math.min(400,Math.max(90,Math.floor(Math.sqrt(2e9/Math.max(1,n)))))));
 if(m<1)return{values:[],vectors:[],steps:0,residual:0};
 const r=rng(opt.seed||7),V=[],tol=opt.tol||1e-7;
 const orth=w=>{let before=Math.sqrt(dot(w,w));for(let pass=0;pass<3;pass++){for(const q of deflate){const d=dot(w,q);for(let i=0;i<n;i++)w[i]-=d*q[i];}for(const q of V){const d=dot(w,q);for(let i=0;i<n;i++)w[i]-=d*q[i];}
  const after=Math.sqrt(dot(w,w));if(after>.7*before)break;before=after;}}; // Kahan–Parlett: repeat only when cancellation was severe
 let v;if(opt.start){v=Float64Array.from(opt.start);for(let i=0;i<n;i++)v[i]+=1e-3*(r()-.5);}else{v=new Float64Array(n);for(let i=0;i<n;i++)v[i]=r()-.5;}
 orth(v);let nv=Math.sqrt(dot(v,v))||1;for(let i=0;i<n;i++)v[i]/=nv;
 const al=[],be=[],LA=opt.which!=='SA',need=Math.min(k,opt.need||k);let E=null,cnt=0,checkAt=Math.max(2*k+20,30),resid=Infinity;
 const ritz=()=>{const K=al.length,T=Array.from({length:K},(_,i)=>{const row=new Float64Array(K);row[i]=al[i];if(i+1<K)row[i+1]=be[i];if(i)row[i-1]=be[i-1];return row;});E=sortedEig(T);cnt=Math.min(k,K);
  const b=be[K-1]||0;let scale=1e-300;for(const x of E.values)scale=Math.max(scale,Math.abs(x));resid=0;for(let t=0;t<Math.min(cnt,need);t++){const y=E.vec(LA?t:K-1-t);resid=Math.max(resid,Math.abs(b*y[K-1])/scale);}};
 for(let j=0;j<m;j++){
  V.push(v);const w=mul(v);al.push(dot(w,v));orth(w);const b=Math.sqrt(dot(w,w));
  be.push(b);if(b<1e-10*Math.max(1,Math.abs(al[j]))||j===m-1)break;for(let i=0;i<n;i++)w[i]/=b;v=w;if(opt.tick&&(j&7)===0)opt.tick(j/m);
  if(j+1===checkAt){ritz();if(resid<tol)break;checkAt=Math.ceil(checkAt*1.5);}
 }
 ritz();const K=al.length,pick=Array.from({length:cnt},(_,i)=>LA?i:K-1-i);
 const vectors=pick.map(t=>{const y=E.vec(t),x=new Float64Array(n);for(let j=0;j<K;j++){const c=y[j],q=V[j];if(c)for(let i=0;i<n;i++)x[i]+=c*q[i];}
  const nx=Math.sqrt(dot(x,x))||1;let big=0;for(let i=0;i<n;i++){x[i]/=nx;if(Math.abs(x[i])>Math.abs(big))big=x[i];}if(big<0)for(let i=0;i<n;i++)x[i]=-x[i];return x;});
 return{values:pick.map(t=>E.values[t]),vectors,steps:K,residual:resid};
}
/* k extreme eigenpairs that keep multiplicities. Single-vector Krylov methods see one direction per eigenspace,
   so symmetric graphs (Petersen, grids, rotationally symmetric constructions) would lose a layout axis.
   Small n: assemble the operator and decompose it exactly. Large n: restart Lanczos with the found vectors
   deflated until a restart finds nothing that beats the current k-th value. */
const DENSE_EIG=400;
function eigs(n,mul,k,opt={}){
 const Q=opt.deflate||[],LA=opt.which!=='SA';k=Math.min(k,n-Q.length);if(k<1)return{values:[],vectors:[],steps:0,residual:0};
 const proj=v=>{for(const q of Q){const d=dot(v,q);for(let i=0;i<n;i++)v[i]-=d*q[i];}return v;};
 const fixSign=x=>{let big=0;for(let i=0;i<n;i++)if(Math.abs(x[i])>Math.abs(big))big=x[i];if(big<0)for(let i=0;i<n;i++)x[i]=-x[i];return x;};
 if(n<=DENSE_EIG){
  const A=Array.from({length:n},()=>new Float64Array(n)),e=new Float64Array(n);let norm=0;
  for(let j=0;j<n;j++){e.fill(0);e[j]=1;const c=proj(Float64Array.from(mul(proj(Float64Array.from(e)))));for(let i=0;i<n;i++){A[i][j]=c[i];norm=Math.max(norm,Math.abs(c[i]));}if(opt.tick&&(j&31)===0)opt.tick(j/n*.7);}
  for(let i=0;i<n;i++)for(let j=0;j<i;j++)A[i][j]=A[j][i]=(A[i][j]+A[j][i])/2;
  const shift=(LA?-1:1)*(10*norm*n+1);for(const q of Q)for(let i=0;i<n;i++)if(q[i])for(let j=0;j<n;j++)A[i][j]+=shift*q[i]*q[j];
  const E=sortedEig(A),pick=Array.from({length:k},(_,t)=>LA?t:n-1-t);
  return{values:pick.map(t=>E.values[t]),vectors:pick.map(t=>fixSign(E.vec(t))),steps:0,dense:true,residual:0};
 }
 let vals=[],vecs=[],steps=0,resid=0,op=mul,filter=null;
 if(opt.filter&&LA){
  /* Chebyshev filter T_d((A−c)/e) damps [lo, cut] into [−1, 1] and amplifies the wanted top end, so clustered
     extreme eigenvalues (grids, meshes, long paths) separate in a few dozen Krylov steps instead of hundreds */
  const pre=lanczos(n,mul,Math.min(n-Q.length,3*k+2),{deflate:Q,steps:Math.min(n-Q.length,48),seed:(opt.seed||7)+999,tol:0}),lo=opt.lo??-1.0001;
  const cut=pre.values.length>k?pre.values[pre.values.length-1]:null;
  if(cut!=null&&cut>lo+1e-6){
   const d=opt.degree||24,c=(cut+lo)/2,e=(cut-lo)/2;filter={degree:d,cut};
   op=v=>{let t0=v,t1=mul(v);for(let i=0;i<n;i++)t1[i]=(t1[i]-c*v[i])/e;
    for(let j=2;j<=d;j++){const a=mul(t1),t2=new Float64Array(n);for(let i=0;i<n;i++)t2[i]=2*(a[i]-c*t1[i])/e-t0[i];t0=t1;t1=t2;}return t1;};
  }
 }
 for(let round=0;round<(opt.rounds||4);round++){
  const r=lanczos(n,op,k,{...opt,start:opt.starts&&opt.starts[round],deflate:[...Q,...vecs],seed:(opt.seed||7)+round*101,tick:opt.tick&&(f=>opt.tick(Math.min(.99,(round+f)/3)))});steps+=r.steps;resid=Math.max(resid,r.residual);
  const need=Math.min(k,opt.need||k),kth=vals.length>=need?vals[need-1]:LA?-Infinity:Infinity,better=r.values.filter(v=>LA?v>kth+1e-9*Math.abs(kth):v<kth-1e-9*Math.abs(kth)).length;
  r.values.forEach((v,i)=>{vals.push(v);vecs.push(r.vectors[i]);});
  const ord=[...vals.keys()].sort((a,b)=>LA?vals[b]-vals[a]:vals[a]-vals[b]);vals=ord.map(i=>vals[i]);vecs=ord.map(i=>vecs[i]);
  if(round>0&&!better)break;
 }
 vecs=vecs.slice(0,k);
 if(filter){vals=vecs.map(v=>dot(mul(v),v));const o=[...vals.keys()].sort((a,b)=>vals[b]-vals[a]);vals=o.map(i=>vals[i]);vecs=o.map(i=>vecs[i]);} // Rayleigh quotients of the real operator
 return{values:vals.slice(0,k),vectors:vecs,steps,residual:resid,filter};
}
const mulDense=A=>v=>{const n=A.length,o=new Float64Array(n);for(let i=0;i<n;i++){const r=A[i];let s=0;for(let j=0;j<n;j++)s+=r[j]*v[j];o[i]=s;}return o;};
function doubleCenter(A){ // in place: B = -½ J A J for a matrix of squared distances
 const n=A.length,rm=new Float64Array(n);let g=0;for(let i=0;i<n;i++){let s=0;const r=A[i];for(let j=0;j<n;j++)s+=r[j];rm[i]=s/n;g+=s;}g/=n*n;
 for(let i=0;i<n;i++){const r=A[i];for(let j=0;j<n;j++)r[j]=-.5*(r[j]-rm[i]-rm[j]+g);}return A;
}
function cholesky(A){ // dense SPD, in place lower triangle; returns false if not positive definite
 const n=A.length;
 for(let j=0;j<n;j++){const Rj=A[j];let s=Rj[j];for(let k=0;k<j;k++)s-=Rj[k]*Rj[k];if(s<=0)return false;const d=Math.sqrt(s);Rj[j]=d;
  for(let i=j+1;i<n;i++){const Ri=A[i];let t=Ri[j];for(let k=0;k<j;k++)t-=Ri[k]*Rj[k];Ri[j]=t/d;}}
 return true;
}
const cholSolve=L=>b=>{const n=L.length,y=new Float64Array(n);for(let i=0;i<n;i++){let s=b[i];const r=L[i];for(let k=0;k<i;k++)s-=r[k]*y[k];y[i]=s/r[i];}
 for(let i=n-1;i>=0;i--){let s=y[i];for(let k=i+1;k<n;k++)s-=L[k][i]*y[k];y[i]=s/L[i][i];}return y;};
function solveSmall(C,b){ // Gaussian elimination with partial pivoting, small systems
 const k=b.length,M=C.map((r,i)=>[...r,b[i]]);
 for(let c=0;c<k;c++){let p=c;for(let i=c+1;i<k;i++)if(Math.abs(M[i][c])>Math.abs(M[p][c]))p=i;[M[c],M[p]]=[M[p],M[c]];const d=M[c][c]||1e-12;for(let j=c;j<=k;j++)M[c][j]/=d;for(let i=0;i<k;i++)if(i!==c){const f=M[i][c];if(f)for(let j=c;j<=k;j++)M[i][j]-=f*M[c][j];}}
 return M.map(r=>r[k]);
}

/* ── inputs ── */
function adjacency(n,edges){const a=Array.from({length:n},()=>[]);for(const[i,j]of edges){a[i].push(j);a[j].push(i);}return a;}
/* farthest-point landmarks: start at the highest-degree vertex, then repeatedly take the vertex farthest from all chosen */
function landmarkRows(n,adj,L,rowFor,tick){
 L=Math.min(n,Math.max(2,L));let start=0;if(adj)for(let i=1;i<n;i++)if(adj[i].length>adj[start].length)start=i;
 const rows=[],marks=[],dmin=new Float64Array(n).fill(Infinity),tmp=new Int32Array(n);
 for(let next=start;rows.length<L;){
  marks.push(next);const row=rowFor?rowFor(next):Float64Array.from(bfsRow(n,adj,next,tmp));rows.push(row);
  for(let i=0;i<n;i++){const d=row[i]<0?Infinity:row[i];if(d<dmin[i])dmin[i]=d;}
  let best=-1,bd=0;for(let i=0;i<n;i++){if(marks.includes(i))continue;const d=dmin[i]===Infinity?1e18:dmin[i];if(d>bd){bd=d;best=i;}}if(best<0)break;next=best;
  if(tick)tick(rows.length/L);
 }
 let mx=0;for(const r of rows)for(let i=0;i<n;i++)if(r[i]>mx)mx=r[i];const cap=mx+1;
 for(const r of rows)for(let i=0;i<n;i++)if(r[i]<0||!Number.isFinite(r[i]))r[i]=cap;
 return{rows,marks};
}
const SUP='⁰¹²³⁴⁵⁶⁷⁸⁹',sup=k=>String(k).split('').map(c=>SUP[c]).join('');
function features(vertices,adj,src,gens){
 const n=vertices.length,v0=vertices[0]||{},exact=!!(gens&&v0.exact&&v0.fieldVec);
 if(src==='auto')src=exact?'conjugates':'structure';
 if(src==='conjugates'||src==='coefficients'){
  if(!exact)throw Error('Field inputs need a graph with exact coordinates; choose coordinates or graph structure');
  const F=FieldCore.create(gens),dim=F.dim,E=F.embed;
  const basis=i=>{const f=gens.filter((g,j)=>i>>j&1);return f.length?'√'+f.reduce((a,b)=>a*b,1):'1';};
  if(src==='coefficients')return{X:vertices.map(v=>Float64Array.from(v.fieldVec)),src,name:`field coefficients in the ℚ-basis (${2*dim} dimensions)`,scale:true,names:[...Array(dim).keys()].map(i=>'x·'+basis(i)).concat([...Array(dim).keys()].map(i=>'y·'+basis(i)))};
  const conj=m=>{const f=gens.filter((g,j)=>m>>j&1);return f.length?'σ('+f.map(g=>'−√'+g).join(',')+')':'id';};
  const X=vertices.map(v=>{const f=v.fieldVec,o=new Float64Array(2*dim);for(let m=0;m<dim;m++){let sx=0,sy=0;for(let i=0;i<dim;i++){const sg=parity(i&m)?-1:1;sx+=sg*f[i]*E[i];sy+=sg*f[dim+i]*E[i];}o[2*m]=sx;o[2*m+1]=sy;}return o;});
  return{X,src,name:`${dim} Galois conjugate drawings stacked (${2*dim} dimensions)`,scale:false,names:[...Array(dim).keys()].flatMap(m=>['x '+conj(m),'y '+conj(m)])};
 }
 if(src==='coords')return{X:vertices.map(v=>Float64Array.of(v.x,v.y)),src,name:'vertex coordinates (2 dimensions)',scale:false,names:['x','y']};
 if(src==='attributes'){
  /* imported vertex fields: numbers z-scored (missing → mean), categories one-hot over their 6 most common values,
     identifiers and near-constant fields left out */
  const keys=new Set();for(const v of vertices)if(v.attrs)for(const k in v.attrs)keys.add(k);if(vertices.some(v=>v.group!==undefined&&v.group!==''))keys.add('\u0000group');
  const get=k=>k==='\u0000group'?v=>v.group:v=>v.attrs?v.attrs[k]:undefined,cols=[],names=[];
  for(const k of keys){const g=get(k),vals=vertices.map(g),filled=vals.filter(x=>x!==undefined&&x!==null&&x!=='');if(filled.length<n*.2)continue;
   const nums=filled.map(Number).filter(Number.isFinite);const label=k==='\u0000group'?'group':k;
   if(nums.length>=filled.length*.9){const m=nums.reduce((a,b)=>a+b,0)/nums.length,sd=Math.sqrt(nums.reduce((a,b)=>a+(b-m)**2,0)/nums.length)||1;if(sd<1e-12)continue;cols.push(vals.map(x=>{const y=Number(x);return x===undefined||x===null||x===''||!Number.isFinite(y)?0:(y-m)/sd;}));names.push(label);}
   else{const f=new Map();for(const x of filled){const s=String(x);f.set(s,(f.get(s)||0)+1);}if(f.size<2||f.size>=filled.length*.9)continue;
    for(const[c]of[...f.entries()].sort((a,b)=>b[1]-a[1]).slice(0,6)){cols.push(vals.map(x=>String(x)===c?1:0));names.push(label+'='+c);}}}
  if(cols.length<2)throw Error('Vertex attributes give fewer than two usable features; choose another input');
  return{X:Array.from({length:n},(_,i)=>Float64Array.from(cols,c=>c[i])),src,name:`vertex attributes (${cols.length} features: numbers z-scored, categories one-hot)`,scale:false,names};
 }
 if(src==='mixed'){ // imported fields and graph structure together, each block z-scored and weighted to equal total variance
  const St=features(vertices,adj,'structure',gens);let A=null;try{A=features(vertices,adj,'attributes',gens);}catch(e){A=null;}
  if(!A)return{...St,src:'mixed',name:St.name+' (no usable vertex fields, so structure alone)'};
  const a=standardize(A.X,true),b=standardize(St.X,true),da=a[0].length,db=b[0].length,wa=1/Math.sqrt(da),wb=1/Math.sqrt(db);
  const X=a.map((r,i)=>{const o=new Float64Array(da+db);for(let k=0;k<da;k++)o[k]=r[k]*wa;for(let k=0;k<db;k++)o[da+k]=b[i][k]*wb;return o;});
  return{X,src:'mixed',name:`vertex attributes (${da} features) + graph structure (${db}), blocks weighted equally`,scale:false,names:[...A.names,...St.names]};
 }
 if(src==='sketch')return{X:Ingest.sketch(n,adj),src,name:'random sketch of adjacency rows (32 dimensions)',scale:true,names:Array.from({length:32},(_,i)=>'s'+(i+1))};
 const{rows,marks}=landmarkRows(n,adj,Math.min(n,32)),X=Array.from({length:n},(_,i)=>Float64Array.from(rows,r=>r[i]));
 return{X,src:'structure',name:`graph structure: hop distances to ${rows.length} farthest-point landmarks`,scale:false,names:marks.map(m=>'hops to '+(vertices[m].label||'v'+m))};
}
function standardize(X,scale){
 const n=X.length,d=X[0].length,mean=new Float64Array(d),sd=new Float64Array(d).fill(1);
 for(const r of X)for(let k=0;k<d;k++)mean[k]+=r[k]/n;
 if(scale){sd.fill(0);for(const r of X)for(let k=0;k<d;k++)sd[k]+=(r[k]-mean[k])**2/n;for(let k=0;k<d;k++)sd[k]=Math.sqrt(sd[k])||1;}
 return X.map(r=>{const z=new Float64Array(d);for(let k=0;k<d;k++)z[k]=(r[k]-mean[k])/sd[k];return z;});
}
function featureD2(X){ // dense squared feature distances
 const n=X.length,d=X[0].length,D=Array.from({length:n},()=>new Float64Array(n));
 for(let i=0;i<n;i++){const a=X[i];for(let j=0;j<i;j++){const b=X[j];let s=0;for(let k=0;k<d;k++){const t=a[k]-b[k];s+=t*t;}D[i][j]=D[j][i]=s;}}
 return D;
}
function bfsRow(n,adj,s,out){out.fill(-1);out[s]=0;const q=[s];for(let z=0;z<q.length;z++){const u=q[z];for(const w of adj[u])if(out[w]<0){out[w]=out[u]+1;q.push(w);}}return out;}
function hopD2(n,adj,tick){ // dense squared hop distances; unreachable pairs get (max + 1)
 const D=Array.from({length:n},()=>new Float64Array(n)),row=new Int32Array(n);let mx=0;
 for(let s=0;s<n;s++){bfsRow(n,adj,s,row);const r=D[s];for(let t=0;t<n;t++){r[t]=row[t];if(row[t]>mx)mx=row[t];}if(tick&&(s&63)===0)tick(s/n);}
 const cap=mx+1;let unreachable=0;for(const r of D)for(let t=0;t<n;t++){if(r[t]<0){r[t]=cap;unreachable++;}r[t]*=r[t];}
 return{D,unreachable:unreachable/2,cap};
}
/* k nearest neighbours: brute force in feature space, or by breadth-first search in the graph (hop distance, ties by feature distance) */
function knnFeatures(X,k,tick){
 const n=X.length,d=X[0].length,idx=new Int32Array(n*k),dist=new Float64Array(n*k),hd=new Float64Array(k),hi=new Int32Array(k);
 for(let i=0;i<n;i++){
  let size=0;const a=X[i];
  for(let j=0;j<n;j++){if(j===i)continue;const b=X[j];let s=0;for(let t=0;t<d;t++){const u=a[t]-b[t];s+=u*u;}
   if(size<k){let p=size++;hd[p]=s;hi[p]=j;while(p){const q=(p-1)>>1;if(hd[q]>=hd[p])break;[hd[p],hd[q]]=[hd[q],hd[p]];[hi[p],hi[q]]=[hi[q],hi[p]];p=q;}}
   else if(s<hd[0]){hd[0]=s;hi[0]=j;let p=0;for(;;){let c=2*p+1;if(c>=k)break;if(c+1<k&&hd[c+1]>hd[c])c++;if(hd[c]<=hd[p])break;[hd[p],hd[c]]=[hd[c],hd[p]];[hi[p],hi[c]]=[hi[c],hi[p]];p=c;}}}
  const ord=[...Array(size).keys()].sort((x,y)=>hd[x]-hd[y]);ord.forEach((o,t)=>{idx[i*k+t]=hi[o];dist[i*k+t]=Math.sqrt(hd[o]);});for(let t=size;t<k;t++){idx[i*k+t]=-1;dist[i*k+t]=Infinity;}
  if(tick&&(i&127)===0)tick(i/n);
 }
 return{idx,dist,k};
}
function knnGraph(n,adj,k,X){
 const idx=new Int32Array(n*k).fill(-1),dist=new Float64Array(n*k).fill(Infinity),seen=new Int32Array(n).fill(-1),hop=new Int32Array(n);
 const fd=(a,b)=>{if(!X)return 0;let s=0;for(let t=0;t<X[a].length;t++)s+=(X[a][t]-X[b][t])**2;return Math.sqrt(s);};
 for(let i=0;i<n;i++){
  seen[i]=i;hop[i]=0;const q=[i],found=[];let lvl=0;
  for(let z=0;z<q.length&&found.length<k;){const end=q.length;lvl++;const layer=[];
   for(;z<end;z++)for(const w of adj[q[z]])if(seen[w]!==i){seen[w]=i;hop[w]=lvl;q.push(w);layer.push(w);}
   if(!layer.length)break;if(X&&layer.length>k-found.length){const f=layer.map(w=>[fd(i,w),w]).sort((a,b)=>a[0]-b[0]);for(const[,w]of f){found.push(w);if(found.length>=k)break;}}else for(const w of layer){found.push(w);if(found.length>=k)break;}}
  found.forEach((w,t)=>{idx[i*k+t]=w;dist[i*k+t]=hop[w]+(X?1e-3*Math.tanh(fd(i,w)):0);});
 }
 return{idx,dist,k};
}

/* ── methods ── */
function pca(X,scale){
 const Z=standardize(X,scale),n=Z.length,d=Z[0].length,C=Array.from({length:d},()=>new Float64Array(d));
 for(const z of Z)for(let a=0;a<d;a++){const za=z[a];if(za)for(let b=0;b<=a;b++)C[a][b]+=za*z[b];}
 for(let a=0;a<d;a++)for(let b=0;b<=a;b++){C[a][b]/=Math.max(1,n-1);C[b][a]=C[a][b];}
 const E=sortedEig(C),total=E.values.reduce((s,v)=>s+Math.max(0,v),0)||1,v1=E.vec(0),v2=d>1?E.vec(1):new Float64Array(d);
 for(const v of[v1,v2]){let big=0;for(const x of v)if(Math.abs(x)>Math.abs(big))big=x;if(big<0)for(let i=0;i<d;i++)v[i]=-v[i];}
 const ex=E.values.map(v=>Math.max(0,v)/total);
 return{pos:Z.map(z=>({x:dot(z,v1),y:dot(z,v2)})),info:{explained:ex[0]+(ex[1]||0),scree:ex,screeLabel:'share of variance',dims:d,standardized:!!scale,loadings:[Array.from(v1),Array.from(v2)]}};
}
function randomProjection(X,seed,scale){
 const Z=standardize(X,scale),d=Z[0].length,r=rng(seed),a=Float64Array.from({length:d},()=>gauss(r)),b=Float64Array.from({length:d},()=>gauss(r));
 const na=Math.sqrt(dot(a,a))||1;for(let i=0;i<d;i++)a[i]/=na;const p=dot(a,b);for(let i=0;i<d;i++)b[i]-=p*a[i];const nb=Math.sqrt(dot(b,b))||1;for(let i=0;i<d;i++)b[i]/=nb;
 return{pos:Z.map(z=>({x:dot(z,a),y:dot(z,b)})),info:{dims:d,seed}};
}
function classicalMDS(D2,tick){ // D2: dense squared distances (overwritten)
 const n=D2.length,B=doubleCenter(D2);let trace=0;for(let i=0;i<n;i++)trace+=B[i][i];
 const e=eigs(n,mulDense(B),Math.min(n,10),{which:'LA',tick});const s=e.values.map(l=>Math.sqrt(Math.max(0,l)));
 return{pos:Array.from({length:n},(_,i)=>({x:e.vectors[0][i]*s[0],y:(e.vectors[1]?e.vectors[1][i]:0)*s[1]})),info:{explained:trace>0?(Math.max(0,e.values[0])+Math.max(0,e.values[1]||0))/trace:null,scree:trace>0?e.values.map(v=>Math.max(0,v)/trace):null,screeLabel:'share of variance (trace of B)'}};
}
function landmarkMDS(n,adj,L,tick,distRows){
 const{rows,marks}=landmarkRows(n,adj,Math.max(3,L),distRows,f=>tick&&tick(f*.8));
 const l=rows.length,Dl=Array.from({length:l},(_,a)=>Float64Array.from({length:l},(_,b)=>rows[a][marks[b]]**2)),mu=new Float64Array(l);
 for(let b=0;b<l;b++){let s=0;for(let a=0;a<l;a++)s+=Dl[a][b];mu[b]=s/l;}
 const E=sortedEig(doubleCenter(Dl.map(r=>Float64Array.from(r)))),pos_=E.values.reduce((s,v)=>s+Math.max(0,v),0)||1;
 const P=[0,1].map(t=>{const v=E.vec(t),lam=Math.max(1e-12,E.values[t]);return Float64Array.from(v,x=>x/Math.sqrt(lam));});
 const pos=new Array(n);
 for(let i=0;i<n;i++){let x=0,y=0;for(let b=0;b<l;b++){const del=rows[b][i]**2-mu[b];x+=P[0][b]*del;y+=P[1][b]*del;}pos[i]={x:-.5*x,y:-.5*y};}
 return{pos,info:{landmarks:l,explained:(Math.max(0,E.values[0])+Math.max(0,E.values[1]))/pos_,scree:E.values.slice(0,12).map(v=>Math.max(0,v)/pos_),screeLabel:'share of landmark variance'}};
}
/* compressed sparse rows: symmetric operator o = D·v + Σ w_ij v_j, the inner loop of every sparse eigensolve */
function sparseOp(n,diag,off,idx,w){return v=>{const o=new Float64Array(n);for(let i=0;i<n;i++){let a=diag?diag[i]*v[i]:0;for(let p=off[i],e=off[i+1];p<e;p++)a+=w[p]*v[idx[p]];o[i]=a;}return o;};}
const eigTol=n=>n>20000?1e-5:1e-6,filterDegree=n=>n>20000?12:24;
function components(n,adj){const c=new Int32Array(n).fill(-1);let k=0;for(let s=0;s<n;s++){if(c[s]>=0)continue;c[s]=k;const q=[s];for(let z=0;z<q.length;z++)for(const w of adj[q[z]])if(c[w]<0){c[w]=k;q.push(w);}k++;}return k;}
function spectral(n,adj,tick,reg){ // Laplacian eigenmaps (normalised); disconnected graphs get the regularised operator
 const deg=adj.map(a=>a.length),mean=deg.reduce((s,x)=>s+x,0)/Math.max(1,n),comps=components(n,adj),tau=reg!=null?reg*mean:comps>1?mean:1e-9,s=Float64Array.from(deg,d=>1/Math.sqrt(d+tau));
 const off=new Int32Array(n+1);for(let i=0;i<n;i++)off[i+1]=off[i]+adj[i].length;const idx=new Int32Array(off[n]),w=new Float64Array(off[n]);
 for(let i=0;i<n;i++){let p=off[i];for(const j of adj[i]){idx[p]=j;w[p++]=s[i]*s[j];}}
 const base=sparseOp(n,null,off,idx,w),mul=tau>1e-6?v=>{let t=0;for(let i=0;i<n;i++)t+=s[i]*v[i];t*=tau/n;const o=base(v);for(let i=0;i<n;i++)o[i]+=s[i]*t;return o;}:base;
 const q0=Float64Array.from(deg,d=>Math.sqrt(d+tau)),nq=Math.sqrt(dot(q0,q0));for(let i=0;i<n;i++)q0[i]/=nq;
 let starts;if(n>DENSE_EIG){const h=landmarkMDS(n,adj,32).pos;starts=[Float64Array.from(h,(p,i)=>(p.x+.3*p.y)/s[i]),Float64Array.from(h,(p,i)=>(p.y-.3*p.x)/s[i])];}
 const e=eigs(n,mul,Math.min(n-1,8),{which:'LA',deflate:[q0],tick,need:2,starts,filter:true,tol:eigTol(n),degree:filterDegree(n)});
 return{pos:Array.from({length:n},(_,i)=>({x:e.vectors[0][i]*s[i],y:(e.vectors[1]?e.vectors[1][i]:0)*s[i]})),info:{components:comps,regularisation:tau>1e-6?+tau.toFixed(3):0,lanczosSteps:e.steps,residual:e.residual,scree:e.values.map(v=>1-v),screeLabel:'Laplacian eigenvalue λ (after the trivial one)',screeKind:'num'}};
}
function symmetricKernel(n,K,f){ // kNN lists → symmetric sparse weights (max of the two directions)
 const rows=Array.from({length:n},()=>new Map());
 for(let i=0;i<n;i++)for(let t=0;t<K.k;t++){const j=K.idx[i*K.k+t];if(j<0)continue;const w=f(i,j,K.dist[i*K.k+t]);if(w>(rows[i].get(j)||0)){rows[i].set(j,w);rows[j].set(i,Math.max(w,rows[j].get(i)||0));}}
 return rows;
}
function diffusionMap(n,K,t,tick){
 const sig=new Float64Array(n),h=Math.max(1,Math.floor(K.k/2));for(let i=0;i<n;i++){const d=K.dist[i*K.k+h-1];sig[i]=Number.isFinite(d)&&d>0?d:1;}
 const W=symmetricKernel(n,K,(i,j,d)=>Math.exp(-d*d/(sig[i]*sig[j]))),q=Float64Array.from(W,r=>{let s=1;for(const w of r.values())s+=w;return s;});
 const Wt=W.map((r,i)=>new Map([...r].map(([j,w])=>[j,w/(q[i]*q[j])]))),dd=Float64Array.from(Wt,(r,i)=>{let s=1/(q[i]*q[i]);for(const w of r.values())s+=w;return s;});
 const s=Float64Array.from(dd,x=>1/Math.sqrt(x)),self=Float64Array.from(q,(x,i)=>1/(x*x));
 const off=new Int32Array(n+1);for(let i=0;i<n;i++)off[i+1]=off[i]+Wt[i].size;const idx=new Int32Array(off[n]),wv=new Float64Array(off[n]);
 for(let i=0;i<n;i++){let p=off[i];for(const[j,w]of Wt[i]){idx[p]=j;wv[p++]=w*s[i]*s[j];}}
 const mul=sparseOp(n,Float64Array.from(self,(x,i)=>x*s[i]*s[i]),off,idx,wv);
 const q0=Float64Array.from(dd,x=>Math.sqrt(x)),nq=Math.sqrt(dot(q0,q0));for(let i=0;i<n;i++)q0[i]/=nq;
 const e=eigs(n,mul,Math.min(n-1,8),{which:'LA',deflate:[q0],tick,need:2,filter:true,tol:eigTol(n),degree:filterDegree(n)}),lam=e.values.map(l=>Math.sign(l)*Math.abs(l)**t);
 return{pos:Array.from({length:n},(_,i)=>({x:lam[0]*e.vectors[0][i]*s[i],y:lam[1]*(e.vectors[1]?e.vectors[1][i]:0)*s[i]})),info:{t,k:K.k,scree:e.values,screeLabel:'diffusion eigenvalue (after the stationary one)',screeKind:'num'}};
}
function kernelPCA(X,sigmaScale,tick){
 const D=featureD2(X),n=D.length,ds=[];for(let i=0;i<n;i+=Math.max(1,Math.floor(n/300)))for(let j=0;j<i;j++)ds.push(D[i][j]);ds.sort((a,b)=>a-b);
 const sigma=Math.sqrt(ds[ds.length>>1]||1)*sigmaScale,g=1/(2*sigma*sigma);for(const r of D)for(let j=0;j<n;j++)r[j]=Math.exp(-r[j]*g);
 const rm=new Float64Array(n);let gm=0;for(let i=0;i<n;i++){let s=0;for(let j=0;j<n;j++)s+=D[i][j];rm[i]=s/n;gm+=s;}gm/=n*n;
 for(let i=0;i<n;i++)for(let j=0;j<n;j++)D[i][j]=D[i][j]-rm[i]-rm[j]+gm;
 let trace=0;for(let i=0;i<n;i++)trace+=D[i][i];
 const e=eigs(n,mulDense(D),Math.min(n,10),{which:'LA',tick}),s=e.values.map(l=>Math.sqrt(Math.max(0,l)));
 return{pos:Array.from({length:n},(_,i)=>({x:e.vectors[0][i]*s[0],y:(e.vectors[1]?e.vectors[1][i]:0)*s[1]})),info:{sigma,explained:trace>0?(e.values[0]+(e.values[1]||0))/trace:null,scree:trace>0?e.values.map(v=>Math.max(0,v)/trace):null,screeLabel:'share of kernel variance'}};
}
function lle(X,k,tick){
 const n=X.length,K=knnFeatures(X,k,f=>tick&&tick(f*.3)),d=X[0].length,W=Array.from({length:n},()=>new Map());
 for(let i=0;i<n;i++){
  const nb=[];for(let t=0;t<k;t++){const j=K.idx[i*k+t];if(j>=0)nb.push(j);}const m=nb.length;if(!m)continue;
  const C=nb.map(a=>nb.map(b=>{let s=0;for(let t=0;t<d;t++)s+=(X[i][t]-X[a][t])*(X[i][t]-X[b][t]);return s;}));
  let tr=0;for(let a=0;a<m;a++)tr+=C[a][a];const reg=(tr>0?tr:1)*1e-3;for(let a=0;a<m;a++)C[a][a]+=reg;
  const w=solveSmall(C,new Array(m).fill(1)),sw=w.reduce((s,x)=>s+x,0)||1;nb.forEach((j,a)=>W[i].set(j,w[a]/sw));
 }
 const M=Array.from({length:n},(_,i)=>{const r=new Float64Array(n);r[i]=1;return r;});
 for(let i=0;i<n;i++){for(const[j,w]of W[i]){M[i][j]-=w;M[j][i]-=w;}const e=[...W[i]];for(const[a,wa]of e)for(const[b,wb]of e)M[a][b]+=wa*wb;}
 let tr=0;for(let i=0;i<n;i++)tr+=M[i][i];const eps=Math.max(1e-10,tr/n*1e-6);for(let i=0;i<n;i++)M[i][i]+=eps;
 if(tick)tick(.45);if(!cholesky(M))throw Error('LLE: the reconstruction matrix is not positive definite; raise the number of neighbours');
 const solve=cholSolve(M),one=new Float64Array(n).fill(1/Math.sqrt(n));
 const e=eigs(n,solve,2,{which:'LA',deflate:[one],tick:f=>tick&&tick(.5+f*.5)});
 return{pos:Array.from({length:n},(_,i)=>({x:e.vectors[0][i],y:e.vectors[1]?e.vectors[1][i]:0})),info:{k,scree:e.values.map(v=>1/v-eps),screeLabel:'LLE cost eigenvalue (after the constant one)',screeKind:'num'}};
}
function dijkstra(n,G,s,out){ // G: neighbour lists [[j,w],...]
 out.fill(Infinity);out[s]=0;const hp=[[0,s]];
 const push=e=>{hp.push(e);let i=hp.length-1;while(i){const p=(i-1)>>1;if(hp[p][0]<=hp[i][0])break;[hp[p],hp[i]]=[hp[i],hp[p]];i=p;}};
 const pop=()=>{const top=hp[0],last=hp.pop();if(hp.length){hp[0]=last;let i=0;for(;;){let c=2*i+1;if(c>=hp.length)break;if(c+1<hp.length&&hp[c+1][0]<hp[c][0])c++;if(hp[c][0]>=hp[i][0])break;[hp[c],hp[i]]=[hp[i],hp[c]];i=c;}}return top;};
 while(hp.length){const[d,u]=pop();if(d>out[u])continue;for(const[v,w]of G[u]){const nd=d+w;if(nd<out[v]){out[v]=nd;push([nd,v]);}}}
 return out;
}
function isomap(X,k,landmarks,tick){
 const n=X.length,K=knnFeatures(X,k,f=>tick&&tick(f*.4)),G=Array.from({length:n},()=>[]);
 for(let i=0;i<n;i++)for(let t=0;t<k;t++){const j=K.idx[i*k+t];if(j<0)continue;const w=K.dist[i*k+t];G[i].push([j,w]);G[j].push([i,w]);}
 const rowFor=s=>{const r=dijkstra(n,G,s,new Float64Array(n));for(let i=0;i<n;i++)if(!Number.isFinite(r[i]))r[i]=-1;return r;};
 if(n<=1200){const D=Array.from({length:n},(_,s)=>rowFor(s));let mx=0;for(const r of D)for(const x of r)if(x>mx)mx=x;for(const r of D)for(let j=0;j<n;j++)r[j]=(r[j]<0?mx*1.2+1:r[j])**2;const res=classicalMDS(D,f=>tick&&tick(.6+f*.4));res.info.k=k;res.info.variant='exact (all-pairs geodesics)';return res;}
 const res=landmarkMDS(n,null,landmarks,f=>tick&&tick(.4+f*.6),rowFor);res.info.k=k;res.info.variant='landmark Isomap';return res;
}
/* Barnes–Hut repulsion: quadtree over the embedding, cells far enough away (size/distance < θ) act as one body.
   Writes −Σ w²(yᵢ−yⱼ) into G and returns Z = Σ w over all ordered pairs, as the exact loop does. */
function bhRepulsion(n,Y,G,theta,T){
 let cap=T.cap||0;const grow=c=>{T.cap=cap=c;T.cx=new Float64Array(c);T.cy=new Float64Array(c);T.hw=new Float64Array(c);T.m=new Float64Array(c);T.sx=new Float64Array(c);T.sy=new Float64Array(c);T.ch=new Int32Array(c);T.pt=new Int32Array(c);};
 if(cap<8*n+64)grow(8*n+64);
 let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;for(let i=0;i<n;i++){const x=Y[2*i],y=Y[2*i+1];if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;}
 let used=1;const{cx,cy,hw,m,sx,sy,ch,pt}=T;
 const init=(k,x,y,h)=>{cx[k]=x;cy[k]=y;hw[k]=h;m[k]=0;sx[k]=0;sy[k]=0;ch[k]=-1;pt[k]=-1;};
 init(0,(x0+x1)/2,(y0+y1)/2,Math.max(x1-x0,y1-y0)/2*1.0001+1e-12);
 for(let p=0;p<n;p++){
  const px=Y[2*p],py=Y[2*p+1];let k=0,depth=0;
  for(;;){
   if(ch[k]>=0){m[k]++;sx[k]+=px;sy[k]+=py;k=ch[k]+(px>=cx[k]?1:0)+(py>=cy[k]?2:0);depth++;continue;}
   if(pt[k]<0){pt[k]=p;m[k]=1;sx[k]=px;sy[k]=py;break;}
   const q=pt[k],qx=Y[2*q],qy=Y[2*q+1];
   if(depth>48||(qx===px&&qy===py)){m[k]++;sx[k]+=px;sy[k]+=py;break;} // coincident points share a leaf
   if(used+4>T.cap)return null;
   const c=used;used+=4;const h=hw[k]/2;
   for(let t=0;t<4;t++)init(c+t,cx[k]+(t&1?h:-h),cy[k]+(t&2?h:-h),h);
   ch[k]=c;pt[k]=-2;const qc=c+(qx>=cx[k]?1:0)+(qy>=cy[k]?2:0);pt[qc]=q;m[qc]=m[k];sx[qc]=sx[k];sy[qc]=sy[k];
  }
 }
 for(let k=0;k<used;k++)if(m[k]>0){sx[k]/=m[k];sy[k]/=m[k];}
 const t2=theta*theta,stack=new Int32Array(Math.max(64,4*49+8));let Z=0;
 for(let i=0;i<n;i++){
  const xi=Y[2*i],yi=Y[2*i+1];let gx=0,gy=0,top=0;stack[top++]=0;
  while(top){const k=stack[--top];if(m[k]===0)continue;
   const dx=xi-sx[k],dy=yi-sy[k],d2=dx*dx+dy*dy;
   if(ch[k]<0){if(pt[k]===i){Z+=m[k]-1;continue;}const w=1/(1+d2),f=m[k]*w*w;Z+=m[k]*w;gx-=f*dx;gy-=f*dy;continue;}
   const sz=2*hw[k];if(sz*sz<t2*d2){const w=1/(1+d2),f=m[k]*w*w;Z+=m[k]*w;gx-=f*dx;gy-=f*dy;continue;}
   const c=ch[k];stack[top++]=c;stack[top++]=c+1;stack[top++]=c+2;stack[top++]=c+3;}
  G[2*i]=gx;G[2*i+1]=gy;
 }
 return Z;
}
const TSNE_EXACT=1500;
function tsne(n,Kn,perp,seed,init,tick){ // Kn: kNN (3·perplexity) with distances; exact repulsion up to TSNE_EXACT vertices, Barnes–Hut above
 const k=Kn.k,P=new Float64Array(n*k),target=Math.log(perp);
 for(let i=0;i<n;i++){let lo=0,hi=Infinity,beta=1;const off=i*k;let d0=Infinity;for(let t=0;t<k;t++)if(Kn.idx[off+t]>=0&&Kn.dist[off+t]<d0)d0=Kn.dist[off+t];
  for(let it=0;it<64;it++){let sum=0,H=0;for(let t=0;t<k;t++){if(Kn.idx[off+t]<0){P[off+t]=0;continue;}const dd=Kn.dist[off+t]**2-d0*d0,p=Math.exp(-dd*beta);P[off+t]=p;sum+=p;H+=dd*p;}
   sum=sum||1e-300;const ent=Math.log(sum)+beta*H/sum;if(Math.abs(ent-target)<1e-5)break;if(ent>target){lo=beta;beta=hi===Infinity?beta*2:(beta+hi)/2;}else{hi=beta;beta=(lo+beta)/2;}}
  let s=0;for(let t=0;t<k;t++)s+=P[off+t];for(let t=0;t<k;t++)P[off+t]/=s||1;}
 const sym=Array.from({length:n},()=>new Map());for(let i=0;i<n;i++)for(let t=0;t<k;t++){const j=Kn.idx[i*k+t];if(j<0)continue;const p=P[i*k+t]/(2*n);sym[i].set(j,(sym[i].get(j)||0)+p);sym[j].set(i,(sym[j].get(i)||0)+p);}
 const Pi=sym.map(m=>Int32Array.from(m.keys())),Pv=sym.map(m=>Float64Array.from(m.values()));
 const Y=new Float64Array(2*n),r=rng(seed);
 if(init){let sd=0;for(let i=0;i<n;i++){Y[2*i]=init[i].x;Y[2*i+1]=init[i].y;}for(let i=0;i<2*n;i++)sd+=Y[i]*Y[i];sd=Math.sqrt(sd/(2*n))||1;for(let i=0;i<2*n;i++)Y[i]=Y[i]/sd*1e-4+(r()-.5)*1e-6;}
 else for(let i=0;i<2*n;i++)Y[i]=gauss(r)*1e-4;
 const U=new Float64Array(2*n),G=new Float64Array(2*n),gains=new Float64Array(2*n).fill(1),iters=n>1000?750:1000,lr=Math.max(50,n/12),trace=[],bh=n>TSNE_EXACT,tree={};
 for(let it=0;it<iters;it++){
  const ex=it<250?12:1,mom=it<250?.5:.8;G.fill(0);let Z=0;
  if(bh){Z=bhRepulsion(n,Y,G,.5,tree);if(Z===null){tree.cap=0;Z=bhRepulsion(n,Y,G,.5,tree)||1;}}
  else for(let i=0;i<n;i++){const xi=Y[2*i],yi=Y[2*i+1];let gx=0,gy=0;for(let j=0;j<n;j++){if(j===i)continue;const dx=xi-Y[2*j],dy=yi-Y[2*j+1],w=1/(1+dx*dx+dy*dy);Z+=w;const w2=w*w;gx-=w2*dx;gy-=w2*dy;}G[2*i]=gx;G[2*i+1]=gy;}
  for(let i=0;i<2*n;i++)G[i]/=Z; // repulsion: −Σ w²(yi−yj)/Z
  let kl=0;
  for(let i=0;i<n;i++){const xi=Y[2*i],yi=Y[2*i+1],J=Pi[i],V=Pv[i];let ax=0,ay=0;for(let t=0;t<J.length;t++){const j=J[t],dx=xi-Y[2*j],dy=yi-Y[2*j+1],w=1/(1+dx*dx+dy*dy);ax+=V[t]*w*dx;ay+=V[t]*w*dy;if((it%50)===49||it===iters-1)kl+=V[t]*Math.log(Math.max(1e-300,V[t])/Math.max(1e-300,w/Z));}
   G[2*i]=4*(ex*ax+G[2*i]);G[2*i+1]=4*(ex*ay+G[2*i+1]);}
  for(let i=0;i<2*n;i++){gains[i]=Math.sign(G[i])!==Math.sign(U[i])?gains[i]+.2:Math.max(.01,gains[i]*.8);U[i]=mom*U[i]-lr*gains[i]*G[i];Y[i]+=U[i];}
  let mx=0,my=0;for(let i=0;i<n;i++){mx+=Y[2*i];my+=Y[2*i+1];}mx/=n;my/=n;for(let i=0;i<n;i++){Y[2*i]-=mx;Y[2*i+1]-=my;}
  if(it<250&&(it&15)===15){let sd=0;for(let i=0;i<2*n;i++)sd+=Y[i]*Y[i];sd=Math.sqrt(sd/(2*n));if(sd<1e-6&&sd>0){const f=1e-4/sd;for(let i=0;i<2*n;i++){Y[i]*=f;U[i]*=f;}}} // linear regime: rescaling keeps the direction, avoids underflow
  if((it%50)===49||it===iters-1)trace.push({x:it+1,y:kl});if(tick&&(it&15)===0)tick(it/iters);
 }
 return{pos:Array.from({length:n},(_,i)=>({x:Y[2*i],y:Y[2*i+1]})),info:{variant:bh?'Barnes–Hut (θ = 0.5)':'exact repulsion',perplexity:perp,iterations:iters,kl:trace.length?trace[trace.length-1].y:null,trace,traceLabel:'KL divergence',traceRefs:[{axis:'x',v:250,label:'exaggeration off'}]}};
}
function fitAB(minDist){
 const xs=Array.from({length:300},(_,i)=>(i+1)/100),ys=xs.map(x=>x<minDist?1:Math.exp(-(x-minDist)));
 const err=(a,b)=>{let s=0;for(let i=0;i<300;i++){const f=1/(1+a*xs[i]**(2*b))-ys[i];s+=f*f;}return s;};
 let A=1,B=1,E=Infinity;for(let a=.05;a<=8;a+=.05)for(let b=.2;b<=2.5;b+=.02){const e=err(a,b);if(e<E){E=e;A=a;B=b;}}
 for(let step=.02;step>1e-4;step/=2)for(let it=0;it<20;it++){let moved=false;for(const[da,db]of[[step,0],[-step,0],[0,step/2],[0,-step/2]]){const e=err(A+da,B+db);if(A+da>0&&B+db>0&&e<E){E=e;A+=da;B+=db;moved=true;}}if(!moved)break;}
 return[A,B];
}
function umap(n,K,{minDist=.1,epochs,seed=1,negRate=5,init:initPos,initName},tick){
 const k=K.k,target=Math.log2(k),rho=new Float64Array(n),sig=new Float64Array(n);
 for(let i=0;i<n;i++){const off=i*k;let r0=Infinity;for(let t=0;t<k;t++){const d=K.dist[off+t];if(K.idx[off+t]>=0&&d>0&&d<r0)r0=d;}rho[i]=Number.isFinite(r0)?r0:0;
  let lo=0,hi=Infinity,s=1;for(let it=0;it<64;it++){let sum=0;for(let t=0;t<k;t++){if(K.idx[off+t]<0)continue;const d=K.dist[off+t]-rho[i];sum+=d>0?Math.exp(-d/s):1;}if(Math.abs(sum-target)<1e-5)break;if(sum>target){hi=s;s=(lo+hi)/2;}else{lo=s;s=hi===Infinity?s*2:(lo+hi)/2;}}
  sig[i]=Math.max(s,1e-3*(rho[i]||1));}
 const W=Array.from({length:n},()=>new Map());
 for(let i=0;i<n;i++)for(let t=0;t<k;t++){const j=K.idx[i*k+t];if(j<0||j===i)continue;const d=K.dist[i*k+t]-rho[i];W[i].set(j,d>0?Math.exp(-d/sig[i]):1);}
 const H=[],Tl=[],Wl=[];
 for(let i=0;i<n;i++)for(const[j,a]of W[i]){if(j<i&&W[j].has(i))continue;const b=W[j].get(i)||0,w=a+b-a*b;H.push(i,j);Tl.push(j,i);Wl.push(w,w);}
 const head=Int32Array.from(H),tail=Int32Array.from(Tl),wt=Float64Array.from(Wl);
 const E=epochs||(n<=10000?500:n<=30000?200:120),[A,B]=fitAB(minDist),wmax=wt.reduce((m,x)=>x>m?x:m,1e-9),ne=wt.length;
 const eps=new Float64Array(ne),next=new Float64Array(ne),epsN=new Float64Array(ne),nextN=new Float64Array(ne);
 for(let e=0;e<ne;e++){const n_=wt[e]/wmax*E;eps[e]=n_>0?E/n_:-1;next[e]=eps[e];epsN[e]=eps[e]/negRate;nextN[e]=epsN[e];}
 // initialisation: a global layout (landmark MDS of the graph, or PCA of the features) scaled to ±10
 const r=rng(seed),Y=new Float64Array(2*n),init=initName||'random';
 if(initPos){let mx=0;for(let i=0;i<n;i++){Y[2*i]=initPos[i].x;Y[2*i+1]=initPos[i].y;mx=Math.max(mx,Math.abs(Y[2*i]),Math.abs(Y[2*i+1]));}for(let i=0;i<2*n;i++)Y[i]=Y[i]/(mx||1)*10+gauss(r)*1e-4;}
 else for(let i=0;i<2*n;i++)Y[i]=r()*20-10;
 const clip=x=>x>4?4:x<-4?-4:x,a=A,b=B;
 for(let ep=0;ep<E;ep++){
  const alpha=1-ep/E;
  for(let e=0;e<ne;e++){
   if(eps[e]<0||next[e]>ep)continue;const j=head[e],kk=tail[e];
   let dx=Y[2*j]-Y[2*kk],dy=Y[2*j+1]-Y[2*kk+1],d2=dx*dx+dy*dy;
   if(d2>0){const pb=Math.pow(d2,b),g=-2*a*b*(pb/d2)/(a*pb+1),gx=clip(g*dx)*alpha,gy=clip(g*dy)*alpha;Y[2*j]+=gx;Y[2*j+1]+=gy;Y[2*kk]-=gx;Y[2*kk+1]-=gy;}
   next[e]+=eps[e];
   const nneg=Math.floor((ep-nextN[e])/epsN[e]);
   for(let p=0;p<nneg;p++){const q=Math.floor(r()*n);if(q===j)continue;dx=Y[2*j]-Y[2*q];dy=Y[2*j+1]-Y[2*q+1];d2=dx*dx+dy*dy;
    if(d2>0){const g=2*b/((.001+d2)*(a*Math.pow(d2,b)+1));Y[2*j]+=clip(g*dx)*alpha;Y[2*j+1]+=clip(g*dy)*alpha;}else{Y[2*j]+=4*alpha*(r()-.5);Y[2*j+1]+=4*alpha*(r()-.5);}}
   if(nneg>0)nextN[e]+=nneg*epsN[e];
  }
  if(tick&&(ep&3)===0)tick(.1+.9*ep/E);
 }
 return{pos:Array.from({length:n},(_,i)=>({x:Y[2*i],y:Y[2*i+1]})),info:{k,minDist,a:+A.toFixed(4),b:+B.toFixed(4),epochs:E,init,edges:ne/2}};
}
function smacof(D2,init,tick,budget=1e9){ // weighted stress, w = d^-2, localised (Gauss–Seidel) majorisation
 const n=D2.length,D=D2.map(r=>Float64Array.from(r,x=>Math.sqrt(x))),X=new Float64Array(2*n);init.forEach((p,i)=>{X[2*i]=p.x;X[2*i+1]=p.y;});
 const stress=()=>{let s=0,t=0;for(let i=0;i<n;i++)for(let j=0;j<i;j++){const d=D[i][j];if(!d)continue;const w=1/(d*d),r=hyp(X[2*i]-X[2*j],X[2*i+1]-X[2*j+1]);s+=w*(r-d)**2;t+=w*d*d;}return s/t;};
 // scale the start to the distances
 {let a=0,b=0;for(let i=0;i<n;i++)for(let j=0;j<i;j++){const d=D[i][j];if(!d)continue;const w=1/(d*d),r=hyp(X[2*i]-X[2*j],X[2*i+1]-X[2*j+1]);a+=w*d*r;b+=w*r*r;}const s=b>0?a/b:1;for(let i=0;i<2*n;i++)X[i]*=s;}
 const trace=[];let prev=stress(),sweeps=0;const t0=now();trace.push({x:0,y:prev});
 for(;sweeps<300&&now()-t0<budget;sweeps++){
  for(let i=0;i<n;i++){const Di=D[i];let nx=0,ny=0,den=0;const xi=X[2*i],yi=X[2*i+1];
   for(let j=0;j<n;j++){if(j===i)continue;const d=Di[j];if(!d)continue;const w=1/(d*d),dx=xi-X[2*j],dy=yi-X[2*j+1],r=hyp(dx,dy)||1e-9;nx+=w*(X[2*j]+d*dx/r);ny+=w*(X[2*j+1]+d*dy/r);den+=w;}
   if(den>0){X[2*i]=nx/den;X[2*i+1]=ny/den;}}
  if(sweeps%4===3){const s=stress();trace.push({x:sweeps+1,y:s});if(Math.abs(prev-s)<1e-5*prev)break;prev=s;}
  if(tick)tick(Math.min(.99,sweeps/120));
 }
 const fin=stress();if(trace[trace.length-1].x!==sweeps)trace.push({x:sweeps,y:fin});
 return{pos:Array.from({length:n},(_,i)=>({x:X[2*i],y:X[2*i+1]})),info:{sweeps,stress:fin,trace,traceLabel:'normalised stress'}};
}
function kamadaKawai(D2,init,tick,budget=1e9){ // energy Σ (|pi−pj| − dij)²/dij², per-vertex damped Newton from the classical MDS start
 const n=D2.length,D=D2.map(r=>Float64Array.from(r,x=>Math.sqrt(x))),X=new Float64Array(2*n);init.forEach((p,i)=>{X[2*i]=p.x;X[2*i+1]=p.y;});
 {let a=0,b=0;for(let i=0;i<n;i++)for(let j=0;j<i;j++){const d=D[i][j];if(!d)continue;const w=1/(d*d),r=hyp(X[2*i]-X[2*j],X[2*i+1]-X[2*j+1]);a+=w*d*r;b+=w*r*r;}const sc=b>0?a/b:1;for(let i=0;i<2*n;i++)X[i]*=sc;}
 const energy=()=>{let e=0;for(let i=0;i<n;i++)for(let j=0;j<i;j++){const d=D[i][j];if(!d)continue;const r=hyp(X[2*i]-X[2*j],X[2*i+1]-X[2*j+1])-d;e+=r*r/(d*d);}return e;};
 const local=(m,px,py)=>{let e=0;const Dm=D[m];for(let i=0;i<n;i++){if(i===m)continue;const d=Dm[i];if(!d)continue;const r=hyp(px-X[2*i],py-X[2*i+1])-d;e+=r*r/(d*d);}return e;};
 const trace=[{x:0,y:energy()}],t0=now();let sw=0;
 for(;sw<200&&now()-t0<budget;sw++){
  let maxStep=0;
  for(let m=0;m<n;m++){let gx=0,gy=0,hxx=0,hyy=0,hxy=0,e0=0;const xm=X[2*m],ym=X[2*m+1],Dm=D[m];
   for(let i=0;i<n;i++){if(i===m)continue;const d=Dm[i];if(!d)continue;const k=1/(d*d),dx=xm-X[2*i],dy=ym-X[2*i+1],r=hyp(dx,dy)||1e-9,r3=r*r*r;
    e0+=k*(r-d)*(r-d);gx+=k*(dx-d*dx/r);gy+=k*(dy-d*dy/r);hxx+=k*(1-d*dy*dy/r3);hyy+=k*(1-d*dx*dx/r3);hxy+=k*d*dx*dy/r3;}
   // Newton step on the 2×2 Hessian; if it is indefinite fall back to a scaled gradient step; halve until the local energy drops
   const det=hxx*hyy-hxy*hxy;let sx,sy;if(det>1e-12&&hxx>0){sx=(-gx*hyy+gy*hxy)/det;sy=(-gy*hxx+gx*hxy)/det;}else{const t=1/(Math.abs(hxx)+Math.abs(hyy)+1e-9);sx=-gx*t;sy=-gy*t;}
   for(let h=0;h<6;h++){const px=xm+sx,py=ym+sy;if(local(m,px,py)<=e0){X[2*m]=px;X[2*m+1]=py;const l=hyp(sx,sy);if(l>maxStep)maxStep=l;break;}sx/=2;sy/=2;}}
  if(sw%3===2)trace.push({x:sw+1,y:energy()});if(tick)tick(Math.min(.99,sw/60));if(maxStep<1e-5)break;
 }
 if(trace[trace.length-1].x!==sw)trace.push({x:sw,y:energy()});
 return{pos:Array.from({length:n},(_,i)=>({x:X[2*i],y:X[2*i+1]})),info:{sweeps:sw,energy:trace[trace.length-1].y,trace,traceLabel:'Kamada–Kawai energy'}};
}
function sammon(X,init,tick,budget=1e9){ // pseudo-Newton (Sammon 1969) with step control: the error never increases
 const n=X.length,D=featureD2(X).map(r=>r.map(Math.sqrt)),Y=new Float64Array(2*n);init.forEach((p,i)=>{Y[2*i]=p.x;Y[2*i+1]=p.y;});
 let c=0;for(let i=0;i<n;i++)for(let j=0;j<i;j++)c+=D[i][j];c=c||1;
 {let a=0,b=0;for(let i=0;i<n;i++)for(let j=0;j<i;j++){const d=D[i][j];if(d<1e-12)continue;const r=hyp(Y[2*i]-Y[2*j],Y[2*i+1]-Y[2*j+1]);a+=r;b+=r*r/d;}const sc=b>0?a/b:1;for(let i=0;i<2*n;i++)Y[i]*=sc;}
 const E=()=>{let e=0;for(let i=0;i<n;i++)for(let j=0;j<i;j++){const d=D[i][j];if(d<1e-12)continue;const r=d-hyp(Y[2*i]-Y[2*j],Y[2*i+1]-Y[2*j+1]);e+=r*r/d;}return e/c;};
 let cur=E(),alpha=.3,it=0;const trace=[{x:0,y:cur}],U=new Float64Array(2*n),old=new Float64Array(2*n),t0=now();
 for(;it<400&&now()-t0<budget;it++){
  for(let i=0;i<n;i++){let g0=0,g1=0,h0=0,h1=0;const yi0=Y[2*i],yi1=Y[2*i+1];
   for(let j=0;j<n;j++){if(j===i)continue;const ds=D[i][j];if(ds<1e-12)continue;const d0=yi0-Y[2*j],d1=yi1-Y[2*j+1],d=hyp(d0,d1)||1e-9,q=(ds-d)/(d*ds),pp=1/(ds*d);
    g0+=q*d0;g1+=q*d1;h0+=pp*((ds-d)-d0*d0/d*(1+(ds-d)/d));h1+=pp*((ds-d)-d1*d1/d*(1+(ds-d)/d));}
   U[2*i]=(-2/c*g0)/(Math.abs(-2/c*h0)||1e-12);U[2*i+1]=(-2/c*g1)/(Math.abs(-2/c*h1)||1e-12);}
  old.set(Y);let next;
  for(;;){for(let i=0;i<2*n;i++)Y[i]=old[i]-alpha*U[i];next=E();if(next<=cur||alpha<1e-4)break;alpha/=2;}
  if(next>cur){Y.set(old);break;}
  const gain=cur-next;cur=next;alpha=Math.min(.6,alpha*1.15);trace.push({x:it+1,y:cur});
  if(tick)tick(it/400);if(gain<1e-9*cur)break;
 }
 const step=Math.max(1,Math.ceil(trace.length/150));
 return{pos:Array.from({length:n},(_,i)=>({x:Y[2*i],y:Y[2*i+1]})),info:{iterations:it,stress:cur,trace:trace.filter((_,i)=>i%step===0||i===trace.length-1),traceLabel:'Sammon stress'}};
}
function galois(vertices,gens,mask){
 if(!gens||!vertices[0].exact||!vertices[0].fieldVec)throw Error('Galois conjugates need a graph with exact field coordinates');
 const F=FieldCore.create(gens),dim=F.dim,E=F.embed;if(!(mask>0&&mask<dim))throw Error('no such conjugate');
 const sg=Float64Array.from({length:dim},(_,i)=>parity(i&mask)?-1:1);
 return{pos:vertices.map(v=>{const f=v.fieldVec;let x=0,y=0;for(let i=0;i<dim;i++){x+=sg[i]*f[i]*E[i];y+=sg[i]*f[dim+i]*E[i];}return{x,y:-y};}),info:{mask,flipped:gens.filter((g,i)=>mask>>i&1)}};
}

/* ── catalogue ── */
const METHODS={
 pca:{family:'Linear',limit:Infinity,input:'features'},random:{family:'Linear',limit:Infinity,input:'features'},
 mds:{family:'Distance',limit:Infinity,input:'graph'},landmark:{family:'Distance',limit:Infinity,input:'graph'},
 stress:{family:'Distance',limit:2500,input:'graph'},kamada:{family:'Distance',limit:1000,input:'graph'},sammon:{family:'Distance',limit:1500,input:'features'},
 spectral:{family:'Spectral',limit:Infinity,input:'graph'},diffusion:{family:'Spectral',limit:Infinity,input:'either'},kernel:{family:'Spectral',limit:2500,input:'features'},
 isomap:{family:'Manifold',limit:6000,input:'features'},lle:{family:'Manifold',limit:1500,input:'features'},tsne:{family:'Manifold',limit:20000,input:'either'},umap:{family:'Manifold',limit:Infinity,input:'either'}
};
const FEATURE_KNN_LIMIT=6000;
function run(key,vertices,edges,opt={},progress){
 const n=vertices.length,t0=now(),tick=f=>progress&&progress(f),adj=adjacency(n,edges);
 if(n<3)return{pos:vertices.map((_,i)=>({x:Math.cos(i),y:Math.sin(i)})),info:{note:'fewer than 3 vertices'}};
 const meta=METHODS[key],gens=opt.gens||null;let res,input;
 if(key.startsWith('galois')){res=galois(vertices,gens,+key.slice(6));input='exact coordinates, conjugated';}
 else{
  if(!meta)throw Error('unknown method '+key);
  if(n>meta.limit)throw Error(`${key} is limited to ${meta.limit.toLocaleString('en')} vertices (exact pairwise computation)`);
  const wantGraph=meta.input==='graph'||meta.input==='either'&&(opt.src==='structure'||opt.src==='auto'&&!(gens&&vertices[0].exact));
  const Fx=()=>{const f=features(vertices,adj,opt.src||'auto',gens);input=f.name;return f;};
  const scale=f=>opt.standardize==='on'?true:opt.standardize==='off'?false:f.scale;
  const seed=opt.seed??1;
  switch(key){
   case'pca':{const f=Fx();res=pca(f.X,scale(f));res.info.names=f.names;break;}
   case'random':{const f=Fx();res=randomProjection(f.X,seed,scale(f));break;}
   case'mds':if(n<=2500){input='shortest-path hop distances';const h=hopD2(n,adj,f=>tick(f*.5));res=classicalMDS(h.D,f=>tick(.5+f*.5));res.info.variant='classical (all pairs)';}else{input='shortest-path hop distances to landmarks';res=landmarkMDS(n,adj,opt.landmarks||100,tick);res.info.variant='landmark MDS (above 2,500 vertices)';}break;
   case'landmark':input='shortest-path hop distances to landmarks';res=landmarkMDS(n,adj,opt.landmarks||64,tick);break;
   case'stress':case'kamada':{input='shortest-path hop distances';const h=hopD2(n,adj,f=>tick(f*.2));
    const init=classicalMDS(h.D.map(r=>Float64Array.from(r)),f=>tick(.2+f*.1)).pos;if(key==='stress')res=smacof(h.D,init,f=>tick(.3+f*.7),opt.budget||15000);else res=kamadaKawai(h.D,init,f=>tick(.3+f*.7),opt.budget||15000);
    if(h.unreachable)res.info.note='disconnected: unreachable pairs use the diameter + 1';break;}
   case'sammon':{const f=Fx(),X=standardize(f.X,scale(f));res=sammon(X,pca(X,false).pos,tick,opt.budget||15000);break;}
   case'spectral':input='graph adjacency (normalised Laplacian)';res=spectral(n,adj,tick,opt.reg);break;
   case'kernel':{const f=Fx();res=kernelPCA(standardize(f.X,scale(f)),opt.sigma||1,tick);break;}
   case'lle':{const f=Fx();res=lle(standardize(f.X,scale(f)),Math.min(n-1,opt.k||12),tick);break;}
   case'isomap':{const f=Fx();res=isomap(standardize(f.X,scale(f)),Math.min(n-1,opt.k||10),opt.landmarks||100,tick);break;}
   case'diffusion':case'tsne':case'umap':{
    const k=Math.min(n-1,key==='tsne'?Math.max(5,Math.floor(3*(opt.perplexity||30))):opt.k||15);
    let K,X=null;
    if(wantGraph||n>FEATURE_KNN_LIMIT){if(!wantGraph&&n>FEATURE_KNN_LIMIT){const f=Fx();X=standardize(f.X,scale(f));input=f.name+'; neighbours searched in the graph (over '+FEATURE_KNN_LIMIT.toLocaleString('en')+' vertices)';}else input='graph neighbourhoods (breadth-first, hop distance)';K=knnGraph(n,adj,k,X);}
    else{const f=Fx();X=standardize(f.X,scale(f));K=knnFeatures(X,k,f=>tick(f*.3));}
    if(key==='diffusion')res=diffusionMap(n,K,opt.t??1,f=>tick(.3+f*.7));
    else if(key==='umap'){const init=X?{init:pca(X,false).pos,initName:'PCA of the features'}:{init:landmarkMDS(n,adj,64).pos,initName:'landmark MDS of the graph'};res=umap(n,K,{minDist:opt.minDist??.1,epochs:opt.epochs,seed,...init},f=>tick(.3+f*.7));}
    else{const perp=Math.min(opt.perplexity||30,(n-1)/3);const init=X?pca(X,false).pos:landmarkMDS(n,adj,64).pos;res=tsne(n,K,perp,seed,init,f=>tick(.3+f*.7));}
    break;}
  }
 }
 res.pos=normalize(res.pos);res.info.input=res.info.input||input;res.info.seconds=(now()-t0)/1000;res.info.n=n;
 return res;
}

function kthSmallest(a,k){ // max-heap of the k smallest values
 const h=new Float64Array(k);let size=0;
 for(let i=0;i<a.length;i++){const x=a[i];if(size<k){let p=size++;h[p]=x;while(p){const q=(p-1)>>1;if(h[q]>=h[p])break;const t=h[p];h[p]=h[q];h[q]=t;p=q;}}
  else if(x<h[0]){h[0]=x;let p=0;for(;;){let c=2*p+1;if(c>=k)break;if(c+1<k&&h[c+1]>h[c])c++;if(h[c]<=h[p])break;const t=h[p];h[p]=h[c];h[c]=t;p=c;}}}
 return size<k?Infinity:h[0];
}
/* ── quality against the graph: sampled hop distances, neighbourhoods and edge lengths ── */
function quality(pos,edges,opt={}){
 const n=pos.length,adj=adjacency(n,edges),r=rng(opt.seed||11);if(n<3)return null;
 const L=(a,b)=>hyp(pos[a].x-pos[b].x,pos[a].y-pos[b].y);
 // edge lengths
 const step=Math.max(1,Math.floor(edges.length/200000));let el=[];for(let e=0;e<edges.length;e+=step)el.push(L(edges[e][0],edges[e][1]));
 const mean=el.reduce((s,x)=>s+x,0)/(el.length||1),cv=el.length?Math.sqrt(el.reduce((s,x)=>s+(x-mean)**2,0)/el.length)/(mean||1):null;
 const sortedEl=[...el].sort((a,b)=>a-b),unit=sortedEl[sortedEl.length>>1]||1;
 // sampled pairs from breadth-first searches
 const S=Math.min(n,48),row=new Int32Array(n),hd=[],ld=[];
 for(let a=0;a<S;a++){const s=Math.floor(a*n/S);bfsRow(n,adj,s,row);const per=Math.max(1,Math.floor(n/600));for(let t=(a*7)%per;t<n;t+=per){if(t===s||row[t]<0)continue;hd.push(row[t]);ld.push(L(s,t)/unit);}}
 let spearman=null,stress=null,shepard=null,al=1;
 if(hd.length>2){
  const rank=v=>{const o=[...v.keys()].sort((a,b)=>v[a]-v[b]),rk=new Float64Array(v.length);for(let i=0;i<o.length;){let j=i;while(j+1<o.length&&v[o[j+1]]===v[o[i]])j++;const m=(i+j)/2;for(let t=i;t<=j;t++)rk[o[t]]=m;i=j+1;}return rk;};
  const ra=rank(hd),rb=rank(ld),m=(hd.length-1)/2;let sab=0,saa=0,sbb=0;for(let i=0;i<hd.length;i++){const x=ra[i]-m,y=rb[i]-m;sab+=x*y;saa+=x*x;sbb+=y*y;}spearman=sab/Math.sqrt(saa*sbb||1);
  let num=0,den=0;for(let i=0;i<hd.length;i++){const w=1/(hd[i]*hd[i]);num+=w*hd[i]*ld[i];den+=w*ld[i]*ld[i];}al=den>0?num/den:1;let s=0,t=0;for(let i=0;i<hd.length;i++){const w=1/(hd[i]*hd[i]);s+=w*(al*ld[i]-hd[i])**2;t+=w*hd[i]*hd[i];}stress=s/(t||1);
  const by=new Map();hd.forEach((d,i)=>{let a=by.get(d);if(!a)by.set(d,a=[]);a.push(ld[i]);});
  const ds=[...by.keys()].sort((a,b)=>a-b).slice(0,40),q=(a,p)=>a[Math.min(a.length-1,Math.floor(p*a.length))];
  shepard={d:ds,p10:[],p50:[],p90:[],count:[]};for(const d of ds){const a=by.get(d).sort((x,y)=>x-y);shepard.p10.push(q(a,.1));shepard.p50.push(q(a,.5));shepard.p90.push(q(a,.9));shepard.count.push(a.length);}
 }
 // neighbourhood preservation: graph neighbours among the nearest layout neighbours
 const V=Math.min(n,400);let np=0,cnt=0;const dist=new Float64Array(n);
 for(let a=0;a<V;a++){const v=Math.floor(a*n/V),k=Math.min(adj[v].length,25);if(!k)continue;for(let i=0;i<n;i++)dist[i]=i===v?Infinity:(pos[i].x-pos[v].x)**2+(pos[i].y-pos[v].y)**2;
  const nb=new Set(adj[v]),kth=kthSmallest(dist,k);let hit=0;for(const u of nb)if(dist[u]<=kth)hit++;np+=Math.min(1,hit/k);cnt++;}
 // per-vertex distortion: mean |α·ℓ − d| / d over the vertices within two hops (at most 48), α the best global scale
 const local=new Float32Array(n),stamp=new Int32Array(n).fill(-1),hop=new Int32Array(n),sc=al/unit;let lsum=0,lcnt=0;
 for(let v=0;v<n;v++){stamp[v]=v;hop[v]=0;const q=[v];let acc=0,c=0;
  for(let z=0;z<q.length&&c<48;z++){const u=q[z];if(hop[u]>=2)continue;for(const w of adj[u]){if(stamp[w]===v)continue;stamp[w]=v;hop[w]=hop[u]+1;q.push(w);const d=hop[w];acc+=Math.abs(sc*L(v,w)-d)/d;if(++c>=48)break;}}
  local[v]=c?acc/c:NaN;if(c){lsum+=local[v];lcnt++;}}
 return{np:cnt?np/cnt:null,spearman,stress,edgeCV:cv,shepard,pairs:hd.length,sources:S,unit,local,localMean:lcnt?lsum/lcnt:null};
}
/* orthogonal Procrustes in the plane: the rotation or reflection of P that best matches R (both centred), then normalised.
   disparity = 1 − (Σ r·Qp)² / (Σ|p|² Σ|r|²): 0 when P is R up to rotation, reflection and scale */
function align(P,R){
 const n=P.length;if(!R||R.length!==n||n<2)return{pos:P,disparity:null,reflected:false};
 let px=0,py=0,rx=0,ry=0;for(let i=0;i<n;i++){px+=P[i].x;py+=P[i].y;rx+=R[i].x;ry+=R[i].y;}px/=n;py/=n;rx/=n;ry/=n;
 let C1=0,S1=0,C2=0,S2=0,pp=0,rr=0;
 for(let i=0;i<n;i++){const a=P[i].x-px,b=P[i].y-py,c=R[i].x-rx,d=R[i].y-ry;C1+=a*c+b*d;S1+=a*d-b*c;C2+=a*c-b*d;S2+=a*d+b*c;pp+=a*a+b*b;rr+=c*c+d*d;}
 const v1=Math.hypot(C1,S1),v2=Math.hypot(C2,S2),refl=v2>v1*(1+1e-9),th=refl?Math.atan2(S2,C2):Math.atan2(S1,C1),co=Math.cos(th),si=Math.sin(th);
 const out=P.map(p=>{const a=p.x-px,b=refl?-(p.y-py):p.y-py;return{x:co*a-si*b,y:si*a+co*b};});
 const best=Math.max(v1,v2);return{pos:normalize(out),disparity:pp>0&&rr>0?Math.max(0,1-best*best/(pp*rr)):null,reflected:refl};
}
return{run,quality,align,landmarkRows,eigs,normalize,METHODS,lanczos,pca,features,adjacency,fitAB,knnFeatures,knnGraph,landmarkMDS,spectral};
})();
