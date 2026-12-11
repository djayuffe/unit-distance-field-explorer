/* Example files in many formats, generated from the built-in datasets, for the Import view. */
const Samples=(()=>{
const ds=name=>Datasets.all.find(d=>d.name===name);
const abstract=name=>ds(name).make();
const exact=name=>{const r=Construct.run(ds(name).script);return Construct.graph(r.F,r.points);};
const q=s=>/[",;\n]/.test(s)?'"'+String(s).replace(/"/g,'""')+'"':String(s);
const list=[
 {name:'Network links (CSV, header, attributes)',file:'links.csv',make:()=>{
  const sites=['core','aggr','edge'],rows=['source,target,bandwidth_gbps,medium,latency_ms'];let s=7;const r=()=>(s=(s*48271)%2147483647)/2147483647;
  const node=(t,i)=>t+'-'+(i+1);
  for(let i=0;i<4;i++)for(let j=i+1;j<4;j++)rows.push([node('core',i),node('core',j),400,'fiber',(1+r()*3).toFixed(2)].join(','));
  for(let i=0;i<10;i++){rows.push([node('aggr',i),node('core',i%4),100,'fiber',(1+r()*4).toFixed(2)].join(','));rows.push([node('aggr',i),node('core',(i+1)%4),100,'fiber',(1+r()*4).toFixed(2)].join(','));}
  for(let i=0;i<30;i++){rows.push([node('edge',i),node('aggr',i%10),10,i%7?'fiber':'microwave',(2+r()*9).toFixed(2)].join(','));if(i%3===0)rows.push([node('edge',i),node('aggr',(i+3)%10),10,'copper',(2+r()*9).toFixed(2)].join(','));}
  return rows.join('\n');}},
 {name:'Network inventory links (CSV: several source fields → chains, roles, vendors, syslog severity)',file:'inventory-links.csv',make:()=>{
  // a small three-tier network: each row is one link seen from the local device, with the local interface,
  // device role, vendor, site, syslog severity and status: build chains host → interface → neighbour, or study the fields
  let s=11;const r=()=>(s=(s*48271)%2147483647)/2147483647,pick=a=>a[Math.floor(r()*a.length)];
  const sites=['osl','trd','bgo','svg'],region={osl:'east',trd:'mid',bgo:'west',svg:'west'},rows=['local_host,local_if,remote_host,medium,bandwidth_gbps,latency_ms,site,region,role,vendor,severity,status'];
  const dev=[];sites.forEach((st,k)=>{dev.push({h:st+'-cr1',st,role:'core',v:'Cisco IOS-XR'});for(let i=1;i<=3;i++)dev.push({h:`${st}-ds${i}`,st,role:'distribution',v:pick(['Juniper MX','Arista'])});for(let i=1;i<=6;i++)dev.push({h:`${st}-ac${i}`,st,role:'access',v:pick(['Arista','MikroTik','Cisco IOS'])});});
  const up=d=>dev.filter(x=>x.st===d.st&&x.role===(d.role==='access'?'distribution':'core'));
  const line=(d,ifc,u,med,bw)=>rows.push([d.h,ifc,u.h,med,bw,(med==='fiber'?.3+r()*2:2+r()*8).toFixed(2),d.st,region[d.st],d.role,d.v,pick([6,6,6,5,5,4,3,2]),pick(['up','up','up','up','up','degraded','down'])].join(','));
  for(const d of dev){if(d.role==='core'){for(const o of dev)if(o.role==='core'&&o.h>d.h)line(d,'Hu0/0/0/'+Math.floor(r()*8),o,'fiber',400);continue;}
   for(const u of up(d)){const cu=d.role==='access'&&r()<.25;line(d,(d.role==='access'?'Gi0/':'Te0/0/')+Math.floor(r()*24),u,cu?'copper':'fiber',cu?1:d.role==='access'?10:100);}}
  rows.push(['trd-ac4','Gi0/9','trd-ds2','copper',100,'7.10','trd','mid','access','MikroTik',3,'up'].join(','));
  return rows.join('\n');}},
 {name:'Petersen edge list (SNAP style, whitespace, # comments)',file:'petersen.txt',make:()=>{const g=abstract('Petersen');return'# Undirected graph: Petersen\n# Nodes: 10 Edges: 15\n# FromNodeId\tToNodeId\n'+g.edges.map(([a,b])=>a+'\t'+b).join('\n');}},
 {name:'Golomb graph (D3 / NetworkX node-link JSON)',file:'golomb.json',make:()=>{const g=exact('Golomb graph');return JSON.stringify({directed:false,multigraph:false,graph:{name:'Golomb'},nodes:g.vertices.map((v,i)=>({id:'g'+i,x:+v.x.toFixed(9),y:+v.y.toFixed(9),group:i<7?'hexagon':'triangle'})),links:g.edges.map(([a,b])=>({source:'g'+a,target:'g'+b,value:1}))},null,1);}},
 {name:'Moser spindle (Cytoscape elements JSON)',file:'moser.cyjs',make:()=>{const g=exact('Moser spindle');return JSON.stringify({elements:[...g.vertices.map((v,i)=>({group:'nodes',data:{id:'n'+i,label:'v'+i},position:{x:v.x,y:v.y}})),...g.edges.map(([a,b],k)=>({group:'edges',data:{id:'e'+k,source:'n'+a,target:'n'+b}}))]},null,1);}},
 {name:'de Grey Sa, exact coordinates (semicolon CSV) → unit-distance graph',file:'degrey-Sa.csv',make:()=>{const g=exact('de Grey Sa');return'label;x;y\n'+g.vertices.map((v,i)=>['s'+i,v.exact[0],v.exact[1]].join(';')).join('\n');}},
 {name:'de Grey W, float coordinates with decimal comma → unit-distance graph',file:'degrey-W.csv',make:()=>{const g=exact('de Grey W');return'punkt;x;y\n'+g.vertices.map((v,i)=>['p'+i,v.x.toFixed(12).replace('.',','),v.y.toFixed(12).replace('.',',')].join(';')).join('\n');}},
 {name:'Kneser K(6,2), labelled adjacency matrix (CSV)',file:'kneser62-matrix.csv',make:()=>{const g=abstract('Kneser K(6,2)'),n=g.n,M=Array.from({length:n},()=>new Array(n).fill(0));for(const[a,b]of g.edges)M[a][b]=M[b][a]=1;const L=[];for(let a=1;a<=6;a++)for(let b=a+1;b<=6;b++)L.push('{'+a+' '+b+'}');return','+L.join(',')+'\n'+M.map((r,i)=>L[i]+','+r.join(',')).join('\n');}},
 {name:'Heawood graph (GraphML with data keys)',file:'heawood.graphml',make:()=>{const g=abstract('Heawood');return'<?xml version="1.0" encoding="UTF-8"?>\n<graphml xmlns="http://graphml.graphdrawing.org/xmlns">\n <key id="d0" for="node" attr.name="part" attr.type="string"/>\n <key id="d1" for="edge" attr.name="weight" attr.type="double"/>\n <graph id="G" edgedefault="undirected">\n'+Array.from({length:g.n},(_,i)=>`  <node id="h${i}"><data key="d0">${i%2?'lines':'points'}</data></node>`).join('\n')+'\n'+g.edges.map(([a,b],k)=>`  <edge id="e${k}" source="h${a}" target="h${b}"><data key="d1">${(1+k%3)/2}</data></edge>`).join('\n')+'\n </graph>\n</graphml>';}},
 {name:'Grötzsch graph (GML)',file:'grotzsch.gml',make:()=>{const g=abstract('Grötzsch (Mycielski M4)');return'Creator "Unit Distance Field Explorer"\ngraph [\n  directed 0\n'+Array.from({length:g.n},(_,i)=>`  node [\n    id ${i}\n    label "m${i}"\n    graphics [ x ${Math.cos(i).toFixed(4)} y ${Math.sin(i).toFixed(4)} ]\n  ]`).join('\n')+'\n'+g.edges.map(([a,b])=>`  edge [\n    source ${a}\n    target ${b}\n  ]`).join('\n')+'\n]';}},
 {name:'Petersen adjacency map (JSON object of lists)',file:'petersen-adjacency.json',make:()=>{const g=abstract('Petersen'),L='abcdefghij',m={};for(let i=0;i<g.n;i++)m[L[i]]=[];for(const[a,b]of g.edges){m[L[a]].push(L[b]);}return JSON.stringify(m,null,1);}},
 {name:'Chvátal graph (NDJSON edge records)',file:'chvatal.ndjson',make:()=>abstract('Chvátal').edges.map(([a,b])=>JSON.stringify({from:a,to:b,kind:'edge'})).join('\n')},
 {name:'Fibre routes (GeoJSON lines and points)',file:'routes.geojson',make:()=>{const P=[[10.39,63.43],[10.75,59.91],[5.32,60.39],[5.73,58.97],[18.95,69.65],[14.4,67.28],[11.97,57.71],[18.07,59.33]],L=[[0,1],[1,2],[2,3],[3,1],[0,5],[5,4],[1,6],[6,7],[7,1],[0,7]];
  return JSON.stringify({type:'FeatureCollection',features:[...P.map((c,i)=>({type:'Feature',properties:{name:'site '+(i+1),tier:i<2?'core':'regional'},geometry:{type:'Point',coordinates:c}})),...L.map(([a,b],k)=>({type:'Feature',properties:{route:'r'+k,capacity:k%2?100:400},geometry:{type:'LineString',coordinates:[P[a],[(P[a][0]+P[b][0])/2+.3,(P[a][1]+P[b][1])/2],P[b]]}}))]},null,1);}},
 {name:'Clebsch graph (Pajek .net)',file:'clebsch.net',make:()=>{const g=abstract('Clebsch');return'*Vertices '+g.n+'\n'+Array.from({length:g.n},(_,i)=>`${i+1} "c${i}" ${(.5+.4*Math.cos(i*2*Math.PI/g.n)).toFixed(4)} ${(.5+.4*Math.sin(i*2*Math.PI/g.n)).toFixed(4)}`).join('\n')+'\n*Edges\n'+g.edges.map(([a,b])=>`${a+1} ${b+1}`).join('\n');}},
 {name:'Dodecahedron (Matrix Market coordinate)',file:'dodecahedron.mtx',make:()=>{const g=abstract('Dodecahedron');return'%%MatrixMarket matrix coordinate pattern symmetric\n% dodecahedral graph\n'+g.n+' '+g.n+' '+g.edges.length+'\n'+g.edges.map(([a,b])=>`${Math.max(a,b)+1} ${Math.min(a,b)+1}`).join('\n');}},
 {name:'Moser spindle, this page’s own JSON export (exact)',file:'moser-export.json',make:()=>{const g=exact('Moser spindle');return JSON.stringify({gens:[3,11],n:g.vertices.length,points:g.vertices.map(v=>v.exact),edges:g.edges});}}
];
return{list,get:name=>{const s=list.find(s=>s.name===name);return{file:s.file,text:s.make()};}};
})();
