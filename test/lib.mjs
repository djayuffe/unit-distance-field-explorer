// Loads the engine modules from src/ into one scope (they are plain scripts, not ES modules).
import fs from 'fs';
const src=new URL('../src/',import.meta.url);
export const load=(files=['core.js','engine.js','construct.js','sat.js','bounds.js','datasets.js','ingest.js','samples.js','embed.js','fieldml.js'])=>
 new Function(files.map(f=>fs.readFileSync(new URL(f,src),'utf8')).join('\n')+';return {FieldCore,Engine,Construct,SAT,Coloring,Bounds,Datasets,Ingest,Samples,Embed,FieldML,maxOf}')();
export const out=new URL('./out/',import.meta.url);fs.mkdirSync(out,{recursive:true});
