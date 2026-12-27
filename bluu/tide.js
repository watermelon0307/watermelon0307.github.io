'use strict';
// Each date is a user assertion. A range is only drawn when both ends are
// unambiguous, and the estimate is never copied to the journal or reminders.
window.BluuTide=(()=>{
 const C=BluuCare,K=BluuKit,H=BluuHome,U=BluuHomeUI,T=BluuTravel;
 const {input,area,num,group,check,select,form,quiet,row,tag}=K;
 const {text,fmt,values}=H,key='period',start='經期開始',end='經期結束',supply='用品',temp='基礎體溫';
 const names=[start,end,'流量','症狀','疼痛','心情',temp,'分泌物','自訂觀察',supply];
 const blanks=a=>[['','不指定'],...a],opts=(s,v)=>K.uniq([...s.split(' '),v].filter(Boolean));
 const ranges=['很少','偏少','普通','偏多','很多'],pains=['沒有','輕微','中等','明顯'];
 const clean=s=>String(s??'').normalize('NFKC').toLowerCase().replace(/\s+/g,'');
 const init=()=>({view:'cal',d:today(),month:today(),q:'',category:'',a:'',b:'',n:20,focus:''});
 let state=init();
 const reset=()=>{state=init()};
 const read=()=>Health.records(key).filter(x=>T.date(x.d));
 const active=()=>!Vault.locked(key);
 const entries=(a,d,kind)=>a.filter(x=>x.d===d&&x.tag===kind);
 const calc=(arr,now=today())=>{
    const days=new Map(),opening=[],closing=[],orphan=[],collisions=[];
    for(const x of arr){
       if(![start,end].includes(x.tag)||!T.date(x.d)||x.d>now)continue;
       const m=days.get(x.d)||{begin:0,stop:0};
       m[x.tag===start?'begin':'stop']++;
       days.set(x.d,m)
    }
    const periods=[];
    let current='';
    for(const d of [...days.keys()].sort()){
       const m=days.get(d);
       if(m.begin>1||m.stop>1)collisions.push(d);
       if(m.begin){
          if(current)orphan.push([current,start]);
          current=d;opening.push(d)
       }
       if(m.stop){
          closing.push(d);
          if(current){periods.push({a:current,b:d,n:T.diff(current,d)+1});current=''}
          else orphan.push([d,end])
       }
    }
    if(current)orphan.push([current,start]);
    const intervals=opening.slice(1).map((d,i)=>({a:opening[i],b:d,n:T.diff(opening[i],d)}));
    const recent=intervals.slice(-6).map(x=>x.n),last=opening.at(-1)||'';
    let forecast=null;
    if(recent.length>=2){
       const a=T.shift(last,Math.min(...recent)),b=T.shift(last,Math.max(...recent));
       if(T.date(a)&&T.date(b))forecast={a,b,elapsed:now>b}
    }
    return {opening,closing,periods,intervals,recent,last,unclosed:current,orphan,collisions,forecast}
 };
 const stockId=x=>clean(x.product)+'/'+x.packUnit;
 // Only explicit counts are used, including zero. Editing history cannot
 // invent a consumption event or overwrite a newer inventory check.
 const stocks=a=>{
    const m=new Map();
    for(const x of a.filter(r=>r.tag===supply&&r.product&&r.count!==''&&Number.isInteger(+r.count)&&+r.count>=0)
      .sort((x,y)=>(y.d+y.t).localeCompare(x.d+x.t)||(y.changed||0)-(x.changed||0))){
       const id=stockId(x);
       if(!m.has(id))m.set(id,[]);
       m.get(id).push(x)
    }
    return [...m.values()]
 };
 const low=x=>x.floorCount!==''&&x.floorCount!=null&&+x.count<=+x.floorCount;
 const body=x=>text(x.flow&&'流量 '+x.flow,x.tone,x.pain&&'不適 '+x.pain,x.place,
    Array.isArray(x.feelings)?x.feelings.join('、'):'',x.vibe&&'心情 '+x.vibe,
    x.tempSource,x.custom,x.noteType,x.storageArea,x.floorCount!=null&&x.floorCount!==''?'補充提醒 '+x.floorCount+(x.packUnit||''):'');
 const extra=x=>text(body(x),x.detail&&x.value!==x.detail?x.detail:'');
 const search=(s=state)=>read().filter(x=>(!s.category||s.category===x.tag)&&(!s.a||x.d>=s.a)&&(!s.b||x.d<=s.b)
    &&(!s.q||clean(text(x.tag,x.value,extra(x),x.note)).includes(clean(s.q))));
 const selectDay=d=>{state.d=d;state.month=d};
 const choose=(d,view)=>{selectDay(d);state.view=view||'cal';state.focus='';state.n=20};
 const sync=(f)=>{
    const n=f.elements.namedItem('tag').value;
    for(const box of $$('[data-tided]',f)){
       const list=box.dataset.tided.split(' ');
       const visible=list[0]==='!'?!list.includes(n):list.includes(n);
       box.hidden=!visible;
       for(const input of $$('input,select,textarea',box))input.disabled=!visible
    }
    const text=$('.tdDiaryName',f);
    if(text)text.textContent=n===temp?'數值以自己的紀錄為準。換算或比較時請先核對單位與測量位置。':
       n===supply?'只記錄這次確認的剩餘量。同名、同單位會沿用原有歷史。':'每項都可按自己的感受填寫。'
 };
 const fields=(x)=>{
    const box=(wh,inner)=>h`<div data-tided="${wh}">${inner}</div>`;
    const band=x.tag||'流量';
    const oldSupply=x.tag===supply&&!x.product,oldTemp=x.tag===temp&&!x.tempValue;
    const textOnly=x.value&&(!x.tideV||oldSupply||oldTemp)?x.value:'';
    const prefill=x.detail??textOnly;
    return h`<div class="tdFields">
       ${select('tag','紀錄類別',K.uniq([...names,band]),band,'tdForm')}
       ${x.dateOnly?input('d','日期',x.d,'date',{req:true,max:today()}):C.dt(x)}
       <p class="tdDiaryName"></p>
       ${box(supply,h`${input('product','用品名稱',x.product||'','text',{req:!oldSupply,ph:'例如 日用衛生棉',maxlength:64})}
           ${group(num('count','剩餘量',x.count??'',{step:1,max:999999,req:!oldSupply}),
                select('packUnit','單位',opts('片 個 件 包 盒 組',x.packUnit),x.packUnit||'片'))}
           ${group(num('floorCount','剩幾件提醒補充',x.floorCount??'',{step:1,max:999999}),
                  input('storageArea','存放位置',x.storageArea,'text',{maxlength:70}))}
           ${quiet('補充提示只在月汐裡顯示。需要定時提醒，可另外設定不含私密內容的名稱。')}`)}
       ${box(temp,h`${group(num('tempValue','測量值',x.tempValue??'',{min:0,max:999,req:!oldTemp,step:'.01'}),select('tempUnit','原始單位',['°C','°F'],x.tempUnit||'°C'))}
        ${input('tempSource','測量位置或裝置',x.tempSource,'text',{maxlength:90})}`)}
       ${box('自訂觀察',input('custom','追蹤項目',x.custom,'text',{req:true,maxlength:70}))}
       ${box('! 用品 基礎體溫',h`
          ${group(select('flow','主觀流量',blanks(K.uniq([...ranges,x.flow].filter(Boolean))),x.flow),
            select('tone','顏色',blanks(opts('淡紅 鮮紅 深紅 褐色 其他',x.tone)),x.tone))}
          ${group(select('pain','不適程度',blanks(K.uniq([...pains,x.pain].filter(Boolean))),x.pain),
             input('place','不適位置',x.place,'text',{maxlength:100}))}
          ${C.choices('feelings','當時的感受',opts('腹部不適 頭痛 腰痠 疲倦 腹脹 睡意 其他'),x.feelings||[])}
          ${select('vibe','心情',blanks(opts('平靜 開心 疲倦 擔心 煩躁 低落 其他',x.vibe)),x.vibe)}
       `)}
       ${area('detail','觀察內容',prefill,'其他感受或狀況',2000,2)}
       ${C.free(x,'私人備註',3000,2)}
    </div>`
 };
 const validInt=x=>x!==''&&Number.isInteger(Number(x))&&Number(x)>=0&&Number(x)<=999999;
 function checkRow(v,f,x){
    const dateOnly=!!x.dateOnly;
    const d=dateOnly?v.d:C.checkWhen(v).d,t=dateOnly?'':v.t;
    if(!T.date(d)||d>today())throw Error('請確認實際紀錄日期。');
    const n=v.tag;
    if(!n||!names.includes(n)&&n!==x.tag)throw Error('請先確認類別。');
    if([start,end].includes(n)&&entries(read(),d,n).some(r=>r.id!==x.id)&&!(x.id&&n===x.tag&&d===x.d))throw Error('這一天已有一筆'+n+'紀錄，可從日曆點進去修改。');
    const data={d,t,tag:n,dateOnly,tideV:1,flow:'',tone:'',pain:'',place:'',feelings:[],vibe:'',
        tempValue:'',tempUnit:'',tempSource:'',custom:'',product:'',count:'',floorCount:'',packUnit:'',storageArea:'',
        changed:Date.now(),detail:values(v.detail,2000),note:values(v.note,3000)};
    if(n===supply){
       const product=values(v.product,64);
       if(product||v.count!==''){
          if(!product||!validInt(v.count)||v.floorCount!==''&&!validInt(v.floorCount))throw Error('請確認名稱、剩餘數量與補充提醒。');
          Object.assign(data,{product,packUnit:values(v.packUnit,8),count:String(+v.count),floorCount:v.floorCount===''?'':String(+v.floorCount),storageArea:values(v.storageArea,70)})
       }else if(!x.id||x.product||x.tag!==supply)throw Error('請確認用品及實際剩餘數量。')
    }else if(n===temp){
       if(v.tempValue!==''){
          if(!Number.isFinite(+v.tempValue)||+v.tempValue<0||+v.tempValue>999||!['°C','°F'].includes(v.tempUnit))throw Error('請核對體溫與單位。');
          Object.assign(data,{tempValue:String(v.tempValue),tempUnit:v.tempUnit,tempSource:values(v.tempSource,90)})
       }else if(!x.id||x.tempValue||x.tag!==temp)throw Error('請輸入實際的測量值。')
    }else{
       Object.assign(data,{flow:v.flow||'',tone:v.tone||'',pain:v.pain||'',place:values(v.place,100),feelings:C.ticks(f,'feelings'),vibe:v.vibe||'',
          custom:n==='自訂觀察'?values(v.custom,70):''});
       if(n==='自訂觀察'&&!data.custom)throw Error('請填寫想追蹤的項目。')
    }
    const summary=n===supply&&data.product?data.product+' '+data.count+data.packUnit:
       n===temp&&data.tempValue?data.tempValue+' '+data.tempUnit:
       data.custom||data.flow||data.pain||data.feelings.join('、')||data.vibe||data.tone||data.place;
    data.value=summary||data.detail||'';
    if(![start,end].includes(n)&&!data.value&&!data.note)throw Error('請先記下想保留的內容。');
    return data
 }
 function edit(id='',preset={}){
    const k=typeof preset==='object'&&preset&&!preset.nodeType?preset:{};
    return C.pageForm(key,id,k,{body:fields,read:checkRow,after:f=>sync(f),
       afterSave:x=>choose(x.d,x.tag===supply?'stock':'cal')})
 }
 C.register(key,{handles:()=>true,edit});
 ACTS.tdForm=(_value,el)=>sync(el.form);


 // Dates without exact times are legitimate. Use two ordinary journal rows
 // so existing backup, timeline and release tools see identical boundaries.
 const checkBounds=(a,b,items=read())=>{
    if(!T.date(a)||!T.date(b)||a>b||b>today())throw Error('請輸入已發生的起迄日期，結束日不能早於開始日。');
    const known=items.filter(x=>[start,end].includes(x.tag));
    if(known.some(x=>x.d>=a&&x.d<=b)||calc(known).periods.some(x=>x.a<=b&&x.b>=a))
        throw Error('這段期間已有起迄紀錄，請從日曆查看並修改。')
 };
 const saveRange=async(a,b,dialog)=>{
    if(!C.active(dialog,key))return;
    checkBounds(a,b);
    const epoch=Vault.epoch,secret=Vault.open.get(key);
    const pair=[a,b].map((d,i)=>({kind:key,id:uid('j'),tag:i?end:start,d,t:'',value:'',note:'',dateOnly:true,tideV:1}));
    const made=await Promise.all(pair.map(async x=>['care/'+x.id,secret?await Vault.encrypted(key,x.id,x,secret):x]));
    if(!C.active(dialog,key)||epoch!==Vault.epoch||secret!==Vault.open.get(key)||Vault.has(key)!==!!secret)return;
    if(DB.outdated())throw Error('資料已在其他頁面更新。重新整理後再試一次。');
    checkBounds(a,b);
    if(!Vault.commit(made))throw Error('儲存空間不足，這次沒有建立紀錄。');
    if(secret)for(const x of pair)Vault.records.set(x.id,x);
    Sheet.closeAll(true);choose(b);UI.render();savedMark()
 };
 const openPair=()=>form('補登完整經期',()=>h`
    ${quiet('只登記已確認的兩個日期。若其中一天已有紀錄，請回到日曆單獨補上另一天。','cal')}
    ${group(input('since','實際開始日',state.d<=today()?state.d:'','date',{max:today(),req:true}),
       input('through','實際結束日','','date',{max:today(),req:true}))}
    <p class="tdPair" aria-live="polite"></p>
    ${check('verified','我已確認這兩個日期')}
    `,(v,f,o)=>{
        checkBounds(v.since,v.through);
        if(!v.verified)throw Error('請先確認實際日期。');
        return saveRange(v.since,v.through,o)
    },{protected:true,button:'儲存起迄兩筆紀錄',after:f=>{
      f.oninput=()=>{const a=f.elements.since.value,b=f.elements.through.value;
        $('.tdPair',f).textContent=T.date(a)&&T.date(b)&&a<=b&&b<=today()?'從 '+a+' 到 '+b+'，含首尾共 '+(T.diff(a,b)+1)+' 天。':''}
    }});
 const newItem=(n='流量',d=state.d)=>{
    if(d>today())return toast('只能登記已發生的日期。');
    const old=[start,end].includes(n)&&entries(read(),d,n)[0];
    edit(old?.id||'',{tag:n,d})
 };
 ACTS.tdPair=()=>C.guard(key,openPair);
 ACTS.tdNew=(n,d)=>{if(names.includes(n))C.guard(key,()=>newItem(n,T.date(d)?d:state.d))};
 ACTS.tdDay=d=>{if(!active()||!T.date(d))return;choose(d);UI.render()};
 ACTS.tdMonth=step=>{if(!active())return;choose(C.shiftMonth(state.month||today(),step));UI.render()};
 ACTS.tdTab=v=>{if(!active())return;state.view=v;state.n=20;UI.render()};
 ACTS.tdMore=()=>{state.n+=28;UI.render()};
 ACTS.tdStock=id=>{
    if(!active())return;
    const x=C.find(key,id);
    if(!x?.product)return;
    edit('',{tag:supply,d:today(),t:nowHM(),product:x.product,packUnit:x.packUnit,
       floorCount:x.floorCount,storageArea:x.storageArea})
 };
 ACTS.tdHistory=id=>{
    if(!active())return;
    const x=read().find(r=>r.id===id);
    if(!x)return;
    state.focus=state.focus===id?'':id;UI.render()
 };
 ACTS.tdOut=()=>{
    if(!active())return;
    const items=state.view==='log'?search():read().filter(x=>x.tag!==supply);
    if(!items.length)return toast('目前沒有可匯出的紀錄。');
    BluuDossier.subset(key,items)
 };
 ACTS.tdFind=()=>{
    if(!active())return;
    const s=state;
    form('尋找月汐紀錄',()=>h`
        ${input('q','包含文字',s.q,'search',{ph:'項目、感受或私人備註'})}
        ${select('category','紀錄類別',[['','全部類別'],...K.uniq([...names,...read().map(x=>x.tag)])],s.category)}
        ${group(input('a','從',s.a,'date'),input('b','到',s.b,'date'))}
        ${quiet('搜尋條件只保留在這次畫面裡。離開月汐或鎖定後會清除。','lock')}`,(v,f,o)=>{
           if(!C.active(o,key)||s!==state)return;
           if(v.a&&!T.date(v.a)||v.b&&!T.date(v.b)||v.a&&v.b&&v.a>v.b)throw Error('請核對搜尋日期。');
           Object.assign(s,{view:'log',q:values(v.q,120),a:v.a,b:v.b,category:v.category,n:20});
           Sheet.close();UI.render()
        },{protected:true,button:'搜尋',icon:'search'})
 };
 ACTS.tdClear=()=>{Object.assign(state,{q:'',category:'',a:'',b:'',n:20});UI.render()};
 const leave=()=>reset();
 document.addEventListener('visibilitychange',()=>{
    if(document.hidden)leave();
    else if(UI.tab==='health'&&UI.sub===key&&!Sheet.st.length)UI.soft()
 });
 window.addEventListener('pagehide',leave);
 return {start,end,key,supply,temp,names,ranges,pains,read,active,reset,calc,stocks,low,extra,body,search,selectDay,edit,entries,checkBounds,saveRange,leave,get state(){return state}}
})();
