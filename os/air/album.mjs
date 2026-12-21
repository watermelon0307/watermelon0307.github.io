import {mountMixdown} from './mixdown.mjs';
import {mountAlbumList} from './album-list.mjs';
import {trackNames,ScorePlayer,lengthMs,albumPoint} from './music.mjs';
import {makeWav,gain} from './wav.mjs';
export {makeWav};

// One score player shared with the group desk. Standalone listening never
// reaches the room, a language model, an external catalogue or a microphone.
const order=Object.keys(trackNames);
const notes={
  rain:'輕雨落在石板路上', sunrise:'清晨月台，車門將開', pool:'退潮後，水面接住了光',
  kite:'沿著風走上山坡', midnight:'老唱片與跳動的窗燈', garden:'夜色慢慢走進溫室',
  orbit:'城市在雲層下方', paper:'一封信飛出窗外', signal:'遠方傳來的燈號'
};
const paths={
  play:'M8 5v14l12-7Z', pause:'M7 5v14M17 5v14', previous:'M19 5v14L8 12Z M5 5v14',next:'M5 5v14l11-7Z M19 5v14',
  heart:'M12 20S3 14.7 3 8.6a4.8 4.8 0 0 1 9-2.4 4.8 4.8 0 0 1 9 2.4C21 14.7 12 20 12 20Z',
  wave:'M3 11v2m4-6v10m5-14v18m5-13v8m4-6v4',volume:'M4 10v4h4l5 4V6l-5 4H4m13-2q4 4 0 8',
  export:'M5 15v5h14v-5M12 3v12M7 10l5 5 5-5'
};
const glyph=k=>'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[k]+'"/></svg>';
const num=i=>String(i).padStart(2,'0');
const mmss=sec=>Math.floor(sec/60)+':'+num(Math.floor(sec%60));

function landscape(){
  const lines=Array.from({length:27},(_,i)=>{
    const y=204+5*i;
    return '<path d="M-40 '+y+' Q150 '+(198+i*7)+' 352 '+(210+i*4)+' T810 '+(y-7)+'"/>';
  }).join('');
  const reflection=Array.from({length:18},(_,i)=>{
    const left=516+i*2+(i%3)*7;
    return '<path d="M'+left+' '+(211+i*5)+'h'+(94-i*4)+'"/>';
  }).join('');
  return `<svg class="af-scene" viewBox="0 0 760 326" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="afsky" x2=".87" y2=".46"><stop stop-color="#11343e"/><stop offset=".56" stop-color="#35777d"/><stop offset="1" stop-color="#b5cfc2"/></linearGradient>
      <linearGradient id="afbay" x2="0" y2="1"><stop stop-color="#467e7b"/><stop offset="1" stop-color="#163c46"/></linearGradient>
      <pattern id="afdrip" width="69" height="68" patternUnits="userSpaceOnUse">
        <path d="M13 0l-4 13M65 24l-8 23M32 40l-4 13" stroke="#fffde6" stroke-opacity=".18" stroke-width="1.3"/>
      </pattern>
    </defs>
    <path fill="url(#afsky)" d="M0 0h760v326H0z"/>
    <path fill="url(#afdrip)" d="M0 0h760v204H0z"/>
    <circle cx="562" cy="146" r="86" fill="#ffdaa0"/>
    <circle cx="562" cy="146" r="96" fill="none" stroke="#ffd599" opacity=".55"/>
    <path fill="#729991" d="M190 215q130-95 246-44t166-2Q707 101 800 149v70Z"/>
    <path fill="#356064" d="M394 221q91-79 160-40t137-26q39-32 90-31v103Z"/>
    <path fill="url(#afbay)" d="M0 201h760v125H0z"/>
    <g fill="none" stroke="#bddcd0" stroke-width="1.4" opacity=".34">${lines}</g>
    <g fill="none" stroke="#ffdc9a" stroke-width="2.4" opacity=".88">${reflection}</g>
    <path fill="#0c3740" d="M761 166l-37-8-45 25-43 9-28 26h153z"/>
    <path fill="#fff2d7" d="M658 124l-7 67h27l-7-67z"/>
    <path fill="#dd7859" d="M656 148h17l1 13h-19zm-4-26h25v7h-25zm1-14 12-10 12 10Z"/>
    <path fill="#fff3b7" stroke="#133941" stroke-width="3" d="M657 110h15v11h-15z"/>
    <path fill="#173843" d="M661 175h6v15h-6zm1-40h4v7h-4z"/>
    <path fill="#fff7c9" opacity=".46" d="M656 113 423 96v47l233-25Z"/>
    <g stroke="#103b45" stroke-width="2.4" stroke-linecap="round" fill="none"><path d="M418 59q8-1 12 6 4-8 12-9m6 20q5-2 9 4 3-6 8-6m-83 14q5-1 8 4 4-6 9-6"/></g>
    <path fill="#092f39" d="M-20 161q119-23 214 43t128 50q80-5 140 67l20 28H-20z"/>
    <path stroke="#d5e5ce" stroke-width="1.6" fill="none" opacity=".52" d="M0 236q155-1 224 43t146 55M0 254q155-1 224 43t146 55M0 272q155-1 224 43t146 55"/>
  </svg>`;
}

const empty=()=>({v:1,rev:0,likes:[],point:null});
const valid=x=>!!x&&x.v===1&&Number.isSafeInteger(x.rev)&&x.rev>=0&&Array.isArray(x.likes)&&
  x.likes.every(t=>order.includes(t))&&x.likes.length===new Set(x.likes).size&&
  (x.point===null||x.point&&order.includes(x.point.track)&&Number.isInteger(x.point.ms)&&x.point.ms>=0&&x.point.ms<lengthMs);

export function publicStorage(){
  const key='warmth.angel.fm.preview.v1';
  const read=()=>{
    const s=localStorage.getItem(key);
    if(s===null)return empty();
    const data=JSON.parse(s);
    if(!valid(data))throw Error('unknown');
    return data;
  };
  return {read,save:x=>{
    const put=()=>{
      if(!valid(x)||x.rev!==read().rev)throw Error('changed');
      const result={...x,rev:x.rev+1};
      localStorage.setItem(key,JSON.stringify(result));
      return result;
    };
    return navigator.locks?.request?navigator.locks.request(key,put):put();
  }};
}

function cover(personal,radio){
  return `<header class="af-art">${landscape()}
    <div class="af-caption"><span>ANGEL <i>FM</i>　/　01</span><h2>晴雨之間</h2><small>原創選集　·　09 首　07:12</small></div>
  </header>
  <section class="af-deck" aria-label="播放控制">
    <div class="af-now">
      <div><div class="af-kicker" data-status role="status"></div>
        <strong data-title></strong><p data-subtitle></p></div>
      <button type="button" data-record="like" class="af-like" aria-label="收藏目前曲目" disabled>${glyph('heart')}</button>
    </div>
    <div class="af-rail"><time data-elapsed>0:00</time><input aria-label="播放位置" data-seek type="range" min="0" max="47999" step="1" value="0"><time>0:48</time></div>
    <div class="af-main">
      <button type="button" data-record="previous" aria-label="上一首">${glyph('previous')}</button>
      <button type="button" data-record="toggle" class="af-play" aria-label="播放">${glyph('play')}</button>
      <button type="button" data-record="next" aria-label="下一首">${glyph('next')}</button>
    </div>
    <div class="af-modes">
      <select data-mode aria-label="播放順序"><option value="once">依序播放</option><option value="single">單曲循環</option><option value="loop">清單循環</option><option value="shuffle">隨機播放</option></select>
      <select data-timer aria-label="定時停止"><option value="">定時停止</option><option value="song">播完這首</option><option value="5">5 分鐘後</option><option value="10">10 分鐘後</option><option value="20">20 分鐘後</option><option value="30">30 分鐘後</option></select>
    </div>
    <div class="af-level">${glyph('volume')}<input data-vol type="range" min="0" max="100" value="48" aria-label="音量"><output data-percent>48%</output></div>
    <small data-remain></small>
    ${radio?'<button type="button" data-ride>隨行收聽　·　切換應用繼續聽</button>':''}
    ${radio?'<small data-handoff></small>':''}
    <p class="af-alert" role="alert" data-issue></p><p class="af-alert" data-store-issue></p>
  </section>
  <section class="af-list" aria-label="曲目清單">
    <div class="af-tools">
      <button type="button" data-record="all" aria-pressed="true">全部曲目</button>
      <button type="button" data-record="filter" aria-pressed="false">我的收藏</button>
      <button type="button" data-record="custom" aria-pressed="false" hidden>自選</button>
    </div>
    <details class="af-arrange"></details>
    <p data-empty hidden>在上方按愛心收藏曲目。點「全部曲目」可回到完整歌單。</p>
    <ol>${order.map((key,i)=>`<li data-track="${key}">
      <button type="button" data-record="choose" data-id="${key}" aria-label="播放${trackNames[key]}">
        <span class="af-count">${num(i+1)}</span><span class="af-playing">${glyph('wave')}</span>
        <b>${trackNames[key]}</b><span class="af-heart">${glyph('heart')}</span><time>0:48</time></button>
    </li>`).join('')}</ol>
  </section>
  <footer class="af-foot">
    <label><input type="checkbox" data-remember disabled>記住播放位置</label>
    <p>${personal?'收藏和進度保存在目前的餘溫身分。':'收藏和進度只保存在這個瀏覽器，與餘溫帳號分開。'}關閉記錄會清除上次的位置。${radio?'除非選擇「隨行收聽」，切換畫面會暫停。':'切換畫面會暫停。'}</p>
    <button type="button" data-record="render">${glyph('export')}製作目前曲目的 WAV</button>
    <div data-ready role="status"></div>
    <details class="af-mixdown"></details>
  </footer>`;
}
export function mountAlbum(root,{storage=publicStorage(),current=()=>true,personal=false,radio,library,shared}={}){
  const $=q=>root.querySelector(q), btn=x=>$('[data-record="'+x+'"]');
  root.classList.add('af-records');
  root.innerHTML=cover(personal,radio);
  const elTitle=$('[data-title]'), seek=$('[data-seek]'), vol=$('[data-vol]'),mode=$('[data-mode]'),
    timer=$('[data-timer]'),remember=$('[data-remember]'),issue=$('[data-issue]'),warning=$('[data-store-issue]');
  const events=new AbortController(), watch=(el,name,cb)=>el.addEventListener(name,cb,{signal:events.signal});
  const player=new ScorePlayer(finish,gain);
  let track=order[0],ms=0,playing=false,starting=false,ended=false,pressed=false;
  let handoff=false;
  let seq=0,request=0,tick=0,deadline=0,alarm=0,slept=false;
  let filtered=false,custom=false,selection=[],bag=[],history=[],rendering=false,blobUrl='',closing=false;
  let likes=[],revision=0,canStore=false,tail=Promise.resolve(),lastSaved='',fresh=true;
  const present=()=>!closing&&root.isConnected&&current();
  const live=()=>present()&&!document.hidden;
  const queue=()=>custom?selection:filtered?order.filter(t=>likes.includes(t)):order;
  const mix=mountMixdown($('.af-mixdown'),{
    on:watch,visible:live,
    focusAudio(){
      radio?.stopRadio();
      if(playing||starting)pause(true);
    }
  });
  const editor=mountAlbumList($('.af-arrange'),{
    on:watch,current:present,likes:()=>likes,library,shared:personal?null:shared,
    apply(keys,autostart=false){
      if(!live()||pressed)return false;
      if(!keys.includes(track)&&(starting||playing))pause(true);
      selection=keys;
      collection('custom');
      btn('custom').focus({preventScroll:true});
      if(autostart){
        mode.value='once';
        start(keys[0],0);
        btn('toggle').scrollIntoView({block:'center'});
      }
      return true;
    }
  });
  const position=()=>playing&&player.context?Math.round(Math.max(0,Math.min(lengthMs-1,
    (player.context.currentTime-player.origin)*1000))):ms;
  const clock=value=>{
    seek.value=String(value);
    const sec=mmss(value/1000);
    $('[data-elapsed]').textContent=sec;
    seek.setAttribute('aria-valuetext',sec+' / 0:48');
    seek.style.setProperty('--progress',value*100/lengthMs+'%');
  };
  function draw(){
    if(closing)return;
    elTitle.textContent=trackNames[track];
    $('[data-subtitle]').textContent=notes[track];
    $('[data-status]').textContent=(starting?'正在準備':playing?'播放中':slept?'定時已到':ended?'已播完':ms?'已暫停':'準備播放')+
      '　/　'+(queue().includes(track)?num(queue().indexOf(track)+1):'清單外');
    const toggle=btn('toggle');
    toggle.innerHTML=glyph(playing?'pause':'play');
    toggle.setAttribute('aria-label',playing?'暫停':ended?'重新播放':'播放');
    const list=queue();
    mix.update(list);
    const noSelection=!list.length;
    if(radio){
      $('[data-ride]').disabled=noSelection||handoff;
      $('[data-handoff]').textContent=noSelection?'先收藏曲目或選擇其他歌單。':
        (custom?'自選歌單':filtered?'我的收藏':'全部曲目')+' · '+list.length+' 首。隨行時'+
        (!ended&&list.includes(track)?'從目前位置':'從第一首')+'依序播到結尾。';
    }
    toggle.disabled=starting||(!playing&&noSelection);
    btn('previous').disabled=btn('next').disabled=noSelection;
    btn('like').setAttribute('aria-pressed',String(likes.includes(track)));
    btn('like').setAttribute('aria-label',likes.includes(track)?'取消收藏目前曲目':'收藏目前曲目');
    btn('like').disabled=remember.disabled=!canStore;
    btn('filter').textContent='我的收藏 · '+likes.length;
    btn('filter').setAttribute('aria-pressed',String(filtered));
    btn('custom').hidden=!selection.length;
    btn('custom').textContent='自選 · '+selection.length;
    btn('custom').setAttribute('aria-pressed',String(custom));
    btn('all').setAttribute('aria-pressed',String(!filtered&&!custom));
    $('[data-empty]').hidden=!filtered||likes.length>0;
    for(const row of root.querySelectorAll('[data-track]')){
      const k=row.dataset.track,liked=likes.includes(k);
      row.hidden=!list.includes(k);
      row.querySelector('.af-count').textContent=num(list.indexOf(k)+1);
      row.classList.toggle('active',track===k);
      row.classList.toggle('sounding',playing&&track===k);
      row.classList.toggle('liked',liked);
      const b=row.querySelector('button');
      b.setAttribute('aria-current',String(track===k));
      b.setAttribute('aria-label',(k===track&&playing?'暫停':'播放')+trackNames[k]+(liked?'，已收藏':''));
    }
    if(!pressed)clock(position());
  }
  function cannotStore(){
    canStore=false;
    warning.textContent='無法更新收藏或進度，可能已在別處更改。重新開啟可再讀取。仍可播放與下載。';
    draw();
  }
  function save(force=false){
    if(!canStore||!current()||(!remember.checked&&!force))return;
    const point=remember.checked?{track,ms:position()}:null, snapshot={likes:likes.slice(),point};
    const version=JSON.stringify(snapshot);
    if(version===lastSaved)return;
    lastSaved=version;
    tail=tail.then(async()=>{
      if(!canStore||!current())return;
      const saved=await storage.save({v:1,rev:revision,...snapshot});
      if(!valid(saved)||saved.rev!==revision+1)throw Error('stale');
      revision=saved.rev;
    }).catch(cannotStore);
  }
  const ready=Promise.resolve().then(()=>storage.read()).then(state=>{
    if(!valid(state))throw Error('unknown state');
    if(!present())return;
    canStore=true;revision=state.rev;likes=state.likes.slice();remember.checked=!!state.point;
    if(fresh&&state.point){track=state.point.track;ms=state.point.ms;}
    lastSaved=JSON.stringify({likes,point:state.point});
    draw();
  }).catch(cannotStore);

  function timing(){
    const s=deadline?Math.max(0,Math.ceil((deadline-Date.now())/1000)):0;
    $('[data-remain]').textContent=timer.value==='song'?'本首結束時停止':deadline?'距離停止　'+mmss(s):'';
  }
  function clearAlarm(){
    clearTimeout(alarm);deadline=0;timer.value='';timing();
  }
  function pause(release=false){
    ++request;
    ms=position();starting=playing=pressed=false;
    clearInterval(tick);
    if(release)player.release();else player.stop();
    if(!closing){draw();save();}
  }
  function sleep(){
    mix.pause();slept=true;clearAlarm();pause(true);
  }
  function step(direction){
    const list=queue();
    if(!list.length)return;
    if(mode.value!=='shuffle'){
      const at=list.indexOf(track);
      if(at<0)return direction>0?list[0]:list.at(-1);
      return list[(at+direction+list.length)%list.length];
    }
    if(direction<0&&history.length)return history.pop();
    if(!bag.length)bag=list.filter(k=>k!==track);
    if(!bag.length)return track;
    if(history.length>=30)history.shift();
    if(list.includes(track))history.push(track);
    return bag.splice(Math.floor(Math.random()*bag.length),1)[0];
  }
  function finish(){
    if(!playing||closing)return;
    clearInterval(tick);
    playing=false;pressed=false;ms=0;
    if(!live()){pause(true);return;}
    if(timer.value==='song'||deadline&&Date.now()>=deadline){sleep();return;}
    if(!queue().length||(mode.value==='once'&&track===queue().at(-1))){
      ended=true;clearAlarm();pause(true);return;
    }
    start(mode.value==='single'&&queue().includes(track)?track:step(1),0);
  }
  async function start(next,offset){
    if(!live()||!order.includes(next))return;
    mix.pause();
    radio?.stopRadio();
    const token=++request;
    clearInterval(tick);
    issue.textContent='';fresh=false;pressed=playing=slept=ended=false;
    track=next;ms=offset;starting=true;
    player.stop();
    draw();
    try{
      if(!await player.enable()||token!==request)return;
      if(!live()){pause(true);return;}
      starting=false;playing=true;
      player.volume(Number(vol.value));
      player.sync({track,seq:++seq,cue:new Date(0).toISOString(),lengthMs},ms);
      draw();save();
      let savedAt=performance.now();
      tick=setInterval(()=>{
        if(!live()){pause(true);return;}
        if(deadline&&Date.now()>=deadline){sleep();return;}
        if(player.context?.state!=='running'){pause(true);issue.textContent='音訊已暫停，請再按播放。';return;}
        if(!pressed)clock(position());
        if(deadline)timing();
        if(performance.now()-savedAt>8000){save();savedAt=performance.now();}
      },200);
    }catch(e){
      if(token!==request)return;
      pause(true);
      issue.textContent='瀏覽器無法啟動音訊。請在支援 Web Audio 的瀏覽器打開，再按播放。';
    }
  }
  function toggle(){
    if(playing||starting){pause();return;}
    const list=queue();
    if(ended||!list.includes(track))start(list[0],0);
    else start(track,ms);
  }
  function collection(which){
    if(which==='custom'&&!selection.length)return;
    filtered=which==='filter';custom=which==='custom';
    bag=[];history=[];
    const list=$('.af-list ol');
    // Keep keyboard focus order and the visible order in sync.
    for(const k of new Set([...(custom?selection:[]),...order]))
      list.append($('[data-track="'+k+'"]'));
    draw();
  }
  function revoke(){
    if(blobUrl)URL.revokeObjectURL(blobUrl);
    blobUrl='';
  }
  async function render(){
    if(rendering||!live())return;
    const target=track,out=$('[data-ready]');
    revoke();
    btn('render').disabled=rendering=true;
    out.textContent='正在合成《'+trackNames[target]+'》…';
    try{
      const file=await makeWav(target);
      if(!present())return;
      const a=document.createElement('a');
      blobUrl=URL.createObjectURL(file);
      a.href=blobUrl;
      a.download='ANGEL FM - '+trackNames[target]+'.wav';
      a.textContent='下載《'+trackNames[target]+'》 · WAV 8.5 MB';
      out.replaceChildren(a);
    }catch{
      if(present())out.textContent='這個瀏覽器無法匯出音檔。可以繼續收聽，或改用其他瀏覽器。';
    }finally{
      btn('render').disabled=rendering=false;
    }
  }
  watch(root,'click',e=>{
    const b=e.target.closest('[data-record]');
    if(!b||b.disabled||!live())return;
    const {record:k,id}=b.dataset;
    if(k==='toggle')toggle();
    if(k==='choose'){
      bag=[];history=[];
      if(track===id&&!ended)toggle();else start(id,0);
    }
    if(k==='previous'||k==='next')start(step(k==='next'?1:-1),0);
    if(k==='like'&&canStore){
      likes=likes.includes(track)?likes.filter(x=>x!==track):likes.concat(track);
      bag=[];history=[];
      draw();save(true);
    }
    if(k==='all'||k==='filter'||k==='custom')collection(k);
    if(k==='render')render();
  });
  if(radio)watch($('[data-ride]'),'click',async e=>{
    const button=e.currentTarget;
    if(!live()||button.disabled)return;
    issue.textContent='';
    button.disabled=handoff=true;
    try{
      await radio.openRadio('fair',()=>{
        if(!live()||pressed)return null;
        if(timer.value)throw Error('原定時仍有效。請先取消定時，再於隨行收聽內設定。');
        const point=albumPoint(queue(),track,position(),ended);
        if(!point)throw Error('目前歌單沒有曲目。');
        mix.pause();pause(true);
        return {...point,volume:Number(vol.value)/100};
      });
    }catch(error){if(present())issue.textContent='隨行收聽無法開啟。'+error.message;}
    finally{handoff=false;if(present())draw();}
  });
  watch(remember,'change',()=>save(true));
  watch(vol,'input',()=>{
    player.volume(Number(vol.value));
    $('[data-percent]').textContent=vol.value+'%';
  });
  watch(seek,'keydown',e=>{
    const delta={ArrowRight:5000,ArrowUp:5000,ArrowLeft:-5000,ArrowDown:-5000}[e.key];
    if(delta){
      e.preventDefault();seek.value=String(Math.max(0,Math.min(lengthMs-1,Number(seek.value)+delta)));
      seek.dispatchEvent(new Event('change'));
    }
  });
  watch(seek,'input',()=>{pressed=true;clock(Number(seek.value));});
  watch(seek,'pointercancel',()=>{pressed=false;clock(position());});
  watch(seek,'change',()=>{
    pressed=fresh=ended=false;ms=Number(seek.value);
    if(playing||starting)start(track,ms);else{draw();save();}
  });
  watch(mode,'change',()=>{bag=[];history=[];});
  watch(timer,'change',()=>{
    clearTimeout(alarm);deadline=0;
    const mins=Number(timer.value);
    if(mins>0){
      deadline=Date.now()+60000*mins;
      alarm=setTimeout(sleep,60000*mins);
    }
    timing();
  });
  const suspend=()=>{if(!closing){mix.suspend();pause(true);clearAlarm();}};
  watch(document,'visibilitychange',()=>{if(document.hidden)suspend();});
  watch(window,'pagehide',suspend);
  draw();
  return {
    ready,suspend,
    async destroy(){
      if(!closing){suspend();closing=true;events.abort();editor.destroy();mix.destroy();revoke();}
      await tail;
    }
  };
}
