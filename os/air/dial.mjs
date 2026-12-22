import {dialAt,dialBands,dialCaption,dialList,dialURL,dialHash} from './dial-plan.mjs';
import {Receiver} from './dial-engine.mjs';

const pad=x=>String(x).padStart(2,'0');
const elapsed=seconds=>Math.floor(seconds/60)+':'+pad(seconds%60);
const local=ms=>{
  const d=new Date(ms);
  return [d.getHours(),d.getMinutes(),d.getSeconds()].map(pad).join(':');
};
const say=(element,value)=>{
  if(element.textContent!==value)element.textContent=value;
};
const labels={
  idle:'尚未收聽',starting:'正在開啟聲音…',paused:'已暫停，按繼續可從原處收聽。',
  timeout:'等候錄音逾時，已暫停。請檢查連線或切換到音樂台。',
  network:'錄音無法讀取，已暫停。請確認網路和 MP3 支援，或改聽音樂台。',
  damaged:'這份錄音與原檔不符，沒有播放。請重新連線再試。',
  finished:'定時收聽結束。',sound:'聲音已中斷。請確認瀏覽器可播放音訊，再按一次。'
};
function controls(){
  return `<div class="fd-selector" role="group" aria-label="選擇頻道">
    <button type="button" data-band="sun"><span>01　MUSIC</span>晴雨音樂台</button>
    <button type="button" data-band="tide"><span>02　STORY</span>潮線故事台</button>
  </div>
  <section class="fd-screen" aria-label="時刻電台">
    <div class="fd-top"><b>ANGEL <i>FM</i></b><time data-dial-clock aria-label="本機時間"></time></div>
    <div class="fd-face" aria-hidden="true"><span></span></div>
    <div class="fd-status"><i aria-hidden="true"></i><span data-dial-mode></span></div>
    <h2 data-dial-title></h2>
    <p data-dial-meta></p>
    <div class="fd-progress"><time data-dial-elapsed></time>
      <progress aria-label="本段進度" data-dial-progress></progress><time data-dial-length></time></div>
    <p data-dial-caption hidden></p>
  </section>
  <div class="fd-panel">
    <p data-dial-info></p>
    <div class="fd-actions">
      <button type="button" data-dial-toggle></button>
      <button type="button" data-dial-start>本段重聽</button>
    </div>
    <div class="fd-second">
      <button type="button" data-dial-prev>聽上一段</button>
      <button type="button" data-dial-now hidden>跟上現在</button>
      <button type="button" data-dial-end hidden>停止</button>
    </div>
    <div data-dial-status role="status"></div>
    <button type="button" data-dial-ride hidden>隨行收聽　·　切換應用繼續聽</button>
    <small data-dial-receipt role="status" hidden></small>
    <div class="fd-settings">
      <label>音量 <input type="range" min="0" max="100" value="62" data-dial-volume><output>62%</output></label>
      <label>定時停止 <select data-dial-timer>
        <option value="0">本段結束</option>
        <option value="8">8 分鐘</option><option value="24" selected>24 分鐘</option>
        <option value="48">48 分鐘</option>
      </select></label>
      <small data-dial-remaining hidden></small>
    </div>
  </div>
  <section class="fd-list" aria-label="頻道時間表">
    <h3>現在與接下來<span>本機時間</span></h3>
    <ol data-dial-queue></ol>
    <p>依裝置時鐘排播，非現場直播。手動重聽不改變節目表。離開畫面或切台會停下。</p>
  </section>
  <details class="fd-link">
    <summary>分享頻道</summary>
    <p>朋友開啟同一頻道、按下收聽，就能跟上當時的節目。裝置時間不同會有誤差。連結不含帳號、群組或播放紀錄。</p>
    <textarea readonly rows="3" spellcheck="false" data-dial-link aria-label="頻道公開網址"></textarea>
    <button type="button" data-dial-copy>複製頻道連結</button>
    <small data-dial-result role="status"></small>
  </details>`;
}
export function mountDial(root,{hash='',read,radio,current=()=>true,base,route=false,point,report}={}){
  const events=new AbortController();
  const on=(el,type,fn)=>el.addEventListener(type,fn,{signal:events.signal});
  const visible=()=>!events.signal.aborted&&root.isConnected&&!document.hidden&&current();
  root.classList.add('af-dial');
  root.innerHTML=controls();
  const slots={};
  for(const el of root.querySelectorAll('*')){
    for(const key of el.getAttributeNames())if(key.startsWith('data-dial-'))slots[key.slice(10)]=el;
  }
  const tabs=root.querySelectorAll('[data-band]');
  let shown='',lastList,copy=0;
  function schedule(band,now){
    if(lastList?.band===band&&now>=lastList.start&&now<lastList.end)return;
    const items=dialList(band,now,7);
    lastList={band,...items[0]};
    const rows=items.map((item,i)=>{
      const node=document.createElement('li');
      if(!i)node.setAttribute('aria-current','time');
      const clock=document.createElement('time'),title=document.createElement('b'),tag=document.createElement('small');
      clock.textContent=local(item.start);
      title.textContent=item.title;
      tag.textContent=i===0?'現在':item.story?'故事':'音樂';
      node.append(clock,title,tag);
      return node;
    });
    slots.queue.replaceChildren(...rows);
  }
  function paint({band,status,active,delayed,at,item,remaining,waiting}){
    if(!root.isConnected||events.signal.aborted)return;
    if(shown!==band){
      shown=band;copy++;
      root.dataset.station=band;
      for(const k of tabs)k.setAttribute('aria-pressed',String(k.dataset.band===band));
      slots.link.value=dialURL(band);
      slots.result.textContent='';
      slots.receipt.hidden=true;
      slots.info.textContent=band==='sun'?'9 首原創曲輪播，裝置即時演奏，免下載錄音。':
        '每 8 分鐘一集中文 AI 配音故事，穿插原創曲。'+
        (read?'優先讀取已儲存的單集。':'')+'開始收聽後按需載入，每集約 3.8 MB，共三集。';
    }
    const now=Date.now();
    const line=dialCaption(item,at);
    const playing=status==='playing',loading=status==='loading';
    if(root.dataset.state!==status)root.dataset.state=status;
    say(slots.clock,local(now));
    say(slots.mode,delayed?(active?'重聽　·　'+local(at):'停在　'+local(at)):
      (playing?'跟著時鐘播':'此刻排播')+'　·　'+local(item.start)+' 開始');
    say(slots.title,item.title);
    say(slots.meta,item.story?'有聲短篇 '+item.story.no+'　·　'+item.story.voices:
      '晴雨之間　／　原創配樂');
    say(slots.elapsed,elapsed(Math.floor((at-item.start)/1000)));
    say(slots.length,elapsed(Math.round((item.end-item.start)/1000)));
    slots.progress.max=item.end-item.start;
    slots.progress.value=at-item.start;
    slots.caption.hidden=!line;
    say(slots.caption,line);
    say(slots.toggle,active?(loading?'取消載入':'暫停'):delayed?'繼續收聽':'從現在收聽');
    slots.now.hidden=!delayed;
    slots.end.hidden=!active&&!delayed;
    slots.remaining.hidden=!remaining;
    say(slots.remaining,remaining?'距離停止還有 '+elapsed(Math.ceil(remaining/1000)):'');
    say(slots.status,loading?(waiting==null?'正在讀取錄音…':waiting===100?'正在核對及解碼…':'載入錄音 '+waiting+'%'):
      playing?(delayed?'正在重聽':'正在收聽')+' · '+item.title:labels[status]);
    schedule(band,now);
    report?.({band,at,item,status,active});
  }
  const d=new Receiver({band:point?.band??dialHash(hash),paint,read,visible,root:base});
  if(point){
    d.accept(point);
    slots.volume.value=String(point.volume);
    slots.timer.value=String(point.minutes);
  }
  const level=()=>{
    const percent=Number(slots.volume.value);
    d.volume(percent);
    root.querySelector('output').textContent=percent+'%';
  };
  level();d.display();
  const act=(btn,fn)=>on(btn,'click',()=>{if(visible())fn();});
  const play=from=>{
    slots.receipt.hidden=true;
    radio?.stopRadio();
    return d.play(from);
  };
  if(radio?.openRadio){
    slots.ride.hidden=false;
    act(slots.ride,async()=>{
      if(slots.ride.disabled)return;
      const band=d.band;
      slots.ride.disabled=true;
      slots.receipt.hidden=false;
      slots.receipt.textContent='正在開啟隨行收聽…';
      try{
        await radio.openRadio('dial',()=>{
          if(!visible()||d.band!==band||d.expired())return null;
          const spot=d.point();
          d.pause();
          return spot;
        });
        if(visible()&&d.band===band)slots.receipt.hidden=true;
      }catch(e){
        if(visible()&&d.band===band)slots.receipt.textContent='隨行收聽無法開啟。'+e.message;
      }finally{slots.ride.disabled=false;}
    });
  }
  for(const tab of tabs)act(tab,()=>{
    const band=tab.dataset.band;
    if(d.band===band)return;
    d.change(band);
    if(route){
      try{history.replaceState(null,'','#station='+band);}catch{}
    }
  });
  if(route)on(window,'hashchange',()=>d.change(dialHash(location.hash)));
  const toggle=()=>{if(visible())return d.run?d.pause():play(d.held??null);};
  act(slots.toggle,toggle);
  act(slots.start,()=>play(dialAt(d.band,d.position()).start));
  act(slots.prev,()=>play(dialAt(d.band,dialAt(d.band,d.position()).start-1).start));
  act(slots.now,()=>play(null));
  act(slots.end,()=>d.stop());
  on(slots.volume,'input',level);
  on(slots.timer,'change',()=>d.timer(Number(slots.timer.value)));
  act(slots.copy,async()=>{
    const version=++copy;
    try{
      await navigator.clipboard.writeText(dialURL(d.band));
      if(copy===version&&visible())slots.result.textContent='已複製'+dialBands[d.band]+'的公開網址。';
    }catch{
      if(copy!==version||!visible()||!root.querySelector('.fd-link').open)return;
      slots.result.textContent='請長按上方網址複製。';
      slots.link.focus();slots.link.select();
    }
  });
  const idle=setInterval(()=>{if(!d.run&&visible())d.display();},500);
  const suspend=()=>{if(!events.signal.aborted)d.pause();};
  on(document,'visibilitychange',()=>{if(document.hidden)suspend();else if(visible())d.display();});
  on(window,'pagehide',suspend);
  return {suspend,toggle,refresh:()=>d.display(),destroy(){events.abort();clearInterval(idle);d.destroy();}};
}
