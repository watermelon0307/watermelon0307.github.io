'use strict';
// 每一項都由使用者明確儲存。動畫與排程不寫入健康日誌。
const JOURNALS={
 water:['飲水','drop','白開水 氣泡水 茶 果汁 牛奶 豆漿 燕麥飲 可可 湯品 其他','容量（mL）','number'],
 med:['用藥','pill','已服用 未服用 身體反應 庫存 效期 處方','藥品名稱（依處方）'],
 sleep:['睡眠','moon','夜間睡眠 午睡 夜間醒來 睡眠感受 環境','睡眠時長（分鐘）','duration'],
 mood:['心情','heart','開心 平靜 緊張 低落 生氣 疲倦 感恩 自由書寫 期待 困惑','想記下的事'],
 period:['月汐','cal','經期開始 經期結束 流量 症狀 疼痛 心情 基礎體溫 分泌物 自訂觀察 用品','觀察內容'],
 symptom:['症狀','pulse','頭痛 腹部不適 疲倦 暈眩 咳嗽 過敏 皮膚變化 其他','位置與感受'],
 vital:['生理數據','pulse','心率 靜息心率 HRV 血壓 血氧 體溫 血糖 呼吸頻率 檢驗 自訂','數值與單位'],
 visit:['就醫檔案','paper','門診 預約 就醫問題 病史 過敏原 處方 報告 疫苗 健檢 手術 費用 緊急聯絡人 回診 檢查 復原 看診準備 家族病史 醫療卡 醫療聯絡簿 收據 保險 理賠','院所、科別或項目'],
 gut:['腸胃','list','排便 腹脹 餐後感受 腸胃不適','型態或感受'],
 eyes:['用眼','eye','螢幕時間 用眼休息 疲勞 乾澀 隱形眼鏡 驗光 視力檢查 眼科回診','觀察或時長'],
 oral:['口腔','spark','刷牙 牙線 牙刷更換 牙齒不適 矯正 洗牙 牙科病歷','部位或照護內容'],
 skin:['皮膚照護','sun','早晨保養 晚間保養 產品 效期 過敏反應 防曬 頭皮 回診','觀察或產品'],
 habit:['生活習慣','check','晨間 睡前 久坐休息 戶外 專注 清潔 自訂','習慣內容'],
 relax:['放鬆','rest','冥想 自然呼吸 音景 休息','時長或感受'],
 dream:['夢境日記','book','開心 奇妙 模糊 不舒服 忘了 其他','夢裡的故事'],
 environment:['環境日誌','leaf','室內 戶外 通風 晾衣 出門準備 城市預報','地點或情境'],
 journal:['私人筆記','edit','日記 壓力感受 觸發事件 感謝 諮商筆記 學習 自由書寫 我的支持資源','想記下的事']
};
// Shared by the Health dashboard, launcher and tool visibility settings.
const healthArt=Object.freeze({
  water:'hf_sip',sleep:'hf_skybed',med:'hf_bottle',mood:'hf_bloom',
  period:'hf_tide',symptom:'hf_kit',vital:'hf_pulse',visit:'hf_file',
  gut:'hf_tummy',eyes:'hf_look',oral:'hf_tooth',skin:'hf_mirror',
  habit:'hf_steps',relax:'hf_cloudlet',dream:'hf_doze',
  environment:'hf_sunrain',journal:'hf_postnote'
});
const opts=(items,current)=>items.map(x=>h`<option value="${x}" ${x===current?new Raw('selected'):''}>${x}</option>`);
const field2=(name,label,value='',type='text',attrs='')=>h`<label class="fld"><span>${label}</span><input class="in" type="${type}" name="${name}" value="${value}" ${new Raw(attrs)}></label>`;
const duration2=n=>n<60?n+' 分':Math.floor(n/60)+' 時'+(n%60?' '+n%60+' 分':'');
const Health={
 init(){setInterval(()=>this.tick(),15000);this.tick()},
 hidden:k=>DB.pref('hiddenTools',[]).includes(k),
 // Only index ordinary records. Decrypted entries stay exclusively in Vault.
 newest(a,b){const ad=a.d||'',bd=b.d||'';if(bd!==ad)return bd>ad?1:-1;const x=a.t||'',y=b.t||'';return x===y?0:y>x?1:-1},
 // Two bounds in newest-first date order. Never retain a decrypted
 // entry in a date index. Range queries copy only what is on screen.
 sliceDates(sorted,first,last){
   if(!first||!last||first>last||!sorted.length)return [];
   let l=0,r=sorted.length;
   while(l<r){const m=(l+r)>>>1;if((sorted[m].d||'')>last)l=m+1;else r=m}
   const left=l;r=sorted.length;
   while(l<r){const m=(l+r)>>>1;if((sorted[m].d||'')>=first)l=m+1;else r=m}
   return sorted.slice(left,l)
 },
 records:(()=>{
   let care=-1,lock=-1,rows,byKind,byDay,sealed;
   const add=(m,k,v)=>{if(!m.has(k))m.set(k,[]);m.get(k).push(v)};
   return (k,d,through)=>{
    if(care!==DB.version('care')||lock!==DB.version('lock')){
      rows=[];byKind=new Map();byDay=new Map();sealed=new Map();
      // This decision depends on the kind alone for the duration of this
      // synchronous pass. Discard it immediately, including on any error.
      const protectedKinds=new Map();
      for(const row of DB.all('care')){
        if(row.vault){add(sealed,row.vault,row);continue}
        if(!protectedKinds.has(row.kind))protectedKinds.set(row.kind,Vault.has(row.kind));
        if(!protectedKinds.get(row.kind))rows.push(row)
      }
      rows.sort(Health.newest);
      for(const row of rows){add(byKind,row.kind,row);add(byDay,row.d,row)}
      care=DB.version('care');lock=DB.version('lock')
    }
    const span=d&&through&&d!==through;
    const list=d&&!span?byDay.get(d):k?byKind.get(k):rows;
    const out=!list?[]:span?Health.sliceDates(list,d,through):d&&k?list.filter(x=>x.kind===k):list.slice();
    const n=out.length;
    if(sealed.size)for(const kind of Vault.open.keys()){
      if(k&&k!==kind)continue;
      for(const row of sealed.get(kind)||[]){
        const v=Vault.plain(row);if(v&&(span?v.d>=d&&v.d<=through:!d||v.d===d))out.push(v)
      }
    }
    return n===out.length?out:out.sort(Health.newest)
   }
 })(),
 scheduled(r,d){
   if(r.dailyPlan)return !!window.BluuDaily?.due(BluuDaily.find(r.dailyPlan),d);
   if(r.date)return r.date===d;
   if(r.created&&d<r.created)return false;
   return !r.week?.length||r.week.includes(new Date(d+'T12:00:00').getDay())
 },
 due(d=today()){
   const checked=new Set(this.records('med',d).filter(r=>r.ref&&['已服用','未服用'].includes(r.tag)).map(r=>r.ref));
   return DB.all('remind').filter(r=>this.scheduled(r,d)&&(r.kind==='med'?!checked.has(r.id):r.done!==d)).sort((a,b)=>a.time.localeCompare(b.time))
 },
 tick(){window.BluuNotices?.tick()},
 todayInfo(d=today(),keys=['water','sleep','med','mood']){
   const hidden=window.BluuSpace?.privateView(),present=d===today();
   return keys.filter(k=>Object.hasOwn(JOURNALS,k)&&(window.BluuApps?BluuApps.allowed('h_'+k):!this.hidden(k))).map(k=>{
     if(Vault.locked(k))return [k,'已上鎖'];
     if(hidden)return [k,'已隱藏'];
     const rows=this.records(k,d).filter(r=>!r.book),n=rows.length;
     switch(k){
       case 'water':return [k,n?Math.round(rows.reduce((sum,r)=>sum+(+r.value||0),0)*100)/100+' mL':present?'記一杯':'尚未記錄'];
       case 'sleep':{
         const s=rows.find(r=>r.minutes&&['夜間睡眠','午睡'].includes(r.tag));
         return [k,s?duration2(s.minutes):n?n+' 筆紀錄':'尚未記錄']
       }
       case 'med':{
         const pending=present?this.due(d).filter(r=>r.kind==='med').length:0;
         const taken=rows.filter(r=>r.tag==='已服用').length;
         return [k,pending?pending+' 項待確認':taken?'已確認 '+taken+' 筆':n?n+' 筆紀錄':present?'查看安排':'查看紀錄']
       }
       case 'mood':return [k,rows[0]?.tag||(present?'記錄感受':'尚未記錄')];
       default:return [k,n?n+' 筆紀錄':'尚未記錄']
     }
   })
 },
 summary(){
   return h`<div class="healthStrip">${this.todayInfo().map(([k,v])=>h`<button data-a="${k==='med'?'go:health:med':'log2:'+k}"><i>${ic(JOURNALS[k][1])}</i><span>${JOURNALS[k][0]}<b>${v}</b></span></button>`)}</div>`
 },
 label(r){return [r.tag,r.kind==='water'?r.value+' mL':r.minutes?duration2(r.minutes):r.value].filter(Boolean).join(' · ')},
 list(rows){
 return h`<div class="timeline2">${rows.length?rows.map(r=>h`<button data-a="${r.action||'log2:'+r.kind+':'+r.id}"><div><small>${r.d}　${r.t} · ${JOURNALS[r.kind]?.[0]||r.kind}</small><b>${this.label(r)}</b>${CareViews.extra(r)?h`<small>${CareViews.extra(r)}</small>`:''}${r.files?.length?h`<small>${r.files.length} 個附件</small>`:''}${r.note?h`<p>${r.note}</p>`:''}</div>${ic('right')}</button>`):h`<p class="note">這段時間還沒有紀錄。</p>`}</div>`
 },
 combined(){
   const own=this.records();
   return window.BluuRecords?BluuRecords.mix(own):own
 },
 range:null,filter:'',
 filtered(){return BluuRecords.read(BluuRecords.reportRange())},
 save(table,id,x){
   const undo=table==='care'&&!x.vault&&x.kind!=='med'?window.BluuActions?.care(x.kind,id,x.colorDay?'儲存色彩日記':x.book?'儲存生活手帳':''):null;
   if(DB.commit([[table+'/'+id,{id,...x}]],undo))return true;
   toast(DB.stale?'請重新載入後再儲存':'儲存空間不足，尚未保存');return false
 }
};
ACTS.modules=()=>Sheet.open({title:'顯示健康工具',body:()=>h`<p class="note">只改變入口顯示，日誌與報告仍保留紀錄。</p>${Object.entries(JOURNALS).map(([k,[n]])=>sw('toolToggle:'+k,!Health.hidden(k),n))}`});
ACTS.toolToggle=k=>{const a=DB.pref('hiddenTools',[]);DB.setPref('hiddenTools',a.includes(k)?a.filter(v=>v!==k):[...a,k]);UI.render();Sheet.refresh()};
for(const [k,[name,icon]] of Object.entries(JOURNALS)){
 PAGES['health-'+k]=()=>{
 if(window.BluuGarden?.keys.includes(k))return BluuGarden.page(k);
 if(k==='period')return BluuTide.page();
 if(k==='water')return BluuDrinks.page();
 if(window.BluuBodyLog?.keys.includes(k))return window.BluuObservations.page(k);
 if(Vault.locked(k))return Vault.gate(k);
 if(k==='med')return Pharmacy.page();
 const rows=Health.records(k);
 const day=today(),latest=rows.filter(r=>r.d===day);
 return h`${back('go:health','健康中心')}${title2('HEALTH',name,icoBtn('remindNew:'+k,'bell','新增提醒'))}
 ${Vault.has(k)?jump('relock:'+k,'lock','立即上鎖','切至背景時自動上鎖'):''}
 ${CareViews.header(k,latest,rows)}

 ${['sleep','dream','relax'].includes(k)?jump('go:sleep','moon','睡眠與放鬆'):''}
 <div class="btns">${btn('log2:'+k,'新增紀錄','wide','plus')}</div>${head2('歷史紀錄','statKind:'+k,'查看報告')}${Health.list(rows)}`
 }
}
ACTS.cup=n=>ACTS.log2('water','',{value:n});
ACTS.log2=(kind,id='',preset={},saved)=>{
 if(typeof id!=='string')id='';
 const day=Sheet.top()?.logDate;
 if(day&&!id&&!preset.d)preset={...preset,d:day};
 if(Vault.locked(kind))return ACTS.pass('open',kind,()=>ACTS.log2(kind,id,preset,saved));
 if(kind==='journal'&&id){
   const saved=Vault.plain(DB.get('care',id));
   if(saved?.colorDay)return BluuLife.editColor(id);
   if(saved?.book)return BluuLife.open(saved)
 }
 if(window.BluuCare?.handles?.(kind,id,preset))return BluuCare.edit(kind,id,preset);
 const item=Vault.plain(DB.get('care',id))||preset,[name,icon,labels,label,type]=JOURNALS[kind],choices=kind==='med'&&item.ref?['已服用','未服用']:labels.split(' ');
 const files=CareFiles.supports.has(kind)?CareFiles.init(kind,item):null;
 const tag=item.tag||(kind==='med'?'':choices[0]);
 const medGuard=kind==='med'?{source:id?DB.get('care',id):null,plan:item.ref?DB.get('remind',item.ref):null}:null;
 if(medGuard&&id&&medGuard.source?.kind!=='med')return toast('原紀錄已變更，請重新開啟');
 Sheet.open({medGuard,title:(id?'編輯':'新增')+name,body:()=>h`<form id="careForm" data-s="careSave:${kind}:${id}:${item.ref||''}">
 <div class="g2">${field2('d','日期',item.d||today(),'date',kind==='visit'?'required':'required max="'+today()+'"')}${field2('t','時間',item.t||nowHM(),'time','required')}</div>
 <label class="fld"><span>類別</span><select required class="in" name="tag">${kind==='med'?h`<option value="">請選擇實際狀態</option>`:''}${opts(choices,tag)}</select></label>
 ${kind==='sleep'?SleepSpan.fields(item):''}
 ${field2('value',label,item.value||'',type==='number'||type==='duration'?'number':'text',type==='number'?'required min="1" step="1"':type==='duration'?'min="1" step="1"':'maxlength="200" '+(['period','mood','dream'].includes(kind)?'':'required'))}
 ${CareViews.fields(kind,item)}
 <label class="fld"><span>備註</span><textarea class="in" name="note" maxlength="3000">${item.note||''}</textarea></label>
 ${CareFiles.field(kind)}
 ${kind==='med'?h`<p class="note">實際服用後才選「已服用」</p>`:''}
 </form>`,draft:item,files,onSaved:typeof saved==='function'?saved:null,onClose:()=>CareFiles.close(files),after:()=>{CareViews.applyDraft();if(kind==='sleep')SleepSpan.bind();CareFiles.refresh()},foot:()=>h`${id?btn('careDel:'+id,'刪除','s'):''}${btn('sub:careForm','確認儲存','','check')}`})
};
ACTS.careSave=(v,kind,id,ref)=>{
 const form=$('#careForm');if(!form)return;
 if(kind==='sleep'&&!SleepSpan.collect(v))return;
 v.value=(v.value||'').trim();v.note=v.note.trim();
 if(kind==='sleep'&&['夜間睡眠','午睡'].includes(v.tag)&&!Number(v.value))return toast('請填寫睡眠分鐘數');
 if(kind!=='visit'&&v.d+'T'+v.t>today()+'T'+nowHM())return toast('請選擇實際發生的時間');
 if(ref&&Health.records(kind,v.d).some(r=>r.ref===ref&&r.id!==id))return toast('此安排在當天已有紀錄，請編輯原紀錄');
 if(!v.value&&kind==='med')return toast('請確認藥品名稱');
 if(kind==='med'&&ref){
  const plan=DB.get('remind',ref);
  if(!id&&!plan)return toast('這個提醒已移除，請另外補登');
  if(plan&&v.value!==plan.name)return toast('名稱與原排程不符，請核對藥袋')
 }
 if(ref&&!id&&DB.get('remind',ref)&&!Health.scheduled(DB.get('remind',ref),v.d))return toast('此日期沒有這項排程，可另行補登');
 if(kind==='sleep'&&v.value&&Number(v.value)>1440)return toast('請核對日期，超過 24 小時請分開記');
 if(kind==='water'&&(!Number.isSafeInteger(Number(v.value))||Number(v.value)<1))return toast('請核對容量');
 if(!CareViews.check(kind,v))return;
 Sheet.top().draft={...v};
 const save=async()=>{
 const formSheet=Sheet.top();if(formSheet.saving)return;formSheet.saving=true;
 if(kind==='med'&&ref&&Health.records('med',v.d).some(x=>x.ref===ref&&x.id!==id)){formSheet.saving=false;return toast('已有紀錄，請直接編輯原紀錄')}
 const key=id||uid('j');
 const clock=kind==='sleep'&&formSheet.sleepFrom;
 if(clock&&!['夜間睡眠','午睡'].includes(v.tag)){formSheet.saving=false;return toast('請選夜間睡眠或午睡')}
 let persist=clock?(id,row)=>Night.finish(clock,id,row):undefined;
 // A review or a large attachment can outlive the plan that was
 // displayed. Re-read the original records immediately before writing.
 if(kind==='med'){
    const guard=formSheet.medGuard;
    persist=(key,row)=>{
       if(!guard||id&&DB.get('care',id)!==guard.source||ref&&!Pharmacy.samePlan(DB.get('remind',ref),guard.plan)){
          toast('安排或紀錄已更新，請重新核對');return false
       }
       if(row.d+'T'+row.t>today()+'T'+nowHM()||!BluuTravel.date(row.d)||!BluuTravel.time(row.t)||
          !(ref?['已服用','未服用']:JOURNALS.med[2].split(' ')).includes(row.tag)){
          toast('請核對實際時間與狀態');return false
       }
       if(ref&&Health.records('med',row.d).some(x=>x.ref===ref&&x.id!==id)){
          toast('已有紀錄，請直接編輯原紀錄');return false
       }
       return Vault.save(key,row)
    }
 }
 if(!await CareFiles.save(formSheet,key,{...v,kind,ref,minutes:kind==='sleep'&&['夜間睡眠','午睡'].includes(v.tag)?Number(v.value):0},persist)){formSheet.saving=false;return}

 if(clock)Night.completed();
 formSheet.onSaved?.();
 Sheet.closeAll();UI.render();savedMark();
 if(kind==='med'&&v.tag==='已服用'&&UI.tab==='home')Stage.react('h_log','服藥紀錄已儲存');
 };
 if(kind==='med'&&v.tag==='已服用')ask2('確認已實際服用？',v.d+' '+v.t+' · '+v.value,'我已服用',save,'返回核對');else save()
};
ACTS.careDel=id=>{
 const r=Vault.plain(DB.get('care',id));if(!r)return;
 const undo=!BluuSpace.privateView()&&!r.files?.length&&r.kind!=='med'&&!r.ref&&!Vault.has(r.kind)&&!DB.isDemo('care',id);
 ask2('刪除此筆紀錄？',undo?'可在本次操作歷史中復原':'此操作無法復原','刪除',()=>{
   if(r!==Vault.plain(DB.get('care',id)))return toast('紀錄已變更，請重新開啟');
   if(!DB.commit([['care/'+id,null]],undo?{title:'刪除'+(JOURNALS[r.kind]?.[0]||'紀錄'),toast:'已刪除'}:null))return toast('無法更新，已保留原始資料');
   Vault.records.delete(id);CareFiles.clear(r.files);
   if(r.ref&&DB.get('remind',r.ref)?.done===r.d)DB.patch('remind',r.ref,{done:null});
   Sheet.closeAll();UI.render()
 })
};
function savedMark(){
 if(!toast.fn)toast('已儲存')
}

ACTS.prefDefault=k=>{DB.setPref(k,!DB.pref(k,true));Sheet.refresh()};
ACTS.notify2=async()=>{
 let v=false;
 if(!DB.pref('notify',false)||Notification.permission!=='granted'){try{v=(await Notification.requestPermission())==='granted'}catch{}if(!v)toast('通知未獲授權')}
 DB.setPref('notify',v);Sheet.refresh()
};
// The same editor accepts a typed date, a weekday preset, or a date
// supplied by an appointment. A silent reconnect cannot wipe a draft.
ACTS.remindNew=(k,id,drug,seed)=>{
 if(typeof id!=='string')id='';
 const r=DB.get('remind',id)||{};
 if(r.dailyPlan&&window.BluuDaily?.find(r.dailyPlan))return ACTS.dcPlan(r.dailyPlan);
 if(id&&!r.id)return toast('這項提醒已移除');
 if(id&&Vault.locked(r.kind))return BluuCare.guard(r.kind,()=>ACTS.remindNew(k,id,drug));
 const med=DB.get('drug',r.drug||(typeof drug==='string'?drug:''));
 const draft=!id&&seed&&typeof seed==='object'?seed:{};
 const wk=Array.from({length:7},(_,i)=>i),presets=[['all','每天',[]],['work','平日',[1,2,3,4,5]],['week','週末',[0,6]],['today','今天'],['next','明天']];
 const panel={title:id?'編輯提醒':'新增提醒',protected:true,original:id?r:null,
   capture(){panel.copy=$('#remForm')},
   after(){
     if(panel.copy){$('#remForm').replaceWith(panel.copy);panel.copy=null;return}
     const f=$('#remForm'),{date,kind,time}=f.elements,box=f.querySelector('.ntRepeat');
     const active=()=>wk.filter(i=>f.elements['wd'+i].checked);
     const setDays=days=>wk.forEach(i=>{f.elements['wd'+i].checked=days.includes(i)});
     const paint=()=>{
       const days=active(),d=date.value;
       let repeat=d?d.replaceAll('-','.'):days.length&&days.length<7?'每週'+days.map(i=>WD[i]).join('、'):'每天';
       const el=f.querySelector('.ntSummary'),g=kind.value;
       const ch=g.startsWith('ch_')?g.slice(3):BluuNotices.kind(g);
       const src=BluuNotices.groups[ch]?.[1]||'hf_clock';
       if(el.dataset.img!==src){el.querySelector('i').innerHTML=img(src).s;el.dataset.img=src}
       el.querySelector('b').textContent=(time.value||'尚未選時間')+' · '+repeat;
       el.querySelector('small').textContent=g==='med'?'依醫囑設定，服藥需另行確認':'提醒名稱未加密，建議用代稱';
       box.querySelectorAll('button').forEach((b,i)=>{
         const key=presets[i],on=key[2]?(!d&&(key[0]==='all'&&days.length===7||key[2].join()===days.join())):d===BluuTravel.shift(today(),key[0]==='today'?0:1);
         b.setAttribute('aria-pressed',String(on))
       })
     };
     const change=e=>{
       if(e.target===date&&date.value)setDays([]);
       else if(/^wd\d$/.test(e.target.name)&&e.target.checked)date.value='';
       paint()
     };
     f.addEventListener('input',change);f.addEventListener('change',change);
     box.addEventListener('click',e=>{
       const btn=e.target.closest('button');if(!btn)return;
       const row=presets.find(a=>a[0]===btn.value);if(!row)return;
       date.value=row[2]?'':BluuTravel.shift(today(),row[0]==='today'?0:1);
       setDays(row[2]||[]);paint()
     });
     paint()
   },body:()=>h`<form id="remForm" data-s="remSave:${id}">
   <div class="ntSummary"><i></i><div><b aria-live="polite"></b><small></small></div></div>
   <div class="bkFields">
    <label class="fld"><span>提醒類別</span><select name="kind" class="in">${BluuKit.opts(BluuNotices.opts(),r.channel?'ch_'+r.channel:r.kind||k)}</select></label>
    ${field2('time','時間',r.time||draft.time||nowHM(),'time','required')}
   </div>
   ${med?h`<input type="hidden" name="drug" value="${med.id}"><p class="note">已連結藥品庫，提醒不扣庫存</p>`:''}
   ${field2('name','提醒名稱',r.name||med?.name||draft.name||'','text','required maxlength="80" autocomplete="off"'+(med?' readonly':''))}
   <div class="ntRepeat" role="group" aria-label="常用時間">${presets.map(([val,n])=>h`<button type="button" value="${val}">${n}</button>`)}</div>
   <div class="weeklyInputs" role="group" aria-label="每週重複">${wk.map(i=>h`<label><input type="checkbox" name="wd${i}" aria-label="星期${WD[i]}" ${r.week?.includes(i)?new Raw('checked'):''}><span>${WD[i]}</span></label>`)}</div>
   ${field2('date','指定日期（只提醒一次）',r.date||draft.date||'','date')}
   <p class="note">選日期會取消每週重複</p></form>`,foot:()=>h`${id?btn('remDel:'+id,'移除','s'):''}${btn('sub:remForm','儲存提醒','','check')}`};
 Sheet.open(panel)
};
ACTS.remSave=(v,id)=>{
 v.name=v.name.trim();if(!v.name)return toast('請輸入名稱');
 const r=DB.get('remind',id),week=[];
 if(id&&(!r||Sheet.top()?.original!==r))return toast('這項提醒已變更，請重新開啟。');
 if(v.kind.startsWith('ch_')&&BluuNotices.custom.includes(v.kind.slice(3))){v.channel=v.kind.slice(3);v.kind='habit'}
 if(!Object.hasOwn(JOURNALS,v.kind)||!BluuNotices.valid(v.time)||v.date&&!BluuTravel.date(v.date))return toast('請確認時間與類別。');
 if(r?.dailyPlan)return toast('請從日常照護修改這項提醒。');
 if(v.drug&&(v.kind!=='med'||v.name!==DB.get('drug',v.drug)?.name))return toast('已連結藥品庫，請保留用藥類別和名稱');
 for(let i=0;i<7;i++){if(v['wd'+i])week.push(i);delete v['wd'+i]}
 if(week.length&&v.date)return toast('請選擇指定日期或每週重複其中一種');
 if(v.date&&v.date<today()&&v.date!==r?.date)return toast('請選擇今天或之後的日期');
 if(id&&r?.kind==='med'&&Health.records('med').some(x=>x.ref===id)&&(v.kind!=='med'||v.name!==r.name))return toast('已有用藥紀錄，請為新名稱另建安排');
 const keep=r&&r.time===v.time&&r.kind===v.kind&&r.channel===v.channel&&(r.date||'')===v.date&&String(r.week||[])===String(week);
 if(Health.save('remind',id||uid('r'),{...v,week,created:r?.created||today(),at:keep&&r.at?r.at:nowHM(),done:r&&r.kind===v.kind&&r.channel===v.channel?r.done:null,shown:keep?r.shown:null,waiting:keep?r.waiting:'',defer:keep?r.defer:0})){Sheet.close();savedMark()}
};
ACTS.remDel=id=>{
 const panel=Sheet.top(),prior=panel?.original;
 const fresh=()=>prior&&DB.get('remind',id)===prior&&panel===Sheet.top()&&!Vault.locked(prior.kind);
 if(!fresh())return toast('提醒已變更，請重新開啟');
 ask2('移除這項提醒？','過去的健康紀錄會保留。','移除',()=>{
   if(!fresh()||DB.outdated())return toast('提醒已變更，請重新開啟');
   if(prior.dailyPlan&&window.BluuDaily?.find(prior.dailyPlan))return BluuDaily.silence(prior.dailyPlan);
   if(!DB.commit([['remind/'+id,null]]))return toast('未能移除提醒');
   Sheet.close();UI.soft()
 })
};
ACTS.doneReminder=id=>{
 const r=DB.get('remind',id);
 if(!r||!Health.due().some(x=>x.id===id))return toast('提醒已變更，請重新整理');
 if(Vault.locked(r.kind))return BluuCare.guard(r.kind,()=>ACTS.doneReminder(id));
 if(r.kind==='med')return ACTS.log2('med','',{ref:id,value:r.name});
 if(Health.save('remind',id,{...r,waiting:'',done:today()})){Sheet.refresh();UI.soft()}
};
ACTS.statKind=k=>{Health.filter=k;UI.go('health','stats')};
ACTS.period2=days=>{
 if(![1,7,30,90,365].includes(Number(days)))return;
 Health.range=[addDay(today(),1-Number(days)),today()];UI.render()
};
ACTS.range2=v=>{
 if(!BluuTravel.date(v.start)||!BluuTravel.date(v.end)||v.start>v.end)return toast('請核對日期範圍');
 if(!BluuRecords.kinds().some(([k])=>k===v.kind))return toast('請核對紀錄類別');
 Health.range=[v.start,v.end];Health.filter=v.kind;UI.render()
};
PAGES['health-stats']=()=>ReportHub.page();
function saveLocal(filename,content,type){
 const a=document.createElement('a');a.href=URL.createObjectURL(content instanceof Blob?content:new Blob([content],{type}));a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
const originalSave=Saver.save;
Saver.save=async(name,blob)=>{if(Saver.d)return originalSave(name,blob);saveLocal(name,blob);return 1};
ACTS.printCare=()=>{if(!BluuView.withheld())window.print()};
ACTS.exportCare=()=>{
 if(BluuView.withheld())return toast('請先顯示並核對要匯出的範圍');
 const quote=x=>{const v=String(x??'');return '"'+(/^[\s]*[=+@-]/.test(v)?"'":'')+v.replaceAll('"','""')+'"'};
 const data=[['日期','時間','類別','項目','內容','備註'],...(UI.tab==='health'&&UI.sub==='timeline'?BluuRecords.read():Health.filtered()).map(x=>[x.d,x.t,JOURNALS[x.kind]?.[0]||x.kind,x.tag,x.value,[CareViews.extra(x),x.note].filter(Boolean).join(' · ')])];
 saveLocal('BLUU-'+today()+'.csv','\uFEFF'+data.map(r=>r.map(quote).join(',')).join('\r\n'),'text/csv;charset=utf-8')
};
// 所有本機健康問答留在當前對話，不送入雲端模型的訊息歷史。
Health.ask=q=>{
 const s=q.replace(/\s/g,'');
 const ml=s.match(/(?:喝(?:了|水)?|飲水|記錄水)(\d{1,5})(?:ml|毫升|cc)/i);
 if(ml)return ['請核對飲品、份量與時間，確認後才會儲存。',[['核對 '+ml[1]+' mL','cup:'+ml[1]]],'h_water'];
 const routes=[
 [/用藥|服藥|吃藥|藥品|藥量|處方/,'med','處方與劑量請詢問醫師或藥師','h_med'],
 [/飲水|喝水|水量/,'water','今天已記錄 '+Health.records('water',today()).length+' 次飲水。','h_water'],
 [/夢境|做夢/,'dream','昨晚的夢境去了哪個世界呢？','h_diary'],
 [/睡眠|睡了|失眠|起床/,'sleep','可以查看睡眠紀錄或補登起床感受。','h_sleep'],
 [/心情|壓力|心事/,'mood','今天的心情，想用什麼方式記下來呢？','h_diary'],
 [/月經|經期|月汐/,'period','可以在月汐記下身體的變化。','h_period'],
 [/體溫|心率|血壓|血糖|血氧/,'vital','可以記下量測值和單位。','h_report'],
 [/看診|就醫|回診/,'visit','先記下想問的問題，回診時就能帶著看。','h_report'],
 [/症狀|頭痛|肚子痛|暈眩|不舒服|診斷/,'symptom','可記位置和時間，不能用來診斷','h_diary']
 ];
 for(const [pattern,k,line,clip] of routes)if(pattern.test(s))return [line,[[JOURNALS[k][0],'go:health:'+k],['新增紀錄','log2:'+k]],clip];
 if(/健康|週報|報告/.test(s))return ['今天有 '+Health.records('',today()).length+' 筆健康工具紀錄、'+Health.due().length+' 項生活提醒待處理。',[['健康中心','go:health'],['健康報告','go:health:stats'],['生活週報','go:report']],'h_report'];
 if(/提醒/.test(s))return ['核對項目和時間後，就能儲存提醒。',[['新增提醒','remindNew:habit']],'h_think'];
};
