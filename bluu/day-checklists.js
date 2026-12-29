'use strict';
// Saved lists are local blueprints. No calendar row, owner, reminder,
// attachment, link or completion state survives a trip through the shelf.
const BluuLists=window.BluuLists=(()=>{
 const D=BluuDay,K=BluuKit,S=BluuSpace,F=BluuFind;
 const {input,area,quiet,form}=K;
 const {assert,enabled}=D;
 const shelf='lifeTemplate';
 const names={lists:'待辦',chores:'家務',outdoor:'出門'};
 const access=k=>Object.hasOwn(names,k)&&enabled('templates')&&enabled(k)&&!S.privateView();
 const valid=x=>typeof x?.id==='string'&&/^lt[a-z0-9]{7,24}$/.test(x.id)&&
   Number.isSafeInteger(x.updated)&&x.updated>=0&&Object.keys(x).length===5&&
   typeof x.k==='string'&&Object.hasOwn(names,x.k)&&typeof x.n==='string'&&!!x.n&&x.n===D.text(x.n,120)&&
   Array.isArray(x.steps)&&x.steps.length>0&&x.steps.length<=80&&
   x.steps.every(s=>!!s&&typeof s==='string'&&s===D.text(s,180))&&x.steps.join('\n').length<=3800;
 const read=()=>DB.all(shelf).filter(valid).sort((a,b)=>b.updated-a.updated);
 const forKind=k=>access(k)?read().filter(x=>x.k===k):[];
 const resolve=id=>{
    const x=DB.get(shelf,id);
    return valid(x)&&x.id===id&&access(x.k)?x:null
 };
 const requireCurrent=x=>assert(!DB.outdated()&&x&&x===resolve(x.id),'範本已變更，請重新開啟');
 const key=s=>s.normalize('NFKC').toLowerCase().trim();
 function store(old,item){
    const k=(old||item).k,list=read();
    assert(access(k)&&!DB.outdated(),'請重新開啟範本');
    if(old)requireCurrent(old);
    if(item){
       assert(valid(item),'請核對名稱和步驟');
       assert(old||!DB.m[shelf+'/'+item.id],'請再儲存一次');
       assert(!list.some(x=>x.k===k&&x.id!==old?.id&&key(x.n)===key(item.n)),'這個名稱已用過');
    }
    assert(DB.commit([[shelf+'/'+(old||item).id,item]],{title:item?'儲存範本':'移除範本',toast:item?'已儲存範本':'已移除範本'}),'未能儲存，請檢查空間')
 }
 const refresh=()=>{
    F.clear();UI.render();
    if(Sheet.top()?.listShelf)Sheet.refresh()
 };
 function edit(k,old,seed){
    if(!access(k))return;
    const x=old||seed;
    return form(old?'編輯範本':'新增'+names[k]+'範本',()=>h`
      ${input('n','範本名稱',x?.n,'text',{req:true,maxlength:120,ph:'例如　週末準備'})}
      ${area('steps',k==='outdoor'?'攜帶物品':'清單步驟',x?.steps.join('\n'),'每行一項',3800,6,true)}
      ${quiet('只存名稱與步驟，不建立提醒','lock')}
    `,(v)=>{
       if(seed)assert(!DB.outdated()&&D.get(seed.id)===seed,'原本的清單已變更');
       const {steps}=BluuAgenda.stepData(v.steps,{});
       assert(steps.length,'請至少填寫一項');
       store(old,{k,id:old?.id||uid('lt'),updated:Date.now(),n:D.text(v.n,120),steps:steps.map(a=>D.text(a,180))});
       Sheet.close();refresh()
    },{protected:true,button:'儲存範本'})
 }
 const header=(k,heading='從範本開始')=>{
    const label=h`<h3>${heading}</h3>`;
    if(!access(k))return label;
    const list=forKind(k),recent=D.state(k).lastShelf;
    const first=list.find(x=>x.id===recent)||list[0];
    return h`<div class="ltHeader">${label}${btn('ltShelf:'+k,list.length?'管理 '+list.length+' 份':'自訂','s sm',list.length?'tune':'plus')}</div>
      ${first?jump('ltUse:'+first.id,'star',first.n,first.steps.length+' 項 · 我的範本'):''}`
 };
 ACTS.ltAll=()=>{
    if(!enabled('templates'))return;
    Sheet.open({title:'清單範本',protected:true,allShelves:true,body:()=>{
       const a=Object.keys(names).filter(access);
       if(!a.length)return S.privateView()?quiet('隱私模式已隱藏範本','lock'):jump('dsManage','apps','啟用待辦、家務或出門');
       return h`<div class="ltKinds">${a.map(k=>{
          const n=forKind(k).length;
          return h`<button data-a="ltShelf:${k}">${BluuApps.art(D.app(k))}
             <b>${names[k]}</b><small>${n?n+' 份':'建立範本'}</small>${ic('right')}</button>`
       })}</div>`
    }})
 };
 ACTS.ltShelf=k=>{
    if(!access(k))return;
    const o={title:names[k]+'範本',protected:true,listShelf:k,limit:20,body:()=>{
       if(!access(k))return quiet('範本已隱藏');
       const rows=forKind(k);
       return h`<div class="ltShelf">
         ${rows.length?rows.slice(0,o.limit).map(x=>h`<div>
           ${jump('ltUse:'+x.id,'star',x.n,x.steps.length+' 項 · '+D.text(x.steps.join('、'),36))}
           ${icoBtn('ltEdit:'+x.id,'edit','編輯 '+x.n)}
           ${icoBtn('ltDrop:'+x.id,'trash','移除 '+x.n)}
         </div>`):h`<section>${BluuApps.art(D.app(k))}<b>建立一份常用清單</b>${quiet('也能將現有清單存成範本')}</section>`}
         ${rows.length>o.limit?btn('ltMore','查看更多','s sm wide','down'):''}
       </div>`
    },foot:()=>access(k)?btn('ltNew:'+k,'新增範本','wide','plus'):''};
    Sheet.open(o)
 };
 ACTS.ltMore=()=>{const o=Sheet.top();if(o?.listShelf){o.limit+=20;Sheet.refresh()}};
 ACTS.ltKeep=id=>{
    const x=D.get(id);
    if(x&&access(x.kind)&&x.steps?.length)edit(x.kind,null,x)
 };
 ACTS.ltNew=k=>edit(k);
 ACTS.ltEdit=id=>{const x=resolve(id);if(x)edit(x.k,x)};
 ACTS.ltDrop=id=>{
    const x=resolve(id);if(!x)return;
    ask2('移除這份範本？','已建立的清單會保留','移除',()=>{
       try{store(x,null);refresh()}catch(e){toast(e.message)}
    })
 };
 ACTS.ltUse=id=>{
    const x=resolve(id);if(!x)return toast('範本已隱藏或移除');
    D.edit(x.k,'',{n:x.n,steps:x.steps.slice(),d:today()},
      {notice:'可調整日期和步驟',closeAll:true,show:true,
       checkSource:()=>requireCurrent(x),
       saved:()=>Object.assign(D.state(x.k),{filter:'',q:'',limit:32,lastShelf:x.id})})
 };
 F.stream('checklists','清單範本',function*(){
    if(S.privateView())return;
    for(const x of read())if(access(x.k))
       yield F.result(names[x.k]+'範本','star',x.n,x.steps.length+' 項',()=>ACTS.ltUse(x.id),x.steps.join(' '))
 });
 return {header,forKind,valid}
})();
