'use strict';
/* Bluu. × 芝芝 · Identical profile, same device. Never write a health record
   from an animation, a calendar entry or a kitchen shortcut. */
const BluuChizu=window.BluuChizu=(()=>{
 const K=BluuKit, home='https://watermelon0307.github.io/os/Bluu.html#chizu';
 const hosted=/^https?:$/.test(location.protocol)&&/\/bluu\/(index\.html)?$/.test(location.pathname)&&!!window.YWIdn?.isCurrent?.();
 const target=hosted?new URL('../chizu/bluu-share.html',location.href):null;
 const links={hub:['芝芝',''],tasks:['待辦','#/tasks?view=all&as=list'],calendar:['日程','#/calendar'],ledger:['收支','#/ledger'],eat:['吃什麼','#/eat'],kitchen:['小廚房','#/kitchen'],health:['健康','#/health']};
 const ways={
  shop:['採買清單','未買的食材和數量','待辦','pantryBag','tasks','go:kitchen:shop'],
  menu:['每日餐單','選一道菜存進想吃的清單','吃什麼','pot','eat','go:kitchen:plan'],
  ledger:['伙食帳本','已登記的伙食支出','收支','wallet','ledger','go:kitchen:ledger'],
  visit:['回診與預約','個人行程，只帶日期和時間','日程','cal','calendar','go:dossier'],
  fees:['醫療支出','只帶日期、金額與幣別','收支','safePin','ledger','go:dossier'],
  travel:['旅行行程','選擇日期和景點','日程','suitcase','calendar','go:travel'],
  budget:['旅行帳本','本人的實際支出，保留原幣','收支','globe','ledger','go:travel']
 };
 const medical=id=>id==='visit'||id==='fees';
 const fresh=()=>hosted&&window.YWIdn?.isCurrent?.()&&!DB.invalid&&!DB.stale&&!DB.unavailable&&!DB.full&&!DB.outdated();
 let active=null;
 function launch(id='hub'){
  if(!Object.hasOwn(links,id))return;
  if(!hosted){window.open(home,'_blank','noopener,noreferrer');return}
  const hash=links[id][1];
  DB.saveNow();
  if(!fresh()){toast('請先檢查布嚕的儲存狀態。');return}
  try{
    if(parent!==window&&parent.location.pathname===new URL('../os/Bluu.html',location.href).pathname&&parent.WOS?.go){
     parent.WOS.go(new URL('../os/Chizu.html'+hash,location.href).href);return;
    }
  }catch{/* standalone tab */}
  location.assign(new URL('../os/Chizu.html'+hash,location.href));
 }
 ACTS.czOpen=launch;
 function homeRow(){
  if(!hosted)return '';
  return h`<button class="czShortcut" data-a="go:chizu"><img src="../os/chizu/peek.webp" alt=""><span><b>芝芝連動</b><small>待辦、餐單、收支與日程</small></span>${ic('right')}</button>`
 }
 function action(id){
  return hosted&&Object.hasOwn(ways,id)?h`<button class="czTiny" data-a="czChoose:${id}"><img src="../os/chizu/peek.webp" alt="">加入芝芝${ways[id][2]}${ic('right')}</button>`:''
 }
 function page(){
  return h`<div class="bluuPair">
   ${back('bk:me','我的')}
   <div class="czHeading"><div><small>BLUU. × CHIZU</small><h1>芝芝連動</h1></div>
    ${hosted?h`<button class="czGold" data-a="czOpen:hub">開啟芝芝${ic('right')}</button>`:''}
   </div>
   <section class="czSupper"><div><b>同一個小廚房</b>
     <p>${hosted?'冰箱、食材、食譜與餐單，從兩邊開啟都用這份。':'請在餘溫裡開啟 Bluu.，使用同一個身分的芝芝與小廚房。'}</p>
     ${hosted?h`<button data-a="czReceive">從芝芝挑一道菜${ic('right')}</button>`:K.link(home,'前往餘溫的 Bluu.')}
   </div><div class="czPairArt" aria-hidden="true">${img('s_wave')}${hosted?h`<img src="../os/chizu/peek.webp" alt="">`:''}</div></section>
   ${!hosted?K.quiet('這份獨立版的本機資料與餘溫分開。開啟連結不會傳送任何紀錄。'):h`
   <div class="czJump">${['tasks','calendar','ledger','eat'].map((key,i)=>h`<button data-a="czOpen:${key}">${ic(['list','cal','wallet','pot'][i])}${links[key][0]}</button>`)}</div>
   <h2>交給芝芝</h2><p class="note">選好項目，預覽後再確認。只複製一次，兩邊未來的修改互不影響。</p>
   <div class="czWays">${Object.entries(ways).map(([k,[name,note,tool,icon]])=>h`<button data-a="czChoose:${k}"><i>${ic(icon)}</i><span><b>${name}</b><small>${note}</small></span><em>${tool}${ic('right')}</em></button>`)}</div>
   ${K.quiet('只在這部裝置的同一個餘溫身分連動。私人照片、藥品、病歷、密碼、收據及備註都不會交給芝芝。','safePin')}`}
  </div>`
 }
 PAGES.chizu=page;
 const live=t=>DB.all(t).filter(x=>!DB.isDemo(t,x.id));
 const safe=v=>String(v??'').replace(/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/g,' ').trim().slice(0,120);
 const fmt=(cur,amt)=>cur+' '+Number(amt).toLocaleString('zh-TW',{maximumFractionDigits:2});
 const zone=()=>Intl.DateTimeFormat('en').resolvedOptions().timeZone;
 const validDate=d=>typeof d==='string'&&BluuTravel.date(d);
 const validTime=t=>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t);
 const pick=(a,b)=>String(b.data.date||'').localeCompare(a.data.date||'');
 function options(id){
  const result=[];
  function add(key,caption,details,data){
   if(!data.title||!safe(data.title))return;
   result.push({key:id+'/'+key,caption:safe(caption),details,data:{...data,title:safe(data.title)}})
  }
  function expense(x,key,title,category,amount,currency){
   if(!validDate(x.d)||!(Number(amount)>0)||!Number.isFinite(Number(amount))||!/^[A-Z]{3}$/.test(currency))return;
   add(key,title,x.d+' · '+fmt(currency,amount),{kind:'expense',title,amount:Number(amount),currency,category,date:x.d})
  }
  function event(x,key,title,caption,minutes,tz=zone()){
   if(!validDate(x.d)||!validTime(x.t))return;
   minutes=Number.isInteger(+minutes)&&+minutes>0&&+minutes<=1440?+minutes:30;
   add(key,caption,x.d+' · '+x.t+' · '+tz+' · '+minutes+' 分鐘',{kind:'event',title,date:x.d,time:x.t,minutes,zone:tz})
  }
  if(id==='shop')for(const x of live('shop')){
    if(!x.done&&safe(x.n)){
      const qty=x.q>0?nq(+x.q,x.u):'';
      add(x.id,x.n,qty||'未採買',{kind:'task',title:'採買 '+x.n+(qty?' · '+qty:'')})
    }
  }
  if(id==='menu')for(const x of live('plan')){
    if(!validDate(x.id))continue;
    for(const [k,name]of SLOT)if(k!=='k'&&typeof x[k]==='string'&&x[k].trim())
     add(x.id+'/'+k+'/'+x[k],x[k],x.id+' · '+name,{kind:'dish',title:x[k],meal:name});
  }
  if(id==='ledger')for(const x of live('ledger'))expense(x,x.id,x.n||x.c||'伙食支出','food',x.a,'TWD');
  if(medical(id)&&!Vault.locked('visit'))for(const x of Health.records('visit')){
    if(DB.isDemo('care',x.id))continue;
    if(id==='visit'&&!['已取消','已結束'].includes(x.status)){
      const appt=x.tag==='預約',d=appt?x.d:x.due;
      if(validDate(d)&&d>=today())event({d,t:appt?x.t:'09:00'},x.id+'/'+d,'個人行程',appt?'就醫預約':'回診日期 · 暫定時間',30)
    }
    if(id==='fees'&&BluuDossier.billed(x))expense(x,x.id,'醫療支出','health',x.amount,x.cur||'TWD');
  }
  if(id==='travel'||id==='budget')for(const p of BluuTravel.list()){
   if(DB.isDemo('journey',p.id)||p.archived)continue;
   if(id==='travel')for(const x of p.stops){
    const ticket=x.file?p.files.find(f=>f.id===x.file):null;
    if(x.cancelled||['已取消','取消','已退款'].includes(x.status)||['已取消','取消','已退款'].includes(ticket?.status))continue;
    const city=x.city?p.cities.find(c=>c.name===x.city):BluuTravel.cityAt(p,x.d);
    const tz=ticket?.fromZone||city?.zone;
    if(tz)event(x,p.id+'/'+x.id,x.n,x.n,x.dur,tz);
   }
   if(id==='budget')for(const x of p.ledger)if(x.mode==='expense'&&(!x.by||x.by===p.members[0]?.id))
    expense(x,p.id+'/'+x.id,x.n||'旅行支出','trip',x.raw,x.currency)
  }
  if(id==='visit'||id==='travel')result.sort((a,b)=>(a.data.date+a.data.time).localeCompare(b.data.date+b.data.time));
  else if(id==='menu')result.sort((a,b)=>b.details.slice(0,10).localeCompare(a.details.slice(0,10)));
  else if(id!=='shop')result.sort(pick);
  return result;
 }
 async function packet(x){
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('bluu-local-v1/'+x.key));
  const key=Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
  return {...x.data,key};
 }
 function choose(id){
  if(!hosted||!Object.hasOwn(ways,id))return;
  if(!fresh()){toast('請先檢查帳號與本機儲存。');return}
  const [source,,tool,,,go]=ways[id],list=options(id);
  if(!list.length){
    Sheet.open({title:source,protected:medical(id),body:()=>K.empty(ways[id][3],'沒有可加入的項目',
      ({shop:'清單中還沒有尚未採買的食材。',visit:'顯示今天起的預約和回診，已結束或取消的不會列出。',fees:'只列入已登記的支出。保險、理賠及待核對收據不列入。',budget:'只列未封存旅行中本人支付的支出，不包含預算、退款與還款。',travel:'只列未封存、已填時間與城市時區的有效行程。',menu:'先在本週餐單中安排一道菜。',ledger:'先新增已發生的伙食支出。'})[id],go,'前往'+source)});
    return
  }
  const notes={shop:'只傳送食材名稱及數量，不會自動勾選。',visit:'只會以「個人行程」加入芝芝。請在下方核對時間，回診日期預填 09:00。',fees:'每筆以「醫療支出」加入，沒有醫院、姓名、收據或病情。',travel:'依票券或目的地時區換算。沒有時間、時區或已取消的項目不會列出。',budget:'只列本人的實際支出，不包含預算、退款與還款。',menu:'把菜名和餐別加入想吃的清單，不會登記已用餐。',ledger:'將項目、日期、台幣金額列為餐飲支出，不附收據或付款人。'};
  K.form(source+' → '+tool,()=>h`${K.quiet(notes[id])}
   ${list.length>5?K.input('filter','搜尋項目','','search',{maxlength:120}):''}
   <div class="czPicks">${list.map((row,i)=>h`<div>
    <label><input type="checkbox" name="item" value="${i}"><span><b>${row.caption}</b><small>${row.details}</small></span></label>
    ${id==='visit'?h`<div class="czEdit">${K.input('at'+i,'開始時間',row.data.time,'time')}${K.input('mins'+i,'分鐘',30,'number',{min:1,max:1440})}</div>`:''}
   </div>`)}</div><p class="note czN" aria-live="polite">尚未選擇</p>`,
   async(v,f,o)=>{
    const chosen=[...f.querySelectorAll('[name="item"]:checked')].map(a=>list[+a.value]);
    if(!chosen.length||chosen.length>100)throw Error('請選擇 1 到 100 筆。');
    if(!fresh())throw Error('本機資料有變更，請重開連動。');
    const intact=()=>{const map=new Map(options(id).map(x=>[x.key,x.data]));return chosen.every(x=>JSON.stringify(map.get(x.key))===JSON.stringify(x.data))};
    if(!intact())throw Error('資料已變更，請重新選擇。');
    const entries=await Promise.all(chosen.map(x=>packet(x)));
    if(id==='visit')chosen.forEach((x,i)=>{
     const n=list.indexOf(x),t=v['at'+n],m=+v['mins'+n];
     if(!validTime(t)||!(Number.isInteger(m)&&m>0&&m<=1440))throw Error('請核對時間和分鐘數。');
     entries[i].time=t;entries[i].minutes=m;
    });
    for(const row of entries)if(row.kind==='event'&&BluuJournal.instant(row.date,row.time,row.zone)==null)
      throw Error('這個當地時刻不存在或有夏令時間歧義，請先核對。');
    if(!o.closed&&Sheet.top()===o)review('send',entries,id,intact)
   },{button:'預覽要加入的項目',protected:true,icon:'right',after(f){
     f.oninput=()=>{
       const word=f.elements.namedItem('filter')?.value.toLowerCase().trim();
       let count=0;
       for(const box of f.querySelectorAll('.czPicks>div')){
        const checked=box.querySelector('input').checked;if(checked)count++;
        box.hidden=!!word&&!checked&&!box.textContent.toLowerCase().includes(word);
       }
       $('.czN',f).textContent='已選擇 '+count+' 筆'
     }
   }});
 }
 ACTS.czChoose=id=>medical(id)?BluuCare.guard('visit',()=>choose(id)):choose(id);
 ACTS.czReceive=()=>{if(hosted)review('choose',[],'menu',()=>true)};

 function valid(frame){
  return !!(active&&frame===active.frame&&frame.isConnected&&Sheet.top()===active.owner&&!window.BluuShell?.covered&&
   !document.hidden&&fresh()&&active.intact());
 }
 function review(mode,entries,id,intact){
   if(!fresh()){toast('請先檢查資料或重新開啟布嚕。');return}
   let timer,port;
   function clear(){
    clearTimeout(timer);port?.close();
    if(active?.owner===owner)active=null;
   }
   const owner={
    title:mode==='choose'?'帶回餐單':'確認連動',protected:true,
    body:()=>h`<div class="czPanel"><p role="status">正在開啟芝芝…</p><iframe title="芝芝連動預覽" referrerpolicy="no-referrer"></iframe></div>`,
    onClose:clear,
    after(box){
      clear();
      const frame=$('.czPanel iframe',box),notice=$('.czPanel p',box);
      active={owner,frame,intact};
      function fail(){
        notice.textContent='這次無法開啟芝芝。請確認在相同的餘溫身分，並檢查網路後再試。';notice.hidden=false;frame.hidden=true
      }
      timer=setTimeout(fail,18000);
      frame.onload=()=>{
        if(!valid(frame))return fail();
        try{
         if(frame.contentWindow.location.href!==target.href)return fail();
         const link=new MessageChannel();
         port=link.port1;
         port.onmessage=ev=>{
           const {result,total,name,skipped}=ev.data||{};
           if(active?.owner!==owner||frame!==active.frame)return;
           if(result==='cancel'){Sheet.close();return}
           if(result==='ready'){clearTimeout(timer);notice.hidden=true;frame.hidden=false;return}
           if(result==='dish'&&mode==='choose'&&valid(frame)&&typeof name==='string'&&safe(name)===name&&name){
            Sheet.close();plan(name);return
           }
           if(result==='saved'&&mode==='send'&&Number.isInteger(total)&&total>=0&&total<=entries.length){
             Sheet.closeAll(true);
             const [,,n,,,]=ways[id],to=ways[id][4];
             Sheet.open({title:'芝芝連動',protected:true,body:()=>h`<div class="czSuccess">
              <img src="../os/chizu/peek.webp" alt="">
              <h2>${total?'已加入芝芝'+n+' '+total+' 筆':'芝芝已有這些項目'}</h2>
              <p>${skipped?'保留 '+skipped+' 筆原有項目。':''}兩邊的資料可以各自編輯。</p>
             </div>`,foot:()=>h`${btn('close','完成','s')}${btn('czOpen:'+to,'查看芝芝'+n,'','right')}`});
           }
         };
         frame.contentWindow.postMessage({type:'bluu-local-v1',mode,rows:entries},target.origin,[link.port2]);
        }catch{fail()}
      };
      frame.src=target.href;
    }
   };
   Sheet.open(owner)
 }
 function plan(name){
  K.form('加到布嚕餐單',()=>h`<h2>${name}</h2>
   ${K.group(K.input('day','日期',today(),'date',{req:true}),K.select('meal','餐別',SLOT.filter(x=>x[0]!=='k').map(([id,n])=>[id,n]),'d'))}
   ${K.quiet('只新增餐單，不會登記為已用餐或扣除庫存。請另行核對食材及過敏原。')}`,
   async(v,f,o)=>{
    if(!fresh()||!validDate(v.day)||!TBL.some(([k])=>v.meal===k))throw Error('請核對日期與餐別。');
    const prior=DB.get('plan',v.day),before=prior?.[v.meal];
    if(before===name)throw Error('這格餐單已經有這道菜了。');
    function save(){
      if(o.closed||!fresh()||DB.get('plan',v.day)!==prior){toast('餐單已變動，請重新檢查。');return}
      const rec='plan/'+v.day,snapshot=DB.m[rec];
      const preserve=DB.isDemo('plan',v.day)?{}:prior;
      DB.put('plan',v.day,{...preserve,[v.meal]:name});DB.saveNow();
      if(DB.full||DB.unavailable||DB.stale){
        if(snapshot)DB.m[rec]=snapshot;else delete DB.m[rec];DB.dirty.delete(rec);
        toast('沒有儲存成功，請檢查可用空間。');return
      }
      Sheet.closeAll(true);Pn.w=monday(v.day);UI.go('kitchen','plan');toast('已放進餐單')
    }
    if(before)ask2('替換這一餐？',v.day+' · 原本是「'+before+'」，改成「'+name+'」？','替換',save);
    else save()
   },{button:'加入餐單',protected:true,icon:'cal'})
 }
 return {hosted,valid,homeRow,action,options}
})();
