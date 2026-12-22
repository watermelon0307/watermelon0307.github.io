// File preparation is local and explicit. Only use the reduced projection of
// an owned episode. Never read or record the live player, capture a microphone,
// fetch outside music, synthesise speech or store a binary master in the DB.
import {wavFormat,listen} from '../air/wav.mjs';
import {renderWithTakes,voiceDesk} from '../air/voiceover.mjs';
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
  const note=item.silence?' 未加入旁白時，純字幕段落會留白 '+Number((item.silence/1000).toFixed(2))+' 秒，方便對照字幕。':'';
  const option=(key,label,compact)=>'<option value="'+key+'">'+label+' · '+
    ((44+wavFormat(compact).bytes(item.total))/1000000).toFixed(1)+' MB</option>';
  const button=(op,label,kind='')=>'<button type="button" data-record="'+op+'" class="'+kind+'">'+label+'</button>';
  box.innerHTML='<section class="fm-editor fm-recording" data-no-press>'+
    '<div class="fm-e-head"><strong>'+esc(item.title)+'</strong><span>'+(item.ai?'AI 生成字幕':'我自編')+'</span></div>'+
    '<p>'+item.chapters.length+' 段 · '+item.songs+' 首 · 約 '+time(item.total)+'</p>'+
    '<p class="an-hint">請先核對檔名及字幕裡的私人資訊。檔案會下載到裝置，不會自動分享。'+
    (item.songs?'預設只匯出原創配樂。'+note:'這一集只有文字，可下載字幕。加入旁白後也能匯出音檔。')+'</p>'+
    '<details><summary>查看段落和字幕</summary><ol>'+item.chapters.map(c=>
      '<li><span>'+time(c.from)+' – '+time(c.to)+'</span><b>'+esc(c.score?trackNames[c.score]:'只有字幕')+
      '</b>'+(c.text?'<p>'+esc(c.text)+'</p>':'')+'</li>').join('')+'</ol></details>'+
    '<p data-issue role="alert"></p>'+
    ((supported()||!item.songs)?'<div data-desk></div><label>音檔品質<select data-format>'+
      option('mobile','手機版 · 24 kHz 單聲道',true)+option('stereo','立體聲 · 44.1 kHz',false)+
      '</select></label><div class="fm-e-tools" data-setup>'+button('render','準備 WAV 音檔','is-main')+'</div>'+
      '<div data-output hidden><p data-trial-label hidden></p><div class="fm-e-tools">'+
      '<button type="button" data-record="entry" hidden>回到進場前</button>'+button('preview','試聽音檔')+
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
  let busy=null,file=null,retired=false,player=null,trial=null;
  const desk=select?voiceDesk(q('[data-desk]'),item,{alive,selected(){if(trial)clear();},changed(){
    clear();
    issue.textContent='';
    lock(false);
  }}):null;
  function clear(){
    player?.destroy();player=null;
    if(select){
      q('[data-output]').hidden=true;
      q('[data-setup]').hidden=false;
    }
    trial=null;file=null;status.textContent='';
    desk?.complete(false);
  }
  function lock(on){
    root.setAttribute('aria-busy',String(on));
    for(const el of root.querySelectorAll('select,button:not([data-record="cancel"])'))el.disabled=on||retired;
    cancel.hidden=!on;
    if(desk&&!retired){
      desk.lock(on);
      const prepare=q('[data-record=render]');
      prepare.hidden=!item.songs&&!desk.size;
      prepare.disabled=on||desk.busy;
      prepare.textContent=desk.size?'準備含旁白的 WAV':'準備 WAV 音檔';
    }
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
    desk?.destroy();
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
  async function verify(isCurrent){
    let fresh;
    try{fresh=await read();}
    catch(e){
      if(isCurrent()&&[403,404,409].includes(e?.status))retired=true;
      throw e;
    }
    if(!isCurrent())throw stopped();
    if(!unchanged(source,fresh)){retired=true;throw Error('stale');}
  }
  const confirm=controller=>verify(()=>valid(controller));
  function rejectSource(){
    clear();
    if(retired){
      desk?.destroy();
      // A changed or removed source may not leave a copyable transcript.
      for(const el of root.querySelectorAll('details,small,.fm-e-head'))el.remove();
      lock(false);
    }
    issue.textContent=retired?'這一集已變更或無法存取。請關閉後重新核對。':
      '本次無法完成。請檢查可用空間和瀏覽器支援，或稍後再試。';
  }
  async function authorize(isCurrent){
    try{await verify(isCurrent);return isCurrent();}
    catch{if(isCurrent()||retired&&alive())rejectSource();return false;}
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
    if(action==='preview'&&!busy){AN.W?.host?.music?.stopRadio?.();player?.toggle();return;}
    if(action==='entry'){if(!busy&&trial)player?.cue();return;}
    if(busy||desk?.busy)return;
    const partial=action==='trial';
    if(partial&&(!desk||file||!desk.size))return;
    let part;
    try{part=partial?desk.section():null;}
    catch{issue.textContent='請先選擇有旁白的段落。';return;}
    player?.pause();
    const job=busy=new AbortController();
    lock(true);issue.textContent='';status.textContent='正在核對節目…';
    try{
      await confirm(job);
      if(action==='srt'&&item.srt){
        save(new Blob([item.srt],{type:'application/x-subrip;charset=utf-8'}),'.srt');
      }else if(action==='wav'&&file){
        save(file,'.wav');
      }else if((action==='render'||partial)&&select&&(item.songs||desk.size)){
        clear();
        const compact=select.value==='mobile';
        const timeline=part?.item||item;
        const result=await renderWithTakes(timeline,part?.takes||desk.snapshot(),{compact,signal:job.signal,progress(i,n,key,mixing){
          if(!valid(job))throw stopped();
          status.textContent=(part?'準備第 '+(part.index+1)+' 段試聽':'準備第 '+i+' / '+n+' 段')+
            ' · '+(mixing?'合成旁白':key?trackNames[key]:'字幕留白');
        }});
        if(!valid(job))return;
        await confirm(job);
        if(!valid(job))return;
        trial=part;
        // A rehearsal has no path to save(): only the full file is kept.
        file=partial?null:result;
        desk.complete(!partial);
        q('[data-seek]').max=String(timeline.total);
        q('[data-seek]').setAttribute('aria-label',partial?'本段試聽位置':'音檔位置');
        q('[data-record=entry]').hidden=q('[data-trial-label]').hidden=!partial;
        q('[data-trial-label]').textContent=part?.label||'';
        q('[data-record=wav]').hidden=partial;
        player=listen(q,timeline,result,compact,()=>alive()&&visible()&&!retired,()=>{
          issue.textContent='此瀏覽器無法試聽。可以下載整集 WAV 後用裝置的播放器開啟。';
        },{cue:part?.cue,authorize});
        q('[data-setup]').hidden=!partial;q('[data-output]').hidden=false;
        status.textContent=partial?'只有這一段。確認後請按「準備含旁白的 WAV」製作整集。':
          '已準備 '+(file.size/1000000).toFixed(1)+' MB'+(desk.size?'，含 '+desk.size+' 段旁白':'')+'，可以試聽或下載。';
        if(partial)q('[data-output]').scrollIntoView({block:'nearest'});
      }
    }catch(e){
      if(!valid(job))return;
      rejectSource();
    }finally{
      if(busy===job){busy=null;lock(false);}
    }
  });
  lock(false);
}
