// Deterministic, bounded numerical layouts. This module runs in a worker.
const TAU=Math.PI*2;
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const matrix=n=>Array.from({length:n},()=>new Float64Array(n));
const circle=n=>Array.from({length:n},(_,i)=>({x:Math.cos(TAU*i/n),y:Math.sin(TAU*i/n)}));
function features(v){
 const d=v[0]?.fieldVec?.length||2;
 const X=v.map(p=>d===2?[p.x,p.y]:Array.from(p.fieldVec));
 for(let k=0;k<d;k++){const mean=X.reduce((s,r)=>s+r[k],0)/X.length;const sd=Math.sqrt(X.reduce((s,r)=>s+(r[k]-mean)**2,0)/X.length)||1;for(const r of X)r[k]=(r[k]-mean)/sd;}
 return X;
}
function distances(X){const n=X.length,D=matrix(n);for(let i=0;i<n;i++)for(let j=0;j<i;j++){const d=Math.sqrt(X[i].reduce((s,x,k)=>s+(x-X[j][k])**2,0));D[i][j]=D[j][i]=d;}return D;}
function neighbors(D,k){return D.map((r,i)=>Array.from(r,(_,j)=>j).filter(j=>j!==i).sort((a,b)=>r[a]-r[b]).slice(0,k));}
function graphDistances(n,edges){
 const adj=Array.from({length:n},()=>[]);for(const [a,b]of edges){adj[a].push(b);adj[b].push(a);}
 const D=matrix(n);let diameter=1;
 for(let s=0;s<n;s++){D[s].fill(Infinity);D[s][s]=0;const q=[s];for(let z=0;z<q.length;z++)for(const j of adj[q[z]])if(!Number.isFinite(D[s][j])){D[s][j]=D[s][q[z]]+1;diameter=Math.max(diameter,D[s][j]);q.push(j);}}
 for(const row of D)for(let j=0;j<n;j++)if(!Number.isFinite(row[j]))row[j]=diameter*1.5;
 return D;
}
function multiply(A,x){return Float64Array.from(A,r=>dot(r,x));}
// Orthogonal power iteration on a shifted symmetric matrix; fixed iteration cap.
function eigen(A,count=2,fixed=[]){
 const n=A.length,basis=[...fixed],out=[];
 const bound=Math.max(1,...A.map(r=>r.reduce((s,x)=>s+Math.abs(x),0)));
 const orth=x=>{for(let pass=0;pass<2;pass++)for(const b of basis){const d=dot(x,b);for(let i=0;i<n;i++)x[i]-=d*b[i];}const len=Math.sqrt(dot(x,x));if(len<1e-12)return null;for(let i=0;i<n;i++)x[i]/=len;return x;};
 for(let c=0;c<count;c++){
  let x=orth(Float64Array.from({length:n},(_,i)=>Math.sin((i+1)*(c+1)*1.71)+Math.cos(i*.73+c)));
  if(!x){out.push({v:new Float64Array(n),value:0});continue;}
  for(let it=0;it<320;it++){const y=multiply(A,x);for(let i=0;i<n;i++)y[i]+=bound*x[i];const next=orth(y);if(!next)break;const delta=1-Math.abs(dot(next,x));x=next;if(it>30&&delta<1e-10)break;}
  const value=dot(x,multiply(A,x));basis.push(x);out.push({v:x,value});
 }
 return out;
}
function centered(A){const n=A.length,means=A.map(r=>r.reduce((s,x)=>s+x,0)/n),mean=means.reduce((s,x)=>s+x,0)/n;return A.map((r,i)=>Float64Array.from(r,(x,j)=>x-means[i]-means[j]+mean));}
function mds(D){const B=centered(D.map(r=>Float64Array.from(r,x=>-.5*x*x)));const e=eigen(B);return Array.from({length:D.length},(_,i)=>({x:e[0].v[i]*Math.sqrt(Math.max(0,e[0].value)),y:e[1].v[i]*Math.sqrt(Math.max(0,e[1].value))}));}
function relax(D,kind){
 const n=D.length,Y=mds(D),scale=Math.max(1,...D.map(r=>Math.max(...r)));for(const p of Y){p.x/=scale;p.y/=scale;}
 for(let it=0;it<350;it++){
  const G=Y.map(()=>({x:0,y:0}));
  for(let i=0;i<n;i++)for(let j=0;j<i;j++){const target=Math.max(.01,D[i][j]/scale),dx=Y[i].x-Y[j].x,dy=Y[i].y-Y[j].y,r=Math.hypot(dx,dy)||1e-8,w=kind==='sammon'?1/target:kind==='kamada'?1/(target*target):1,f=Math.max(-20,Math.min(20,(r-target)*w))/r;G[i].x+=dx*f;G[i].y+=dy*f;G[j].x-=dx*f;G[j].y-=dy*f;}
  const lr=.3*(1-it/400)/n;for(let i=0;i<n;i++){Y[i].x-=G[i].x*lr;Y[i].y-=G[i].y*lr;}
 }
 return Y;
}
function solve(A,b){
 const n=b.length,M=A.map((r,i)=>[...r,b[i]]);
 for(let k=0;k<n;k++){let best=k;for(let i=k+1;i<n;i++)if(Math.abs(M[i][k])>Math.abs(M[best][k]))best=i;[M[k],M[best]]=[M[best],M[k]];const d=M[k][k]||1e-10;for(let j=k;j<=n;j++)M[k][j]/=d;for(let i=0;i<n;i++)if(i!==k){const f=M[i][k];for(let j=k;j<=n;j++)M[i][j]-=f*M[k][j];}}
 return M.map(r=>r[n]);
}
function manifold(X,D,key){
 const n=X.length,k=Math.min(10,n-1),N=neighbors(D,k);
 if(key==='isomap'){
  const G=matrix(n);for(let i=0;i<n;i++){G[i].fill(Infinity);G[i][i]=0;for(const j of N[i])G[i][j]=G[j][i]=D[i][j];}
  for(let k=0;k<n;k++)for(let i=0;i<n;i++)for(let j=0;j<n;j++)G[i][j]=Math.min(G[i][j],G[i][k]+G[k][j]);
  const max=Math.max(1,...G.map(r=>Math.max(...Array.from(r).filter(Number.isFinite))));for(const r of G)for(let i=0;i<n;i++)if(!Number.isFinite(r[i]))r[i]=max*1.5;
  return mds(G);
 }
 if(key==='lle'){
  const W=matrix(n);
  for(let i=0;i<n;i++){const C=matrix(k);for(let a=0;a<k;a++)for(let b=0;b<k;b++)C[a][b]=X[i].reduce((s,x,d)=>s+(x-X[N[i][a]][d])*(x-X[N[i][b]][d]),0);const ridge=Math.max(1e-6,C.reduce((s,r,j)=>s+r[j],0)*.001);for(let a=0;a<k;a++)C[a][a]+=ridge;const w=solve(C,new Array(k).fill(1)),sum=w.reduce((s,x)=>s+x,0)||1;for(let a=0;a<k;a++)W[i][N[i][a]]=w[a]/sum;}
  const A=matrix(n);for(let i=0;i<n;i++)for(let j=0;j<n;j++){let s=(i===j?1:0)-W[i][j]-W[j][i];for(let k=0;k<n;k++)s+=W[k][i]*W[k][j];A[i][j]=-s;}
  const e=eigen(A,2,[new Float64Array(n).fill(1/Math.sqrt(n))]);return X.map((_,i)=>({x:e[0].v[i],y:e[1].v[i]}));
 }
 const nonzero=D.flatMap(r=>Array.from(r).filter(x=>x>0)).sort((a,b)=>a-b),sigma=nonzero[Math.floor(nonzero.length/3)]||1;
 const K=D.map(r=>Float64Array.from(r,d=>Math.exp(-d*d/(2*sigma*sigma))));
 if(key==='kernel'){const e=eigen(centered(K));return X.map((_,i)=>({x:e[0].v[i]*Math.sqrt(Math.max(0,e[0].value)),y:e[1].v[i]*Math.sqrt(Math.max(0,e[1].value))}));}
 const deg=K.map(r=>r.reduce((s,x)=>s+x,0)),total=deg.reduce((s,x)=>s+x,0),A=K.map((r,i)=>Float64Array.from(r,(x,j)=>x/Math.sqrt(deg[i]*deg[j])));
 const e=eigen(A,2,[Float64Array.from(deg,x=>Math.sqrt(x/total))]);return X.map((_,i)=>({x:e[0].v[i]*e[0].value**2/Math.sqrt(deg[i]),y:e[1].v[i]*e[1].value**2/Math.sqrt(deg[i])}));
}
function neighborEmbedding(D,umap){
 const n=D.length,P=matrix(n),k=Math.min(15,n-1),N=neighbors(D,k),target=Math.log(Math.min(20,n-1));
 for(let i=0;i<n;i++){
  let lo=1e-8,hi=1e5,beta=1;
  if(umap){const rho=D[i][N[i][0]],sigma=D[i][N[i][Math.max(0,k-1)]]||1;for(const j of N[i])P[i][j]=Math.exp(-Math.max(0,D[i][j]-rho)/sigma);}
  else for(let iter=0;iter<40;iter++){
   let sum=0,weighted=0;for(let j=0;j<n;j++)if(j!==i){P[i][j]=Math.exp(-(D[i][j]**2)*beta);sum+=P[i][j];weighted+=D[i][j]**2*P[i][j];}
   const H=Math.log(sum||1e-300)+beta*weighted/(sum||1e-300);
   if(iter===39){for(let j=0;j<n;j++)P[i][j]/=sum||1;break;}
   if(H>target)lo=beta;else hi=beta;beta=(lo+hi)/2;
  }
 }
 for(let i=0;i<n;i++)for(let j=0;j<i;j++)P[i][j]=P[j][i]=umap?P[i][j]+P[j][i]-P[i][j]*P[j][i]:(P[i][j]+P[j][i])/(2*n);
 const Y=circle(n).map((p,i)=>({x:p.x*(umap?.2:1e-3)*(1+i/n),y:p.y*(umap?.2:1e-3)*(1+i/n)})),V=Y.map(()=>({x:0,y:0}));
 for(let it=0;it<400;it++){
  const Q=matrix(n);let sum=0;
  for(let i=0;i<n;i++)for(let j=0;j<i;j++){const r2=(Y[i].x-Y[j].x)**2+(Y[i].y-Y[j].y)**2;Q[i][j]=Q[j][i]=1/(1+r2);sum+=2*Q[i][j];}
  const G=Y.map(()=>({x:0,y:0}));
  for(let i=0;i<n;i++)for(let j=0;j<i;j++){
   const q=Q[i][j],f=umap?2*(P[i][j]-q)/Math.max(.01,1/q-1):4*((it<80?4:1)*P[i][j]-q/(sum||1))*q;
   const dx=(Y[i].x-Y[j].x)*f,dy=(Y[i].y-Y[j].y)*f;G[i].x+=dx;G[i].y+=dy;G[j].x-=dx;G[j].y-=dy;
  }
  let cx=0,cy=0;const lr=umap?.9/n:35;
  for(let i=0;i<n;i++){V[i].x=.7*V[i].x-Math.max(-2,Math.min(2,G[i].x))*lr;V[i].y=.7*V[i].y-Math.max(-2,Math.min(2,G[i].y))*lr;Y[i].x+=V[i].x;Y[i].y+=V[i].y;cx+=Y[i].x;cy+=Y[i].y;}for(const p of Y){p.x-=cx/n;p.y-=cy/n;}
 }
 return Y;
}
export function extraProjection(key,vertices,edges){
 const n=vertices.length;if(n<3)return circle(n);
 const adj=Array.from({length:n},()=>[]);for(const [i,j]of edges){adj[i].push(j);adj[j].push(i);}
 const order=Array.from({length:n},(_,i)=>i).sort((a,b)=>adj[b].length-adj[a].length||a-b),Y=new Array(n);
 if(['grid','spiral','hilbert','shell'].includes(key)){
  if(key==='shell'){const groups=new Map();for(const i of order){const d=adj[i].length;if(!groups.has(d))groups.set(d,[]);groups.get(d).push(i);}let ring=0;for(const nodes of groups.values()){const r=(++ring)/groups.size;nodes.forEach((i,j)=>Y[i]={x:r*Math.cos(TAU*j/nodes.length),y:r*Math.sin(TAU*j/nodes.length)});}return Y;}
  const side=Math.ceil(Math.sqrt(n));let hside=1;while(hside<side)hside*=2;
  order.forEach((i,j)=>{let x,y;if(key==='spiral'){const r=Math.sqrt((j+.5)/n),a=j*2.399963229728653;x=r*Math.cos(a);y=r*Math.sin(a);}else if(key==='hilbert'){let t=j;x=0;y=0;for(let s=1;s<hside;s*=2){const rx=1&(t>>1),ry=1&(t^rx);if(!ry){if(rx){x=s-1-x;y=s-1-y;}[x,y]=[y,x];}x+=s*rx;y+=s*ry;t>>=2;}}else{x=j%side;y=Math.floor(j/side);}Y[i]={x,y};});return Y;
 }
 if(['tree','radial','hyperbolic'].includes(key)){
  const depth=new Int32Array(n).fill(-1),parent=new Int32Array(n).fill(-1),levels=[];
  for(const root of order){if(depth[root]>=0)continue;depth[root]=0;const q=[root];for(let z=0;z<q.length;z++){const i=q[z];(levels[depth[i]]??=[]).push(i);for(const j of adj[i])if(depth[j]<0){depth[j]=depth[i]+1;parent[j]=i;q.push(j);}}}
  for(let d=0;d<levels.length;d++)levels[d].forEach((i,j)=>{const angle=TAU*(j+.5)/levels[d].length;const r=key==='hyperbolic'?Math.tanh((d+.25)*.3):(d+.25)/levels.length;Y[i]=key==='tree'?{x:(j+.5)/levels[d].length,y:d}:{x:r*Math.cos(angle),y:r*Math.sin(angle)};});return Y;
 }
 const X=features(vertices),D=distances(X);
 if(key==='random'){const w=X[0].map((_,i)=>Math.sqrt(-2*Math.log(Math.max(1e-6,Math.abs(Math.sin(i*17.13+3.1)))))*Math.cos(i*7.77));const z=X[0].map((_,i)=>Math.sqrt(-2*Math.log(Math.max(1e-6,Math.abs(Math.sin(i*9.17+1.2)))))*Math.sin(i*5.39+1));return X.map(r=>({x:dot(r,w),y:dot(r,z)}));}
 if(key==='tsne'||key==='umap')return neighborEmbedding(D,key==='umap');
 if(['isomap','lle','kernel','diffusion'].includes(key))return manifold(X,D,key);
 if(key==='sammon')return relax(D,key);
 const G=graphDistances(n,edges);
 if(key==='landmark'){const landmarks=[0];while(landmarks.length<Math.min(12,n)){let best=-1,dist=-1;for(let i=0;i<n;i++)if(!landmarks.includes(i)){const d=Math.min(...landmarks.map(j=>G[i][j]));if(d>dist){best=i;dist=d;}}landmarks.push(best);}const F=G.map(r=>landmarks.map(i=>r[i]));return mds(distances(F));}
 if(key==='stress'||key==='kamada')return relax(G,key);
 throw Error('Unknown projection: '+key);
}
