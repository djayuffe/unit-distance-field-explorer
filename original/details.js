import {BASIS_LABELS} from './field.js';
import {PROJECTIONS} from './projections.js';
const sci=x=>Number.isFinite(x)?(x===0?'0':x.toExponential(2)):'—';
const decimal=x=>Number.isFinite(Number(x))?Number(x).toFixed(5):'—';
export function createDetails(v){
 const root=document.querySelector('#field-details'),drawer=root.closest('details');
 const nodes={};
 const section=(num,title)=>{const s=document.createElement('section');s.innerHTML='<h3><b>'+num+'</b>'+title+'</h3>';root.append(s);return s;};
 const row=(s,id,label)=>{const d=document.createElement('div');d.className='detail-reading';const l=document.createElement('small');l.textContent=label;const p=document.createElement('p');nodes[id]=p;d.append(l,p);s.append(d);};
 const field=section('01','Algebraic field');
 row(field,'field','EXTENSION');row(field,'basis','RADICAL BASIS');row(field,'arithmetic','NUMERICAL METHOD');
 const pairSection=section('02','Pair verification');
 row(pairSection,'parameter','RATIONAL PARAMETERS');row(pairSection,'vectors','UNIT VECTORS · EVALUATED');row(pairSection,'angle-detail','ANGLE / INNER PRODUCT');row(pairSection,'norm','UNIT-NORM RESIDUAL');
 const graph=section('03','Graph structure');
 row(graph,'sample','FINITE SAMPLE');row(graph,'topology','CONNECTIVITY');row(graph,'degree','DEGREES / DENSITY');
 const hist=document.createElement('div');hist.className='degree-histogram';hist.setAttribute('role','img');graph.append(hist);
 row(graph,'edge-error','UNIT-EDGE RESIDUAL');
 const population=document.createElement('div');population.className='color-population';population.setAttribute('role','img');graph.append(population);
 const inspect=section('04','Live inspection');
 row(inspect,'vertex-detail','SELECTED VERTEX');
 const neighbors=document.createElement('div');neighbors.className='neighbor-chips';inspect.append(neighbors);
 row(inspect,'projection','PROJECTION METHOD');row(inspect,'dynamics','FORCE SIMULATION');row(inspect,'rendering','GPU PIPELINE');row(inspect,'solver-detail','PROOF SCOPE');
 const set=(id,text)=>{if(nodes[id].textContent!==text)nodes[id].textContent=text;};
 set('field','ℚ(√2, √3, √5, √11)\n[ K : ℚ ] = 16');
 set('basis',BASIS_LABELS.join(' · '));
 set('arithmetic','Cached radical products · compensated summation. Floating-point coefficients, not certified rational arithmetic.');
 const n=v.graphData.vertices.length,m=v.graphData.edges.length;
 const degrees=Array.from(v._degArr||[]),maxDegree=Math.max(0,...degrees),bins=new Array(maxDegree+1).fill(0);
 degrees.forEach(d=>bins[d]++);
 const peak=Math.max(1,...bins);
 bins.forEach((count,degree)=>{const bar=document.createElement('span');bar.style.height=(count?Math.max(4,count/peak*100):1)+'%';bar.style.opacity=count?1:.12;bar.title='Degree '+degree+': '+count+' vertices';hist.append(bar);});
 hist.setAttribute('aria-label','Degree distribution: '+bins.map((c,i)=>c?i+': '+c:'').filter(Boolean).join(', '));
 const axis=document.createElement('div');axis.className='histogram-axis';axis.innerHTML='<span>degree 0</span><span>'+maxDegree+'</span>';hist.after(axis);
 let maxError=0,sumError=0;
 for(const [i,j]of v.graphData.edges){const a=v.graphData.vertices[i],b=v.graphData.vertices[j];const err=Math.abs(Math.hypot(a.x-b.x,a.y-b.y)-1);maxError=Math.max(maxError,err);sumError+=err;}
 set('edge-error','max |‖u − v‖ − 1| = '+sci(maxError)+'\nmean = '+sci(m?sumError/m:0));
 set('sample',n.toLocaleString()+' vertices · '+m.toLocaleString()+' edges\n'+v._layoutN+' vertices displayed');
 set('degree','mean '+decimal(v._avgDeg)+' · max '+maxDegree+'\nρ = '+decimal(n>1?2*m/(n*(n-1)):0));
 const colors=['#ff668e','#50caff','#57edc0','#ffd183','#b495ff','#ff91df'];
 let last=0,lastNeighborKey='',lastColorKey='';
 return function(t,active){
  if(!drawer.open||t-last<250)return;last=t;
  const pair=v.pairs[v.pairIdx];
  if(pair){
   const a=pair.a,b=pair.b,dot=a.xVal*b.xVal+a.yVal*b.yVal,cross=a.xVal*b.yVal-a.yVal*b.xVal;
   set('parameter','a: '+a.tLabel+'\nb: '+b.tLabel);
   set('vectors','a = ('+a.xVal.toFixed(7)+', '+a.yVal.toFixed(7)+')\nb = ('+b.xVal.toFixed(7)+', '+b.yVal.toFixed(7)+')');
   set('angle-detail','Δθ = '+(Math.atan2(Math.abs(cross),dot)*180/Math.PI).toFixed(6)+'°\na · b = '+dot.toFixed(8)+'\ndet(a,b) = '+cross.toFixed(8));
   const error=Math.max(Math.abs(a.xVal*a.xVal+a.yVal*a.yVal-1),Math.abs(b.xVal*b.xVal+b.yVal*b.yVal-1));
   set('norm','max |‖d‖² − 1| = '+sci(error));nodes.norm.classList.toggle('verified',error<1e-10);
  }
  set('topology',(v.componentInfo?.numComp??'—')+' components · girth '+(v._girth??'—')+'\nsampled diameter '+(v._diameter??'—'));
  const coloring=v._getDispColor(),counts=new Array(colors.length).fill(0);
  for(let i=0;i<n;i++)counts[(coloring[i]??0)%colors.length]++;
  const colorKey=counts.join(',');
  if(colorKey!==lastColorKey){lastColorKey=colorKey;population.replaceChildren();counts.forEach((count,i)=>{if(!count)return;const span=document.createElement('span');span.style.flex=count;span.style.background=colors[i];span.title='Color '+(i+1)+': '+count+' vertices';population.append(span);});population.setAttribute('aria-label','Color populations: '+counts.join(', '));}
  if(active>=0&&v.graphData.vertices[active]){
   const vert=v.graphData.vertices[active];
   set('vertex-detail','v'+active+' · degree '+v._degArr[active]+' · color '+((coloring[active]??0)+1)+'\n('+vert.x.toFixed(6)+', '+vert.y.toFixed(6)+')');
  }else set('vertex-detail','Hover to inspect · click to pin\nEscape releases the selection.');
  if(active+':'+colorKey!==lastNeighborKey){lastNeighborKey=active+':'+colorKey;neighbors.replaceChildren();if(active>=0)for(const j of v._adjList[active]||[]){const tag=document.createElement('span');tag.textContent='v'+j;tag.style.color=colors[(coloring[j]??0)%colors.length];neighbors.append(tag);}}
  const method=PROJECTIONS[v.layoutMode];
  set('projection',method.label+' · '+method.group+'\n'+method.desc+'\n'+(v.layoutComputing?'Computing in a worker…':v.layoutError||'First '+v._layoutN+' vertices; remaining graph omitted. Numerical embeddings are approximate.'));
  const sim=v._liveForce;
  set('dynamics',sim?(sim.settled?'Settled':'Relaxing')+' · '+sim.iter.toLocaleString()+' integration steps\nK = '+sci(sim.kineticEnergy())+' · U(spring) = '+sci(sim._energy)+'\n120 ticks/s · Δt = 0.045 model units':'—');
  const gpu=v._gpuStats;
  set('rendering',gpu?'WebGL · '+gpu.width+' × '+gpu.height+' px\n'+(gpu.bloom?'½-res separable bloom · soft highlight compression':'Direct rendering')+'\n'+gpu.particles+' GPU-driven particles':'Vector fallback · GPU effects inactive');
  set('solver-detail',document.querySelector('#solve-status').textContent+'\nFinite sample only; not a proof for the infinite graph. Force energy is a layout proxy; plasma is illustrative, not an EM solver.');
 };
}
export function drawInstruments(c,cx,cy,r,gx,gy,gr,t,low){
 c.save();c.translate(cx,cy);c.lineWidth=.65;
 // Interleaved winding loops: a slow, coherent toroidal coil rather than random noise.
 if(!low){for(let j=0;j<36;j++){const a=j*Math.PI/18+t*.025;c.save();c.rotate(a);c.strokeStyle=j%3?'#67c8ce36':'#bd9aff65';c.beginPath();c.ellipse(r*1.045,0,r*.105,r*.034,0,0,Math.PI*2);c.stroke();c.strokeStyle='#b1f6ed18';c.beginPath();c.ellipse(r*1.048,0,r*.108,r*.038,0,-1.1,1.1);c.stroke();c.restore();}}
 c.strokeStyle='#9ff8ee6b';c.beginPath();c.arc(0,0,r*.035,0,Math.PI*2);c.stroke();
 c.fillStyle='#d9fffa';c.beginPath();c.arc(0,0,1.5,0,Math.PI*2);c.fill();
 for(let k=0;k<3;k++){const radius=r*(1.16+k*.025);c.strokeStyle=['#79f4e86b','#a995ff50','#f1cf893b'][k];c.lineWidth=k===0?1.2:.7;const a=t*(k%2?-.07:.05)+k*2.1;c.beginPath();c.arc(0,0,radius,a,a+.68);c.stroke();const ex=Math.cos(a+.68)*radius,ey=Math.sin(a+.68)*radius;c.fillStyle='#c5fff3';c.beginPath();c.arc(ex,ey,1.7,0,7);c.fill();}
 c.font='7px Space Mono';c.fillStyle='#577a8c';c.textAlign='center';for(let k=0;k<4;k++){const a=k*Math.PI/2;c.fillText(['0','π/2','π','3π/2'][k],Math.cos(-a)*r*1.31,Math.sin(-a)*r*1.31+3);}
 c.restore();
 c.save();c.translate(gx,gy);c.strokeStyle='#7098bb19';c.lineWidth=.6;c.setLineDash([2,8]);c.beginPath();c.ellipse(0,0,gr*1.05,gr*1.05,0,0,Math.PI*2);c.stroke();c.setLineDash([]);
 for(let i=0;i<4;i++){const a=i*Math.PI/2+Math.PI/4;c.strokeStyle='#97b5d050';c.beginPath();c.arc(0,0,gr*1.08,a-.07,a+.07);c.stroke();}
 c.restore();
}
