import {spectralLayout,mdsLayout,pcaLayout,normalizeLayout} from './dimreduce.js';
import {extraProjection} from './projection-math.js';
self.onmessage=({data:{key,vertices,edges}})=>{
 try{
  const algorithms={spectral:spectralLayout,mds:mdsLayout,pca:pcaLayout};
  const raw=algorithms[key]?algorithms[key](vertices,edges):extraProjection(key,vertices,edges);
  const positions=normalizeLayout(raw);
  if(!Array.isArray(positions)||positions.length!==vertices.length||positions.some(p=>!Number.isFinite(p.x)||!Number.isFinite(p.y)))throw Error('Projection produced invalid coordinates');
  self.postMessage({key,positions});
 }catch(e){self.postMessage({key,error:e.message});}
};
