/* Graph construction, invariants, colouring. Runs in main thread and workers. */
const maxOf=a=>{let m=-Infinity;for(let i=0;i<a.length;i++)if(a[i]>m)m=a[i];return m;},minOf=a=>{let m=Infinity;for(let i=0;i<a.length;i++)if(a[i]<m)m=a[i];return m;};
const Engine=(()=>{
const adjacency=(n,edges)=>{const a=Array.from({length:n},()=>[]);for(const[i,j]of edges){a[i].push(j);a[j].push(i);}return a;};
function directions(F,list){
 const out=[],errors=[];
 for(const item of list){
  try{const t=F.parse(item.t),t2=F.mul(t,t),one=F.rat(1),den=F.add(one,t2),x=F.div(F.sub(one,t2),den),y=F.div(F.add(t,t),den);
   const xv=F.val(x),yv=F.val(y);
   const unit=F.eq(F.add(F.mul(x,x),F.mul(y,y)),one);
   out.push({name:item.t,flag:!!item.flag,x,y,xVal:xv,yVal:yv,angle:Math.atan2(yv,xv),xLabel:F.format(x),yLabel:F.format(y),unit});
  }catch(e){errors.push(item.t+': '+e.message);}
 }
 return{dirs:out,errors};
}
/* Dense core: Minkowski sums of the simplest unit vectors, then peel minimum-degree vertices. */
function core(F,seeds,max){
 const height=p=>p.x.d.toString().length+p.y.d.toString().length+[...p.x.n,...p.y.n].reduce((s,v)=>s+(v?String(v).length+1:0),0);
 const w=F.sqrt(F.rat(3)),half=F.rat(1,2),h=w&&F.mul(w,half);
 const base=seeds.slice(1).map(p=>({...p,h:height(p)})).sort((a,b)=>a.h-b.h);
 const units=[],seen=new Set();
 const push=(x,y,label,flag)=>{const k=F.key(x)+'|'+F.key(y);if(!seen.has(k)&&units.length<72){seen.add(k);units.push({x,y,label,flag,fx:F.val(x),fy:F.val(y)});}};
 for(const p of[seeds[0].x&&{x:F.rat(1),y:F.rat(0),label:'1'},...base]){
  let x=p.x,y=p.y;
  for(let r=0;r<(h?6:1);r++){push(x,y,p.label+(r?' ·ω'+r:''),p.flag);if(h)[x,y]=[F.sub(F.mul(x,half),F.mul(y,h)),F.add(F.mul(x,h),F.mul(y,half))];}
 }
 const pool=[],at=new Map();
 const add=(fx,fy,make)=>{const k=Math.round(fx*1e8)+','+Math.round(fy*1e8);if(!at.has(k)&&pool.length<2700){at.set(k,1);pool.push({fx,fy,make});}};
 add(0,0,()=>seeds[0]);
 for(const u of units)add(u.fx,u.fy,()=>u);
 for(let j=0;j<units.length;j++)for(let i=0;i<j;i++){const a=units[i],b=units[j];add(a.fx+b.fx,a.fy+b.fy,()=>({x:F.add(a.x,b.x),y:F.add(a.y,b.y),label:a.label+' + '+b.label,flag:a.flag&&b.flag}));}
 const n=pool.length,adj=Array.from({length:n},()=>[]);
 for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)if(Math.abs((pool[i].fx-pool[j].fx)**2+(pool[i].fy-pool[j].fy)**2-1)<1e-7){adj[i].push(j);adj[j].push(i);}
 const deg=adj.map(a=>a.length),alive=new Uint8Array(n).fill(1);
 for(let left=n;left>max;left--){let m=-1;for(let i=0;i<n;i++)if(alive[i]&&(m<0||deg[i]<=deg[m]))m=i;alive[m]=0;for(const j of adj[m])deg[j]--;}
 return pool.filter((_,i)=>alive[i]).map(p=>p.make());
}
function graph(F,seeds,opt,progress){
 if(opt.mode==='core'){progress&&progress('peeling dense core');const pts=core(F,seeds,opt.maxVerts),g=graph(F,pts,{mode:'none',rounds:0,maxVerts:opt.maxVerts},null);g.info.capped=pts.length>=opt.maxVerts;return g;}
 const P=[],index=new Map(),max=opt.maxVerts;
 const add=(x,y,label,flag)=>{const k=F.key(x)+'|'+F.key(y);let i=index.get(k);if(i!==undefined)return i;if(P.length>=max)return-1;i=P.length;index.set(k,i);P.push({x,y,fx:F.val(x),fy:F.val(y),label,flag:!!flag});return i;};
 for(const s of seeds)add(s.x,s.y,s.label,s.flag);
 const roots=new Map(),half=F.rat(1,2),quarter=F.rat(1,4);let tried=0,rejected=0;
 const seedCount=P.length;
 for(let round=0;round<opt.rounds&&opt.mode!=='none'&&P.length<max;round++){
  const n=P.length;
  for(let i=0;i<n&&P.length<max;i++){
   if(progress&&i%20===0)progress('round '+(round+1)+' · '+P.length+' vertices');
   for(let j=i+1;j<n&&P.length<max;j++){
    const a=P[i],b=P[j];
    if(opt.mode==='sum'){
     if(i===0||j>=seedCount)continue;
     if(Math.hypot(a.fx+b.fx,a.fy+b.fy)<1e-9)continue;
     add(F.add(a.x,b.x),F.add(a.y,b.y),'v'+i+'+v'+j,a.flag&&b.flag);continue;
    }
    const d2f=(a.fx-b.fx)**2+(a.fy-b.fy)**2;if(d2f>4+1e-9||d2f<1e-12)continue;
    const dx=F.sub(b.x,a.x),dy=F.sub(b.y,a.y),d2=F.add(F.mul(dx,dx),F.mul(dy,dy)),key=F.key(d2);
    let s=roots.get(key);if(s===undefined){s=F.sqrt(F.sub(F.inv(d2),quarter));roots.set(key,s);}
    tried++;if(!s){rejected++;continue;}
    const mx=F.mul(F.add(a.x,b.x),half),my=F.mul(F.add(a.y,b.y),half),ox=F.mul(s,dy),oy=F.mul(s,dx),f=a.flag&&b.flag;
    add(F.sub(mx,ox),F.add(my,oy),'∩'+i+','+j+'+',f);add(F.add(mx,ox),F.sub(my,oy),'∩'+i+','+j+'-',f);
   }
  }
 }
 // float prefilter, exact verification
 const edges=[],one=F.rat(1);let falsePositive=0;
 for(let i=0;i<P.length;i++)for(let j=i+1;j<P.length;j++){
  const a=P[i],b=P[j];if(Math.abs((a.fx-b.fx)**2+(a.fy-b.fy)**2-1)>1e-6)continue;
  const dx=F.sub(a.x,b.x),dy=F.sub(a.y,b.y);if(F.eq(F.add(F.mul(dx,dx),F.mul(dy,dy)),one))edges.push([i,j]);else falsePositive++;
 }
 const vertices=P.map(p=>({x:p.fx,y:p.fy,moser:p.flag,label:p.label,exact:[F.format(p.x),F.format(p.y)],fieldVec:Float64Array.from([...F.floats(p.x),...F.floats(p.y)])}));
 return{vertices,edges,info:{exact:true,tried,rejected,falsePositive,capped:P.length>=max}};
}
/* DSATUR with a lazy max-heap on (saturation, degree): O(m log m). */
function dsatur(n,adj){
 const color=new Int32Array(n).fill(-1),sat=new Int32Array(n),deg=new Int32Array(n),seen=new Array(n);
 for(let v=0;v<n;v++)deg[v]=adj[v].length;
 let hp=new Float64Array(2*n+16),hv=new Int32Array(2*n+16),size=0;
 const pri=v=>sat[v]*1048576+deg[v];
 const push=v=>{if(size>=hp.length){const a=new Float64Array(hp.length*2);a.set(hp);hp=a;const b=new Int32Array(hv.length*2);b.set(hv);hv=b;}let i=size++;const p=pri(v);while(i){const q=(i-1)>>1;if(hp[q]>p||(hp[q]===p&&hv[q]<v))break;hp[i]=hp[q];hv[i]=hv[q];i=q;}hp[i]=p;hv[i]=v;};
 const pop=()=>{const v=hv[0];size--;if(size){const p=hp[size],x=hv[size];let i=0;for(;;){let c=2*i+1;if(c>=size)break;if(c+1<size&&(hp[c+1]>hp[c]||(hp[c+1]===hp[c]&&hv[c+1]<hv[c])))c++;if(hp[c]<p||(hp[c]===p&&hv[c]>x))break;hp[i]=hp[c];hv[i]=hv[c];i=c;}hp[i]=p;hv[i]=x;}return v;};
 for(let v=0;v<n;v++)push(v);
 while(size){
  const p=hp[0],v=pop();if(color[v]>=0||p!==pri(v))continue;
  const s=seen[v];let c=0;if(s)while(s.has(c))c++;color[v]=c;
  for(const u of adj[v])if(color[u]<0){let t=seen[u];if(!t)t=seen[u]=new Set();if(!t.has(c)){t.add(c);sat[u]++;push(u);}}
 }
 return Array.from(color);
}
/* Batagelj–Zaversnik core decomposition: degeneracy order, position, core numbers. */
function degeneracy(n,adj){
 const deg=new Int32Array(n);let md=0;for(let v=0;v<n;v++){deg[v]=adj[v].length;if(deg[v]>md)md=deg[v];}
 const bin=new Int32Array(md+2);for(let v=0;v<n;v++)bin[deg[v]]++;
 let start=0;for(let d=0;d<=md;d++){const c=bin[d];bin[d]=start;start+=c;}
 const pos=new Int32Array(n),order=new Int32Array(n);for(let v=0;v<n;v++){pos[v]=bin[deg[v]];order[pos[v]]=v;bin[deg[v]]++;}
 for(let d=md;d>0;d--)bin[d]=bin[d-1];bin[0]=0;
 for(let i=0;i<n;i++){const v=order[i];for(const u of adj[v])if(deg[u]>deg[v]){const du=deg[u],pu=pos[u],pw=bin[du],w=order[pw];if(u!==w){pos[u]=pw;order[pu]=w;pos[w]=pu;order[pw]=u;}bin[du]++;deg[u]--;}}
 return{order,pos,core:deg,degeneracy:n?maxOf(deg):0};
}
/* DSATUR backtracking for one k: true / false / null(deadline) */
function colorable(n,adj,k,ms){
 const color=new Int16Array(n).fill(-1),count=Array.from({length:n},()=>new Int32Array(k)),sat=new Int32Array(n),end=Date.now()+ms;let nodes=0,out=false;
 const put=(v,c,d)=>{for(const u of adj[v]){const before=count[u][c];count[u][c]+=d;if(!before&&d>0)sat[u]++;else if(before&&!count[u][c])sat[u]--;}};
 const rec=(done,top)=>{
  if((++nodes&1023)===0&&Date.now()>end){out=true;return false;}
  if(done===n)return true;
  let v=-1;for(let i=0;i<n;i++)if(color[i]<0&&(v<0||sat[i]>sat[v]||(sat[i]===sat[v]&&adj[i].length>adj[v].length)))v=i;
  if(sat[v]>=k)return false;
  for(let c=0;c<=Math.min(k-1,top+1);c++){if(count[v][c])continue;color[v]=c;put(v,c,1);if(rec(done+1,Math.max(top,c)))return true;put(v,c,-1);color[v]=-1;if(out)return false;}
  return false;
 };
 const ok=rec(0,-1);return{result:ok?true:out?null:false,coloring:ok?Array.from(color):null,nodes};
}
/* Branch and bound with greedy-colouring bound on a dense 0/1 matrix; finds a clique larger than `lower`. */
function cliqueBB(m,M,lower,end){
 let best=[],nodes=0,out=false;const cur=[];
 const expand=P=>{
  if(out||((++nodes&255)===0&&Date.now()>end)){out=true;return;}
  const classes=[];for(const v of P){let c=classes.find(c=>c.every(u=>!M[v][u]));if(!c)classes.push(c=[]);c.push(v);}
  const order=[],bound=[];classes.forEach((c,i)=>c.forEach(v=>{order.push(v);bound.push(i+1);}));
  for(let i=order.length-1;i>=0;i--){if(cur.length+bound[i]<=Math.max(best.length,lower))return;const v=order[i];cur.push(v);const Q=order.slice(0,i).filter(u=>M[v][u]);if(Q.length)expand(Q);else if(cur.length>best.length&&cur.length>lower)best=cur.slice();cur.pop();if(out)return;}
 };
 if(m)expand(Array.from({length:m},(_,i)=>i));
 return{set:best,out};
}
/* Dynamic minimum-degree greedy independent set, O(n+m). */
function greedyIndependent(n,adj){
 const deg=new Int32Array(n),gone=new Uint8Array(n);let md=0;for(let v=0;v<n;v++){deg[v]=adj[v].length;if(deg[v]>md)md=deg[v];}
 const B=Array.from({length:md+1},()=>[]);for(let v=0;v<n;v++)B[deg[v]].push(v);
 const set=[];let d=0;
 for(;;){while(d<=md&&!B[d].length)d++;if(d>md)break;const v=B[d].pop();if(gone[v]||deg[v]!==d)continue;
  set.push(v);gone[v]=1;
  for(const u of adj[v])if(!gone[u]){gone[u]=1;for(const w of adj[u])if(!gone[w]){deg[w]--;B[deg[w]].push(w);if(deg[w]<d)d=deg[w];}}}
 return set;
}
/* ω: local branch and bound in each vertex's later neighbourhood along the degeneracy order (scales to sparse graphs).
   α (complement=true): exact branch and bound up to 2500 vertices, greedy above. */
function maxClique(n,adj,complement,ms){
 const end=Date.now()+ms;
 if(complement){
  const greedy=greedyIndependent(n,adj);if(n>2500)return{size:greedy.length,set:greedy,proven:false};
  const M=Array.from({length:n},()=>new Uint8Array(n).fill(1));for(let i=0;i<n;i++){M[i][i]=0;for(const j of adj[i])M[i][j]=0;}
  const r=cliqueBB(n,M,greedy.length,end),set=r.set.length>greedy.length?r.set:greedy;
  return{size:set.length,set,proven:!r.out};
 }
 const{order,pos,core}=degeneracy(n,adj),mark=new Int32Array(n).fill(-1);
 let best=n?[order[n-1]]:[],proven=true;
 for(let k=n-1;k>=0;k--){
  const v=order[k];if(core[v]+1<=best.length)continue;
  const P=adj[v].filter(u=>pos[u]>pos[v]);if(P.length+1<=best.length)continue;
  if(Date.now()>end){proven=false;break;}
  const m=P.length;P.forEach((u,i)=>mark[u]=i);
  const M=Array.from({length:m},()=>new Uint8Array(m));for(let i=0;i<m;i++)for(const w of adj[P[i]]){const j=mark[w];if(j>=0)M[i][j]=1;}
  P.forEach(u=>mark[u]=-1);
  const r=cliqueBB(m,M,best.length-1,end);
  if(r.set.length+1>best.length)best=[v,...r.set.map(i=>P[i])];
  if(r.out){proven=false;break;}
 }
 return{size:best.length,set:best,proven};
}
function components(n,adj){const c=new Array(n).fill(-1);let k=0,big=0;for(let s=0;s<n;s++){if(c[s]>=0)continue;const q=[s];c[s]=k;for(let z=0;z<q.length;z++)for(const j of adj[q[z]])if(c[j]<0){c[j]=k;q.push(j);}big=Math.max(big,q.length);k++;}return{comp:c,count:k,largest:big};}
/* Size-aware invariants with a time budget; emit(key, value) as each one is ready. */
function stats(n,adj,emit,budget=6000){
 const end=Date.now()+budget,m=adj.reduce((s,a)=>s+a.length,0)/2;
 const c=components(n,adj);emit('components',{count:c.count,largest:c.largest});
 {const sz=new Int32Array(c.count);for(let v=0;v<n;v++)sz[c.comp[v]]++;emit('compSizes',Array.from(sz).sort((a,b)=>b-a).slice(0,60));}
 const dg=degeneracy(n,adj);emit('degeneracy',dg.degeneracy);emit('coreNumbers',dg.core);
 const mark=new Int32Array(n).fill(-1),tri=new Float64Array(n),out=adj.map((a,v)=>a.filter(u=>dg.pos[u]>dg.pos[v]));let T=0;
 for(let v=0;v<n;v++){for(const u of out[v])mark[u]=v;for(const u of out[v])for(const w of out[u])if(mark[w]===v){T++;tri[v]++;tri[u]++;tri[w]++;}}
 let sum=0,cnt=0,pairs=0;for(let v=0;v<n;v++){const d=adj[v].length;if(d<2)continue;const p=d*(d-1)/2;sum+=tri[v]/p;cnt++;pairs+=p;}
 {const lc=new Float32Array(n);for(let v=0;v<n;v++){const d=adj[v].length;lc[v]=d<2?NaN:tri[v]/(d*(d-1)/2);}emit('localClustering',lc);}
 emit('triangles',T);emit('clustering',cnt?(sum/cnt).toFixed(4):'—');emit('transitivity',pairs?(3*T/pairs).toFixed(4):'—');
 emit('clique',maxClique(n,adj,false,Math.min(4000,budget/2)));
 emit('greedyAlpha',greedyIndependent(n,adj).length);
 // bipartite test
 const side=new Int8Array(n).fill(-1);let bip=true;
 for(let s=0;s<n&&bip;s++){if(side[s]>=0)continue;side[s]=0;const q=[s];for(let z=0;z<q.length&&bip;z++)for(const u of adj[q[z]]){if(side[u]<0){side[u]=1-side[q[z]];q.push(u);}else if(side[u]===side[q[z]]){bip=false;break;}}}
 emit('bipartite',bip);
 // girth and odd girth: BFS from every vertex, pruned once no shorter cycle is possible
 const dist=new Int32Array(n).fill(-1),par=new Int32Array(n),col=new Int8Array(n),touched=[];
 const cycles=(odd,lower)=>{
  let best=Infinity,s=0;
  for(;s<n&&best>lower;s++){
   if(Date.now()>end)break;
   dist[s]=0;par[s]=-1;col[s]=0;touched.length=0;touched.push(s);
   for(let z=0;z<touched.length;z++){const u=touched[z];if(2*dist[u]+1>=best)break;
    for(const w of adj[u]){if(dist[w]<0){dist[w]=dist[u]+1;par[w]=u;col[w]=1-col[u];touched.push(w);}
     else if(odd?col[w]===col[u]:par[u]!==w){const len=dist[u]+dist[w]+1;if(len<best&&(!odd||len%2))best=len;}}}
   for(const u of touched)dist[u]=-1;
  }
  return{v:best,exact:s>=n||best<=lower};
 };
 emit('girth',T?{v:3,exact:true}:m?cycles(false,4):{v:Infinity,exact:true});
 emit('oddGirth',T?{v:3,exact:true}:bip?{v:Infinity,exact:true}:cycles(true,5));
 // diameter of the largest eccentricity: double sweeps for a lower bound, then all sources while time allows
 const bfs=s=>{dist[s]=0;touched.length=0;touched.push(s);let far=s;for(let z=0;z<touched.length;z++){const u=touched[z];if(dist[u]>dist[far])far=u;for(const w of adj[u])if(dist[w]<0){dist[w]=dist[u]+1;touched.push(w);}}const e=dist[far];for(const u of touched)dist[u]=-1;return[far,e];};
 let lb=0;{const starts=[...Array(Math.min(n,6)).keys()].map(i=>dg.order[n-1-i]);for(const s of starts){const[f]=bfs(s);const[g,e]=bfs(f);lb=Math.max(lb,e);const[,e2]=bfs(g);lb=Math.max(lb,e2);}}
 let exact=true,d=lb;const stop=end+Math.min(4000,budget);
 for(let s=0;s<n;s++){if((s&15)===0&&Date.now()>stop){exact=false;break;}const[,e]=bfs(s);if(e>d)d=e;}
 emit('diameter',{v:d,exact});
 // distance distribution: BFS from up to 64 evenly spread sources
 {const k=Math.min(n,64),cnt=[];let pairs=0;for(let a=0;a<k;a++){const s=Math.floor(a*n/k);dist[s]=0;touched.length=0;touched.push(s);for(let z=0;z<touched.length;z++){const u=touched[z];for(const w of adj[u])if(dist[w]<0){dist[w]=dist[u]+1;touched.push(w);}}for(const u of touched){if(dist[u]>0){cnt[dist[u]]=(cnt[dist[u]]||0)+1;pairs++;}dist[u]=-1;}}
  emit('hop',{counts:Array.from(cnt,x=>x||0),sources:k,pairs,exact:k===n});}
 emit('alpha',maxClique(n,adj,true,Math.max(500,Math.min(6000,end-Date.now()+3000))));
}
return{adjacency,directions,graph,dsatur,colorable,maxClique,components,degeneracy,greedyIndependent,stats,cliqueBB};
})();
