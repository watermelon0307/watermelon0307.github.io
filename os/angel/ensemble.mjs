// Private ANGEL FM listening. The clock below is the audio device clock,
// never elapsed wall time. A suspended context cannot earn a listen.
import {ScorePlayer,trackNames,lengthMs} from '../air/music.mjs';
import {library} from './playlist.mjs';

// Keep a margin for the next answer. An unfinished line is cancelled at
// the end of each track and may already count toward a provider's bill.
export function roomForComment(seconds,previousMs=0){
  const margin=Math.max(8,Math.min(31,previousMs/1000+1));
  return Number.isFinite(seconds)&&seconds>=0&&lengthMs/1000-seconds>=margin;
}

export class BandScore {
  constructor({tick,ended,interrupted}){
    this.tick=tick;this.endedTrack=ended;this.interrupted=interrupted;
    this.duration=lengthMs/1000;this.serial=0;this.offset=0;this.paused=true;
    this.ended=false;this.level=56;
    this.player=new ScorePlayer(()=>{
      this.offset=this.duration;this.paused=true;this.ended=true;
      clearTimeout(this.poll);
      this.endedTrack();
    },2.5);
  }
  get currentTime(){
    return !this.paused&&this.player.context?
      Math.min(this.duration,Math.max(this.offset,this.player.context.currentTime-this.player.origin)):this.offset;
  }
  get running(){return !this.paused&&this.player.context?.state==='running';}
  get timeForComment(){return roomForComment(this.currentTime,this.latency);}
  volume(p){
    this.level=Math.max(0,Math.min(100,Math.round(p)))||0;
    this.player.volume(this.level);
  }
  async unlock(){
    // Some WebKit versions leave resume() pending until a user gesture.
    let timer;
    try {
      const success=await Promise.race([this.player.enable(),new Promise(resolve=>{
        timer=setTimeout(()=>resolve(false),2400);
      })]);
      if(!success)throw Error('audio');
    }finally{clearTimeout(timer);}
  }
  async start(track,restart){
    if(!Object.hasOwn(trackNames,track))throw Error('track');
    this.pause();
    const order=this.serial;
    if(restart||this.track!==track||this.ended)this.offset=0;
    this.track=track;this.ended=false;
    try {
      await this.unlock();
      if(order!==this.serial)return false;
      this.player.sync({track,seq:order,cue:new Date(0).toISOString()},this.offset*1000);
      if(!this.player.out)throw Error('audio');
      this.paused=false;
      const beat=()=>{
        if(order!==this.serial||this.paused)return;
        if(!this.running){
          this.pause();this.interrupted();return;
        }
        this.tick();
        if(order===this.serial&&!this.paused)this.poll=setTimeout(beat,240);
      };
      beat();
      return true;
    }catch(e){
      if(order!==this.serial)return false;
      this.release();
      throw e;
    }
  }
  pause(){
    ++this.serial;clearTimeout(this.poll);
    this.offset=this.currentTime;
    this.paused=true;
    this.player.stop();
  }
  release(){this.pause();this.player.release();}
}

export function arrange({AN,box,id,st,cast,current,done,back}){
  const path='/api/an/rooms/'+encodeURIComponent(id)+'/band';
  const esc=AN.esc,tracks=st.originals;
  if(!Array.isArray(tracks)||tracks.length!==Object.keys(trackNames).length||
     new Set(tracks.map(t=>t.score)).size!==tracks.length||
     !tracks.every(t=>Object.hasOwn(trackNames,t.score)&&trackNames[t.score]===t.title))throw Error('score version');
  const byId=k=>tracks.find(t=>t.score===k);
  const who=cast.map(id=>st.mine.find(a=>a.id===id)?.name).join('、');
  const titles=keys=>keys.map(k=>'《'+byId(k).title+'》').join(' → ');
  const selected=[],events=new AbortController();
  let limit=0,remember=false,preview='',timer,sample='',active=0,working=false,starting=false;
  const alive=()=>current()&&!events.signal.aborted&&box.isConnected&&AN.W?.isCurrentProfile?.()!==false;
  const trial=new ScorePlayer(stop,2.5);
  const button=(k,text,more='')=>'<button type="button" data-ensemble="'+k+'" '+more+'>'+esc(text)+'</button>';
  const actions=html=>'<div class="fm-e-tools">'+html+'</div>';
  const opt=(n,text,on)=>'<option value="'+n+'"'+(on?' selected':'')+'>'+esc(text)+'</option>';
  box.innerHTML='<section class="fm-editor" data-ensemble-root data-no-press aria-label="原創合聽">'+
    '<div class="fm-e-head"><strong tabindex="-1">原創合聽</strong><span data-status role="status"></span></div>'+
    '<p role="alert" data-issue></p><div data-body></div></section>';
  const root=box.firstElementChild,q=s=>root.querySelector(s),body=q('[data-body]'),issue=q('[data-issue]'),status=q('[data-status]');
  const fromLibrary=library({AN,body,status,actions,button,alive,lock,stop,top,error,pick,selected,titles});
  function top(){q('strong').focus({preventScroll:true});box.scrollTop=0;}
  function error(text){
    issue.textContent=text;
    if(text)top();
  }
  function stop(){
    ++active;clearTimeout(timer);trial.release();
    sample='';
    for(const b of body.querySelectorAll('[data-preview][aria-pressed=true]')){
      b.textContent='試聽 8 秒';b.setAttribute('aria-pressed','false');
    }
  }
  function destroy(){stop();events.abort();}
  async function audition(key,b){
    const playing=key===sample;
    stop();
    if(playing)return;
    const order=active;sample=key;
    error('');
    b.setAttribute('aria-pressed','true');b.textContent='停止試聽';
    try{
      timer=setTimeout(()=>{stop();error('音訊尚未啟用。請再按一次試聽。');},2400);
      AN.W?.host?.music?.stopRadio?.();
      if(!await trial.enable()||order!==active||!alive())return;
      clearTimeout(timer);
      const now=Date.now();
      trial.sync({seq:order,track:key,cue:new Date(now).toISOString(),lengthMs:8000},now);
      timer=setTimeout(stop,8200);
    }catch{
      if(order===active){stop();error('無法啟用音訊。請確認瀏覽器允許播放。');}
    }
  }
  function pick(){
    preview='';
    status.textContent='每首 48 秒';
    body.innerHTML='<p>和 '+esc(who)+' 一起聽</p><small>依點選順序排歌。音樂在本機播放，試聽不會請角色發言。</small>'+
      actions(button('likes','從收藏選歌')+button('files','從私人歌單或節目選歌'))+
      '<fieldset><legend>選 1 至 9 首</legend>'+
      tracks.map(t=>'<div class="fm-e-tools">'+
        button('track',t.title,'data-key="'+esc(t.score)+'" aria-pressed="'+selected.includes(t.score)+'"')+
        button('sample','試聽 8 秒','data-preview="'+esc(t.score)+'" aria-pressed="false"')+
        '<small>'+esc(t.cue)+'</small></div>').join('')+
      actions(button('all','全選')+button('clear','清空曲序'))+
      '<div data-order role="status"></div><div data-arrange hidden>'+
      '<label>調整順序<select data-choice></select></label>'+
      actions(button('up','上移')+button('down','下移')+button('remove','移除'))+
      actions(button('save','另存私人歌單'))+
      '</div></fieldset>'+
      '<fieldset><legend>這次的選擇</legend>'+
      '<label>角色短評上限<select data-budget></select></label>'+
      '<small>預設關閉。每首每位最多一句，整首最多三句，兩次至少隔 20 秒。每天已用 '+st.day.used+' / '+st.day.cap+' 次。模型服務可能計費，失敗或取消也會計入次數。</small>'+
      '<label>一起聽的紀錄<select data-memory>'+opt(0,'不留在角色聊天室',!remember)+opt(1,'儲存曲名與聆聽時間',remember)+'</select></label>'+
      '<small>選擇儲存會在每位角色的聊天室留下紀錄，並依記憶設定存入回憶。只計入聽滿 10 秒的曲子。房內已送出的文字會留在電台。</small></fieldset>'+
      actions(button('back','換角色')+button('review','核對一起聽','class="is-main"'));
    update();top();
  }
  function position(){
    const index=q('[data-choice]').selectedIndex;
    q('[data-ensemble=up]').disabled=index<=0;
    q('[data-ensemble=down]').disabled=index<0||index>=selected.length-1;
  }
  function move(step){
    const i=q('[data-choice]').selectedIndex,j=i+step;
    if(i<0||j<0||j>=selected.length)return;
    const [key]=selected.splice(i,1);
    if(step)selected.splice(j,0,key);
    update(step?key:selected[i]||selected.at(-1));
  }
  function update(focus){
    for(const b of body.querySelectorAll('[data-key]'))b.setAttribute('aria-pressed',String(selected.includes(b.dataset.key)));
    q('[data-order]').textContent=selected.length?selected.length+' 首 · '+titles(selected):'尚未選歌';
    const dropdown=q('[data-choice]'),item=focus||dropdown.value;
    q('[data-arrange]').hidden=!selected.length;
    dropdown.innerHTML=selected.map((k,i)=>opt(k,(i+1)+' · '+byId(k).title,k===item)).join('');
    position();
    const max=Math.min(selected.length*Math.min(st.max.songCap,cast.length),6,Math.max(0,st.day.cap-st.day.used));
    limit=Math.min(limit,max);
    q('[data-budget]').innerHTML=Array.from({length:max+1},(_,n)=>opt(n,n?'最多 '+n+' 次':'只聽音樂，不生成',limit===n)).join('');
    q('[data-ensemble=review]').disabled=!selected.length;
  }

  function confirm(r){
    preview=r.token;
    status.textContent='請核對';
    const parts=r.limit?r.members.map(({profile:p,model:m})=>
      '<li><b>'+esc(p.name)+'</b><small>'+esc([m.mode==='official'?'餘溫官方':'自訂服務',m.provider,m.model].filter(Boolean).join(' · '))+'</small>'+
      '<p>'+esc([p.bio,p.style,p.tone,p.interests.join('、')].filter(Boolean).join(' · ')||'只帶入名字')+'</p></li>').join(''):'';
    body.innerHTML='<p>和 '+esc(who)+' 一起聽 '+r.queue.length+' 首</p>'+
      '<ol>'+r.queue.map(t=>'<li><b>'+esc(t.title)+'</b>'+esc(t.cue)+'</li>').join('')+'</ol>'+
      (r.limit?'<strong>送給模型的資料</strong><p>每次使用發言者自己的設定、本首曲名、音樂提示和本首已發表的角色短評。自訂服務依供應商計費，官方算「其他背景工作」。</p>'+
        '<ol>'+parts+'</ol><p>最多生成 '+r.limit+' 次，依作息、每日上限和安靜時段調整。授權只用於這場，最長 30 分鐘。</p>':
        '<p>這場只聽音樂，不呼叫模型。</p>')+
      '<p>'+(r.remember?'結束時留下曲名和時間，依設定寫入角色記憶。':'不寫入角色聊天室和記憶。')+
        ' 電台裡送出的文字仍會保留。</p>'+
      actions(button('edit','調整')+button('start','確認並播放','class="is-main"'));
    top();
  }
  function lock(on){
    working=on;
    if(on){
      for(const b of body.querySelectorAll('button:enabled,select:enabled,input:enabled')){
        b.disabled=true;
        b.dataset.wasEnabled='1';
      }
    }else for(const b of body.querySelectorAll('[data-was-enabled]')){
      b.disabled=false;
      delete b.dataset.wasEnabled;
    }
    root.setAttribute('aria-busy',String(on));
  }
  async function submit(start){
    stop();
    error('');lock(true);starting=start;
    status.textContent=start?'啟動音訊中…':'正在核對…';
    let live;
    try{
      if(start){
        live=done.create();
        await live.unlock();
        if(!alive()||!current(true)){live.release();return;}
        status.textContent='正在開始…';
      }
      const payload=start?{v:1,op:'start',token:preview}:{v:1,op:'review',cast,tracks:selected.slice(),limit,remember};
      const r=await AN.api(path+'/original',payload);
      if(!alive()||!current(true)){
        live?.release();
        if(r.started)await AN.api(path+'/end',{ref:r.session.original.ref}).catch(()=>{});
        return;
      }
      if(start){
        destroy();done.begin(live,r);
      }else confirm(r);
    }catch(e){
      live?.release();
      if(!alive())return;
      status.textContent='尚未開始';
      error(e?.message==='audio'?'請允許瀏覽器播放音訊，再按一次確認。':AN.why(e));
      if(start&&e?.message!=='audio')preview='';
    }finally{
      if(!events.signal.aborted){
        starting=false;lock(false);
        if(!preview&&q('[data-ensemble=start]'))q('[data-ensemble=start]').disabled=true;
        if(q('[data-ensemble=review]'))update();
      }
    }
  }
  root.addEventListener('change',e=>{
    if(working)return;
    if(e.target.matches('[data-choice]'))position();
    if(e.target.matches('[data-budget]'))limit=Number(e.target.value);
    if(e.target.matches('[data-memory]'))remember=e.target.value==='1';
  },{signal:events.signal});
  root.addEventListener('click',e=>{
    const b=e.target.closest('[data-ensemble]');
    if(!b||b.disabled||working||!alive()||!current(true))return;
    if(b.dataset.ensemble==='sample'){audition(b.dataset.preview,b);return;}
    error('');
    const key=b.dataset.key;
    switch(b.dataset.ensemble){
      case 'track':
        if(selected.includes(key))selected.splice(selected.indexOf(key),1);
        else selected.push(key);
        update();break;
      case 'up':move(-1);break;
      case 'down':move(1);break;
      case 'remove':move(0);break;
      case 'clear':selected.length=0;update();break;
      case 'all':for(const t of tracks)if(!selected.includes(t.score))selected.push(t.score);update();break;
      case 'back':destroy();back();break;
      case 'review':submit(false);break;
      case 'edit':pick();break;
      case 'start':if(preview)submit(true);break;
      default:fromLibrary(b.dataset.ensemble,b);
    }
  },{signal:events.signal});
  pick();
  return {destroy,suspend(){
    stop();
    if(starting)status.textContent='畫面已離開，請回來核對';
  }};
}
