// Field relationships (FieldML) and multi-field chain import.
import{load}from './lib.mjs';
const M=load(),F=M.FieldML;let bad=0;
const ok=(c,msg)=>{console.log((c?'ok  ':'FAIL')+' '+msg);if(!c)bad++;};
let a=5;const r=()=>{a=(a*16807)%2147483647;return a/2147483647;};
const sites=['osl','trd','bgo','svg','tos'],reg={osl:'east',trd:'mid',bgo:'west',svg:'west',tos:'north'},media=['fiber','copper','radio'];
const hosts=Array.from({length:300},(_,i)=>({h:'rtr'+i,site:sites[i%5]})),rows=[];
for(let i=0;i<6000;i++){const H=hosts[Math.floor(r()*300)],m=media[Math.floor(r()*3)],dist=r()*500;
 rows.push(['ev'+i,H.h,H.site,reg[H.site],m,m==='fiber'?100+Math.round(r()*10):m==='copper'?1+Math.round(r()*2):r()<.02?400:0.1+r()*.5,dist,2+dist*0.05+r()*2+(i===77?300:0),r()<.5?'x':'y']);}
const table={columns:['event_id','host','site','region','medium','bandwidth_gbps','distance_km','latency_ms','noise'],rows};
const{res}=F.analyze(table,{}),P=(x,y)=>res.pairs.find(p=>p.a===x&&p.b===y||p.a===y&&p.b===x);
ok(!res.fields.includes('event_id'),'identifier field left out of the scoring');
ok(P('site','region').aToB>.99,`site determines region (U = ${P('site','region').aToB.toFixed(3)})`);
ok(P('host','site').aToB>.99,`host determines site despite 300 hosts (U = ${P('host','site').aToB.toFixed(3)})`);
ok(Math.max(...res.pairs.filter(p=>p.a==='noise'||p.b==='noise').map(p=>p.score))<.01,'independent noise field scores near zero');
ok(P('host','latency_ms').score<.01,`high-cardinality field shows no chance relationship (score ${P('host','latency_ms').score.toFixed(4)})`);
ok(P('distance_km','latency_ms').rho>.99,'Spearman ρ of the linear pair');
const c1=F.contradictions(table,'distance_km','latency_ms');ok(c1.total===1&&c1.rows[0].row===77,'num↔num contradiction finds exactly the planted row');
const c2=F.contradictions(table,'medium','bandwidth_gbps');ok(c2.rows.every(x=>x.a==='radio'&&x.b===400)&&c2.total>20,`cat→num contradictions are the radio links at 400 Gbps (${c2.total})`);
ok(F.contradictions(table,'site','region').total===0,'no contradictions in a functional dependency');
ok(res.suggest.x==='distance_km'&&res.suggest.y==='latency_ms'&&res.suggest.colour==='site','mapping suggestion');
// chains: two source fields, one target field, field=value ids
const csv='host,ifc,peer\na,g1,b\na,g2,c\nb,g1,c\n',p=M.Ingest.parse(csv,'x.csv'),spec={mode:'edges',edgeTable:0,nodeTable:-1,roles:[{host:'source',ifc:'source',peer:'target'}],chain:'multi',idMode:'auto',maxChain:10};
const b=M.Ingest.build(p,spec),labels=b.graph.vertices.map(v=>v.group+'='+v.label).sort();
ok(b.graph.vertices.length===6&&b.graph.edges.length===6,`chain graph has 6 vertices and 6 edges (${b.graph.vertices.length}, ${b.graph.edges.length})`);
ok(labels.join()==='host=a,host=b,ifc=g1,ifc=g2,peer=b,peer=c','vertex ids are field=value');
const b2=M.Ingest.build(p,{...spec,chain:'single'});ok(b2.graph.edges.length===3,'single-hop uses the first source and first target value');
process.exit(bad?1:0);
