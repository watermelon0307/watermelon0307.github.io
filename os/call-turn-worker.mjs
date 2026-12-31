// Log-mel input for Smart Turn v3.2 CPU. 16 kHz, right-align the last
// eight seconds BEFORE normalization. 25 ms centered, reflected Hann
// windows every 10 ms, DFT size 400, 80 Slaney mel bands.
const size=400,frames=800,hop=160,bands=80,samples=frames*hop;
const table=f=>Float64Array.from({length:size},(_,i)=>f(2*Math.PI*i/size));
const cos=table(Math.cos),sin=table(x=>-Math.sin(x)),windowFn=table(x=>.5-.5*Math.cos(x));
const bitReverse=[0,8,4,12,2,10,6,14,1,9,5,13,3,11,7,15];
const order=Uint16Array.from({length:size},(_,i)=>Math.floor(i/80)+5*(Math.floor(i/16)%5)+25*bitReverse[i%16]);
const slaney=Math.log(6.4)/27;
const centers=Float64Array.from({length:bands+2},(_,i)=>{
  const mel=i*(15+Math.log(8)/slaney)/(bands+1);
  return mel<15?mel*200/3:1000*Math.exp(slaney*(mel-15));
});
const filters=Array.from({length:bands},(_,i)=>{
  const [a,b,c]=centers.subarray(i,i+3);
  const lo=Math.ceil(a/40),n=Math.floor(c/40)-lo+1;
  const weights=Float64Array.from({length:n},(_,j)=>{
    const f=40*(lo+j);
    return Math.min((f-a)/(b-a),(c-f)/(c-b))*2/(c-a);
  });
  return {lo,weights};
});

// Mixed radix 16 × 5 × 5. Only the nonnegative frequencies are needed.
// Reuse all scratch buffers for the 800 columns of a single decision.
function column(x,from,r,i,a,b,p) {
  for(let j=0;j<size;j++) {
    let q=from+order[j];
    if(q<0)q=-q;
    if(q>=samples)q=2*samples-2-q;
    r[j]=x[q]*windowFn[order[j]];
    i[j]=0;
  }
  for(let half=1;half<16;half*=2) {
    const step=200/half;
    for(let group=0;group<size;group+=2*half){
      for(let j=0,k=0;j<half;j++,k+=step){
        const u=group+j,v=u+half;
        const re=r[v]*cos[k]-i[v]*sin[k],im=i[v]*cos[k]+r[v]*sin[k];
        r[v]=r[u]-re;i[v]=i[u]-im;
        r[u]+=re;i[u]+=im;
      }
    }
  }
  for(let group=0;group<size;group+=80) {
    for(let j=0;j<80;j++){
      const offset=group+(j&15),step=j*5;
      let re=r[offset],im=i[offset];
      for(let k=1;k<5;k++) {
        const q=offset+k*16,phase=k*step%size;
        re+=r[q]*cos[phase]-i[q]*sin[phase];
        im+=i[q]*cos[phase]+r[q]*sin[phase];
      }
      a[group+j]=re;b[group+j]=im;
    }
  }
  for(let j=0;j<=200;j++){
    const offset=j%80;
    let re=a[offset],im=b[offset];
    for(let k=1;k<5;k++){
      const q=offset+k*80,phase=k*j%size;
      re+=a[q]*cos[phase]-b[q]*sin[phase];
      im+=b[q]*cos[phase]+a[q]*sin[phase];
    }
    p[j]=re*re+im*im;
  }
}
export function features(pcm) {
  const n=Math.min(samples,pcm.length),pad=samples-n;
  const x=new Float32Array(samples),mel=new Float32Array(bands*frames);
  let sum=0,squares=0;
  const scale=pcm.BYTES_PER_ELEMENT===2?1/32768:1;
  for(let j=0;j<n;j++) {
    const v=pcm[pcm.length-n+j]*scale;
    sum+=v;squares+=v*v;
    x[pad+j]=v;
  }
  const mean=sum/samples,gain=1/Math.sqrt(Math.max(0,squares/samples-mean*mean)+1e-7);
  for(let j=0;j<samples;j++)x[j]=(x[j]-mean)*gain;
  const buf=()=>new Float64Array(size),r=buf(),i=buf(),a=buf(),b=buf(),power=buf();
  let max=-10;
  for(let j=0;j<frames;j++){
    // The padded prefix has one constant spectrum, including reflection.
    if(j===0||j*hop+200>pad)column(x,j*hop-200,r,i,a,b,power);
    else {
      for(let w=0;w<bands;w++)mel[w*frames+j]=mel[w*frames];
      continue;
    }
    for(let w=0;w<bands;w++){
      const {lo,weights}=filters[w];
      let value=0;
      for(let t=0;t<weights.length;t++)value+=weights[t]*power[t+lo];
      const z=Math.log10(Math.max(value,1e-10));
      mel[w*frames+j]=z;
      max=Math.max(max,z);
    }
  }
  for(let i=0;i<mel.length;i++)mel[i]=(Math.max(max-8,mel[i])+4)*.25;
  return mel;
}

export async function createTurnModel(ort,bytes){
  const session=await ort.InferenceSession.create(bytes,{executionProviders:["wasm"]});
  return async pcm=>{
    if(!(pcm instanceof Int16Array)||pcm.length>samples)throw Error("pack-input");
    const input=new ort.Tensor("float32",features(pcm),[1,bands,frames]);
    try{
      const {logits}=await session.run({input_features:input});
      try{
        const value=logits.data[0];
        if(!Number.isFinite(value)||value<0||value>1)throw Error("pack-output");
        return value;
      }finally{logits.dispose();}
    }finally{input.dispose();}
  };
}
