/* Exact point-set construction language and unit-edge finder. */
const Construct=(()=>{
const LIMIT=100000;
function make(F){
 const P=(x,y)=>({x,y});const key=p=>F.key(p.x)+'|'+F.key(p.y);
 const set=list=>{const m=new Map();for(const p of list){m.set(key(p),p);if(m.size>LIMIT)throw Error('More than '+LIMIT+' points');}return[...m.values()];};
 const fp=p=>[F.val(p.x),F.val(p.y)];
 const rot=(S,c,s,cx=F.rat(0),cy=F.rat(0))=>{if(!F.eq(F.add(F.mul(c,c),F.mul(s,s)),F.rat(1)))throw Error('rotate: cos² + sin² ≠ 1');return S.map(p=>{const x=F.sub(p.x,cx),y=F.sub(p.y,cy);return P(F.add(cx,F.sub(F.mul(c,x),F.mul(s,y))),F.add(cy,F.add(F.mul(s,x),F.mul(c,y))));});};
 const sixth=()=>[F.rat(1,2),F.parse('√3/2')];
 const hex=()=>{const[c,s]=sixth(),out=[P(F.rat(0),F.rat(0))];let q=[P(F.rat(1),F.rat(0))];for(let i=0;i<6;i++){out.push(q[0]);q=rot(q,c,s);}return set(out);};
 const sum=(A,B)=>{if(A.length*B.length>2e6)throw Error('sum too large');const out=new Map();for(const a of A)for(const b of B){const p=P(F.add(a.x,b.x),F.add(a.y,b.y));out.set(key(p),p);if(out.size>LIMIT)throw Error('More than '+LIMIT+' points');}return[...out.values()];};
 const turns=S=>{const[c,s]=sixth(),out=[];let q=S;for(let i=0;i<6;i++){out.push(...q);q=rot(q,c,s);}return set(out);};
 const mirror=S=>S.map(p=>P(p.x,F.neg(p.y)));
 const within=(S,r2)=>{const lim=F.val(r2)+1e-9;return S.filter(p=>{const[x,y]=fp(p);return x*x+y*y<=lim;});};
 const remove=(S,...Q)=>{const drop=new Set(Q.flat().map(key));return S.filter(p=>!drop.has(key(p)));};
 const spin=(S,r2)=>{const c=F.sub(F.rat(1),F.inv(F.mul(F.rat(2),r2))),s=F.sqrt(F.sub(F.rat(1),F.mul(c,c)));if(!s)throw Error('spin: required sine is not in the field');return rot(S,c,s);};
 const peel=(S,test)=>{ // repeatedly drop a minimum-degree vertex (bucket queue, lowest index first)
  const n=S.length,adj=Engine.adjacency(n,floatEdges(S.map(fp))),deg=adj.map(a=>a.length),alive=new Uint8Array(n).fill(1),B=[];let left=n,d=0;
  for(let i=n-1;i>=0;i--)(B[deg[i]]||(B[deg[i]]=[])).push(i);
  for(;;){while(d<B.length&&!(B[d]&&B[d].length))d++;if(d>=B.length)break;const m=B[d][B[d].length-1];if(!alive[m]||deg[m]!==d){B[d].pop();continue;}
   if(!test(d,left))break;B[d].pop();alive[m]=0;left--;for(const j of adj[m])if(alive[j]){deg[j]--;(B[deg[j]]||(B[deg[j]]=[])).push(j);if(deg[j]<d)d=deg[j];}}
  return S.filter((_,i)=>alive[i]);};
 const num=a=>Math.round(F.val(a));
 const ops={
  point:{args:'ee',f:(x,y)=>[P(x,y)]},
  hex:{args:'',f:hex},
  lattice:{args:'e',f:r=>{let S=hex();for(let i=1;i<Math.min(12,num(r));i++)S=sum(S,hex());return S;}},
  union:{args:'S*',f:(...S)=>set(S.flat())},
  sum:{args:'SS',f:sum},
  rotate:{args:'See?ee',f:rot},
  turn60:{args:'S',f:turns},
  mirror:{args:'S',f:mirror},
  orbit:{args:'S',f:S=>turns(set([...S,...mirror(S)]))},
  translate:{args:'See',f:(S,dx,dy)=>S.map(p=>P(F.add(p.x,dx),F.add(p.y,dy)))},
  within:{args:'Se',f:within},
  remove:{args:'SS*',f:remove},
  spin:{args:'Se',f:spin},
  spindle:{args:'Se',f:(S,r2)=>set([...S,...spin(S,r2)])},
  core:{args:'Se',f:(S,k)=>{const n=num(k);return peel(S,d=>d<n);}},
  trim:{args:'Se',f:(S,m)=>{const n=num(m);return peel(S,(_,left)=>left>n);}}
 };
 return{ops,P};
}
function split(s){const out=[];let d=0,last=0;for(let i=0;i<s.length;i++){if(s[i]==='(')d++;else if(s[i]===')')d--;else if(s[i]===','&&!d){out.push(s.slice(last,i));last=i+1;}}out.push(s.slice(last));return out.map(x=>x.trim()).filter(Boolean);}
/* script: "field 3 11" then "name = expr" lines; the last assignment is the result. */
function run(script,progress){
 let F=null,api=null,last=null;const env=new Map(),log=[];
 const lines=script.split('\n').map(l=>l.replace(/#.*/,'').trim()).filter(Boolean);
 for(const line of lines){
  const fm=line.match(/^field\b(.*)$/);
  if(fm){F=FieldCore.create(fm[1].split(/[^0-9]+/).filter(Boolean).map(Number));api=make(F);env.clear();continue;}
  if(!F)throw Error('Script must start with: field <generators>');
  const m=line.match(/^([A-Za-z_]\w*)\s*=\s*(.+)$/);if(!m)throw Error('Cannot parse line: '+line);
  const evalSet=src=>{
   src=src.trim();if(env.has(src))return env.get(src);
   const c=src.match(/^([A-Za-z_]\w*)\s*\(([\s\S]*)\)$/);if(!c||!api.ops[c[1]])throw Error('Unknown set or operation: '+src);
   const op=api.ops[c[1]],args=split(c[2]),spec=op.args.replace(/[*?]/g,'');
   const variadic=op.args.endsWith('*'),optional=op.args.includes('?');
   const need=optional?op.args.indexOf('?'):spec.length-(variadic?1:0);
   if(args.length<need||(!variadic&&args.length>spec.length))throw Error(c[1]+': wrong number of arguments');
   return op.f(...args.map((a,i)=>(spec[Math.min(i,spec.length-1)]==='S')?evalSet(a):F.parse(a)));
  };
  const S=evalSet(m[2]);env.set(m[1],S);last=S;log.push(m[1]+' = '+S.length);progress&&progress(m[1]+': '+S.length+' points');
 }
 if(!last)throw Error('Script defines no point set');
 return{F,points:last,log};
}
function floatEdges(pts){ // unit pairs via a unit grid: partners lie in the 3×3 neighbouring cells
 const grid=new Map(),out=[],K=1048576;
 pts.forEach(([x,y],i)=>{const gx=Math.floor(x),gy=Math.floor(y);
  for(let a=gx-1;a<=gx+1;a++)for(let b=gy-1;b<=gy+1;b++){const l=grid.get((a+K)*2*K+b+K);if(l)for(const j of l){const dx=x-pts[j][0],dy=y-pts[j][1];if(Math.abs(dx*dx+dy*dy-1)<1e-7)out.push([j,i]);}}
  const k=(gx+K)*2*K+gy+K;let l=grid.get(k);if(!l)grid.set(k,l=[]);l.push(i);});
 return out;
}
/* Exact unit-distance graph on exact points. */
function graph(F,points){
 const f=points.map(p=>[F.val(p.x),F.val(p.y)]),one=F.rat(1);let bad=0;
 const edges=floatEdges(f).filter(([i,j])=>{const dx=F.sub(points[i].x,points[j].x),dy=F.sub(points[i].y,points[j].y);const ok=F.eq(F.add(F.mul(dx,dx),F.mul(dy,dy)),one);if(!ok)bad++;return ok;});
 const vertices=points.map((p,i)=>({x:f[i][0],y:f[i][1],label:p.label||'v'+i,moser:!!p.flag,exact:[F.format(p.x),F.format(p.y)],fieldVec:Float64Array.from([...F.floats(p.x),...F.floats(p.y)])}));
 return{vertices,edges,info:{exact:true,falsePositive:bad}};
}
return{run,graph,floatEdges};
})();
