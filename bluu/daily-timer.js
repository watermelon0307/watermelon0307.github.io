'use strict';
(()=>{
 const D=window.BluuDaily,C=BluuCare,K=BluuKit,T=BluuTravel,H=BluuHome,U=BluuHomeUI;
 const {input,group,select,area,num,row,tag,check,form,empty,quiet,attr}=K;
 const {text,values,checkDate,fmt}=H;
 const {tabs,entry,details,attempt,line}=U;
 const {data,items,sections,pg,plans,find,due,record,available,products,edited,clock,art,route,state,done,header,card,history,open,tools,when}=D;
 const modes={
    oral:{n:'刷牙計時',tool:'brush',pic:'hf_tooth',defaults:[60,90,120,180],base:120},
    eyes:{n:'用眼休息',tool:'look',pic:'hf_look',defaults:[20,30,60,120],base:60},
    habit:{n:'專注計時',tool:'focus',pic:'book',defaults:[300,600,900,1500,2700],base:1500}
 };
 const label=t=>text(t>=60?Math.floor(t/60)+' 分':'',t%60||!t?t%60+' 秒':'').replace(' · ',' ');
 const valid=t=>Number.isInteger(t)&&t>=1&&t<=5999;
 const current=()=>Sheet.top()?.careClock;
 const zones=['右上','左上','左下','右下'];
 function timer(k){
   const mode=modes[k];if(!mode||Health.hidden(k))return;
   const original=Number(DB.pref('dcTimer'+k,mode.base));
   const duration=valid(original)?original:mode.base;
   const c={k,mode,duration,left:duration*1000,end:0,timer:0,zones:k==='oral'&&DB.pref('dcZones',true)};
   const stop=()=>{clearInterval(c.timer);c.timer=0;c.end=0};
   function paint(){
      if(current()!==c)return;
      if(c.end)c.left=clamp(c.end-Date.now(),0,c.duration*1000);
      if(c.end&&!c.left){stop();Sheet.refresh();Snd.play('ding');return}
      const t=Math.ceil(c.left/1000),part=1-c.left/(c.duration*1000);
      const ii=Math.min(3,Math.floor(part*4)),q=$('#countClock'),el=$('.dcClock');
      if(!el||!q)return;
      q.textContent=clock(t);
      el.style.setProperty('--dcProgress',String(1-part));
      el.dataset.corner=String(c.zones?ii:-1);
      $('#dcHint').textContent=!c.left?'計時結束':c.zones?'自己的'+zones[ii]+'區':c.end?'計時中':c.left===c.duration*1000?mode.n:'已暫停'
   }
   const start=()=>{
      if(c.end){
        c.left=clamp(c.end-Date.now(),0,c.duration*1000);stop()
      }else if(c.left){
        c.end=Date.now()+c.left;c.timer=setInterval(paint,DB.pref('low')?500:120)
      }
      Sheet.refresh()
   };
   const reset=t=>{
      stop();c.duration=t;c.left=t*1000;
      DB.setPref('dcTimer'+k,t);Sheet.refresh()
   };
   Object.assign(c,{start,stop,reset,paint});
   Sheet.open({title:mode.n,protected:true,careClock:c,onClose:stop,
     body:()=>h`<section class="dcChrono">
       <div class="dcClock${c.end?' dcRunning':''} dcClock-${k}">
         <svg viewBox="-106 -106 212 212" aria-hidden="true"><circle r="99"/><circle r="99" pathLength="1"/></svg>
         <div class="dcMascot">${art(mode.pic)}${k==='oral'&&c.left?h`<i>${art('hf_toothbrush')}</i>`:''}</div>
         <output id="countClock" aria-live="off">${clock(Math.ceil(c.left/1000))}</output>
         <p id="dcHint" aria-live="polite">${mode.n}</p>
       </div>
       ${c.left===c.duration*1000&&!c.end?h`<div class="dcMinute">
         ${mode.defaults.map(t=>chip('clockSet:'+t,label(t),c.duration===t))}
         ${chip('dcCustom','自訂',!mode.defaults.includes(c.duration))}
       </div>${k==='oral'?check('dcZones','四區輪流提示（依本人左右）',c.zones,'1','dcZones'):''}`:''}
       ${quiet(c.left?'可自由調整時間，關閉會停止計時。':'時間到了。需要保存這次日誌時，請核對內容再儲存。','timer')}
       ${!c.left&&k==='habit'?row(btn('focusTimer:eyes','休息一下','s sm','eye')):''}
      </section>`,after:paint,
      foot:()=>h`${btn('clockSet:'+c.duration,'重設','s','undo')}${c.left?btn('clockRun',c.end?'暫停':c.left===c.duration*1000?'開始':'繼續','wide',c.end?'pause':'play'):btn('focusSave','核對紀錄','wide','check')}`
   })
 }
 ACTS.focusTimer=k=>{if(Object.hasOwn(modes,k))C.guard(k,()=>timer(k))};
 ACTS.dcZones=v=>{const c=current();if(c?.k!=='oral')return;c.zones=!!v;DB.setPref('dcZones',c.zones);c.paint()};
 ACTS.clockRun=()=>current()?.start();
 ACTS.clockSet=t=>{if(valid(+t))current()?.reset(+t)};
 ACTS.dcCustom=()=>{
   const c=current();if(!c||c.end)return;
   form('自訂時間',()=>group(
       num('min','分鐘',Math.floor(c.duration/60),{req:true,step:1,max:99}),
       num('sec','秒鐘',c.duration%60,{req:true,step:1,max:59})),(v,f,o)=>{
         const t=+v.min*60 + +v.sec;
         if(!valid(t)||+v.min<0||+v.sec<0||+v.sec>=60)throw Error('請設定 1 秒到 99 分 59 秒的時間。');
         if(!C.active(o,c.k))return;
         Sheet.close();if(c===current())c.reset(t)
       },{button:'套用',protected:true})
 };
 ACTS.focusSave=()=>{
   const c=current();if(!c||c.end||c.left||!available(c.k))return;
   const x=data[c.mode.tool];
   Sheet.close();D.edit(c.k,'',{tag:x.n,dailyTool:x.id,span:label(c.duration),value:x.n})
 };
 D.timers=modes
})();
