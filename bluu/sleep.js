'use strict';
const sleepLines={
 rain:'滴答、滴答……天空正在彈琴。|雨滴在窗戶上排隊耶。|外面下著雨，屋裡暖呼呼的。|聽……是小雨滴的腳步聲。|今晚的雨聲，像一首慢慢的歌。|布嚕最喜歡雨天的軟綿綿被窩了。|窗外的世界被雨水洗得亮晶晶的。|滴答……小雨滴也在說晚安。',
 sea:'嘩啦……海浪來了，又回去了。|今晚睡在藍色海洋的旁邊吧。|海風輕輕吹過布嚕的耳朵。|小魚們也要準備睡覺了嗎？|月亮在海面上畫了一條銀色的小路。|聽……大海正在慢慢呼吸。|布嚕撿到了一顆夢境貝殼。|今晚的夢，會不會是藍色的呢？',
 forest:'沙沙沙……樹葉正在聊天。|森林裡的小動物都準備回家啦。|微風穿過樹梢，聲音好輕呀。|今晚住在森林的小木屋裡。|布嚕看見一隻小小的螢火蟲。|樹木也有自己的晚安歌曲呢。|森林的夜晚，好安靜。|小葉子、小花朵，晚安啦。',
 train:'叮咚……晚安列車即將出發。|下一站，雲朵夢境。|請把今天的疲倦放進行李箱。|窗外的星星正在慢慢往後跑。|布嚕已經找到靠窗的小床位啦。|咔噠、咔噠……列車正在穿越夜晚。|今晚的車票，是一張星星形狀的票。|列車會繼續前進，可以安心休息囉。',
 snow:'嗚……窗外正在下棉花糖雪。|布嚕的耳朵要藏進圍巾裡。|壁爐暖暖的，雪花涼涼的。|今晚的世界穿上了白色睡衣。|啪滋、啪滋……是壁爐的聲音。|把被子拉高一點，變成暖暖糰子。|雪花正在替森林蓋被子。|晚安，小小的雪夜世界。',
 cloud:'啵……歡迎來到雲朵島。|這裡的地板也是軟綿綿的耶。|布嚕要在雲朵上滾一圈。|一顆星星、兩顆星星……唔，數不完了。|今晚的枕頭是天空送來的。|雲朵慢慢飄，夢境慢慢來。|月亮好像一塊彎彎的小餅乾。|布嚕已經找到最柔軟的那朵雲啦。',
 prepare:'嘿咻……這顆枕頭比布嚕還大！|噗、噗……變蓬鬆一點。|今晚的雲朵被子準備好了。|鑽進被窩裡，暖暖的。|唔……哪個方向比較舒服呢？|布嚕要變成一顆藍色糰子啦。|今晚是小熊的值班時間。|睡帽戴好，耳朵收好……咦，收不進去。|哈啊——好睏呀……|唔……眼睛快要關機了。|嘿咻……換一邊睡。|把小爪爪也藏進去。|晚安，今天的小世界。|嗚嚕……晚安……|這朵雲，今晚借布嚕當枕頭。',
 meditation:'布嚕的休息室，開門啦。|找一個舒服的位置，慢慢坐好。|現在不用急著完成任何事情。|讓周圍的聲音慢慢安靜下來。|今天就留一點時間給自己吧。|唔……布嚕也把小爪爪放鬆了。|可以閉上眼睛，也可以輕輕看著前方。|自然地呼吸，不需要刻意改變節奏。|想像自己坐在一朵柔軟的雲上。|如果有其他想法飄過，也沒有關係。',
 relax:'慢慢來，不用著急。|感受身體現在的姿勢。|聽聽周圍細小的聲音。|讓呼吸保持自然就好。|想法可以像雲朵一樣慢慢飄過。|不需要努力讓腦袋變得空白。|如果不舒服，可以隨時停止。|感受腳下或身下的支撐。|可以調整成更舒服的姿勢。|現在是一小段安靜的時間。',
 end:'慢慢睜開眼睛吧。|布嚕的雲朵休息室要收起來啦。|按照自己的速度回到日常。|嘿咻……布嚕伸個小懶腰。|可以再坐一會兒，不用急著起身。',
 nap:'今天的午睡地點，就決定是沙發啦。|唔……陽光曬得枕頭暖暖的。|小憩時間，啟動。|布嚕要暫時變成一顆藍色麻糬了……|就算只是休息一小會兒，也是一件舒服的事呢。|下午的雲朵床已經準備好了。|已暫時關閉布嚕的工作模式。|今天先和沙發融為一體吧。|嗚嚕……讓我小睡一下。',
 dream:'呼……嚕……|嗚嚕嚕……|唔……小球……|噠噠……小爪印……|嘿嘿……泡泡……|起司……香香的……|雲朵……飛起來了……|小熊……晚安……|唔嗯……|嗚汪……|軟軟的……|下一站……星星島……|棉花糖……下雪了……|小球……等等……|呼……|唔？……呼嚕……',
 touch:'唔……布嚕的眼睛還在休息……|嗚嚕……現在是睡覺模式。|咦……是夢裡的小泡泡嗎？|布嚕正在研究枕頭的柔軟程度……|唔……耳朵醒了，布嚕還沒醒。|哈啊……再翻個身……|布嚕剛剛夢到一顆超大的起司。|嗚……小爪爪還在被窩裡。|啵……唔……Zzz……|布嚕的睡眠系統，運作中……|咦？……月亮還在耶。|夢境列車還沒到站呢？',
 wake:'早安……窗外慢慢亮起來了。|唔……新的一天開始囉。|叮咚……早晨的小郵差來了。|月亮下班了，太陽來接班啦。|早安呀，慢慢醒來就好。|到了你設定的起床時間囉。|小屋的窗簾，慢慢打開啦。|布嚕找到今天的第一束陽光。|嘿咻……伸個舒服的小懶腰。',
 sunny:'嗚汪！早安時間到啦！|噠啦！全新的一天！|布嚕晨間廣播，正式開始！|叮叮叮！小藍狗鬧鐘登場！|太陽公公已經打卡上班啦！|嘿咻！布嚕從被窩裡彈出來了！|早安！今天的天空是什麼顏色呢？|小爪印晨間快報，現在是起床時間！',
 lazy:'唔……早安……布嚕也好睏。|哈啊……眼睛正在慢慢開機。|布嚕和枕頭的會議結束啦……|今天的第一個任務……睜開眼睛。|唔……太陽來得好早呀。|布嚕的耳朵還想睡覺呢。|嘿咻……從被窩裡慢慢爬出來。|早安……今天也是一顆軟糰子。',
 snooze:'好呀，那就讓小鬧鐘稍後再響。|唔……暫時回到被窩模式。|收到！布嚕把提醒往後挪一點。|收到，稍後再來提醒你。|小鬧鐘進入短暫休息。|嗚嚕……稍後見。|布嚕把提醒時間重新設定好啦。|好～先把小鈴鐺收起來。'
};
const sounds2={rain:'雨夜小屋',sea:'深海與海浪',forest:'森林微風',train:'星空列車',snow:'雪夜木屋',cloud:'雲朵夢境'};

const Night={
 audio:{},levels:new WeakMap(),queues:{},finishPending:null,timer:0,until:0,
 get session(){return DB.pref('sleepClock',null)},
 init(){
   const sync=()=>this.tick();
   for(const ev of ['visibilitychange','pageshow','bluu:visible'])addEventListener(ev,sync);
   addEventListener('bluu:covered',()=>{if(Object.keys(this.audio).length)this.silence()});
   DB.subs.push(k=>{if(k==='pref/sleepClock'||k==='*'||k==='pref/dreamVoice')this.arm()});
   this.arm()
 },
 // Recompute elapsed time from wall clocks. Page timers are only wake-ups.
 // No polling while idle, or during a session with no on-screen clock or alarm.
 arm(){
   clearTimeout(this.timer);this.timer=0;
   const s=this.session,now=Date.now(),visible=UI.tab==='sleep'&&!document.hidden&&!window.BluuShell?.covered;
   let next=Infinity;
   if(s?.alarm)next=Number(s.alarm);
   if(this.until){
     next=Math.min(next,this.until);
     if(Object.keys(this.audio).length)next=Math.min(next,this.until-now>8000?this.until-8000:now+160)
   }
   if(visible){
     if(this.until)next=Math.min(next,now+((this.until-now)%60000||60000));
     if(s)next=Math.min(next,now+1000-Math.max(0,now-s.start)%1000);
     if(this.relaxing)next=Math.min(next,this.next);
     if(this.opened&&s&&DB.pref('dreamVoice',false)){
       if(!this.nextDream)this.nextDream=now+180000;
       next=Math.min(next,this.nextDream)
     }
   }
   if(Number.isFinite(next))this.timer=setTimeout(()=>this.tick(),clamp(next-now,12,2147483647))
 },
 saveClock(s){
   if(!DB.commit([['pref/sleepClock',{id:'sleepClock',v:s}]])){
     toast(DB.stale?'請重新載入後再試':'無法儲存計時，請查看空間');return false
   }
   return true
 },
 // Keep the original timer if the form is dismissed, its attachments fail
 // or another browser tab changed the database before the final commit.
 finish(start,key,row){
   if(!start||this.session?.start!==start||row.kind!=='sleep'||Vault.has('sleep')){
     toast('計時狀態已變更，請重新核對');return false
   }
   if(!DB.commit([['care/'+key,{...row,id:key}],['pref/sleepClock',{id:'sleepClock',v:null}]])){
     toast('尚未儲存，計時已保留');return false
   }
   return true
 },
 resume(){
   if(!this.session)return false;
   if(UI.tab==='sleep'){Sheet.closeAll(true);UI.render()}
   else UI.go('sleep');
   toast('已接回原本的計時');return true
 },
 say(key,alarm=false){
   let q=this.queues[key];if(!q?.length)q=this.queues[key]=sleepLines[key].split('|');
   const line=q.splice(Math.floor(Math.random()*q.length),1)[0];
   if(UI.tab==='sleep'&&!Sheet.st.length&&$('#stage').getBoundingClientRect().bottom>105)Stage.bubble(line,4);else toast(line);
   if(DB.pref('nightVoice',false)&&!DB.pref('quiet',false)){
    const rate=key==='dream'?.7:key==='sunny'?1.05:alarm?.9:.8;
    if(Voice.sys())Voice.say(line,{force:true,rate,volume:alarm?Number(DB.pref('wakeVol',.4)):.22,local:true});
   }
 },
 animate(){
   if(!Stage.ok||UI.tab!=='sleep')return;
   W.nightSession=true;W.todAuto=false;W.tod='night';NightWorld.begin(DB.pref('world2','room'));$('#stage').classList.add('night');
   if(NightWorld.current!=='room'||Brain.reduce||W.lowP){NightWorld.settle();return}
   if(this.relaxing)Brain.clip('h_meditate',{sec:1800});
   else Brain.furn('bed');
 },
 display(){
   if(!this.opened&&Stage.ok){this.opened=true;NightWorld.previous=W.scene==='home'?W.zone:'living';this.animate();Life.scene();Snd.music(null)}
   this.tick()
 },
 touch(){this.say('touch');if(Stage.ok)W.icon('z',2)},
 leave(){
   NightWorld.immersive=false;document.body.classList.remove('nightFull');if(UI.tab==='sleep')return;
   if(this.session)this.arm();
   if(this.opened||Object.keys(this.audio).length||this.relaxing||this.until){
    this.stop();Voice.stop();clearTimeout(Stage.bt);$('#bubble').classList.remove('on');this.opened=false;this.relaxing=false;this.arm();
    if(Stage.ok){const still=W.nightSession&&(Brain.reduce||W.lowP);W.nightSession=false;Stage.env(true);Brain.stop();Brain.life();if(still)NightWorld.back();if(Stage.bgm)Snd.music('home')}
   }
 },
 volume(a){return this.levels.get(a)??a.volume},
 gain(a,n,now=Date.now()){
   const level=clamp(Number(n)||0,0,1);
   this.levels.set(a,level);
   const gain=this.until?clamp((this.until-now)/8000,0,1):1;
   const target=level*gain;
   if(Math.abs(a.volume-target)>.00001)a.volume=target
 },
 async toggle(k,preset){
   if(!Object.hasOwn(sounds2,k))return;
   if(this.audio[k]){
     this.audio[k].pause();delete this.audio[k];this.paintMix();this.arm();return
   }
   const a=this.audio[k]=new Audio(bluuAsset('audio/'+k+'.mp3'));
   a.loop=true;this.gain(a,preset??DB.pref('vol_'+k,.22));
   this.paintMix();this.arm();
   try{await a.play();if(this.audio[k]===a&&preset==null)this.say(k);return this.audio[k]===a}
   catch{if(this.audio[k]===a){
     delete this.audio[k];this.paintMix();this.arm();toast('音景無法播放，請檢查下載')
   }}
 },
 // Keep existing buttons and range controls in place during load and playback.
 paintMix(){
   const mix=$('#nightMix');if(!mix||UI.tab!=='sleep')return;
   for(const tile of mix.children){
     const k=tile.dataset.track,a=this.audio[k],b=tile.firstElementChild;
     if(b.getAttribute('aria-pressed')===String(!!a))continue;
     b.setAttribute('aria-pressed',String(!!a));
     b.querySelector('.vwTrackPlay').innerHTML=val(ic(a?'pause':'play'));
     const slider=tile.querySelector('input');
     if(a)slider.value=this.volume(a);
     slider.hidden=!a
   }
   const all=$('#nightSilence');
   const count=Object.keys(this.audio).length;
   if(all)all.hidden=!count;
   const status=$('#vwListening');if(status)status.textContent=count?'播放中 · '+count+' 軌':'可混播，離開會靜音';
   this.paintDeadline()
 },
 paintDeadline(){
   const b=$('#nightDeadline');if(!b)return;
   const text=this.until?Math.max(1,Math.ceil((this.until-Date.now())/60000))+' 分後停止':'定時停止';
   if(b.textContent!==text)b.textContent=text
 },
 silence(){
   for(const a of Object.values(this.audio))a.pause();
   this.audio={};this.paintMix();this.arm()
 },
 stop(){this.until=0;this.silence()},
 tick(){
   const now=Date.now(),s=this.session,visible=UI.tab==='sleep'&&!document.hidden&&!window.BluuShell?.covered;
   if(visible&&s){
     const clock=$('#nightClock'),n=Math.max(0,Math.floor((now-s.start)/1000));
     if(clock)clock.textContent=[Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(pad2).join(':')
   }
   if(this.until&&now>=this.until)this.stop();
   else if(this.until){
      if(this.until-now<=8000)for(const a of Object.values(this.audio))this.gain(a,this.volume(a),now);
      if(visible)this.paintDeadline()
   }
   if(s?.alarm&&now>=s.alarm){
     // Silence first. Never create a sleep record or repeat an overdue chime.
     DB.setPref('sleepClock',{...s,alarm:0});DB.saveNow();
     this.stop();
     if(!this.finishPending){
       this.say(DB.pref('alarmType','wake'),true);
       if(!DB.pref('quiet',false)&&Snd.on&&Number(DB.pref('wakeVol',.4))>0)this.chime();
       Sheet.open({title:'到了設定的起床時間',clockFor:s.start,body:()=>h`<p>可以慢慢醒來。</p>`,
        foot:()=>h`${btn('snooze2','稍後 5 分鐘','s')}${btn('wake2','結束計時')}`})
     }
   }else if(visible&&this.relaxing&&now>=this.next){this.say('relax');this.next=now+30000}
   else if(visible&&s&&this.opened&&DB.pref('dreamVoice',false)&&now>=this.nextDream){this.say('dream');this.nextDream=now+240000}
   this.arm()
 },
 chime(){
   const c=Snd.c;if(!c)return;
   const osc=c.createOscillator(),gain=c.createGain(),t=c.currentTime;osc.frequency.value=660;gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(Number(DB.pref('wakeVol',.4))*.15,t+.45);gain.gain.linearRampToValueAtTime(0,t+2);osc.connect(gain).connect(c.destination);osc.start();osc.stop(t+2)
 },
 completed(){this.finishPending=null;this.nextDream=0;this.stop();if(Stage.ok)Brain.start(5,'慢慢醒來',B.wakeUp())}
};
PAGES.sleep=()=>{
 const s=Night.session;
 const tracks=Object.entries(sounds2);
 const stamp=s&&new Date(s.start);
 const alarm=s?.alarm&&new Date(s.alarm);
 const hm=d=>pad2(d.getHours())+':'+pad2(d.getMinutes());
 return h`${title2('SLEEP','晚安布嚕',icoBtn('nightSettings','tune','語音設定'))}
 ${s?h`<section class="nightSession"><div class="rowHead"><div>
    <small>${s.nap?'午睡':'睡眠'} · ${hm(stamp)} 開始</small>
    <h2 id="nightClock" role="timer" aria-label="已計時"></h2>
   </div>${btn('wake2','結束計時','','sun')}</div>
   <button class="nightAlarm" data-a="nightAlarm">${ic('timer')}${alarm?(ymd(alarm)===today()?'今天 ':'明天 ')+hm(alarm)+' 提醒':'設定起床提醒'}${ic('right')}</button></section>`
 :h`<div class="btns">${btn('sleepStart','睡眠計時','','moon')}${btn('nap2','午睡','s','timer')}${btn('log2:sleep','補登','s','plus')}</div>`}
 <header class="rowHead mixHead">
   <h2>睡眠音景</h2>
   <div>
    <button class="more" id="nightSilence" data-a="ambientStop" ${Object.keys(Night.audio).length?'':new Raw('hidden')}>全停</button>
    <button class="more" data-a="fadeTimer">${ic('timer')}<span id="nightDeadline">定時停止</span></button>
   </div>
 </header>
 <div class="mix" id="nightMix">${tracks.map(([k,n])=>{
  const a=Night.audio[k];
  return h`<div data-track="${k}">
    <button data-a="ambient:${k}" aria-pressed="${!!a}">${img('dy_'+k)}
     <span>${n}</span><i class="vwTrackPlay">${ic(a?'pause':'play')}</i></button>
    <input type="range" min="0" max="1" step=".01" data-i="ambientVol:${k}" value="${a?Night.volume(a):.22}" aria-label="${n}音量" ${a?'':new Raw('hidden')}>
  </div>`
 })}</div>
 <div class="vwNightActions"><small id="vwListening" aria-live="polite">${Object.keys(Night.audio).length?'播放中 · '+Object.keys(Night.audio).length+' 軌':'可混播，離開會靜音'}</small>
    <button class="more" data-a="nmLibrary">${ic('vLoop')} 我的混音 ${ic('right')}</button></div>
 ${jump('relaxStart','heart',Night.relaxing?'結束放鬆':'自然呼吸與放鬆')}
 <div class="nightLinks">${jump('go:health:dream','book','夢境日記')}${jump('go:health:sleep','list','睡眠紀錄')}${jump('statKind:sleep','pulse','睡眠報告')}</div>`
};
ACTS.nightSettings=()=>Sheet.open({title:'晚安語音與鬧鐘',body:()=>h`<p class="note">${Voice.sys()?'使用裝置中文朗讀':'裝置無中文語音，改用字幕'}</p><p class="note">關閉或休眠可能漏提醒，請另設系統鬧鐘</p>${sw('pref2:nightVoice',DB.pref('nightVoice',false),'晚安朗讀')}${sw('pref2:dreamVoice',DB.pref('dreamVoice',false),'睡眠夢話','需同時開啟晚安朗讀')}
 <div class="chips">${[['wake','柔和'],['lazy','慵懶'],['sunny','元氣']].map(([k,n])=>chip('alarmType:'+k,n,DB.pref('alarmType','wake')===k))}</div>
 <label class="fld"><span>喚醒音量</span><input type="range" min="0" max="1" step=".05" data-c="wakeVol" value="${DB.pref('wakeVol',.4)}"></label>`});
ACTS.wakeVol=v=>DB.setPref('wakeVol',Number(v));
ACTS.alarmType=k=>{DB.setPref('alarmType',k);Sheet.refresh();Night.say(k,true)};
ACTS.ambient=k=>Night.toggle(k);
ACTS.ambientVol=(v,k)=>{
 const n=clamp(Number(v),0,1);
 if(!Night.audio[k]||!Number.isFinite(n))return;
 Night.gain(Night.audio[k],n);
 if(DB.pref('vol_'+k,.22)!==n)DB.setPref('vol_'+k,n)
};
ACTS.ambientStop=()=>{Night.stop();$('#page [data-a="fadeTimer"]')?.focus({preventScroll:true})};
ACTS.fadeTimer=()=>Sheet.open({title:'定時停止音景',body:()=>h`<div class="chips">${[10,20,30,60].map(n=>chip('fadeSet:'+n,n+' 分',false))}
   ${Night.until?chip('fadeSet:0','取消定時',false):''}</div>
   ${btn('nmCustom','自訂分鐘','s sm','time')}<p class="note">最後 8 秒會漸弱</p>`});
ACTS.nmCustom=()=>BluuKit.form('自訂時間',()=>BluuKit.num('minutes','幾分鐘後停止',15,{min:1,max:240,step:1,req:true}),v=>{
   const m=Number(v.minutes);
   if(!(m>=1&&m<=240&&Number.isInteger(m)))throw Error('請填 1 到 240 分鐘');
   Sheet.close();ACTS.fadeSet(m)
},{button:'開始定時'});
ACTS.fadeSet=n=>{
  if(!Number.isInteger(+n)||+n<0||+n>240)return toast('請選擇 1 到 240 分鐘');
  Night.until=+n?Date.now()+n*60000:0;
  for(const a of Object.values(Night.audio))Night.gain(a,Night.volume(a));
  Night.arm();Sheet.close();Night.paintDeadline()
};
// Local, user-named mixes contain only public track keys and levels.
// No persisted playback flag, schedule, audio blobs or health information.
(()=>{
 const saved=()=>DB.pref('nightMixes',[]);
 const ids=()=>Object.keys(sounds2);
 const valid=m=>m&&typeof m==='object'&&BluuTravel.validId(m.id)&&typeof m.n==='string'&&m.n.trim()&&m.n.length<=20&&
    m.tracks&&typeof m.tracks==='object'&&Object.keys(m.tracks).length>0&&
    Object.entries(m.tracks).every(([k,v])=>Object.hasOwn(sounds2,k)&&Number.isFinite(v)&&v>=0&&v<=1);
 const lists=()=>{
    const v=saved();
    return Array.isArray(v)&&v.every(valid)&&new Set(v.map(t=>t.id)).size===v.length?v:null
 };
 const current=()=>Object.fromEntries(ids().filter(k=>Night.audio[k]).map(k=>[k,Night.volume(Night.audio[k])]));
 const update=v=>DB.commit([['pref/nightMixes',{id:'nightMixes',v}]],{title:'調整睡眠混音'});
 const library=()=>Sheet.top()?.mixPage&&UI.tab==='sleep'&&!window.BluuShell?.covered;
 const choices=[
   {id:'nm1',n:'林間小雨',tracks:{forest:.17,rain:.23}},
   {id:'nm2',n:'夜車慢行',tracks:{rain:.13,train:.2}},
   {id:'nm3',n:'海邊的夢',tracks:{sea:.22,cloud:.11}}
 ];
 function card(x,custom){
   return h`<div class="vwMixChoice">${img('dy_'+Object.keys(x.tracks)[0])}
     <button data-a="nmPlay:${x.id}" aria-label="播放 ${x.n}">
      <span><b>${x.n}</b><small>${Object.keys(x.tracks).map(k=>sounds2[k]).join(' · ')}</small></span>${ic('play')}</button>
     ${custom?icoBtn('nmDelete:'+x.id,'trash','移除 '+x.n):''}</div>`
 }
 ACTS.nmLibrary=()=>Sheet.open({title:'我的混音',mixPage:true,limit:8,body:()=>{
    const mine=lists(),o=Sheet.top();
    return h`<section class="vwMixList">
      ${mine?mine.slice(0,o.limit).map(x=>card(x,true)):BluuKit.quiet('混音資料異常，請先備份')}
      ${mine?.length>o.limit?btn('nmMore','顯示更多','s sm'):''}
      <h3>布嚕精選</h3>${choices.map(x=>card(x,false))}
      <p class="note">會切換音景，保留停止時間</p>
    </section>`
 },foot:()=>Object.keys(current()).length?btn('nmSave','保存目前混音','wide','plus'):btn('close','回到音景','wide s','left')});
 ACTS.nmMore=()=>{if(library()){Sheet.top().limit+=8;Sheet.refresh()}};
 ACTS.nmPlay=id=>{
   if(!library())return;
   const mix=[...choices,...lists()||[]].find(m=>m.id===id);
   if(!mix)return toast('找不到這組混音');
   Night.silence();Sheet.close();
   // Start all requests during the original user activation.
   for(const [k,level] of Object.entries(mix.tracks))Night.toggle(k,level)
 };
 ACTS.nmSave=()=>{
   if(!library())return;
   const tracks=current(),names=Object.keys(tracks).map(k=>sounds2[k]);
   if(!names.length)return toast('請先播放音景');
   BluuKit.form('保存混音',()=>h`${BluuKit.input('n','名稱','','text',{required:true,req:true,maxlength:20,ph:'例　小屋的雨聲'})}
        ${BluuKit.quiet('僅在本機保存')}
        <div class="vwLevels">${Object.entries(tracks).map(([k,v])=>h`<span>${sounds2[k]} · ${Math.round(v*100)}%</span>`)}</div>`,v=>{
       const n=v.n.trim(),all=lists();
       if(!all)throw Error('請先備份混音資料');
       if(!n||n.length>20)throw Error('請填 1 到 20 字');
       if(all.some(t=>t.n===n))throw Error('請換一個名稱');
       if(!update([{id:uid('mix'),n,tracks},...all]))throw Error('未能儲存，請檢查空間');
       Sheet.close();toast('混音已保存')
   },{protected:true,button:'保存'})
 };
 ACTS.nmDelete=id=>{
   const old=lists()?.find(x=>x.id===id);
   if(!library()||!old)return;
   ask2('移除這組混音？',old.n,'移除',()=>{
     const v=lists();
     if(!library()||!v?.includes(old))return toast('混音已變更，請重新查看');
     if(!update(v.filter(x=>x!==old)))return toast('未能儲存，請檢查空間');
     Sheet.refresh()
   })
 };
})();
function nightAlarmEditor(s){
 const alarm=s?.alarm?new Date(s.alarm):null,time=alarm?pad2(alarm.getHours())+':'+pad2(alarm.getMinutes()):'';
 Sheet.open({title:s?'起床提醒':'睡眠計時',editClock:s?.start,
  body:()=>h`<form id="sleepClock" data-s="clockStart">
   ${field2('time',s?'提醒時間':'起床提醒（選填）',time,'time')}
   ${s?h`<p class="note">留空可取消提醒，計時會繼續</p>`:''}
   <p class="note">裝置休眠可能漏響，請另設鬧鐘</p>
  </form>`,foot:()=>btn('sub:sleepClock',s?'儲存提醒':'開始計時')})
}
ACTS.sleepStart=()=>{if(!Night.resume())nightAlarmEditor(null)};
ACTS.nightAlarm=()=>{if(Night.session)nightAlarmEditor(Night.session)};
ACTS.nap2=()=>{
 if(!Night.resume())Sheet.open({title:'午睡時間',body:()=>h`<p class="note">休眠可能漏響，請另設鬧鐘</p><div class="chips">${[10,15,20,30,45,60].map(n=>chip('napStart:'+n,n+' 分',false))}</div>`})
};
ACTS.napStart=n=>ACTS.clockStart({nap:Number(n)});
ACTS.clockStart=({time,nap})=>{
 const edit=Sheet.top()?.editClock,current=Night.session;
 if(edit&&current?.start!==edit)return toast('計時狀態已變更，請重新核對');
 if(!edit&&Night.resume())return;
 const start=Date.now();let alarm=nap?start+nap*60000:0;
 if(time){
   const t=new Date(today()+'T'+time);
   if(+t<=start)t.setDate(t.getDate()+1);
   if(!Number.isFinite(+t)||pad2(t.getHours())+':'+pad2(t.getMinutes())!==time)return toast('請核對當地提醒時間');
   alarm=+t
 }
 if(!Night.saveClock(edit?{...current,alarm}:{start,alarm,nap}))return;
 Sheet.closeAll(true);
 if(UI.tab!=='sleep')UI.go('sleep');else UI.render();
 if(!edit){Night.nextDream=start+180000;Night.say(nap?'nap':'prepare')}
};
ACTS.snooze2=()=>{
 const s=Night.session;
 if(!s||s.start!==Sheet.top()?.clockFor)return;
 if(Night.saveClock({...s,alarm:Date.now()+300000})){Sheet.close();Night.say('snooze')}
};
ACTS.wake2=()=>{
 const s=Night.session;if(!s||Night.finishPending)return;
 if(Sheet.top()?.clockFor&&Sheet.top().clockFor!==s.start)return;
 Sheet.closeAll(true);Night.stop();Voice.stop();
 const elapsed=Math.max(1,Math.round((Date.now()-s.start)/60000));
 ACTS.log2('sleep','',{tag:s.nap?'午睡':'夜間睡眠',value:elapsed,note:'開始計時 '+new Date(s.start).toLocaleString('zh-TW')});
 const sheet=Sheet.top();if(!sheet||!$('#careForm'))return;
 const foot=sheet.foot,onClose=sheet.onClose;sheet.sleepFrom=s.start;
 Night.finishPending=sheet;
 sheet.foot=()=>h`${btn('discardClock','放棄計時','s')}${foot()}`;
 sheet.onClose=()=>{onClose?.();if(Night.finishPending===sheet)Night.finishPending=null};
 Sheet.refresh()
};
ACTS.discardClock=()=>{
 const current=Sheet.top();
 if(!Night.finishPending||current!==Night.finishPending||current.saving)return;
 ask2('放棄這次計時？','不會寫入睡眠紀錄。','放棄',()=>{
   if(current!==Night.finishPending||current.sleepFrom!==Night.session?.start)return toast('計時狀態已變更');
   if(!Night.saveClock(null))return;
   Night.completed();Sheet.closeAll(true);UI.render()
 })
};
ACTS.relaxStart=()=>{
 if(Night.relaxing){Night.relaxing=false;Night.say('end');Night.animate();ACTS.log2('relax','',{tag:'自然呼吸',value:Math.max(1,Math.round((Date.now()-Night.began)/60000))+' 分鐘'})}
 else{Night.relaxing=true;Night.began=Date.now();Night.next=Night.began+30000;Night.say('meditation');Night.animate()}
 UI.render()
};

// The entered date is the wake-up date. Only infer the previous evening
// after an explicit time entry. Older, minute-only logs remain untouched.
const SleepSpan=(()=>{
 const timed=tag=>tag==='夜間睡眠'||tag==='午睡';
 const fields=item=>h`<div class="sleepSpan" hidden>
   <div class="sleepFormat" role="group" aria-label="時長輸入方式">
     <button type="button" data-a="spanMode:minutes">填分鐘</button>
     <button type="button" data-a="spanMode:times">選時段</button>
   </div>
   <div class="sleepRange">
     ${field2('bedTime','入睡時間',item.bedTime||'','time','disabled')}
     <output id="sleepTotal" aria-live="polite"></output>
   </div>
 </div>`;
 function compute(day,from,to){
    if(!day||!from||!to||from===to)return;
    const bed=from>to?addDay(day,-1):day;
    const a=new Date(bed+'T'+from),b=new Date(day+'T'+to);
    const hm=d=>pad2(d.getHours())+':'+pad2(d.getMinutes());
    if(ymd(a)!==bed||ymd(b)!==day||hm(a)!==from||hm(b)!==to)return;
    const minutes=Math.round((b-a)/60000);
    if(minutes>0&&minutes<=1440)return {minutes,bed}
 }
 function update(form){
   if(!form)return;
   const {tag,d,t,bedTime,value}=form.elements;
   if(!bedTime)return;
   const on=timed(tag.value),hours=on&&form.dataset.span==='times';
   form.querySelector('.sleepSpan').hidden=!on;
   form.querySelector('.sleepRange').hidden=!hours;
   form.querySelector('[data-a="spanMode:minutes"]').setAttribute('aria-pressed',String(!hours));
   form.querySelector('[data-a="spanMode:times"]').setAttribute('aria-pressed',String(hours));
   d.parentNode.firstElementChild.textContent=hours?'起床日期':'日期';
   t.parentNode.firstElementChild.textContent=hours?'起床時間':'時間';
   value.parentNode.hidden=value.disabled=hours;
   bedTime.disabled=!hours;bedTime.required=hours;
   bedTime.setCustomValidity('');
   if(!hours)return;
   const r=compute(d.value,bedTime.value,t.value);
   const issue=!d.value||!t.value||!bedTime.value?'請填寫起訖時間':!r?'請核對起訖時間':'';
   const out=form.querySelector('#sleepTotal');
   out.textContent=issue||(r.bed===d.value?'當天':'前一天')+'入睡 · '+duration2(r.minutes);
   if(issue){bedTime.setCustomValidity(issue);return}
   value.value=r.minutes
 }
 function bind(){
   const f=$('#careForm');if(!f?.elements.bedTime)return;
   const draft=Sheet.top().draft;
   f.dataset.span=Object.hasOwn(draft,'bedTime')?'times':'minutes';
   f.oninput=f.onchange=e=>{
     if(['d','t','tag','bedTime'].includes(e.target.name))update(f)
   };
   update(f)
 }
 ACTS.spanMode=mode=>{const f=$('#careForm');if(!f?.elements.bedTime)return;f.dataset.span=mode;update(f)};
 function collect(v){
   if(!timed(v.tag)||!Object.hasOwn(v,'bedTime'))return true;
   const r=compute(v.d,v.bedTime,v.t);
   if(!r){toast('請核對起訖時間');return false}
   v.value=String(r.minutes);v.bedDate=r.bed;return true
 }
 return {fields,bind,collect,compute}
})();
