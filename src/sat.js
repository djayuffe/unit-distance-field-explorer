/* CDCL SAT solver: flat clause arena, blocker literals, implicit binary clauses, 1-UIP with recursive
   minimisation, VSIDS, phase saving, glucose-style adaptive restarts, LBD-tiered clause deletion,
   incremental solving under assumptions, DRAT log. Literal = 2*var, +1 when negated. */
const SAT=(()=>{
const HEAD=3; // arena clause layout: size, lbd, used, literals...
class Solver{
 constructor(n,opt={}){
  this.n=n;this.val=new Int8Array(2*n);this.level=new Int32Array(n);this.reason=new Int32Array(n); // 0 none, >0 clause, <0 binary(-(other+1))
  this.act=new Float64Array(n);this.phase=new Uint8Array(n).fill(1);this.seen=new Uint8Array(n);
  this.heap=new Int32Array(n);this.size=0;this.pos=new Int32Array(n).fill(-1);
  this.trail=new Int32Array(n);this.tn=0;this.lim=[];this.q=0;this.inc=1;
  this.watch=Array.from({length:2*n},()=>[]);this.bin=Array.from({length:2*n},()=>[]);
  this.mem=new Int32Array(1<<16);this.top=1;this.learnts=[];this.originals=[];this.ok=true;
  this.conflicts=0;this.decisions=0;this.props=0;this.restarts=0;this.proof=opt.proof?[]:null;
  this.stamp=new Int32Array(n+1);this.stampId=0;this.nextReduce=2000;this.reductions=0;this.cb=0;
  for(let v=0;v<n;v++)this.push(v);
 }
 up(i){const h=this.heap,v=h[i],a=this.act[v];while(i){const p=(i-1)>>1;if(this.act[h[p]]>=a)break;h[i]=h[p];this.pos[h[i]]=i;i=p;}h[i]=v;this.pos[v]=i;}
 down(i){const h=this.heap,v=h[i],a=this.act[v],n=this.size;for(;;){let c=2*i+1;if(c>=n)break;if(c+1<n&&this.act[h[c+1]]>this.act[h[c]])c++;if(this.act[h[c]]<=a)break;h[i]=h[c];this.pos[h[i]]=i;i=c;}h[i]=v;this.pos[v]=i;}
 push(v){if(this.pos[v]<0){const i=this.size++;this.heap[i]=v;this.pos[v]=i;this.up(i);}}
 pop(){const h=this.heap,top=h[0];this.pos[top]=-1;if(--this.size){h[0]=h[this.size];this.pos[h[0]]=0;this.down(0);}return top;}
 bump(v){if((this.act[v]+=this.inc)>1e100){for(let i=0;i<this.n;i++)this.act[i]*=1e-100;this.inc*=1e-100;}if(this.pos[v]>=0)this.up(this.pos[v]);}
 log(lits,del){if(this.proof)this.proof.push((del?'d ':'')+Array.from(lits,l=>(l&1?-1:1)*((l>>1)+1)).concat(0).join(' '));}
 alloc(lits,lbd){
  const need=this.top+HEAD+lits.length;if(need>this.mem.length){const m=new Int32Array(Math.max(need,this.mem.length*2));m.set(this.mem);this.mem=m;}
  const c=this.top,m=this.mem;m[c]=lits.length;m[c+1]=lbd;m[c+2]=1;for(let i=0;i<lits.length;i++)m[c+HEAD+i]=lits[i];this.top=need;
  this.watch[lits[0]].push(c,lits[1]);this.watch[lits[1]].push(c,lits[0]);return c;
 }
 add(lits){
  if(!this.ok)return false;this.cancel(0);
  const out=[];for(const l of new Set(lits)){if(this.val[l]>0||out.includes(l^1))return true;if(this.val[l]===0)out.push(l);}
  if(!out.length){this.log([]);return this.ok=false;}
  if(out.length===1){this.assign(out[0],0);if(this.propagate()){this.log([]);this.ok=false;}return this.ok;}
  if(out.length===2){this.bin[out[0]].push(out[1]);this.bin[out[1]].push(out[0]);}else this.originals.push(this.alloc(out,0));
  return true;
 }
 assign(l,reason){const v=l>>1;this.val[l]=1;this.val[l^1]=-1;this.level[v]=this.lim.length;this.reason[v]=reason;this.trail[this.tn++]=l;}
 /* returns null, or the conflicting clause as an array-like of literals */
 propagate(){
  const val=this.val,mem=this.mem;
  while(this.q<this.tn){
   const f=this.trail[this.q++]^1;this.props++;
   const bs=this.bin[f];
   for(let i=0;i<bs.length;i++){const o=bs[i];if(val[o]>0)continue;if(val[o]<0){this.q=this.tn;return[o,f];}this.assign(o,-(f+1));}
   const ws=this.watch[f],n=ws.length;let i=0,j=0;
   while(i<n){
    const c=ws[i],blk=ws[i+1];i+=2;
    if(val[blk]>0){ws[j++]=c;ws[j++]=blk;continue;}
    const b=c+HEAD;if(mem[b]===f){mem[b]=mem[b+1];mem[b+1]=f;}
    const first=mem[b];
    if(first!==blk&&val[first]>0){ws[j++]=c;ws[j++]=first;continue;}
    const end=b+mem[c];let k=b+2;while(k<end&&val[mem[k]]<0)k++;
    if(k<end){const l=mem[k];mem[b+1]=l;mem[k]=f;this.watch[l].push(c,first);continue;}
    ws[j++]=c;ws[j++]=first;
    if(val[first]<0){while(i<n)ws[j++]=ws[i++];ws.length=j;this.q=this.tn;this.cb=c;return mem.subarray(b,end);}
    this.assign(first,c);
   }
   ws.length=j;
  }
  return null;
 }
 cancel(level){
  if(this.lim.length<=level)return;
  const stop=this.lim[level];
  for(let i=this.tn-1;i>=stop;i--){const l=this.trail[i],v=l>>1;this.phase[v]=l&1;this.val[l]=this.val[l^1]=0;this.reason[v]=0;this.push(v);}
  this.tn=this.q=stop;this.lim.length=level;
 }
 /* literals of the reason of variable v, excluding the implied one */
 others(v){const r=this.reason[v];if(r<0)return[-r-1];const m=this.mem,o=[];for(let k=r+HEAD,e=r+HEAD+m[r];k<e;k++)if((m[k]>>1)!==v)o.push(m[k]);return o;}
 lbdOf(lits){const s=++this.stampId,st=this.stamp;let n=0;for(let i=0;i<lits.length;i++){const L=this.level[lits[i]>>1];if(st[L]!==s){st[L]=s;n++;}}return n;}
 touch(c){if(c>0){const m=this.mem;m[c+2]=1;if(m[c+1]>2){const l=this.lbdOf(m.subarray(c+HEAD,c+HEAD+m[c]));if(l<m[c+1])m[c+1]=l;}}}
 redundant(l,levels,marked){
  const seen=this.seen,stack=[l],top=marked.length;
  while(stack.length){
   for(const q of this.others(stack.pop()>>1)){const v=q>>1;if(seen[v]||this.level[v]===0)continue;
    if(this.reason[v]&&(levels&(1<<(this.level[v]&31)))){seen[v]=1;stack.push(q);marked.push(v);}
    else{for(let i=top;i<marked.length;i++)seen[marked[i]]=0;marked.length=top;return false;}}
  }
  return true;
 }
 analyze(confl,cref){
  const seen=this.seen,out=[0],D=this.lim.length,marked=[];let count=0,p=-1,idx=this.tn-1,lits=confl;
  this.touch(cref);
  for(;;){
   for(let k=0;k<lits.length;k++){const q=lits[k],v=q>>1;if(q===p||seen[v]||this.level[v]===0)continue;seen[v]=1;marked.push(v);this.bump(v);if(this.level[v]>=D)count++;else out.push(q);}
   while(!seen[this.trail[idx]>>1])idx--;
   p=this.trail[idx--];const v=p>>1;seen[v]=0;if(--count<=0)break;
   const r=this.reason[v];if(r>0){this.touch(r);lits=this.mem.subarray(r+HEAD,r+HEAD+this.mem[r]);}else lits=[-r-1];
  }
  out[0]=p^1;
  let levels=0;for(let i=1;i<out.length;i++)levels|=1<<(this.level[out[i]>>1]&31);
  let m=1;for(let i=1;i<out.length;i++)if(!this.reason[out[i]>>1]||!this.redundant(out[i],levels,marked))out[m++]=out[i];
  out.length=m;for(const v of marked)seen[v]=0;
  let bt=0;if(m>1){let x=1;for(let i=2;i<m;i++)if(this.level[out[i]>>1]>this.level[out[x]>>1])x=i;const t=out[1];out[1]=out[x];out[x]=t;bt=this.level[out[1]>>1];}
  return[out,bt];
 }
 finalCore(a){ // assumptions responsible for the falsification of assumption a
  const core=[a],seen=this.seen;if(!this.lim.length)return core;seen[a>>1]=1;
  for(let i=this.tn-1;i>=this.lim[0];i--){const l=this.trail[i],v=l>>1;if(!seen[v])continue;if(!this.reason[v])core.push(l);else for(const q of this.others(v))if(this.level[q>>1]>0)seen[q>>1]=1;seen[v]=0;}
  seen[a>>1]=0;return core;
 }
 /* delete the weaker half of the learnt clauses and compact the arena */
 reduce(){
  const m=this.mem,locked=new Set();for(let i=0;i<this.tn;i++){const r=this.reason[this.trail[i]>>1];if(r>0)locked.add(r);}
  const keep=[],cand=[];
  for(const c of this.learnts){const lbd=m[c+1];if(lbd<=3||locked.has(c)||(lbd<=6&&m[c+2]))keep.push(c);else cand.push(c);m[c+2]=0;}
  cand.sort((a,b)=>m[a+1]-m[b+1]||m[a]-m[b]);
  const half=cand.length>>1;for(let i=0;i<cand.length;i++){const c=cand[i];if(i<half)keep.push(c);else this.log(m.subarray(c+HEAD,c+HEAD+m[c]),true);}
  const next=new Int32Array(m.length),map=new Map();let top=1;
  for(const w of this.watch)w.length=0;
  const move=c=>{const len=HEAD+m[c],d=top;for(let i=0;i<len;i++)next[d+i]=m[c+i];top+=len;map.set(c,d);const a=next[d+HEAD],b=next[d+HEAD+1];this.watch[a].push(d,b);this.watch[b].push(d,a);return d;};
  this.originals=this.originals.map(move);this.learnts=keep.map(move);
  for(let i=0;i<this.tn;i++){const v=this.trail[i]>>1;if(this.reason[v]>0)this.reason[v]=map.get(this.reason[v]);}
  this.mem=next;this.top=top;
 }
 /* returns 'SAT' | 'UNSAT' | 'UNKNOWN' */
 solve(assumptions=[],deadline=Infinity,onProgress){
  this.core=[];if(!this.ok)return'UNSAT';this.cancel(0);
  if(this.propagate()){this.log([]);this.ok=false;return'UNSAT';}
  let fast=0,slow=0,trailAvg=0,since=0,seenC=0,tick=Date.now();
  for(;;){
   const confl=this.propagate();
   if(confl){
    this.conflicts++;since++;seenC++;
    if(!this.lim.length){this.log([]);this.ok=false;return'UNSAT';}
    const cref=confl.subarray?this.cb:0,trailSize=this.tn;
    const[learnt,bt]=this.analyze(confl,cref);this.log(learnt);
    const lbd=this.lbdOf(learnt);
    fast+=(lbd-fast)*Math.max(1/32,1/seenC);slow+=(lbd-slow)*Math.max(1/8192,1/seenC);trailAvg+=(trailSize-trailAvg)*Math.max(1/5000,1/seenC);
    if(this.conflicts>10000&&trailSize>1.4*trailAvg)since=0; // close to a model: postpone restart
    this.cancel(bt);
    if(learnt.length===1)this.assign(learnt[0],0);
    else if(learnt.length===2){this.bin[learnt[0]].push(learnt[1]);this.bin[learnt[1]].push(learnt[0]);this.assign(learnt[0],-(learnt[1]+1));}
    else{const c=this.alloc(learnt,lbd);this.learnts.push(c);this.assign(learnt[0],c);}
    this.inc*=1/.95;
    if((this.conflicts&255)===0){const now=Date.now();if(now>deadline){this.cancel(0);return'UNKNOWN';}if(onProgress&&now-tick>700){tick=now;onProgress(this);}}
   }else{
    if(since>=32&&fast>1.1*slow){since=0;this.restarts++;this.cancel(0);continue;}
    if(this.conflicts>=this.nextReduce){this.nextReduce=this.conflicts+2000+300*++this.reductions;this.reduce();}
    let next=-1;
    while(this.lim.length<assumptions.length){const a=assumptions[this.lim.length];if(this.val[a]>0)this.lim.push(this.tn);else if(this.val[a]<0){this.core=this.finalCore(a);this.cancel(0);return'UNSAT';}else{next=a;break;}}
    if(next<0){while(this.size){const v=this.pop();if(!this.val[2*v]){next=2*v+this.phase[v];break;}}if(next<0){this.model=Uint8Array.from({length:this.n},(_,v)=>this.val[2*v]>0?1:0);this.cancel(0);return'SAT';}this.decisions++;}
    this.lim.push(this.tn);this.assign(next,0);
   }
  }
 }
}
return{Solver};
})();

/* Graph colouring on top of SAT: low-degree peeling and clique symmetry breaking. */
const Coloring=(()=>{
function peel(n,adj,k){const deg=adj.map(a=>a.length),gone=new Uint8Array(n),stack=[],q=[];for(let i=0;i<n;i++)if(deg[i]<k)q.push(i);while(q.length){const v=q.pop();if(gone[v])continue;gone[v]=1;stack.push(v);for(const u of adj[v])if(!gone[u]&&--deg[u]<k)q.push(u);}return{gone,stack};}
function solve(n,adj,k,opt={}){
 const pre=opt.pre||[],start=Date.now(),{gone,stack}=pre.length?{gone:new Uint8Array(n),stack:[]}:peel(n,adj,k),id=new Int32Array(n).fill(-1),verts=[];
 for(let i=0;i<n;i++)if(!gone[i]){id[i]=verts.length;verts.push(i);}
 const color=new Array(n).fill(-1),stats={k,core:verts.length,vars:verts.length*k,clauses:0,conflicts:0,decisions:0};
 let result='SAT',cnf=[],proof=null;
 if(verts.length){
  const S=new SAT.Solver(verts.length*k,{proof:opt.proof}),x=(v,c)=>2*(id[v]*k+c);
  const add=c=>{cnf.push(c);S.add(c);};
  for(const v of verts)add(Array.from({length:k},(_,c)=>x(v,c)));
  for(const v of verts)for(const u of adj[v])if(u>v&&!gone[u])for(let c=0;c<k;c++)add([x(v,c)^1,x(u,c)^1]);
  // symmetry breaking: colours of one clique are interchangeable, so fix them
  const clique=[],order=verts.slice().sort((a,b)=>adj[b].length-adj[a].length);
  for(const v of order){if(clique.length<k&&clique.every(u=>adj[v].includes(u)))clique.push(v);}
  if(pre.length){
   clique.length=0;for(const[v,c]of pre)add([x(v,c)]);
   // colours not used by the precolouring are still interchangeable: value precedence on the first vertices
   const used=new Set(pre.map(p=>p[1])),free=Array.from({length:k},(_,c)=>c).filter(c=>!used.has(c)),rest=order.filter(v=>!pre.some(p=>p[0]===v));
   for(let i=0;i+1<free.length;i++)for(const c of free.slice(i+1))add([x(rest[i],c)^1]);
  }else clique.forEach((v,c)=>add([x(v,c)]));
  result=S.solve([],start+(opt.ms||60000),opt.progress);
  stats.clauses=cnf.length;stats.conflicts=S.conflicts;stats.decisions=S.decisions;stats.clique=clique.length;proof=S.proof;
  if(result==='SAT')for(const v of verts)for(let c=0;c<k;c++)if(S.model[x(v,c)>>1]){color[v]=c;break;}
 }
 if(result==='SAT'){for(let i=stack.length-1;i>=0;i--){const v=stack[i],used=new Set(adj[v].map(u=>color[u]));let c=0;while(used.has(c))c++;color[v]=c;}
  for(let v=0;v<n;v++){if(color[v]<0||color[v]>=k)throw Error('internal: invalid colouring');for(const u of adj[v])if(color[u]===color[v])throw Error('internal: monochromatic edge');}}
 stats.seconds=(Date.now()-start)/1000;
 const out={result,coloring:result==='SAT'?color:null,stats};
 if(opt.proof&&result==='UNSAT'){const lit=l=>(l&1?-1:1)*((l>>1)+1);out.cnf=`c ${k}-colouring; var = coreIndex*${k}+colour+1; core vertices: ${verts.join(' ')}\np cnf ${verts.length*k} ${cnf.length}\n`+cnf.map(c=>c.map(lit).join(' ')+' 0').join('\n')+'\n';out.drat=proof.join('\n')+'\n';}
 return out;
}
/* Exact chromatic number: tighten from above, then from below if the top step stalls. */
function chromatic(n,adj,lower,upperColoring,ms,progress){
 const end=Date.now()+ms;let upper=n?maxOf(upperColoring)+1:0,best=upperColoring,lo=Math.max(n?1:0,lower),conflicts=0;
 const attempt=(k,until)=>{
  const say=t=>progress&&progress(lo+' ≤ χ ≤ '+upper+' · '+t);say('deciding '+k+'-colourability');
  const r=solve(n,adj,k,{ms:Math.max(1,until-Date.now()),progress:S=>say(k+' colours · '+S.conflicts+' conflicts')});
  conflicts+=r.stats.conflicts;
  if(r.result==='SAT'){upper=maxOf(r.coloring)+1;best=r.coloring;}else if(r.result==='UNSAT')lo=k+1;
  return r.result;
 };
 while(lo<upper&&attempt(upper-1,Date.now()+(end-Date.now())*.6)!=='UNKNOWN');
 while(lo<upper&&Date.now()<end&&attempt(lo,end)!=='UNKNOWN');
 return{exact:lo===upper,lower:lo,upper,coloring:best,conflicts};
}
/* Shrink a non-k-colourable graph to a vertex-critical subgraph using assumption cores. */
function critical(n,adj,k,ms,progress){
 const end=Date.now()+ms,S=new SAT.Solver(n*k+n),x=(v,c)=>2*(v*k+c),sel=v=>2*(n*k+v);
 for(let v=0;v<n;v++){S.add([sel(v)^1,...Array.from({length:k},(_,c)=>x(v,c))]);for(const u of adj[v])if(u>v)for(let c=0;c<k;c++)S.add([x(v,c)^1,x(u,c)^1]);}
 const assume=set=>{const a=[];for(let v=0;v<n;v++)a.push(set.has(v)?sel(v):sel(v)^1);return a.sort((p,q)=>(p&1)-(q&1)).reverse();};
 let live=new Set(Array.from({length:n},(_,i)=>i));
 const first=S.solve(assume(live),end);if(first!=='UNSAT')return{result:first};
 const narrow=()=>{const core=new Set(S.core.filter(l=>!(l&1)).map(l=>(l>>1)-n*k).filter(v=>v>=0));if(core.size){const next=new Set([...live].filter(v=>core.has(v)));if(next.size)live=next;}};
 narrow();
 const must=new Set();let tick=0,timedOut=false;
 for(;;){
  const v=[...live].filter(v=>!must.has(v)).sort((a,b)=>adj[a].filter(u=>live.has(u)).length-adj[b].filter(u=>live.has(u)).length)[0];
  if(v===undefined)break;if(Date.now()>end){timedOut=true;break;}
  const trial=new Set(live);trial.delete(v);const r=S.solve(assume(trial),end);
  if(r==='UNSAT'){live=trial;narrow();for(const m of must)live.add(m);}else if(r==='SAT')must.add(v);else{timedOut=true;break;}
  if(progress&&Date.now()-tick>500){tick=Date.now();progress(live.size+' vertices left · '+must.size+' proven necessary');}
 }
 return{result:'UNSAT',vertices:[...live].sort((a,b)=>a-b),critical:!timedOut,necessary:must.size};
}
return{solve,chromatic,critical,peel};
})();
