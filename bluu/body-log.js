'use strict';
/* A shared diary editor. All time, symptoms and readings come from an
   explicit entry. Comparisons never infer a condition or change a reminder. */
(()=>{
 const C=BluuCare,K=BluuKit,H=BluuHome,U=BluuHomeUI,B=BluuBody;
 const {input,check,group,row,select,num,quiet,form,area}=K,{text,values}=H;
 const keys=['symptom','vital','gut'];
 const kinds={
    symptom:['症狀紀錄','BODY DIARY','身體分區','scope'],
    vital:['生理數據','MEASUREMENTS','數據趨勢','tubes'],
    gut:['腸胃日誌','DIGESTIVE DIARY','日常觀察','cocoa']
 };
 const units={
    '心率':['bpm','次/分'],'靜息心率':['bpm','次/分'],'HRV':['ms'],'血壓':['mmHg','kPa'],
    '血氧':['%'],'體溫':['°C','°F'],'血糖':['mg/dL','mmol/L'],'呼吸頻率':['次/分','breaths/min'],
    '步數':['步'],'活動時間':['分鐘','小時'],'步行距離':['km','m','mi']
 };
 const source=['手動量測','穿戴裝置讀值','檢驗報告','醫療院所','其他'];
 const list=(x)=>Array.from(new Set(x.filter(Boolean)));
 const blank=(a,s='')=>[['','未指定'],...list([...a,s])];
 const symptoms=['頭痛','腹部不適','疲倦','暈眩','咳嗽','過敏','皮膚變化','鼻部不適','關節不適','牙齒不適','眼睛不適','其他'];
 const feel=['輕微','中等','明顯','難以描述'];
 const patterns=['這次才有','偶爾','斷斷續續','持續','反覆'];
 const progress=['觀察中','已有變化','已緩解','已就醫','後續追蹤'];
 const stool=CARE_FIELDS.gut[0][2].slice(1);
 const attrs={
   symptom:[['where','身體部位'],['side','側別'],['detail','位置補充'],['pain','不適程度'],['span','持續時間'],['frequency','發生情形'],['repeat','頻率補充'],['course','後續'],['cause','當時的情境'],['visitText','就醫資訊']],
   gut:[['stool','布里斯托分類'],['where','部位'],['pain','不適程度'],['span','持續時間'],['frequency','發生情形'],['meal','相關餐點'],['course','後續']],
   vital:[['metric','自訂項目'],['unit','單位'],['source','資料來源'],['device','量測工具'],['place','量測情境']]
 };
 const parse=x=>{
    const r=String(x.value??'').trim().match(/^([-+]?(?:\d+(?:\.\d+)?|\.\d+))(?:\s*[\/／]\s*(\d+(?:\.\d+)?))?\s*([^\d\s\/／].{0,23})?$/u);
    if(!r)return null;
    const v=r[1],w=r[2],u=(r[3]||'').trim(),unit=String(x.unit||u).trim();
    if(!unit||u&&unit!==u||w&&x.tag!=='血壓'||!w&&x.tag==='血壓')return null;
    // Ignore ranges, ratios, flagged results and free prose in a readout.
    if(u&&(!/^(?:[°%‰µμ℃℉α-ωa-zA-Z\u3400-\u9fff][\p{L}0-9.⁰¹²³⁴⁵⁶⁷⁸⁹·/^%‰μµ°℃℉-]{0,23}|1\/min)$/u.test(u)||/^e[\d+-]/i.test(u)))return null;
    if(u&&/[\u3400-\u9fff]/u.test(u)&&!(/^(度|度C|度F|攝氏|華氏|毫米汞柱|步|次|公尺|公里|公分|秒|小時|分鐘|分|次\/分|次\/分鐘|毫秒|毫克|毫升|小時\/日|公升|吋|微克|千帕|克|公斤)$/u.test(u)))return null;
    const numbers=[v,...(w?[w]:[])].map(Number);
    if(numbers.some(v=>!Number.isFinite(v)||Math.abs(v)>Number.MAX_SAFE_INTEGER))return null;
    if(['自訂','檢驗'].includes(x.tag)&&!x.metric)return null;
    return {numbers,unit,n:x.metric||x.tag}
 };
 const vitalName=x=>x.metric||x.tag;
 const reading=x=>String(x.value||'')+(x.unit&&!String(x.value||'').endsWith(x.unit)?' '+x.unit:'');
 const extra=x=>x.kind==='symptom'?text(x.custom,(x.side||'')+(x.where||''),x.detail,x.pain,x.span,x.frequency,x.repeat,x.course,x.cause,x.visitText):
    x.kind==='gut'?text(x.stool,x.where,x.pain,x.span,x.frequency,x.meal,x.course):text(x.metric,x.unit,x.source,x.device,x.place);
 function history(k){
    return Health.records(k)
 }
 const observed=(k,tag)=>list(history(k).filter(x=>x.tag===tag&&x.metric&&x.unit).map(x=>x.metric)).slice(0,80);
 const observations=x=>h`
    ${group(select('pain','不適程度',blank(feel,x.pain),x.pain),input('span','持續時間',x.span,'text',{ph:'依自己的觀察'}))}
    ${group(select('frequency','發生情形',blank(patterns,x.frequency),x.frequency),select('course','後續',blank(progress,x.course),x.course))}
 `;
 function symptomsForm(x){
    return h`
       ${group(select('tag','症狀類別',list([...symptoms,x.tag]),x.tag||'其他','obCategory'),
         input('custom','自訂症狀名稱',x.custom,'text',{ph:'選填',maxlength:60}))}
       ${group(select('where','身體部位',blank(B.all,x.where),x.where),select('side','位置',blank(B.sides,x.side),x.side))}
       ${input('detail','位置補充',x.detail,'text',{ph:'可寫下更具體的地方'})}
       ${area('value','位置與感受',x.value,'可以寫下當時感受到的變化',800,3,true)}
       ${observations(x)}
       ${input('repeat','頻率補充',x.repeat,'text',{ph:'例如　下午出現兩次'})}
       ${U.details('相關事件與就醫資訊',h`${area('cause','當時的情境',x.cause,'',600,2)}
         ${area('visitText','就醫資訊',x.visitText,'',600,2)}`,!!(x.cause||x.visitText))}
       ${quiet('這裡只記下你的觀察。如果有緊急狀況，請立即向身邊可信任的人求助或聯絡當地緊急服務。')}
    `
 }
 ACTS.obCategory=(v,el)=>{
    const f=el?.form;if(f&&v!=='其他'&&f.elements.custom)f.elements.custom.placeholder='填寫後仍保留原分類'
 };
 function gutForm(x){
    return h`
       ${select('tag','紀錄類別',C.options('gut',x.tag,['餐前感受','排便後感受','其他']),x.tag||'排便')}
       ${area('value','型態或感受',x.value,'用自己的方式描述',800,3,true)}
       ${select('stool','布里斯托排便分類（選填）',blank(stool,x.stool),x.stool)}
       ${input('where','位置',x.where)}
       ${observations(x)}
       ${area('meal','相關餐點（選填）',x.meal,'只記下當天的情況',440,2)}
       ${quiet('分類只用來描述外觀。一起記下餐點與身體感受，方便回顧，不會判斷原因。')}
    `

 }
 const metric=(k,v,u='',old='')=>{
    const custom=['檢驗','自訂'].includes(k),preset=observed('vital',k);
    const hint=units[k]||[];
    return h`
       ${custom?h`${input('metric','項目名稱',old,'text',{maxlength:72,ph:'依檢驗單或自行命名'})}
         ${preset.length?h`<div class="chips">${preset.map((n,i)=>h`<button type="button" class="chip" data-a="obMetric:${i}">${n}</button>`)}</div>`:''}`:''}
       ${input('value',k==='血壓'?'原始讀值（收縮壓 / 舒張壓）':'原始讀值',v,'text',{req:true,maxlength:200,ph:k==='血壓'?'依裝置顯示填入兩個數值，以 / 分開':'原樣輸入讀值或文字'})}
       ${input('unit','單位',u,'text',{maxlength:30,ph:'依照裝置或報告標示'})}
       ${hint.length?h`<div class="chips">${hint.map((v,i)=>h`<button type="button" class="chip" data-a="obUnit:${i}">${v}</button>`)}</div>`:''}
    `
 };
 ACTS.obMetric=i=>{
    const f=$('#modal form');if(!f?.elements.metric)return;
    const a=f.elements,t=a.tag.value,v=observed('vital',t)[+i];
    if(v){
       a.metric.value=v;
       // Different units under the same name must never be silently converted.
       const options=list(history('vital').filter(x=>x.tag===t&&x.metric===v).map(x=>x.unit));
       if(options.length===1&&!a.unit.value)a.unit.value=options[0]
    }
 };
 ACTS.obUnit=i=>{
    const a=$('#modal form')?.elements,u=units[a?.tag?.value]?.[+i];
    if(a?.unit&&u)a.unit.value=u
 };
 function vitalForm(x){
    const tag=x.tag||'心率',p=parse(x);
    const presentUnit=x.unit||p?.unit||'';
    const value=x.unit||!p?x.value:String(x.value||'').trim().slice(0,-p.unit.length).trim();
    return h`
      ${select('tag','紀錄項目',C.options('vital',tag,Object.keys(units)),tag,'obVitalType')}
      <div id="obMetricFields" data-key="${tag}">${metric(tag,value,presentUnit,x.metric)}</div>
      ${group(select('source','資料來源',blank(source,x.source),x.source||(!x.id?'手動量測':'')),input('device','量測工具（選填）',x.device||x.src,'text',{maxlength:120}))}
      ${input('place','量測情境',x.place)}
      ${quiet('請依原始紀錄填入單位。只有能確認單位的數值才會繪出趨勢。報告中的文字、符號和範圍會保留在日誌。')}
    `
 }
 ACTS.obVitalType=(k,el)=>{
    const owner=el?.form,node=owner?.querySelector('#obMetricFields');
    if(!node||node.dataset.key===k)return;
    const a=owner.elements,store=owner._readings??=new Map();
    store.set(node.dataset.key,[a.value.value,a.unit.value,a.metric?.value||'']);
    node.dataset.key=k;
    node.innerHTML=val(metric(k,...(store.get(k)||['',''])));a.value.focus()
 };
 function validate(k,v,f,x){
    const r={...C.checkWhen(v),tag:values(v.tag,80),value:values(v.value,k==='vital'?200:800),note:values(v.note,3000)};
    K.ensure(r.tag,'請選取紀錄類別。');K.ensure(r.value,'請寫下想記錄的內容。');
    for(const [a] of attrs[k])r[a]=values(v[a],['cause','visitText','meal'].includes(a)?600:160);
    if(k==='vital'){
       if(['檢驗','自訂'].includes(r.tag)&&!r.metric&&(!x.id||x.metric||x.tag!==r.tag))throw Error('請填寫項目名稱，以便日後作比較。');
       if(r.tag==='血壓'&&(!x.id||r.value!==x.value||x.tag!==r.tag)&&!/^\d+(?:\.\d+)?\s*[/／]\s*\d+(?:\.\d+)?$/u.test(r.value))throw Error('請依原始顯示輸入收縮壓和舒張壓，兩個數值以 / 分開。');
       if(x.src&&['tag','value','unit','source','d','t'].some(a=>(x[a]||'')!==r[a])){
          r.modified=true
       }
    }
    if(k==='symptom')r.custom=values(v.custom,60);
    return r
 }
 const forms={symptom:symptomsForm,gut:gutForm,vital:vitalForm};
 function edit(k,id,preset){
    if(!keys.includes(k))return;
    if(!preset||typeof preset!=='object'||preset instanceof Element)preset={};
    return C.pageForm(k,id,preset,{n:JOURNALS[k][0],body:x=>h`${C.dt(x)}${forms[k](x)}${C.free(x)}`,
       read:(v,f,x)=>validate(k,v,f,x),afterSave:r=>{
          const obj=window.BluuObservations;
          obj.reset(k);obj.state[k].day=r.d
       }})
 }
 for(const k of keys)C.register(k,{handles:()=>true,edit:(id,preset)=>edit(k,id,preset)});
 window.BluuBodyLog={kinds,keys,attrs,forms,history,extra,reading,vitalName,parse,edit,units,patterns,stool,feel,validate}
})();
