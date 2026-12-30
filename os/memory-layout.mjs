// The memory hall renders at most 96 records per page. No account data,
// model calls or remote resources are needed to place the visible stars.
const ORIGINS = { core:[0,0,0], interest:[2.6,1.2,0.6], create:[-2.4,1.4,-0.8],
  daily:[0.4,-2.4,1.6], talk:[-1.6,-1.6,2], pref:[1.8,-0.6,-2.4] };
const pair=(a,b)=>(a<<16)|b;
const stop=new Set(['對方','他說','我們','你們','今天','一起','說：'].map(s=>pair(s.charCodeAt(0),s.charCodeAt(1))));
const ignore=/[\s，。！？、「」『』：；（）()…~～\-—,.!?:;"'0-9a-zA-Z]/g;

// Count shared bigrams at insertion time instead of walking every pair
// of sets. Each UTF-16 pair is packed losslessly, including emoji halves.
function* links(rows,stars) {
  const n=rows.length;
  const postings=new Map(), size=new Uint32Array(n), common=new Uint32Array(n*n);
  const days=rows.map(row=>new Date(row.at).toDateString());
  for(let i=0;i<n;i++){
    const text=String(rows[i].text).replace(ignore,'');
    for(let p=1;p<text.length;p++){
      const key=pair(text.charCodeAt(p-1),text.charCodeAt(p));
      if(stop.has(key))continue;
      const prior=postings.get(key);
      if(prior===undefined)postings.set(key,i);
      else if(typeof prior==='number'){
        if(prior===i)continue;
        common[prior*n+i]++;
        postings.set(key,[prior,i]);
      }else{
        if(prior[prior.length-1]===i)continue;
        for(let j=0;j<prior.length;j++)common[prior[j]*n+i]++;
        prior.push(i);
      }
      size[i]++;
    }
    if(i%8===7)yield;
  }
  const edges=[], seen=new Set(), neighbors=rows.map(()=>[]);
  function connect(a,b,w,dotted=false){
    const key=Math.min(a,b)*n+Math.max(a,b);
    if(seen.has(key))return;
    seen.add(key);
    edges.push(dotted?[a,b,w,1]:[a,b,w]);
  }
  for(let i=0;i<n;i++)for(let j=i+1;j<n;j++){
    const both=common[i*n+j], total=size[i]+size[j]-both;
    const score=(total ? both/total : 0)+(days[i]===days[j]?0.08:0);
    if(score<=0.12)continue;
    neighbors[i].push([j,score]);
    neighbors[j].push([i,score]);
  }
  neighbors.forEach((best,i)=>{
    best.sort((a,b)=>b[1]-a[1]||Math.abs(a[0]-i)-Math.abs(b[0]-i))
      .slice(0,3).forEach(([j,score])=>connect(i,j,Math.min(1,score*2)));
  });
  if(stars){
    const category=new Map();
    rows.forEach(({cat},i)=>{
      if(!category.has(cat))category.set(cat,[]);
      category.get(cat).push(i);
    });
    for(const ids of category.values()){
      ids.sort((a,b)=>rows[a].at-rows[b].at);
      for(let q=1;q<ids.length;q++)connect(ids[q-1],ids[q],0.3,true);
    }
  }
  return edges;
}

function seed(id) {
  let h=2166136261;
  for(let j=0;j<id.length;j++){h^=id.charCodeAt(j);h=Math.imul(h,16777619);}
  return h>>>0;
}

// The light and full renderers share exactly the same links. Full uses
// stronger repulsion and a taller viewport. The 3D solver reuses buffers for every iteration.
function* solve(rows,edges,lite) {
  const n=rows.length;
  if(!n)return [];
  const xyz=new Float64Array(3*n), force=new Float64Array(3*n), target=new Float64Array(3*n);
  for(let i=0;i<n;i++){
    const a=ORIGINS[rows[i].cat]||ORIGINS.core;
    let x=(rows[i].seed??seed(rows[i].id))>>>0||1;
    for(let j=0;j<3;j++){
      x^=x<<13; x^=x>>>17; x^=x<<5;
      target[3*i+j]=a[j];
      xyz[3*i+j]=a[j]+(((x>>>0)%100000)/100000-0.5)*2;
    }
  }
  const repulsion=lite?0.32:0.46;
  const iterations=n>160?120:220;
  for(let k=0;k<iterations;k++){
    force.fill(0);
    const cool=1-k/iterations;
    for(let i=0;i<xyz.length;i+=3){
      for(let j=i+3;j<xyz.length;j+=3){
        const x=xyz[i]-xyz[j],y=xyz[i+1]-xyz[j+1],z=xyz[i+2]-xyz[j+2];
        const w=repulsion/(x*x+y*y+z*z+0.01);
        force[i]+=x*w; force[i+1]+=y*w; force[i+2]+=z*w;
        force[j]-=x*w; force[j+1]-=y*w; force[j+2]-=z*w;
      }
    }
    for(let e=0;e<edges.length;e++){
      const edge=edges[e],i=edge[0]*3,j=edge[1]*3,w=0.04*(0.5+edge[2]);
      for(let a=0;a<3;a++){
        const f=(xyz[j+a]-xyz[i+a])*w;
        force[i+a]+=f; force[j+a]-=f;
      }
    }
    for(let i=0;i<xyz.length;i++){
      const value=force[i]+(target[i]-xyz[i])*0.02;
      xyz[i]+=Math.max(-0.3,Math.min(0.3,value))*cool;
    }
    if(k%8===7)yield;
  }
  const center=[0,0,0];
  for(let i=0;i<xyz.length;i++)center[i%3]+=xyz[i]/n;
  let radius=0.001;
  const out=rows.map((_,i)=>{
    const p=[xyz[i*3]-center[0],xyz[i*3+1]-center[1],xyz[i*3+2]-center[2]];
    radius=Math.max(radius,Math.hypot(...p));
    return p;
  });
  const scale=Math.min(1.6,(n<6?1.3:2.15)/radius);
  for(const p of out){p[0]*=scale*(lite?1:0.84);p[1]*=scale*(lite?1:1.42);p[2]*=scale*(lite?1:0.5);}
  return out;
}
function* layout(rows,stars,lite) {
  const edges=yield* links(rows,stars);
  return {edges, positions:stars ? yield* solve(rows,edges,lite) : null};
}
function finish(job) {
  let step;
  do step=job.next(); while(!step.done);
  return step.value;
}
export function forceLayout(nodes,edges,lite=false) {
  return finish(solve(nodes,edges,lite));
}
export function calculate(rows,stars,lite=false) {
  return finish(layout(rows,stars,lite));
}

// A dedicated, short-lived module worker, also present in the offline
// memory bundle. It never sees a character ID, card ID, photo, or token.
if(typeof DedicatedWorkerGlobalScope!=='undefined' && self instanceof DedicatedWorkerGlobalScope){
  self.onmessage=({data:{rows,stars,lite}})=>{
    self.postMessage(calculate(rows,stars,lite));
  };
}

function offThread(rows,stars,lite,signal){
  return new Promise(resolve=>{
    let worker, timer;
    function finish(value){
      clearTimeout(timer);
      signal.removeEventListener('abort',stop);
      worker?.terminate();
      resolve(value);
    }
    function stop(){finish(null);}
    try{
      worker=new Worker(import.meta.url,{type:'module',name:'WarmthMemoryLayout'});
      worker.onmessage=event=>finish(event.data);
      worker.onerror=event=>{event.preventDefault(); stop();};
      worker.onmessageerror=stop;
      signal.addEventListener('abort',stop,{once:true});
      timer=setTimeout(stop,5000);
      worker.postMessage({rows,stars,lite});
    }catch{stop();}
  });
}

export async function prepareLayout(nodes,stars,lite,signal){
  if(signal.aborted)return null;
  if(lite && !stars)return {edges:[],positions:null};
  const rows=nodes.map(({id,cat,at,text})=>({seed:seed(id),cat,at,text}));
  if((rows.length>=24 || rows.some(row=>row.text?.length>=2048)) && typeof Worker==='function'){
    const result=await offThread(rows,stars,lite,signal);
    if(signal.aborted)return null;
    if(result)return result;
  }
  // Some embedded browsers have no module workers. Cooperate with
  // scrolling and navigation instead of doing a full page in one turn.
  const job=layout(rows,stars,lite);
  let deadline=performance.now()+4;
  while(!signal.aborted){
    const step=job.next();
    if(step.done)return step.value;
    if(performance.now()>=deadline){
      if(globalThis.scheduler?.yield)await globalThis.scheduler.yield();
      else await new Promise(resolve=>setTimeout(resolve,0));
      deadline=performance.now()+4;
    }
  }
  return null;
}
