'use strict';
// Short-lived, local undo. Track only deliberate, durable actions. Never
// include medication, files, PINs, import, lock or sync transactions.
const BluuActions=window.BluuActions=(()=>{
 const history=[];
 const allowed=new Set(['lifeEntry','lifeEvent','lifeTemplate','care','shop','steps','table','fridge','diary','cooked','plan','routeDraft','rest','move','flow','remind','ledger','relax','mine']);
 const isCare=k=>k.startsWith('care/');
 function canRemember(k,x){
   if(!allowed.has(k.split('/')[0]))return false;
   if(!x)return true;
   if(k.startsWith('lifeTemplate/'))return !!window.BluuLists?.valid(x)&&!BluuSpace.privateView()&&BluuDay.enabled(x.k);
   if(k.startsWith('lifeEntry/')||k.startsWith('lifeEvent/'))return !x.photo;
   if(k.startsWith('remind/'))return x.kind==='habit'&&x.origin==='helper';
   if(isCare(k)&&(!Object.hasOwn(JOURNALS,x.kind)||x.kind==='med'||x.vault||x.ref||x.files?.length||Vault.has(x.kind)))return false;
   return true
 }
 function add(title,items=[],ai=false,readOnly=false){
    const x={id:uid('a'),date:today(),at:nowHM(),title,items,ai,readOnly};
    history.unshift(x);history.splice(28);
    return x
 }
 function note(title){if(!BluuSpace.privateView())add(title,[],true,true)}
 function record(hint,previous){
    if(!hint||previous.size>128||BluuSpace.privateView())return;
    const ops=[];
    for(const [key,row] of previous){
      const before=row?.x?null:row?.v||null,after=DB.m[key];
      if(!canRemember(key,before)||!canRemember(key,after?.v)||!after||!row&&DB.demo[key]&&DB.useDemo)return;
      ops.push({key,before,after})
    }
    if(!ops.length)return;
    const x=add(typeof hint==='string'?hint:hint.title,ops,!!hint.ai);
    if(hint.toast)notify(x,hint.toast,hint.quick);
    return x
 }
 function notify(x,label,quick){
   const local=quick&&x.items.every(a=>/^(?:fridge|flow)\//.test(a.key));
   toast(label,['復原',()=>local?restore(x):ACTS.actUndo(x.id)])
 }
 function clear(){
    history.length=0;
    if(toast.fn)toast.dismiss()
 }
 function dependencies(x){
    // Do not undo a creation while it is still referenced (for example a
    // follow-up date, a bank record, a saved outfit or a later checkbox).
    if(!window.BluuDay)return true;
    for(const op of x.items){
      if(!op.before&&op.key.startsWith('lifeEntry/')){
        const row=op.after?.v;
        if(!row||BluuDay.types.get(row.kind)?.blocked?.(row)||BluuDay.history(row).some(e=>!x.items.some(z=>z.key===BluuDay.evtKey(e))))return false
      }
    }
    return true
 }
 const current=x=>x.items.length&&!x.undone&&x.items.every(a=>DB.m[a.key]===a.after&&canRemember(a.key,a.before)&&canRemember(a.key,a.after.v))&&dependencies(x);
 const last=()=>history.find(current);
 const button=()=>last()?btn('actUndo:'+last().id,'復原上一步','s sm'):'';
 ACTS.actUndo=id=>{
    const x=history.find(v=>v.id===id);
    if(!x||!current(x))return toast('資料已變更，無法復原');
    ask2('復原這次操作？',x.title,'確認復原',()=>restore(x))
 };
 function restore(x){
       if(!history.includes(x)||!current(x))return toast('資料已變更，無法復原');
       if(!DB.commit(x.items.map(a=>[a.key,a.before])))return toast('沒有變更，請確認儲存空間');
       x.undone=true;
       // A chain may be reversed in order, never over an intervening edit.
       for(const op of x.items){
         for(const older of history.slice(history.indexOf(x)+1)){
           if(older.undone)continue;
           const link=older.items.find(old=>old.key===op.key);if(!link)continue;
           if(link.after.v===op.before)link.after=DB.m[op.key];
           break
         }
       }
       if(x.items.some(op=>op.key.startsWith('lifeTemplate/')))BluuFind.clear();
       x.items=[];
       UI.render();if(Sheet.top()?.dyView&&!BluuDay.get(Sheet.top().dyView))Sheet.close();
       if(Sheet.top()?.weekView||Sheet.top()?.historyMenu||Sheet.top()?.stockView||Sheet.top()?.dyView||Sheet.top()?.listShelf)Sheet.refresh();toast('已復原')
 }
 ACTS.actHistory=(filter='')=>{
    const o={title:'操作歷史',historyMenu:true,protected:true,ai:filter==='ai',body:()=>{
      const list=history.filter(x=>!o.ai||x.ai);
      return h`<div class="chips">${chip('actFilter:all','全部',!o.ai)}${chip('actFilter:ai','布嚕 AI',o.ai)}</div>
       ${BluuKit.quiet('只保留本次使用，離開畫面後清除')}
       <div class="trail">${list.length?list.map(x=>h`<div><span><b>${x.title}</b><small>${x.at} · ${x.undone?'已復原':x.readOnly?'已顯示草稿或建議':current(x)?'已儲存':'後續有變更'}</small></span>
         ${current(x)?btn('actUndo:'+x.id,'復原','s sm'):''}</div>`):BluuKit.empty('book','暫無操作','可復原的變更會列在這裡')}</div>`
     },foot:()=>btn('actClear','清空歷史','s wide')};
    Sheet.open(o)
 };
 ACTS.actClear=()=>{clear();Sheet.refresh()};
 ACTS.actFilter=k=>{const o=Sheet.top();if(o?.historyMenu){o.ai=k==='ai';Sheet.refresh()}};
 const care=(kind,id,title)=>({title:title||(DB.get('care',id)?'編輯':'新增')+(JOURNALS[kind]?.[0]||'紀錄')});
 addEventListener('pagehide',clear);addEventListener('bluu:covered',clear);document.addEventListener('visibilitychange',()=>{if(document.hidden)clear()});
 return {clear,current,last,record,note,button,care}
})();
