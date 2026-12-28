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
    const list=stepsFor(k),allowed=!Health.hidden('skin'),locked=Vault.locked('skin');
    const status=!allowed||locked||BluuView.withheld()?null:completed(k);
    const count=status?list.reduce((n,x)=>n+Number(status.has(x.id)),0):0;
    const hasNext=status&&count<list.length;
    return h`<div class="skRoutine">
       ${list.length&&status?h`<div class="scProgress">${K.progress(count,list.length,'今日已記錄步驟')}
         <span>已記錄 ${count} / ${list.length}</span></div>`:''}
       ${(small?list.slice(0,3):list).map((x,i)=>stepRow(x,i,list,k,status?.has(x.id),small))}
       ${small&&list.length>3?btn(route('plan'),'再看 '+(list.length-3)+' 個步驟','g sm','right'):''}
       ${!list.length?h`<div class="scEmpty">${img(k==='am'?'hm_sun':'hm_jar')}
         <div><b>安排${labels[k]}照護</b><small>從自己熟悉的步驟開始</small></div></div>`:''}
       ${list.length&&allowed?row(btn('skWalk:'+k,hasNext&&count?'繼續照護':'逐步查看','sm','play'),btn('skDone:'+k,'記錄步驟','s sm','check')):''}
       ${small&&list.length?'':row(btn('skStepForm:'+k,'新增步驟',list.length?'s sm':'sm','plus'),btn('skDraft:'+k,'整理草稿','s sm','spark'))}
     </div>`
 };
 const overview=()=>h`<div class="scTitle">${head2('我的照護',route('plan'),'編輯流程')}${tabBar(B.morning())}</div>${content(B.morning(),true)}`;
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
      ${quiet('步驟未加密，私人感受請存上鎖日誌')}`,v=>{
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
 const use=(k,selectedIds=new Set())=>guard(()=>{
    const src=read(k),list=src?.steps||[],checked=completed(k);
    if(!list.length)return;
    form('記下'+labels[k]+'照護',()=>h`
      ${quiet('只勾選做過的步驟，不會扣庫存','book')}
      ${list.map(x=>check('pick',text(x.n,get(x.ref)?.n,checked.has(x.id)?'今日已有紀錄':''),selectedIds.has(x.id),x.id))}
      ${C.dt()}${input('value','感受或摘要','','text',{maxlength:200})}
      ${C.free(null,'其他觀察')}
      `,async(v,f,o)=>{
        const ids=C.ticks(f,'pick'),selected=list.filter(x=>ids.includes(x.id));
        if(!selected.length)throw Error('請選擇這次實際做過的步驟。');
        if(!C.active(o,'skin')||src!==read(k))throw Error('資料已變更，請重新開啟。');
        const ref=K.uniq(selected.map(y=>y.ref)),uses=ref.map(get).filter(Boolean).map(used);
        if(ref.length!==uses.length)throw Error('有產品已移出，請先調整流程');
        const data={...C.checkWhen(v),kind:'skin',tag:tagFor(k),plan:k,steps:selected.map(snapshot),uses,product:uses.map(x=>x.n).join('、'),note:v.note,value:values(v.value)||selected.map(x=>x.n).join('、').slice(0,200),id:uid('j')};
        if(!await Vault.save(data.id,data)||!C.active(o,'skin'))return;
        state.date=v.d;done();savedMark()
      },{protected:true,button:'確認儲存'})
 });
 ACTS.skDone=k=>use(k);
 // A walk-through is a temporary selection, not a diary or stock change.
 // Confirm against the same plan, products and day before copying any picks.
 ACTS.skWalk=k=>{
   if(!Object.hasOwn(labels,k)||Health.hidden('skin'))return;
   guard(()=>{
      const src=read(k),list=src?.steps;if(!list?.length)return;
      const products=list.map(x=>get(x.ref)),day=today(),logged=completed(k,day);
      const start=list.findIndex(x=>!logged.has(x.id));
      const o={title:labels[k]+'照護',protected:true,skinWalk:true,src,products,k,day,list,
        n:Math.max(0,start),selected:new Set(),body:()=>{
          const x=list[o.n],p=products[o.n],tip=x.ref?checkStock(p):'';
          return h`<div class="scWalk">
             <small role="status">步驟 ${o.n+1} / ${list.length} ・ 已選 ${o.selected.size} 項</small>
             ${K.progress(o.n+1,list.length,'照護步驟')}
             ${p?tiny(p):img(k==='am'?'dy_dresser':'dy_foam')}
             <h2>${x.n}</h2>
             ${p?h`<p>${text(p.brand,p.n)}</p>`:''}
             ${x.detail?h`<div>${x.detail}</div>`:''}
             ${tip?quiet(tip):''}
             ${logged.has(x.id)?quiet('今天已有這一步的紀錄','check'):''}
             <div class="scChoose">
               <button data-a="skPick" aria-pressed="${o.selected.has(x.id)}">
                 ${ic(o.selected.has(x.id)?'check':'plus')}${o.selected.has(x.id)?'已選入，點此取消':'這一步做過了'}</button>
               ${p?icoBtn('skInfo:'+p.id,'info','查看產品'):''}
             </div>
             <small>確認儲存後才會寫入日誌</small>
          </div>`
        },foot:()=>h`<div class="scTurn">
          <button class="btn s sm" data-a="skTurn:-1" ${attr('disabled',!o.n)}>${ic('left')}上一步</button>
          ${o.n<list.length-1?btn('skTurn:1','下一步','s sm','right'):''}
          <button class="btn sm" data-a="skReview" ${attr('disabled',!o.selected.size)}>核對 ${o.selected.size} 項</button>
        </div>`};
      Sheet.open(o)
   })
 };
 const activeWalk=()=>{
    const o=Sheet.top();
    if(!o?.skinWalk||!C.active(o,'skin'))return;
    if(o.src!==read(o.k)||Health.hidden('skin')||o.day!==today()||o.list.some((x,i)=>get(x.ref)!==o.products[i])){
      Sheet.close();UI.render();toast('日期或流程已變更，請重新開啟');return
    }
    return o
 };
 ACTS.skPick=()=>{
   const o=activeWalk();if(!o)return;
   const id=o.list[o.n].id;
   if(o.selected.has(id))o.selected.delete(id);else o.selected.add(id);
   Sheet.refresh();$('#modal [data-a=skPick]')?.focus({preventScroll:true})
 };
 ACTS.skTurn=step=>{
   const o=activeWalk();if(!o||Math.abs(+step)!==1||!o.list[o.n+ +step])return;
   o.n+=+step;Sheet.refresh();$('#modal .body').scrollTop=0;
   $('#modal [data-a=skPick]')?.focus({preventScroll:true})
 };
 ACTS.skReview=()=>{
   const o=activeWalk();if(!o||!o.selected.size)return;
   use(o.k,o.selected)
 };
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
 const cloudProposal=(k,choices,review)=>{
    // The model sees only ordinal options, categories and two preference flags.
    const rows=choices.map((x,i)=>({slot:i,category:x.kind,items:x.options.slice(0,5).map(p=>({opened:!!p.open,favorite:!!p.favorite}))}));
    BluuHelp.consent({title:'整理照護流程',readOnly:true,budget:220,
       prompt:labels[k]+'流程\n'+JSON.stringify(rows),
       task:' 僅依品類、開封與喜愛標記，各挑一個索引。依序優先已開封、已收藏，同類品項從 0 開始。不增加建議。只輸出 JSON {"indices":[0,0]}。',
       after:raw=>{
          const a=BluuHelp.parse(raw);
          if(!Array.isArray(a.indices)||a.indices.length!==rows.length||a.indices.some((n,i)=>!Number.isInteger(n)||!rows[i].items[n]))throw Error('empty');
          const selected=choices.map((x,i)=>({...x,ref:x.options[a.indices[i]].id}));
          return ()=>{BluuActions.note('整理照護流程');review(selected,'AI 整理')}
       }})
 };
 function draft(k){
   const src=read(k),choices=prepare(k);
   if(!choices.length)return Sheet.open({title:'整理'+labels[k]+'流程',protected:true,body:()=>h`${quiet('在現有的清潔、保濕'+(k==='am'?'和防曬':'')+'用品中無適合項目，可手動加步驟')}
    ${btn('skStepForm:'+k,'自行新增','wide','plus')}`});
   const review=(arr,method)=>{
     form(labels[k]+'流程草稿',()=>h`
       ${quiet(method+' · 勾選新增步驟，保留原順序')}
       ${arr.map((x,i)=>h`<section class="skPick">
         ${check('pick',x.n,false,String(i))}
         ${select('product'+i,'從梳妝台挑選',x.options.map(y=>[y.id,B.idLabel(y)]),x.ref)}</section>`)}
       ${quiet('依已登記用品整理，請核對產品標示') }`,(v,f)=>{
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
   if(!BluuHelp.ready())return review(choices,'本機整理');
   form('整理方式',()=>h`${select('engine','選擇方式',[['device','本機整理'],['online','布嚕 AI']],'device')}
       ${quiet('只使用時段、品類、開封及喜愛標記','safePin')}`,v=>{
         if(v.engine==='online')cloudProposal(k,choices,review);
         else review(choices,'本機整理')
       },{protected:true,button:'預覽草稿'})
 }
 ACTS.skDraft=draft;
 view.plan=()=>{
    const k=B.morning(),rows=allRows().filter(x=>x.plan===k||x.tag===tagFor(k));
    return h`<section class="skColumns"><div>${head2('我的照護流程','remindNew:skin','新增提醒')}${tabBar(k)}
     ${content(k)}
     ${quiet('點步驟編輯，用箭頭排序','info')}
      </div><div>${head2('最近的'+labels[k]+'紀錄',route('diary'),'日誌')}
        ${Vault.locked('skin')?C.gate('skin'):Health.list(rows.slice(0,6))}
        ${jump(route('shelf'),'hmRack','我的梳妝台','調整用品與開封日')}
        ${jump('skBasics','book','日常照護小筆記')}</div></section>`
 };
 B.plans={read,valid,stepsFor,used,completed,tagFor,overview,prepare,checkStock}
})();
