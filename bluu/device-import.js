'use strict';
// Read selected exports entirely in this tab. No file uploads or platform access.
const DeviceData={
 formats:{steps:'步數',sleep:'睡眠',water:'飲水',vital:'生理數據'},
 labels:{
  StepCount:'步數',SleepAnalysis:'睡眠',DietaryWater:'飲水',HeartRate:'心率',
  RestingHeartRate:'靜息心率',HeartRateVariabilitySDNN:'HRV',BloodPressureSystolic:'收縮壓',
  BloodPressureDiastolic:'舒張壓',OxygenSaturation:'血氧',BodyTemperature:'體溫',
  BloodGlucose:'血糖',RespiratoryRate:'呼吸頻率'
 },
 day(d){return /^\d{4}-\d\d-\d\d$/.test(d)&&ymd(new Date(d+'T12:00:00'))===d},
 rows(text){
   let body=[],r=[],s='',quoted=false;
   for(let i=0;i<text.length;i++){
     const c=text[i];
     if(c==='"'&&quoted&&text[i+1]==='"'){s+='"';i++;continue}
     if(c==='"'){quoted=!quoted;continue}
     if(!quoted&&[',','\r','\n'].includes(c)){
       r.push(s.trim());s='';
       if(c!==','){if(r.some(Boolean))body.push(r);r=[];if(c==='\r'&&text[i+1]==='\n')i++}
     }else s+=c
   }
   if(quoted)throw Error('csv');
   if(r.length||s){r.push(s.trim());body.push(r)}
   return body
 },
 xmlRecord(s){
   // Apple exports use plain scalar attributes. DTDs and entities are never evaluated.
   const attrs=Object.create(null);
   for(const [,k,x] of s.matchAll(/\b(type|sourceName|value|unit|startDate|endDate)="([^"]*)"/g))
     attrs[k]=x.replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
   const key=attrs.type?.replace(/^HK(?:Quantity|Category)TypeIdentifier/,'');
   const tag=this.labels[key];
   if(!Object.hasOwn(this.labels,key)||!attrs.startDate||attrs.value==null)return;
   const when=v=>new Date(v.replace(' ','T').replace(/ ([+-]\d\d)(\d\d)$/,'$1:$2'));
   const a=when(attrs.startDate),b=when(attrs.endDate||attrs.startDate);
   if(!Number.isFinite(+a)||!Number.isFinite(+b)||+a>+b||+b>Date.now())return;
   const src=(attrs.sourceName||'Apple 健康').slice(0,100),unit=attrs.unit||'';
   if(key==='SleepAnalysis'){
     const stage=attrs.value.replace('HKCategoryValueSleepAnalysis','');
     if(!['Asleep','AsleepUnspecified','AsleepCore','AsleepDeep','AsleepREM'].includes(stage)||+a===+b)return;
     return {kind:'sleep',src,d:ymd(b),from:+a,to:+b,stage}
   }
   let value=Number(attrs.value);if(!Number.isFinite(value))return;
   const item={d:ymd(a),t:pad2(a.getHours())+':'+pad2(a.getMinutes()),src,tag,value,from:+a,to:+b,unit};
   if(key==='StepCount')return value>=0?{...item,kind:'steps',value:Math.round(value)}:null;
   if(key==='DietaryWater'){
     if(!['mL','ml','L','l'].includes(unit))return;
     value=Math.round(value*(unit.toLowerCase()==='l'?1000:1));
     return value>0&&value<100000?{...item,kind:'water',value:String(value),unit:'mL',tag:'白開水'}:null
   }
   if(key==='OxygenSaturation'&&unit==='%'&&value>=0&&value<=1)value=Math.round(value*10000)/100;
   return {...item,kind:'vital',source:'穿戴裝置讀值',value:String(value)}
 },
 csvRecord(row){
   const [d,t,category,tag,n,unit='',label]=row;
   if(!this.day(d)||!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t)||d+'T'+t>today()+'T'+nowHM()||!n||!Number.isFinite(+n))return;
   const src=(label||'CSV').slice(0,100);
   if(category==='步數'&&Number.isSafeInteger(+n)&&+n>=0&&+n<=200000&&unit==='步')return {kind:'steps',src,d,t,tag:'步數',value:+n,unit};
   if(category==='睡眠'&&['夜間睡眠','午睡'].includes(tag)&&Number.isInteger(+n)&&+n>0&&+n<=1440&&unit==='分鐘')return {kind:'sleep',src,d,t,tag,value:n,minutes:+n};
   if(category==='飲水'&&+n>0&&+n<100000&&Number.isInteger(+n)&&unit==='mL')return {kind:'water',src,d,t,tag:JOURNALS.water[2].split(' ').includes(tag)?tag:'其他',value:n,unit};
   if(category==='生理數據'&&tag&&tag.length<=40&&unit&&unit.length<=25)return {kind:'vital',src,d,t,tag,value:n,unit,source:'穿戴裝置讀值'}
 },
 groupSleep(list){
   const sessions=[];
   for(const x of list.sort((a,b)=>a.from-b.from||b.to-a.to)){
    let item=sessions.at(-1);
    if(!item||x.from-item.end>5400000){
      item={start:x.from,end:x.from,slept:0,src:x.src};sessions.push(item)
    }
    // Union only the marked sleep intervals. Ignore Awake and InBed.
    if(x.to<=item.end)continue;
    item.slept+=x.to-Math.max(item.end,x.from);item.end=x.to
   }
   return sessions.map(item=>{
     const wake=new Date(item.end),minutes=Math.round(item.slept/60000);
     const d=ymd(wake),t=pad2(wake.getHours())+':'+pad2(wake.getMinutes());
     return {kind:'sleep',src:item.src,d,t,tag:'夜間睡眠',value:String(minutes),minutes,note:'裝置估算 · '+new Date(item.start).toLocaleString('zh-TW')+' 至 '+wake.toLocaleString('zh-TW')}
   }).filter(r=>r.minutes>0&&r.minutes<=1440)
 },
 async read(file,kind,start,end,progress){
   const groups=new Map(),xml=/\.xml$/i.test(file.name);let n=0;
   const put=x=>{
     if(x?.kind!==kind||x.d<(xml&&kind==='sleep'?addDay(start,-1):start)||x.d>end)return;
     if(++n>250000)throw Error('range');
     if(!groups.has(x.src))groups.set(x.src,[]);
     groups.get(x.src).push(x)
   };
   if(xml){
     const reader=file.stream().getReader(),utf=new TextDecoder();
     let partial='',length=0,last=0;
     try{
       while(true){
        const {value,done}=await reader.read();if(done)break;
        length+=value.length;partial+=utf.decode(value,{stream:true});
        let pos=0;
        while(true){
          const p=partial.indexOf('<Record ',pos);
          if(p<0){pos=Math.max(pos,partial.length-9);break}
          const end=partial.indexOf('>',p);
          if(end<0){pos=p;break}
          const raw=partial.slice(p,end+1);
          if(raw.includes('HKQuantityTypeIdentifier')||raw.includes('HKCategoryTypeIdentifierSleepAnalysis'))put(this.xmlRecord(raw));
          pos=end+1
        }
        partial=partial.slice(pos);
        if(partial.length>120000)throw Error('format');
        if(performance.now()-last>100){last=performance.now();if(!progress(length/file.size))throw Error('cancel');await new Promise(r=>setTimeout(r,0))}
       }
     }finally{await reader.cancel().catch(()=>{})}
   }else{
     if(!/\.csv$/i.test(file.name)||file.size>8000000)throw Error('csv');
     const [headers,...rows]=this.rows((await file.text()).replace(/^\uFEFF/,''));
     if(headers?.join(',')!=='日期,時間,類別,項目,數值,單位,來源')throw Error('csv');
     for(const row of rows)put(this.csvRecord(row))
   }
   const options=[];
   for(const [src,rows] of groups){
     let final=rows,overlap=0;
     if(kind==='sleep'&&xml)final=this.groupSleep(rows).filter(r=>r.d>=start);
     if(kind==='steps'){
       const days=new Map(),seen=new Set();let lastEnd=0;
       for(const r of rows.sort((a,b)=>a.from-b.from||b.to-a.to)){
         if(xml){
           const key=r.from+'-'+r.to+'-'+r.value;
           if(seen.has(key)||r.from<lastEnd){overlap++;continue}
           seen.add(key);lastEnd=r.to
         }else if(days.has(r.d)){overlap++;continue}
         days.set(r.d,(days.get(r.d)||0)+r.value)
       }
       final=[...days].filter(([,n])=>n<=200000).map(([d,n])=>({kind,src,d,t:'',tag:'步數',value:n}))
     }
     if(final.length)options.push({src,overlap,rows:final.sort((a,b)=>(b.d+b.t).localeCompare(a.d+a.t))})
   }
   return options
 },
 signature(x){
   return x.kind==='steps'?x.d:x.kind==='sleep'?x.d+'|'+x.tag+'|'+x.t:[x.d,x.t,x.tag,String(x.value),x.kind==='vital'?x.unit:''].join('|')
 },
 pending(kind,batch){
   const list=kind==='steps'?DB.all('steps').filter(r=>!DB.isDemo('steps',r.id)).map(r=>r.id):Health.records(kind).map(r=>this.signature(r));
   const known=new Set(list);
   return batch.filter(r=>{const key=this.signature(r);if(known.has(key))return false;known.add(key);return true})
 },
 preview(batch,kind){
   const rows=this.pending(kind,batch.rows),preview=rows.slice(0,400);
   const selected=new Set(),skipped=batch.rows.length-rows.length;
   const heading=this.formats[kind];
   Sheet.open({title:heading+' · 核對資料',protected:true,body:()=>h`<p>${batch.src} · 可匯入 ${rows.length} 筆</p>
   <p class="note">${skipped?'已跳過 '+skipped+' 筆已存在或重複的資料。':''}${batch.overlap?'略過 '+batch.overlap+' 筆重疊的計步時段或日期，總數可能與來源不同。':''}
    ${rows.length>400?'每次最多 400 筆，目前僅顯示最新 400 筆。':''}
    ${kind==='sleep'?'Apple 睡眠時段取聯集，間隔 90 分鐘內合併，不計清醒或僅在床時段。裝置估算預設標作夜間睡眠，請確認是否需改為午睡。':''}
    ${DB.pref('cloudOptIn',false)?'目前已開啟私人空間同步，確認後將同步選定紀錄。':''}</p>
   ${preview.length?h`<button class="more" data-a="sourceSelect">全選或取消</button>`:''}
   <div class="importList">${preview.map((r,i)=>h`<label class="pickDose"><input name="pick" type="checkbox" value="${i}" ${selected.has(i)?new Raw('checked'):''}>
    <span><small>${r.d} ${r.t}</small><b>${r.tag} · ${r.kind==='sleep'?duration2(r.minutes):r.value+' '+(r.kind==='steps'?'步':r.unit||'')}</b></span></label>`)}</div>`,
   preview,kind,selected,capture:()=>{selected.clear();for(const el of $$('#modal input[name=pick]:checked'))selected.add(+el.value)},
   foot:()=>preview.length?btn('sourceReview','核對選取內容','wide'):btn('close','返回','wide s')})
 },
 async save(ctx,items){
   if(Sheet.top()!==ctx||ctx.saving)return;
   ctx.saving=true;
   try{
     const kind=ctx.kind,key=Vault.open.get(kind),token=Vault.epoch;
     const entries=[],open=[];
     if(Vault.locked(kind))throw Error('lock');
     for(const row of items){
       if(kind==='steps'){
         entries.push(['steps/'+row.d,{id:row.d,n:row.value,device:row.src}]);continue
       }
       const {src,from,to,...data}=row,id=uid('device')+entries.length;
       const item={...data,id,device:src,note:[row.note,'來源 · '+src].filter(Boolean).join('　'),minutes:row.minutes||0};
       if(key)open.push(item);
       entries.push(['care/'+id,key?await Vault.encrypted(kind,id,item,key):item])
     }
     if(!entries.length||Sheet.top()!==ctx||token!==Vault.epoch||key!==Vault.open.get(kind)||this.pending(kind,items).length!==items.length)throw Error('conflict');
     if(!Vault.commit(entries))throw Error('storage');
     for(const r of open)Vault.records.set(r.id,r);
     Sheet.closeAll();UI.go('health',kind==='steps'?'timeline':kind);toast('已匯入 '+entries.length+' 筆'+this.formats[kind]+'紀錄')
   }catch(e){toast(e.message==='storage'?'空間不足，沒有匯入。':'紀錄或上鎖狀態變更，請重新核對。')}finally{ctx.saving=false}
 }
};
ACTS.deviceData=()=>Sheet.open({title:'匯入裝置紀錄',body:()=>h`<p>選擇 Apple 健康解壓縮後的 XML 或符合欄位的 UTF-8 CSV。</p>
 <p class="note">檔案在此裝置解析。每次選取一個資料來源，核對後才寫入。XML 的時間會轉換成目前裝置的當地時間。</p>
 <form id="deviceForm" data-s="deviceRead">
 <label class="fld"><span>要匯入的紀錄</span><select name="kind" class="in">${Object.entries(DeviceData.formats).map(([k,n])=>h`<option value="${k}">${n}</option>`)}</select></label>
 <div class="g2">${field2('start','開始日期',addDay(today(),-6),'date','required')}${field2('end','結束日期',today(),'date','required max="'+today()+'"')}</div>
 <label class="fld"><span>本機檔案</span><input type="file" class="fromDevice" name="file" accept=".xml,.csv,text/csv,text/xml" required></label>
 <details class="extras"><summary>CSV 欄位格式</summary><p>日期、時間、類別、項目、數值、單位、來源，依序以逗號分隔。</p><p class="note">日期採 YYYY-MM-DD，時間採 HH:mm。步數用每天合計的步，睡眠用夜間睡眠或午睡的分鐘，飲水用 mL。生理數據請保留量測單位。</p><button type="button" class="more" data-a="deviceTemplate">下載空白範本</button></details>
 <div id="deviceProgress" role="status"></div>
 </form>`,foot:()=>btn('sub:deviceForm','在本機讀取','wide')});
ACTS.deviceTemplate=()=>saveLocal('BLUU-裝置範本.csv','\uFEFF日期,時間,類別,項目,數值,單位,來源\r\n','text/csv;charset=utf-8');
ACTS.deviceRead=async({kind,start,end,file},form)=>{
 const o=Sheet.top();if(!o||o.reading||!file?.size)return;
 if(start>end||end>today()||!DeviceData.day(start)||!DeviceData.day(end))return toast('請核對日期範圍');
 if(Vault.locked(kind))return toast('這項工具已加密。請先到健康中心解鎖。');
 const progress=$('#deviceProgress');o.reading=true;progress.textContent='在本機讀取中…';
 try{
  const groups=await DeviceData.read(file,kind,start,end,k=>{
    progress.textContent='已讀取 '+Math.round(k*100)+'%';return Sheet.top()===o&&form.isConnected
  });
  if(Sheet.top()!==o||!form.isConnected)return;
  if(!groups.length)return toast('檔案裡沒有符合條件的紀錄，請確認日期與類別');
  if(groups.length===1)DeviceData.preview(groups[0],kind);
  else Sheet.open({title:'選一個資料來源',protected:true,groups,kind,body:()=>h`<p class="note">不同裝置可能記錄同一段時間。這次只匯入一個來源。</p>${groups.map((g,i)=>jump('deviceSource:'+i,'list',g.src,g.rows.length+' 筆'))}`})
 }catch(e){
  if(e.message!=='cancel')toast(e.message==='range'?'記錄筆數較多，請縮短日期區間。':'無法讀取，請確認格式。CSV 請使用指定欄位並小於 8 MB。')
 }finally{o.reading=false;progress.textContent=''}
};
ACTS.deviceSource=i=>{const o=Sheet.top();DeviceData.preview(o.groups[i],o.kind)};
ACTS.sourceSelect=()=>{const els=$$('#modal input[name=pick]'),on=els.some(el=>!el.checked);for(const el of els)el.checked=on};
ACTS.sourceReview=()=>{
 const ctx=Sheet.top();ctx.capture();const picked=[...ctx.selected].map(i=>ctx.preview[i]);
 if(!picked.length)return toast('請選擇要匯入的紀錄');
 ask2('匯入 '+picked.length+' 筆紀錄？','僅儲存選定的'+DeviceData.formats[ctx.kind]+'資料。既有紀錄會保留。','確認匯入',()=>DeviceData.save(ctx,picked),'返回核對')
};
