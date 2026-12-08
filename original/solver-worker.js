// Exact DSATUR decision search; a deadline never counts as a proof.
self.onmessage=({data:{n,edges,greedy}})=>{
 const adj=Array.from({length:n},()=>[]);for(const [a,b]of edges){adj[a].push(b);adj[b].push(a);}
 const upper=Math.max(...Object.values(greedy))+1;const deadline=performance.now()+12000;let nodes=0,lower=1;
 for(let k=1;k<upper;k++){
 const colors=new Int16Array(n).fill(-1);let solution=null;
 function search(count,maxUsed){if((++nodes&1023)===0&&performance.now()>deadline)throw Error('deadline');if(count===n){solution=Array.from(colors);return true;}
 let v=-1,sat=-1,degree=-1;for(let i=0;i<n;i++){if(colors[i]>=0)continue;const s=new Set();for(const j of adj[i])if(colors[j]>=0)s.add(colors[j]);if(s.size>sat||(s.size===sat&&adj[i].length>degree)){v=i;sat=s.size;degree=adj[i].length;}}if(sat>=k)return false;
 const used=new Set(adj[v].map(j=>colors[j]));for(let c=0;c<=Math.min(k-1,maxUsed+1);c++){if(used.has(c))continue;colors[v]=c;if(search(count+1,Math.max(maxUsed,c)))return true;colors[v]=-1;}return false;}
 try{if(search(0,-1)){self.postMessage({done:true,exact:true,k,coloring:solution,nodes});return;}lower=k+1;self.postMessage({lower,upper,nodes});}catch{self.postMessage({done:true,exact:false,lower,upper,nodes});return;}
 }self.postMessage({done:true,exact:true,k:upper,coloring:greedy,nodes});
};
