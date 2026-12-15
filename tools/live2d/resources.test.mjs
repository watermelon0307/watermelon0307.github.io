// Isolate the audio bridge and texture bookkeeping from the vendor renderer.
// The test uses event targets and disposable tokens. No model, GPU or SDK.
import {runInNewContext} from 'node:vm';
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const code=readFileSync(new URL('../../os/l2d.js',import.meta.url),'utf8');
const part=(start,end)=>{
  const a=code.indexOf(start),b=code.indexOf(end,a+start.length);
  assert.ok(a>=0&&b>a);
  return code.slice(a,b);
};
const HP={},active=new Set(),decodes=[],created=[],textures=[],downloads=[];
const tone=()=>({env:[0.2],frameSec:0.04,duration:1});
const quiet={add(){},remove(){}};
const track=()=>{
  const t={freed:0,destroy(){this.freed++;}};
  textures.push(t);return t;
};
const env={
  HP,AbortController,setTimeout,clearTimeout,now:Date.now,FRAME_SEC:0.04,cleanSpeech:x=>x,
  root:{YWStageDrivers:{fakeSpeech:()=>({duration:1})},PIXI:{Texture:{
    async fromURL(u){if(u==='broken')throw Error('controlled decode failure');return track();}
  }}},
  document:{createElement(){const el=new EventTarget();el.play=()=>Promise.resolve();el.pause=()=>{};el.removeAttribute=()=>{};el.load=()=>{};
    created.push(el);return el;}},
  URL:{createObjectURL(v){active.add(v);return v;},revokeObjectURL(v){assert.ok(active.delete(v),'URL revoked twice');}},
  decodeEnvelope(){return new Promise((resolve,reject)=>decodes.push({resolve,reject}));},
  fetchFile(url,base,inc,signal){return new Promise(resolve=>downloads.push({url,signal,resolve}));},
  console:{warn(){}},verURL:(s,p,key)=>key,fileEntry:()=>null
};
runInNewContext([
  part('  var Lib = {','  var FRAME_SEC = '),
  part('  HP._startSpeech =','  HP._propState ='),
  part('  HP.setQuality =','  HP.setInteractive =')
].join('\n'),env);
const standin=()=>Object.assign(Object.create(HP),{_alive:true,_model:{textures:[]},_visible:true,_gen:1,
  el:{classList:quiet},_scanCues(){},_emit(){},_loop(){},_pickTier:q=>q,opts:{},quality:'std',
  stage:{base:'./'},profile:{textures:{tiers:{lite:{files:['lite']},hi:{files:['hi']},std:{files:['std']}}}}
});
const turn=()=>new Promise(ok=>setImmediate(ok));
async function probe(){
  const h=standin(),listeners=new Set(),audio=new EventTarget();
  const add=audio.addEventListener.bind(audio),remove=audio.removeEventListener.bind(audio);
  audio.addEventListener=(name,fn)=>{listeners.add(fn);add(name,fn);};
  audio.removeEventListener=(name,fn)=>{listeners.delete(fn);remove(name,fn);};
  for(let i=0;i<50;i++){
    const a=h.speak({el:audio,env:tone()});
    audio.dispatchEvent(new Event('playing'));
    if(i%2)a.stop();else audio.dispatchEvent(new Event('ended'));
    assert.equal(await a.done,i%2?'stopped':'played');
  }
  const result={listeners:listeners.size};
  const first=h.speak({blob:'old'}),second=h.speak({blob:'current'});
  decodes[1].resolve(tone());await turn();
  const current=h._speech;
  decodes[0].resolve(tone());await turn();
  result.outOfOrder={owned:h._speech===current,players:created.length};
  first.stop();second.stop();
  result.released=active.size;
  let ended=false;
  const late=h.speak({blob:'gone'});
  late.done.then(()=>{ended=true;});
  h._alive=false;h._gen++;h._model=null;
  h._cancelPendingSpeech?.();
  decodes[2].resolve(tone());await turn();
  result.settled=ended;
  late.stop();
  const other=standin();
  const lateError=other.speak({blob:'error'});
  other._alive=false;other._gen++;other._model=null;
  other._cancelPendingSpeech?.();
  decodes[3].reject(Error('controlled error'));await turn();
  result.startedAfterRelease=other.isSpeaking();
  lateError.stop();
  const model={textures:[track()]};
  await assert.rejects(env.Lib.swapTextures(model,['valid','broken'],()=>true));
  result.failedTexture={urls:active.size,old:textures[0].freed,partial:textures[1].freed};
  active.clear();
  const guard={textures:[track()]},oldTex=guard.textures[0];
  await env.Lib.swapTextures(guard,['late'],()=>false);
  result.staleTexture={urls:active.size,kept:guard.textures[0]===oldTex,old:oldTex.freed,late:textures.at(-1).freed};
  const q=standin(),old=q._model;
  const changing=q.setQuality('hi');
  q._gen++;q._model={textures:[]};
  downloads[0].resolve({blob:'discard'});await changing;
  result.replaced={old:old.textures.length,current:q._model.textures.length,quality:q.quality};
  const t=standin(),start=downloads.length;
  const hi=t.setQuality('hi'),lite=t.setQuality('lite');
  const queue=downloads.slice(start);
  queue.reverse().forEach(x=>x.resolve({blob:x.url}));
  await Promise.all([hi,lite]);
  result.latest={requests:queue.length,aborted:!!downloads[start].signal?.aborted,quality:t.quality,urls:active.size};
  return result;
}
const result=await probe();
console.log(JSON.stringify(result));
if(process.env.L2D_RESOURCES)writeFileSync(process.env.L2D_RESOURCES,JSON.stringify(result,null,2)+'\n');
if(process.env.L2D_BASELINE!=='1')assert.deepEqual(result,{
  listeners:0,outOfOrder:{owned:true,players:1},released:0,settled:true,startedAfterRelease:false,
  failedTexture:{urls:0,old:0,partial:1},staleTexture:{urls:0,kept:true,old:0,late:1},
  replaced:{old:0,current:0,quality:'std'},latest:{requests:2,aborted:true,quality:'lite',urls:0}
});
