// Builds every dataset, checks the de Grey counts, computes χ with the page's SAT solver; writes out/graphs.json and out/chi.json.
import fs from 'fs';import{load,out}from './lib.mjs';
const M=load(),graphs=[],chi={},expect={'de Grey Sa':[397,1974],'de Grey Y':[791,3938],'de Grey G (5-chromatic)':[1581,7877],'de Grey M':[1345,8268]};let bad=0;
for(const d of M.Datasets.all){
 let n,edges;if(d.script){const r=M.Construct.run(d.script),g=M.Construct.graph(r.F,r.points);n=g.vertices.length;edges=g.edges;}else({n,edges}=d.make());
 if(expect[d.name]&&(expect[d.name][0]!==n||expect[d.name][1]!==edges.length)){bad++;console.log('COUNT MISMATCH',d.name,n,edges.length);}
 const adj=M.Engine.adjacency(n,edges),cq=M.Engine.maxClique(n,adj,false,2000),r=M.Coloring.chromatic(n,adj,cq.size,M.Engine.dsatur(n,adj),n>1000?5000:20000);
 chi[d.name]=[r.lower,r.upper];graphs.push({name:d.name,n,edges});
 console.log(d.name.padEnd(32),String(n).padStart(5),String(edges.length).padStart(6),'χ',r.exact?r.lower:r.lower+'..'+r.upper);
}
fs.writeFileSync(new URL('graphs.json',out),JSON.stringify(graphs));fs.writeFileSync(new URL('chi.json',out),JSON.stringify(chi));
process.exit(bad?1:0);
