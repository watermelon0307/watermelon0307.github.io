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
 audio:{},queues:{},finishPending:false,
 get session(){return DB.pref('sleepClock',null)},
 init(){setInterval(()=>this.tick(),1000)},
 say(key,alarm=false){
   let q=this.queues[key];if(!q?.length)q=this.queues[key]=sleepLines[key].split('|');
   const line=q.splice(Math.floor(Math.random()*q.length),1)[0];
   if(UI.tab==='sleep'&&Stage.ok)Stage.bubble(line,4);else toast(line);
   if(DB.pref('nightVoice',false)&&!DB.pref('quiet',false)){
    const rate=key==='dream'?.7:key==='sunny'?1.05:alarm?.9:.8;
    if(Voice.sys())Voice.say(line,{force:true,rate,volume:alarm?Number(DB.pref('wakeVol',.4)):.22,local:true});
   }
 },
 animate(){
   if(!Stage.ok)return;
   W.nightSession=true;W.todAuto=false;W.tod='night';NightWorld.begin(DB.pref('world2','room'));$('#stage').classList.add('night');
   if(NightWorld.current!=='room'){NightWorld.settle();return}
   if(this.relaxing)Brain.clip('h_meditate',{sec:1800});
   else Brain.furn('bed');
 },
 display(){
   if(!this.opened&&Stage.ok){this.opened=true;this.animate();Life.scene();Snd.music(null)}
   this.tick()
 },
 touch(){this.say('touch');if(Stage.ok)W.icon('z',2)},
 leave(){
   NightWorld.immersive=false;document.body.classList.remove('nightFull');if(!this.opened&&UI.tab==='sleep')return;
   if(this.opened||Object.keys(this.audio).length||this.relaxing){
    this.stop();Voice.stop();clearTimeout(Stage.bt);$('#bubble').classList.remove('on');this.opened=false;this.relaxing=false;
    if(Stage.ok){W.nightSession=false;Stage.env(true);Brain.stop();Brain.life();if(Stage.bgm)Snd.music('home')}
   }
 },
 async toggle(k){
   if(this.audio[k]){this.audio[k].pause();delete this.audio[k]}
   else{
    const a=new Audio(bluuAsset('audio/'+k+'.mp3'));this.audio[k]=a;a.loop=true;a.volume=Number(DB.pref('vol_'+k,.22));
    try{await a.play();if(this.audio[k]===a)this.say(k)}catch{if(this.audio[k]===a){delete this.audio[k];toast('這台裝置無法播放此音景')}}
   }
   if(UI.tab==='sleep')UI.render()
 },
 stop(){for(const a of Object.values(this.audio))a.pause();this.audio={};this.until=0},
 tick(){
   const now=Date.now(),s=this.session,clock=$('#nightClock');
   if(clock&&s){const n=Math.max(0,Math.floor((now-s.start)/1000));clock.textContent=[Math.floor(n/3600),Math.floor(n/60)%60,n%60].map(pad2).join(':')}
   if(this.until&&now>=this.until){this.stop();UI.soft()}
   if(this.relaxing&&now>this.next){this.say('relax');this.next=now+30000}
   if(s&&s.alarm&&now>=s.alarm){
     DB.setPref('sleepClock',{...s,alarm:0});this.stop();this.say(DB.pref('alarmType','wake'),true);
     if(!DB.pref('quiet',false)&&Snd.on&&Number(DB.pref('wakeVol',.4))>0)Night.chime();
     Sheet.open({title:'到了設定的起床時間',body:()=>h`<p>可以慢慢醒來。</p>`,foot:()=>h`${btn('snooze2','稍後 5 分鐘','s')}${btn('wake2','結束計時')}`})
   }else if(s&&this.opened&&DB.pref('dreamVoice',false)&&now>this.nextDream){this.say('dream');this.nextDream=now+240000}
 },
 chime(){
   const c=Snd.c;if(!c)return;
   const osc=c.createOscillator(),gain=c.createGain(),t=c.currentTime;osc.frequency.value=660;gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(Number(DB.pref('wakeVol',.4))*.15,t+.45);gain.gain.linearRampToValueAtTime(0,t+2);osc.connect(gain).connect(c.destination);osc.start();osc.stop(t+2)
 },
 completed(){DB.setPref('sleepClock',null);this.finishPending=false;this.stop();if(Stage.ok)Brain.start(5,'慢慢醒來',B.wakeUp())}
};
PAGES.sleep=()=>{
 const s=Night.session;
 return h`${title2('SLEEP','晚安布嚕',icoBtn('nightSettings','tune','語音設定'))}
 ${s?h`<div class="rowHead"><h2 id="nightClock"></h2>${btn('wake2','結束計時','','sun')}</div><p class="note">${s.nap?'午睡':'睡眠'}計時中 · ${s.alarm?'提醒 '+new Date(s.alarm).toLocaleTimeString('zh-TW',{hour:'2-digit',minute:'2-digit'}):'沒有設定提醒'}</p>`:h`<div class="btns">${btn('sleepStart','睡眠計時','','moon')}${btn('nap2','午睡','s','timer')}${btn('log2:sleep','補登','s','plus')}</div>`}
 ${head2('睡眠音景','fadeTimer',Night.until?'已設定停止':'定時停止')}
 <div class="mix">${Object.entries(sounds2).map(([k,n],i)=>h`<div><button data-a="ambient:${k}" aria-pressed="${String(!!Night.audio[k])}">${ic(Night.audio[k]?'pause':['rain','drop','sun','moon','snow','dusk'][i])}${n}</button>${Night.audio[k]?h`<input type="range" min="0" max="1" step=".01" data-i="ambientVol:${k}" value="${Night.audio[k].volume}" aria-label="${n}音量">`:''}</div>`)}</div>
 <p class="note">可混合播放。離開這頁時音景會停止，計時繼續。</p>
 ${jump('relaxStart','heart',Night.relaxing?'結束放鬆':'自然呼吸與放鬆')}
 ${jump('go:health:dream','book','夢境日記')}${jump('go:health:sleep','list','睡眠紀錄')}${jump('statKind:sleep','pulse','睡眠報告')}`
};
ACTS.nightSettings=()=>Sheet.open({title:'晚安語音與鬧鐘',body:()=>h`<p class="note">${Voice.sys()?'使用裝置的中文朗讀。':'未偵測到中文語音，會以文字顯示。'}網頁關閉或裝置休眠可能漏掉提醒，請另設系統鬧鐘。</p>${sw('pref2:nightVoice',DB.pref('nightVoice',false),'晚安朗讀')}${sw('pref2:dreamVoice',DB.pref('dreamVoice',false),'睡眠夢話','需同時開啟晚安朗讀')}
 <div class="chips">${[['wake','柔和'],['lazy','慵懶'],['sunny','元氣']].map(([k,n])=>chip('alarmType:'+k,n,DB.pref('alarmType','wake')===k))}</div>
 <label class="fld"><span>喚醒音量</span><input type="range" min="0" max="1" step=".05" data-c="wakeVol" value="${DB.pref('wakeVol',.4)}"></label>`});
ACTS.wakeVol=v=>DB.setPref('wakeVol',Number(v));
ACTS.alarmType=k=>{DB.setPref('alarmType',k);Sheet.refresh();Night.say(k,true)};
ACTS.ambient=k=>Night.toggle(k);
ACTS.ambientVol=(v,k)=>{if(Night.audio[k])Night.audio[k].volume=Number(v);DB.setPref('vol_'+k,Number(v))};
ACTS.fadeTimer=()=>Sheet.open({title:'定時停止音景',body:()=>h`<div class="chips">${[10,20,30,60,0].map(n=>chip('fadeSet:'+n,n?n+' 分':'取消定時',false))}</div>`});
ACTS.fadeSet=n=>{Night.until=+n?Date.now()+n*60000:0;Sheet.close();UI.render()};
ACTS.sleepStart=()=>Sheet.open({title:'睡眠計時',body:()=>h`<form id="sleepClock" data-s="clockStart">${field2('time','起床提醒（選填）','','time')}<p class="note">網頁關閉或休眠時無法可靠喚醒，請另設系統鬧鐘。結束時由你確認實際睡眠時間。</p></form>`,foot:()=>btn('sub:sleepClock','開始計時')});
ACTS.nap2=()=>Sheet.open({title:'午睡時間',body:()=>h`<p class="note">提醒只在頁面運作期間有效。</p><div class="chips">${[10,15,20,30,45,60].map(n=>chip('napStart:'+n,n+' 分',false))}</div>`});
ACTS.napStart=n=>ACTS.clockStart({nap:Number(n)});
ACTS.clockStart=({time,nap})=>{
 let start=Date.now(),alarm=nap?start+nap*60000:0;
 if(time){let t=new Date(today()+'T'+time);if(+t<=start)t.setDate(t.getDate()+1);alarm=+t}
 DB.setPref('sleepClock',{start,alarm,nap});Night.nextDream=start+180000;Sheet.close();UI.render();Night.say(nap?'nap':'prepare');Night.animate()
};
ACTS.snooze2=()=>{DB.setPref('sleepClock',{...Night.session,alarm:Date.now()+300000});Sheet.close();Night.say('snooze')};
ACTS.wake2=()=>{
 const s=Night.session;if(!s)return;
 Sheet.closeAll();Night.stop();Voice.stop();Night.finishPending=true;
 ACTS.log2('sleep','',{tag:s.nap?'午睡':'夜間睡眠',value:Math.max(1,Math.round((Date.now()-s.start)/60000)),note:'開始計時 '+new Date(s.start).toLocaleString('zh-TW')});
 const sheet=Sheet.top(),foot=sheet.foot;sheet.foot=()=>h`${btn('discardClock','放棄計時','s')}${foot()}`;const onClose=sheet.onClose;sheet.onClose=()=>{onClose?.();Night.finishPending=false};Sheet.refresh()
};
ACTS.discardClock=()=>ask2('放棄這次計時？','不會寫入睡眠紀錄。','放棄',()=>{Night.completed();Sheet.closeAll();UI.render()});
ACTS.relaxStart=()=>{
 if(Night.relaxing){Night.relaxing=false;Night.say('end');Night.animate();ACTS.log2('relax','',{tag:'自然呼吸',value:Math.max(1,Math.round((Date.now()-Night.began)/60000))+' 分鐘'})}
 else{Night.relaxing=true;Night.began=Date.now();Night.next=Night.began+30000;Night.say('meditation');Night.animate()}
 UI.render()
};
