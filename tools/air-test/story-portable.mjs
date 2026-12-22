// Compiled into the public reader only. This source and the embedded
// template are part of the static build. Never serialize the current
// DOM, browser bookmarks, a URL parameter or a local file into the export.
const standalone=null/*OFFLINE_TEMPLATE*/;
function packageRadio(first,recordings,collection){
  if(first!==storyById(first.id)||recordings.length!==(collection?storyList().length:1))throw Error('episode');
  const [start,end]=standalone
    .replace('EPISODE_TITLE',()=>first.title)
    .replace('EPISODE_LEAD',()=>first.lead)
    .replace('EPISODE_ID',()=>first.id)
    .split('"EPISODE_AUDIO"');
  // Emit separate Blob parts. Avoid a 15 MB JSON string and an additional
  // copy of the whole HTML document on a phone. Only originalBytes() and
  // playable() supply these base64 strings, never a user-selected file.
  const parts=[start,collection?'[':''];
  for(const [n,audio] of recordings.entries()){
    if(!audio.startsWith('data:audio/mpeg;base64,'))throw Error('damaged');
    parts.push(n?',"' : '"',audio,'"');
  }
  parts.push(collection?']':'',end);
  return new Blob(parts,{type:'text/html;charset=utf-8'});
}

function portablePanel(target,{id,current}){
  let closed=false,busy=false,task,timeout,link='',pauseRequested=false;
  const story=storyById(id),all=storyList();
  const ready=[];
  const available=()=>!closed&&current();
  target.hidden=false;
  target.innerHTML=`<div class="af-storeButtons">
      <button type="button" data-pack="prepare">製作本集離線版</button>
      <button type="button" data-pack="series">製作三集離線版</button>
      <button type="button" data-pack="pause" hidden>暫停</button>
      <button type="button" data-pack="cancel" hidden>取消</button>
      <a data-pack="save" hidden>下載單檔 HTML</a>
      <button type="button" data-pack="forget" hidden>清除暫存</button>
    </div>
    <small data-pack-info role="status"></small>`;
  const item=k=>target.querySelector('[data-pack="'+k+'"]');
  const prepare=item('prepare'),series=item('series'),pause=item('pause');
  const save=item('save'),cancel=item('cancel'),forget=item('forget');
  const notice=target.querySelector('[data-pack-info]');
  const note=text=>{notice.textContent=text;};
  const label='含原版聲音、字幕和播放器。載入本集約 3.8 MB，三集約 11.5 MB。檔案不含書籤或個人資料。';
  function release(){
    ready.length=0;
    if(link)URL.revokeObjectURL(link);
    link='';
    save.removeAttribute('href');
    save.removeAttribute('download');
  }
  function controls(){
    prepare.hidden=busy||!!link||!!ready.length;
    series.hidden=busy||!!link;
    series.textContent=ready.length?'從第 '+(ready.length+1)+' 集繼續':'製作三集離線版';
    cancel.hidden=!busy;
    pause.hidden=!busy||!ready.length;
    save.hidden=!link;
    forget.hidden=busy||!link&&!ready.length;
  }
  function reset(){
    if(busy)return;
    release();
    controls();
    note(label);
  }
  function abort(){task?.abort();}
  function hold(){
    if(!busy||!ready.length||task?.signal.aborted)return;
    pauseRequested=true;
    abort();
  }
  async function make(event){
    if(!available()||document.hidden||busy||link)return;
    const collection=event.currentTarget===series;
    if(ready.length&&!collection)return;
    const list=collection?all:[story];
    const controller=task=new AbortController();
    const {signal}=controller;
    pauseRequested=false;
    busy=true;
    controls();
    let expired=false;
    try{
      for(let i=ready.length;i<list.length;i++){
        const episode=list[i],prefix=collection?'第 '+(i+1)+' / '+list.length+' 集　':'';
        let last=-1;
        controls();
        note(prefix+'正在讀取公開音檔…');
        timeout=setTimeout(()=>{expired=true;controller.abort();},60000);
        const url=new URL('../os/air/'+episode.src,location.href);
        if(!/^https?:$/.test(url.protocol)||url.origin!==location.origin)throw Error('network');
        const bytes=await originalBytes(episode,url.href,{signal,progress(n,total){
          if(!available())return;
          const value=Math.floor(100*n/total);
          if(value===last)return;
          last=value;
          note(prefix+(value===100?'正在核對原版音檔…':'正在載入　'+value+'%'));
        }});
        clearTimeout(timeout);
        if(!available())return;
        checked(signal);
        note(prefix+'正在組合字幕與聲音…');
        const audio=await playable(bytes);
        if(!available())return;
        checked(signal);
        ready.push(audio);
      }
      const file=packageRadio(list[0],ready,collection);
      link=URL.createObjectURL(file);
      ready.length=0;
      save.href=link;
      save.textContent='下載單檔 HTML　·　'+(file.size/1e6).toFixed(1)+' MB';
      save.download='ANGEL FM '+(collection?'潮線郵局・三集合輯':story.no+' '+story.title)+'・離線版.html';
      note((collection?'三集離線版':'離線版')+'已備妥。按「下載單檔 HTML」存到檔案，用瀏覽器開啟。若手機只能預覽，請改用下方的 MP3。');
    }catch(e){
      if(!available())return;
      const cancelled=signal.aborted&&!expired&&!pauseRequested;
      // A partial episode is never kept or offered for download. Retain
      // only a verified prefix after interruption, in this panel's memory.
      if(cancelled||ready.length===list.length)release();
      const problem=expired?'下載逾時。':pauseRequested?'已暫停。':cancelled?'已取消製作。':
        e.message==='damaged'?'檔案不完整或與原版不符，沒有製作離線檔。':'無法取得原版音檔或製作離線檔。';
      note(problem+(ready.length?'已核對 '+ready.length+' 集，可從下一集繼續。換集、重新整理或離開後會清除暫存。':
        cancelled?'':'請重試或另存 MP3。'));
    }finally{
      clearTimeout(timeout);
      busy=false;task=null;
      if(available())controls();
    }
  }
  reset();
  if(!globalThis.crypto?.subtle||!globalThis.AbortController||!URL.createObjectURL||!/^https?:$/.test(location.protocol)){
    prepare.hidden=series.hidden=true;
    note('這個環境無法製作離線單檔。可改用下方的 MP3。');
    return {ready:Promise.resolve(),suspend:abort,destroy:release};
  }
  prepare.addEventListener('click',make);
  series.addEventListener('click',make);
  pause.addEventListener('click',hold);
  cancel.addEventListener('click',abort);
  forget.addEventListener('click',reset);
  return {ready:Promise.resolve(),suspend:holdOrCancel,destroy(){
    closed=true;abort();
    clearTimeout(timeout);release();
    prepare.removeEventListener('click',make);
    series.removeEventListener('click',make);
    pause.removeEventListener('click',hold);
    cancel.removeEventListener('click',abort);
    forget.removeEventListener('click',reset);
  }};
  function holdOrCancel(){
    if(ready.length)hold();
    else abort();
  }
}
