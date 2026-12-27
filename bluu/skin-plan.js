'use strict';
(()=>{
 const B=BluuSkin,D=BluuGoods,H=BluuHome,U=BluuHomeUI,K=BluuKit,C=BluuCare,T=BluuTravel,L=BluuINCI;
 const {input,num,select,area,check,group,row,attr,quiet,tag,empty,link,form}=K;
 const {text,stamp,fmt,event,put,checkDate,values,sort,clean,matches}=H;
 const {tiny,entry,line,details,history,trash,pics,editFoot,attempt}=U;
 const {state,view,route,action,record,get,products,kindOf,designOf,done,reset,choose,focus,dates,fields,allRows,guard,page,actionIcon,guide}=B;
 // Each time of day has one versioned order. A check-in is an explicit
 // journal entry with snapshots. It never changes quantity or expiry.
 const labels={am:'早晨',pm:'晚間'},tagFor=k=>labels[k]+'保養';
 const valid=(id,a)=>Object.hasOwn(labels,id)&&a?.id===id&&Array.isArray(a.steps)&&a.steps.length<=64
   &&new Set(a.steps.map(x=>x?.id)).size===a.steps.length
   &&a.steps.every(x=>T.validId(x?.id)&&typeof x.n==='string'&&x.n.length>0&&x.n.length<=120&&typeof x.detail==='string'&&x.detail.length<=520&&(!x.ref||T.validId(x.ref)));
 const read=k=>{const a=DB.get('skinPlan',k);return valid(k,a)?a:null};
 const stepsFor=k=>read(k)?.steps||[];
 function save(k,src,arr){
    const data={id:k,steps:arr,updated:Date.now()};
    if(read(k)!==src)throw Error('流程已經變更，請重新開啟。');
    if(!valid(k,data))throw Error('請確認欄位，每個時段最多 64 個步驟。');
    if(!Vault.commit([['skinPlan/'+k,data]]))throw Error('沒有儲存變更，請查看儲存空間。');
    state.morning=k
 }
 const order=(k,s,n)=>{
    const src=read(k);if(!src)return;
    const steps=[...src.steps],i=steps.findIndex(x=>x.id===s);
    if(i<0||i+n<0||i+n>=steps.length)return;
    steps.splice(i+n,0,steps.splice(i,1)[0]);
    save(k,src,steps);UI.render()
 };
 const checkStock=x=>!x?'已移出梳妝台':x.closed||!x.q?'這批已用完':H.days(H.expires(x))<=0?'請確認效期':'';
 const completed=(k,d=today())=>new Set(Health.records('skin',d).filter(x=>x.plan===k).flatMap(x=>Array.isArray(x.steps)?x.steps.map(y=>y.id):[]));
 const stepRow=(x,i,list,k,checked,small=false)=>{
    const product=get(x.ref),tip=x.ref?checkStock(product):'';
    return h`<div class="skStep${checked?' skDone':''}">
      <button data-a="skStepForm:${k}:${x.id}" class="skOpenStep">
       <i>${checked?ic('check'):String(i+1).padStart(2,'0')}</i>
       ${product?tiny(product):''}
       <span><strong>${x.n}</strong>${product?h`<small>${text(product.brand,product.n)}</small>`:''}
       ${x.detail&&!small?h`<small>${x.detail}</small>`:''}
       ${tip?h`<em>${tip}</em>`:''}</span></button>
      ${small?icoBtn('skStepForm:'+k+':'+x.id,'right','查看步驟'):h`<div class="skArrows">
        ${i?icoBtn('skMove:'+k+':'+x.id+':-1','left','往上移'):''}${i<list.length-1?icoBtn('skMove:'+k+':'+x.id+':1','right','往下移'):''}</div>`}
      </div>`
 };
 const tabBar=k=>U.tabs([['am','早晨','sun'],['pm','晚間','moon']],k,'skPlan','skPlanTabs');
 const content=(k,small=false)=>{
    const list=stepsFor(k),status=completed(k);
    return h`<div class="skRoutine">
       ${(small?list.slice(0,4):list).map((x,i)=>stepRow(x,i,list,k,status.has(x.id),small))}
       ${small&&list.length>4?btn(route('plan'),'另有 '+(list.length-4)+' 個步驟','g sm','right'):''}
       ${!list.length?h`<div class="skNoDiary">${img(k==='am'?'hm_sun':'hm_jar')}
         <div><b>安排${labels[k]}照護</b><p>選用熟悉的產品，或先記一個簡單的步驟。</p></div></div>`:''}
       ${row(btn('skStepForm:'+k,'新增步驟',list.length?'s sm':'sm','plus'),small&&list.length?'':btn('skDraft:'+k,'整理草稿','s sm','spark'),list.length?btn('skDone:'+k,'記下做過的步驟','sm','check'):'')}
     </div>`
 };
 const overview=()=>h`${head2('我的照護流程',route('plan'),'編輯流程')}${tabBar(B.morning())}${content(B.morning(),true)}`;
 const edit=(k,id)=>{
   if(!Object.hasOwn(labels,k))return;
   const src=read(k),items=src?.steps||[],before=items.find(x=>x.id===id);
   if(id&&!before)return;
   const x=before||{},p=get(x.ref);
   const options=products(true).filter(t=>t.id===x.ref||!t.closed);
   const inactive=x.ref&&!p;
   form((before?'編輯':'新增')+labels[k]+'步驟',()=>h`
      ${input('n','步驟名稱',x.n,'text',{ph:'例如　洗臉',req:true})}
      ${select('ref','使用的產品',[['','不連結產品'],...(inactive?[[x.ref,'原產品已移除，請重新選擇']]:[]),...options.map(t=>[t.id,B.idLabel(t)])],x.ref||'')}
      ${area('detail','簡短備註',x.detail,'依產品標示與既有的照護安排填寫',520,3)}
      ${quiet('這裡的步驟會留在一般本機設定。私人感受可放到能上鎖的肌膚日誌。')}`,v=>{
         if(v.ref&&!get(v.ref))throw Error('請重新選擇產品或取消連結。');
         const step={id:before?.id||uid('sc'),n:K.ensure(v.n),detail:values(v.detail,520),ref:v.ref};
         const arr=before?items.map(y=>y.id===id?step:y):[...items,step];
         save(k,src,arr);done('流程已更新')
      },{protected:true,extra:()=>h`${before?btn('skStepRemove:'+k+':'+x.id,'移除','s','trash'):''}${p?btn('skInfo:'+p.id,'產品','s','cosmetic'):''}`})
 };
 ACTS.skStepForm=(k,id)=>edit(k,typeof id==='string'?id:'');
 ACTS.skStepRemove=(k,id)=>{
    const src=read(k);if(!src?.steps.find(x=>x.id===id))return;
    ask2('移除這個步驟？','以前的使用紀錄會保留。','移除',()=>attempt(()=>{
       save(k,src,src.steps.filter(x=>x.id!==id));done('步驟已移除')
    }))
 };
 ACTS.skMove=(k,id,d)=>attempt(()=>order(k,id,Math.sign(+d)));
 ACTS.skPlan=k=>{if(Object.hasOwn(labels,k)){state.morning=k;UI.render()}};
 const snapshot=x=>({id:x.id,n:x.n,ref:x.ref||''});
 const used=x=>({id:x.id,n:x.n,brand:x.brand||'',spec:x.spec||'',kind:kindOf(x)});
 const use=(k)=>guard(()=>{
    const src=read(k),list=src?.steps||[],checked=completed(k);
    if(!list.length)return;
    form('記下'+labels[k]+'照護',()=>h`
      ${quiet('只勾選確實做過的步驟。這份日誌不會自動扣除任何庫存。','book')}
      ${list.map(x=>check('pick',text(x.n,get(x.ref)?.n,checked.has(x.id)?'今日已有紀錄':''),false,x.id))}
      ${C.dt()}${input('value','感受或摘要','','text',{maxlength:200})}
      ${C.free(null,'其他觀察')}
      `,async(v,f,o)=>{
        const ids=C.ticks(f,'pick'),selected=list.filter(x=>ids.includes(x.id));
        if(!selected.length)throw Error('請選擇這次實際做過的步驟。');
        if(!C.active(o,'skin')||src!==read(k))throw Error('資料已變更，請重新開啟。');
        const ref=K.uniq(selected.map(y=>y.ref)),uses=ref.map(get).filter(Boolean).map(used);
        if(ref.length!==uses.length)throw Error('這些步驟有產品已移出梳妝台。請先調整流程。');
        const data={...C.checkWhen(v),kind:'skin',tag:tagFor(k),plan:k,steps:selected.map(snapshot),uses,product:uses.map(x=>x.n).join('、'),note:v.note,value:values(v.value)||selected.map(x=>x.n).join('、').slice(0,200),id:uid('j')};
        if(!await Vault.save(data.id,data)||!C.active(o,'skin'))return;
        state.date=v.d;done();savedMark()
      },{protected:true,button:'確認儲存'})
 });
 ACTS.skDone=use;
 const bases={am:[['清潔','卸妝清潔'],['保濕','乳霜'],['白天防護','防曬']],pm:[['清潔','卸妝清潔'],['保濕','乳霜']]};
 const prepare=k=>{
    const before=stepsFor(k),choices=[];
    for(const [title,kind] of bases[k]||[]){
       if(before.some(y=>y.n===title||kindOf(get(y.ref))===kind))continue;
       const matches=products().filter(x=>kindOf(x)===kind&&!checkStock(x))
          .sort((a,b)=>(!!b.favorite-!!a.favorite)||Number(!!b.open)-Number(!!a.open));
       if(matches.length)choices.push({n:title,kind,options:matches,ref:matches[0].id})
    }
    return choices
 };
 const cloudProposal=async(k,choices)=>{
    // Even when connected, no personal identifiers, health fields, names
    // or text from packages leave this device. Only validate index choices.
    const rows=choices.map((x,i)=>({slot:i,category:x.kind,items:x.options.slice(0,5).map(p=>({opened:!!p.open,favorite:!!p.favorite}))}));
    const a=await AI.json('Select one index per category for a '+(k==='am'?'morning':'evening')+' personal checklist. Prefer favorites and open items. Do not introduce advice. Reply in a JSON object with indices in the same order, {"indices":[0,0]}. Input '+JSON.stringify(rows),{cache:false,maxTokens:100});
    if(!Array.isArray(a?.indices)||a.indices.length!==rows.length||a.indices.some((n,i)=>!Number.isInteger(n)||!rows[i].items[n]))throw Error('invalid');
    return choices.map((x,i)=>({...x,ref:x.options[a.indices[i]].id}))
 };
 function draft(k){
   const src=read(k),choices=prepare(k);
   if(!choices.length)return Sheet.open({title:'整理'+labels[k]+'流程',protected:true,body:()=>h`${quiet('在現有的清潔、保濕'+(k==='am'?'和防曬':'')+'用品中，沒有適合新增到這份流程的品項。可以手動新增任何步驟。')}
    ${btn('skStepForm:'+k,'自行新增','wide','plus')}`});
   const review=(arr,method)=>{
     form(labels[k]+'流程草稿',()=>h`
       ${quiet(method+' · 勾選想加入的步驟。已有的順序會完整保留。')}
       ${arr.map((x,i)=>h`<section class="skPick">
         ${check('pick',x.n,false,String(i))}
         ${select('product'+i,'從梳妝台挑選',x.options.map(y=>[y.id,B.idLabel(y)]),x.ref)}</section>`)}
       ${quiet('只整理已登記的一般用品。請核對原標示與自己平時的安排。') }`,(v,f)=>{
        const picks=C.ticks(f,'pick'),chosen=arr.filter((x,i)=>picks.includes(String(i)));
        if(!chosen.length)throw Error('請勾選想加入的步驟。');
        const steps=chosen.map(x=>{
           const id=v['product'+arr.indexOf(x)],p=x.options.find(y=>y.id===id);
           if(!p||get(id)!==p||checkStock(p))throw Error('產品資料已變更，請重新選擇。');
           return {id:uid('sc'),ref:p.id,n:x.n,detail:''}
        });
        save(k,src,[...src?.steps||[],...steps]);done('已加入 '+steps.length+' 個步驟')
       },{protected:true,button:'加入勾選步驟',icon:'plus'})
   };
   if(!AI.ok)return review(choices,'依現有用品在本機整理');
   form('整理方式',()=>h`${select('engine','選擇方式',[['device','本機整理'],['online','連接的 AI']],'device')}
       ${quiet('如選擇 AI，這次只發送早晚時段、產品類別、已開封與喜愛標誌。產品名稱、相片和健康紀錄都留在本機。','safePin')}
       ${check('allow','同意這次送出上述欄位')}`,async(v,f,o)=>{
         const cloud=v.engine==='online';
         if(cloud&&!v.allow)throw Error('請先同意，或改用本機整理。');
         let output=choices,title='本機整理';
         if(cloud)try{output=await cloudProposal(k,choices);title='AI 整理'}catch{title='AI 未完成，已改用本機整理'}
         if(!o.closed&&Sheet.top()===o)review(output,title)
       },{protected:true,button:'預覽草稿'})
 }
 ACTS.skDraft=draft;
 view.plan=()=>{
    const k=B.morning(),rows=allRows().filter(x=>x.plan===k||x.tag===tagFor(k));
    return h`<section class="skColumns"><div>${head2('我的照護流程','remindNew:skin','新增提醒')}${tabBar(k)}
     ${content(k)}
     ${quiet('點選步驟可修改或移除。使用右側箭頭排序。空瓶和已到期限的用品會標記提醒。','info')}
      </div><div>${head2('最近的'+labels[k]+'紀錄',route('diary'),'日誌')}
        ${Vault.locked('skin')?C.gate('skin'):Health.list(rows.slice(0,6))}
        ${jump(route('shelf'),'hmRack','我的梳妝台','調整用品與開封日')}
        ${jump('skBasics','book','日常照護小筆記')}</div></section>`
 };
 B.plans={read,valid,stepsFor,used,completed,tagFor,overview,prepare,checkStock}
})();
