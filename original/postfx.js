// Half-resolution separable bloom. All render targets are reused until resize.
const vertex='attribute vec2 p;varying vec2 uv;void main(){uv=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
const blur=`precision mediump float;varying vec2 uv;uniform sampler2D source;uniform vec2 stepSize;uniform float extract;
vec3 readColor(vec2 p){vec3 c=texture2D(source,p).rgb;float l=max(c.r,max(c.g,c.b));return c*mix(1.,smoothstep(.18,.72,l),extract);}
void main(){vec3 c=readColor(uv)*.227027;c+=(readColor(uv+stepSize*1.384615)+readColor(uv-stepSize*1.384615))*.316216;c+=(readColor(uv+stepSize*3.230769)+readColor(uv-stepSize*3.230769))*.070270;gl_FragColor=vec4(c,1.);}`;

const composite=`precision mediump float;varying vec2 uv;uniform sampler2D source;uniform sampler2D glow;void main(){vec3 c=texture2D(source,uv).rgb+texture2D(glow,uv).rgb*.72;c=c/(1.+max(c-vec3(.72),vec3(0.)));gl_FragColor=vec4(c,1.);}`;
export class Bloom {
 constructor(g){
  this.g=g;this.w=0;this.ready=false;this.attributeCount=g.getParameter(g.MAX_VERTEX_ATTRIBS);
  this.blur=this.program(blur,['source','stepSize','extract']);
  this.mix=this.program(composite,['source','glow']);
  this.quad=g.createBuffer();g.bindBuffer(g.ARRAY_BUFFER,this.quad);g.bufferData(g.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),g.STATIC_DRAW);
  this.targets=Array.from({length:3},()=>({f:g.createFramebuffer(),t:g.createTexture()}));
 }
 program(fragment,names){
  const g=this.g,p=g.createProgram();
  for(const [type,src]of [[g.VERTEX_SHADER,vertex],[g.FRAGMENT_SHADER,fragment]]){const s=g.createShader(type);g.shaderSource(s,src);g.compileShader(s);if(!g.getShaderParameter(s,g.COMPILE_STATUS))throw Error(g.getShaderInfoLog(s));g.attachShader(p,s);g.deleteShader(s);}
  g.linkProgram(p);if(!g.getProgramParameter(p,g.LINK_STATUS))throw Error(g.getProgramInfoLog(p));
  return {p,a:g.getAttribLocation(p,'p'),u:Object.fromEntries(names.map(n=>[n,g.getUniformLocation(p,n)]))};
 }
 resize(w,h){
  if(this.w===w&&this.h===h)return this.ready;
  const g=this.g;this.w=w;this.h=h;this.bw=Math.max(1,Math.ceil(w/2));this.bh=Math.max(1,Math.ceil(h/2));this.ready=true;
  this.targets.forEach(({f,t},i)=>{g.bindTexture(g.TEXTURE_2D,t);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MIN_FILTER,g.LINEAR);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_MAG_FILTER,g.LINEAR);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_S,g.CLAMP_TO_EDGE);g.texParameteri(g.TEXTURE_2D,g.TEXTURE_WRAP_T,g.CLAMP_TO_EDGE);g.texImage2D(g.TEXTURE_2D,0,g.RGBA,i?this.bw:w,i?this.bh:h,0,g.RGBA,g.UNSIGNED_BYTE,null);g.bindFramebuffer(g.FRAMEBUFFER,f);g.framebufferTexture2D(g.FRAMEBUFFER,g.COLOR_ATTACHMENT0,g.TEXTURE_2D,t,0);if(g.checkFramebufferStatus(g.FRAMEBUFFER)!==g.FRAMEBUFFER_COMPLETE)this.ready=false;});
  g.bindFramebuffer(g.FRAMEBUFFER,null);return this.ready;
 }
 begin(w,h){const ok=this.resize(w,h);this.g.bindFramebuffer(this.g.FRAMEBUFFER,ok?this.targets[0].f:null);return ok;}
 bind(p){const g=this.g;g.useProgram(p.p);g.bindBuffer(g.ARRAY_BUFFER,this.quad);for(let i=0;i<this.attributeCount;i++)g.disableVertexAttribArray(i);g.enableVertexAttribArray(p.a);g.vertexAttribPointer(p.a,2,g.FLOAT,false,0,0);}
 texture(t,unit){const g=this.g;g.activeTexture(g.TEXTURE0+unit);g.bindTexture(g.TEXTURE_2D,t);}
 finish(){
  if(!this.ready)return;
  const g=this.g,b=this.blur;g.disable(g.BLEND);this.bind(b);g.uniform1i(b.u.source,0);g.viewport(0,0,this.bw,this.bh);
  g.bindFramebuffer(g.FRAMEBUFFER,this.targets[1].f);this.texture(this.targets[0].t,0);g.uniform2f(b.u.stepSize,2/this.w,0);g.uniform1f(b.u.extract,1);g.drawArrays(g.TRIANGLES,0,6);
  g.bindFramebuffer(g.FRAMEBUFFER,this.targets[2].f);this.texture(this.targets[1].t,0);g.uniform2f(b.u.stepSize,0,1/this.bh);g.uniform1f(b.u.extract,0);g.drawArrays(g.TRIANGLES,0,6);
  g.bindFramebuffer(g.FRAMEBUFFER,null);g.viewport(0,0,this.w,this.h);const p=this.mix;this.bind(p);this.texture(this.targets[0].t,0);this.texture(this.targets[2].t,1);g.uniform1i(p.u.source,0);g.uniform1i(p.u.glow,1);g.drawArrays(g.TRIANGLES,0,6);g.activeTexture(g.TEXTURE0);
 }
}
