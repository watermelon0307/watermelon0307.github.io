// A portable, single-document reader. It runs with no profile, storage,
// service worker or network access. Mix only explicitly selected WAV files.
import {ScorePlayer,trackNames,lengthMs} from './music.mjs';
import {wavFormat,listen} from './wav.mjs';
import {renderWithTakes,voiceDesk} from './voiceover.mjs';
import {filename,serialize,validPacket,programme,subtitles} from './program-file.mjs';

export function mountReader(example){
  const el=id=>document.getElementById(id);
  const put=(id,text)=>{el(id).textContent=text;};
  const mmss=ms=>new Date(ms).toISOString().slice(14,19);
  const notify=text=>put('notice',text);
  const player=new ScorePlayer(advance,2.5);
  const seek=el('seek'),play=el('play'),list=el('chapters');
  let doc,show,current,at=0,origin=0,playing=false,sounding=false,busy=false;
  let generation=0,timer,drag=false,loading=0;
  const now=()=>player.context?player.context.currentTime*1000:performance.now();
  const clock=()=>playing?Math.min(show.total,Math.max(0,now()-origin)):at;
  const chapter=()=>show.chapters.find(c=>c.to>at)||show.chapters.at(-1);
  function position(){
    seek.value=String(Math.floor(at));
    const value=mmss(at)+' / '+mmss(show.total);
    if(value!==el('times').textContent){
      put('times',value);
      seek.setAttribute('aria-valuetext',value);
    }
  }
  function select(){
    const c=chapter();
    if(current!==c){
      current=c;
      put('index','第 '+(c.i+1)+' 段　/　'+show.chapters.length);
      put('score',trackNames[c.score]||'純字幕');
      put('text',c.text||'純音樂');
      el('previous').disabled=c.i===0;
      el('next').disabled=c.i===show.chapters.length-1;
      [...list.children].forEach((b,i)=>{
        if(i===c.i)b.setAttribute('aria-current','true');
        else b.removeAttribute('aria-current');
      });
    }
    position();
  }
  function sync(){
    if(!playing||!sounding||!current.score){player.stop();return;}
    player.sync({seq:current.i,track:current.score,cue:new Date(0).toISOString(),lengthMs},at-current.from);
  }
  function pause(message,freeze=false){
    generation++;
    clearInterval(timer);
    if(!freeze)at=clock();
    playing=busy=drag=false;
    player.release();
    select();
    put('play',at>=show.total?'重新播放':at?'繼續播放':'播放節目');
    put('status',message);
  }
  function advance(){
    if(!playing||drag)return;
    const c=current;
    at=clock();
    if(at>=show.total){pause('本期播畢。',true);return;}
    if(sounding&&player.context?.state!=='running'){
      pause('配樂已中斷。按繼續播放試試。',true);return;
    }
    select();
    if(c!==current)sync();
  }
  function jump(ms){
    if(busy)pause('已定位到選取的段落。');
    drag=false;
    at=Math.min(show.total,Math.max(0,ms));
    if(at>=show.total){pause('已到節目末尾。',true);return;}
    select();
    if(playing){origin=now()-at;player.stop();sync();}
    else put('play',at?'從這裡播':'播放節目');
  }
  play.onclick=async()=>{
    if(busy||playing){pause('已暫停。');return;}
    preview?.pause();
    if(at>=show.total)jump(0);
    const id=++generation;
    busy=true;
    put('play','取消載入');
    put('status','準備播放…');
    if(sounding){
      try{
        if(!await player.enable()||id!==generation)return;
        player.volume(+el('level').value);
      }catch{
        if(id===generation)pause('配樂無法啟動。請允許瀏覽器播放聲音，再試一次。');
        return;
      }
    }
    if(document.hidden){pause('回到這一頁再按播放。');return;}
    busy=false;
    playing=true;
    origin=now()-at;
    sync();
    timer=setInterval(advance,125);
    put('play','暫停');
    put('status',sounding?'配樂與字幕播放中。離開這一頁會暫停。':'字幕播放中，這一期沒有配樂。');
  };
  seek.oninput=()=>{
    if(busy)pause('已暫停。');
    if(!drag){drag=true;player.stop();}
    at=+seek.value;select();
  };
  seek.onchange=()=>jump(+seek.value);
  seek.onblur=seek.onpointercancel=()=>{if(drag)jump(+seek.value);};
  el('previous').onclick=()=>jump(show.chapters[current.i-1]?.from||0);
  el('next').onclick=()=>jump(show.chapters[current.i+1]?.from??show.total);
  el('reset').onclick=()=>jump(0);
  el('level').oninput=e=>{player.volume(+e.target.value);put('loud',e.target.value+'%');};
  const leave=()=>{
    if(playing||busy)pause('已暫停。按播放再繼續。',drag);
    if(build||audioFile)discard('頁面已收起，請重新準備音檔。');
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();});
  window.addEventListener('pagehide',leave);

  function render(file,isExample=false){
    const clean=validPacket(file),data=clean&&programme(clean);
    if(!clean)throw Error('invalid');
    if(!data)throw Error('unfinished');
    if(show)pause('');
    el('copy').value='';
    el('copy').hidden=true;
    doc=clean;
    show=data;
    current=null;
    at=0;
    seek.max=String(data.total);
    put('kind',isExample?'海岸短篇　•　01':'我的節目');
    put('title',show.title);
    put('count',data.chapters.length+' 段・'+mmss(show.total));
    el('example').hidden=isExample;
    el('captions').disabled=!data.chapters.some(c=>c.text);
    sounding=data.chapters.some(c=>c.score);
    el('recording').open=false;
    el('recording').hidden=false;
    desk?.destroy();
    desk=voiceDesk(el('voiceDesk'),show,{
      alive:()=>show===data,
      selected:()=>{if(section)discard();},
      changed:()=>discard()
    });
    el('voiceDesk').querySelector('[data-take-build]').onclick=()=>prepare(true);
    discard();
    el('level').disabled=!sounding;
    put('status',sounding?'按播放開始。配樂搭配字幕，沒有語音。':'按播放開始。這一期只有字幕。');
    put('play','播放節目');
    list.replaceChildren();
    for(const c of data.chapters){
      const b=document.createElement('button'),time=document.createElement('span');
      const detail=document.createElement('span'),excerpt=document.createElement('span');
      time.className='time';
      time.textContent=mmss(c.from);
      detail.className='detail';
      detail.textContent=(c.i+1)+'　'+(trackNames[c.score]||'純字幕');
      const chars=Array.from(c.text);
      excerpt.dir='auto';
      excerpt.textContent=chars.slice(0,26).join('')+(chars.length>26?'…':'')||'純音樂';
      detail.append(excerpt);
      b.append(time,detail);
      b.onclick=()=>{jump(c.from);play.focus();};
      list.append(b);
    }
    select();
  }
  el('open').onclick=()=>el('file').click();
  el('example').onclick=()=>{loading++;render(example,true);notify('');play.focus();};
  function loadText(text){
    try{
      if(text.length>65536||new TextEncoder().encode(text).length>65536){
        notify('請使用 64 KiB 以內的節目稿。');return;
      }
      render(JSON.parse(text));
      notify('已開啟節目，按播放開始。');
      play.focus();
    }catch(err){
      notify(err.message==='unfinished'?'請先在餘溫填好標題與所有段落，再匯出。':'無法開啟這份內容。請使用餘溫匯出的 .fm.json 節目稿。');
    }
  }
  el('read').onclick=()=>{loading++;loadText(el('pasted').value);};
  el('show').onclick=()=>{
    const copy=el('copy');
    copy.value=serialize(doc);
    copy.hidden=false;
    copy.focus();
    copy.select();
    notify('已選取目前的稿件，請使用裝置的複製功能。');
  };
  el('file').onchange=async e=>{
    const file=e.target.files[0];
    e.target.value='';
    if(!file)return;
    const key=++loading;
    if(!file.size||file.size>65536){notify('請選擇 64 KiB 以內的節目稿。');return;}
    notify('正在檢查節目稿…');
    try{
      const bytes=await file.arrayBuffer();
      if(key!==loading)return;
      loadText(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
    }catch{
      if(key!==loading)return;
      el('editor').open=true;
      notify('瀏覽器無法讀取檔案，請改用文字匯入，貼上完整的節目稿。');
    }
  };
  function save(text,name,type){
    const link=document.createElement('a');
    link.download=name;
    link.href=URL.createObjectURL(new Blob([text],{type}));
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(link.href),45000);
    notify('已送出下載請求。若沒有檔案，請改用瀏覽器開啟。');
  }
  let build=null,audioFile=null,desk=null,preview=null,section=null;
  const compact=()=>el('quality').value==='mobile';
  function discard(message=''){
    build?.abort();build=null;
    preview?.destroy();preview=null;
    el('mix').hidden=true;
    audioFile=null;section=null;
    desk?.complete(false);
    el('download').hidden=el('abort').hidden=true;
    const supported=!sounding||!!(globalThis.OfflineAudioContext||globalThis.webkitOfflineAudioContext);
    el('quality').disabled=el('voiceDesk').hidden=!supported;
    desk?.lock(false);
    el('prepare').hidden=!supported||(!sounding&&!desk?.size);
    el('prepare').disabled=!!desk?.busy;
    put('prepare',desk?.size?'準備含旁白的 WAV':'準備 WAV 音檔');
    const size=44+wavFormat(compact()).bytes(show.total);
    const silence=desk.silentMs();
    put('wavInfo',mmss(show.total)+'　·　約 '+(size/1e6).toFixed(1)+' MB'+
      (silence?'　·　留白 '+Number((silence/1000).toFixed(3))+' 秒':''));
    put('wavStatus',supported?(message||(!sounding&&!desk?.size?'先選取旁白，再準備音檔。':'')):'這個瀏覽器無法製作 WAV。仍可下載稿件和字幕。');
  }
  el('quality').onchange=()=>{discard();notify('');};
  el('abort').onclick=()=>{discard('已取消，沒有下載。');el('prepare').focus();};
  el('recording').ontoggle=()=>{
    if(el('recording').open)return;
    preview?.pause();
    if(build)discard('已取消。');
  };
  el('hear').onclick=()=>{
    if(!preview||build||desk.busy||document.hidden)return;
    if(busy||playing)pause('試聽匯出音檔時，原節目會暫停。');
    preview?.toggle();
  };
  el('prepare').onclick=()=>prepare(false);
  el('entry').onclick=()=>{if(preview&&section)preview.cue();};
  async function prepare(partial){
    if(build||desk.busy||(!sounding&&!desk.size)||document.hidden)return;
    notify('');
    const original=show;
    discard();
    const job=build=new AbortController();
    el('prepare').hidden=el('quality').disabled=true;
    el('abort').hidden=false;
    try{
      section=partial?desk.section():null;
      const source=section?.item||original;
      const takes=section?.takes||desk.snapshot();
      desk.lock(true);
      const file=await renderWithTakes(source,takes,{compact:compact(),signal:job.signal,progress(i,n,score,mixing){
        if(job!==build)return;
        put('wavStatus',(section?'準備第 '+(section.index+1)+' 段試聽':'準備第 '+i+' / '+n+' 段')+
          ' · '+(mixing?'合成旁白':score?trackNames[score]:'字幕留白'));
      }});
      if(job!==build||original!==show)return;
      if(document.hidden){discard();return;}
      const q=selector=>el('mix').querySelector(selector);
      q('[data-seek]').max=String(source.total);
      q('[data-seek]').setAttribute('aria-label',partial?'本段試聽位置':'準備好的 WAV 播放位置');
      const trial=section;
      const rendered=listen(q,source,file,compact(),
        ()=>preview===rendered&&show===original&&!document.hidden&&el('recording').open,
        ()=>put('wavStatus','試聽中斷。請再試一次。'),{cue:trial?.cue});
      preview=rendered;
      build=null;audioFile=partial?null:file;
      el('entry').hidden=q('[data-trial-label]').hidden=!partial;
      q('[data-trial-label]').textContent=trial?.label||'';
      el('mix').hidden=false;
      desk.complete(!partial);
      desk.lock(false);
      el('abort').hidden=true;
      el('quality').disabled=false;
      el('prepare').hidden=!partial;
      el('download').hidden=partial;
      put('wavStatus',partial?'只有這一段。確認後請按「準備含旁白的 WAV」製作整集。':
        '已準備好。'+(takes.size?'含 '+takes.size+' 段旁白。':'')+'請按「下載 WAV」儲存到裝置。');
      if(el('recording').open){
        el('hear').focus({preventScroll:true});
        if(partial)el('mix').scrollIntoView({block:'nearest'});
      }
    }catch{
      if(build===job)discard('無法製作音檔。請重試，或改選手機版。');
    }
  }
  el('download').onclick=()=>{
    if(!audioFile||build||desk.busy||document.hidden)return;
    save(audioFile,filename(doc.title).slice(0,-8)+'.wav','audio/wav');
    put('wavStatus','已送出 WAV 下載請求。若沒有檔案，請用瀏覽器開啟。');
    notify('');
  };
  el('save').onclick=()=>save(serialize(doc),filename(doc.title),'application/json;charset=utf-8');
  el('captions').onclick=()=>save(subtitles(show),filename(doc.title).slice(0,-8)+'.srt','application/x-subrip;charset=utf-8');
  render(example,true);
}
