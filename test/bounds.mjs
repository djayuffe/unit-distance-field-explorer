// Known values of Hoffman, Lovász ϑ and fractional χ; writes CNF + DRAT proofs for drat_check.py.
import fs from 'fs';import{load,out}from './lib.mjs';
const M=load(),G={};for(const d of M.Datasets.all.filter(d=>d.make))G[d.name]=d.make();G.C5={n:5,edges:[[0,1],[1,2],[2,3],[3,4],[4,0]]};
const adj=g=>M.Engine.adjacency(g.n,g.edges);let bad=0;
const near=(a,b,t=1e-3)=>Math.abs(a-b)<t||(console.log('  expected',b,'got',a),bad++,false);
for(const[name,theta,chif]of[['C5',Math.sqrt(5),2.5],['Petersen',2.5,2.5],['Kneser K(7,2)',3.5,3.5],['Complete K12',12,12]]){
 const g=G[name],th=M.Bounds.theta(g.n,g.edges,20000),f=M.Bounds.fractional(g.n,adj(g),20000);near(th.lower,theta);near(f.lower,chif);console.log(name,'ϑ',th.lower.toFixed(4),'χf',f.lower.toFixed(4));}
for(const[name,k]of[['Grötzsch (Mycielski M4)',3],['Mycielski M5',4]]){const g=G[name],r=M.Coloring.solve(g.n,adj(g),k,{proof:true});if(r.result!=='UNSAT')bad++;fs.writeFileSync(new URL(name.replace(/\W+/g,'_')+'.proof.json',out),JSON.stringify([r.cnf,r.drat]));console.log(name,k+'-colourable:',r.result);}
process.exit(bad?1:0);
