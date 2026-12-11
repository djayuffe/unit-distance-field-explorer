// Imports every example file (also written to fixtures/) and checks vertex/edge counts.
import fs from 'fs';import{load}from './lib.mjs';
const M=load(),fx=new URL('./fixtures/',import.meta.url);
const expect={'links.csv':[44,66],'inventory-links.csv':[40,90],'petersen.txt':[10,15],'golomb.json':[10,18],'moser.cyjs':[7,11],'degrey-Sa.csv':[397,1974],'degrey-W.csv':[301,1230],'kneser62-matrix.csv':[15,45],'heawood.graphml':[14,21],'grotzsch.gml':[11,20],'petersen-adjacency.json':[10,15],'chvatal.ndjson':[12,24],'routes.geojson':[18,20],'clebsch.net':[16,40],'dodecahedron.mtx':[20,30],'moser-export.json':[7,11]};
let bad=0;
for(const s of M.Samples.list){
 const{file,text}=M.Samples.get(s.name);fs.writeFileSync(new URL(file,fx),text);
 const p=M.Ingest.parse(text,file),r=M.Ingest.build(p,{...p.guess,unit:'1',tol:1e-6}),n=r.graph.vertices.length,m=r.graph.edges.length,e=expect[file];
 const ok=e&&e[0]===n&&e[1]===m;bad+=!ok;console.log(ok?'ok  ':'FAIL',file.padEnd(24),p.format.padEnd(15),p.guess.mode.padEnd(10),n,m,r.gens?'ℚ('+r.gens.map(g=>'√'+g).join(',')+')':'');
}
process.exit(bad?1:0);
