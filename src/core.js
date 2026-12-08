/* Exact arithmetic in K = Q(sqrt(g1..gk)) with BigInt coefficients and a common denominator. */
const FieldCore=(()=>{
const bgcd=(a,b)=>{if(a<0n)a=-a;if(b<0n)b=-b;while(b){const t=a%b;a=b;b=t;}return a;};
const isqrt=n=>{if(n<0n)return null;if(n<2n)return n;let x=1n<<BigInt((n.toString(2).length+1)>>1),y=(x+n/x)>>1n;while(y<x){x=y;y=(x+n/x)>>1n;}return x*x===n?x:null;};
const sqfree=n=>{let out=1,sq=1;for(let p=2;p*p<=n;p++){while(n%(p*p)===0){n/=p*p;sq*=p;}if(n%p===0){n/=p;out*=p;}}return[sq,out*n];};
function create(gens){
 gens=gens.map(Number);
 if(gens.length>5)throw Error('At most 5 generators (degree 32)');
 for(const g of gens)if(!Number.isInteger(g)||g<2||g>9999||sqfree(g)[0]!==1)throw Error('Generator '+g+' must be a square-free integer 2..9999');
 const k=gens.length,dim=1<<k;
 for(let m=1;m<dim;m++){let p=1n;for(let b=0;b<k;b++)if(m>>b&1)p*=BigInt(gens[b]);if(isqrt(p)!==null)throw Error('Generators are not independent: a subset product is a square');}
 const factor=Array.from({length:dim},(_,m)=>{let p=1n;for(let b=0;b<k;b++)if(m>>b&1)p*=BigInt(gens[b]);return p;});
 const embed=factor.map(f=>Math.sqrt(Number(f)));
 const labels=factor.map(f=>{const[s,r]=sqfree(Number(f));return r===1&&s===1?'1':(s>1?s:'')+'√'+r;});
 const make=(n,d)=>{if(d<0n){d=-d;n=n.map(x=>-x);}let g=d;for(const x of n){if(g===1n)break;if(x)g=bgcd(g,x);}if(g>1n){n=n.map(x=>x/g);d/=g;}return{n,d};};
 const rat=(a,b=1n)=>{const n=new Array(dim).fill(0n);n[0]=BigInt(a);return make(n,BigInt(b));};
 const basis=i=>{const n=new Array(dim).fill(0n);n[i]=1n;return{n,d:1n};};
 const add=(a,b)=>make(a.n.map((x,i)=>x*b.d+b.n[i]*a.d),a.d*b.d);
 const neg=a=>({n:a.n.map(x=>-x),d:a.d});
 const sub=(a,b)=>add(a,neg(b));
 const mul=(a,b)=>{const r=new Array(dim).fill(0n);for(let i=0;i<dim;i++){const x=a.n[i];if(!x)continue;for(let j=0;j<dim;j++){const y=b.n[j];if(!y)continue;const c=i&j;r[i^j]+=c?x*y*factor[c]:x*y;}}return make(r,a.d*b.d);};
 const conj=(a,mask)=>({n:a.n.map((x,i)=>{let p=i&mask,s=0;while(p){s^=p&1;p>>=1;}return s?-x:x;}),d:a.d});
 const isZero=a=>a.n.every(x=>!x);
 const eq=(a,b)=>a.d===b.d&&a.n.every((x,i)=>x===b.n[i]);
 const inv=a=>{if(isZero(a))throw Error('Division by zero');let num=rat(1),den=a;for(let b=1;b<dim;b<<=1){const c=conj(den,b);num=mul(num,c);den=mul(den,c);}return mul(num,make([den.d,...new Array(dim-1).fill(0n)],den.n[0]));};
 const div=(a,b)=>mul(a,inv(b));
 const big=(x,d)=>{const a=x<0n?-x:x;if(a<9007199254740992n&&d<9007199254740992n)return Number(x)/Number(d);const s=Math.max(0,Math.max(a.toString(2).length,d.toString(2).length)-900);return Number(x>>BigInt(s))/Number(d>>BigInt(s));};
 const val=(a,mask=0)=>{let s=0;for(let i=0;i<dim;i++){if(!a.n[i])continue;let p=i&mask,odd=0;while(p){odd^=p&1;p>>=1;}s+=(odd?-1:1)*big(a.n[i],a.d)*embed[i];}return s;};
 const floats=a=>a.n.map(x=>big(x,a.d));
 const norm=a=>{let den=a;for(let b=1;b<dim;b<<=1)den=mul(den,conj(den,b));return[den.n[0],den.d];};
 // Square root by descending the quadratic tower. Returns null when no root exists in K.
 function root(a,level){
  if(level===0){const r=isqrt(a.n[0]),s=isqrt(a.d);return r===null||s===null?null:make([r,...new Array(dim-1).fill(0n)],s);}
  const bit=1<<(level-1),p=BigInt(gens[level-1]);
  const u=make(a.n.map((x,i)=>i<bit?x:0n),a.d),v=make(a.n.map((_,i)=>i<bit?a.n[i+bit]:0n),a.d);
  if(isZero(v)){let r=root(u,level-1);if(r)return r;r=root(div(u,rat(p)),level-1);return r?mul(r,basis(bit)):null;}
  const s=root(sub(mul(u,u),mul(rat(p),mul(v,v))),level-1);if(!s)return null;
  for(const t of[s,neg(s)]){const x2=div(add(u,t),rat(2)),x=root(x2,level-1);if(x&&!isZero(x))return add(x,mul(div(v,mul(rat(2),x)),basis(bit)));}
  return null;
 }
 const sqrt=a=>{for(let m=0;m<dim;m++)if(val(a,m)<-1e-7)return null;const r=root(a,k);if(!r)return null;return val(r)<0?neg(r):r;};
 const format=a=>{const t=[];for(let i=0;i<dim;i++){const x=a.n[i];if(!x)continue;const m=x<0n?-x:x;t.push((x<0n?'−':'+')+(i===0?m:(m===1n?'':m+'·')+labels[i]));}if(!t.length)return'0';let s=t.map((x,i)=>i?' '+x[0]+' '+x.slice(1):(x[0]==='−'?x:x.slice(1))).join('');return a.d===1n?s:(t.length>1?'('+s+')':s)+'/'+a.d;};
 const key=a=>a.n.join(',')+'/'+a.d;
 // expression parser: integers, decimals, + - * / ^ ( ), sqrt(x), √x, bN basis
 function parse(src){
  const toks=String(src).replace(/−/g,'-').replace(/·|×/g,'*').match(/sqrt|√|\d+(\.\d+)?|[-+*/^()]|\S/g)||[];let i=0;
  const peek=()=>toks[i],take=t=>{if(toks[i]!==t)throw Error('Expected '+t+' in "'+src+'"');i++;};
  const need=x=>{const r=sqrt(x);if(!r)throw Error('√('+format(x)+') is not in the field');return r;};
  const primary=()=>{const t=toks[i++];
   if(t==='('){const e=expr();take(')');return e;}
   if(t==='-')return neg(power());
   if(t==='+')return power();
   if(t==='sqrt'||t==='√')return need(primary());
   if(/^\d/.test(t||'')){const[a,b='']=t.split('.');return rat(BigInt(a+b),10n**BigInt(b.length));}
   throw Error('Unexpected "'+(t??'end')+'" in "'+src+'"');};
  const power=()=>{let a=primary();if(peek()==='^'){i++;const e=Number(toks[i++]);if(!Number.isInteger(e)||e<0||e>12)throw Error('Exponent must be 0..12');let r=rat(1);for(let n=0;n<e;n++)r=mul(r,a);a=r;}return a;};
  const term=()=>{let a=power();while(peek()!==undefined){if(peek()==='*'){i++;a=mul(a,power());}else if(peek()==='/'){i++;a=div(a,power());}else if(peek()==='√'||peek()==='sqrt'||peek()==='(')a=mul(a,power());else break;}return a;};
  const expr=()=>{let a=term();while(peek()==='+'||peek()==='-'){const o=toks[i++],b=term();a=o==='+'?add(a,b):sub(a,b);}return a;};
  const out=expr();if(i!==toks.length)throw Error('Trailing "'+toks.slice(i).join('')+'" in "'+src+'"');return out;
 }
 return{gens,k,dim,factor,embed,labels,rat,basis,add,sub,neg,mul,div,inv,conj,sqrt,val,floats,norm,format,key,isZero,eq,parse};
}
return{create,sqfree,isqrt};
})();
