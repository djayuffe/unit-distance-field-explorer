/* Generic graph ingest. Sniffs CSV/TSV/SSV/whitespace, JSON, NDJSON, GeoJSON, XML (GraphML, GEXF),
   GML, Pajek, Matrix Market and DIMACS; discovers record tables; profiles fields; guesses field roles;
   builds a graph (edge list, node + edge tables, adjacency lists, unit-distance points or matrix)
   with row filters and size reductions. Exact coordinates get their number field inferred. */
const Ingest=(()=>{
const LIMIT={vertices:60000,edges:600000,rows:4000000,columns:256,bytes:400e6};
const NULLS=new Set(['','na','n/a','nan','null','none','nil','undefined','#n/a']);
const NUM=/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/,NUMC=/^[+-]?\d+,\d+$/;
const EXACT=/^(?:[\s\d().+\-−*\/^√·×]|sqrt)+$/i,EXACTMARK=/√|sqrt|\d\s*\/\s*\(?\d/i;
const isExact=s=>typeof s==='string'&&EXACT.test(s)&&EXACTMARK.test(s);
const cell=(s,dc)=>{
 if(typeof s!=='string')return s===undefined?null:s;
 const t=s.trim();if(NULLS.has(t.toLowerCase()))return null;
 const u=t[0]==='−'?'-'+t.slice(1):t;if(NUM.test(u))return Number(u);if(dc&&NUMC.test(t))return Number(t.replace(',','.'));
 if(t==='true'||t==='TRUE'||t==='True')return true;if(t==='false'||t==='FALSE'||t==='False')return false;
 return t;
};
const mode=a=>{const m=new Map();let best=a[0],c=0;for(const x of a){const k=(m.get(x)||0)+1;m.set(x,k);if(k>c){c=k;best=x;}}return[best,c];};
const keyOf=v=>v===null||v===undefined?null:typeof v==='number'?String(v):Array.isArray(v)?v.join(','):String(v).trim()||null;
const num=v=>typeof v==='number'?v:typeof v==='string'&&NUMC.test(v.trim())?Number(v.trim().replace(',','.')):typeof v==='string'&&NUM.test(v.trim())?Number(v):NaN;

/* ── delimited text ── */
function quoted(l,d){
 const out=[];let f='',q=false,any=false;
 for(let i=0;i<l.length;i++){const c=l[i];
  if(q){if(c==='"'){if(l[i+1]==='"'){f+='"';i++;}else q=false;}else f+=c;}
  else if(c==='"'&&(f===''||d===' ')){q=true;any=true;}
  else if(d===' '?(c===' '||c==='\t'):c===d){if(d!==' '||f!==''||any)out.push(f);f='';any=false;}
  else f+=c;
 }
 if(d!==' '||f!==''||any)out.push(f);return out;
}
const fields=(l,d)=>l.indexOf('"')<0?(d===' '?l.trim().split(/\s+/):l.split(d)):quoted(l,d);
function sniff(lines){
 const ok=[];
 for(const d of['\t',';','|',',']){const c=lines.map(l=>fields(l,d).length),[m,k]=mode(c);if(m>1&&k/c.length>=.9)ok.push({d,m,agree:k/c.length});}
 if(ok.length)return ok.sort((a,b)=>b.agree-a.agree||['\t',';','|',','].indexOf(a.d)-['\t',';','|',','].indexOf(b.d))[0].d;
 const c=lines.map(l=>fields(l,' ').length),[m,k]=mode(c);return m>1&&k/c.length>=.8?' ':',';
}
const ROLEWORDS=/^(id|key|name|label|source|target|src|dst|from|to|x|y|lat|lon|lng|latitude|longitude|weight|value|group|type|node|nodes|edge|class|category|u|v|neighbors|neighbours|title|host|hostname|community|cost|length|capacity)$/i;
function delimited(text,opt){
 const all=text.split(/\r\n|\n|\r/),comments=[];let i=0;
 while(i<all.length&&(/^\s*(#|%|\/\/)/.test(all[i])||!all[i].trim())){if(all[i].trim())comments.push(all[i].trim());i++;}
 const sample=[];for(let j=i;j<all.length&&sample.length<40;j++)if(all[j].trim()&&!/^\s*(#|%)/.test(all[j]))sample.push(all[j]);
 if(!sample.length)throw Error('No data rows found');
 const d=opt.delimiter&&opt.delimiter!=='auto'?(opt.delimiter==='tab'?'\t':opt.delimiter==='space'?' ':opt.delimiter):sniff(sample);
 const raw=[];
 for(;i<all.length;i++){let l=all[i];if(!l.trim()||/^\s*(#|%)/.test(l)&&(d===' '||!l.includes(d)))continue;
  if(l.indexOf('"')>=0)while(((l.match(/"/g)||[]).length&1)&&i+1<all.length)l+='\n'+all[++i];
  raw.push(fields(l,d));if(raw.length>LIMIT.rows)throw Error('More than '+LIMIT.rows+' rows');}
 const body=raw.slice(1,40),first=raw[0];
 let dc=opt.decimalComma;
 if(dc===undefined||dc==='auto'){let c=0,t=0;for(const r of raw.slice(0,200))for(const v of r){if(NUMC.test(v.trim()))c++;else if(NUM.test(v.trim()))t++;}dc=d!==','&&c>0&&c>=t*.2;}
 let header=opt.header;
 if(header===undefined||header==='auto'){
  const kind=v=>{const x=cell(v,dc);return x===null?'null':typeof x==='number'?'num':isExact(x)?'num':'str';};
  const words=first.filter(v=>ROLEWORDS.test(v.trim().replace(/^["']|["']$/g,''))).length;
  const mismatch=first.some((v,c)=>kind(v)==='str'&&body.length&&body.filter(r=>r[c]!==undefined&&kind(r[c])==='num').length>=body.length*.8);
  header=words>0||mismatch||(first.every(v=>kind(v)==='str')&&body.length>0&&body.every(r=>r.some(v=>kind(v)==='num')));
 }else header=header===true||header==='yes';
 const width=Math.min(LIMIT.columns,Math.max(...raw.slice(0,2000).map(r=>r.length)));
 const names=[],seen=new Map();
 for(let c=0;c<width;c++){let n=(header&&first[c]!==undefined?first[c].trim():'')||'col'+(c+1);const k=seen.get(n)||0;seen.set(n,k+1);if(k)n+='_'+(k+1);names.push(n);}
 const rows=(header?raw.slice(1):raw).map(r=>{const o=new Array(width);for(let c=0;c<width;c++)o[c]=cell(r[c],dc);return o;});
 const table={path:'rows',columns:names,rows};
 // square numeric block → adjacency matrix candidate
 const lab=rows.length&&rows.every(r=>typeof r[0]==='string')?1:0,m=width-lab;
 if(rows.length>=3&&m===rows.length&&rows.every(r=>r.slice(lab).every(v=>typeof v==='number'))){
  let sym=0,bin=0,tot=0;for(let a=0;a<m;a++)for(let b=0;b<m;b++){const v=rows[a][b+lab];tot++;if(v===0||v===1)bin++;if(v===rows[b][a+lab])sym++;}
  if(bin===tot||sym===tot)table.matrix={labelColumn:lab,labels:lab?rows.map(r=>r[0]):header?names.slice(lab):null};
 }
 const dname={'\t':'tab',' ':'whitespace',',':'comma',';':'semicolon','|':'pipe'}[d];
 return{format:'Delimited text',detail:`${dname}-separated · header ${header?'yes':'no'}${dc?' · decimal comma':''}${comments.length?' · '+comments.length+' comment lines':''}`,options:{delimiter:dname==='whitespace'?'space':dname==='tab'?'tab':d,header,decimalComma:dc},tables:[table],notes:comments.slice(0,4)};
}

/* ── structured documents ── */
function xml(text){
 const root={},stack=[root],keys={};
 const decode=s=>s.replace(/&(lt|gt|amp|quot|apos|#\d+|#x[0-9a-f]+);/gi,(m,e)=>({lt:'<',gt:'>',amp:'&',quot:'"',apos:"'"})[e.toLowerCase()]??String.fromCodePoint(e[1]==='x'||e[1]==='X'?parseInt(e.slice(2),16):+e.slice(1)));
 const re=/<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[([\s\S]*?)\]\]>|<!DOCTYPE[\s\S]*?>|<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
 let m,count=0;
 while((m=re.exec(text))){
  const top=stack[stack.length-1];
  if(m[1]!==undefined){top['#text']=(top['#text']||'')+m[1];continue;}
  if(m[3]){
   if(m[2]){if(stack.length>1)stack.pop();continue;}
   const el={};for(const a of m[4].matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g))el['@'+a[1]]=decode(a[2]??a[3]);
   (top[m[3]]||(top[m[3]]=[])).push(el);if(!m[5])stack.push(el);
   if(m[3]==='key'||m[3]==='attribute'){const id=el['@id'],name=el['@attr.name']||el['@title']||el['@name'];if(id!==undefined&&name)keys[id]=name;}
   if(++count>LIMIT.rows*2)throw Error('XML too large');
   continue;
  }
  if(m[6]&&m[6].trim())top['#text']=(top['#text']||'')+decode(m[6].trim());
 }
 // <data key=..>v</data>, <attvalue for=.. value=../> → named fields
 const expand=o=>{
  for(const k of Object.keys(o)){const v=o[k];if(!Array.isArray(v))continue;
   const kv=v.length&&v.every(e=>e&&typeof e==='object'&&('@key'in e||'@for'in e)&&('#text'in e||'@value'in e)&&Object.keys(e).length<=3);
   if(kv){for(const e of v){const id=e['@key']??e['@for'];o[keys[id]||id]=cell(e['#text']??e['@value']);}delete o[k];continue;}
   for(const e of v)if(e&&typeof e==='object')expand(e);
   if(k==='attvalues'&&v.length===1&&v[0].attvalue===undefined){Object.assign(o,v[0]);delete o[k];}
  }
 };
 expand(root);return root;
}
function gml(text){
 const toks=text.match(/#[^\n]*|"[^"]*"|\[|\]|[^\s\[\]"]+/g)||[];let i=0;
 const obj=()=>{const o={};while(i<toks.length){const k=toks[i++];if(k[0]==='#')continue;if(k===']')return o;let v=toks[i++];if(v==='[')v=obj();else if(v&&v[0]==='"')v=v.slice(1,-1);else v=cell(v);
  if(k==='node'||k==='edge'||k in o){if(!Array.isArray(o[k]))o[k]=k in o?[o[k]]:[];o[k].push(v);}else o[k]=v;}return o;};
 return obj();
}
function pajek(text){
 const nodes=[],edges=[];let sec='',n=0;
 for(const line of text.split(/\r?\n/)){
  const l=line.trim();if(!l||l[0]==='%')continue;
  if(l[0]==='*'){const w=l.toLowerCase().split(/\s+/);sec=w[0].slice(1);if(sec==='vertices')n=+w[1]||0;continue;}
  const f=quoted(l,' ');
  if(sec==='vertices')nodes.push([cell(f[0]),f[1]??null,cell(f[2]),cell(f[3])]);
  else if(sec==='edges'||sec==='arcs')edges.push([cell(f[0]),cell(f[1]),f[2]!==undefined?cell(f[2]):null]);
  else if(sec==='edgeslist'||sec==='arcslist')for(const t of f.slice(1))edges.push([cell(f[0]),cell(t),null]);
 }
 const have=new Set(nodes.map(r=>String(r[0])));for(let v=1;v<=n;v++)if(!have.has(String(v)))nodes.push([v,null,null,null]);
 return{format:'Pajek',detail:`${nodes.length} vertices · ${edges.length} edges`,tables:[{path:'*vertices',columns:['id','label','x','y'],rows:nodes},{path:'*edges',columns:['source','target','weight'],rows:edges}]};
}
function mtx(text){
 const lines=text.split(/\r?\n/),head=lines[0].toLowerCase();
 if(!/coordinate/.test(head))throw Error('Only coordinate Matrix Market files are supported');
 let i=1;while(i<lines.length&&(/^\s*%/.test(lines[i])||!lines[i].trim()))i++;
 const[r]=lines[i++].trim().split(/\s+/).map(Number),rows=[];
 for(;i<lines.length;i++){const f=lines[i].trim().split(/\s+/);if(f.length>=2)rows.push([+f[0],+f[1],f[2]!==undefined?+f[2]:null]);}
 return{format:'Matrix Market',detail:`${r} × ${r} · ${rows.length} entries`,tables:[{path:'entries',columns:['source','target','weight'],rows},{path:'vertices',columns:['id'],rows:Array.from({length:r},(_,k)=>[k+1])}]};
}
function dimacs(text){
 const edges=[];let n=0;
 for(const l of text.split(/\r?\n/)){const f=l.trim().split(/\s+/);if(f[0]==='p')n=+f[2];else if(f[0]==='e')edges.push([+f[1],+f[2]]);}
 return{format:'DIMACS',detail:`${n} vertices · ${edges.length} edges`,tables:[{path:'e',columns:['source','target'],rows:edges},{path:'p',columns:['id'],rows:Array.from({length:n},(_,k)=>[k+1])}]};
}
function geojson(root){
 const pts=new Map(),segs=[],props=new Set();const k=c=>c[0]+' '+c[1];
 const point=(c,p)=>{const key=k(c);if(!pts.has(key)||p)pts.set(key,{id:key,x:c[0],y:c[1],...(p||pts.get(key)||{})});return key;};
 const line=(cs,p)=>{for(let i=0;i+1<cs.length;i++)segs.push({source:point(cs[i]),target:point(cs[i+1]),...p});};
 for(const f of root.features||[]){const g=f.geometry||{},p=f.properties||{};Object.keys(p).forEach(x=>props.add(x));
  if(g.type==='Point')point(g.coordinates,p);else if(g.type==='MultiPoint')g.coordinates.forEach(c=>point(c,p));
  else if(g.type==='LineString')line(g.coordinates,p);else if(g.type==='MultiLineString'||g.type==='Polygon')g.coordinates.forEach(c=>line(c,p));}
 const tables=[{path:'features (points)',records:[...pts.values()]}];if(segs.length)tables.push({path:'features (line segments)',records:segs});
 return tables;
}
function discover(root){
 const tables=[];
 const visit=(v,path,depth)=>{
  if(depth>7||tables.length>60||!v||typeof v!=='object')return;
  if(Array.isArray(v)){
   if(!v.length)return;
   const objs=v.filter(x=>x&&typeof x==='object'&&!Array.isArray(x)),tup=v.filter(x=>Array.isArray(x)&&x.every(p=>p===null||typeof p!=='object'));
   if(objs.length>=v.length*.8){tables.push({path:path||'$',records:objs});if(objs.length<=2)for(const o of objs.slice(0,2))for(const[k,c]of Object.entries(o))visit(c,path+'['+objs.indexOf(o)+'].'+k,depth+1);}
   else if(tup.length>=v.length*.8&&tup.length>0)tables.push({path:path||'$',records:tup.map(a=>Object.fromEntries(a.map((x,i)=>[String(i),x])))});
   return;
  }
  const e=Object.entries(v);
  if(Array.isArray(v.columns)&&Array.isArray(v.data)&&v.data.every(Array.isArray)){tables.push({path:(path||'$')+' (split)',records:v.data.map(r=>Object.fromEntries(v.columns.map((c,i)=>[c,r[i]])))});return;}
  const prim=x=>Array.isArray(x)&&x.every(p=>p===null||typeof p!=='object');
  if(e.length>=2&&e.every(([,x])=>prim(x))){
   const L=e[0][1].length;
   if(L>=2&&e.every(([,x])=>x.length===L)&&L>=e.length)tables.push({path:(path||'$')+' (columns)',records:Array.from({length:L},(_,i)=>Object.fromEntries(e.map(([k,x])=>[k,x[i]])))});
   else tables.push({path:(path||'$')+' (adjacency map)',records:e.map(([k,x])=>({key:k,neighbors:x}))});
   return;
  }
  if(e.length>=3&&e.every(([,x])=>x&&typeof x==='object'&&!Array.isArray(x)))tables.push({path:(path||'$')+' (keyed)',records:e.map(([k,x])=>({key:k,...x}))});
  for(const[k,x]of e)visit(x,path?path+'.'+k:k,depth+1);
 };
 visit(root,'',0);return tables;
}
const COORDS=new Set(['pos','position','coord','coords','coordinates','xy','loc','location','point','center','centre','p','xyz','latlng','lonlat']);
function flatten(rec,prefix,out,depth){
 for(const k in rec){
  const v=rec[k],p=prefix?prefix+'.'+k:k;
  if(v===null||typeof v!=='object'){out[p]=v;continue;}
  if(Array.isArray(v)){
   if(v.every(x=>x===null||typeof x!=='object')){
    if(v.length>=2&&v.length<=3&&v.every(x=>typeof x==='number'||isExact(x)))v.forEach((x,i)=>out[p+'['+i+']']=x);
    if(!(v.length<=3&&COORDS.has(norm(k))))out[p]=v;
   }
   else if(v.length===1&&v[0]&&typeof v[0]==='object'&&!Array.isArray(v[0])){
    const o=v[0],ks=Object.keys(o);if(ks.length===1&&ks[0]==='#text')out[p]=o['#text'];else if(depth<5)flatten(o,p,out,depth+1);
   }else out[p]='['+v.length+' items]';
  }else if(depth<5){const ks=Object.keys(v);if(ks.length===1&&ks[0]==='#text')out[p]=v['#text'];else flatten(v,p,out,depth+1);}
 }
 return out;
}
function tabulate(t){
 const flat=[],order=new Map();
 for(const r of t.records){const o=flatten(r,'',{},0);flat.push(o);for(const k in o)if(!order.has(k)&&order.size<LIMIT.columns)order.set(k,order.size);}
 const columns=[...order.keys()];
 return{path:t.path,columns,rows:flat.map(o=>columns.map(c=>{const v=o[c];return typeof v==='string'?cell(v):v===undefined?null:v;}))};
}
function structured(text,name){
 let root;
 try{root=JSON.parse(text);}catch(e){
  const lines=text.split(/\r?\n/).filter(l=>l.trim());const recs=[];let bad=0;
  for(const l of lines){try{recs.push(JSON.parse(l));}catch{bad++;}}
  if(!recs.length||bad>lines.length*.1)throw Error('JSON parse error: '+e.message);
  root=recs;return{format:'NDJSON',detail:recs.length+' records'+(bad?' · '+bad+' bad lines skipped':''),root};
 }
 return{format:root&&root.type==='FeatureCollection'?'GeoJSON':'JSON',detail:'',root};
}

/* ── entry: text → tables with profiles and guesses ── */
function parse(text,name='',opt={}){
 if(text.length>LIMIT.bytes)throw Error('File larger than '+LIMIT.bytes/1e6+' MB');
 text=text.replace(/^﻿/,'');
 const ext=(name.match(/\.([a-z0-9]+)$/i)||[])[1]?.toLowerCase()||'',head=text.slice(0,4000).trimStart();
 let out;
 if(opt.format==='delimited')out=delimited(text,opt);
 else if(ext==='graphml'||ext==='gexf'||ext==='xml'||head[0]==='<'){const r=xml(text);out={format:/<graphml/i.test(head)?'GraphML':/<gexf/i.test(head)?'GEXF':'XML',root:r};}
 else if(ext==='gml'||/^(?:(?:#[^\n]*|creator\s+"[^"]*"|version\s+\S+)\s*)*graph\s*\[/i.test(head))out={format:'GML',root:gml(text)};
 else if(ext==='net'||ext==='paj'||/^\*vertices/im.test(head))out=pajek(text);
 else if(ext==='mtx'||/^%%matrixmarket/i.test(head))out=mtx(text);
 else if(ext==='col'||ext==='dimacs'||/^(?:c[^\n]*\n)*p\s+(edge|col)\s/i.test(head))out=dimacs(text);
 else if(['json','geojson','ndjson','jsonl','cyjs'].includes(ext)||head[0]==='{'||head[0]==='[')out=structured(text,name);
 else out=delimited(text,opt);
 if(out.root!==undefined){
  const raw=out.root&&out.root.type==='FeatureCollection'?geojson(out.root):discover(out.root);
  if(!raw.length)throw Error('No arrays of records found in this '+out.format+' document');
  out.tables=raw.map(tabulate).filter(t=>t.columns.length);delete out.root;
  if(out.tables.some(t=>t.rows.length>1))out.tables=out.tables.filter(t=>t.rows.length>1);
  out.detail=(out.detail?out.detail+' · ':'')+out.tables.length+' table'+(out.tables.length>1?'s':'');
 }
 out.tables.forEach((t,i)=>{t.index=i;t.profile=profile(t);});
 out.guess=guess(out.tables);
 return out;
}
function profile(t){
 return t.columns.map((name,c)=>{
  let filled=0,nums=0,ints=0,exact=0,bools=0,lists=0,min=Infinity,max=-Infinity,capped=false;const distinct=new Set(),samples=[];
  for(const r of t.rows){const v=r[c];if(v===null||v===undefined)continue;filled++;
   if(typeof v==='number'){nums++;if(Number.isInteger(v))ints++;if(v<min)min=v;if(v>max)max=v;}
   else if(typeof v==='boolean')bools++;else if(Array.isArray(v))lists++;else if(isExact(v))exact++;
   if(!capped){const k=Array.isArray(v)?'['+v.slice(0,4).join(', ')+(v.length>4?', …':'')+']':String(v);distinct.add(k);if(distinct.size>=100000)capped=true;if(samples.length<4&&!samples.includes(k))samples.push(k.slice(0,48));}}
  const type=!filled?'empty':lists>=filled*.5?'list':exact&&exact+nums===filled?'exact':nums===filled?(ints===nums?'int':'float'):bools===filled?'bool':'string';
  return{name,type,filled,distinct:distinct.size,capped,min:nums?min:null,max:nums?max:null,samples};
 });
}

/* ── role guessing ── */
const norm=s=>String(s).replace(/\[\d+\]$/,'').split('.').pop().toLowerCase().replace(/^[@#]/,'').replace(/^[a-z]+:/,'').replace(/[^a-z0-9]/g,'');
const at=s=>{const m=String(s).match(/\[(\d+)\]$/);return m?+m[1]:-1;};
const W=a=>new Set(a);
const NAMES={
 source:W(['source','src','from','start','origin','node1','n1','nodea','sourceid','fromid','sourcenode','srcnode','fromnode','sourcekey','local','localdevice','localhost','sourcehost','srcip','sourceip','fromnodeid','u','a','i','v1']),
 target:W(['target','tgt','dst','dest','destination','to','end','node2','n2','nodeb','targetid','toid','targetnode','dstnode','tonode','targetkey','remote','remotedevice','remotehost','targethost','dstip','destip','tonodeid','v','b','j','v2']),
 id:W(['id','key','nodeid','node','vertex','vertexid','index','idx','uid','oid','fid','identifier','nodekey','vid']),
 x:W(['x','posx','px','cx','lon','lng','long','longitude','easting','east','xcoord','xpos','x0','coordx','positionx','xcoordinate']),
 y:W(['y','posy','py','cy','lat','latitude','northing','north','ycoord','ypos','y0','coordy','positiony','ycoordinate']),
 neighbors:W(['neighbors','neighbours','adj','adjacency','adjacent','links','edges','targets','peers','connections','connectedto','out','children','nbrs']),
 weight:W(['weight','w','value','cost','length','capacity','bandwidth','distance','strength','count','bw','speed','metric','rate','bandwidthgbps','gbps','mbps','latency','delay']),
 label:W(['label','name','title','hostname','host','caption','displayname','text','description','desc','sysname','devicename']),
 group:W(['group','type','class','category','community','cluster','kind','role','color','colour','vendor','site','module','layer','partition','region','pop','area','status','medium','zone'])
};
function fits(role,f){
 if(f.type==='empty')return false;
 if(role==='x'||role==='y')return f.type==='int'||f.type==='float'||f.type==='exact';
 if(role==='weight')return f.type==='int'||f.type==='float';
 if(role==='neighbors')return f.type==='list'||f.type==='string';
 if(role==='group')return f.distinct<=64||f.distinct<=f.filled*.05;
 if(role==='source'||role==='target')return f.type!=='list'&&f.type!=='float'&&f.type!=='exact';
 return f.type!=='list';
}
function guessRoles(t){
 const roles={},used=new Set(),P=t.profile;
 const put=(f,r)=>{if(!used.has(r)&&!roles[f.name]){roles[f.name]=r;used.add(r);return true;}return false;};
 for(const f of P){const i=at(f.name);if(i>=0&&i<2&&COORDS.has(norm(f.name))&&fits('x',f))put(f,i?'y':'x');}
 for(const role of['source','target','id','x','y','neighbors','weight','label','group'])
  for(const f of P)if(!roles[f.name]&&NAMES[role].has(norm(f.name))&&fits(role,f)&&put(f,role))break;
 const s=P.find(f=>roles[f.name]==='source'),tg=P.find(f=>roles[f.name]==='target');
 if(s&&!tg||!s&&tg){delete roles[(s||tg).name];used.delete(s?'source':'target');}
 if(!used.has('source')&&!used.has('x')&&!used.has('neighbors')&&P.length>=2){
  const[a,b]=P;
  if(fits('x',a)&&fits('y',b)&&(a.type!=='int'||b.type!=='int')){roles[a.name]='x';roles[b.name]='y';used.add('x');used.add('y');}
  else if(fits('source',a)&&fits('source',b)&&a.type===b.type&&!used.has('id')){roles[a.name]='source';roles[b.name]='target';used.add('source');used.add('target');
   const w=P[2];if(w&&!roles[w.name]&&(w.type==='float'||w.type==='int')){roles[w.name]='weight';used.add('weight');}}
 }
 if(!used.has('id')&&!used.has('source')){const l=P.find(f=>roles[f.name]==='label'&&f.distinct===f.filled&&f.filled===t.rows.length);if(l)roles[l.name]='id';}
 return roles;
}
function guess(tables){
 const roles=tables.map(guessRoles),has=(i,r)=>Object.values(roles[i]).includes(r),by=f=>tables.map((t,i)=>i).filter(f).sort((a,b)=>tables[b].rows.length-tables[a].rows.length);
 let mode,edgeTable=-1,nodeTable=-1;
 const E=by(i=>has(i,'source')&&has(i,'target'));
 if(E.length){
  mode='edges';edgeTable=E[0];
  const N=by(i=>i!==edgeTable&&(has(i,'id')||has(i,'x'))).sort((a,b)=>(/node|vert|point/i.test(tables[b].path)?1:0)-(/node|vert|point/i.test(tables[a].path)?1:0));
  nodeTable=N.length?N[0]:has(edgeTable,'id')&&tables[edgeTable].rows.some(r=>{const R=roles[edgeTable],c=tables[edgeTable].columns,si=c.findIndex(k=>R[k]==='source');return r[si]===null;})?edgeTable:-1;
 }else{
  const A=by(i=>has(i,'neighbors')),M=tables.findIndex(t=>t.matrix),P=by(i=>has(i,'x')&&has(i,'y'));
  if(A.length){mode='adjacency';edgeTable=A[0];}
  else if(M>=0){mode='matrix';edgeTable=M;}
  else if(P.length){mode='points';edgeTable=P[0];}
  else{mode='edges';edgeTable=by(()=>true)[0];}
 }
 return{mode,edgeTable,nodeTable,roles};
}

/* ── exact number field from coordinate strings ── */
function inferField(values){
 const rad=new Set();
 for(const s of values)if(typeof s==='string')for(const m of s.matchAll(/(?:√|sqrt)\s*\(?\s*(\d+)/gi)){const r=FieldCore.sqfree(+m[1])[1];if(r>1)rad.add(r);}
 const factor=r=>{const p=[];for(let q=2;q*q<=r;q++)if(r%q===0){p.push(q);r/=q;}if(r>1)p.push(r);return new Set(p);};
 const basis=[],gens=[];
 for(const r of[...rad].sort((a,b)=>a-b)){
  let v=factor(r);
  for(;;){if(!v.size)break;const top=Math.max(...v),b=basis.find(b=>b.pivot===top);if(!b)break;const w=new Set(v);for(const p of b.vec)w.has(p)?w.delete(p):w.add(p);v=w;}
  if(v.size){basis.push({pivot:Math.max(...v),vec:v});gens.push(r);}
 }
 if(gens.length>5)throw Error('Coordinates need '+gens.length+' independent square roots ('+gens.join(', ')+'); at most 5 are supported');
 if(gens.some(g=>g>9999))throw Error('Square root of '+gens.find(g=>g>9999)+' exceeds the supported range (≤ 9999)');
 return gens;
}

/* ── filter expressions: field op value [and|or ...] ── */
function compileFilter(expr,columns){
 if(!expr||!expr.trim())return null;
 const find=name=>{let i=columns.indexOf(name);if(i<0)i=columns.findIndex(c=>c.toLowerCase()===name.toLowerCase());if(i<0)i=columns.findIndex(c=>norm(c)===norm(name));if(i<0)throw Error('Filter: unknown field "'+name+'"');return i;};
 const clause=s=>{
  const m=s.trim().match(/^(.+?)\s*(==|!=|<>|<=|>=|=|<|>|!~|~|\bcontains\b|\bin\b|\bexists\b|\bempty\b)\s*(.*)$/i);if(!m)throw Error('Filter: cannot read "'+s.trim()+'"');
  if(/^[=<>!~]/.test(m[3].trim()))throw Error('Filter: cannot read "'+s.trim()+'"');
  const c=find(m[1].trim().replace(/^["'`]|["'`]$/g,'')),op=m[2].toLowerCase(),raw=m[3].trim(),str=raw.replace(/^["']|["']$/g,''),n=num(str);
  if(op==='exists')return r=>r[c]!==null&&r[c]!==undefined;if(op==='empty')return r=>r[c]===null||r[c]===undefined;
  if(op==='in'){const set=new Set(str.split(',').map(x=>x.trim().replace(/^["']|["']$/g,'')));return r=>set.has(keyOf(r[c]));}
  if(op==='~'||op==='contains'||op==='!~'){let re;try{re=new RegExp(str,'i');}catch{re=new RegExp(str.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'i');}return op==='!~'?r=>!re.test(String(r[c]??'')):r=>re.test(String(r[c]??''));}
  return r=>{const v=r[c];if(v===null||v===undefined)return op==='!='||op==='<>';const x=num(v);const numeric=!Number.isNaN(x)&&!Number.isNaN(n);
   const a=numeric?x:String(v),b=numeric?n:str;
   switch(op){case'=':case'==':return a===b;case'!=':case'<>':return a!==b;case'<':return a<b;case'<=':return a<=b;case'>':return a>b;case'>=':return a>=b;}return false;};
 };
 const ors=expr.split(/\s+(?:or)\s+|\s*\|\|\s*/i).map(o=>o.split(/\s+(?:and)\s+|\s*&&\s*/i).map(clause));
 return r=>ors.some(a=>a.every(f=>f(r)));
}

/* ── graph helpers ── */
const sketch=(n,adj,dim=32)=>{ // Johnson–Lindenstrauss sketch of adjacency rows: similar neighbourhoods → similar features
 const sign=(v,d)=>{let h=(v*2654435761^d*40503)>>>0;h^=h>>>15;h=Math.imul(h,2246822519)>>>0;h^=h>>>13;return h&1?1:-1;};
 const out=new Array(n);
 for(let v=0;v<n;v++){const f=new Float64Array(dim),a=adj[v],s=1/Math.sqrt(a.length||1);for(const u of a)for(let d=0;d<dim;d++)f[d]+=sign(u,d)*s;out[v]=f;}
 return out;
};
const spiral=n=>Array.from({length:n},(_,i)=>{const r=Math.sqrt((i+.5)/Math.max(1,n)),a=i*2.399963;return[r*Math.cos(a),r*Math.sin(a)];});
function fromEdges(n,edges,extra){
 const adj=Engine.adjacency(n,edges),f=sketch(n,adj),pos=spiral(n);
 return{vertices:Array.from({length:n},(_,i)=>({x:pos[i][0],y:pos[i][1],label:'v'+i,fieldVec:f[i],...(extra?extra(i):{})})),edges};
}
/* reductions: minimum degree core, largest component, then a BFS sample from the highest-degree vertex */
function reduce(n,edges,opt,log){
 const adj=Engine.adjacency(n,edges),alive=new Uint8Array(n).fill(1);let left=n;
 if(opt.kcore>1){
  const deg=adj.map(a=>a.length),q=[];for(let v=0;v<n;v++)if(deg[v]<opt.kcore)q.push(v);
  while(q.length){const v=q.pop();if(!alive[v])continue;alive[v]=0;left--;for(const u of adj[v])if(alive[u]&&--deg[u]<opt.kcore)q.push(u);}
  log.push(`${opt.kcore}-core: ${left} of ${n} vertices kept`);
 }
 if(opt.largest&&left){
  const comp=new Int32Array(n).fill(-1);let best=-1,size=0,k=0;
  for(let s=0;s<n;s++){if(!alive[s]||comp[s]>=0)continue;const q=[s];comp[s]=k;for(let z=0;z<q.length;z++)for(const u of adj[q[z]])if(alive[u]&&comp[u]<0){comp[u]=k;q.push(u);}if(q.length>size){size=q.length;best=k;}k++;}
  for(let v=0;v<n;v++)if(alive[v]&&comp[v]!==best){alive[v]=0;left--;}
  log.push(`largest of ${k} components: ${left} vertices`);
 }
 let m=0;for(const[a,b]of edges)if(alive[a]&&alive[b])m++;
 const cap=Math.min(opt.cap||LIMIT.vertices,LIMIT.vertices);
 if(left>cap||m>LIMIT.edges){
  const take=new Uint8Array(n);let count=0,em=0;
  const order=[...Array(n).keys()].filter(v=>alive[v]).sort((a,b)=>adj[b].length-adj[a].length);
  outer:for(const s of order){if(take[s])continue;const q=[s];take[s]=1;count++;
   for(let z=0;z<q.length;z++)for(const u of adj[q[z]]){if(!alive[u]||take[u])continue;let add=0;for(const w of adj[u])if(take[w])add++;if(count>=cap||em+add>LIMIT.edges)break outer;take[u]=1;count++;em+=add;q.push(u);}}
  for(let v=0;v<n;v++)alive[v]=take[v];
  log.push(`size limit (${cap} vertices, ${LIMIT.edges} edges): breadth-first sample of ${count} vertices from the highest-degree vertex`);
  left=count;
 }
 if(left===n)return{map:null,keep:null};
 const map=new Int32Array(n).fill(-1),keep=[];for(let v=0;v<n;v++)if(alive[v]){map[v]=keep.length;keep.push(v);}
 return{map,keep};
}
function unitEdges(xs,ys,L,tol){
 const n=xs.length,cell=L*(1+tol),grid=new Map(),out=[],K=1048576;
 for(let i=0;i<n;i++){
  const gx=Math.floor(xs[i]/cell),gy=Math.floor(ys[i]/cell);
  for(let a=gx-1;a<=gx+1;a++)for(let b=gy-1;b<=gy+1;b++){const list=grid.get((a+K)*2*K+(b+K));if(list)for(const j of list){const d=Math.hypot(xs[i]-xs[j],ys[i]-ys[j]);if(Math.abs(d-L)<=tol*L)out.push([j,i]);}}
  const k=(gx+K)*2*K+(gy+K);let l=grid.get(k);if(!l)grid.set(k,l=[]);l.push(i);
  if(out.length>LIMIT.edges*2)throw Error('More than '+LIMIT.edges*2+' unit pairs: lower the tolerance');
 }
 return out;
}
function estimateUnit(xs,ys){ // the repeated distance whose pairs best connect a compact patch (else median nearest neighbour)
 const n=xs.length;if(n<2)return{L:1,how:'default'};
 const sx=[...xs].sort((a,b)=>a-b),sy=[...ys].sort((a,b)=>a-b),cx=sx[n>>1],cy=sy[n>>1];
 const S=Math.min(n,1200),idx=[...Array(n).keys()].map(i=>[(xs[i]-cx)**2+(ys[i]-cy)**2,i]).sort((a,b)=>a[0]-b[0]).slice(0,S).map(p=>p[1]);
 const counts=new Map(),nn=[],D=(a,b)=>Math.hypot(xs[idx[a]]-xs[idx[b]],ys[idx[a]]-ys[idx[b]]);
 for(let a=0;a<S;a++){let best=Infinity;for(let b=0;b<S;b++){if(a===b)continue;const d=D(a,b);if(d<=0)continue;if(d<best)best=d;if(b>a){const k=Math.round(d*1e6);counts.set(k,(counts.get(k)||0)+1);}}if(best<Infinity)nn.push(best);}
 const rep=[...counts].filter(e=>e[1]>=Math.max(3,S*.01)),top=[...new Map([...rep.sort((a,b)=>b[1]-a[1]).slice(0,12),...rep.sort((a,b)=>a[0]-b[0]).slice(0,12)])];
 if(top.length&&maxOf(top.map(e=>e[1]))>=Math.max(3,S*.02)){
  const want=new Map(top.map(([k])=>[k,[]]));
  for(let a=0;a<S;a++)for(let b=a+1;b<S;b++){const k=Math.round(D(a,b)*1e6),l=want.get(k);if(l)l.push(a,b);}
  let best=null;const all=[];
  for(const[k,pairs]of want){const p=Int32Array.from({length:S},(_,i)=>i),f=x=>{while(p[x]!==x)x=p[x]=p[p[x]];return x;};let comps=S;
   for(let i=0;i<pairs.length;i+=2){const a=f(pairs[i]),b=f(pairs[i+1]);if(a!==b){p[a]=b;comps--;}}
   const score=pairs.length/2/comps/k;all.push([score,k,pairs.length/2]);if(!best||score>best.score*1.0001||(score>best.score*.9999&&k<best.k))best={k,score,c:pairs.length/2,comps};}
  const alt=all.filter(a=>a[1]!==best.k).sort((a,b)=>b[0]-a[0]).slice(0,4).map(a=>+(a[1]/1e6).toPrecision(8)+' ('+a[2]+' pairs)').join(', ');
  return{L:best.k/1e6,how:`short repeated distance that best connects a ${S}-point patch (${best.c} pairs, ${best.comps} component${best.comps>1?'s':''}); other candidates: ${alt}`};
 }
 nn.sort((a,b)=>a-b);return{L:nn[nn.length>>1]||1,how:'median nearest-neighbour distance'};
}
/* ── build ── */
function build(parsed,spec,progress){
 const say=m=>progress&&progress(m),log=[],warn=[],T=parsed.tables,R=spec.roles;
 const colOf=(ti,role)=>ti<0?-1:T[ti].columns.findIndex(c=>R[ti][c]===role);
 const t=T[spec.edgeTable];if(!t)throw Error('Choose a table');
 const filt=compileFilter(spec.filter,t.columns);
 const rowOk=r=>!filt||filt(r);
 let ids=new Map(),nodeRow=[],nodeTab=-1,edges=[],gens=null,exactPts=null,chained=false,roll=null;const chainMeta=new Map();
 const vid=k=>{let i=ids.get(k);if(i===undefined){i=ids.size;ids.set(k,i);nodeRow.push(-1);}return i;};
 const seen=new Set();let self=0,dup=0,missing=0,filtered=0;const bad=[];
 const link=(a,b)=>{if(a===b){self++;return;}const k=a<b?a*67108864+b:b*67108864+a;if(seen.has(k)){dup++;return;}seen.add(k);edges.push(a<b?[a,b]:[b,a]);};
 const nodes=ti=>{ // node table defines vertex order and attributes
  nodeTab=ti;const N=T[ti],idc=colOf(ti,'id'),sc=ti===spec.edgeTable?colOf(ti,'source'):-1,nf=ti===spec.edgeTable?filt:compileFilter(spec.nodeFilter,N.columns);
  N.rows.forEach((r,k)=>{if(sc>=0&&r[sc]!==null)return;if(nf&&!nf(r))return;const key=idc>=0?keyOf(r[idc]):String(k);if(key===null)return;const i=vid(key);nodeRow[i]=k;});
  log.push(`${ids.size} vertices from table “${N.path}”${idc<0?' (row number is the id)':''}`);
 };
 if(spec.mode==='edges'||spec.mode==='adjacency'){
  if(spec.nodeTable>=0&&!(spec.mode==='edges'&&isChained(spec,T)))nodes(spec.nodeTable);
  const before=ids.size;
  const colsOf=role=>t.columns.map((c,i)=>R[spec.edgeTable][c]===role?i:-1).filter(i=>i>=0),SC=colsOf('source'),TC=colsOf('target');
  chained=spec.mode==='edges'&&(SC.length>1||TC.length>1||spec.idMode==='field-value'||spec.idMode==='role-field-value');
  if(chained){
   /* multi-field chains: every row becomes a path src₁ → src₂ → … → dst₁ → … through the non-empty values of the chosen
      fields (multi-hop), or one edge from the first source value to the first target value (single-hop) */
   if(!SC.length||!TC.length)throw Error('Mark at least one source field and one target field');
   const idm=spec.idMode==='value'||spec.idMode==='role-field-value'?spec.idMode:'field-value',multi=spec.chain!=='single',maxL=Math.max(2,Math.min(32,+spec.maxChain||10));
   const nid=(ro,f,v)=>idm==='value'?v:idm==='field-value'?f+'='+v:ro+':'+f+'='+v;let rowsUsed=0,lenSum=0;
   if(spec.nodeTable>=0)warn.push('the vertex table is not used with multi-field chains (vertices are field values)');
   t.rows.forEach((r,k)=>{
    if(!rowOk(r)){filtered++;return;}
    const pcs=[];for(const c of SC){const v=keyOf(r[c]);if(v!==null)pcs.push(['src',c,v]);}const ns=pcs.length;for(const c of TC){const v=keyOf(r[c]);if(v!==null)pcs.push(['dst',c,v]);}
    if(!ns||pcs.length===ns){missing++;if(bad.length<5)bad.push(k+1);return;}
    const chain=multi?pcs.slice(0,maxL):[pcs[0],pcs[ns]];if(chain.length<2){missing++;return;}
    let prev=-1;for(const[ro,c,v]of chain){const f=t.columns[c],i=vid(nid(ro,f,v));let m=chainMeta.get(i);if(!m){m={field:f,role:ro,value:v,rows:0};chainMeta.set(i,m);}m.rows++;if(prev>=0)link(prev,i);prev=i;}
    rowsUsed++;lenSum+=chain.length;
    if(edges.length>LIMIT.edges*4)throw Error('More than '+LIMIT.edges*4+' edges before reduction: add a filter or lower the maximum chain length');
   });
   log.push(`${rowsUsed} rows → ${multi?'chains':'edges'} through ${SC.map(c=>t.columns[c]).join(', ')} → ${TC.map(c=>t.columns[c]).join(', ')}${multi?`, average length ${(lenSum/Math.max(1,rowsUsed)).toFixed(2)} (at most ${maxL})`:''}; vertex ids are ${idm==='value'?'the values':idm==='field-value'?'field=value':'role:field=value'}`);
  }else if(spec.mode==='edges'){
   const sc=colOf(spec.edgeTable,'source'),tc=colOf(spec.edgeTable,'target');
   if(sc<0||tc<0)throw Error('Mark one field as source and one as target');
   if(spec.nodeTable<0){ // integer ids: keep numeric order so vertex i is id i
    const ks=new Set();let numeric=true;for(const r of t.rows){for(const v of[r[sc],r[tc]]){if(v===null)continue;if(typeof v!=='number'||!Number.isInteger(v)){numeric=false;break;}ks.add(v);}if(!numeric)break;}
    if(numeric)[...ks].sort((a,b)=>a-b).forEach(v=>vid(String(v)));
   }
   if(spec.nodeTable<0&&spec.rollup!=='off'){ // fields of the rows, rolled up onto their endpoints below
    const P=T[spec.edgeTable].profile,R0=spec.roles[spec.edgeTable]||{};
    roll={t,cols:t.columns.map((c,i)=>i).filter(i=>i!==sc&&i!==tc&&!['source','target','id','label'].includes(R0[t.columns[i]])&&P[i]&&P[i].filled>0&&!['empty','list','exact'].includes(P[i].type)&&(P[i].type!=='string'||P[i].distinct<=Math.min(64,Math.max(8,.5*Math.max(P[sc].distinct,P[tc].distinct)))&&(P[i].filled<40||P[i].distinct<=P[i].filled*.5))).slice(0,12),src:[],tgt:[]};
    if(!roll.cols.length)roll=null;}
   t.rows.forEach((r,k)=>{
    if(spec.nodeTable===spec.edgeTable&&r[sc]===null&&r[tc]===null)return;
    if(!rowOk(r)){filtered++;return;}
    const a=keyOf(r[sc]),b=keyOf(r[tc]);if(a===null||b===null){missing++;if(bad.length<5)bad.push(k+1);return;}
    const ia=vid(a),ib=vid(b);link(ia,ib);
    if(roll){(roll.src[ia]||(roll.src[ia]=[])).push(k);(roll.tgt[ib]||(roll.tgt[ib]=[])).push(k);}
    if(edges.length>LIMIT.edges*4)throw Error('More than '+LIMIT.edges*4+' edges before reduction: add a filter');
   });
  }else{
   const ic=colOf(spec.edgeTable,'id'),nc=colOf(spec.edgeTable,'neighbors');if(nc<0)throw Error('Mark the field holding neighbour lists');
   const rows=[];t.rows.forEach((r,k)=>rowOk(r)?rows.push(k):filtered++);
   if(spec.nodeTable<0){nodeTab=spec.edgeTable;rows.forEach(k=>{const key=ic>=0?keyOf(t.rows[k][ic]):String(k);if(key!==null){const i=vid(key);if(nodeRow[i]<0)nodeRow[i]=k;}});}
   rows.forEach(k=>{const r=t.rows[k],key=ic>=0?keyOf(r[ic]):String(k);if(key===null){missing++;return;}const a=vid(key);let L=r[nc];
    if(typeof L==='string')L=L.split(/[;,|\s]+/).filter(Boolean);else if(L!==null&&!Array.isArray(L))L=[L];
    for(const x of L||[]){const b=keyOf(typeof x==='string'?cell(x):x);if(b!==null)link(a,vid(b));}});
  }
  if(spec.nodeTable>=0&&ids.size>before)warn.push(`${ids.size-before} endpoints not in the node table were added as vertices`);
 }else if(spec.mode==='matrix'){
  const M=t.matrix||{labelColumn:typeof t.rows[0]?.[0]==='string'?1:0},lab=M.labelColumn,n=t.rows.length,th=+spec.threshold||0;
  if(t.columns.length-lab!==n)throw Error('Matrix must be square: '+n+' rows, '+(t.columns.length-lab)+' value columns');
  for(let i=0;i<n;i++){let key=(lab?keyOf(t.rows[i][0]):M.labels?keyOf(M.labels[i]):null)??String(i+1);if(ids.has(key))key+='#'+(i+1);vid(key);nodeRow[i]=i;}
  nodeTab=spec.edgeTable;
  for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){const a=num(t.rows[i][j+lab]),b=num(t.rows[j][i+lab]);if(Math.abs(a||0)>th||Math.abs(b||0)>th)link(i,j);}
  log.push(`${n} × ${n} matrix, entries with |a| > ${th} are edges`);
 }else if(spec.mode==='points'){
  const xc=colOf(spec.edgeTable,'x'),yc=colOf(spec.edgeTable,'y');if(xc<0||yc<0)throw Error('Mark the x and y fields');
  nodeTab=spec.edgeTable;
  const rows=[];t.rows.forEach((r,k)=>{if(!rowOk(r)){filtered++;return;}if(r[xc]===null||r[yc]===null){missing++;return;}rows.push(k);});
  const exact=spec.exact!=='off'&&(T[spec.edgeTable].profile[xc].type==='exact'||T[spec.edgeTable].profile[yc].type==='exact'||spec.exact==='on');
  if(exact){
   gens=inferField(rows.flatMap(k=>[t.rows[k][xc],t.rows[k][yc]]).concat([String(spec.unit||'')]));
   const F=FieldCore.create(gens),pts=[],keyset=new Map();let fail=0,first='';
   const unit=spec.unit&&spec.unit!=='auto'?F.parse(String(spec.unit)):F.rat(1);if(F.isZero(unit))throw Error('Unit length must be non-zero');
   say('parsing '+rows.length+' exact points over ℚ('+gens.map(g=>'√'+g).join(', ')+')');
   for(const k of rows){try{const x=F.div(F.parse(String(t.rows[k][xc])),unit),y=F.div(F.parse(String(t.rows[k][yc])),unit),key=F.key(x)+'|'+F.key(y);if(keyset.has(key)){dup++;continue;}keyset.set(key,1);pts.push({x,y,row:k});}catch(e){fail++;if(!first)first=`row ${k+1}: ${e.message}`;}}
   if(fail)warn.push(`${fail} rows could not be parsed exactly (${first})`);
   if(pts.length>LIMIT.vertices)throw Error(pts.length+' points: more than '+LIMIT.vertices+'; add a filter');
   say('exact unit pairs');const g=Construct.graph(F,pts);
   pts.forEach((p,i)=>{vid('p'+p.row);nodeRow[i]=p.row;});edges=g.edges;exactPts={F,g};
   log.push(`exact coordinates over ℚ(${gens.map(g=>'√'+g).join(', ')||''})${gens.length?'':'ℚ'}, field inferred from the square roots in the data`);
   log.push(`${g.edges.length} pairs at distance exactly ${spec.unit&&spec.unit!=='auto'?spec.unit:1}${g.info.falsePositive?` (${g.info.falsePositive} near misses rejected)`:''}`);
  }else{
   const xs=[],ys=[],keep=[],pos=new Map();
   for(const k of rows){const x=num(t.rows[k][xc]),y=num(t.rows[k][yc]);if(!Number.isFinite(x)||!Number.isFinite(y)){missing++;continue;}const key=x+','+y;if(pos.has(key)){dup++;continue;}pos.set(key,1);xs.push(x);ys.push(y);keep.push(k);}
   if(xs.length>LIMIT.vertices)throw Error(xs.length+' points: more than '+LIMIT.vertices+'; add a filter');
   const tol=Math.max(0,Math.min(.2,+spec.tol||1e-6));
   let L=spec.unit==='auto'?NaN:+(spec.unit??1)||1,how='given';if(!(L>0))({L,how}=estimateUnit(xs,ys));
   say('unit pairs, length '+L);edges=unitEdges(xs,ys,L,tol);
   if(!edges.length&&spec.unit!=='auto'){const e=estimateUnit(xs,ys);if(Math.abs(e.L-L)>tol*L){warn.push(`no pairs at distance ${L}; used the estimated unit ${+e.L.toPrecision(10)} instead`);L=e.L;how=e.how;edges=unitEdges(xs,ys,L,tol);}}
   keep.forEach(k=>{vid('p'+k);nodeRow[ids.size-1]=k;});
   log.push(`unit length ${+L.toPrecision(10)} (${how}), tolerance ±${tol}: ${edges.length} pairs`);
  }
 }else throw Error('Unknown interpretation '+spec.mode);
 if(self)warn.push(self+' self-loops dropped');if(dup)log.push(dup+' duplicate '+(spec.mode==='points'?'points':'edges')+' merged');
 if(missing)warn.push(missing+' rows without both endpoints/coordinates skipped'+(bad.length?' (rows '+bad.join(', ')+(missing>bad.length?', …':'')+')':''));
 if(filtered)log.push(filtered+' rows removed by the filter');
 let n=ids.size;if(!n)throw Error('No vertices were produced: check the field roles');
 say('reducing');
 const red=reduce(n,edges,{kcore:+spec.kcore||0,largest:!!spec.largest,cap:+spec.cap||LIMIT.vertices},log);
 let order=[...Array(n).keys()];
 if(red.map){order=red.keep;edges=edges.filter(([a,b])=>red.map[a]>=0&&red.map[b]>=0).map(([a,b])=>[red.map[a],red.map[b]]);n=order.length;}
 // vertex records
 say('vertices');
 const names=[...ids.keys()],NT=nodeTab>=0&&!chained?T[nodeTab]:null,role=r=>colOf(nodeTab,r);
 const lc=role('label'),ic=role('id'),gc=role('group'),xc=spec.mode==='points'?-1:role('x'),yc=spec.mode==='points'?-1:role('y'),skip=new Set([role('x'),role('y'),role('neighbors'),role('source'),role('target')]);
 const attrCols=!NT?[]:spec.mode==='matrix'?(NT.matrix&&NT.matrix.labelColumn?[0]:[]):NT.columns.map((c,i)=>i).filter(i=>!skip.has(i)&&NT.profile[i].type!=='empty').slice(0,16);
 const adj=Engine.adjacency(n,edges),feat=exactPts?null:sketch(n,adj),sp=spiral(n);
 let coords=0,exactXY=false;
 if(xc>=0&&yc>=0&&NT&&(NT.profile[xc].type==='exact'||NT.profile[yc].type==='exact'))exactXY=true;
 let F=exactPts?exactPts.F:null;
 if(exactXY&&!F){try{gens=inferField(NT.rows.flatMap(r=>[r[xc],r[yc]]));F=FieldCore.create(gens);}catch(e){warn.push('exact coordinates ignored: '+e.message);exactXY=false;}}
 const vertices=order.map((o,i)=>{
  const k=nodeRow[o],r=NT&&k>=0?NT.rows[k]:null,v={label:names[o]};
  if(r){if(lc>=0&&r[lc]!==null)v.label=String(r[lc]);else if(ic>=0&&r[ic]!==null)v.label=String(r[ic]);if(gc>=0)v.group=r[gc]===null?'':String(r[gc]);
   if(attrCols.length){v.attrs={};for(const c of attrCols){const x=r[c];if(x!==null&&x!==undefined)v.attrs[NT.columns[c]]=Array.isArray(x)?'['+x.length+']':x;}}}
  const cm=chainMeta.get(o);if(cm){v.label=cm.value;v.group=cm.field;v.attrs={side:cm.role==='src'?'source':'target',rows:cm.rows};}
  if(roll){const ks=roll.src[o]||roll.tgt[o];if(ks){v.attrs=v.attrs||{};for(const c of roll.cols){const tally=new Map();let sum=0,cnt=0,numeric=true,ints=true;for(const k of ks){const x=roll.t.rows[k][c];if(x===null||x===undefined||x==='')continue;if(typeof x==='number'){sum+=x;cnt++;if(!Number.isInteger(x))ints=false;}else numeric=false;const key=String(x);tally.set(key,(tally.get(key)||0)+1);}
    if(!tally.size)continue;if(numeric&&cnt){const m=sum/cnt;v.attrs[roll.t.columns[c]]=ints&&Number.isInteger(m)?m:+m.toPrecision(6);}else{let best='',bc=-1;for(const[key,n]of tally)if(n>bc){bc=n;best=key;}v.attrs[roll.t.columns[c]]=best;}}}}
  if(exactPts){const p=exactPts.g.vertices[o];v.x=p.x;v.y=p.y;v.exact=p.exact;v.fieldVec=p.fieldVec;if(!r||lc<0&&ic<0)v.label='p'+((nodeRow[o]??o)+1);}
  else{
   let x=NaN,y=NaN;
   if(r&&xc>=0&&yc>=0){if(exactXY&&F){try{const ex=F.parse(String(r[xc])),ey=F.parse(String(r[yc]));x=F.val(ex);y=F.val(ey);v.exact=[F.format(ex),F.format(ey)];v.fieldVec=Float64Array.from([...F.floats(ex),...F.floats(ey)]);}catch{}}else{x=num(r[xc]);y=num(r[yc]);}}
   else if(spec.mode==='points'&&r){x=num(r[T[spec.edgeTable].columns.findIndex(c=>R[spec.edgeTable][c]==='x')]);y=num(r[T[spec.edgeTable].columns.findIndex(c=>R[spec.edgeTable][c]==='y')]);}
   if(Number.isFinite(x)&&Number.isFinite(y)){v.x=x;v.y=y;coords++;}else{v.x=NaN;v.y=NaN;}
   if(!v.fieldVec)v.fieldVec=feat[i];
  }
  return v;
 });
 const hasCoords=exactPts||coords>=n*.5;
 if(!exactPts){
  if(hasCoords){let cx=0,cy=0,c=0,sx=1e-9;for(const v of vertices)if(Number.isFinite(v.x)){cx+=v.x;cy+=v.y;c++;}cx/=c;cy/=c;for(const v of vertices)if(Number.isFinite(v.x))sx=Math.max(sx,Math.abs(v.x-cx),Math.abs(v.y-cy));
   vertices.forEach((v,i)=>{if(!Number.isFinite(v.x)){v.x=cx+sp[i][0]*sx*.15;v.y=cy+sp[i][1]*sx*.15;}});
   if(coords<n)warn.push((n-coords)+' vertices without coordinates placed near the centre');}
  else vertices.forEach((v,i)=>{v.x=sp[i][0];v.y=sp[i][1];});
 }
 // exact verification when edges come with exact coordinates
 let unitInfo=null;
 if(exactXY&&F&&!exactPts&&edges.length<=200000){
  const one=F.rat(1),P=vertices.map(v=>v.exact?[F.parse(v.exact[0]),F.parse(v.exact[1])]:null);let unit=0,other=0;
  for(const[a,b]of edges){if(!P[a]||!P[b]){other++;continue;}const dx=F.sub(P[a][0],P[b][0]),dy=F.sub(P[a][1],P[b][1]);F.eq(F.add(F.mul(dx,dx),F.mul(dy,dy)),one)?unit++:other++;}
  unitInfo={unit,other};log.push(`exact check over ℚ(${gens.map(g=>'√'+g).join(', ')}): ${unit} edges have length exactly 1, ${other} do not`);
 }
 const rolled=roll?roll.cols.map(c=>roll.t.columns[c]).filter(f=>vertices.some(v=>v.attrs&&v.attrs[f]!==undefined)):[];
 if(rolled.length)log.push(`vertex fields from their rows: ${rolled.join(', ')} (rows where the vertex is the source, else where it is the target; numbers averaged, other values by the most common one)`);
 const sem=chained?[]:semantics(vertices);if(sem.length)log.push('network semantics derived: '+sem.join(', '));
 const groups=gc>=0||chained?new Set(vertices.map(v=>v.group)).size:0;
 const info={mode:spec.mode,source:parsed.format,vertices:n,edges:edges.length,hasCoords:!!hasCoords,exact:!!(exactPts||(unitInfo&&!unitInfo.other)),groups,unitInfo};
 log.unshift(`${parsed.format} → ${n} vertices, ${edges.length} edges (${spec.mode})`);
 return{graph:{vertices,edges,info},gens:exactPts||unitInfo&&!unitInfo.other?gens:null,attrFields:[...(chained?['side','rows']:attrCols.map(c=>NT.columns[c])),...rolled,...sem],groupField:chained?'field':gc>=0?NT.columns[gc]:null,log,warn,abstract:!(exactPts||(unitInfo&&!unitInfo.other))};
}
const isChained=(spec,T)=>{const t=T[spec.edgeTable];if(!t)return false;const R=spec.roles[spec.edgeTable]||{},n=r=>t.columns.filter(c=>R[c]===r).length;return n('source')>1||n('target')>1||spec.idMode==='field-value'||spec.idMode==='role-field-value';};
/* network semantics (from Dabaru): device role class, vendor and alarm level from the usual inventory and syslog fields */
const SEMF={role:W(['role','devicerole','function','functionclass','tier','devicetype','nodetype']),vendor:W(['vendor','manufacturer','make','hwvendor','platformvendor','chassisvendor','platform']),
 severity:W(['severity','alarmseverity','sev','syslogseverity','loglevel','level','priority']),status:W(['status','state','health','operstatus','adminstatus'])};
function semantics(vertices){
 const keys=new Set();for(const v of vertices.slice(0,2000))if(v.attrs)for(const k in v.attrs)keys.add(k);
 const find=w=>[...keys].find(k=>SEMF[w].has(norm(k))),fr=find('role'),fv=find('vendor'),fs=find('severity'),ft=find('status'),out=[];
 if(!fr&&!fv&&!fs&&!ft)return out;
 const roleOf=s=>/core|^cr-|edge|border|gw|gateway|pe\b/.test(s)?'core':/dist|agg|leaf|spine/.test(s)?'distribution':/access|^acc|^sw-/.test(s)?'access':/cpe|customer|^ce-/.test(s)?'customer':/firewall|^fw/.test(s)?'security':/server|compute|hypervisor|host/.test(s)?'server':'other';
 const vendorOf=s=>{for(const[k,re]of[['Cisco',/cisco/],['Juniper',/juniper|jnpr/],['MikroTik',/mikrotik/],['Arista',/arista/],['Huawei',/huawei/],['Nokia',/nokia|alcatel/],['Dell',/dell/],['HPE',/\bhp|hewlett|aruba/],['Fortinet',/forti/],['Palo Alto',/palo/],['Ericsson',/ericsson/]])if(re.test(s))return k;return'other';};
 let nr=0,nv=0,na=0;
 for(const v of vertices){const a=v.attrs;if(!a)continue;
  if(fr&&a[fr]!=null&&a[fr]!==''){a['net.role']=roleOf(String(a[fr]).toLowerCase());nr++;}
  if(fv&&a[fv]!=null&&a[fv]!==''){a['net.vendor']=vendorOf(String(a[fv]).toLowerCase());nv++;}
  let lvl=-1;if(fs&&a[fs]!=null&&a[fs]!==''){const x=Number(a[fs]);if(Number.isFinite(x))lvl=x<=2?2:x<=4?1:0;else{const t=String(a[fs]).toLowerCase();lvl=/crit|emerg|alert|major|fatal/.test(t)?2:/warn|minor|err/.test(t)?1:0;}}
  if(ft&&a[ft]!=null&&a[ft]!==''){const t=String(a[ft]).toLowerCase();lvl=Math.max(lvl,/crit|down|fail|dead|unreach/.test(t)?2:/warn|degrad|flap/.test(t)?1:0);}
  if(lvl>=0){a['net.alarm']=['ok','warning','critical'][lvl];na++;}}
 if(nr)out.push('net.role');if(nv)out.push('net.vendor');if(na)out.push('net.alarm');return out;
}
/* a compact, transferable description of a parse for the UI */
function summary(p){
 return{format:p.format,detail:p.detail,options:p.options||null,notes:p.notes||[],guess:p.guess,
  tables:p.tables.map(t=>({index:t.index,path:t.path,rows:t.rows.length,columns:t.columns,profile:t.profile,matrix:!!t.matrix,
   preview:t.rows.slice(0,12).map(r=>r.map(v=>v===null||v===undefined?'':Array.isArray(v)?'['+v.slice(0,6).join(', ')+(v.length>6?', …':'')+']':String(v).slice(0,60)))}))};
}
return{parse,build,summary,sketch,isChained,semantics,fromEdges,inferField,compileFilter,reduce,unitEdges,estimateUnit,LIMIT,cell};
})();
