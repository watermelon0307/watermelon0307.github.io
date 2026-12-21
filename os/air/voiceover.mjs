import {renderWav,wavFormat} from './wav.mjs';
import {trackNames} from './music.mjs';
import {decodeClip} from './compressed.mjs';

// One explicit local audio take per chapter. Never serialise audio into an FM
// document, inspect a file name, open a microphone or send media to a service.
const takeBytes=16*1024*1024,totalBytes=48*1024*1024;
const takeError=code=>Object.assign(Error(code),{code});
function checkTake(signal){
  if(signal?.aborted)throw new DOMException('cancelled','AbortError');
}
export async function readTake(input,duration){
  if(!Number.isSafeInteger(duration)||duration<=0||duration>73600)throw takeError('duration');
  if(!Number.isSafeInteger(input?.size)||input.size<46||typeof input.arrayBuffer!=='function')throw takeError('format');
  if(input.size>takeBytes)throw takeError('large');
  const buffer=await input.arrayBuffer();
  if(input.size!==buffer.byteLength)throw takeError('format');
  const view=new DataView(buffer);
  const tag=p=>view.getUint32(p,false),u16=p=>view.getUint16(p,true),u32=p=>view.getUint32(p,true);
  if(tag(0)!==0x52494646)return decodeClip(new Uint8Array(buffer),duration);
  if(u32(4)!==buffer.byteLength-8||tag(8)!==0x57415645)throw takeError('format');
  let rate=0,channels=0,start=0,size=0,count=0;
  for(let p=12;p<buffer.byteLength;){
    if(++count>128||p+8>buffer.byteLength)throw takeError('format');
    const chunk=tag(p),n=u32(p+4),at=p+8;
    p=at+n+(n&1);
    if(p>buffer.byteLength)throw takeError('format');
    if(chunk===0x666d7420){
      if(rate||n<16||u16(at)!==1||u16(at+14)!==16)throw takeError('format');
      channels=u16(at+2);
      rate=u32(at+4);
      if((channels!==1&&channels!==2)||rate<8000||rate>48000||
        u16(at+12)!==channels*2||u32(at+8)!==rate*channels*2)throw takeError('format');
    }
    if(chunk===0x64617461){
      if(start||!rate||!n||n%(channels*2))throw takeError('format');
      start=at;size=n;
    }
  }
  if(!size)throw takeError('format');
  const frames=size/(2*channels);
  const ms=Math.ceil(frames*1000/rate);
  if(ms>duration)throw takeError('long');
  if(ms<80)throw takeError('short');
  const data=new Uint8Array(buffer,start,size);
  let nonzero=false;
  for(let p=0;p<size;p+=524288){
    const end=Math.min(size,p+524288);
    for(let i=p;i<end;i++)if(data[i]){nonzero=true;break;}
    if(nonzero)break;
    if(end<size)await new Promise(ok=>setTimeout(ok,0));
  }
  if(!nonzero)throw takeError('silent');
  // Strip all headers and metadata. The snapshot cannot change after review.
  return Object.freeze({rate,channels,frames,ms,pcm:new Blob([data])});
}

// 24-tap windowed sinc for speech. Limit the pass band when downsampling.
// Coefficients are shared across a channel pair and all whole-second blocks.
function resampler(from,to){
  if(from===to)return null;
  const cutoff=Math.min(1,to/from)*.94;
  return Array.from({length:256},(_,phase)=>{
    const kernel=new Float32Array(24);
    let sum=0;
    for(let j=0;j<24;j++){
      const t=j-11-phase/256,x=Math.PI*t*cutoff;
      const w=(1+Math.cos(Math.PI*t/12))/2;
      kernel[j]=(x===0?1:Math.sin(x)/x)*w;
      sum+=kernel[j];
    }
    return kernel.map(v=>v/sum);
  });
}
function channelReader(take,buffer,rate){
  const data=new DataView(buffer),kernel=resampler(take.rate,rate);
  const sample=(i,ch)=>data.getInt16((i*take.channels+ch)*2,true);
  if(!kernel)return sample;
  return (n,ch)=>{
    const pos=n*take.rate/rate;
    const k=Math.floor(pos),weights=kernel[Math.floor(256*(pos-k))];
    const start=k-11;
    let value=0;
    for(let j=Math.max(0,-start),last=Math.min(24,take.frames-start);j<last;j++)
      value+=weights[j]*sample(start+j,ch);
    return value;
  };
}
function ceiling(v){
  const a=Math.abs(v);
  if(a<27000)return Math.round(v);
  return Math.sign(v)*Math.round(27000+5300*Math.tanh((a-27000)/5300));
}
async function mixPart(source,format,c,layer,signal){
  const {take,delay,under}=layer,{rate,stride,bytes,channels}=format;
  const base=44+bytes(c.from);
  const frames=(bytes(c.to)-bytes(c.from))/stride;
  const begin=Math.round(delay*rate/1000);
  const end=begin+Math.round(take.frames*rate/take.rate);
  if(end>frames+1)throw takeError('long');
  const samples=await take.pcm.arrayBuffer();
  checkTake(signal);
  const voice=channelReader(take,samples,rate);
  const blocks=[],ramp=rate*.008;
  for(let first=0;first<frames;first+=rate){
    checkTake(signal);
    const length=Math.min(rate,frames-first);
    const part=source.slice(base+first*stride,base+(first+length)*stride);
    if(first+length<begin-.24*rate||first>end+.45*rate){
      blocks.push(part);
      continue;
    }
    const out=new DataView(await part.arrayBuffer());
    checkTake(signal);
    for(let i=0;i<length;i++){
      const n=first+i;
      const blend=Math.max(0,Math.min(1,1+(n-begin)/(.24*rate),1+(end-n)/(.45*rate)));
      const backing=1-(1-under/100)*blend;
      if(!blend)continue;
      const spoken=n>=begin&&n<end;
      const fade=spoken?Math.min(1,(n-begin)/ramp,(end-n)/ramp):0;
      const left=spoken?voice(n-begin,0):0;
      const right=spoken&&take.channels===2?voice(n-begin,1):left;
      for(let ch=0;ch<channels;ch++){
        const sample=channels===1?(left+right)*.5:ch?right:left;
        const p=i*stride+ch*2;
        out.setInt16(p,ceiling(out.getInt16(p,true)*backing+sample*fade),true);
      }
    }
    blocks.push(out.buffer);
    // Yield to input and cancellation between bounded blocks.
    if((first/rate)%3===0)await new Promise(ok=>setTimeout(ok,0));
  }
  return new Blob(blocks);
}
export async function renderWithTakes(item,layers,{compact=true,signal,progress=()=>{}}={}){
  if(!layers?.size)return renderWav(item,{compact,signal,progress});
  const format=wavFormat(compact),{header,bytes}=format;
  let cursor=0,sum=0,found=0;
  if(!Array.isArray(item?.chapters)||!item.chapters.length||item.chapters.length>12)throw takeError('duration');
  for(const [i,c] of item.chapters.entries()){
    if(c.i!==i||c.from!==cursor||!Number.isSafeInteger(c.to)||c.to<=cursor||c.to-cursor>73600)throw takeError('duration');
    cursor=c.to;
    if(!layers.has(i))continue;
    const {take,under,delay}=layers.get(i);
    if(!Number.isSafeInteger(delay)||delay<0||delay+take.ms>c.to-c.from||
       ![0,20,35,60,100].includes(under)||take.frames*take.channels*2!==take.pcm.size)throw takeError('long');
    sum+=take.pcm.size;found++;
  }
  if(cursor!==item.total||sum>totalBytes||found!==layers.size)throw takeError('duration');
  checkTake(signal);
  // Reuse the immutable bed of one-second silence blocks for caption-only mixes too.
  const source=await renderWav(item,{compact,signal,progress,captionBed:true});
  const all=[header(item.total)];
  for(const c of item.chapters){
    checkTake(signal);
    if(layers.has(c.i)){
      progress(c.i+1,item.chapters.length,c.score,true);
      all.push(await mixPart(source,format,c,layers.get(c.i),signal));
    }else all.push(source.slice(44+bytes(c.from),44+bytes(c.to)));
  }
  checkTake(signal);
  const file=new Blob(all,{type:'audio/wav'});
  if(file.size!==44+bytes(item.total))throw takeError('duration');
  return file;
}

// A rehearsal starts at zero on its own timeline. It reuses the exact
// take, delay, score bed and ducking curve from the full episode and
// never receives any other chapter's audio or text.
export function takeSection(item,i,layer){
  const c=item?.chapters?.[i];
  if(!Number.isSafeInteger(i)||i<0||!c||c.i!==i||!layer?.take)throw takeError('duration');
  const total=c.to-c.from,part={...c,i:0,from:0,to:total};
  if(!Number.isSafeInteger(total)||total<=0||total>73600)throw takeError('duration');
  return {
    index:i,entry:layer.delay,
    label:'第 '+(i+1)+' 段試聽　·　旁白在 '+Number((layer.delay/1000).toFixed(1))+' 秒進場',
    cue:Math.max(0,layer.delay-1000),
    item:{chapters:[part],total},
    takes:new Map([[0,{...layer}]])
  };
}

// Shared by the owned-episode export and the standalone reader. The file
// picker is independent of this view's text controls; it is cleared as soon
// as a file is chosen, even on error. Unsaved local audio never leaves here.
export function voiceDesk(node,item,{alive=()=>true,changed=()=>{},selected=()=>{}}={}){
  let seq=0,busy=false,locked=false,closed=false,release=null;
  const layers=new Map();
  let complete=false;
  const sec=ms=>Number((ms/1000).toFixed(3))+' 秒';
  node.innerHTML=`<details class="af-takes">
    <summary>加入自己的旁白</summary>
    <p>只選有權使用的音檔。每段一份 M4A（AAC-LC）、MP3 或 WAV（16 位元 PCM）。單聲道或雙聲道，8–48 kHz。每份最多 16 MB，整集解碼後最多 48 MB。</p>
    <label>選擇段落<select data-segment></select></label>
    <p data-script dir="auto"></p>
    <p data-span></p>
    <input type="file" data-take accept=".wav,audio/wav,audio/x-wav,.m4a,audio/x-m4a,audio/mp4,.mp3,audio/mpeg" hidden>
    <div class="af-take-buttons"><button type="button" data-pick>選取音檔</button>
    <button type="button" data-remove hidden>移除這段旁白</button></div>
    <div data-controls hidden>
      <label>開始時間 <span data-position></span><input type="range" min="0" step="100" value="0" data-delay></label>
      <label data-back>旁白期間的配樂音量<select data-under>
        <option value="0">靜音</option><option value="20">20%</option><option value="35">35%</option>
        <option value="60">60%</option><option value="100">維持原音量</option>
      </select></label>
      <div class="af-take-buttons"><button type="button" data-record="trial" data-take-build>準備本段試聽</button></div>
    </div>
    <p role="status" data-take-note></p>
    <button type="button" data-abort-import hidden>取消讀取</button>
    <p role="alert" data-take-error></p>
    <p>旁白只用於本次試聽和 WAV 匯出，與字幕共用原時間軸。不會上傳或寫進節目稿。更換節目或關閉匯出頁面後需重新選取。</p>
    </details>`;
  const q=key=>node.querySelector('[data-'+key+']');
  const parts=q('segment'),upload=q('take'),delay=q('delay'),under=q('under');
  const current=()=>!closed&&alive()&&node.isConnected;
  const index=()=>Number(parts.value);
  const show=()=>{
    const i=index(),layer=layers.get(i),part=item.chapters[i];
    const duration=part.to-part.from;
    q('script').textContent=part.text||'本段沒有字幕。';
    q('span').textContent='本段 '+sec(duration)+(layer?'　·　'+(layer.take.kind||'WAV')+' 旁白 '+sec(layer.take.ms):'');
    q('controls').hidden=q('remove').hidden=!layer;
    q('take-build').hidden=complete||!layer;
    q('pick').textContent=layer?'更換音檔':'選取音檔';
    if(layer){
      delay.max=Math.floor((duration-layer.take.ms)/100)*100;
      delay.value=layer.delay;
      q('position').textContent='段落開始後 '+sec(layer.delay);
      delay.setAttribute('aria-valuetext',q('position').textContent);
      q('back').hidden=!part.score;
      under.value=layer.under;
    }
    for(const option of parts.options){
      const n=Number(option.value),c=item.chapters[n];
      option.textContent=(n+1)+' · '+(trackNames[c.score]||'純字幕')+(layers.has(n)?'　已配音':'');
    }
    q('take-note').textContent=busy?'正在檢查音檔…':layers.size?'已替 '+layers.size+' / '+item.chapters.length+' 段加入旁白。'+(complete?'已準備整集。':'可先試聽這一段，確認後再準備整集 WAV。'):'尚未加入旁白。';
    for(const el of node.querySelectorAll('button,input,select'))el.disabled=busy||locked;
    q('abort-import').disabled=q('abort-import').hidden=!busy;
    if(layer&&Number(delay.max)===0)delay.disabled=true;
    node.setAttribute('aria-busy',String(busy));
  };
  const errors={
    cancelled:'已取消讀取。',timeout:'讀取時間過久。請重新選取，或改用較小的檔案。',
    long:'旁白超過這個段落的長度，請先剪短再加入。',
    short:'音檔短於 0.08 秒。',large:'單份音檔不能超過 16 MB。',
    format:'請選完整的 MP3、單一音軌的 M4A（AAC-LC），或 16 位元 PCM WAV。',
    codec:'目前只支援一般的 AAC-LC 音軌。也可以選 MP3 或 16 位元 PCM WAV。',
    decode:'瀏覽器無法解碼這份音檔。請改用 16 位元 PCM WAV，或換瀏覽器。',
    budget:'整集旁白解碼後超過 48 MB。請先移除部分旁白或縮小音檔。',
    silent:'這份音檔只有靜音，請換一份。'
  };
  for(const part of item.chapters){
    const opt=document.createElement('option');opt.value=part.i;parts.add(opt);
  }
  parts.onchange=()=>{q('take-error').textContent='';selected();show();};
  q('pick').onclick=()=>{if(current()&&!busy&&!locked)upload.click();};
  q('abort-import').onclick=()=>release?.('cancelled');
  upload.onchange=async()=>{
    const file=upload.files?.[0];
    upload.value='';
    if(!file||busy||locked||!current())return;
    const id=++seq,i=index(),part=item.chapters[i];
    const previous=layers.get(i);
    q('take-error').textContent='';
    busy=true;
    changed();show();
    // A native read or decoder may outlive the view. Only the current
    // selection can install a layer; an abandoned operation is ignored.
    const abort=new Promise((_,reject)=>{release=code=>reject(takeError(code));});
    const timer=setTimeout(()=>release?.('timeout'),20000);
    try{
      const take=await Promise.race([readTake(file,part.to-part.from),abort]);
      if(!current()||seq!==id)return;
      let size=take.pcm.size;
      for(const [k,r] of layers)if(k!==i)size+=r.take.pcm.size;
      if(size>totalBytes)throw takeError('budget');
      layers.set(i,{take,delay:0,under:35});
    }catch(e){
      if(!current()||seq!==id)return;
      q('take-error').textContent=(errors[e?.code]||'無法讀取音檔，請重新選取。')+(previous?' 原旁白已保留。':'');
    }finally{
      clearTimeout(timer);
      if(!closed&&seq===id){
        release=null;
        busy=false;
        show();
        if(current())changed();
      }
    }
  };
  const modify=remove=>{
    if(locked||busy||!current())return;
    const i=index(),layer=layers.get(i);
    if(!layer)return;
    if(remove)layers.delete(i);
    else layers.set(i,{take:layer.take,delay:Number(delay.value),under:Number(under.value)});
    q('take-error').textContent='';
    changed();
    show();
  };
  q('remove').onclick=()=>modify(true);
  delay.oninput=under.onchange=()=>modify(false);
  show();
  return {
    get size(){return layers.size;},
    silentMs(){return item.chapters.reduce((n,c)=>c.score?n:n+c.to-c.from-(layers.get(c.i)?.take.ms||0),0);},
    get busy(){return busy;},
    section(){
      if(busy||locked||complete||!current())throw takeError('closed');
      const selected=takeSection(item,index(),layers.get(index()));
      q('take-error').textContent='';
      return selected;
    },
    complete(value){complete=!!value;if(!closed)show();},
    snapshot(){
      if(busy||!current())throw takeError('closed');
      return new Map(layers);
    },
    lock(on){locked=on;if(!closed)show();},
    destroy(){closed=true;++seq;release?.('cancelled');release=null;layers.clear();node.replaceChildren();}
  };
}
