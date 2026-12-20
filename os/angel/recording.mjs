// File preparation is local and explicit. Only use the reduced projection of
// an owned episode. Never read or record the live player, capture a microphone,
// fetch outside music, synthesise speech or store a binary master in the DB.
import {renderWav,wavFormat} from '../air/wav.mjs';
import {trackNames,lengthMs} from '../air/music.mjs';
import {validPacket,programme,subtitles,filename} from '../air/program-file.mjs';

const supported=()=>!!(globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext);
const time=ms=>Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0');
const unchanged=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const stopped=()=>new DOMException('cancelled','AbortError');

export function review(row){
  if(!row||row.v!==1||!['studio','special'].includes(row.kind)||
    !Number.isSafeInteger(row.at)||!Number.isSafeInteger(row.stationAt))return null;
  const source=validPacket({type:'warmth.fm.program',version:1,title:row.title,parts:row.parts});
  const item=source&&programme(source);
  if(!item)return null;
  const ai=row.kind==='special';
  const chapters=item.chapters.map(c=>({...c,text:ai&&c.text?'[AI 生成] '+c.text:c.text}));
  const name='ANGEL FM - '+(ai?'AI 字幕 - ':'')+filename(item.title).slice(0,-8);
  const songs=chapters.filter(c=>c.score).length;
  const silence=item.total-songs*lengthMs;
  return {...item,name,ai,chapters,songs,silence,srt:subtitles({chapters})};
}

export async function openRecording({AN,box,id,sid,current,visible}){
  const path='/api/an/rooms/'+encodeURIComponent(id)+'/fm/recording/'+encodeURIComponent(sid);
  const alive=()=>current()&&box.isConnected&&AN.sheetOpen()&&AN.sheetEl.contains(box);
  const read=()=>AN.api(path);
  const source=await read();
  if(!alive())return;
  const item=review(source);
  if(!item)throw Error('請重開電台核對這一集。');
  const esc=AN.esc;
  const note=item.silence?'只有字幕的段落會留白 '+Number((item.silence/1000).toFixed(2))+' 秒，方便對照字幕。':'';
  const option=(key,label,compact)=>'<option value="'+key+'">'+label+' · '+
    ((44+wavFormat(compact).bytes(item.total))/1000000).toFixed(1)+' MB</option>';
  const button=(op,label,kind='')=>'<button type="button" data-record="'+op+'" class="'+kind+'">'+label+'</button>';
  box.innerHTML='<section class="fm-editor fm-recording" data-no-press>'+
    '<div class="fm-e-head"><strong>'+esc(item.title)+'</strong><span>'+(item.ai?'AI 生成字幕':'我自編')+'</span></div>'+
    '<p>'+item.chapters.length+' 段 · '+item.songs+' 首 · 約 '+time(item.total)+'</p>'+
    '<p class="an-hint">請先核對檔名及字幕裡的私人資訊。檔案會下載到裝置，不會自動分享。'+
    (item.songs?'WAV 只含原創配樂，不含人聲。'+note:'這一集只有文字，可下載字幕。')+'</p>'+
    '<details><summary>查看段落和字幕</summary><ol>'+item.chapters.map(c=>
      '<li><span>'+time(c.from)+' – '+time(c.to)+'</span><b>'+esc(c.score?trackNames[c.score]:'只有字幕')+
      '</b>'+(c.text?'<p>'+esc(c.text)+'</p>':'')+'</li>').join('')+'</ol></details>'+
    '<p data-issue role="alert"></p>'+
    (item.songs&&supported()?'<label>音檔品質<select data-format>'+
      option('mobile','手機版 · 24 kHz 單聲道',true)+option('stereo','立體聲 · 44.1 kHz',false)+
      '</select></label><div class="fm-e-tools" data-setup>'+button('render','準備 WAV 音檔','is-main')+'</div>'+
      '<div data-output hidden><div class="fm-e-tools">'+button('preview','試聽音檔')+
      '<span data-clock></span></div><input type="range" data-seek min="0" max="'+item.total+'" step="10" value="0" aria-label="音檔位置">'+
      '<p data-subtitle dir="auto"></p>'+
      '<div class="fm-e-tools">'+button('wav','下載 WAV','is-main')+'</div></div>':
      item.songs?'<p>這個瀏覽器無法製作音檔。可用支援離線音訊處理的瀏覽器開啟。</p>':'')+
    '<p role="status" data-status></p><div class="fm-e-tools" data-cancel hidden>'+button('cancel','取消準備')+'</div>'+
    (item.srt?'<div class="fm-e-tools">'+button('srt','下載字幕 SRT')+'</div><details><summary>無法下載時，查看或複製 SRT</summary>'+
      '<textarea aria-label="SRT 字幕" readonly>'+esc(item.srt)+'</textarea></details>':'')+
    '<small>檔名使用「'+esc(item.name)+'」。音檔與字幕分開下載。手機瀏覽器可能要求另存檔案。</small></section>';
  const root=box.firstElementChild,q=sel=>root.querySelector(sel),select=q('[data-format]');
  const status=q('[data-status]'),issue=q('[data-issue]'),cancel=q('[data-cancel]');
  const events=new AbortController(),urls=new Set();
  let busy=null,file=null,retired=false,player=null;
  function clear(){
    player?.destroy();player=null;
    if(select){
      q('[data-output]').hidden=true;
      q('[data-setup]').hidden=false;
    }
    file=null;status.textContent='';
  }
  function lock(on){
    root.setAttribute('aria-busy',String(on));
    for(const el of root.querySelectorAll('select,button:not([data-record="cancel"])'))el.disabled=on||retired;
    cancel.hidden=!on;
  }
  function stop(){
    const making=!!busy;
    busy?.abort();busy=null;
    clear();lock(false);
    if(making)status.textContent='已取消，未下載檔案。';
  }
  function close(){
    if(events.signal.aborted)return;
    events.abort();observer.disconnect();off?.();
    stop();
    for(const u of urls)URL.revokeObjectURL(u);
    urls.clear();
    root.replaceChildren();
  }
  const observer=new MutationObserver(()=>{if(!alive())close();});
  let off;
  observer.observe(AN.sheetEl,{childList:true,attributes:true,attributeFilter:['class','hidden']});
  off=AN.W?.onOwnerChange?.(close);
  for(const type of ['wos:covered','wos:hidden'])document.addEventListener(type,stop,{signal:events.signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();},{signal:events.signal});
  window.addEventListener('pagehide',stop,{signal:events.signal});
  select?.addEventListener('change',()=>{stop();issue.textContent='';});
  const valid=controller=>busy===controller&&alive()&&visible()&&!controller.signal.aborted;
  async function confirm(controller){
    let fresh;
    try{fresh=await read();}
    catch(e){if([403,404,409].includes(e?.status))retired=true;throw e;}
    if(!valid(controller))throw stopped();
    if(!unchanged(source,fresh)){retired=true;throw Error('stale');}
  }
  function save(blob,ext){
    const href=URL.createObjectURL(blob);
    urls.add(href);
    const a=document.createElement('a');
    a.download=item.name+ext;a.href=href;
    root.appendChild(a);a.click();a.remove();
    setTimeout(()=>{if(urls.delete(href))URL.revokeObjectURL(href);},30000);
    status.textContent='已請瀏覽器開啟 '+ext+' 下載，請確認裝置的下載紀錄。';
  }
  root.addEventListener('click',async e=>{
    const action=e.target.closest('[data-record]')?.dataset.record;
    if(!action||retired||!alive()||!visible())return;
    if(action==='cancel'){stop();return;}
    if(action==='preview'&&!busy){player?.toggle();return;}
    if(busy)return;
    const job=busy=new AbortController();
    lock(true);issue.textContent='';status.textContent='正在核對節目…';
    try{
      await confirm(job);
      if(action==='srt'&&item.srt){
        save(new Blob([item.srt],{type:'application/x-subrip;charset=utf-8'}),'.srt');
      }else if(action==='wav'&&file){
        save(file,'.wav');
      }else if(action==='render'&&select){
        clear();
        const compact=select.value==='mobile';
        const result=await renderWav(item,{compact,signal:job.signal,progress(i,n,key){
          if(!valid(job))throw stopped();
          status.textContent='準備第 '+i+' / '+n+' 段 · '+(key?trackNames[key]:'字幕留白');
        }});
        if(!valid(job))return;
        await confirm(job);
        file=result;
        player=listen(q,item,file,compact,()=>alive()&&visible()&&!retired,()=>{
          issue.textContent='此瀏覽器無法試聽。可以下載 WAV 後用裝置的播放器開啟。';
        });
        q('[data-setup]').hidden=true;q('[data-output]').hidden=false;
        status.textContent='已準備 '+(file.size/1000000).toFixed(1)+' MB，可以試聽或下載。';
      }
    }catch(e){
      if(!valid(job))return;
      clear();
      if(retired){
        // A changed or removed source may not leave a copyable transcript.
        for(const el of root.querySelectorAll('details,small,.fm-e-head'))el.remove();
      }
      issue.textContent=retired?'這一集已變更或無法存取。請關閉後重新核對。':
        '本次無法完成。請檢查可用空間和瀏覽器支援，或稍後再試。';
    }finally{
      if(busy===job){busy=null;lock(false);}
    }
  });
  lock(false);
}

// Preview the exact PCM file. Read at most two seconds per block instead
// of handing a long Blob to a native media element or decoding it all at once.
function listen(q,item,file,compact,visible,failed){
  const {rate,channels,stride}=wavFormat(compact);
  const frames=(file.size-44)/stride;
  const seek=q('[data-seek]'),clock=q('[data-clock]'),caption=q('[data-subtitle]');
  const toggle=q('[data-record=preview]');
  let at=0,job=null,restart=false,dead=false;
  function paint(){
    const ms=Math.floor(1000*at/rate);
    const stamp=time(ms)+' / '+time(item.total);
    seek.value=String(ms);
    if(clock.textContent!==stamp){clock.textContent=stamp;seek.setAttribute('aria-valuetext',stamp);}
    const part=item.chapters.find(c=>ms>=c.from&&ms<c.to);
    const line=part?.text||trackNames[part?.score]||'';
    if(caption.textContent!==line)caption.textContent=line;
    const label=job?'暫停試聽':at===frames?'再聽一次':at?'繼續試聽':'試聽音檔';
    if(toggle.textContent!==label)toggle.textContent=label;
  }
  function stop(){
    const prev=job;
    job=null;
    if(prev){
      clearInterval(prev.tick);
      clearTimeout(prev.startup);
      prev.ctx.close().catch(()=>{});
    }
    paint();
  }
  function reject(j){
    if(job!==j)return;
    stop();
    if(!dead&&visible())failed();
  }
  async function fill(j){
    if(j.reading||j.cursor>=frames)return;
    j.reading=true;
    const ctx=j.ctx;
    try{
      while(job===j&&j.cursor<frames&&(j.origin===null||j.origin+j.cursor/rate<ctx.currentTime+1.1)){
        const n=Math.min(2*rate,frames-j.cursor),start=44+stride*j.cursor;
        const raw=await file.slice(start,start+n*stride).arrayBuffer();
        if(job!==j)return;
        if(!visible()||raw.byteLength!==n*stride)throw Error('read');
        const pcm=new DataView(raw),chunk=ctx.createBuffer(channels,n,rate);
        for(let ch=0;ch<channels;ch++){
          const data=chunk.getChannelData(ch);
          for(let i=0;i<n;i++)data[i]=pcm.getInt16(i*stride+ch*2,true)/32768;
        }
        const source=ctx.createBufferSource();
        source.buffer=chunk;
        source.connect(ctx.destination);
        const earliest=ctx.currentTime+.035;
        if(j.origin===null||j.origin+j.cursor/rate<earliest)
          j.origin=earliest-j.cursor/rate;
        source.start(j.origin+j.cursor/rate);
        j.cursor+=n;
        clearTimeout(j.startup);
      }
    }catch{reject(j);}
    finally{j.reading=false;}
  }
  function tick(j){
    if(job!==j)return;
    if(!visible()||j.ctx.state!=='running'){reject(j);return;}
    if(j.origin!==null)at=Math.min(j.cursor,Math.max(at,Math.floor((j.ctx.currentTime-j.origin)*rate)));
    if(at>=frames){stop();return;}
    paint();fill(j);
  }
  async function play(){
    if(job||dead||!visible())return;
    if(at===frames)at=0;
    let j;
    try{
      const ctx=new (globalThis.AudioContext||globalThis.webkitAudioContext)();
      j=job={ctx,cursor:at,origin:null,reading:false};
      j.startup=setTimeout(()=>reject(j),7000);
      paint();
      await ctx.resume();
      if(job!==j)return;
      if(ctx.state!=='running'){reject(j);return;}
      j.tick=setInterval(()=>tick(j),125);
      tick(j);
    }catch{if(j)reject(j);else failed();}
  }
  seek.oninput=()=>{
    const ms=Number(seek.value);
    if(job){restart=true;stop();}
    at=Math.max(0,Math.min(frames,Math.round(ms*rate/1000)));
    paint();
  };
  seek.onchange=()=>{
    if(restart&&at<frames)play();
    restart=false;
  };
  paint();
  return {
    toggle(){restart=false;if(job)stop();else play();},
    destroy(){dead=true;stop();seek.oninput=seek.onchange=null;caption.textContent='';}
  };
}
