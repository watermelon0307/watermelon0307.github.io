'use strict';
/* The studio has its own Actor. Preview operations swap back to the house before applying changes. */
const bookFitNames=Object.fromEntries(BluuStudio.fitGallery.map(([id,n])=>[id,n]));
const bookTryPoses=Object.fromEntries([...new Set(['stand2','sig_wave','mv_side','toy_disc','care_towel','h_sleep',...Object.keys(bookFitNames)])].map(id=>[id,bookFitNames[id]]));
const bookSwatches=['#f0b443','#81abd5','#a394da','#e8858c','#7eb792','#4b6c99','#ffedd2','#955d4a'];
const bookEntry=(w,slot)=>slot==='coat'?CLOTHBOOK[w[slot]]?.[0]:BluuBook.accessory[w[slot]];
const cleanLook=w=>{
 const out={};
 if(!w||typeof w!=='object')return out;
 for(const part of Object.keys(BluuBook.parts)){
  const key=w[part];
  if(part==='coat'?Object.hasOwn(CLOTHBOOK,key):Object.hasOwn(BluuBook.accessory,key)&&BluuBook.slot(key)===part)out[part]=key
 }
 if(out.coat&&/^#[0-9a-f]{6}$/i.test(w.color))out.color=w.color;
 if(out.coat&&['matte','satin'].includes(w.fabric))out.fabric=w.fabric;
 return out
};
Object.defineProperties(Album,Object.getOwnPropertyDescriptors({
 has3D(){return Stage.ok&&!Life.noGL},
 fitCamera(){
    const bounds=$('#stage').getBoundingClientRect();
    const surface=bounds.height;
    const dressing=['looks','wear','coat','closet','expression','move'].includes(this.displayItem?.cat)&&!this.focusCuffs;
    // Whole-body shots reserve the two camera rails. In a tall split view, width is the limiting dimension.
    const padding=surface<305?108:surface>500?148:124;
    BluuStudio.fit=dressing?clamp(.826*Math.min(surface,bounds.width*1.04)/Math.max(105,surface-padding),1.015,1.63):1
 },
 gesture(){
   new ResizeObserver(()=>{if(this.wantsStage())this.fitCamera()}).observe($('#stage'));
   const canvas=$('#gl'),points=this.pointers=new Map(),dist=()=>{const [a,b]=points.values();return Math.hypot(a.x-b.x,a.y-b.y)||1};
   const listen=(kind,fn)=>canvas.addEventListener(kind,ev=>{
     if(!this.wantsStage())return;
     if(ev.cancelable)ev.preventDefault();ev.stopImmediatePropagation();
     if(this.has3D())fn(ev)
   },{capture:true,passive:false});
   listen('pointerdown',e=>{
     this.spin=false;
     canvas.setPointerCapture(e.pointerId);
     points.set(e.pointerId,{x:e.clientX,y:e.clientY});
     if(points.size===1)this.pressed={x:e.clientX,y:e.clientY,t:performance.now()};
     else this.pressed=null
   });
   listen('pointermove',e=>{
     const a=points.get(e.pointerId);if(!a)return;
     const prev=points.size>1?dist():1;
     const dx=e.clientX-a.x,dy=e.clientY-a.y;
     a.x=e.clientX;a.y=e.clientY;
     if(points.size>1)BluuStudio.zoom(W.zmT*prev/dist());
     else{W.orbit.ty-=dx*.012;W.orbit.tp=clamp(W.orbit.tp+dy*.008,-.22,.67);W.orbit.idle=0}
   });
   for(const kind of ['pointerup','pointercancel','lostpointercapture'])listen(kind,e=>{
    points.delete(e.pointerId);
    const down=this.pressed;this.pressed=null;
    if(kind==='pointerup'&&down&&Math.hypot(down.x-e.clientX,down.y-e.clientY)<6&&performance.now()-down.t<600){
      if(this.projection?.model||this.garment){W.orbit.ty+=PI*.43;return}
      if(!this.currentClip&&!this.projection?.zone&&!this.projection?.dreamScene)this.run(this.displayItem.sig||'sig_tilt')
    }
   });
   listen('wheel',e=>BluuStudio.zoom(W.zmT*Math.exp(clamp(e.deltaY,-130,130)*.0014)));
 },
 get displayItem(){
   return UI.sub==='closet'?{id:'closet',name:'布嚕的衣帽間',set:'classic',posture:'stand2',sig:'sig_wave',cat:'closet',art:'look_classic'}:this.view
 },
 setup(){
   const e=this.displayItem;
   if(this.activeKey===e.id)return;
   this.activeKey=e.id;this.live=false;this.angle=0;this.study=0;
   this.currentClip=e.clip||'';this.playlist=[];this.atIndex=0;this.loop=false;this.speed=1;
   this.edited=e.cat==='closet'?cleanLook(this.welcomeWear||DB.pref('wear',{})):e.wear?cleanLook(e.wear):cleanLook(DB.pref('wear',{}));
   if(e.cat==='wear'||e.cat==='coat'){
     const current=cleanLook(DB.pref('wear',{}));
     if(e.cat==='coat'){delete current.color;delete current.fabric}
     this.edited={...current,...this.edited}
   }
   this.fits=[cleanLook(this.edited)];this.fitIndex=0;
   this.welcomeWear=null;
   this.topic=e.cat==='closet'?'looks':'coat';
   this.lighting=e.tod||'day';this.weather=e.weather||'clear';
   this.garment=e.cat==='coat';this.roomColor=e.piece?DB.pref('decor2',{})[e.piece]||'':'';
   this.spin=false;this.actionNote='';this.poseTest='';this.hideColor=false;
   this.previewScene='';this._detached=false;
   this.focusCuffs=e.cat==='closet'&&!!this.edited.coat&&!!this.welcomeFocus;
   this.cuffSide=this.focusCuffs&&this.welcomeSide||'both';
   this.welcomeFocus=false;this.welcomeSide='both'
 },
 mount(){
   this.setup();if(!this.live){
    this.live=true;BluuStudio.completed=()=>{
     const now=BluuStudio.current;
     queueMicrotask(()=>{if(BluuStudio.active&&BluuStudio.current===now)this.ended()})
    };
    Stage.size();this.fitCamera();this.exhibit(true);
    if(this.entry&&!Life.reduced()){
      const el=$('#stage'),b=el.getBoundingClientRect();
      el.animate([{opacity:.48,transform:`translate(${this.entry.x-b.x-b.width*.5}px,${this.entry.y-b.y-b.height*.5}px) scale(.34)`,borderRadius:'42px'},{opacity:1,transform:'none'}],{duration:290,easing:'cubic-bezier(.24,.8,.28,1)'})
    }
    this.entry=null;
    const dimensions=$('#studioDim');if(dimensions)dimensions.textContent=this.sizeLabel(this.view)
   }
   this.sync()
 },
 leave(){
   if(this.live||this.activeKey){
    this.stopAudio();BluuStudio.exit();this.pointers.clear();this.live=false;this.activeKey='';
    this.projection=null;this.spin=false;
    $('#stage').removeAttribute('data-collect');$('#stage').setAttribute('aria-label','布嚕的 3D 小屋');
    $('#gl').setAttribute('aria-label','藍色小狗布嚕，可以點他、摸頭或點家具');
    if(Stage.ok)Stage.env(true)
   }
   if(UI.tab!=='collection')this.entry=null
 },
 // 暫停試穿時，以相同的動作時間試另一件衣服。只重播最後半秒的
 // 手臂、耳朵與配件動態，重建袖口的跟隨量，不重播音效或語音。
 fitAt(seconds){
   const st=BluuStudio,a=W.A;
   if(!this.canSeekFit()||!a.clip||!Number.isFinite(seconds))return;
   const end=Math.min(seconds,st.duration-.0005),span=Math.max(0,end-a.ct);
   const skip=Math.max(0,span-.5),dt=span-skip;
   const flags=[st.silent,st.rate,this.spin];
   st.silent=true;st.rate=1;this.spin=false;
   try{
     a.time+=skip;a.ct+=skip;a.cp=a.ct;st.clock+=skip;
     const frames=Math.ceil(dt*60);
     for(let j=0;j<frames;j++)st.tick(dt/frames)
   }finally{
     [st.silent,st.rate,this.spin]=flags
   }
   st.paused=true;st.scaleUp=1;W.ddt=0;W.snap=1
 },
 canSeekFit(){
   return this.activeKey==='closet'&&this.live&&!this.garment&&
     Object.hasOwn(bookTryPoses,this.currentClip)&&!BluuStudio.behavior&&BluuStudio.duration>0
 },
 exhibit(first=false,seconds=null){
   if(!this.has3D()||!this.wantsStage())return;
   const e=this.displayItem,clip=this.currentClip;
   const performing=!!clip;
   const o=first?null:{...W.orbit},z=W.zmT;
   const body={...e,wear:{...this.edited},name:e.name,clip,weather:this.weather,tod:this.lighting};
   if(this.poseTest)body.posture=this.poseTest;
   if(performing&&e.model)delete body.model;
   else if(e.ingredient||e.theater){
     body.model=TableToys.model(e,this.study);
     TableToys.ensure(body.model)
   }
   if(this.garment){body.garment=true;body.wear={...this.edited,hat:null,face:null,back:null,neck:null};body.clip=null;body.posture='stand2'}
   if(this.previewScene)body.zone=this.previewScene;
   const tint=this.roomColor?[...hex(this.roomColor),.54]:null;
   this.projection=body;
   BluuStudio.rate=this.speed;
   BluuStudio.set(body,{reduced:Life.reduced(),tint,back:BluuBook.sets[e.set][3],focusCuffs:this.focusCuffs,cuffSide:this.cuffSide});
   this.focusCuffs=BluuStudio.focusCuffs;this.fitCamera();
   if(!this.focusCuffs)this.cuffSide=BluuStudio.cuffSide='both';
   if(seconds!==null)this.fitAt(seconds);
   if(first&&this.focusCuffs&&this.cuffSide!=='both')BluuStudio.angle(this.cuffSide==='left'?60:-60,.01,true);
   else if(first&&body.model&&(e.ingredient||e.theater))BluuStudio.angle(...TableToys.angle(e,this.study),true);
   else if(first)BluuStudio.angle(body.turn||(e.model||body.garment?-20:0),body.garment?.085:e.cat==='food'?.24:0,true);
   else{Object.assign(W.orbit,o);BluuStudio.zoom(z);W.zm=W.zmT}
   if(body.garment||this.poseTest||e.cat==='closet')W.snap=1;
   W.stepCam(.001);W.draw();
   const stage=$('#stage');
   stage.dataset.collect=this.garment?'cloth':'ready';stage.setAttribute('aria-label','3D 收藏品攝影棚');
   $('#gl').setAttribute('aria-label',e.name+'，滑動旋轉，雙指縮放');
   this.sync()
 },
 run(clip,sequence=false){
   if(!CLIPS[clip]||!this.has3D())return;
   this.currentClip=clip;
   if(!sequence){this.playlist=[];this.atIndex=0}
   const reposition=this.garment||this.projection?.model||!!CLIPS[clip].act!==!!CLIPS[this.projection?.clip]?.act;
   this.garment=false;this.poseTest='';
   this.exhibit(!!reposition);
   if(DB.pref('syncVoice',false)&&!DB.pref('quiet',false)){
     const phrase=this.line(this.displayItem,clip);if(Voice.sys())Voice.say(phrase,{force:true,local:true,rate:.9,volume:.33})
   }
   this.sync()
 },
 ended(){
   const next=this.playlist[this.atIndex+1];
   if(next){this.atIndex++;this.run(next,true);return}
   if(this.loop){this.atIndex=0;this.run(this.playlist[0]||this.currentClip,true);return}
   this.sync()
 },
 // Paused poses keep their exact clock while the camera finishes easing.
 idle(){
   // Hold the exact shutter angle, even during automatic rotation.
   if(BluuStudio.paused&&Sheet.st.some(o=>o.freezeLens))return true;
   if(!BluuStudio.paused||!BluuStudio.active||this.spin||W.snap||BluuStudio.custom)return false;
   const o=W.orbit,g=W.goal,c=W.cam;
   if(Math.abs(o.y-o.ty)+Math.abs(o.p-o.tp)+Math.abs(W.zm-W.zmT)>.0015)return false;
   if(Math.abs(c.w-g.w)+Math.abs(c.h-g.h)+Math.abs(c.pitch-g.pitch)+Math.abs(c.yaw-g.yaw)>.002)return false;
   return !g.lock||Math.hypot(...g.lock.map((n,i)=>n-c.t[i]))<.002
 },
 sync(){
   if(!this.activeKey)return;
   if(this.live&&Stage.ok&&!Stage.running&&(!BluuStudio.paused||this.spin))Stage.schedule();
   const clip=this.currentClip,c=CLIPS[clip],st=BluuStudio;
   const one=(a,v)=>{const b=$('[data-a="'+a+'"]');if(b)b.setAttribute('aria-pressed',String(!!v))};
   one('bookLoop',this.loop);$('[data-a=bookLoop]')?.setAttribute('aria-label','循環播放');one('bookSpin',this.spin);one('bookCloth',this.garment);
   for(const r of [.5,.75,1])one('bookSpeed:'+r,r===this.speed);
   const play=$('#studioPlay');
   const focus=$('[data-a=bookCuffs]');
   if(focus){
     focus.hidden=!this.live||!st.canFocusCuffs();
     focus.textContent=this.focusCuffs?'全身':'袖口';
     focus.setAttribute('aria-label',this.focusCuffs?'回到全身':'袖口近看');
     one('bookCuffs',this.focusCuffs)
   }
   const follow=$('#bookWrist');
   if(follow){
     follow.hidden=!this.live||!this.focusCuffs||!st.canFocusCuffs();
     follow.value=this.cuffSide
   }
   if(play){
    const ended=st.finished||!c;
    play.innerHTML=val(h`${ic(ended?'rewind':st.paused?'play':'pause')}<span>${ended?'重播':st.paused?'繼續':'暫停'}</span>`)
   }
   const now=$('#studioNow');if(now)now.textContent=this.garment?'衣服模型':(this.playlist.length?`${this.atIndex+1} / ${this.playlist.length}　`:'')+(c?.n||this.actionNote);
   const button=$('[data-a=quickCloth]');
   if(button){
     button.setAttribute('aria-pressed',String(this.garment));
     button.innerHTML=val(h`${ic(this.garment?'paw':'shirt')}${this.garment?'穿回布嚕身上':'單看衣服'}`)
   }
   const b=$('#bookCameraNote');
   if(b&&!Life.noGL)b.textContent=this.garment?'單看衣服':this.currentClip&&this.live?c.n:'滑動旋轉 · 雙指縮放';
   const box=$('#bookAudio');if(box)box.innerHTML=val(h`${ic(this.music?'stop':'music')}${this.music?'停止試聽':'環境音'}`);
   const ct=$('[data-a=bookCloth]');if(ct)ct.innerHTML=val(h`${ic(this.garment?'paw':'shirt')}${this.garment?'穿回布嚕身上':'單看衣服'}`);
   const show=$('#studioPlayRow');if(show)show.hidden=!c||!!this.garment;
   const boxFit=$('.tryOnControls');
   if(boxFit){
     const parent=boxFit.parentElement;
     const anchor=parent.querySelector(this.focusCuffs?'.closetNav':':scope > .bookPair');
     if(anchor&&boxFit.nextElementSibling!==anchor){
       parent.insertBefore(boxFit,anchor);
       this.alignRail($('.tryPoses',boxFit))
     }
     const time=$('.fitTime',boxFit);
     time.hidden=!(this.canSeekFit()&&(st.paused||st.finished));
     if(!time.hidden){
       const el=$('input',time);
       el.max=Math.round(st.duration*60);
       el.value=st.finished?el.max:Math.round(W.A.ct*60);
       ACTS.fitRead(el.value,el)
     }
   }
   const q=$('[data-a=studioShow]');if(q)q.innerHTML=val(h`${ic(this.currentClip?'eye':'play')}${this.currentClip?'返回展示':'動作預覽'}`)
 },
 cameraBar(){
   this.setup();const e=this.displayItem;
   return h`<div class="camTop">${icoBtn('bookReturn','left','返回收藏冊')}${this.edited.coat&&!Life.noGL&&['coat','wear','looks','closet'].includes(e.cat)?shelfTab('quickCloth',this.garment?'穿回布嚕身上':'單看衣服',this.garment,this.garment?'paw':'shirt'):h`<span id="bookCameraNote">${Life.noGL?'靜態預覽':'滑動旋轉 · 雙指縮放'}</span>`}
   ${UI.sub==='view'?h`<button class="ico bookLike" data-a="bookHeart:${e.id}" aria-pressed="${String(this.fav.has(e.id))}" aria-label="加入最愛">${ic('heart')}</button>`:icoBtn('bookPrefs','tune','收藏設定')}</div>
   ${Life.noGL?this.flatLook(e):h`<select id="bookWrist" aria-label="跟隨布嚕的袖口" hidden>
    <option value="both">兩袖</option><option value="left">左袖</option><option value="right">右袖</option>
   </select><div class="camBottom"><div class="camView">${[[0,'正面'],[90,'側面'],[180,'背面']].map(([v,n])=>h`<button data-a="bookAngle:${v}">${n}</button>`)}
    <button data-a="bookCuffs" aria-label="袖口近看" hidden>袖口</button>
    <button data-a="bookSpin" aria-label="自動旋轉" aria-pressed="${String(this.spin)}">${ic('repeat')}</button></div>
    <div class="camZoom">${icoBtn('bookZoom:1','plus','放大')}${icoBtn('bookZoom:-1','minus','縮小')}</div>
    ${icoBtn('bookShot','camera','定格拍照')}</div>`}`
 },
 flatLook(e){
   const w=this.edited,closet=e.cat==='closet',preset=closet?BluuBook.byId.get(this.matched(w)):e;
   const parts=closet&&!preset?[...BluuBook.cats.coat,...BluuBook.cats.wear].filter(x=>Object.keys(x.wear).some(k=>w[k]&&w[k]===x.wear[k])):[];
   return h`<div class="flatToy${closet?' flatDressed':''}" aria-live="polite">
     ${preset?toyImg(preset.art,preset.name,'',true):h`<div class="flatRack">${parts.map(p=>h`<span>${toyImg(p.art,p.name,'',true)}${p.name}</span>`)}</div>`}
     <small>${closet&&w.color?h`<i style="background:${w.color}"></i>`:''}${!closet?'這台裝置只顯示圖鑑圖片':(preset?.name||'自由搭配')+' · 原色圖示'}</small></div>`
 },
 sizeLabel(e){
  const b=BluuStudio.layout&&BluuStudio.bounds(e.model);
  return b?'寬 '+b.size[0].toFixed(2)+' × 深 '+b.size[2].toFixed(2)+' × 高 '+b.size[1].toFixed(2)+' 格':'小屋尺寸'
 },
 playRow(){
   if(Life.noGL)return '';
   return h`<div id="studioPlayRow" ${this.currentClip&&!this.garment?'':new Raw('hidden')}>
    <div class="runningLine"><span id="studioNow">${CLIPS[this.currentClip]?.n}</span><button data-a="bookRestart" aria-label="從頭播放">${ic('rewind')}</button></div>
    <div class="playRow"><button id="studioPlay" data-a="bookToggle">${ic('pause')} 暫停</button>
    ${shelfTab('bookLoop','',this.loop,'repeat')}
    <div class="speedTabs">${[.5,.75,1].map(n=>shelfTab('bookSpeed:'+n,n+'×',n===this.speed))}</div></div></div>`
 },
 colorRow(piece=false){
   const w=this.edited,active=piece?this.roomColor:w.color||'';
   const chosen=piece?'#c1d9ed':CLOTHBOOK[w.coat]?.[1]||'#96bae4';
   const labels=['原色','奶黃','晴空','紫藤','櫻桃','薄荷','靛藍','象牙白','焦糖'];
   return h`<div class="dyeRow">${['',...bookSwatches].map((c,i)=>h`<button aria-label="${labels[i]}" title="${labels[i]}" style="--swatch:${c||chosen}" aria-pressed="${String(c===active)}" data-a="bookDye:${c.slice(1)}">${c===active?ic('check'):i===0?ic('rewind'):''}</button>`)}
    <label class="dyeCustom">${ic('plus')}<input type="color" aria-label="自訂色彩" data-i="dyeCustom" value="${active||chosen}"></label>
   </div>`
 },
 textile(){
   const w=this.edited;
   if(!w.coat)return '';
   return h`<div class="bookSection materialChoice">
   <div class="textileTop"><b>${CLOTHBOOK[w.coat][0]}</b>${Life.noGL?'':shelfTab('bookCloth',this.garment?'穿回布嚕身上':'單看衣服',this.garment,'shirt')}</div>
   ${this.colorRow()}<div class="shelfRail">${[['','原材質'],['matte','霧面棉'],['satin','亮面緞']].map(([k,n])=>shelfTab('bookFabric:'+k,n,(w.fabric||'')===k))}</div></div>`
 },
 scenePanel(e){
  const isNight=!!e.dreamScene;
  return h`<section class="bookSection">
   ${isNight?'':h`<div class="shelfRail">${[['day','白天','sun'],['dusk','黃昏','dusk'],['night','夜晚','moon']].map(([k,n,i])=>shelfTab('bookTime:'+k,n,k===this.lighting,i))}</div>
    <div class="shelfRail">${[['clear','晴天','sun'],['rain','下雨','rain'],['snow','下雪','snow']].map(([k,n,i])=>shelfTab('bookSky:'+k,n,k===this.weather,i))}</div>`}
   <div class="bookPair"><button id="bookAudio" data-a="bookListen">${ic(this.music?'stop':'music')}${this.music?'停止試聽':'環境音'}</button>${btn('bookZone',isNight?'進入晚安世界':'設為小屋場景','','house')}</div>
   </section>`
 },
 detail(){
   this.setup();
   const e=this.view,s=BluuBook.sets[e.set],known=this.has(e),record=DB.get('collect',e.id),look=['looks','coat','wear'].includes(e.cat),parts=Object.keys(BluuBook.parts).filter(slot=>e.wear?.[slot]);
   const c=CLIPS[e.clip],canIdle=c?.cat==='待機'&&!c.act,chosen=DB.pref('shelfIdle',[]).includes(e.clip);
   const display=e.zone||e.dreamScene;
   const matches=e.cat==='looks'?this.lookMotions(e):[];
   const clipControl=!Life.noGL&&(e.sig||e.clip);
   return h`<div class="albumWrap studioDetails">
    <div class="itemCaption"><span><b class="rank rank${e.rank}">${e.rank}</b>${e.code}</span><button data-a="books:set-${e.set}">${s[0]}系列 · ${s[1]} ${ic('right')}</button></div>
    <div class="itemName"><h1>${e.name}</h1>${known?h`<span>${ic('check')} 已收藏</span>`:btn('bookKeep','收進收藏冊','sm','plus')}</div>
    ${e.desc?h`<p class="bookDesc">${e.desc}</p>`:''}
    ${known?'':h`<p class="bookHint">${ic('spark')}${BluuBook.origins(e)}，或直接免費收藏。</p>`}
    ${this.playRow()}
    ${look?h`<div class="bookPair">${btn('bookApply',e.cat==='looks'?'套用此造型':'穿到小屋','','shirt')}${btn('bookToCloset','自由搭配','s','layers')}</div>`:''}
    ${clipControl||e.speech||e.sfx?h`<div class="actGrid">
      ${e.sig&&!Life.noGL?btn('studioShow',this.currentClip?'返回展示':'動作預覽','s',this.currentClip?'eye':'play'):''}
      ${e.sfx||e.speech?btn('bookSound','聲音預覽','s','voice'):''}
      ${e.cat==='move'?btn('bookQueue','連續演出','s','list'):''}
      ${e.cat==='move'&&canIdle?btn('bookIdle',chosen?'取消待機':'設為待機','s','timer'):''}
      ${!Life.noGL?btn('bookShare','分享','s','share'):''}
    </div>`:''}
    ${look&&e.cat==='looks'&&parts.length?h`<div class="bookSection outfitParts"><b>拆件查看</b><div class="shelfRail">${parts.map(slot=>shelfTab('bookPart:'+slot,bookEntry(e.wear,slot),!!this.edited[slot],this.edited[slot]?'check':'plus'))}</div></div>`:''}
    ${look?this.textile():''}
    ${e.cat==='looks'?h`<div class="lookExtras">${shelfTitle('搭配動作','bookCue','台詞試聽')}<div class="motionLine">${matches.map(id=>h`<button data-a="runBook:${id}">${toyImg('move_'+id)}<small>${CLIPS[id].n}</small></button>`)}</div></div>`:''}
    ${e.cat==='emo'&&!Life.noGL?btn('bookEmote','在小屋使用表情','','paw'):''}
    ${e.cat==='sound'&&!e.speech?h`<p class="bookDesc">${Snd.on?'輕觸聲音預覽，即可試聽。':'小屋音效已關閉。'}${Snd.on?'':btn('mute','開啟音效','s sm','voice')}</p>`:''}
    ${e.speech?h`<p class="bookDesc">使用本機中文朗讀，安靜模式只顯示字幕</p>`:''}
    ${display?this.scenePanel(e):''}
    ${e.ingredient||e.theater?TableToys.detail(e):''}
    ${e.model?h`<section class="bookSection">
      ${e.piece?h`<h3>${e.label} · 材質換色</h3><p class="bookDesc" id="studioDim">${this.sizeLabel(e)}</p>${this.colorRow(true)}`:''}
      <div class="bookPair">${btn('bookPlace',e.piece?'套用到'+e.label:'擺放到小屋','','house')}
        ${e.piece&&this.shortcuts[e.piece]?btn('bookShortcut',this.shortcuts[e.piece][0],'s','right'):e.ingredient||e.theater?btn('bookKitchen',e.ingredient?'看食材大全':'看料理劇場','s',e.ingredient?'book':'pot'):e.cat==='food'?btn('bookRecipe','相關食譜','s','pot'):e.cat==='ingredient'?btn('go:kitchen:fridge','打開冰箱','s','right'):''}
      </div></section>`:''}
    ${e.course?btn('goCourseBook','查看完整課程','','move'):''}
    ${e.cat==='move'?h`<p class="bookDesc">${e.label}動作。預覽不會留下健康紀錄</p>`:''}
    ${e.friend?h`<div class="bookPair">${btn('bookShot','和芝芝合照','','camera')}${btn('bookView:chizhi','芝芝模型','s','paw')}</div>`:''}
    ${!clipControl&& !Life.noGL&&!e.speech?btn('bookShare','分享照片','s','share'):''}
    <div class="moreShelf">${shelfTitle(e.cat==='looks'?'更多造型':'同系列收藏','books:'+(e.cat==='looks'?'looks':'set-'+e.set))}
    <div class="motionLine">${(e.cat==='looks'?BluuBook.cats.looks:BluuBook.series[e.set]).filter(z=>z.id!==e.id).slice(0,16).map(z=>this.card(z,true))}</div></div>
    <p class="collectWhen">${known?(e.start?'小屋初始收藏':(record?.via||'已收藏')+' · '+albumStamp(record.at)):''}</p>
   </div>`
 },
 lookMotions(e){
   const set=BluuBook.series[e.set].filter(x=>x.cat==='move'&&CLIPS[x.clip]&&!CLIPS[x.clip].act).map(x=>x.clip);
   return [...new Set([e.sig,...(e.set==='cloud'?['s_pillow','s_curl','s_ear','s_paw','s_breath','s_stretch','s_wake']:[]),...set,'sig_wave','sig_spin'])].filter(id=>CLIPS[id]).slice(0,8)
 },
 shortcuts:{
  medicine:['用藥管理','health','med'],calendar:['經期日曆','health','period'],cooler:['飲水紀錄','health','water'],files:['就醫檔案','health','visit'],computer:['問問布嚕','ask'],bed:['睡眠中心','sleep'],desk:['稍後收藏','journal','keep'],mirror:['肌膚照護','skin'],fridge:['冰箱庫存','kitchen','fridge'],mat:['運動教室','move'],toys:['動作圖鑑','collection','shelf','move'],dress:['衣帽間','collection','closet'],rack:['器材庫','move','gear'],table:['餐單','kitchen','plan'],island:['食譜','kitchen','recipes'],record:['晚安音景','sleep'],stove:['料理教學','kitchen','class'],pantry:['我的冰箱','kitchen','fridge']
 },
 closet(){
   this.setup();
   const w=this.edited,t=this.topic,sets=DB.all('costume').sort((a,b)=>b.at-a.at);
   const entries=t==='looks'?BluuBook.cats.looks:t==='coat'?BluuBook.cats.coat:BluuBook.cats.wear.filter(e=>e.wear?.[t]);
   const value=t==='looks'?this.matched(w):w[t];
   const keys=['looks',...Object.keys(BluuBook.parts),'saved'];
   return h`<div class="albumWrap studioDetails closetWrap">
     <div class="fitHead"><h1>布嚕衣帽間</h1>${btn('bookApply','穿到小屋','sm','check')}</div>
     <div class="fitTools">
       <button data-a="alUndo" ${this.fitIndex>0?'':new Raw('disabled')} title="復原" aria-label="復原試穿">${ic('rewind')}</button>
       <button data-a="alRedo" ${this.fitIndex+1<this.fits.length?'':new Raw('disabled')} title="重做" aria-label="重做試穿">${ic('rewind')}</button>
       <button data-a="bookRestore">重設</button>
       ${BluuApps.allowed('pal')?h`<button data-a="palEdit" aria-label="布嚕外觀">外觀</button>`:''}
       <button data-a="bookSaveLook">${ic('plus')} 儲存搭配</button>
     </div>
     <div class="shelfRail closetNav">${keys.map(k=>shelfTab('bookCategory:'+k,({looks:'造型',saved:'我的搭配'})[k]||BluuBook.parts[k],k===t))}</div>
     ${t==='saved'?h`<div class="outfitSaved">${sets.length?sets.map(rec=>h`<div><button data-a="trySaved:${rec.id}">${rec.ph?pimg(rec.ph,rec.name):toyImg('look_classic')}<span>${rec.name}</span></button>${icoBtn('delLook:'+rec.id,'trash','刪除搭配')}</div>`):h`<p class="bookDesc">試穿後點「儲存搭配」</p>`}</div>`:
     h`<div class="rackGrid">${t==='looks'?'':h`<button data-a="tryOn:none" aria-pressed="${String(!w[t])}">${ic('x')}<span>取下</span></button>`}
      ${entries.map(x=>h`<button data-a="tryOn:${x.id}" style="--tint:${BluuBook.sets[x.set][3]}" aria-pressed="${String(value===(t==='looks'?x.id:x.wear[t]))}">${toyImg(x.art)}<span>${x.name}</span></button>`)}
     </div>`}
     ${this.textile()}
     ${Life.noGL?'':h`<div class="tryOnControls">
       <div class="fitChooser">
       <div class="shelfRail tryPoses" role="group" aria-label="試穿動作">${Object.entries(bookTryPoses).map(([id,n])=>shelfTab('bookFitting:'+id,n,(this.currentClip||this.poseTest||'stand2')===id,'paw'))}</div>
       <button class="allTryPoses" data-a="bookAllFits" aria-label="全部試穿動作" aria-haspopup="dialog" title="全部試穿動作">${ic('list')}</button>
       </div>
       ${this.playRow()}
       <label class="fitTime" hidden>
         <input type="range" min="0" step="1" value="0" data-i="fitRead" aria-label="試穿動作幀數">
         <span></span>
       </label>
     </div>`}
     <div class="bookPair">
       ${btn('alSaved',t==='saved'?'造型':'我的搭配','s','layers')}
       ${Life.noGL?'':btn('bookShot','拍照','s','camera')}
     </div>
    </div>`
 },
 matched(w){return BluuBook.cats.looks.find(x=>Object.keys(BluuBook.parts).every(k=>(x.wear[k]||'')===(w[k]||'')))?.id||''},
 recordFit(){
   if(this.activeKey!=='closet'||!this.fits)return;
   const w=cleanLook(this.edited);
   if(JSON.stringify(w)===JSON.stringify(this.fits[this.fitIndex]))return;
   this.fits.splice(this.fitIndex+1);
   this.fits.push(w);if(this.fits.length>32)this.fits.shift();
   this.fitIndex=this.fits.length-1
 },
 stepFit(by){
   if(this.activeKey!=='closet'||Sheet.top()||!this.fits?.[this.fitIndex+by])return;
   this.fitIndex+=by;
   this.edited={...this.fits[this.fitIndex]};
   this.updateLook(true)
 },
 updateLook(reset=false){
   this.recordFit();
   if(!this.edited.coat)this.garment=false;
   const keep=this.live&&this.activeKey==='closet'&&!this.garment&&!this.projection?.garment;
   const pausedAt=keep&&this.canSeekFit()&&BluuStudio.paused&&!BluuStudio.finished?W.A.ct:null;
   if(!keep){this.currentClip='';this.poseTest=''}
   this.playlist=[];this.atIndex=0;
   if(reset)this.garment=false;
   const el=$('.rackGrid'),top=el?.scrollTop||0;
   if(!Life.reduced()){
     const spark=document.createElement('div');spark.className='fitSpark';spark.innerHTML='<i>✦</i><i>✦</i><i>✦</i><i>✦</i>';
     $('#stage').append(spark);setTimeout(()=>spark.remove(),540)
   }
   this.exhibit(reset&&!keep,pausedAt);UI.render();
   if($('.rackGrid'))$('.rackGrid').scrollTop=top;
   Snd.play('shine')
 }
}));

Object.defineProperties(Album,Object.getOwnPropertyDescriptors({
 cueKeys(e){
   const map={rain:'rain',cloud:e.id==='look_snow'?'snow':'cloud',forest:'forest',winter:'snow',moon:'train',berry:'nap',cheese:'sunny',classic:'wake'};
   return e.speech||map[e.set]||'cloud'
 },
 line(e,k){
   const key=k==='s_wake'?'wake':k==='s_all'?'prepare':k?.startsWith('s_')?'dream':this.cueKeys(e);
   const lines=sleepLines[key]?.split('|')||[];
   return lines.length?lines[Math.floor(Math.random()*lines.length)]:e.name
 },
 speech(text){
   toast(text);
   if(!Voice.sys()||DB.pref('quiet',false))return;
   Voice.say(text,{force:true,local:true,rate:.85,volume:.26})
 },
 stopAudio(){Voice.stop();if(this.music){this.music.pause();this.music=null}},
 showQueue(){
   const q=DB.pref('shelfQueue',[]).filter(id=>CLIPS[id]);
   const current=this.view.clip;if(!q.length&&current)q.push(current);
   const draft={q,text:'',save(){DB.setPref('shelfQueue',this.q.slice())}};
   Sheet.open({title:'連續演出',draft,body:()=>h`<div class="sequence">
     <p class="note">用上、下箭頭調整順序。可以重複加入動作。</p>
     <div class="playQueue">${q.map((id,i)=>h`<div>${toyImg('move_'+id)}<b>${i+1}. ${CLIPS[id].n}</b>
       ${i?icoBtn('bookOrder:'+i+':-1','up','向前'):''}${i<q.length-1?icoBtn('bookOrder:'+i+':1','down','向後'):''}${icoBtn('bookOrder:'+i+':x','x','移除')}</div>`)}</div>
     <label class="bookQuery">${ic('search')}<input type="search" data-i="bookFind" aria-label="搜尋要加入的動作" placeholder="搜尋動作" value="${draft.text}"></label>
     <div id="findMotion">${this.motionResults(draft.text)}</div></div>`,
     foot:()=>h`${btn('bookQueueSave','儲存順序','s','check')}${btn('bookStart','播放 '+q.length+' 組','','play')}`})
 },
 motionResults(v){
   const q=v.trim().toLowerCase(),f=this.fav;
   return BluuBook.cats.move.filter(x=>!q||(x.keywords+' '+x.name+' '+x.code).toLowerCase().includes(q))
    .sort((a,b)=>Number(f.has(b.id))-Number(f.has(a.id)))
    .map(e=>h`<button data-a="pushBook:${e.clip}">${toyImg(e.art)}<span>${e.name}<small>${e.label} ${f.has(e.id)?'· 最愛':''}</small></span>${ic('plus')}</button>`)
 },
 recolor(color,lazy=false){
   if(color&&!/^#[0-9a-f]{6}$/i.test(color))return;
   if(this.displayItem.piece){
     this.roomColor=color;BluuStudio.tint=color?[...hex(color),.54]:null
   }else{
     if(color)this.edited.color=color;else delete this.edited.color;
     if(this.live){W.outfit={...W.outfit,color:this.edited.color};BluuStudio.dress(W.outfit,!!W.chef)}
   }
   if(!lazy){this.recordFit();UI.render()}
 },
 applyLook(){
   const e=this.displayItem;
   const outfit=cleanLook(this.edited),old=cleanLook(DB.pref('wear',{}));
   const w=['wear','coat'].includes(e.cat)?{...old,...outfit}:outfit;
   if(e.cat==='coat'){if(!outfit.color)delete w.color;if(!outfit.fabric)delete w.fabric}
   this.wearHome(w)
 },
 wearHome(outfit){
   const w=cleanLook(outfit);
   if(!Health.save('pref','wear',{v:w}))return;
   window.BluuModes?.manual();
   this.includeParts(w,'衣帽間穿搭');
   const match=this.matched(w);if(match)this.earn(match,'衣帽間穿搭');
   UI.go('house');
   W.outfit={...w};
   if(Stage.ok){
     BluuStudio.dress(w,false);
     // 換版型後先更新袖口鬆量與手臂路徑，再送出第一張畫面。
     W.stepProps(0);W.A.update(1/60);W.stepProps(1/60);
     if(!Life.reduced())Brain.start(5,'換新裝扮',B.outfit());
     else W.draw()
   }
   toast('已穿上新搭配')
 },
 applyRoom(zone){
   const e=this.view;
   if(e.piece){
    const d={...DB.pref('decor2',{})};
    if(this.roomColor)d[e.piece]=this.roomColor;else delete d[e.piece];
    if(!Health.save('pref','decor2',{v:d}))return;
   }else{
     const d={...DB.pref('ribbons2',{})};
     if(zone==='none'){
       for(const k of Object.keys(d))if(TableToys.placedKey(d[k])===e.id)delete d[k]
     }else d[zone]=e.ingredient?TableToys.model(e,this.study):e.model;
     if(!Health.save('pref','ribbons2',{v:d}))return
   }
   Sheet.closeAll();this.earn(e.id,'小屋擺設');this.restore();
   if(zone==='none'){toast('已從房間收起');return}
   UI.go('house');
   if(Stage.ok){
    if(e.piece&&HOME.furn[e.piece])Brain.furn(e.piece);
    else Brain.goZone(zone,{p:5})
   }
   toast('已放到'+ROOMS.find(a=>a[0]===zone)?.[1])
 },
 playSound(){
   const e=this.displayItem;
   if(e.speech){this.speech(this.line(e));this.earn(e.id,'晚安台詞');return}
   if(!Snd.on||DB.pref('quiet',false)){toast('音效已關閉，請先開啟小屋聲音');return}
   if(e.sfx){
    Snd.unlock();if(!Snd.c){toast('此裝置無法播放音效');return}
    Snd.play(e.sfx);this.earn('sound_'+e.sfx,'聲音試聽')
   }
 }
}));
ACTS.bookAngle=deg=>{if(!Stage.ok)return;Album.spin=false;BluuStudio.angle(+deg,0,Life.reduced());Album.sync()};
ACTS.bookCuffs=()=>{
 if(!Album.live||!BluuStudio.canFocusCuffs())return;
 Album.focusCuffs=BluuStudio.focusCuffs=!Album.focusCuffs;
 Album.cuffSide=BluuStudio.cuffSide='both';
 Album.fitCamera();W.shot(Album.focusCuffs?BluuStudio.sleeveCamera():BluuStudio.basePose);
 W.zmT=1;
 if(Life.reduced()){W.zm=1;W.snap=1}
 W.stepCam(.001);Album.sync()
};
document.addEventListener('change',event=>{
 const input=event.target;
 if(input.id!=='bookWrist'||!Album.live||!Album.focusCuffs||!BluuStudio.canFocusCuffs())return;
 const side=input.value;
 if(!['left','right','both'].includes(side))return;
 Album.spin=false;Album.cuffSide=BluuStudio.cuffSide=side;
 W.shot(BluuStudio.sleeveCamera());
 BluuStudio.angle(({left:60,right:-60,both:0})[side],.01,Life.reduced());
 W.zmT=1;
 if(Life.reduced()){W.zm=1;W.snap=1}
 W.stepCam(.001);Album.sync()
});
ACTS.bookZoom=k=>{if(Stage.ok)BluuStudio.zoom(W.zmT*(+k>0?.8:1.25))};
ACTS.bookSpin=()=>{Album.spin=!Album.spin;Album.sync()};
ACTS.bookRestart=()=>{if(Album.currentClip){Album.atIndex=0;Album.run(Album.playlist[0]||Album.currentClip,!!Album.playlist.length)}};
ACTS.bookToggle=()=>{if(BluuStudio.finished){ACTS.bookRestart();return}BluuStudio.paused=!BluuStudio.paused;if(BluuStudio.paused)Voice.stop();Album.sync()};
ACTS.bookLoop=()=>{Album.loop=!Album.loop;if(BluuStudio.finished&&Album.loop)ACTS.bookRestart();Album.sync()};
ACTS.bookSpeed=v=>{Album.speed=BluuStudio.rate=+v;Album.sync()};
ACTS.runBook=id=>{Album.run(id);if(window.innerWidth<900)scrollTo({top:0,behavior:Life.reduced()?'instant':'smooth'})};
ACTS.studioShow=()=>{
 if(Album.currentClip){
  Album.playlist=[];Album.currentClip='';Album.atIndex=0;
  Album.exhibit(true);Album.sync()
 }else if(Album.view.sig)Album.run(Album.view.sig)
};
ACTS.bookIdle=()=>{
 const id=Album.view.clip,c=CLIPS[id];
 if(c?.cat!=='待機'||c.act)return;
 const q=DB.pref('shelfIdle',[]),remove=q.includes(id);
 DB.setPref('shelfIdle',remove?q.filter(x=>x!==id):[...q,id]);
 if(!remove)Album.earn('move_'+id,'待機選擇');
 toast(remove?'已從待機清單移除':'已加入小屋的隨機待機')
};
ACTS.bookQueue=()=>Album.showQueue();
ACTS.bookFind=v=>{Sheet.top().draft.text=v;$('#findMotion').innerHTML=val(Album.motionResults(v))};
ACTS.pushBook=id=>{
 const {q}=Sheet.top().draft,top=$('#findMotion').scrollTop;
 if(q.length>=20){toast('一次最多編排 20 組動作');return}
 q.push(id);Sheet.refresh();$('#findMotion').scrollTop=top;$('.playQueue').scrollTop=1e6
};
ACTS.bookOrder=(i,d)=>{
 const {q}=Sheet.top().draft,src=+i;
 if(d==='x')q.splice(src,1);else{const v=q.splice(src,1)[0];q.splice(src+Number(d),0,v)}
 Sheet.refresh()
};
ACTS.bookQueueSave=()=>{Sheet.top().draft.save();Sheet.close();toast('順序已保存')};
ACTS.bookStart=()=>{
 const d=Sheet.top().draft;if(!d.q.length)return toast('請先選一個動作');
 Album.playlist=d.q.slice();Album.atIndex=0;d.save();Sheet.closeAll();Album.run(Album.playlist[0],true)
};
ACTS.bookEmote=()=>{const e=Album.view;Album.earn(e.id,'表情收藏');UI.go('house');if(Stage.ok){Hs.e1=Hs.e2='';ACTS.he(e.emo)}};
ACTS.bookZone=()=>{
 const e=Album.view;
 if(e.dreamScene){
   DB.setPref('world2',e.dreamScene);
   Album.earn('night_'+e.dreamScene,'晚安世界');UI.go('sleep');return
 }
 DB.setPref('tod',Album.lighting);DB.setPref('weather',Album.weather);
 UI.go('house');if(Stage.ok){Stage.env();ACTS.hz(e.zone)}
};
ACTS.bookTime=k=>{Album.lighting=k;if(Album.live)W.tod=k;UI.render()};
ACTS.bookSky=k=>{Album.weather=k;if(Album.live)W.weather=k;UI.render()};
ACTS.bookPlace=()=>{
 const e=Album.view;if(e.piece){Album.applyRoom(e.area);return}
 const map=DB.pref('ribbons2',{});
 Sheet.open({title:'擺放到小屋',body:()=>h`<div class="placement"><p class="note">每間房放一件擺飾，換下後仍保留</p>
 ${ROOMS.filter(([key])=>key!=='park').map(([key,n])=>h`<button data-a="bookPosition:${key}">${toyImg('zone_'+key)}
  <b>${n}<small>${TableToys.placedLabel(map[key])}</small></b>${ic(map[key]===TableToys.model(e,Album.study)?'check':'right')}</button>`)}
 ${Object.values(map).some(slot=>TableToys.placedKey(slot)===e.id)?btn('bookPosition:none','從小屋收起','s'):''}</div>`})
};
ACTS.bookPosition=k=>Album.applyRoom(k);
ACTS.bookShortcut=()=>{const d=Album.shortcuts[Album.view.piece];if(d)UI.go(...d.slice(1))};
ACTS.bookRecipe=()=>{const id=Album.view.recipe;UI.go('kitchen','recipes');if(id)ACTS.recipe(id)};
ACTS.goCourseBook=()=>{const id=Album.view.course;UI.go('move');ACTS.course(id)};
ACTS.bookSound=()=>Album.playSound();
ACTS.bookListen=async()=>{
 if(Album.music){Album.stopAudio();Album.sync();return}
 if(DB.pref('quiet',false))return toast('安靜模式中');
 const e=Album.view,k=e.dreamScene||(Album.weather==='snow'?'snow':Album.weather==='rain'?'rain':e.zone==='park'?'forest':Album.lighting==='night'?'cloud':'sea');
 const a=Album.music=new Audio(bluuAsset('audio/'+k+'.mp3'));
 a.volume=.22;a.onended=()=>{if(Album.music===a){Album.music=null;Album.sync()}};
 try{await a.play();if(Album.music===a)Album.sync()}catch{if(Album.music===a){Album.music=null;toast('音景無法播放')}}
};
ACTS.bookCue=()=>{
 const e=Album.view,key=Album.cueKeys(e),lines=sleepLines[key].split('|');
 Sheet.open({title:'台詞試聽',body:()=>h`<p class="note">${Voice.sys()?'使用裝置中文朗讀，靜音時只顯示字幕。':'這台裝置未提供中文語音，這裡可查看台詞。'}</p>
   <div class="cueSet">${lines.map((v,i)=>h`<button data-a="speakCue:${key}:${i}">${ic('voice')}${v}</button>`)}</div>`,onClose:()=>Voice.stop()})
};
ACTS.speakCue=(key,i)=>Album.speech(sleepLines[key].split('|')[i]);
ACTS.bookPart=k=>{const w=Album.edited;if(w[k])delete w[k];else w[k]=Album.view.wear[k];Album.updateLook(true)};
ACTS.bookCloth=()=>{Album.garment=!Album.garment;Album.currentClip='';Album.poseTest='';Album.exhibit(true);Album.sync()};
ACTS.quickCloth=()=>ACTS.bookCloth();
ACTS.bookDye=k=>Album.recolor(k?'#'+k:'');
ACTS.dyeCustom=v=>Album.recolor(v,true);
ACTS.bookFabric=k=>{if(!Album.edited?.coat||!['','matte','satin'].includes(k))return;if(k)Album.edited.fabric=k;else delete Album.edited.fabric;Album.recordFit();if(Album.live){W.outfit.fabric=k;BluuStudio.dress(W.outfit,!!W.chef)}UI.render()};
ACTS.bookApply=()=>Album.applyLook();
ACTS.bookToCloset=()=>{
 Album.welcomeWear=cleanLook(Album.edited);
 Album.welcomeFocus=Album.focusCuffs;
 Album.welcomeSide=Album.cuffSide;
 UI.go('collection','closet')
};
ACTS.bookCategory=k=>{if(['looks','saved',...Object.keys(BluuBook.parts)].includes(k)){Album.topic=k;UI.render()}};
ACTS.alSaved=()=>ACTS.bookCategory(Album.topic==='saved'?'looks':'saved');
ACTS.alUndo=()=>Album.stepFit(-1);
ACTS.alRedo=()=>Album.stepFit(1);
document.addEventListener('keydown',e=>{
 if(UI.tab!=='collection'||UI.sub!=='closet'||Sheet.top()||e.defaultPrevented||e.altKey||e.isComposing||!(e.ctrlKey||e.metaKey)||e.key?.toLowerCase()!=='z'||e.target.closest?.('input,textarea,select,[contenteditable]'))return;
 e.preventDefault();Album.stepFit(e.shiftKey?1:-1)
});
ACTS.tryOn=id=>{
 const e=BluuBook.byId.get(id),t=Album.topic;
 if(t==='saved'||(t==='looks'?e?.cat!=='looks':!Object.hasOwn(BluuBook.parts,t)||id!=='none'&&!e?.wear?.[t]))return;
 if(t==='looks')Album.edited=cleanLook(e.wear);
 else if(id==='none')delete Album.edited[t];else Album.edited[t]=e.wear[t];
 if(t==='coat'){delete Album.edited.fabric;delete Album.edited.color}
 if(t!=='coat'&&Album.garment)Album.garment=false;
 Album.updateLook(t==='looks'||t!=='coat'&&!!Album.projection?.garment)
};
ACTS.bookAllFits=()=>{
 const on=Album.currentClip||Album.poseTest||'stand2';
 const coat=Object.hasOwn(CLOTHBOOK,Album.edited?.coat)?Album.edited.coat:'classic';
 const entries=BluuStudio.fitGallery;
 const headings=['拿取道具','活動與伸展','日常姿勢'];
 Sheet.open({title:'試穿動作',body:()=>h`<div class="fitGallery" style="--fit-src:url('${toySrc('fit_'+coat)}')">
    ${headings.map((label,i)=>h`<section><h3>${label}</h3>
     <div>${entries.slice(i*8,i*8+8).map(([id,name],j)=>h`<button data-a="bookPickFit:${id}" aria-pressed="${String(on===id)}">
       <span class="fitAtlas" style="background-position:${(j%4)*100/3}% ${(i*2+(j>>2))*20}%" aria-hidden="true"></span>
       <span>${name}</span></button>`)}</div>
     </section>`)}
   </div>`})
};
ACTS.bookPickFit=k=>{
 if(!Object.hasOwn(bookTryPoses,k))return;
 Sheet.close();ACTS.bookFitting(k)
};
ACTS.bookFitting=k=>{
 if(!Object.hasOwn(bookTryPoses,k))return;
 if(!POSTURE[k]&&CLIPS[k]){Album.run(k);UI.render();return}
 const reset=Album.garment;
 Album.poseTest=k;Album.currentClip='';Album.garment=false;Album.exhibit(reset);UI.render()
};
ACTS.fitRead=(value,input)=>{
 const label='第 '+value+' 幀';
 input.setAttribute('aria-valuetext',label+'，共 '+input.max+' 幀');
 input.nextElementSibling.textContent=label
};
document.addEventListener('change',event=>{
 const input=event.target;
 if(input?.dataset?.i==='dyeCustom'&&UI.tab==='collection'){Album.recolor(input.value);return}
 if(input?.dataset?.i!=='fitRead'||!Album.canSeekFit())return;
 Voice.stop();
 Album.exhibit(false,Math.max(0,Number(input.value))/60)
});
ACTS.bookRestore=()=>{Album.edited=cleanLook(DB.pref('wear',{}));Album.updateLook(true)};
ACTS.trySaved=id=>{const v=DB.get('costume',id);if(v){Album.edited=cleanLook(v.wear);Album.updateLook(true)}};
