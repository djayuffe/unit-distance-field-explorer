export const fieldShader = `
precision highp float;
uniform vec2 res;
uniform vec3 coil;
uniform float time;
uniform vec4 directions;
float ring(float r,float radius,float width){return exp(-pow((r-radius)/width,2.));}
void main(){
 vec2 uv=gl_FragCoord.xy/res;
 vec2 p=(gl_FragCoord.xy-vec2(coil.x,res.y-coil.y))/max(coil.z,1.);
 float r=length(p),a=atan(p.y,p.x),aa=2./max(coil.z,1.);
 vec3 col=vec3(.012,.021,.045);
 // Driven cylindrical waves; spatial and temporal phases stay continuous.
 float drive=sin(time*1.8),falloff=exp(-r*r*.65);
 float wave=sin(19.*r-time*2.4+1.1*sin(a*3.+time*.18));
 float field=pow(max(0.,1.-abs(wave)),12.)*falloff*smoothstep(.15,.6,r);
 col+=vec3(.025,.15,.23)*field*.38;
 float halo=exp(-abs(r-1.06)*5.);
 col+=mix(vec3(.018,.10,.15),vec3(.08,.035,.19),.5+.5*sin(a*2.+time*.12))*halo;
 for(int i=0;i<3;i++){
  float fi=float(i);
  float winding=1.12+fi*.048+.013*sin(a*24.-time*.55+fi*2.1);
  float gate=.25+.75*pow(.5+.5*cos(a*3.-time*.3+fi*2.),3.);
  vec3 tint=mix(vec3(.10,.75,.86),vec3(.55,.28,1.),fi*.45);
  col+=tint*ring(r,winding,max(aa*.55,.002))*gate*.48;
  col+=tint*ring(r,winding,.021)*gate*.06;
 }
 // Braided toroidal filaments, shaded across the tube's cross-section.
 float tube=(r-1.075)/.075;
 float torusMask=exp(-tube*tube*2.);
 float braid=pow(.5+.5*cos(a*42.+tube*4.-time*.8),12.);
 vec3 iridescence=mix(vec3(.03,.48,.59),vec3(.42,.12,.8),.5+.5*sin(a*3.+tube-time*.15));
 col+=iridescence*torusMask*(.055+braid*.20);
 // Soft expanding wavefronts and impact coronas at the two electrodes.
 vec2 da=p-directions.xy,db=p-directions.zw;
 float ra=length(da),rb=length(db);
 float pulse=fract(time*.28),radius=.04+pulse*.24;
 float impact=(ring(ra,radius,.008+aa)+ring(rb,radius,.008+aa))*pow(1.-pulse,2.);
 col+=vec3(.10,.35,.6)*impact*.28;
 col+=vec3(.12,.32,.48)*exp(-ra*ra*200.)*.65;
 col+=vec3(.31,.13,.55)*exp(-rb*rb*200.)*.65;
 // Two coherent directional excitations follow the active algebraic pair.
 float u=dot(p,directions.xy),v=dot(p,directions.zw);
 float interference=pow(max(0.,sin(u*25.-time*2.)*sin(v*25.-time*2.)),5.);
 col+=vec3(.04,.10,.22)*interference*exp(-r*r*2.5)*.35;
 col+=vec3(.09,.38,.40)*exp(-r*r*150.)*(.7+.3*drive*drive);
 vec2 grid=abs(fract(gl_FragCoord.xy/(coil.z*.14))-.5);
 col+=vec3(.12,.24,.34)*(1.-smoothstep(.025,.065,length(grid)))*.18;
 col+=vec3(.034,.017,.07)*exp(-length(uv-vec2(.76,.5))*6.);
 col*=1.-.4*length(uv-.5);
 gl_FragColor=vec4(col,1.);
}
`;
export const boltVertex = `
attribute vec2 start;
attribute vec2 end;
attribute vec3 color;
attribute vec3 params;
uniform vec2 res;
uniform float time;
uniform float width;
varying vec3 tint;
varying float side;
varying float along;
varying float charge;
float hash(float n){return fract(sin(n*127.1)*43758.5453);}
float noise(float x,float seed){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(hash(i+seed),hash(i+1.+seed),f)*2.-1.;}
void main(){
 float t=params.x,seed=params.z;
 vec2 delta=end-start;
 float len=length(delta);
 vec2 normal=vec2(-delta.y,delta.x)/max(len,.01);
 float clock=time*12.,frame=floor(clock),blend=smoothstep(0.,1.,fract(clock));
 float n0=noise(t*11.,seed*71.+frame*19.);
 float n1=noise(t*11.,seed*71.+(frame+1.)*19.);
 float fine=noise(t*43.,seed*17.+floor(time*18.)*13.);
 float envelope=pow(max(0.,sin(t*3.14159265)),.7);
 float energy=seed>99.?1.4:.65;
 float warp=(mix(n0,n1,blend)+fine*.25)*min(13.,len*.055)*envelope*energy;
 vec2 p=mix(start,end,t)+normal*(warp+params.y*width);
 gl_Position=vec4(p.x/res.x*2.-1.,1.-p.y/res.y*2.,0.,1.);
 side=params.y;along=t;tint=color;
 charge=.65+.35*sin(time*5.+seed*2.3);
}
`;
export const boltFragment = `
precision highp float;
varying vec3 tint;
varying float side;
varying float along;
varying float charge;
uniform float time;
uniform float strength;
void main(){
 float core=exp(-side*side*170.);
 float corona=exp(-side*side*12.);
 float halo=pow(max(0.,1.-abs(side)),2.);
 float pulse=.75+.25*cos(along*19.-time*10.);
 vec3 col=mix(tint,vec3(.87,.97,1.),core*.9);
 float alpha=(core*.92+corona*.21+halo*.09)*strength*charge*pulse;
 gl_FragColor=vec4(col,alpha);
}
`;
