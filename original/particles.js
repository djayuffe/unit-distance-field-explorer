export const particleVertex=`
attribute float id;uniform vec2 res;uniform vec3 coil;uniform vec4 directions;uniform float time;uniform float dpr;varying vec3 tint;varying float opacity;
float hash(float x){return fract(sin(x*127.1)*43758.5453);}
void main(){
 float seed=hash(id+1.),phase=fract(time*(.14+seed*.11)+hash(id+9.));
 vec2 pos;float size;
 if(id<80.){
  float a=id*2.399963+time*(.06+seed*.04);float r=1.08+hash(id+5.)*.21;
  pos=coil.xy+vec2(cos(a),sin(a))*r*coil.z;
  opacity=(.2+.8*pow(.5+.5*sin(a*3.-time),4.))*.45;size=1.5+seed*1.8;
  tint=mix(vec3(.14,.83,1.),vec3(.65,.4,1.),seed);
 }else{
  float b=step(112.,id);vec2 dir=mix(directions.xy,directions.zw,b);dir.y=-dir.y;
  vec2 normal=vec2(-dir.y,dir.x);
  float age=phase,spread=hash(id+3.)*2.-1.;
  pos=coil.xy+dir*coil.z+dir*coil.z*age*.22+normal*coil.z*age*spread*.19;
  pos.y+=age*age*coil.z*.1;
  opacity=sin(age*3.141593)*pow(1.-age,2.)*.8;size=2.+seed*2.;
  tint=mix(vec3(.25,.88,1.),vec3(.72,.48,1.),b);
 }
 gl_Position=vec4(pos.x/res.x*2.-1.,1.-pos.y/res.y*2.,0.,1.);gl_PointSize=size*dpr*2.5;
}`;
export const particleFragment=`precision mediump float;varying vec3 tint;varying float opacity;void main(){float d=length(gl_PointCoord-.5)*2.;if(d>1.)discard;float core=exp(-d*d*16.);gl_FragColor=vec4(mix(tint,vec3(.9,1.,1.),core*.8),exp(-d*d*5.)*opacity);}`;
