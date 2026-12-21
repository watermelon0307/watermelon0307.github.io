// Compiled into the public reader only. This source and the embedded
// template are part of the static build. Never serialize the current
// DOM, browser bookmarks, a URL parameter or a local file into the export.
const standalone=null/*OFFLINE_TEMPLATE*/;
function packageEpisode(story,audio){
  if(story!==storyById(story.id)||!audio.startsWith('data:audio/mpeg;base64,'))throw Error('episode');
  return standalone
    .replace('EPISODE_TITLE',()=>story.title)
    .replace('EPISODE_LEAD',()=>story.lead)
    .replace('EPISODE_ID',()=>story.id)
    .replace('EPISODE_AUDIO',()=>audio);
}

function portablePanel(target,{id,current}){
  let closed=false,busy=false,task,timeout,link='';
  const story=storyById(id);
  const available=()=>!closed&&current();
  target.hidden=false;
  target.innerHTML=`<div class="af-storeButtons">
      <button type="button" data-pack="prepare">製作本集離線版</button>
      <button type="button" data-pack="cancel" hidden>取消</button>
      <a data-pack="save" hidden>下載單檔 HTML　·　5.2 MB</a>
      <button type="button" data-pack="forget" hidden>清除暫存</button>
    </div>
    <small data-pack-info role="status"></small>`;
  const item=k=>target.querySelector('[data-pack="'+k+'"]');
  const prepare=item('prepare'),save=item('save'),cancel=item('cancel'),forget=item('forget');
  const notice=target.querySelector('[data-pack-info]');
  const note=text=>{notice.textContent=text;};
  const label='含原版聲音、字幕和播放器。需先載入約 3.8 MB，不會包含書籤或個人資料。';
  function release(){
    if(link)URL.revokeObjectURL(link);
    link='';
    save.removeAttribute('href');
    save.hidden=forget.hidden=true;
  }
  function reset(){
    release();
    prepare.hidden=false;
    cancel.hidden=true;
    note(label);
  }
  function abort(){if(busy)task?.abort();}
  async function make(){
    if(!available()||document.hidden||busy||link)return;
    const controller=task=new AbortController();
    const {signal}=controller;
    busy=true;
    prepare.hidden=true;cancel.hidden=false;
    let expired=false,last=-1;
    note('正在讀取公開音檔…');
    timeout=setTimeout(()=>{expired=true;controller.abort();},60000);
    try{
      const url=new URL('../os/air/'+story.src,location.href);
      if(!/^https?:$/.test(url.protocol)||url.origin!==location.origin)throw Error('network');
      const bytes=await originalBytes(story,url.href,{signal,progress(n,total){
        if(!available())return;
        const value=Math.floor(100*n/total);
        if(value===last)return;
        last=value;
        note(value===100?'正在核對原版音檔…':'正在載入　'+value+'%');
      }});
      if(!available())return;
      checked(signal);
      note('正在組合字幕與聲音…');
      const audio=await playable(bytes);
      if(!available())return;
      checked(signal);
      const html=packageEpisode(story,audio);
      link=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}));
      save.href=link;
      save.download='ANGEL FM '+story.no+' '+story.title+'・離線版.html';
      save.hidden=forget.hidden=false;
      note('離線版已備妥。按「下載單檔 HTML」存到檔案，用瀏覽器開啟。若手機只能預覽，請改用下方的 MP3。');
    }catch(e){
      if(!available())return;
      reset();
      note(expired?'下載逾時。請重試或另存 MP3。':signal.aborted?'已取消製作。':
        e.message==='damaged'?'檔案不完整或與原版不符，沒有製作離線檔。請重試。':
        '無法取得原版音檔。請檢查連線，或改用下方的 MP3。');
    }finally{
      clearTimeout(timeout);
      busy=false;task=null;
      if(available()){
        cancel.hidden=true;
        prepare.hidden=!!link;
      }
    }
  }
  reset();
  if(!globalThis.crypto?.subtle||!globalThis.AbortController||!URL.createObjectURL||!/^https?:$/.test(location.protocol)){
    prepare.hidden=true;
    note('這個環境無法製作離線單檔。可改用下方的 MP3。');
  }
  prepare.addEventListener('click',make);
  cancel.addEventListener('click',abort);
  forget.addEventListener('click',reset);
  return {ready:Promise.resolve(),suspend:abort,destroy(){
    closed=true;abort();
    clearTimeout(timeout);release();
    prepare.removeEventListener('click',make);
    cancel.removeEventListener('click',abort);
    forget.removeEventListener('click',reset);
  }};
}
