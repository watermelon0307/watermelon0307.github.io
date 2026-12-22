// Runs in the WARMTH OS window. No reference to an app, user file, token,
// external player, or room is needed after the handoff.
import {storyById,storyList,adjacentStory} from './letters.mjs';
import {readEpisode} from './offline-story.mjs';
import {trackNames,lengthMs,ScorePlayer,albumTracks} from './music.mjs';
import {gain} from './wav.mjs';

const originalOrder=Object.keys(trackNames);
function album(tracks){
  return {
    title:'晴雨之間',
    total:lengthMs*tracks.length,
    chapters:tracks.map((id,i)=>({name:trackNames[id],from:i*lengthMs,origin:originalOrder.indexOf(id)*lengthMs}))
  };
}

const format=ms=>Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0');
const time=(n,total)=>Number.isFinite(n)?Math.round(Math.max(0,Math.min(total-1,n))):0;
const options=(label,value)=>new Option(label,String(value));
const template=`
  <style>
    #wos-fm{width:min(93vw,405px);height:fit-content;margin:auto;padding:0;max-width:none;
      max-height:min(93vh,760px);max-height:min(93dvh,760px);overflow:auto;overscroll-behavior:contain;
      background:var(--wk-surface-solid,#fcfcf6);color:var(--wk-ink,#193a40);border:none;border-radius:23px;
      font:400 16px/1.5 var(--wk-sans,system-ui,sans-serif);box-shadow:0 16px 50px #10283335}
    #wos-fm::backdrop{background:#0e282d78}
    #wos-fm *{box-sizing:border-box}
    #wos-fm section{padding:clamp(14px,4vw,24px);display:grid;gap:11px;grid-template-columns:minmax(0,1fr)}
    #wos-fm header,#wos-fm label,#wos-fm nav,#wos-fm footer{display:flex;align-items:center;gap:7px;justify-content:space-between}
    #wos-fm p,#wos-fm h2{margin:0;color:inherit}
    #wos-fm h2{font:600 1.45em/1.4 var(--wk-serif,serif)}
    #wos-fm p,#wos-fm label,#wos-fm time,#wos-fm [role=status],#wos-fm header{font-size:14px}
    #wos-fm time{font-variant-numeric:tabular-nums}
    #wos-fm input,#wos-fm select,#wos-fm button{font:inherit;font-size:15px;margin:0;border:0;color:inherit;border-radius:14px;
      min-height:44px;min-width:44px;cursor:pointer;touch-action:manipulation;background:var(--wk-surface-2,#e8efed);padding:5px 11px}
    #wos-fm input{flex:1;max-width:100%;padding:0;appearance:auto;accent-color:var(--wk-acc,#195957);background:none}
    #wos-fm select{flex:0 1 auto;text-align:center;text-align-last:center;max-width:70%;appearance:none;
      background:var(--wk-surface-2,#e8efed);box-shadow:inset 0 0 0 1px var(--wk-line-2,#9eb0b1)}
    #wos-fm [data-toggle]{flex:1;font-weight:600;color:var(--wk-btn-ink,#fff);background:var(--wk-btn,#195957)}
    #wos-fm :disabled{opacity:.55;cursor:default}
    #wos-fm :focus-visible{outline:3px solid var(--wk-acc,#195957);outline-offset:1px}
    #wos-fm [data-line]{min-height:3em;display:flex;align-items:center;padding:0;margin:0}
    #wos-fm [hidden]{display:none!important}
    #wos-fm [data-stop]{color:var(--wk-ink,#4d241d);box-shadow:inset 0 0 0 1px var(--wk-line-2,#723e3745)}
  </style>
  <section>
    <header>ANGEL FM　/　隨行收聽<button type="button" data-hide>收合</button></header>
    <h2 id="wos-fm-title"></h2>
    <label>章節<select data-part aria-label="選擇段落"></select></label>
    <p data-line></p>
    <label><time data-now></time><input type="range" min="0" step="1" aria-label="節目位置"><time data-total></time></label>
    <nav aria-label="隨行收聽">
      <button type="button" data-jump="-10000" aria-label="往前十秒">−10 秒</button>
      <button type="button" data-toggle>播放</button>
      <button type="button" data-jump="10000" aria-label="往後十秒">+10 秒</button>
    </nav>
    <label data-queue hidden>播到<select data-through aria-label="選擇連播終點"></select></label>
    <label>自動停止<select data-end><option value="">整集播完</option><option value="chapter">本段結束</option>
      <option value="60">1 分鐘後</option><option value="180">3 分鐘後</option><option value="300">5 分鐘後</option></select></label>
    <p data-traffic hidden>每集約 3.8 MB，先用已儲存的原版。接著播放時才會載入下一集。</p>
    <p>切換餘溫應用仍可聽。切到其他分頁會暫停，回來請按播放。這段進度只在本次收聽有效。</p>
    <footer><span role="status"></span><button type="button" data-stop>結束收聽</button></footer>
  </section>`;

export function createRadio({id,ms,rate,volume,tracks:ids},{valid,finish,change}){
  let story=storyById(id),through=id;
  if(!story&&id!=='fair')throw Error('找不到這一集。');
  const tracks=story?null:albumTracks(ids===undefined?originalOrder:ids);
  if(!story&&!tracks)throw Error('歌單無法使用，請重新選曲。');
  let {title,total,chapters}=story||album(tracks);
  const speed=story&&[.85,1.15,1.3].includes(rate)?rate:1;
  const sheet=document.createElement('dialog');
  if(typeof sheet.showModal!=='function')throw Error('此瀏覽器無法使用隨行收聽，可以在電台直接播放。');
  sheet.id='wos-fm';
  sheet.setAttribute('aria-labelledby','wos-fm-title');
  sheet.innerHTML=template;
  const $=key=>sheet.querySelector(key);
  const part=$('[data-part]'),end=$('[data-end]'),clock=$('[data-now]'),status=$('[role=status]'),
    slider=$('input'),toggle=$('[data-toggle]'),line=$('[data-line]'),mini=$('[data-hide]');
  const queue=$('[data-queue]'),destination=$('[data-through]');
  function program(){
    $('h2').textContent=title;
    $('[data-total]').textContent=format(total);
    slider.max=String(total-1);
    part.replaceChildren();
    for(const [i,c] of chapters.entries())part.add(options((i+1)+'　'+c.name,c.from));
    destination.replaceChildren();
    if(story){
      const all=storyList(),rest=all.slice(all.indexOf(story)+1);
      destination.add(options('本集',id));
      for(const s of rest)destination.add(options(s.no+'　'+s.title,s.id));
      destination.value=through;
      queue.hidden=!rest.length;
      $('[data-traffic]').hidden=!rest.length;
    }
    end.options[0].textContent=story?(through===id?'整集播完':'播完選定集數'):'播完歌單';
  }
  program();
  const lifetime=new AbortController();
  const on=(node,type,listener)=>node.addEventListener(type,listener,{signal:lifetime.signal});
  let at=time(ms,total),done=false,wanted=false,retry=false,started=false,playing=false;
  let drag=false,deadline=0,limit=total,alarm,job=0,watchdog,tick;
  const audio=story?document.createElement('audio'):null;
  const player=story?null:new ScorePlayer(nextTrack,gain);
  if(audio){
    audio.dataset.station=id;
    audio.hidden=true;
    audio.preload='none';
    audio.setAttribute('playsinline','');
    sheet.append(audio);
  }
  let origin=0,index=0,serial=0,pending=null;
  const current=()=>!done&&valid();
  let savedSource='',pendingSource;
  function source(key){
    savedSource='';
    pendingSource=readEpisode(key).then(result=>{
      if(id!==key||done)return;
      if(current())savedSource=result.url||'';
      pendingSource=null;
    });
  }
  if(audio)source(id);
  const chapter=n=>chapters.reduce((best,c)=>c.from<=n?c:best,chapters[0]);
  const clear=()=>{clearTimeout(alarm);deadline=0;limit=total;end.value='';};
  const setEnd=()=>{
    clearTimeout(alarm);deadline=0;limit=total;
    if(end.value==='chapter')limit=chapters.find(c=>c.from>at)?.from??total;
    else if(end.value){
      deadline=Date.now()+Number(end.value)*1000;
      alarm=setTimeout(()=>{if(current())finish('定時已到，已結束收聽');},Number(end.value)*1000);
    }
  };
  function draw(){
    if(done)return;
    const point=drag?Number(slider.value):at;
    const c=chapter(point);
    if(!drag)slider.value=String(point);
    slider.setAttribute('aria-valuetext',format(point));
    if(clock.textContent!==format(point))clock.textContent=format(point);
    if(part.value!==String(c.from))part.value=String(c.from);
    const words=story?story.cues.find(q=>q.from<=point&&q.to>point)?.text:'';
    const lyric=words||(story?story.voices+'　·　'+speed+' ×':'共 '+tracks.length+' 首　·　依序播放一次');
    if(line.textContent!==lyric)line.textContent=lyric;
    const caption=retry?'重試':wanted?'暫停':started?'繼續':'播放';
    if(toggle.textContent!==caption)toggle.textContent=caption;
    change({song:{songId:'fm:'+id+':'+(chapter(at).origin??chapter(at).from),name:chapter(at).name,artist:title,album:title,cover:''},
      radio:id,at:at/1000,duration:total/1000,playing,open:sheet.open,ready:true});
  }
  function note(text){
    if(status.textContent!==text)status.textContent=text;
  }
  function show(){
    if(!current())return;
    if(!sheet.open)sheet.showModal();
    toggle.focus({preventScroll:true});
    draw();
  }
  function hide(){
    if(!current())return;
    sheet.close();draw();
  }
  function pause(label='已暫停'){
    if(done)return;
    ++job;wanted=playing=false;
    clearInterval(tick);clearTimeout(watchdog);
    const pos=position();
    if(pos!=null)at=time(pos,total);
    player?.release();audio?.pause();
    note(label);draw();
  }
  function stop(){
    if(done)return;
    done=true;
    savedSource='';
    lifetime.abort();
    clear();clearTimeout(watchdog);clearInterval(tick);
    player?.release();
    if(audio){
      audio.pause();
      audio.removeAttribute('src');
      audio.load();
    }
    if(sheet.open)sheet.close();
    sheet.remove();
  }
  function fail(label){
    if(!current()||!wanted)return;
    retry=true;
    pause(label||'無法播放。請再試一次。');
    if(audio){
      audio.removeAttribute('src');
      audio.load();
    }
    if(!sheet.open&&!document.hidden)show();
  }
  function position(){
    if(player)return player.context&&player.now!=null?(player.context.currentTime-origin)*1000:null;
    if(pending!==null||audio.seeking||audio.readyState<2||!Number.isFinite(audio.currentTime))return null;
    return audio.currentTime*1000;
  }
  function startTrack(){
    const i=index=Math.floor(at/lengthMs);
    player.volume(Number.isFinite(volume)?Math.min(1,Math.max(0,volume))*100:48);
    player.sync({track:tracks[i],seq:++serial,cue:new Date(0).toISOString(),lengthMs},at-i*lengthMs);
    origin=player.origin-i*lengthMs/1000;
  }
  function nextTrack(){
    if(!current()||!wanted)return;
    if(document.hidden){pause();return;}
    // The score player has reached its own 48 s boundary. Use the actual
    // track index even if a delayed UI tick hasn't drawn the last bar.
    const next=(index+1)*lengthMs;
    if(next>=limit||deadline&&Date.now()>=deadline){finish('已結束收聽');return;}
    at=next;
    startTrack();
    refresh();
  }
  // Advance once, on the current media element only. The timer belongs
  // to the listening session, not to an episode. Never start a new fetch
  // for a hidden window, an expired owner, or a chapter-limited session.
  function ended(){
    if(!wanted||done||!audio?.ended)return;
    if(!current()){finish();return;}
    if(deadline&&Date.now()>=deadline){finish('定時已到，已結束收聽');return;}
    const next=through!==id&&end.value!=='chapter'&&adjacentStory(id,1);
    if(!next){finish('節目已播完');return;}
    ++job;
    clearTimeout(watchdog);clearInterval(tick);
    drag=wanted=started=playing=retry=false;
    pending=null;
    audio.removeAttribute('src');audio.load();
    story=next;id=story.id;
    ({title,total,chapters}=story);
    at=0;limit=total;
    audio.dataset.station=id;
    program();source(id);
    note('下一集　'+title);
    draw();
    if(!document.hidden)play();
  }
  function place(){
    if(!wanted||!audio||pending===null||audio.readyState<1)return;
    // WebKit can report a first-frame duration of 0 before the real index.
    // Never reset the target because of an early timeupdate or seeked.
    if(!Number.isFinite(audio.duration)||Math.abs(audio.duration-total/1000)>.55)return;
    const target=pending;
    pending=null;
    try{audio.currentTime=target/1000;}
    catch{fail('無法跳到指定句子。請重試。');}
  }
  function loading(){
    if(!wanted)return;
    note('正在載入…');
    clearTimeout(watchdog);
    watchdog=setTimeout(()=>fail(story?'載入時間過長，請檢查連線後重試。':'啟動時間過長，請再試一次。'),20000);
  }
  function refresh(){
    if(done||!wanted)return;
    if(!valid()){finish();return;}
    if(document.hidden){pause();return;}
    if(deadline&&Date.now()>=deadline){finish('定時已到，已結束收聽');return;}
    if(audio){
      place();
      if(!wanted||audio.paused||pending!==null||audio.seeking||audio.readyState<2)return;
      if(audio.muted)audio.muted=false;
    }else if(player.context?.state!=='running'){
      if(playing)pause();
      return;
    }
    const pos=position();
    if(pos==null)return;
    if(pos>=limit){
      // A padded MP3 can pass the last caption before the native ended
      // event. Wait for it so there is never an overlap or a double skip.
      if(!audio||end.value==='chapter'){finish('已結束收聽');return;}
      at=total-1;draw();return;
    }
    if(!playing||pos>at){
      clearTimeout(watchdog);
      started=playing=true;
      note('播放中');
    }
    at=time(pos,total);
    draw();
  }
  function seek(next){
    at=time(next,total);
    if(end.value==='chapter')setEnd();
    if(audio)pending=at;
    if(wanted){
      if(audio){loading();place();}
      else if(player.on)startTrack();
    }
    draw();
  }
  async function play(){
    if(!current()||document.hidden)return;
    if(wanted){pause();return;}
    const n=++job;
    wanted=true;
    retry=false;
    loading();draw();
    try{
      if(player){
        if(!await player.enable()||done||job!==n)return;
        if(!current()||document.hidden){pause();return;}
        startTrack();
      }else{
        if(pendingSource)await pendingSource;
        if(done||job!==n||!wanted)return;
        if(!current()||document.hidden){pause();return;}
        if(!audio.hasAttribute('src'))audio.src=savedSource||new URL('./'+story.src,import.meta.url).href;
        audio.playbackRate=speed;
        pending=at;
        audio.muted=true;
        place();
        if(!wanted)return;
        await audio.play();
      }
      if(done||job!==n)return;
      clearInterval(tick);
      tick=setInterval(refresh,180);
      refresh();
    }catch(e){
      if(job===n)fail(e?.name==='NotAllowedError'?'請再按一次播放。':story?'請檢查連線或下載 MP3。':'這個瀏覽器無法啟動 Web Audio。');
    }
  }
  if(audio){
    for(const name of ['loadedmetadata','durationchange','playing','seeked','timeupdate','canplay'])on(audio,name,refresh);
    on(audio,'waiting',loading);
    on(audio,'pause',()=>{if(wanted&&audio.paused&&!audio.ended&&!audio.error)pause();});
    on(audio,'ended',ended);
    on(audio,'error',()=>{if(audio.error&&audio.hasAttribute('src'))fail('無法播放原版 MP3，請檢查連線後重試。');});
  }
  on(document,'visibilitychange',()=>{if(document.hidden&&wanted)pause();});
  on(sheet,'cancel',e=>{e.preventDefault();hide();});
  on(mini,'click',hide);
  on(toggle,'click',play);
  on($('[data-stop]'),'click',()=>finish());
  on(part,'change',()=>seek(Number(part.value)));
  on(end,'change',setEnd);
  on(destination,'change',()=>{
    const all=storyList(),target=storyById(destination.value);
    if(!story||!target||all.indexOf(target)<all.indexOf(story))return;
    through=target.id;
    end.options[0].textContent=through===id?'整集播完':'播完選定集數';
  });
  for(const b of sheet.querySelectorAll('[data-jump]'))on(b,'click',()=>seek(at+Number(b.dataset.jump)));
  on(slider,'input',()=>{drag=true;draw();});
  on(slider,'change',()=>{drag=false;seek(Number(slider.value));});
  for(const e of ['pointercancel','blur'])on(slider,e,()=>{if(drag){drag=false;draw();}});
  return {
    start(){document.body.append(sheet);note(story?'按播放載入 MP3（約 3.8 MB）':'按播放開始收聽');show();},
    stop,toggle:play,open:show,hide
  };
}
