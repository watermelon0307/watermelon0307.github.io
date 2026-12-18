// Original procedural ambience. No remote samples or microphone.
// Builds one quiet mono loop only after a deliberate tap. Each scene,
// navigation or lifecycle interruption stops the source and context.
export function track(kind,rate,seconds=12){
  const size=Math.round(rate*seconds),result=new Float32Array(size);
  let seed=kind==='shower'?229:877,last=0,bass=0,peak=.1;
  const notes=[0,7,12,9,4,7,16,11];
  for(let i=0;i<size;i++){
    seed=seed*16807%2147483647;
    const noise=2*seed/2147483647-1,t=i/rate,x=t/seconds;
    last=last*.88+noise*.12;bass=bass*.985+last*.015;
    let value=0;
    if(kind==='chimes'){
      const k=Math.min(notes.length-1,Math.floor(x*notes.length));
      const at=t-k*seconds/notes.length,phase=2*Math.PI*440*2**(notes[k]/12)*at;
      value=(Math.sin(phase)+.24*Math.sin(2.79*phase)+.13*Math.sin(4.18*phase))*
        Math.min(1,at*80)*Math.exp(-3.6*at)*.25;
    }else if(kind==='shower')value=.13*noise+.33*last;
    else if(kind==='surf')value=(last*.47+bass*.9)*(.61+.39*Math.cos(4*Math.PI*x+.5*Math.sin(2*Math.PI*x)));
    else if(kind==='breeze')value=bass*(1+.25*Math.sin(6*Math.PI*x))+.075*last;
    result[i]=value*Math.min(1,t*15,(seconds-t)*15);
    peak=Math.max(peak,Math.abs(result[i]));
  }
  for(let i=0;i<size;i++)result[i]*=.12/peak;
  return result;
}
export function sound(live){
  let context,source,serial=0,cancel;
  async function resume(ctx){
    let timer;
    const limit=new Promise(resolve=>{
      cancel=resolve;
      timer=setTimeout(resolve,3000);
    });
    try{await Promise.race([ctx.resume(),limit]);}
    finally{clearTimeout(timer);if(ctx===context)cancel=null;}
  }
  function stop(){
    serial++;
    cancel?.();cancel=null;
    try{source?.stop();source?.disconnect();}catch{}
    try{if(context?.state!=='closed')context?.close()?.catch(()=>{});}catch{}
    source=context=null;
  }
  async function toggle(kind) {
    if(context){stop();return false;}
    if(!live()||!['chimes','surf','shower','breeze'].includes(kind))return false;
    const generation=++serial;
    try{
      const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;
      const ctx=context=new Audio();
      if(ctx.state!=='running')await resume(ctx);
      if(serial!==generation)return false;
      if(!live()){stop();return false;}
      if(ctx.state!=='running')throw Error('no_sound');
      const data=track(kind,22050);
      const buffer=ctx.createBuffer(1,data.length,22050);
      buffer.copyToChannel(data,0);
      source=ctx.createBufferSource();source.buffer=buffer;source.loop=true;
      source.connect(ctx.destination);source.start();return true;
    }catch{
      if(generation!==serial)return false;
      stop();throw Error('no_sound');
    }
  }
  return {toggle,stop,get playing(){return !!source&&context?.state==='running';}};
}
