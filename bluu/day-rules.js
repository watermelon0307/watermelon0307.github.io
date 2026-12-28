'use strict';
/* Foreground-only local summaries. Membership is resolved at display time
   so there is no second, stale copy of user data. The only delivery markers
   kept by this module are opaque ids, day, and time, never content. */
const BluuLoop=window.BluuLoop=(()=>{
 const K=BluuKit,D=BluuDay,T=BluuTravel,S=BluuSpace,U=BluuButler,A=BluuApps,H=BluuHome,N=BluuNotices;
 const {form,input,select,check,group,quiet,row}=K;
 const {all,enabled,assert,app,words,dayName}=D;
 const entries=[
    ['morning','早晨簡報','morning','07:00','已存預報、日程和外出準備','task'],
    ['fridge','冰箱提醒','kitchen','17:00','食材的標示效期','food'],
    ['parcel','包裹提醒','parcel','15:00','查看尚未領取的包裹','task'],
    ['buy','採買草稿','shopping','16:30','餐單缺項與日用品補充','stock'],
    ['expires','到期提醒','papers','09:00','文件、用品、保固與訂閱','stock'],
    ['travel','旅行準備','travel','18:00','出發前的行李和待辦','travel'],
    ['evening','晚間回顧','evening','21:00','生活片段和明日行程','task'],
    ['weekly','每週整理','journal','20:00','過去七天和未完成事項','task']
 ].map(([id,name,pic,time,desc,g])=>({id,name,pic:'dy_'+pic,time,desc,g}));
 const rec=id=>entries.find(z=>z.id===id);
 const selected=()=>DB.pref('spaceBriefs')||{};
 const week=[1,2,3,4,5,6,0];
 const conf=id=>{
    const x=selected()[id],r=rec(id);
    const day=Number.isInteger(x?.week)&&x.week>=0&&x.week<7?x.week:0;
    const chosen=Array.isArray(x?.days)?week.filter(i=>x.days.includes(i)):[];
    return {on:x?.on===true,time:T.time(x?.time)?x.time:r.time,week:day,days:id==='weekly'?[day]:chosen.length?chosen:[...week]}
 };
 const on=()=>enabled('autoLife');
 const isDay=(r,x,d)=>x.days.includes(new Date(d+'T12:00:00Z').getUTCDay());
 const cycle=x=>{
    const k=x.days.join('');
    return k==='1234560'?'每天':k==='12345'?'平日':k==='60'?'週末':k.length>3?'每週 '+k.length+' 天':'週'+x.days.map(i=>WD[i]).join('')
 };
 const option=(id,hint,act)=>enabled(id)?jump(act||app(id).act,app(id).icon,hint||app(id).n):'';
 const line=(icon,n,hint,act)=>({icon,n,hint,act});
 const jobs=(d,overdue=false)=>D.planned(d,overdue).map(x=>line(app(x.kind).icon,x.n,words([dayName(x.repeat==='once'?x.d:d),x.time,x.place,D.title(x.kind)]),'dyView:'+x.id+':'+d));
 const todo=(d=today())=>{
   const out=[];
   for(const k of ['lists','chores','outdoor','agenda','waiting','study','progress'])if(enabled(k)){
     for(const x of all(k)){
       const date=x.repeat==='once'?x.d:d;
       if(date>d||x.repeat!=='once'&&!D.occurs(x,d)||D.done(x,date))continue;
       out.push(line(app(k).icon,x.n,words([D.title(k),dayName(date)]),'dyView:'+x.id+':'+date))
     }
   }
   return out
 };
 const cart=()=>{
    const out=[];
    if(enabled('table')&&enabled('shop')&&enabled('pantry')){
       const w=BluuKitchen.missing();
       const n=w.list.length+w.sea.length;
       if(n||w.unknown.length||w.checkUnits.length)out.push(line('pantryBag','本週餐單',n?'缺少 '+n+' 樣食材':'核對食材和單位','kMissing:'+w.w))
    }
    if(enabled('supplies'))for(const x of H.all('stock')){
       if(x.closed||x.low===''||x.low==null||x.q===''||x.q==null||+x.q>+x.low||!T.validId(x.id))continue;
       if((!enabled('vanity')||Vault.locked('skin'))&&(x.cat==='護膚'||x.beauty||BluuSkin.isBeauty(x)))continue;
       out.push(line('hmRack',x.n,words(['剩餘 '+x.q+(x.unit||''),'補充線 '+x.low]),'hmView:stock:'+x.id))
    }
    return out
 };
 const stocked=()=>enabled('pantry')?soonItems().filter(x=>!DB.isDemo('fridge',x.id)&&T.validId(x.id)).map(x=>line('stack',x.n,words(['標示 '+x.exp,measuredStock(x)?H.dueLabel(x.exp):'待核對數量']),'fitem:'+x.id)):[];
 const travel=(d=today())=>{
    if(!enabled('travel'))return [];
    return T.list().filter(x=>!x.archived&&x.end>=d&&x.start<=T.shift(d,30)).flatMap(x=>{
       const name=x.name||'旅行',bags=x.pack.filter(t=>!t.done).length,work=x.todo.filter(t=>!t.done).length;
       const labels=x.notes.filter(t=>!t.done).length;
       return [
          line('suitcase',name,words([x.start,'行李 '+bags+' 項待整理']),BluuJournal.url('pack',x)),
          line('check','出發前確認',words([name,work+' 項待辦',labels+' 項須知']),BluuJournal.url('prep',x))
       ]
    })
 };
 const data=(id,d=today())=>{
   const a={blocks:[],actions:[],count:0};
   if(!on()||S.privateView())return a;
   const block=(title,rows,info=false)=>{if(!rows.length)return;a.blocks.push({title,rows});if(!info)a.count+=rows.length};
   const act=(...x)=>{const item=option(...x);if(item)a.actions.push(item)};
   const summary=(begin,label)=>{
      if(!enabled('library'))return;
      const {totals}=U.summary(begin,d);
      if(totals.length)block(label,totals.map(([n,hint])=>line('book',n,hint,'go:library')))
   };
   switch(id){
      case 'morning':
         block('今天的安排',jobs(d));block('出門前',U.bring(d));
         act('agenda','今天的日程','daSchedule:'+d);
         act('h_environment','查城市天氣','trWeather');act('outdoor','出門準備','outPrep:'+d);break;
      case 'fridge':
         block('請核對保存狀況',stocked());
         act('pantry');if(enabled('pantry'))act('recipes','用現有食材找食譜','kPreview');
         break;
      case 'parcel':
         block('標為待取件',U.track(true));act('parcels');break;
      case 'buy':
         block('核對後再加入採買',cart());
         act('shop');act('shopping');
         if(enabled('supplies'))act('supplies','查看用品與補貨');break;
      case 'expires':
         block('含已到期及未來 30 天',U.expiring().filter(x=>x.label!=='食材標示效期'));
         act('documents');act('subscription');break;
      case 'travel':
         block('30 天內出發或進行中',travel(d));
         act('travel');act('tripAI','AI 安排行程','trAskAI');act('handoff','生活交接','daHandoff');break;
      case 'evening':
         summary(d,'今日生活');
         block('明日行程',jobs(T.shift(d,1)));act('outdoor','明天要帶什麼','outPrep:'+T.shift(d,1));act('library');
         if(enabled('library')&&enabled('h_journal'))act('colors','挑選日記片段','daJournal');
         act('rest');break;
      case 'weekly':
         summary(T.shift(d,-6),'最近七天');
         block('未完事項',todo(d));
         if(enabled('later')&&enabled('h_journal')&&!Vault.locked('journal')){
            block('稍後讀',BluuLife.records('later').filter(x=>!x.book.seen&&T.validId(x.id)).map(x=>line('heart',x.value,x.book.group,'lifeItem:'+x.id)))
         }
         act('weekly');act('resume');act('lists');break
   }
   return a
 };
 const badge=(r,x)=>x.on?words([cycle(x),x.time]):'未開啟';
 const any=()=>on()&&entries.some(r=>conf(r.id).on);
 const current=(d=today(),t=nowHM())=>on()?entries.filter(r=>{
   const x=conf(r.id);return x.on&&isDay(r,x,d)&&x.time<=t
 }).sort((a,b)=>conf(b.id).time.localeCompare(conf(a.id).time)):[];
 const stamp=d=>{const x=DB.pref('spaceBriefSeen',{});return x?.day===d?x:{day:d}};
 const change=(name,value)=>['pref/'+name,{id:name,v:value}];
 const available=()=>!document.hidden&&!window.BluuShell?.covered;
 const schedule=(d=today())=>D.planned(d).filter(x=>x.remind);
 const pending=(d=today(),t=nowHM(),r=N.rules())=>{
   if(!available()||!DB.pref('inApp',true)||N.suppress('task',t,r))return [];
   const seen=stamp(d);
   return schedule(d).filter(x=>{const at=x.time||r.at;return t>=at&&seen['e_'+x.id]!==at})
 };
 // Integrated in the notification system's transaction, never an interval
 // per item. Respect private notification previews, mute and quiet windows.
 function collect(d,t,r,notify,logs,changes){
    if(!available())return;
    const seen=stamp(d),out={...seen};
    const deliver=(g,link,key,time)=>{
       if(seen[key]===time||N.suppress(g,t,r))return;
       const row={g,s:'stock',link,count:1};
       notify.push(row);logs.push(row);out[key]=time
    };
    for(const x of pending(d,t,r))deliver('task','dyView:'+x.id,'e_'+x.id,x.time||r.at);
    if(!S.privateView())for(const card of current(d,t)){
       const key='r_'+card.id,at=conf(card.id).time;
       if(seen[key]||N.suppress(card.g,t,r))continue;
       if(data(card.id,d).count>0)deliver(card.g,'daRun:'+card.id,key,at)
    }
    if(Object.keys(out).some(k=>seen[k]!==out[k]))changes.push(change('spaceBriefSeen',out))
 }
 const listRows=(view,g)=>{
   if(!['today','plans'].includes(view))return '';
   const r=N.rules(),d=today(),hidden=S.privateView();
   const rows=(!g||g==='task')?schedule(d):[];
   const cards=on()?entries.filter(x=>(!g||g===x.g)&&conf(x.id).on&&(view==='plans'||isDay(x,conf(x.id),d))):[];
   if(!rows.length&&!cards.length)return '';
   return h`<div class="lpList">${head2('生活安排')}
    ${rows.slice(0,14).map(x=>jump('dyView:'+x.id,app(x.kind).icon,hidden?'生活事項':x.n,x.time||r.at))}
    ${rows.length>14?option('agenda','其他安排'):''}
    ${cards.map(x=>jump('daRun:'+x.id,'time',hidden?'生活簡報':x.name,badge(x,conf(x.id))))}</div>`
 };
 function strip(){
   if(!any()||S.privateView())return '';
   const x=current().find(r=>data(r.id).count>0);
   return x?h`<button class="lpStrip" data-a="daRun:${x.id}">${ic('spark')}${x.name}${ic('right')}</button>`:''
 }

 const badgeView=(r,x)=>h`<span class="lpBadge" data-state="${x.on?'on':'off'}">${badge(r,x)}</span>`;
 ACTS.daRun=id=>{
   const r=rec(id);if(!r||!on())return toast('生活自動化已停用');
   const o={protected:true,title:r.name,counts:{},tools:()=>icoBtn('lpEdit:'+id,'tune','簡報時間'),body:()=>{
      const a=data(id),x=conf(id);
      return h`<section class="lpReport">
        <div class="lpCover">${img(r.pic)}<div>${badgeView(r,x)}<b>${r.desc}</b></div></div>
        ${S.privateView()?quiet('隱私模式已隱藏摘要'):!a.count?quiet('暫時沒有需要整理的內容'):''}
        ${a.blocks.map(({title,rows},i)=>{
           const cap=o.counts[i]||16;
           return h`<div class="lpBlock">${head2(title)}${rows.slice(0,cap).map(z=>jump(z.act,z.icon,z.n,z.hint))}
             ${rows.length>cap?btn('lpMore:'+i,'再看 16 項','s wide'):''}</div>`
        })}
        ${a.actions.length?h`<div class="lpTools">${a.actions}</div>`:''}
      </section>`
   }};
   Sheet.open(o)
 };
 ACTS.lpMore=i=>{const o=Sheet.top();if(o?.counts){o.counts[i]=(o.counts[i]||16)+16;Sheet.refresh()}};
 const snapshot=()=>entries.map(r=>({r,x:conf(r.id)}));
 const match=(id,x)=>JSON.stringify(x)===JSON.stringify(conf(id));
 const save=(v,edit)=>!DB.outdated()&&DB.commit([change('spaceBriefs',v)],edit);
 const status=(r,x,d,t,rules,seen)=>{
   if(!x.on)return '';
   if(S.privateView())return '簡報已暫停';
   if(!DB.pref('inApp',true))return '提醒已關閉';
   if(rules.mute.includes(r.g))return '分類已靜音';
   if(!isDay(r,x,d))return '今天未排定';
   if(seen['r_'+r.id])return '已提示';
   if(x.time>t)return N.inQuiet(x.time,rules)?'排在安靜時段':'稍後檢查';
   if(N.suppress(r.g,t,rules))return '目前靜音';
   return '有內容才提示'
 };
 const weekday=days=>h`<fieldset class="lpWeek">
    <legend>提醒日</legend>
    <div>${week.map(i=>h`<label><input type="checkbox" aria-label="星期${WD[i]}" value="${i}" name="lpDay"${K.attr('checked',days.includes(i))}><span>${WD[i]}</span></label>`)}</div>
    <nav>${['每天','平日','週末'].map((n,i)=>btn('lpDays:'+i,n,'s sm'))}</nav>
 </fieldset>`;
 ACTS.lpDays=key=>{
    const a=[week,week.slice(0,5),week.slice(5)][key];if(!a)return;
    for(const el of $$('#modal .lpWeek input'))el.checked=a.includes(+el.value)
 };
 ACTS.lpBatch=()=>{
    if(!on())return;
    const initial=snapshot(),rules=N.rules();
    form('簡報時間表',()=>h`<div class="lpBatch">
      ${initial.map(({r,x})=>h`<article>
       <label><input type="checkbox" name="on_${r.id}" value="1"${K.attr('checked',x.on)}>${img(r.pic)}
        <span><b>${r.name}</b><small>${cycle(x)}${rules.mute.includes(r.g)?' · 靜音':''}</small></span>
       </label>
       <input name="at_${r.id}" type="time" value="${x.time}" aria-label="${r.name}時間" required class="in">
      </article>`)}
     </div>${quiet('只在布嚕開啟時提醒')}`,v=>{
      let changed=0;
      assert(on(),'簡報已停用');
      const next={...selected()};
      for(const {r,x} of initial){
        const time=v['at_'+r.id],enable=!!v['on_'+r.id];
        if(enable===x.on&&time===x.time)continue;
        assert(match(r.id,x),'時間表已變更，請重新確認');
        assert(T.time(time),'請確認'+r.name+'時間');
        next[r.id]={...x,on:enable,time};
        changed++
      }
      if(!changed){Sheet.close();return}
      assert(save(next,{title:'調整簡報時間表',toast:'已更新 '+changed+' 項簡報'}),'設定未儲存');
      Sheet.close();UI.render()
    },{button:'儲存時間表',protected:true})
 };
 ACTS.lpEdit=id=>{
   const r=rec(id);if(!r||!on())return;
   const x=conf(id);
   form(r.name,()=>h`<div class="lpCover">${img(r.pic)}<div><b>${r.desc}</b></div></div>
      ${check('on','開啟這項簡報',x.on)}
      ${group(input('time','顯示時間',x.time,'time',{req:true}),id==='weekly'?select('week','每週哪一天',week.map(n=>[n,'星期'+WD[n]]),x.week):'')}
      ${id==='weekly'?'':weekday(x.days)}
      ${quiet('只在布嚕開啟時提醒')}
      ${quiet('有新內容才提示，每天至多一次')}
      ${!DB.pref('inApp',true)?jump('ntPrefs','bell','生活提醒已關閉','前往通知設定'):''}
      ${!N.rules().mute.includes(r.g)?'':quiet('這個分類已靜音')}
      ${S.privateView()?quiet('隱私模式已暫停簡報'):''}
      ${row(btn('daRun:'+id,'預覽內容','s sm','eye'),btn('ntPrefs','通知設定','g sm','tune'))}`,(v,f)=>{
        assert(T.time(v.time)&&on(),'請重新開啟簡報');
        assert(match(id,x),'設定已變更，請重新確認');
        const days=id==='weekly'?[Number(v.week)]:new FormData(f).getAll('lpDay').map(Number);
        assert(days.length&&days.every(i=>week.includes(i)),'請至少選一天');
        const settings={...selected(),[id]:{on:!!v.on,time:v.time,days,week:id==='weekly'?+v.week:0}};
        assert(save(settings),'設定未儲存');
        Sheet.close();UI.render();if(Sheet.top())Sheet.refresh();
        toast(v.on?'已開啟'+r.name:'已關閉'+r.name)
      },{button:'儲存設定',protected:true})
 };
 ACTS.lpOff=()=>ask2('暫停生活簡報？','原有提醒與資料會保留','暫停',()=>{
   const settings=Object.fromEntries(entries.map(r=>[r.id,{...conf(r.id),on:false}]));
   if(!save(settings,{title:'暫停生活簡報',toast:'已暫停簡報'}))return toast('未能儲存設定');
   Sheet.closeAll(true);UI.render()
 });
 let visit=-1,filter=0;
 const content=()=>{
   if(visit!==UI.visit){visit=UI.visit;filter=0}
   const d=today(),t=nowHM(),rules=N.rules(),seen=stamp(d);
   const rows=snapshot(),active=rows.filter(v=>v.x.on).sort((a,b)=>a.x.time.localeCompare(b.x.time));
   const planned=active.filter(({r,x})=>isDay(r,x,d)),n=active.length;
   const viewed=[rows,active,planned][filter];
   const msg=S.privateView()?'隱私模式已暫停簡報':!DB.pref('inApp',true)?'生活提醒已關閉':
      N.rest()?'休息模式中':N.inQuiet(t,rules)?'安靜時段至 '+rules.to:'布嚕開啟時才檢查';
   return h`<div class="lpBoard">
     <div class="lpWelcome">
      <div><b>${n?'今天排了 '+planned.length+' 項簡報':'選擇生活簡報'}</b><small>${msg}</small>
        ${btn('lpBatch','編輯時間表','s sm','time')}</div>${img('dy_rules')}
     </div>
     <div class="lpPlan">
       <div class="lpSwitch" role="group" aria-label="篩選簡報">${['全部','已開啟','今天'].map((label,i)=>h`<button data-a="lpList:${i}" aria-pressed="${i===filter}">${label}<span>${[rows.length,n,planned.length][i]}</span></button>`)}</div>
       <div class="lpGrid">${viewed.map(({r,x})=>h`<article>
        <button class="lpView" data-a="daRun:${r.id}" aria-label="${'預覽'+r.name}">${img(r.pic)}
         <span><b>${r.name}</b><small>${x.on?status(r,x,d,t,rules,seen):r.desc}</small></span>
        </button>
        <button class="lpOpen" data-a="lpEdit:${r.id}" aria-label="${r.name}設定，${badge(r,x)}" data-on="${x.on}">
          ${x.on?h`<span class="lpTime"><b>${x.time}</b><small>${cycle(x)}</small></span>`:h`<span>未開啟</span>`}${ic('tune')}
        </button>
       </article>`)}</div>
       ${viewed.length?'':h`<div class="lpNo">${img('dy_morning')}<b>${filter===2?'今天沒有簡報':'尚未開啟簡報'}</b>${btn('lpList:0','查看全部','s sm','layers')}</div>`}
     </div>
     <div class="lpFooter">${jump('ntPrefs','bell','通知與安靜時段')}${option('flows','條件式建議')}${option('historyAI','操作歷史')}
       ${n?btn('lpOff','暫停全部簡報','s sm'):''}
     </div></div>`
 };
 ACTS.lpList=k=>{
    if(UI.tab!=='rules'||!on()||!['0','1','2'].includes(String(k)))return;
    filter=Number(k);UI.render()
 };
 PAGES.rules=()=>on()?D.shell('autoLife',content(),{en:'AUTOMATION',add:false,tools:icoBtn('reminders','bell','通知中心')}):
    h`${back('bk:apps','應用')}${K.empty('tune','生活自動化已停用','可在應用中心重新開啟','dsManage','管理應用')}`;
 const init=()=>{
   const refresh=()=>{if(available()&&!DB.outdated())N.tick()};
   document.addEventListener('visibilitychange',refresh);
   addEventListener('bluu:visible',refresh)
 };
 return {init,on,entries,conf,data,schedule,pending,strip,collect,current,listRows}
})();
