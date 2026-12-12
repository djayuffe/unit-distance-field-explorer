/* WebGL2 graph renderer: every edge and vertex in two draw calls. Vertex positions live in an RG32F
   texture that the shaders read by index, so animation uploads n floats per frame, not 4m. Per-vertex
   and per-edge RGBA colours. Returns null when WebGL2 is unavailable (the canvas 2D path takes over). */
const GLGraph=(()=>{
const VS_E=`#version 300 es
in float idx;in vec4 col;uniform sampler2D pos;uniform int tw;uniform vec2 sc;uniform vec2 of;uniform float alpha;out vec4 vc;
void main(){int i=int(idx+.5);vec2 p=texelFetch(pos,ivec2(i%tw,i/tw),0).xy;gl_Position=vec4(p*sc+of,0.,1.);vc=vec4(col.rgb,col.a*alpha);}`;
const FS=`#version 300 es
precision highp float;in vec4 vc;out vec4 o;void main(){o=vec4(vc.rgb*vc.a,vc.a);}`;
const VS_P=`#version 300 es
in float idx;in vec4 col;in float sz;uniform sampler2D pos;uniform int tw;uniform vec2 sc;uniform vec2 of;uniform float size;uniform float alpha;out vec4 vc;out float ps;
void main(){int i=int(idx+.5);vec2 p=texelFetch(pos,ivec2(i%tw,i/tw),0).xy;gl_Position=vec4(p*sc+of,0.,1.);ps=size*sz;gl_PointSize=ps;vc=vec4(col.rgb,col.a*alpha);}`;
const FS_P=`#version 300 es
precision highp float;in vec4 vc;in float ps;out vec4 o;
void main(){vec2 d=gl_PointCoord-.5;float r=length(d)*ps,e=ps*.5;float a=clamp(e-r+.5,0.,1.);if(a<=0.)discard;o=vec4(vc.rgb*vc.a*a,vc.a*a);}`;
const TW=1024;
const rgba=(()=>{const c=document.createElement('canvas').getContext('2d'),cache=new Map();return s=>{let v=cache.get(s);if(v)return v;c.fillStyle='#000';c.fillStyle=s;const h=c.fillStyle;let r,g,b,a=255;if(h[0]==='#'){r=parseInt(h.slice(1,3),16);g=parseInt(h.slice(3,5),16);b=parseInt(h.slice(5,7),16);}else{const m=h.match(/[\d.]+/g).map(Number);[r,g,b]=m;a=m[3]===undefined?255:Math.round(m[3]*255);}v=[r,g,b,a];if(cache.size<4096)cache.set(s,v);return v;};})();
function create(canvas){
 const gl=canvas.getContext('webgl2',{antialias:true,premultipliedAlpha:true,alpha:true,preserveDrawingBuffer:false});
 if(!gl)return null;
 const prog=(vs,fs)=>{const p=gl.createProgram();for(const[t,s]of[[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]){const sh=gl.createShader(t);gl.shaderSource(sh,s);gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));gl.attachShader(p,sh);}gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));return p;};
 let PE,PP;try{PE=prog(VS_E,FS);PP=prog(VS_P,FS_P);}catch(e){console.warn('WebGL graph renderer disabled:',e.message);return null;}
 const U=(p,names)=>Object.fromEntries(names.map(n=>[n,gl.getUniformLocation(p,n)]));
 const ue=U(PE,['pos','tw','sc','of','alpha']),up=U(PP,['pos','tw','sc','of','size','alpha']);
 const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);for(const k of[gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.NEAREST);
 const mk=()=>({vao:gl.createVertexArray(),idx:gl.createBuffer(),col:gl.createBuffer(),sz:gl.createBuffer(),count:0});
 const E=mk(),V=mk();let n=0,th=1,texData=null,lost=false;
 const bind=(o,p)=>{gl.bindVertexArray(o.vao);const li=gl.getAttribLocation(p,'idx'),lc=gl.getAttribLocation(p,'col');
  gl.bindBuffer(gl.ARRAY_BUFFER,o.idx);gl.enableVertexAttribArray(li);gl.vertexAttribPointer(li,1,gl.FLOAT,false,0,0);
  gl.bindBuffer(gl.ARRAY_BUFFER,o.col);gl.enableVertexAttribArray(lc);gl.vertexAttribPointer(lc,4,gl.UNSIGNED_BYTE,true,0,0);
  const ls=gl.getAttribLocation(p,'sz');if(ls>=0){gl.bindBuffer(gl.ARRAY_BUFFER,o.sz);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([1]),gl.STATIC_DRAW);gl.enableVertexAttribArray(ls);gl.vertexAttribPointer(ls,1,gl.FLOAT,false,0,0);o.szLoc=ls;}gl.bindVertexArray(null);};
 bind(E,PE);bind(V,PP);
 canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true;});
 let renderer='';try{const ext=gl.getExtension('WEBGL_debug_renderer_info');renderer=String(gl.getParameter(ext?ext.UNMASKED_RENDERER_WEBGL:gl.RENDERER));}catch{}
 const api={
  renderer,software:/swiftshader|llvmpipe|softpipe|software|basic render|microsoft basic/i.test(renderer),
  get lost(){return lost||gl.isContextLost();},
  setGraph(count,edges){ // topology: index buffers
   n=count;th=Math.max(1,Math.ceil(n/TW));texData=new Float32Array(TW*th*2);
   gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RG32F,TW,th,0,gl.RG,gl.FLOAT,texData);
   const ei=new Float32Array(edges.length*2);for(let k=0;k<edges.length;k++){ei[2*k]=edges[k][0];ei[2*k+1]=edges[k][1];}
   gl.bindBuffer(gl.ARRAY_BUFFER,E.idx);gl.bufferData(gl.ARRAY_BUFFER,ei,gl.STATIC_DRAW);E.count=ei.length;
   const vi=new Float32Array(n);for(let i=0;i<n;i++)vi[i]=i;gl.bindBuffer(gl.ARRAY_BUFFER,V.idx);gl.bufferData(gl.ARRAY_BUFFER,vi,gl.STATIC_DRAW);V.count=n;api.setVertexSizes(null);
  },
  setVertexSizes(sz){const b=new Float32Array(n);if(sz)b.set(sz.subarray?sz.subarray(0,n):sz);else b.fill(1);gl.bindBuffer(gl.ARRAY_BUFFER,V.sz);gl.bufferData(gl.ARRAY_BUFFER,b,gl.STATIC_DRAW);},
  setVertexColors(cols){const b=new Uint8Array(n*4);for(let i=0;i<n;i++)b.set(rgba(cols[i]),4*i);gl.bindBuffer(gl.ARRAY_BUFFER,V.col);gl.bufferData(gl.ARRAY_BUFFER,b,gl.STATIC_DRAW);},
  setEdgeColors(cols,uniform){ // cols: per-edge css colour array, or null with a uniform colour
   const b=new Uint8Array(E.count*4);if(cols){for(let k=0;k<E.count/2;k++){const c=rgba(cols[k]);b.set(c,8*k);b.set(c,8*k+4);}}else{const c=rgba(uniform);for(let k=0;k<E.count;k++)b.set(c,4*k);}
   gl.bindBuffer(gl.ARRAY_BUFFER,E.col);gl.bufferData(gl.ARRAY_BUFFER,b,gl.STATIC_DRAW);},
  setPositions(pos){for(let i=0;i<n;i++){texData[2*i]=pos[i].x;texData[2*i+1]=pos[i].y;}gl.bindTexture(gl.TEXTURE_2D,tex);gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,TW,th,gl.RG,gl.FLOAT,texData);},
  /* view: layout → css px: x = ox + p.x*s, y = oy + p.y*s */
  draw({w,h,dpr,s,ox,oy,edgeAlpha,pointSize,vertexAlpha,showEdges}){
   const W=Math.round(w*dpr),Hh=Math.round(h*dpr);if(canvas.width!==W||canvas.height!==Hh){canvas.width=W;canvas.height=Hh;}
   gl.viewport(0,0,W,Hh);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
   const sc=[2*s/w,-2*s/h],of=[2*ox/w-1,1-2*oy/h];
   gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex);
   if(showEdges&&E.count){gl.useProgram(PE);gl.uniform1i(ue.pos,0);gl.uniform1i(ue.tw,TW);gl.uniform2fv(ue.sc,sc);gl.uniform2fv(ue.of,of);gl.uniform1f(ue.alpha,edgeAlpha);gl.bindVertexArray(E.vao);gl.drawArrays(gl.LINES,0,E.count);}
   if(V.count){gl.useProgram(PP);gl.uniform1i(up.pos,0);gl.uniform1i(up.tw,TW);gl.uniform2fv(up.sc,sc);gl.uniform2fv(up.of,of);gl.uniform1f(up.size,pointSize*dpr);gl.uniform1f(up.alpha,vertexAlpha);gl.bindVertexArray(V.vao);gl.drawArrays(gl.POINTS,0,V.count);}
   gl.bindVertexArray(null);
  },
  clear(){gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);}
 };
 return api;
}
return{create,rgba};
})();
