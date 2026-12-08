/* Unit-distance datasets are construction scripts; abstract datasets are generators. */
const Datasets=(()=>{
const deGreyS=`field 3 5 7 11
S = union(point(0,0), point(1/3,0), point(1,0), point(2,0), point((√33-3)/6,0), point(1/2,1/√12), point(1,1/√3), point(3/2,√3/2))
S = union(S, point(7/6,√11/6), point(1/2,√11/6), point(1/6,(√12-√11)/6), point(5/6,(√12-√11)/6), point(2/3,(√11-√3)/6), point(2/3,(3√3-√11)/6), point(√33/6,1/√12))
S = union(S, point((√33+3)/6,1/√3), point((√33+1)/6,(3√3-√11)/6), point((√33-1)/6,(3√3-√11)/6), point((√33+1)/6,(√11-√3)/6), point((√33-1)/6,(√11-√3)/6))
S = union(S, point((√33-2)/6,(2√3-√11)/6), point((√33-4)/6,(2√3-√11)/6), point((√33+13)/12,(√11-√3)/12), point((√33+11)/12,(√3+√11)/12), point((√33+9)/12,(√11-√3)/4))
S = union(S, point((√33+9)/12,(3√3+√11)/12), point((√33+7)/12,(√3+√11)/12), point((√33+7)/12,(3√3-√11)/12), point((√33+5)/12,(5√3-√11)/12), point((√33+5)/12,(√11-√3)/12))
S = union(S, point((√33+3)/12,(3√11-5√3)/12), point((√33+3)/12,(√3+√11)/12), point((√33+1)/12,(√11-√3)/12), point((√33-1)/12,(3√3-√11)/12), point((√33-3)/12,(√11-√3)/12))
S = union(S, point((15-√33)/12,(√11-√3)/4), point((15-√33)/12,(7√3-3√11)/12), point((13-√33)/12,(3√3-√11)/12), point((11-√33)/12,(√11-√3)/12))
`;
const Sa=deGreyS+`Sa = orbit(S)
`;
const Y=Sa+`Sb = rotate(Sa, 7/8, √15/8)
Y = remove(union(Sa, Sb), point(1/3,0), point(-1/3,0))
`;
const G=Y+`Ya = rotate(Y, -1/8, 3√7/8, -2, 0)
Yb = rotate(Y, 1/8, 3√7/8, -2, 0)
G = union(Ya, Yb)`;
const J=`field 3 5 7
H = hex()
C = union(H, point(3/2,√3/2), point(0,√3), point(-3/2,√3/2), point(-3/2,-√3/2), point(0,-√3), point(3/2,-√3/2))
J = sum(H, C)
`;
const K=J+`K = union(J, rotate(J, 7/8, -√15/8))
`;
const L=K+`L = union(K, rotate(K, 31/32, 3√7/32, -2, 0))`;
const W=`field 3 11
U = turn60(union(point(1,0), point(√33/6, √3/6), point(√33/6, -√3/6), point(5/6, √11/6), point(5/6, -√11/6)))
V = union(point(0,0), U)
W = within(sum(V, V), 3)
`;
const M=W+`M = union(W, sum(W, hex()))`;
const SP=`field 3 11
`;
const unit=[
 ['Moser spindle','7 v · χ=4',SP+`T = union(point(0,0), point(1,0), point(1/2,√3/2), point(3/2,√3/2))
G = spindle(T, 3)`],
 ['Golomb graph','10 v · χ=4',SP+`T = union(point(1/6,√11/6), rotate(point(1/6,√11/6), -1/2, √3/2), rotate(point(1/6,√11/6), -1/2, -√3/2))
G = union(hex(), T)`],
 ['Hexagon H','7 v · χ=3',`field 3\nH = hex()`],
 ['Triangular lattice r=4','χ=3',`field 3\nG = lattice(4)`],
 ['Hexagon sum H⊕H⊕H, spindled','χ=4',SP+`A = sum(sum(hex(),hex()),hex())\nG = spindle(A, 3)`],
 ['Rhombus closure of spindle','',SP+`T = union(point(0,0), point(1,0), point(1/2,√3/2), point(3/2,√3/2))\nM = spindle(T, 3)\nG = within(sum(M, M), 9)`],
 ['de Grey J','31 v',J],
 ['de Grey K','61 v',K],
 ['de Grey L','121 v',L],
 ['de Grey S','39 v',deGreyS],
 ['de Grey Sa','397 v',Sa],
 ['de Grey Y','791 v',Y],
 ['de Grey G (5-chromatic)','1581 v · χ=5',G],
 ['de Grey W','301 v',W],
 ['de Grey M','1345 v',M],
 ['Triangular lattice r=10','',`field 3\nG = lattice(10)`],
 ['Moser ⊕ Moser','',SP+`T = union(point(0,0), point(1,0), point(1/2,√3/2), point(3/2,√3/2))\nM = spindle(T, 3)\nG = sum(M, M)`],
 ['Golomb ⊕ hexagon','',SP+`T = union(point(1/6,√11/6), rotate(point(1/6,√11/6), -1/2, √3/2), rotate(point(1/6,√11/6), -1/2, -√3/2))\nG = sum(union(hex(), T), hex())`]
].map(([name,note,script])=>({name,note,group:'Unit distance (exact)',script}));
const g=(n,pred)=>{const e=[];for(let i=0;i<n;i++)for(let j=i+1;j<n;j++)if(pred(i,j))e.push([i,j]);return{n,edges:e};};
const list=(n,e)=>({n,edges:e});
const cycle=n=>list(n,Array.from({length:n},(_,i)=>[i,(i+1)%n]));
const mycielski=G=>{const{n,edges}=G,e=edges.slice();for(const[a,b]of edges)e.push([a,n+b],[b,n+a]);for(let i=0;i<n;i++)e.push([n+i,2*n]);return{n:2*n+1,edges:e};};
const myc=k=>{let G={n:2,edges:[[0,1]]};for(let i=2;i<k;i++)G=mycielski(G);return G;};
const subsets=(n,k)=>{const out=[];const rec=(s,m,c)=>{if(c===k)return out.push(m);for(let i=s;i<n;i++)rec(i+1,m|1<<i,c+1);};rec(0,0,0);return out;};
const kneser=(n,k)=>{const s=subsets(n,k);return g(s.length,(i,j)=>!(s[i]&s[j]));};
const queen=m=>g(m*m,(i,j)=>{const r=Math.floor(i/m),c=i%m,s=Math.floor(j/m),d=j%m;return r===s||c===d||Math.abs(r-s)===Math.abs(c-d);});
const paley=q=>{const sq=new Set();for(let x=1;x<q;x++)sq.add(x*x%q);return g(q,(i,j)=>sq.has((j-i)%q));};
const bits=x=>{let c=0;while(x){c+=x&1;x>>=1;}return c;};
const gp=(n,k)=>{const e=[];for(let i=0;i<n;i++)e.push([i,(i+1)%n],[i,n+i],[n+i,n+(i+k)%n]);return{n:2*n,edges:e};};
const lcf=(n,j,rep)=>{const e=Array.from({length:n},(_,i)=>[i,(i+1)%n]);for(let i=0;i<n;i++){const t=(i+j[i%j.length]+n)%n;if(i<t)e.push([i,t]);}return{n,edges:e};};
const random=(n,p,seed)=>{let s=seed;const r=()=>(s=(s*48271)%2147483647)/2147483647;return g(n,()=>r()<p);};
const abstract=[
 ['Petersen','χ=3, χf=5/2',()=>gp(5,2)],
 ['Frucht','',()=>lcf(12,[-5,-2,-4,2,5,-2,2,5,-2,-5,4,2])],
 ['Möbius–Kantor','',()=>gp(8,3)],
 ['Pappus','',()=>lcf(18,[5,7,-7,7,-7,-5])],
 ['Desargues','',()=>gp(10,3)],
 ['McGee','',()=>lcf(24,[12,7,-7])],
 ['Tutte–Coxeter','',()=>lcf(30,[-13,-9,7,-7,9,13])],
 ['Hoffman–Singleton','',()=>{const e=[];for(let h=0;h<5;h++)for(let j=0;j<5;j++){e.push([5*h+j,5*h+(j+1)%5],[25+5*h+j,25+5*h+(j+2)%5]);for(let i=0;i<5;i++)e.push([5*h+j,25+5*i+(h*i+j)%5]);}return list(50,e);}],
 ['Kneser K(6,2)','',()=>kneser(6,2)],
 ['Queen 6×6','',()=>queen(6)],
 ['Paley 13','',()=>paley(13)],
 ['Heawood','χ=2',()=>lcf(14,[5,-5])],
 ['Dodecahedron','χ=3',()=>gp(10,2)],
 ['Grötzsch (Mycielski M4)','χ=4, triangle-free',()=>myc(4)],
 ['Mycielski M5','χ=5',()=>myc(5)],
 ['Mycielski M6','χ=6',()=>myc(6)],
 ['Mycielski M7','χ=7',()=>myc(7)],
 ['Chvátal','χ=4',()=>list(12,[[0,1],[0,4],[0,6],[0,9],[1,2],[1,5],[1,7],[2,3],[2,6],[2,8],[3,4],[3,7],[3,9],[4,5],[4,8],[5,10],[5,11],[6,10],[6,11],[7,8],[7,11],[8,10],[9,10],[9,11]])],
 ['Clebsch','χ=4',()=>g(16,(i,j)=>{const d=bits(i^j);return d===1||d===4;})],
 ['Kneser K(7,2)','χ=5',()=>kneser(7,2)],
 ['Kneser K(8,3)','χ=4',()=>kneser(8,3)],
 ['Kneser K(10,4)','χ=4',()=>kneser(10,4)],
 ['Queen 5×5','χ=5',()=>queen(5)],
 ['Queen 7×7','χ=7',()=>queen(7)],
 ['Queen 8×8','χ=9',()=>queen(8)],
 ['Paley 17','χ=6',()=>paley(17)],
 ['Paley 29','',()=>paley(29)],
 ['Hypercube Q7','χ=2',()=>g(128,(i,j)=>bits(i^j)===1)],
 ['Odd wheel W9','χ=4',()=>{const c=cycle(9);return list(10,[...c.edges,...Array.from({length:9},(_,i)=>[i,9])]);}],
 ['Cycle C101','χ=3',()=>cycle(101)],
 ['Complete K12','χ=12',()=>g(12,()=>true)],
 ['Random G(120, 0.1)','seed 7',()=>random(120,.1,7)],
 ['Random G(80, 0.5)','seed 11',()=>random(80,.5,11)]
].map(([name,note,make])=>({name,note,group:'Abstract benchmarks',make}));
/* spindle proof of de Grey's graph: a forced-equal pair in Y, then two rotated copies */
const proof={lemma:Y,graph:G,tips:`field 3 7
P = union(rotate(point(2,0), -1/8, 3√7/8, -2, 0), rotate(point(2,0), 1/8, 3√7/8, -2, 0))`};
return{all:[...unit,...abstract],proof};
})();
