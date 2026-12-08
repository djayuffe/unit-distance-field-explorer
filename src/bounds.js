/* Spectral, Lovász and fractional bounds. All are lower bounds on χ. */
const Bounds=(()=>{
/* Symmetric eigendecomposition: Householder tridiagonalisation + implicit QL. */
function eigsym(A,vectors){
 const n=A.length,V=A.map(r=>Float64Array.from(r)),d=new Float64Array(n),e=new Float64Array(n);
 for(let j=0;j<n;j++)d[j]=V[n-1][j];
 for(let i=n-1;i>0;i--){let scale=0,h=0;for(let k=0;k<i;k++)scale+=Math.abs(d[k]);
  if(scale===0){e[i]=d[i-1];for(let j=0;j<i;j++){d[j]=V[i-1][j];V[i][j]=0;V[j][i]=0;}}
  else{for(let k=0;k<i;k++){d[k]/=scale;h+=d[k]*d[k];}let f=d[i-1],g=f>0?-Math.sqrt(h):Math.sqrt(h);e[i]=scale*g;h-=f*g;d[i-1]=f-g;for(let j=0;j<i;j++)e[j]=0;
   for(let j=0;j<i;j++){f=d[j];V[j][i]=f;g=e[j]+V[j][j]*f;for(let k=j+1;k<=i-1;k++){g+=V[k][j]*d[k];e[k]+=V[k][j]*f;}e[j]=g;}
   f=0;for(let j=0;j<i;j++){e[j]/=h;f+=e[j]*d[j];}const hh=f/(h+h);for(let j=0;j<i;j++)e[j]-=hh*d[j];
   for(let j=0;j<i;j++){f=d[j];g=e[j];for(let k=j;k<=i-1;k++)V[k][j]-=f*e[k]+g*d[k];d[j]=V[i-1][j];V[i][j]=0;}}
  d[i]=h;}
 for(let i=0;i<n-1;i++){V[n-1][i]=V[i][i];V[i][i]=1;const h=d[i+1];if(h!==0){for(let k=0;k<=i;k++)d[k]=V[k][i+1]/h;for(let j=0;j<=i;j++){let g=0;for(let k=0;k<=i;k++)g+=V[k][i+1]*V[k][j];for(let k=0;k<=i;k++)V[k][j]-=g*d[k];}}for(let k=0;k<=i;k++)V[k][i+1]=0;}
 for(let j=0;j<n;j++){d[j]=V[n-1][j];V[n-1][j]=0;}V[n-1][n-1]=1;e[0]=0;
 for(let i=1;i<n;i++)e[i-1]=e[i];e[n-1]=0;let f=0,t=0;const eps=Math.pow(2,-52);
 for(let l=0;l<n;l++){t=Math.max(t,Math.abs(d[l])+Math.abs(e[l]));let m=l;while(m<n&&Math.abs(e[m])>eps*t)m++;
  if(m>l){let iter=0;do{if(++iter>80)break;let g=d[l],p=(d[l+1]-g)/(2*e[l]),r=Math.hypot(p,1);if(p<0)r=-r;d[l]=e[l]/(p+r);d[l+1]=e[l]*(p+r);const dl1=d[l+1];let h=g-d[l];for(let i=l+2;i<n;i++)d[i]-=h;f+=h;
    p=d[m];let c=1,c2=1,c3=1,s=0,s2=0;const el1=e[l+1];
    for(let i=m-1;i>=l;i--){c3=c2;c2=c;s2=s;g=c*e[i];h=c*p;r=Math.hypot(p,e[i]);e[i+1]=s*r;s=e[i]/r;c=p/r;p=c*d[i]-s*g;d[i+1]=h+s*(c*g+s*d[i]);
     if(vectors)for(let k=0;k<n;k++){const w=V[k][i+1];V[k][i+1]=s*V[k][i]+c*w;V[k][i]=c*V[k][i]-s*w;}}
    p=-s*s2*c3*el1*e[l]/dl1;e[l]=s*p;d[l]=c*p;}while(Math.abs(e[l])>eps*t);}
  d[l]+=f;e[l]=0;}
 return{values:d,vectors:V};
}
const zeros=n=>Array.from({length:n},()=>new Float64Array(n));
function spectrum(n,edges){
 const A=zeros(n);for(const[i,j]of edges)A[i][j]=A[j][i]=1;
 const values=Array.from(eigsym(A,false).values).sort((a,b)=>b-a);
 const max=values[0]||0,min=values[n-1]||0;
 return{values,max,min,hoffman:edges.length?1-max/min:1};
}
/* ϑ(Ḡ) by ADMM; the returned value is from an exactly feasible matrix, hence a certified
   (up to floating-point eigen error) lower bound: value ≤ ϑ(Ḡ) ≤ χ(G). */
function theta(n,edges,ms,progress){
 const E=zeros(n);for(const[i,j]of edges)E[i][j]=E[j][i]=1;for(let i=0;i<n;i++)E[i][i]=1;
 let Z=zeros(n),U=zeros(n),best=1,estimate=1,iter=0;const rho=Math.max(1,n/8),end=Date.now()+ms;
 for(let i=0;i<n;i++)Z[i][i]=1/n;
 while(iter<1500&&Date.now()<end){iter++;
  // X-step: projection of (Z-U+J/rho) onto {pattern(E), trace 1}
  const X=zeros(n);let tr=0;for(let i=0;i<n;i++)for(let j=0;j<n;j++)if(E[i][j]){X[i][j]=Z[i][j]-U[i][j]+1/rho;if(i===j)tr+=X[i][i];}
  const shift=(tr-1)/n;for(let i=0;i<n;i++)X[i][i]-=shift;
  // Z-step: projection onto the PSD cone
  const M=zeros(n);for(let i=0;i<n;i++)for(let j=0;j<n;j++)M[i][j]=X[i][j]+U[i][j];
  const{values,vectors}=eigsym(M,true),next=zeros(n);
  for(let k=0;k<n;k++){const l=values[k];if(l<=0)continue;for(let i=0;i<n;i++){const a=l*vectors[i][k];if(!a)continue;const row=next[i];for(let j=0;j<n;j++)row[j]+=a*vectors[j][k];}}
  let res=0;for(let i=0;i<n;i++)for(let j=0;j<n;j++){const r=X[i][j]-next[i][j];U[i][j]+=r;res+=r*r;}
  Z=next;
  if(iter%10===0||res<1e-14){
   const lmin=Math.min(...eigsym(X,false).values),add=Math.max(0,-lmin)+1e-12;let sum=0;for(let i=0;i<n;i++)for(let j=0;j<n;j++)sum+=X[i][j];
   estimate=sum;const feasible=(sum+n*add)/(1+n*add);best=Math.max(best,feasible);
   progress&&progress('ϑ(Ḡ) iteration '+iter+' · certified ≥ '+best.toFixed(4));
   if(Math.abs(estimate-best)<2e-4&&res<1e-9)break;
  }
 }
 return{lower:best,estimate,iterations:iter};
}
/* Maximum weight independent set, branch and bound with clique-cover bound. */
function mwis(n,M,w,end){
 let best=0,set=[],nodes=0,out=false;const cur=[];
 const rec=(P,weight)=>{
  if(out||((++nodes&1023)===0&&Date.now()>end)){out=true;return;}
  if(!P.length){if(weight>best){best=weight;set=cur.slice();}return;}
  const cliques=[],bound=[];let total=0;const order=[];
  for(const v of P){let c=cliques.find(c=>c.m.every(u=>M[v][u]));if(!c)cliques.push(c={m:[],w:0});c.m.push(v);c.w=Math.max(c.w,w[v]);}
  for(const c of cliques){total+=c.w;for(const v of c.m){order.push(v);bound.push(total);}}
  for(let i=order.length-1;i>=0;i--){if(weight+bound[i]<=best+1e-12)return;const v=order[i];cur.push(v);rec(order.slice(0,i).filter(u=>!M[v][u]),weight+w[v]);cur.pop();if(out)return;}
 };
 rec(Array.from({length:n},(_,i)=>i).filter(i=>w[i]>1e-12),0);
 return{weight:best,set,exact:!out};
}
/* max Σy  s.t.  Σ_{v∈I} y_v ≤ 1 for the independent sets found so far (dense simplex, Bland-safe). */
function simplex(rows,n){
 const m=rows.length,W=n+m+1,T=rows.map((r,i)=>{const t=new Float64Array(W);for(const v of r)t[v]=1;t[n+i]=1;t[W-1]=1;return t;}),obj=new Float64Array(W),basis=rows.map((_,i)=>n+i);
 for(let v=0;v<n;v++)obj[v]=-1;
 for(let it=0;it<20000;it++){
  let c=-1,low=-1e-9;for(let j=0;j<W-1;j++){if(obj[j]<low){c=j;if(it>4000)break;low=obj[j];}}
  if(c<0)break;
  let r=-1,ratio=Infinity;for(let i=0;i<m;i++)if(T[i][c]>1e-9){const q=T[i][W-1]/T[i][c];if(q<ratio-1e-12||(q<ratio+1e-12&&basis[i]<basis[r])){ratio=q;r=i;}}
  if(r<0)break;
  const p=T[r][c],row=T[r];for(let j=0;j<W;j++)row[j]/=p;
  for(let i=0;i<m;i++){const f=T[i][c];if(i!==r&&f)for(let j=0;j<W;j++)T[i][j]-=f*row[j];}
  const f=obj[c];for(let j=0;j<W;j++)obj[j]-=f*row[j];basis[r]=c;
 }
 const y=new Float64Array(n);basis.forEach((b,i)=>{if(b<n)y[b]=Math.max(0,T[i][W-1]);});
 return{y,value:obj[W-1]};
}
/* Fractional chromatic number by column generation. */
function fractional(n,adj,ms,progress){
 const M=Array.from({length:n},()=>new Uint8Array(n));adj.forEach((a,i)=>a.forEach(j=>M[i][j]=1));
 const rows=[],covered=new Uint8Array(n),end=Date.now()+ms;
 for(let s=0;s<n;s++){if(covered[s])continue;const I=[s];for(let k=1;k<n;k++){const v=(s+k)%n;if(I.every(u=>!M[u][v]))I.push(v);}I.forEach(v=>covered[v]=1);rows.push(I);}
 let lower=1,value=n,exact=false,rounds=0;
 while(Date.now()<end){
  const lp=simplex(rows,n);value=lp.value;rounds++;
  const p=mwis(n,M,lp.y,end);
  if(p.exact)lower=Math.max(lower,value/Math.max(1,p.weight));
  progress&&progress('fractional χ: round '+rounds+' · '+lower.toFixed(4)+' ≤ χf ≤ '+value.toFixed(4));
  if(p.exact&&p.weight<=1+1e-7){exact=true;lower=value;break;}
  if(!p.set.length||p.weight<=1+1e-9)break;
  const I=p.set.slice();for(let v=0;v<n;v++)if(!I.includes(v)&&I.every(u=>!M[u][v]))I.push(v);rows.push(I);
 }
 return{lower,upper:value,exact,rounds,sets:rows.length};
}
/* Lanczos on the sparse adjacency for the extreme eigenvalues of large graphs (Ritz values: λmax from below, λmin from above). */
function extremes(n,adj,steps=160){
 steps=Math.min(n,steps);let v=new Float64Array(n),prev=new Float64Array(n),beta=0,s=0;const a=[],b=[],V=[],store=n*steps<=6e6;
 for(let i=0;i<n;i++){v[i]=((Math.sin(i*12.9898+1.7)*43758.5453)%1)+.5;s+=v[i]*v[i];}s=Math.sqrt(s);for(let i=0;i<n;i++)v[i]/=s;
 for(let k=0;k<steps;k++){
  if(store)V.push(v);
  const w=new Float64Array(n);for(let i=0;i<n;i++){let t=0;for(const j of adj[i])t+=v[j];w[i]=t-beta*prev[i];}
  let al=0;for(let i=0;i<n;i++)al+=w[i]*v[i];for(let i=0;i<n;i++)w[i]-=al*v[i];
  if(store)for(const q of V){let d=0;for(let i=0;i<n;i++)d+=w[i]*q[i];for(let i=0;i<n;i++)w[i]-=d*q[i];}
  a.push(al);let nb=0;for(let i=0;i<n;i++)nb+=w[i]*w[i];nb=Math.sqrt(nb);if(nb<1e-9)break;
  b.push(nb);beta=nb;prev=v;v=w;for(let i=0;i<n;i++)v[i]/=nb;
 }
 const k=a.length,T=Array.from({length:k},(_,i)=>{const r=new Float64Array(k);r[i]=a[i];if(i+1<k)r[i+1]=b[i];if(i)r[i-1]=b[i-1];return r;});
 const ritz=Array.from(eigsym(T,false).values).sort((x,y)=>y-x),max=ritz[0]||0,min=ritz[k-1]||0;
 return{values:null,ritz,max,min,hoffman:min<0?1-max/min:1,steps:k,approximate:true};
}
return{eigsym,spectrum,theta,fractional,mwis,extremes};
})();
