// Prepends the licence header to the minified bundles: vendor/graphkit.js (engine, also in workers) and vendor/sigmakit.js (page only)
import fs from 'fs';
const pkgs=JSON.parse(fs.readFileSync(new URL('./package.json',import.meta.url))).devDependencies;
const head=(name,list)=>`/*! ${name}: ${list.map(p=>p+'@'+pkgs[p]).join(', ')} and their graphology dependencies (graphology-utils, graphology-indices, graphology-shortest-path, mnemonist, obliterator, pandemonium, events).
 * All MIT. Sigma: Copyright (C) 2013-2025 Alexis Jacomy, Guillaume Plique, Benoît Simard. Graphology and its libraries: Copyright (c) 2016-2021 Guillaume Plique.
 * events: Copyright Joyent, Inc. and other Node contributors. Full licence texts: THIRD_PARTY_NOTICES.md.
 * Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions: The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND. */\n`;
for(const[f,name,list]of[['graphkit','GraphKit',['graphology','graphology-layout-forceatlas2','graphology-layout-noverlap','graphology-communities-louvain','graphology-metrics']],['sigmakit','SigmaKit',['sigma','@sigma/edge-curve','@sigma/node-border','graphology-layout-forceatlas2']]]){
 const src=fs.readFileSync(new URL(`./${f}.min.js`,import.meta.url),'utf8');if(src.includes('</script'))throw Error(f+' contains </script');
 fs.writeFileSync(new URL(`../src/vendor-${f}.js`,import.meta.url),head(name,list)+src.trim()+'\n');}
