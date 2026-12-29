'use strict';
// Device-only cursors. They cannot log activity, start a timer or deduct stock.
const BluuResume=window.BluuResume=(()=>{
 const key='space_cursor',A=BluuApps,T=BluuTravel,K=BluuKit;
 const read=()=>DB.pref(key,{})||{};
 const enabled=()=>DB.pref('space_continue',true)&&!BluuSpace.privateView();
 const goodId=k=>typeof k==='string'&&T.validId(k);
 function save(kind,data){
   if(!data||!enabled())return;
   const all=read(),entry=all[kind];
   if(entry&&Object.keys(data).every(k=>JSON.stringify(entry[k])===JSON.stringify(data[k])))return;
   DB.setPref(key,{...all,[kind]:{...data,at:Date.now()}})
 }
 function clear(type,id){
   const data={...read()};
   if(data[type]&&(!id||data[type].id===id)){
     delete data[type];DB.setPref(key,data)
   }
 }
 function remember(){
    if(!enabled())return;
    if(Cook.on){
      const {r,i,ck,sv}=Cook;if(!goodId(r.id)||r.id==='tmp'||!getRecipe(r.id))return;
      if(i>=0||Object.values(ck).some(Boolean))save('cook',{id:r.id,step:Math.min(i,r.steps.length),total:r.steps.length,check:Object.keys(ck).filter(k=>ck[k]),sv})
    }
    if(Player.on&&!Player.preview&&Player.phase!=='done'){
       const {c,st,spent,slow}=Player;if(!goodId(c.id)||!getCourse(c.id))return;
       const mode=Player.active(),phase=mode==='rest'?Player.returnPhase:mode;
       const i=Math.min(st.length-1,Player.i+(phase==='gap'?1:0));
       const left=phase==='go'?(mode==='rest'?Player.keep:Player.t):Player.resumeT||st[i].s;
       if(i>0||spent>=1)save('move',{id:c.id,step:i,total:st.length,action:st[i].m,left:Math.max(1,Math.ceil(left)),spent:Math.floor(spent),day:today(),slow,rate:Player.speed()})
    }
 }
 function get(type){
    const data=read()[type];
    if(!enabled()||!data||!goodId(data.id)||!Number.isSafeInteger(data.step))return;
    if(type==='cook'&&!A.hidden(3)){
      const r=getRecipe(data.id);
      if(!r?.steps?.length||r.steps.length!==data.total||data.step< -1||data.step>data.total||avoid(r).length)return;
      return {...data,n:r.n,sub:data.step===-1?'準備食材':data.step===data.total?'核對料理紀錄':'料理步驟 '+(data.step+1)+' / '+data.total,r}
    }
    if(type==='move'&&!A.hidden(5)){
      const c=getCourse(data.id);
      if(!c?.mv?.length||data.step<0||data.step>=data.total||courseSteps(c).length!==data.total)return;
      return {...data,n:c.n,sub:'課程動作 '+(data.step+1)+' / '+data.total,c}
    }
 }
 function go(type){
    const item=get(type);if(!item)return toast('進度已過期或偏好已變更');
    if(Cook.on||Player.on||Edit.on)return toast('請先結束目前的活動');
    if(type==='cook'){
       const {r,step,check,sv}=item;
       Cook.un={};Cook.start(r);
       Cook.ck=Object.fromEntries((Array.isArray(check)?check:[]).filter(k=>/^\d+$/.test(k)&&+k<r.ing.length).map(k=>[k,true]));
       Cook.sv=Knum(sv)||r.sv;Cook.i=step-1;
       Cook.go(1)
    }else{
       Player.start(item.c,item)
    }
 }
 function Knum(n){return Number.isFinite(+n)&&+n>=1&&+n<=12?+n:null}
 function lesson(p,data){
   p.resumeT=0;
   if(!data)return;
   p.i=data.step;
   const s=p.cur();
   if(data.action!==s.m&&data.action===MOVE[s.m]?.[4]){s.o=s.m;s.m=data.action}
   p.slow=!!data.slow;
   p.resumeT=clamp(+data.left||s.s,1,s.s);
   if(data.day===today())p.spent=clamp(+data.spent||0,0,Math.max(36000,p.st.reduce((n,x)=>n+x.s,0)*2))
 }
 function rows(){
   const out=[];
   if(window.BluuDay&&!BluuSpace.privateView())for(const k of ['study','progress','lists','chores']){
     const D=BluuDay;if(!D.enabled(k))continue;
     const items=D.all(k).filter(x=>!D.done(x)&&(!x.steps||x.steps.length&&BluuAgenda.completedSteps(x).length))
         .sort((a,b)=>b.updated-a.updated).slice(0,5);
     for(const x of items){
        let message=D.types.get(k).caption(x);
        if(x.steps){
            const ok=BluuAgenda.completedSteps(x),index=x.stepIds.findIndex(id=>!ok.includes(id));
            message=index<0?'核對完成狀態':'接著 · '+x.steps[index]
        }
        out.push({at:x.updated,element:jump('dyView:'+x.id,D.app(k).icon,x.n,message)})
     }
   }
   if(enabled()&&A.allowed('game'))for(const [type,title] of Object.entries(window.BluuToys?.types||{})){
      const key='toys_'+type,x=read()[key];
      if(x?.id===type&&Number.isSafeInteger(x.at)&&Number.isInteger(x.step)&&x.step>=0&&x.step<x.total&&Number.isInteger(x.total)&&x.total<=16)
        out.push({at:x.at,element:h`<div class="resumeLine">${jump('playbox:'+type,'paw',title,'玩具箱 · '+x.step+' / '+x.total)}${icoBtn('lifeForget:'+key,'x','移除進度')}</div>`})
   }
   for(const key of ['cook','move']){
      const x=get(key);if(!x)continue;
      out.push({at:x.at,element:h`<div class="resumeLine">${jump('lifeContinue:'+key,key==='cook'?'pot':'move',x.n,x.sub)}${icoBtn('lifeForget:'+key,'x','移除進度')}</div>`})
   }
   if(!A.hidden(4)&&!BluuSpace.privateView()&&!Vault.locked('skin')&&!Health.hidden('skin'))for(const [k,n] of [['am','早晨'],['pm','晚間']]){
      const d=BluuSkin.plans.completed(k),v=BluuSkin.plans.stepsFor(k),next=v.find(x=>!d.has(x.id));
      if(next&&v.some(x=>d.has(x.id)))out.push({element:jump('lifeSkin:'+k,'hf_mirror' in IC?'hf_mirror':'cosmetic',n+'照護','接著 · '+next.n)})
   }
   if(!Vault.locked('journal')&&!Health.hidden('journal')&&!BluuSpace.privateView()){
      if(A.allowed('later'))for(const x of BluuLife.records('later').filter(x=>x.book.position&&!x.book.seen).slice(0,4))
          out.push({element:jump('lifeItem:'+x.id,'book',x.value,'接著 · '+x.book.position)});
      if(A.allowed('projects'))for(const x of BluuLife.records('task').slice(0,4)){
         const next=x.book.steps.find(s=>!s.done);
         if(next&&x.book.steps.some(s=>s.done))out.push({element:jump('lifeItem:'+x.id,'check',x.value,'接著 · '+next.n)})
      }
   }
   const b=!A.hidden(3)&&DB.all('board').filter(x=>!DB.isDemo('board',x.id)&&goodId(x.id)).sort((a,b)=>b.t-a.t)[0];
   if(b)out.push({at:b.t,element:jump('lifeBoard:'+b.id,'photo',b.n||'美食手帳','上次的拼貼作品')});
   return out.sort((a,b)=>(b.at||0)-(a.at||0)).map(x=>x.element)
 }
 const link=k=>{const v=get(k);return v?jump('lifeContinue:'+k,'play','繼續 '+v.n,v.sub):''};
 ACTS.lifeResume=()=>Sheet.open({title:'繼續上次',protected:true,body:()=>{
    const items=rows(),recent=BluuSpace.soon();
    return h`${items.length?items:K.empty('time','還沒有未完成的進度','可接續料理、課程、護理和閱讀')}
    ${A.allowed('progress')?btn('dyNew:progress','記下專案進度','wide s','plus'):''}
    ${recent.length?head2('最近使用'):''}
    ${recent.map(id=>{const x=A.data.get(id);return x&&id!=='resume'?jump(x.act,x.icon,x.n):''})}
    ${K.quiet('接續時會重新核對時間和庫存')}
    ${BluuSpace.privateView()?K.quiet('隱私模式已暫停記住課程和料理'):''}`
 }});
 ACTS.lifeSkin=k=>{if(!['am','pm'].includes(k))return;BluuSkin.state.morning=k;UI.go('skin','plan')};
 ACTS.lifeBoard=id=>{if(DB.get('board',id)){Sheet.closeAll(true);ACTS.bdopen(id)}};
 ACTS.lifeContinue=go;
 ACTS.lifeForget=k=>ask2('移除進度？','保留紀錄與收藏','移除',()=>{clear(k);UI.render();if(Sheet.top())Sheet.refresh()});
 ACTS.lifeTrack=()=>{DB.setPref('space_continue',!DB.pref('space_continue',true));Sheet.refresh()};
 ACTS.lifeStopPlayer=()=>{if(!Player.on)return;remember();Sheet.closeAll(true);Player.close();toast('下次可從生活手帳接續')};
 document.addEventListener('visibilitychange',()=>{if(document.hidden)remember()});
 addEventListener('pagehide',remember);addEventListener('bluu:covered',remember);
 return {get,save,remember,enabled,clear,lesson,link,rows}
})();
