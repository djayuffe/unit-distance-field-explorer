import {fieldShader,boltVertex,boltFragment} from './field-shader.js';
import {Bloom} from './postfx.js';
import {particleVertex,particleFragment} from './particles.js';

// Persistent GPU resources; no program/location lookups in the animation loop.
export class GPU {
 constructor(canvas){
  this.canvas=canvas;
  const g=this.gl=canvas.getContext('webgl',{alpha:false,antialias:false,powerPreference:'high-performance'});
  if(!g)return;
  this.lost=false;
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();this.lost=true;this.stats=null;});
  canvas.addEventListener('webglcontextrestored',()=>{this.init();this.lost=false;});
  this.init();
 }
 init(){
  const g=this.gl;
  this.attributeCount=g.getParameter(g.MAX_VERTEX_ATTRIBS);
  const program=(vs,fs,attrs,uniforms)=>{
   const p=g.createProgram();
   for(const [type,source] of [[g.VERTEX_SHADER,vs],[g.FRAGMENT_SHADER,fs]]){
    const s=g.createShader(type);g.shaderSource(s,source);g.compileShader(s);
    if(!g.getShaderParameter(s,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(s));
    g.attachShader(p,s);g.deleteShader(s);
   }
   g.linkProgram(p);if(!g.getProgramParameter(p,g.LINK_STATUS))throw Error(g.getProgramInfoLog(p));
   return {p,a:Object.fromEntries(attrs.map(n=>[n,g.getAttribLocation(p,n)])),u:Object.fromEntries(uniforms.map(n=>[n,g.getUniformLocation(p,n)]))};
  };
  this.bg=program('attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}',fieldShader,['p'],['res','coil','time','directions']);
  this.bolt=program(boltVertex,boltFragment,['start','end','color','params'],['res','time','width','strength']);
  this.net=program(
   'attribute vec2 p;attribute vec3 c;uniform vec2 res;uniform float size;varying vec3 color;void main(){color=c;gl_Position=vec4(p.x/res.x*2.-1.,1.-p.y/res.y*2.,0.,1.);gl_PointSize=size;}',
   'precision mediump float;varying vec3 color;uniform float points;uniform float alpha;void main(){float a=alpha;vec3 col=color;if(points>.5){float d=length(gl_PointCoord-.5)*2.;if(d>1.)discard;a*=exp(-d*d*4.);col=mix(color,vec3(.9,.98,1.),exp(-d*d*55.)*.55);}gl_FragColor=vec4(col,a);}',
   ['p','c'],['res','size','points','alpha']);
  this.buffer=g.createBuffer();this.capacity=0;this.staging=new Float32Array(32768);
  this.quad=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,this.quad);g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),g.STATIC_DRAW);
  this.rgbCache=new Map();
  this.particles=program(particleVertex,particleFragment,['id'],['res','coil','directions','time','dpr']);
  this.particleBuffer=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,this.particleBuffer);g.bufferData(g.ARRAY_BUFFER,Float32Array.from({length:144},(_,i)=>i),g.STATIC_DRAW);
  try{this.bloom=new Bloom(g);}catch(e){this.bloom=null;console.warn('Bloom unavailable:',e.message);}
 }
 upload(data){
  const g=this.gl;
  if(data.length>this.staging.length)this.staging=new Float32Array(2**Math.ceil(Math.log2(data.length)));
  this.staging.set(data);
  g.bindBuffer(g.ARRAY_BUFFER,this.buffer);
  if(this.staging.byteLength>this.capacity){this.capacity=this.staging.byteLength;g.bufferData(g.ARRAY_BUFFER,this.capacity,g.DYNAMIC_DRAW);}
  g.bufferSubData(g.ARRAY_BUFFER,0,this.staging.subarray(0,data.length));
 }
 attributes(program,spec,stride){
  const g=this.gl;
  for(let i=0;i<this.attributeCount;i++)g.disableVertexAttribArray(i);
  for(const [name,n,offset] of spec){const a=program.a[name];if(a<0)continue;g.enableVertexAttribArray(a);g.vertexAttribPointer(a,n,g.FLOAT,false,stride,offset);}
 }
 draw(w,h,t,verts,edges,colors,active,adj,coil){
  const g=this.gl;if(!g||this.lost)return false;
  const d=Math.min(window.devicePixelRatio||1,1.75);
  const W=Math.max(1,Math.round(w*d)),H=Math.max(1,Math.round(h*d));
  if(this.canvas.width!==W||this.canvas.height!==H){this.canvas.width=W;this.canvas.height=H;}
  const bloom=this.bloom?.begin(W,H);
  g.viewport(0,0,W,H);g.disable(g.BLEND);
  const bg=this.bg;g.useProgram(bg.p);g.bindBuffer(g.ARRAY_BUFFER,this.quad);this.attributes(bg,[['p',2,0]],0);
  g.uniform2f(bg.u.res,W,H);g.uniform1f(bg.u.time,t);g.uniform3f(bg.u.coil,coil.x*d,coil.y*d,coil.r*d);
  const pair=coil.pair;g.uniform4f(bg.u.directions,pair?.a.xVal??1,pair?.a.yVal??0,pair?.b.xVal??0,pair?.b.yVal??1);g.drawArrays(g.TRIANGLES,0,6);
  const cs=colors.map(hex=>{if(!this.rgbCache.has(hex))this.rgbCache.set(hex,[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255));return this.rgbCache.get(hex);});
  const net=this.net;g.useProgram(net.p);g.uniform2f(net.u.res,w,h);g.enable(g.BLEND);g.blendFunc(g.SRC_ALPHA,g.ONE);
  const render=(data,mode,size,alpha,point)=>{
   if(!data.length)return;
   this.upload(data);this.attributes(net,[['p',2,0],['c',3,8]],20);
   g.uniform1f(net.u.size,size*d);g.uniform1f(net.u.alpha,alpha);g.uniform1f(net.u.points,point);g.drawArrays(mode,0,data.length/5);
  };
  const lines=[];
  for(const [i,j]of edges){if(!verts[i]||!verts[j])continue;const near=i===active||j===active;const fade=active<0?1:near?2:.08;for(const v of [i,j])lines.push(verts[v].x,verts[v].y,...cs[v].map(x=>x*fade));}
  render(lines,g.LINES,1,.20,0);
  const pts=[];for(let i=0;i<verts.length;i++){const fade=active<0||i===active||adj?.has(i)?1:.12;pts.push(verts[i].x,verts[i].y,...cs[i].map(x=>x*fade));}
  render(pts,g.POINTS,32,.16,1);render(pts,g.POINTS,12,.32,1);render(pts,g.POINTS,5,1,1);
  const sparks=[];
  for(let k=0;k<Math.min(80,edges.length);k++){
   const [i,j]=edges[(k*37)%edges.length];if(!verts[i]||!verts[j])continue;
   const len=Math.hypot(verts[j].x-verts[i].x,verts[j].y-verts[i].y);
   const phase=(t*55/Math.max(40,len)+k*.61803399)%1;
   const fade=(active<0||i===active||j===active?1:.06)*Math.sin(phase*Math.PI);
   for(let tail=0;tail<4;tail++){const f=phase-tail*.012;if(f<0)continue;sparks.push(verts[i].x+(verts[j].x-verts[i].x)*f,verts[i].y+(verts[j].y-verts[i].y)*f,...cs[i].map(x=>x*fade*(1-tail/4)));}
  }
  render(sparks,g.POINTS,5,1,1);
  // Electrode corona is rendered through the same soft point kernel.
  const electrodes=[];
  if(pair)for(const [i,dir]of [pair.a,pair.b].entries())electrodes.push(coil.x+dir.xVal*coil.r,coil.y-dir.yVal*coil.r,...(i?[.65,.4,1.]:[.18,.88,1.]));
  render(electrodes,g.POINTS,50,.22,1);render(electrodes,g.POINTS,15,.6,1);
  const ribbons=[];
  const ribbon=(p,q,tint,seed,segments=40)=>{
   const append=(u,s)=>ribbons.push(p.x,p.y,q.x,q.y,...tint,u,s,seed);
   for(let k=0;k<segments;k++){const a=k/segments,b=(k+1)/segments;append(a,-1);append(a,1);append(b,-1);append(b,-1);append(a,1);append(b,1);}
  };
  const selected=active>=0?edges.filter(([i,j])=>i===active||j===active):edges.filter((_,i)=>i%Math.max(1,Math.ceil(edges.length/12))===0);
  for(let k=0;k<Math.min(selected.length,20);k++){
   const [i,j]=selected[k];if(!verts[i]||!verts[j])continue;
   ribbon(verts[i],verts[j],cs[i].map((v,c)=>v*.5+cs[j][c]*.5),k);
  }
  if(pair)for(const [k,dir]of [pair.a,pair.b].entries()){
   const tip={x:coil.x+dir.xVal*coil.r,y:coil.y-dir.yVal*coil.r};const tint=k?[.65,.40,1.]:[.18,.88,1.];
   ribbon(coil,tip,tint,100+k,64);
   // Deterministic secondary streamers: attached to the same driven electrode.
   for(let b=0;b<3;b++){
    const angle=Math.atan2(tip.y-coil.y,tip.x-coil.x)+(b-1)*.18;
    const len=coil.r*(.62+.12*b);
    ribbon(coil,{x:coil.x+Math.cos(angle)*len,y:coil.y+Math.sin(angle)*len},tint,110+k*3+b,48);
   }
  }
  const bolt=this.bolt;g.useProgram(bolt.p);this.upload(ribbons);this.attributes(bolt,[['start',2,0],['end',2,8],['color',3,16],['params',3,28]],40);
  g.uniform2f(bolt.u.res,w,h);g.uniform1f(bolt.u.time,t);g.uniform1f(bolt.u.width,7);g.uniform1f(bolt.u.strength,active>=0?.9:.68);g.drawArrays(g.TRIANGLES,0,ribbons.length/10);
  const dust=this.particles;g.useProgram(dust.p);g.bindBuffer(g.ARRAY_BUFFER,this.particleBuffer);this.attributes(dust,[['id',1,0]],4);
  g.uniform2f(dust.u.res,w,h);g.uniform3f(dust.u.coil,coil.x,coil.y,coil.r);g.uniform4f(dust.u.directions,pair?.a.xVal??1,pair?.a.yVal??0,pair?.b.xVal??0,pair?.b.yVal??1);g.uniform1f(dust.u.time,t);g.uniform1f(dust.u.dpr,d);g.drawArrays(g.POINTS,0,pair?144:80);
  if(bloom)this.bloom.finish();
  this.stats={width:W,height:H,bloom:!!bloom,particles:pair?144:80};
  return true;
 }
}
