'use strict';
/* A human confirms each item. A saved room check is historical, never
   proof of a device's current state. No command is sent to any appliance. */
const BluuLiving=window.BluuLiving=(()=>{
 const D=BluuDay,A=BluuApps,K=BluuKit,T=BluuTravel,S=BluuSpace;
 const {area,input,check,quiet,select,row,group}=K;
 const {get,words,text,enabled,assert,history}=D;
 const categories=['離家','回家','早晨','睡前','自訂'];
 const seeds=[['離家檢查','out','確認門窗\n帶好鑰匙'],['剛到家','plant','收好鞋子與隨身物品\n整理信件'],['早安小屋','morning','整理床鋪\n查看今天的行程'],['睡前整理','night','收好桌上的小物\n準備明天的衣物'],['自訂情境','box','']];
 const on=()=>enabled('appliances')&&!S.privateView();
 const ref=x=>x?.kind==='appliances'?x:null;
 const photo=x=>img('dy_'+seeds[Math.max(0,categories.indexOf(x.category))][1]);
 const scene=id=>on()&&get(id)?.kind==='scenes'?get(id):null;
 const sensors=()=>enabled('h_environment')&&!S.privateView();
 const last=x=>history(x,'round')[0];
 const caption=x=>{const e=last(x);return words([x.category,e?D.dayName(e.d)+' '+e.time:'還沒有檢查紀錄',e?.label])};
 const groupByPlace=(items,keep=()=>true)=>{
    const groups=new Map();
    for(const x of items.filter(keep).sort((a,b)=>(a.place||'').localeCompare(b.place||'','zh-Hant')||a.n.localeCompare(b.n,'zh-Hant'))){
        const where=x.place||'未分區';
        if(!groups.has(where))groups.set(where,[]);groups.get(where).push(x)
    }
    return [...groups]
 };
 const optionList=x=>{
    const all=D.all('appliances'),items=groupByPlace(all);
    const pick=new Set(x.devices||[]);
    return h`${items.length?h`<div class="lhDevices">
      <input type="search" class="in" data-i="scSearch" placeholder="篩選房間或家電" aria-label="篩選房間或家電">
      <div class="lhPlaces">${items.map(([place,a])=>h`<section><b>${place}</b>${a.map(e=>check('deviceIds',e.n,pick.has(e.id),e.id))}</section>`)}</div>
    </div>`:quiet('可先填步驟，再來選家電')}
    ${[...pick].some(id=>!ref(get(id)))?quiet('儲存時會移除失效的家電連結'):''}`
 };
 ACTS.scSearch=v=>{
    const term=BluuFind.terms(v);
    for(const g of $$('#modal .lhPlaces section')){
      let visible=0;
      for(const c of $$('label',g)){
         const x=ref(get($('input',c)?.value));
         c.hidden=!(x&&BluuFind.match({title:x.n,detail:words([x.place,x.species])},term));
         if(!c.hidden)visible++
      }
      g.hidden=!visible
    }
 };
 const list=x=>[...x.devices.map(id=>{
    const v=ref(get(id));
    return {id,n:v?.n||'家電已移除',where:v?.place||'',skip:!v,photo:v?D.art(v):''}
 }),...x.steps.map((n,i)=>({id:'step'+i,n}))];
 D.define('scenes',{app:'appliances',route:'scenes',title:'居家情境',name:'情境名稱',example:'例　上學前',date:false,art:photo,
    first:x=>h`${select('category','使用時機',categories,x.category)}
       ${area('steps','確認清單',x.steps?.join('\n'),'每行一項',2400,3)}`,
    body:x=>h`<b>需要查看的家電</b>${optionList(x)}${quiet('手動核對，不會控制設備')}`,
    read:(v,f)=>{
       assert(on(),'請先開啟家電與生活摘要');
       const steps=D.lines(v.steps,41),devices=new FormData(f).getAll('deviceIds');
       assert(steps.length+devices.length,'至少選一件家電或填一個步驟');
       assert(steps.length+devices.length<=40&&devices.every(id=>ref(get(id))),'請核對清單，最多 40 項');
       return {steps,devices,category:v.category}
    },
    valid:x=>categories.includes(x.category)&&Array.isArray(x.steps)&&Array.isArray(x.devices)&&
      x.devices.length+x.steps.length>0&&x.devices.length+x.steps.length<=40&&x.steps.every(s=>!!text(s)&&s.length<=180)&&
      x.devices.every(T.validId)&&new Set(x.devices).size===x.devices.length,
    caption,
    details:x=>[['時機',x.category],['手動檢查',x.steps.join('、')],['家電',x.devices.map(id=>ref(get(id))?.n||'已移除').join('、')]],
    foot:x=>on()?btn('scRun:'+x.id,'開始檢查','wide','check'):btn('close','完成','wide')
 });
 const shortcuts=(category='離家')=>{
    if(!on())return '';
    const list=D.all('scenes').filter(x=>x.category===category).sort((a,b)=>b.updated-a.updated);
    if(!list.length)return '';
    return jump(list.length===1?'scRun:'+list[0].id:'go:days:scenes','home',list.length===1?list[0].n:'居家情境',category+'前逐項檢查')
 };
 function dashboard(){
    const a=D.all('scenes'),items=D.all('appliances');
    return h`${head2('我的情境','scNew:4','自訂')}
       <div class="lhScene">${a.map(x=>{
          const e=last(x);return h`<article><button data-a="scRun:${x.id}">${photo(x)}<span>${x.category}</span>
          <b>${x.n}</b><small>${e?D.dayName(e.d)+' '+e.time+' · '+e.label:'開始檢查'}</small></button>
           ${icoBtn('dyView:'+x.id,'time','查看歷程與編輯')}</article>`
       })}</div>
       ${!a.length?quiet('挑選一個範本，再加入家電'):''}
       <div class="lhSeeds">${seeds.slice(0,4).map(([n,p],i)=>h`<button data-a="scNew:${i}">${img('dy_'+p)}${categories[i]}</button>`)}</div>
       ${head2('房間與設備','dyNew:appliances','新增家電')}
       ${sensors()?jump('scSensor','leaf','室內溫濕度','手動記錄或讀取藍牙感測器'):''}
       ${items.length?groupByPlace(items).map(([n,arr])=>h`<details class="lhRoom"><summary>${n} · ${arr.length}</summary>
          <div class="dyStack">${arr.map(x=>D.item(x,'',x.species))}</div></details>`):
          quiet('用家電的擺放位置自動分區')}
       ${quiet('只保留手動檢查的時間與結果')}`
 }
 D.page('scenes',()=>D.shell('scenes',on()?dashboard():quiet('已隱藏生活摘要'),
    {en:'HOME',title:'智慧家庭',add:false,from:'家電管理',back:'go:days:appliances'}));
 ACTS.scNew=i=>{
    if(!on()||!seeds[i])return;
    const [n,,s]=seeds[i];
    D.edit('scenes','',{category:categories[i],n:+i===4?'':n,steps:D.lines(s)},{show:true})
 };
 const active=()=>Sheet.top()?.round?Sheet.top():null;
 const fresh=o=>o&&scene(o.round.id)===o.round&&o.version===DB.version('lifeEntry')&&o.d===today()&&!DB.outdated();
 ACTS.scRun=id=>{
    const x=scene(id);if(!x)return;
    const o={round:x,d:today(),version:DB.version('lifeEntry'),title:x.n,protected:true,picked:new Set(),items:list(x),
       body:()=>fresh(o)?h`<div class="dyDetails">
          <div class="dySummary">${photo(x)}<div><b>${x.category} · 手動檢查</b>
          <small>${o.d} · 每次重新核對</small>${x.note?h`<small>${x.note}</small>`:''}</div></div>
          <div class="outChoices">${o.items.map((v,i)=>h`<button data-a="scPick:${i}" aria-pressed="${o.picked.has(i)}"${K.attr('disabled',!!v.skip)}>
            <span class="outMark">${ic('check')}</span><span>${v.n}${v.where?h`<small>${v.where}</small>`:''}</span></button>`)}</div>
          ${o.items.some(a=>a.skip)?quiet('有家電已移除，請編輯情境'):''}
          ${quiet('只記錄本次檢查，不會遙控設備')}
          ${btn('dyView:'+x.id,'查看歷程與編輯','g wide','time')}
       </div>`:quiet('紀錄已更新，請重新檢查'),
       foot:()=>h`${btn('close','返回','s fit')}${fresh(o)?btn('scSave','記下 '+o.picked.size+' / '+o.items.length+' 項','wide','check'):''}`
    };
    Sheet.open(o)
 };
 ACTS.scPick=i=>{
    const o=active();if(!fresh(o)||!o.items[i]||o.items[i].skip)return;
    if(o.picked.has(+i))o.picked.delete(+i);else o.picked.add(+i);
    const y=$('#modal .body')?.scrollTop||0;Sheet.refresh();if($('#modal .body'))$('#modal .body').scrollTop=y
 };
 ACTS.scSave=()=>{
    const o=active();if(!fresh(o))return toast('資料有變更，請重新開啟');
    if(!o.picked.size)return toast('請確認已檢查的項目');
    const save=()=>{
       if(!fresh(o)||active()!==o)return toast('資料有變更，請重新開啟');
       const label='已檢查 '+o.picked.size+' / '+o.items.length+' 項';
       const note=o.items.map((it,i)=>words([o.picked.has(i)?'✓':'—',it.where,it.n],' ')).join('\n');
       try{
          D.record(o.round,{},{title:'記下居家檢查',event:D.event(o.round,'round',label,{note:note.slice(0,5000)}),toast:label});
          Sheet.close();D.update()
       }catch(e){toast(e.message)}
    };
    if(o.picked.size===o.items.length)return save();
    ask2('只記下已檢查的項目？','未勾選的項目會標為未確認','記下',save)
 };


 // Standard GATT Environmental Sensing service, one measurement on demand.
 // Only two characteristics are read. No persistent device identifier.
 const service=0x181a;
 const metrics=[['temp',0x2a6e],['rh',0x2a6f]];
 function number(k,v){
    if(!v||v.byteLength!==2||!metrics.some(([m])=>m===k))return null;
    const n=(k==='temp'?v.getInt16(0,true):v.getUint16(0,true))/100;
    const [,,min,max]=BluuAir.metrics[k];return n>=min&&n<=max?n:null
 }
 const supported=()=>{
    try{
       const policy=document.permissionsPolicy||document.featurePolicy;
       return !!(window.isSecureContext&&navigator.bluetooth?.requestDevice&&(!policy?.allowsFeature||policy.allowsFeature('bluetooth')))
    }catch{return false}
 };
 const stop=o=>{o.ended=true;clearTimeout(o.limit);
    try{if(o.gatt?.connected&&o.own)o.gatt.disconnect()}catch{}
 };
 const valid=o=>o?.sensor&&!o.ended&&Sheet.top()===o&&sensors()&&!document.hidden&&!window.BluuShell?.covered;
 const draft=o=>{
    if(!sensors())return;
    const value=o.reading?{...o.reading,envSource:'儀器讀值',device:'藍牙溫濕度計'}:{};
    Sheet.close();BluuAir.edit('',{tag:'室內',value:o.room,...value})
 };
 ACTS.scSensor=id=>{
    if(!sensors())return toast('請先開啟環境日誌與摘要');
    if(Vault.locked('environment'))return ACTS.pass('open','environment',()=>ACTS.scSensor(id));
    const room=on()?ref(get(id))?.place||'':'';
    const o={sensor:true,title:'室內溫濕度',protected:true,room,ready:supported(),reading:null,
      onClose:()=>stop(o),
      body:()=>{
        const r=o.reading;
        if(!sensors()||Vault.locked('environment'))return quiet('環境日誌已隱藏');
        return h`<div class="dyDetails">
          <div class="dySummary">${img('dy_morning')}<div><b>${room||'我的房間'}</b>
            <small>${r?words([r.d,r.t]):'室內觀察 · 單次讀取'}</small></div></div>
          ${r?h`${D.fields([['溫度',r.temp!=null?r.temp+' °C':'無讀值'],['相對濕度',r.rh!=null?r.rh+' %':'無讀值']])}
            ${quiet('核對後再加入環境日誌')}`:
            o.ready?h`${quiet('適用藍牙環境感測服務')}
              ${quiet('只讀溫濕度，不記裝置名稱')}
              ${quiet('請選自己的感測器')}`:quiet('這個環境無法用藍牙，可手動輸入')}
          <div class="bkQuiet" role="status" id="scStatus" hidden></div>
          ${o.ready?btn('scRead',r?'重新讀取':'選擇藍牙感測器','s wide','leaf'):''}
          ${r?btn('scDraft','核對讀值','wide','check'):''}
          ${btn('scManual','手動記錄',r?'g wide':'wide','plus')}
        </div>`
      }
    };
    Sheet.open(o)
 };
 ACTS.scManual=()=>{const o=Sheet.top();if(valid(o)){o.reading=null;draft(o)}};
 ACTS.scDraft=()=>{const o=Sheet.top();if(valid(o)&&o.reading)draft(o)};
 ACTS.scRead=async el=>{
    const o=Sheet.top();
    if(!valid(o)||!o.ready||o.busy||Vault.locked('environment'))return;
    const status=$('#scStatus');
    const show=str=>{if(status&&valid(o)){status.textContent=str;status.hidden=false}};
    const run=Symbol();o.request=run;o.busy=true;el.disabled=true;
    const current=()=>valid(o)&&o.request===run&&!Vault.locked('environment');
    const disconnect=(server,ours)=>{try{if(ours&&server?.connected)server.disconnect()}catch{}};
    let server,ours;
    try{
       show('請從系統選擇感測器');
       const device=await navigator.bluetooth.requestDevice({filters:[{services:[service]}]});
       if(!current())return;
       server=device.gatt;
       if(!server)throw Error('gatt');
       o.gatt=server;o.own=ours=!server.connected;
       show('正在讀取溫濕度…');
       o.limit=setTimeout(()=>{
          if(!current())return;
          o.request=null;o.busy=false;el.disabled=false;
          disconnect(server,ours);show('連線逾時，請重新選擇')
       },16000);
       if(ours)await server.connect();
       if(!current())return;
       const s=await server.getPrimaryService(service);
       const values={};
       for(const [k,c] of metrics){
          if(!current())return;
          try{
             const ch=await s.getCharacteristic(c);if(!current())return;
             const n=number(k,await ch.readValue());if(n!=null)values[k]=n
          }catch{}
       }
       if(!current())return;
       if(!Object.keys(values).length)throw Error('empty');
       o.reading={...values,d:today(),t:nowHM()};
       Sheet.refresh()
    }catch(e){
       if(current())show(e.name==='NotFoundError'&&!server?'沒有選擇感測器':
         e.name==='SecurityError'||e.name==='NotAllowedError'?'無法存取藍牙，請檢查權限':'無法讀取，請核對型號或改手動輸入')
    }finally{
       if(o.request===run){
         o.busy=false;el.disabled=false;clearTimeout(o.limit);o.gatt=null;
         disconnect(server,ours)
       }else if(o.gatt!==server||!o.busy)disconnect(server,ours)
    }
 };
 const cancel=()=>{const o=Sheet.top();if(o?.sensor){stop(o);Sheet.close()}};
 document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel()});
 addEventListener('bluu:covered',cancel);
 return {caption,shortcuts,dashboard,number,supported}
})();
