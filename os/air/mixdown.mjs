// A local, finite render of the currently selected album tab. The input
// is only a list of original score IDs, never private captions or media.
import {albumTracks,trackNames,lengthMs} from './music.mjs';
import {wavFormat,makePcm,listen} from './wav.mjs';
import {listCode} from './album-list.mjs';

export function mixPlan(ids,fade=0,compact=true){
  const tracks=albumTracks(ids);
  if(!tracks||![0,2,4].includes(fade)||typeof compact!=='boolean')throw Error('selection');
  const cross=tracks.length===1?0:fade*1000;
  const step=lengthMs-cross,total=tracks.length*step+cross;
  // While two songs overlap the new title becomes active at the exact
  // midpoint. The chapter list, subtitle cues and preview use this clock.
  const time=i=>i===0?0:i*step+cross/2;
  const chapters=tracks.map((score,i)=>({score,i,from:time(i),to:i+1===tracks.length?total:time(i+1)}));
  return {tracks,cross,total,chapters,compact,bytes:44+wavFormat(compact).bytes(total)};
}

export function mixSrt({chapters}){
  const time=ms=>new Date(ms).toISOString().slice(11,23).replace('.',',');
  return chapters.map(({i,from,to,score})=>
    (i+1)+'\r\n'+time(from)+' --> '+time(to)+'\r\n'+trackNames[score]+'\r\n\r\n').join('');
}

// Linear interpolation of the signals with raised-cosine weights. The
// weights sum to one, so even two identical full-scale sources can't clip.
// One weight per stereo frame preserves left/right alignment.
export function blendPcm(first,second,channels){
  if(!(first instanceof Uint8Array)||!(second instanceof Uint8Array)||first.byteLength!==second.byteLength||
      ![1,2].includes(channels)||first.byteLength%(channels*2)||first.byteLength<channels*4)throw Error('pcm');
  const view=a=>new DataView(a.buffer,a.byteOffset,a.byteLength);
  const a=view(first),b=view(second);
  const out=new DataView(new ArrayBuffer(a.byteLength));
  const frames=a.byteLength/(channels*2);
  for(let i=0;i<frames;i++){
    const w=(1-Math.cos(Math.PI*i/(frames-1)))/2;
    for(let c=0;c<channels;c++){
      const offset=(i*channels+c)*2;
      const x=a.getInt16(offset,true),y=b.getInt16(offset,true);
      out.setInt16(offset,Math.round(x+(y-x)*w),true);
    }
  }
  return out.buffer;
}

export async function renderMix(plan,{signal,progress=()=>{}}={}){
  const {tracks,total,cross,compact,bytes:expected}=mixPlan(plan.tracks,plan.cross/1000,plan.compact);
  const {bytes,header,channels}=wavFormat(compact);
  const overlap=bytes(cross),size=bytes(lengthMs);
  const output=[header(total)];
  const check=()=>{if(signal?.aborted)throw new DOMException('cancelled','AbortError');};
  let tail=null;
  for(const [i,id] of tracks.entries()){
    check();
    progress(i+1,tracks.length,id);
    const raw=new Uint8Array(await makePcm(id,{compact,signal}));
    check();
    if(raw.byteLength!==size)throw Error('incomplete');
    if(tail)output.push(new Blob([blendPcm(tail,raw.subarray(0,overlap),channels)]));
    const end=i===tracks.length-1?size:size-overlap;
    output.push(new Blob([raw.subarray(i?overlap:0,end)]));
    // Copy just the overlap. No full-length waveform or extra decoded
    // recording is retained in memory between tracks.
    tail=end<size?raw.slice(end):null;
    await new Promise(done=>setTimeout(done,0));
  }
  check();
  const file=new Blob(output,{type:'audio/wav'});
  if(file.size!==expected)throw Error('incomplete');
  return file;
}

export function mountMixdown(panel,{on,visible,focusAudio}){
  panel.innerHTML=`<summary>整份歌單存成音檔</summary>
    <section>
      <p>依目前清單順序，每首完整曲目只取一次。若要匯出自排的曲序，請先按「套用歌單」。</p>
      <p data-mix-order></p>
      <label>音質<select data-mix-format>
        <option value="phone">輕量　24 kHz 單聲道</option>
        <option value="full">原音　44.1 kHz 立體聲</option>
      </select></label>
      <label>換曲<select data-mix-fade>
        <option value="0">直接接續</option>
        <option value="2">淡出淡入 2 秒</option>
        <option value="4">淡出淡入 4 秒</option>
      </select></label>
      <strong data-mix-size></strong>
      <p>只在這個畫面製作。換清單、收合面板或離開分頁會中止製作。</p>
      <button type="button" data-mix-start>製作歌單 WAV</button>
      <button type="button" data-mix-abort hidden>取消製作</button>
      <p role="status" data-mix-status></p>
      <p role="alert" data-mix-error></p>
      <div data-mix-output hidden>
        <p data-mix-title></p>
        <time data-mix-clock></time>
        <input type="range" min="0" value="0" step="1" data-mix-seek aria-label="歌單音檔試聽位置">
        <div data-mix-jumps></div>
        <button type="button" data-mix-preview>試聽音檔</button>
        <a data-mix-audio>下載歌單 WAV</a>
        <a data-mix-caption>下載曲名字幕 SRT</a>
        <p>左右滑動調整試聽位置。點曲名可以從換曲前兩秒開始試聽。若手機只開啟播放器，可用系統的儲存功能。</p>
        <button type="button" data-mix-drop>釋放暫存音檔</button>
      </div>
    </section>`;
  const el=k=>panel.querySelector('[data-mix-'+k+']');
  const format=el('format'),fade=el('fade'),status=el('status'),error=el('error'),jumps=el('jumps');
  const start=el('start'),abort=el('abort'),seek=el('seek'),output=el('output');
  const controls={'[data-seek]':seek,'[data-clock]':el('clock'),'[data-subtitle]':el('title'),
    '[data-record=preview]':el('preview')};
  let ids=[],job=null,trial=null,dead=false;
  const live=()=>!dead&&visible()&&panel.open&&panel.isConnected;
  const plan=()=>mixPlan(ids,Number(fade.value),format.value==='phone');
  function inputs(){
    const hasSongs=ids.length>0;
    start.disabled=!hasSongs;
    start.hidden=!!job||!!trial;
    abort.hidden=!job;
    output.hidden=!trial;
    format.disabled=!!job||!hasSongs;
    fade.disabled=!!job||ids.length<2;
  }
  function discard(note=''){
    const old=job;
    job=null;
    old?.abort();
    trial?.destroy();trial=null;
    jumps.replaceChildren();
    for(const id of ['audio','caption']){
      const link=el(id);
      const url=link.getAttribute('href');
      if(url)URL.revokeObjectURL(url);
      link.removeAttribute('href');
      link.removeAttribute('download');
    }
    error.textContent='';
    status.textContent=note;
    inputs();
  }
  const clock=ms=>Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0');
  const size=n=>(n/1000000).toFixed(1)+' MB';
  function describe(){
    el('order').textContent=ids.length?ids.map(k=>trackNames[k]).join('　→　'):'這份清單還沒有歌。';
    const item=ids.length?plan():null;
    el('size').textContent=item?ids.length+' 首　·　'+clock(item.total)+'　·　約 '+size(item.bytes):'';
    inputs();
  }
  function update(tracks){
    if(dead||tracks.length===ids.length&&tracks.every((id,i)=>ids[i]===id))return;
    const changed=!!(job||trial);
    ids=albumTracks(tracks)||[];
    discard(changed?'清單已改變，請重新製作。':'');
    describe();
  }
  function attach(el,file,name){
    el.href=URL.createObjectURL(file);el.download=name;
  }
  async function prepare(){
    if(!live()||!ids.length||job||trial)return;
    discard();
    const item=plan(),control=job=new AbortController();
    inputs();
    try{
      const file=await renderMix(item,{signal:control.signal,progress(i,n,id){
        if(control===job)status.textContent='製作第 '+i+' / '+n+' 首　·　'+trackNames[id];
      }});
      if(job!==control)return;
      if(!live()){discard('製作已中止。');return;}
      seek.max=String(item.total);
      const name='晴雨之間 · '+listCode(item.tracks)+(item.cross?' · '+item.cross/1000+' 秒轉場':'')+(item.compact?' · 輕量':' · 立體聲');
      attach(el('audio'),file,name+'.wav');
      el('audio').textContent='下載歌單 WAV　·　'+size(file.size);
      attach(el('caption'),new Blob([mixSrt(item)],{type:'application/x-subrip;charset=utf-8'}),name+'.srt');
      const preview=listen(selector=>controls[selector],item,file,item.compact,
        ()=>trial===preview&&live(),()=>{error.textContent='此裝置暫時無法試聽，仍可下載音檔。';},
        {authorize:current=>{
          if(!current())return false;
          focusAudio();
          return current();
        }});
      trial=preview;
      for(const part of item.chapters){
        const button=document.createElement('button');
        button.type='button';button.dataset.transition=part.score;
        button.textContent=clock(part.from)+'　'+trackNames[part.score];
        button.addEventListener('click',()=>{
          if(trial!==preview||!live())return;
          preview.pause();
          error.textContent='';
          seek.value=String(Math.max(0,part.from-item.cross/2-2000));
          seek.dispatchEvent(new Event('input'));
          preview.toggle();
        });
        jumps.append(button);
      }
      status.textContent='已完成。請在收合面板前下載。';
      job=null;inputs();
    }catch(e){
      if(job!==control)return;
      discard();
      error.textContent='音檔未完成。可改用輕量音質、減少曲數或換支援 Web Audio 的瀏覽器。';
    }
  }
  function suspend(){
    trial?.pause();
    if(job)discard('已停止製作，回到畫面後可再試一次。');
  }
  on(start,'click',prepare);
  on(abort,'click',()=>{if(job)discard('已取消製作。');});
  on(el('drop'),'click',()=>discard('已釋放暫存音檔。'));
  on(el('preview'),'click',()=>{if(live()){error.textContent='';trial?.toggle();}});
  on(panel,'toggle',()=>{if(!panel.open)discard();});
  for(const field of [format,fade])on(field,'change',()=>{discard();describe();});
  describe();
  return {update,pause(){trial?.pause();},suspend,destroy(){dead=true;discard();}};
}
