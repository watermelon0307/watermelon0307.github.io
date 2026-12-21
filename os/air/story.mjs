import {storyById,adjacentStory} from './letters.mjs';
import {mountRepeat} from './repeat.mjs';
import {mountCueIndex,parseCue} from './cue-index.mjs';

// No playback history. The caller supplies one profile's revision-checked
// marker store, or a separate browser store for the standalone edition.
const fresh=()=>({v:1,rev:0,point:null,marks:[]});
export function validMarks(x,id='tide1'){
  const story=storyById(id);
  return !!(story&&x&&x.v===1&&Object.keys(x).length===4&&Number.isSafeInteger(x.rev)&&x.rev>=0&&
    (x.point===null||Number.isSafeInteger(x.point)&&x.point>=0&&x.point<story.total)&&
    Array.isArray(x.marks)&&x.marks.length<=story.cues.length&&x.marks.every((item,i)=>
      Number.isInteger(item)&&item>=0&&item<story.cues.length&&(!i||item>x.marks[i-1])));
}
export function browserMarks(id='tide1'){
  if(!storyById(id))throw Error('找不到這一集。');
  const key='warmth:fm:public:'+id;
  function read(){
    const s=localStorage.getItem(key);
    return s===null?fresh():JSON.parse(s);
  }
  async function save(record){
    const write=()=>{
      const data=read();
      if(!validMarks(data,id)||!validMarks(record,id)||record.rev!==data.rev||data.rev===Number.MAX_SAFE_INTEGER)throw Error('changed');
      const next={...record,rev:record.rev+1};
      localStorage.setItem(key,JSON.stringify(next));
      return next;
    };
    return navigator.locks?.request?navigator.locks.request(key,write):write();
  }
  return {read,save};
}
const clock=ms=>Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0');
function element(name,text){
  const node=document.createElement(name);
  node.textContent=text;
  return node;
}
const numbered=n=>String(n+1).padStart(2,'0');
function stamp(id){
  if(id==='tide3')return `<svg class="af-postmark" aria-hidden="true" viewBox="0 0 132 80">
    <g fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round" stroke-linecap="round">
      <circle cx="93" cy="40" r="34"/><circle cx="93" cy="40" r="29"/>
      <path d="M5 32h47M12 39h32M2 46h49M16 53h19M77 56l7-8h18l7 8M81 53h24m-12-6V31m0 1q-8-5-18-3v17q11-1 18 3 7-4 18-3V29q-10-2-18 3Z"/>
      <path d="M79 34h9m-9 4h6m13-4h8m-8 4h6M87 22h12m-6-4v7"/>
    </g></svg>`;
  if(id==='tide2')return `<svg class="af-postmark" aria-hidden="true" viewBox="0 0 132 80">
    <g fill="none" stroke="currentColor" stroke-width="1.55" stroke-linejoin="round">
      <circle cx="93" cy="40" r="34"/><circle cx="93" cy="40" r="29"/>
      <path d="M2 31q13 -9 25 -2t27 0M12 39h36m-3 -4q8 -5 8 1t-6 3M4 46q17 -6 28 0t24 0"/>
      <path d="M68 54l14 -19 8 10 11 -13 17 22M74 57h37M85 26l22 -5 -8 10 -7 -5 -3 5 -1 -4zM92 26l15 -5"/>
    </g></svg>`;
  return `<svg class="af-postmark" aria-hidden="true" viewBox="0 0 132 80">
    <g fill="none" stroke="currentColor" stroke-width="1.5">
      <circle cx="93" cy="40" r="34"/><circle cx="93" cy="40" r="29"/>
      <path d="M3 28q12 6 25 0t25 0t22 0M3 34q12 6 25 0t25 0t22 0M3 40q12 6 25 0t25 0t22 0"/>
      <path d="M78 45h31v16H78zM78 45l15.5 10L109 45M85 37h17M93 19v10m-10-6 5 8m15-8-5 8"/>
    </g></svg>`;
}
export function mountStory(target,{id='tide1',url,current=()=>true,storage,embedded=false,personal=false,radio,offline,onSwitch,onLocate,rate='1',continueNext=false}={}){
  const story=storyById(id);
  if(!story)throw Error('找不到這一集。');
  const {chapters,cues,total,lead}=story;
  const adjacent=n=>onSwitch?adjacentStory(id,n):null;
  const before=adjacent(-1),after=adjacent(1);
  const extra=after&&adjacentStory(after.id,1);
  if(embedded&&!url?.startsWith('data:audio/mpeg;base64,'))throw Error('離線版缺少音檔。');
  url??=new URL('./'+story.src,import.meta.url).href;
  const root=document.createElement('article');
  root.className='af-story';
  root.dataset.noPress='';
  root.dataset.episode=id;
  root.innerHTML=`
    <div class="af-front">
      <div class="af-letter"><span>有聲短篇　/　${story.no}</span><h1></h1>${stamp(id)}</div>
      <p>${story.voices}　·　四首原創配樂　·　${clock(total)}</p>
      <audio playsinline preload="none" aria-hidden="true"></audio>
      <div class="af-caption"><b data-station></b><p data-words></p></div>
      <div class="af-scale"><time data-clock>0:00</time>
        <input type="range" min="0" max="${total}" step="10" value="0" aria-label="收聽位置" aria-valuetext="0:00"><time>${clock(total)}</time></div>
      <div class="af-transport">
        <button type="button" data-story="prev" aria-label="往前十秒">−10 秒</button>
        <button type="button" data-story="play" class="af-listen">播放</button>
        <button type="button" data-story="next" aria-label="往後十秒">+10 秒</button>
      </div>
      <div class="af-setting"><label>播放速度<select data-speed>
        <option value=".85">0.85 ×</option><option selected value="1">1 ×</option>
        <option value="1.15">1.15 ×</option><option value="1.3">1.3 ×</option>
      </select></label><span role="status" data-phase></span></div>
      ${radio?'<button type="button" data-ride>隨行收聽　·　3.8 MB</button>':''}
      <p data-problem role="alert" hidden></p>
    </div>
    <div class="af-body">
      <details class="af-find"></details>
      <details class="af-repeat"></details>
      ${before||after?`<div class="af-series">
        ${before?`<button type="button" data-edition="${before.id}">開啟上一集　${before.title}</button>`:''}
        ${after?`<button type="button" data-edition="${after.id}">開啟下一集　${after.title}</button>
          <label data-offer><input type="checkbox" data-chain autocomplete="off">播完自動接下一集${embedded?'（已內含）':'（約 3.8 MB）'}</label>`:''}
        ${extra?`<label data-run hidden><input type="checkbox" data-through autocomplete="off">第三集也接著播${embedded?'（已內含）':'（再約 3.8 MB）'}</label>`:''}
      </div>`:''}
      <div class="af-store" data-offline-panel hidden></div>
      <div data-tools>
        <div class="af-marks">
          <button type="button" data-story="pin" disabled>記住這裡</button>
          <button type="button" data-story="recall" hidden></button>
          <button type="button" data-story="forget" hidden>清除位置</button>
          <button type="button" data-story="reload" hidden>重新讀取</button>
        </div>
        <small data-save role="status">正在讀取標記…</small>
      </div>
      <div class="af-heading"><h2>逐句收聽</h2><button type="button" data-story="mini" hidden>暫停</button><button type="button" data-story="filter" aria-pressed="false" hidden>只看標記</button></div>
      <p class="af-hint">點章名從該章開始，或直接點一句收聽。</p>
      <div data-text></div>
      <div class="af-actions">
        <a data-download>下載 MP3</a>
        <label data-local>選用已下載的 MP3<input type="file" accept="audio/mpeg,.mp3"></label>
      </div>
      <small data-source></small>
    </div>`;
  const q=selector=>root.querySelector(selector);
  const button=key=>q('[data-story="'+key+'"]');
  const player=q('audio'),slider=q('input[type=range]'),speed=q('select'),note=q('[data-phase]');
  const save=q('[data-save]'),problem=q('[data-problem]'),lineNodes=[],chapterNodes=[];
  const title=q('h1');title.textContent=story.title;
  if([...speed.options].some(o=>o.value===rate))speed.value=rate;
  const chain=q('[data-chain]'),through=q('[data-through]');
  let closed=false,wanted=false,dragging=false,loaded=false,failed=false,started=false;
  let at=0,stampID=0,request=0,watchdog,clockCheck,metadataCheck,pending=null,fileURL='',media=url;
  let state=null,filter=false,blocked=true,writing=false;
  let copy='',checking=null,bank,located=-1;
  const live=()=>!closed&&root.isConnected&&current();
  const visible=()=>live()&&!document.hidden;
  const clamp=ms=>Math.round(Math.max(0,Math.min(total,ms)));
  const watch=new AbortController();
  const on=(el,name,fn)=>el.addEventListener(name,fn,{signal:watch.signal});
  function chainOptions(){
    if(!through)return;
    if(!chain.checked||fileURL)through.checked=false;
    q('[data-run]').hidden=!chain.checked||!!fileURL;
  }
  if(chain){
    chain.checked=continueNext;
    if(through)through.checked=false;
    on(chain,'change',chainOptions);
    chainOptions();
  }
  const help=personal?'只儲存手動選的位置和標記。開啟雲端備份時可能一併備份。':'只把手動選的位置和標記留在這個瀏覽器，和餘溫帳號分開。';
  q('[data-tools]').hidden=!storage;
  q('[data-download]').href=url;
  q('[data-download]').download=story.title+'・有聲版.mp3';
  q('[data-local]').hidden=embedded;
  function sourceNote(){
    if(radio){
      q('[data-ride]').hidden=!!fileURL;
      q('[data-ride]').textContent=copy?'隨行收聽　·　已儲存':'隨行收聽　·　3.8 MB';
    }
    if(chain){
      if(fileURL)chain.checked=false;
      chainOptions();
      q('[data-offer]').hidden=!!fileURL;
    }
    if(!wanted&&!failed&&located<0)note.textContent=embedded?'已內含音檔':fileURL?'使用本機音檔':
      copy?'已備妥離線音檔':'播放時載入音檔';
    q('[data-source]').textContent=embedded?'此檔內含原創音樂、音效、AI 語音與完整字幕，可離線播放。':
      fileURL?'正在使用你選的本機 MP3，關閉後會解除。原檔不會改動。':
      copy?'已備妥這集的離線音檔。仍可另存 MP3 或選用已下載的原版。':
      '網路收聽約 3.8 MB。下載後也能在這裡選取本集原版 MP3，僅在本機核對和播放，不會上傳。';
  }
  sourceNote();
  for(const [n,chapter] of chapters.entries()){
    const group=element('section','');
    const start=element('button','');
    start.type='button';
    start.className='af-part';start.dataset.part=n;
    start.append(element('span',numbered(n)),element('strong',chapter.name),element('time',clock(chapter.from)));
    group.append(start);
    if(story.music[n]&&story.music[n]!==chapter.name){
      const track=element('small','配樂　'+story.music[n]);
      track.className='af-score';
      group.append(track);
    }
    chapterNodes.push(start);
    for(const [i,cue] of cues.entries()){
      if(cue.from<chapter.from||cue.from>=(chapters[n+1]?.from??total))continue;
      const row=element('div',''),jump=element('button',cue.text),mark=element('button','☆');
      if(cue.role){
        const name=element('b',cue.role);
        name.dataset.role=cue.role;
        jump.replaceChildren(name,document.createTextNode(cue.text.slice(cue.role.length+1)));
      }
      row.className='af-sentence';
      jump.type=mark.type='button';jump.dataset.cue=i;
      mark.dataset.mark=i;mark.disabled=true;mark.hidden=!storage;
      mark.setAttribute('aria-label','標記第 '+(i+1)+' 句');
      mark.setAttribute('aria-pressed','false');
      row.append(jump,mark);
      lineNodes.push({row,jump,mark});
      group.append(row);
    }
    q('[data-text]').append(group);
  }
  target.replaceChildren(root);
  if(offline&&!embedded){
    bank=offline(q('[data-offline-panel]'),{id,current:live,prepare:radio?.prepareRadio,apply:value=>{
      if(copy===value)return;
      copy=value;
      sourceNote();
    }});
    checking=bank.ready.finally(()=>{checking=null;});
  }
  const practice=mountRepeat(q('.af-repeat'),{
    cues,on,visible,format:clock,position:sample,
    reading(){
      if(!wanted||!loaded||pending!==null||dragging||player.seeking||
         player.paused||player.muted||player.readyState<2||!Number.isFinite(player.currentTime))return null;
      return {ms:player.currentTime*1000,speed:player.playbackRate};
    },
    begin(ms){
      if(chain){chain.checked=false;chainOptions();}
      play(ms);
    },
    hold(label,until){
      if(until==null)sample();
      stop(label,true);
      if(until!=null)move(until);
    }
  });
  const finder=mountCueIndex(q('.af-find'),{
    id,on,visible,multiple:!!onLocate,position:sample,
    locate(episode,index){
      if(!visible())return;
      if(episode===id)locate(index,true);
      else onLocate?.(episode,index,speed.value);
    }
  });
  function locate(index,focus=false){
    if(!live()||!Number.isInteger(index)||!cues[index])return false;
    suspend();
    if(filter){filter=false;markers();}
    failed=false;
    warn();
    located=index;
    move(cues[index].from);
    note.textContent='第 '+(index+1)+' 句　·　已定位';
    if(focus){
      button('play').focus({preventScroll:true});
      if(personal)target.scrollTop=0;
      else root.scrollIntoView({block:'start'});
    }
    return true;
  }
  function markers(){
    const saved=state?.marks||[],pos=state?.point;
    practice.update(blocked?[]:saved);
    if(!saved.length)filter=false;
    button('filter').hidden=!saved.length;
    button('filter').textContent=filter?'看全部':'只看標記（'+saved.length+'）';
    button('filter').setAttribute('aria-pressed',String(filter));
    for(const [i,{row,mark}] of lineNodes.entries()){
      const marked=saved.includes(i);
      row.hidden=filter&&!marked;
      mark.disabled=blocked||writing;
      mark.textContent=marked?'★':'☆';
      mark.setAttribute('aria-pressed',String(marked));
    }
    for(const b of chapterNodes)b.parentNode.hidden=!b.parentNode.querySelector('.af-sentence:not([hidden])');
    for(const k of ['recall','forget','pin'])button(k).disabled=blocked||writing;
    button('pin').disabled||=at>=total;
    button('recall').hidden=button('forget').hidden=pos==null;
    if(pos!=null)button('recall').textContent='從 '+clock(pos)+' 聽';
  }
  async function access(next){
    if(!storage||writing||!live())return;
    writing=true;
    markers();
    button('reload').hidden=true;
    save.textContent=next?'儲存中…':'正在讀取標記…';
    try{
      const result=await(next?storage.save(next):storage.read());
      if(!live())return;
      if(!validMarks(result,id))throw Error('invalid');
      state=result;
      blocked=false;
      save.textContent=(next?'已儲存。':'')+help;
    }catch{
      if(!live())return;
      blocked=true;
      button('reload').hidden=false;
      save.textContent=next?'無法確認儲存結果。請重新讀取，再決定是否重試。':'無法讀取標記，仍可收聽。';
    }finally{
      writing=false;
      if(live())markers();
    }
  }
  let lastDraw='';
  function display(){
    if(!dragging)slider.value=at;
    const position=dragging?Number(slider.value):at;
    const n=chapters.reduce((last,x,i)=>position>=x.from?i:last,0);
    const i=cues.findIndex(c=>position>=c.from&&position<c.to);
    const time=clock(position);
    const draw=[time,i,n,located,position===0,position>=total,wanted,failed,started,blocked,writing].join(':');
    if(lastDraw===draw)return;
    lastDraw=draw;
    q('[data-clock]').textContent=time;
    slider.setAttribute('aria-valuetext',time);
    q('[data-station]').textContent=numbered(n)+'　'+chapters[n].name;
    q('[data-words]').textContent=position>=total?'本集播畢。':i>=0?cues[i].text:
      position||started?'♪　'+chapters[n].name:lead;
    for(const [j,el] of chapterNodes.entries())if(j===n)el.setAttribute('aria-current','true');else el.removeAttribute('aria-current');
    for(const [j,{jump}] of lineNodes.entries())if(j===i)jump.setAttribute('aria-current','true');else jump.removeAttribute('aria-current');
    button('pin').disabled=blocked||writing||at>=total;
    button('prev').disabled=at===0;
    button('next').disabled=at>=total;
    button('play').textContent=wanted?'暫停':failed?'重試播放':located>=0?'從這句聽':at>=total?'再聽一次':at?'繼續聽':'播放';
    button('play').setAttribute('aria-pressed',String(wanted));
    button('mini').hidden=!started;
    button('mini').textContent=button('play').textContent;
    button('mini').setAttribute('aria-pressed',String(wanted));
  }
  function warn(text=''){
    problem.textContent=text;
    problem.hidden=!text;
  }
  // timeupdate may trail the audio clock by 250 ms or more. Sample the
  // actual playhead for a user action, except during an outstanding seek.
  function sample(){
    if(wanted&&!dragging&&pending===null&&loaded&&!player.seeking&&player.readyState>=2&&Number.isFinite(player.currentTime))
      at=clamp(player.currentTime*1000);
    return at;
  }
  function stop(label,keepPractice=false){
    if(!keepPractice)practice.cancel();
    if(label==='已暫停')sample();
    ++stampID;
    clearTimeout(metadataCheck);metadataCheck=0;
    endWait();
    wanted=false;
    player.pause();
    if(label)note.textContent=label;
    display();
  }
  function broken(){
    if(closed)return;
    failed=true;
    loaded=false;
    pending=null;
    stop('播放中斷');
    warn(embedded||fileURL||media!==url?'這個瀏覽器無法播放音檔。可下載 MP3 或繼續閱讀。':
      '音檔載入失敗。請檢查連線再試，或在下方選取已下載的本集 MP3。');
  }
  function endWait(){
    clearTimeout(watchdog);watchdog=0;
    clearTimeout(clockCheck);clockCheck=0;
  }
  function wait(){
    if(!wanted)return;
    note.textContent='載入中…';
    if(watchdog)return;
    watchdog=setTimeout(()=>{if(wanted)broken();},20000);
    // A late waiting event may not be followed by playing or timeupdate.
    // Only an advancing media clock may restore the label. Never ask the
    // network for another MP3 or restart a paused or hidden recording.
    function inspectClock(){
      if(!wanted||!watchdog)return;
      if(!visible()){suspend();return;}
      if(pending===null&&!dragging&&!player.paused&&!player.seeking&&
         !player.muted&&player.readyState>=2&&player.currentTime*1000>at+1){
        followClock();
      }
      if(wanted&&watchdog)clockCheck=setTimeout(inspectClock,250);
    }
    clockCheck=setTimeout(inspectClock,250);
  }
  function apply(){
    if(pending===null||player.readyState<1||!loaded)return;
    // WebKit may emit loadedmetadata while the MP3 duration is still
    // zero or estimated from the first frame. Seeking against that value
    // can jump to the wrong sentence. Keep only the most recent target.
    clearTimeout(metadataCheck);metadataCheck=0;
    const duration=player.duration;
    if(!Number.isFinite(duration)||Math.abs(duration-total/1000)>.55){
      if(wanted){
        player.muted=true;
        metadataCheck=setTimeout(apply,80);
      }
      return;
    }
    const pos=pending;
    pending=null;
    try{
      player.currentTime=pos/1000;
      // Applying a non-default rate before the decoder has indexed the
      // MP3 can start another seek while its duration is still provisional.
      if(player.playbackRate!==Number(speed.value))player.playbackRate=Number(speed.value);
      player.muted=false;
      if(wanted&&!player.seeking&&!player.paused&&player.readyState>=3){
        endWait();
        note.textContent='播放中';
      }
    }catch{broken();}
  }
  function move(ms){
    at=clamp(ms);
    if(located>=0&&at!==cues[located].from){
      located=-1;
      if(!wanted)sourceNote();
    }
    pending=at;
    if(at===total)stop('已播完');
    if(loaded)apply();
    display();
  }
  function play(ms=at>=total?0:at){
    if(!visible())return;
    located=-1;
    radio?.stopRadio();
    // Resolve the device copy before starting a network request, even
    // for automatic episode transitions. A pause invalidates this intent.
    if(checking&&!fileURL){
      const epoch=++stampID;
      at=clamp(ms);
      wanted=true;failed=false;started=true;
      warn();display();
      note.textContent='正在檢查離線音檔…';
      checking.then(()=>{if(stampID===epoch&&wanted&&visible())play(ms);});
      return;
    }
    // Keep the current media clock running if a copy is saved or removed
    // while listening. Switch sources on the next play or explicit seek.
    const selected=fileURL||copy||url;
    if(loaded&&selected!==media)release(true);
    media=selected;
    const id=++stampID;
    warn();
    started=true;failed=false;wanted=true;
    if(!loaded){
      loaded=true;
      player.src=media;
    }
    move(ms);
    if(!wanted)return;
    endWait();wait();
    try{
      const task=player.play();
      task?.then(()=>{
        if(id!==stampID||closed){if(!wanted)player.pause();return;}
        if(!visible())stop('已暫停');
        else if(!player.paused&&!player.seeking)playing();
      },e=>{
        if(id!==stampID||closed)return;
        if(e?.name==='NotAllowedError'){
          stop('等待點選');
          warn('瀏覽器暫停了聲音。請按播放再試。');
        }else broken();
      });
    }catch{broken();}
  }
  function playing(){
    if(!wanted){player.pause();return;}
    if(!visible()){stop('已暫停');return;}
    apply();
    if(!wanted||pending!==null||player.seeking)return;
    endWait();
    note.textContent='播放中';
    display();
  }
  function suspend(){
    practice.end();
    finder.close();
    bank?.suspend();
    if(chain)chain.checked=false;
    chainOptions();
    dragging=false;
    if(wanted||!player.paused)stop('已暫停');
  }
  function release(keepPractice=false){
    stop(undefined,keepPractice);
    loaded=false;
    player.removeAttribute('src');
    player.load();
    fileURL='';
    media=copy||url;
  }
  function destroy(){
    if(closed)return;
    closed=true;
    ++request;
    finder.close();
    watch.abort();
    bank?.destroy();
    copy='';
    release();
  }
  function step(delta){
    if(!visible())return;
    const next=clamp(sample()+delta);
    if(wanted&&next<total)play(next);
    else move(next);
  }
  on(player,'loadedmetadata',apply);
  // Repeated duration notifications can arrive faster than video frames.
  // While the index is incomplete leave the bounded recheck in charge.
  on(player,'durationchange',()=>{if(!metadataCheck)apply();});
  on(player,'playing',playing);
  on(player,'waiting',wait);
  on(player,'seeked',()=>{if(wanted&&!player.paused)playing();});
  on(player,'ended',()=>{
    if(!loaded||!player.ended||pending!==null)return;
    const advance=!practice.active&&chain?.checked&&wanted&&!fileURL&&visible()&&!dragging;
    at=total;pending=null;
    stop('已播完');
    if(advance)onSwitch(after.id,true,speed.value,!!through?.checked);
  });
  on(player,'pause',()=>{
    if(wanted&&player.paused&&!player.ended&&!player.error)stop('已暫停');
  });
  on(player,'error',()=>{if(loaded&&player.error)broken();});
  function followClock(){
    if(!wanted||player.seeking||pending!==null||!loaded||dragging)return;
    if(!visible()){suspend();return;}
    const next=clamp(player.currentTime*1000);
    if(!Number.isFinite(next))return;
    // Some WebKit seeks emit a late waiting event without another playing
    // event. The media clock actually advancing is evidence of recovery.
    if(next>at&&player.readyState>=2&&!player.paused&&!player.muted&&note.textContent==='載入中…'){
      endWait();
      note.textContent='播放中';
    }
    at=next;
    display();
    practice.check();
  }
  on(player,'timeupdate',followClock);
  on(document,'visibilitychange',()=>{if(document.hidden)suspend();});
  on(window,'pagehide',e=>{if(e.persisted)suspend();else destroy();});
  on(slider,'input',()=>{practice.end();dragging=true;display();});
  on(slider,'change',()=>{
    const n=clamp(Number(slider.value));
    practice.end();
    dragging=false;
    if(wanted&&n<total)play(n);
    else move(n);
  });
  on(slider,'pointercancel',()=>{dragging=false;display();});
  on(slider,'blur',()=>{if(dragging){dragging=false;display();}});
  on(speed,'change',()=>{if(pending===null&&loaded)player.playbackRate=Number(speed.value);practice.check();});
  if(chain)on(chain,'change',()=>practice.end());
  on(q('input[type=file]'),'change',async e=>{
    const f=e.target.files[0];
    e.target.value='';
    if(!f||!visible())return;
    const seq=++request;
    suspend();
    warn();
    note.textContent='核對音檔中…';
    try{
      if(f.size!==story.bytes)throw Error('file');
      const bytes=await f.arrayBuffer();
      const hash=await crypto.subtle.digest('SHA-256',bytes);
      if(Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')!==story.sha)throw Error('file');
      if(!visible()||seq!==request)return;
      // Hold one verified copy in memory. WebKit can reject a blob URL
      // during a change of media source, especially when disconnected.
      const next=await new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onload=()=>resolve(reader.result);
        reader.onerror=reader.onabort=()=>reject(Error('read'));
        reader.readAsDataURL(new Blob([bytes],{type:'audio/mpeg'}));
      });
      if(!visible()||seq!==request)return;
      release();
      fileURL=media=next;
      failed=false;
      display();
      sourceNote();
    }catch(err){
      if(!live()||seq!==request)return;
      sourceNote();
      warn(err?.message==='file'?'檔案和目前的有聲版不符。若使用早期試聽檔，可改用下方的「下載 MP3」。':'無法在本機核對音檔。可直接用手機播放器開啟 MP3。');
    }
  });
  if(radio)on(q('[data-ride]'),'click',async e=>{
    const button=e.currentTarget;
    if(!visible()||fileURL||button.disabled)return;
    button.disabled=true;
    warn();
    try{
      await radio.openRadio(id,()=>{
        if(!visible()||fileURL||dragging)return null;
        suspend();
        return {ms:at>=total?0:at,rate:Number(speed.value)};
      });
    }catch(error){if(live())warn('隨行收聽無法開啟。'+error.message);}
    finally{button.disabled=false;}
  });
  on(root,'click',e=>{
    const b=e.target.closest('button');
    if(!b||!visible()||b.disabled)return;
    if(b.hasAttribute('data-edition')){
      const target=b.dataset.edition;
      if(target&&(target===before?.id||target===after?.id))onSwitch(target,false,speed.value,false);
      return;
    }
    const {cue,part,story,mark}=b.dataset;
    if(cue!=null||part!=null||['play','mini','recall','prev','next'].includes(story))practice.cancel();
    if(cue!=null){play(cues[Number(cue)].from);return;}
    if(part!=null){play(chapters[Number(part)].from);return;}
    if(story==='play'||story==='mini'){if(wanted)stop('已暫停');else play();return;}
    if(story==='prev'||story==='next'){step(story==='prev'?-10000:10000);return;}
    if(story==='reload'){access();return;}
    if(story==='filter'){filter=!filter;markers();return;}
    if(!state||blocked||writing)return;
    if(story==='recall'&&state.point!=null){play(state.point);return;}
    if(story==='pin'||story==='forget'){
      const point=story==='pin'?sample():null;
      if(point!==null&&point>=total){display();return;}
      access({...state,point});
      return;
    }
    if(mark!=null){
      const i=Number(mark);
      const marks=state.marks.includes(i)?state.marks.filter(k=>k!==i):[...state.marks,i].sort((a,b)=>a-b);
      access({...state,marks});
    }
  });
  if(!personal)on(window,'storage',e=>{
    if(e.key===null||e.key==='warmth:fm:public:'+id)access();
  });
  display();
  markers();
  access();
  return {suspend,destroy,play,locate};
}

// Only one episode owns an audio element. Destroy first so a late play()
// result, file reader or marker write cannot update the next episode.
export function mountSeries(target,{id='tide1',current=()=>true,radio,offline,personal=false,store,onEpisode,source,fragment='',embedded=false}={}){
  let player=null,active=null,closed=false,showing=id;
  function open(id,autoplay=false,rate='1',continueNext=false){
    const selected=storyById(id);
    if(closed||!current()||!selected)return;
    const switching=!!player;
    showing=id;
    const session=active={};
    player?.destroy();
    const mine=()=>!closed&&active===session&&current();
    player=mountStory(target,{
      id,personal,embedded,radio,offline,url:source?.(selected),storage:store?.(id),rate,current:mine,
      continueNext,
      onLocate(next,index,speed){
        if(!mine()||document.hidden||!target.isConnected)return;
        if(!Number.isInteger(index)||!storyById(next)?.cues[index])return;
        open(next,false,speed);
        player?.locate(index,true);
      },
      onSwitch(next,play,speed,follow){
        if(!mine()||document.hidden||!target.isConnected)return;
        if(next!==adjacentStory(id,1)?.id&&(play||next!==adjacentStory(id,-1)?.id))return;
        open(next,play,speed,!!(play&&follow));
      }
    });
    if(switching){
      const title=target.querySelector('.af-story h1');
      if(title){title.tabIndex=-1;title.focus({preventScroll:true});}
      if(personal)target.scrollTop=0;
      else target.scrollIntoView({block:'start'});
    }
    onEpisode?.(selected);
    if(autoplay&&mine())player.play(0);
  }
  open(id);
  function fromLink(hash,focus=false){
    const index=parseCue(showing,hash);
    return index!==null&&!!player?.locate(index,focus);
  }
  fromLink(fragment);
  return {
    fromLink,
    suspend(){player?.suspend();},
    destroy(){
      closed=true;active=null;
      player?.destroy();player=null;
    }
  };
}
