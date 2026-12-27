'use strict';
/* Build results on demand. Entries have a display value and a callable that
   stays in memory. User-entered text is never parsed as a command. */
const BluuFind=window.BluuFind=(()=>{
 const K=BluuKit,J=BluuJournal,T=BluuTravel;
 const sections=[['stops','行程','route','trStop','route'],['files','票券','pass','trFile','travelbook'],['pack','行李','suitcase','trPack','pack'],
   ['bins','行李箱','suitcase','trBin','pack'],['todo','待辦','check','trTodo','prep'],['notes','須知','safePin','trNote','prep'],
   ['ledger','帳本','wallet','trCharge','ledger'],['places','收藏景點','pin','trPlace','map'],['photos','相冊','photo','trPhoto','shots'],
   ['entries','旅行日記','book','trEntry','shots'],['pilgrims','巡禮','camera','trStory','shots'],['posts','旅伴','pals','trGroupPost','group'],['ballots','投票','pals','trBallotShow','group']];
 const fold=s=>String(s||'').toLowerCase().normalize('NFKC').replace(/臺/g,'台').replace(/裏/g,'裡').replace(/[「」《》"“”]/g,'');
 const join=(...a)=>a.filter(x=>x!==''&&x!=null&&(typeof x==='string'||typeof x==='number')).join(' · ');
 const terms=q=>fold(q).trim().split(/\s+/).filter(Boolean);
 const result=(group,icon,title,detail,run,more='')=>({group,icon,title:join(title),detail:join(detail),run,more});
 const match=(r,t)=>{const all=fold(join(r.title,r.detail,r.group,r.more));return t.every(x=>all.includes(x))};
 function runAction(a){
   const [k,...v]=a.split(':');if(!Object.hasOwn(ACTS,k))return;
   const b=document.createElement('button');b.dataset.a=a;ACTS[k](...v,b)
 }
 function links(p,t,prefix=false){
   const out=[];
   const go=(key,cmd,x)=>{
     const source=T.root(p.id);if(!source)return toast('已移除這趟旅行');
     if(T.date(x.d)&&x.d>=p.start&&x.d<=p.end)J.state(source).day=T.diff(p.start,x.d);
     if(UI.tab!=='travel'||UI.arg!==p.id)J.go(key,source);
     if(cmd)ACTS[cmd](x.id)
   };
   const test=r=>{if(match(r,t))out.push(r)};
   if(prefix)test(result('旅行','suitcase',p.name,join(J.span(p),p.cities.map(c=>c.name).join('、')),()=>J.go('book',p)));
   for(const [k,n,i,cmd,key]of sections)for(const x of p[k]||[]){
    if(!T.validId(x.id))continue;
    let origin='';
    if(k==='pack')origin=join(J.item(p,'bins',x.bin)?.n,x.place);
    if(k==='files')origin=join(J.fileMenu(x.type)[0],x.status);
    if(k==='ledger')origin=T.money(x.value,p.base);
    const desc=join(prefix?p.name:'',x.d,x.t,origin,x.city,x.story,x.where,x.address,x.shop,x.gate,x.note,x.body);
    const extra=join(x.area,x.kind,x.whoFor,x.carrier,x.store,x.from,x.to,x.model,x.menu,x.contact,x.via,x.guide,x.breakfast,x.line,x.where,x.why,x.platform,x.room,x.caption);
    test(result(n,i,x.n,desc,()=>go(key,cmd,x),extra))
   }
   return out
 }
 J.find=(p,q)=>terms(q).length?links(p,terms(q)):[];
 const providers=new Map();
 const add=(id,n,query)=>providers.set(id,{n,query});
 add('tools','應用',()=>{
   return BluuApps.activeList().map(x=>result('應用',x.icon,x.n,x.hint,()=>runAction(x.act),x.short))
 });
 add('log','健康',()=>{
   const a=Health.combined().filter(x=>!Health.hidden(x.kind)&&!Vault.locked(x.kind));
   const out=[];
   for(const x of a){
    const name=Object.hasOwn(JOURNALS,x.kind)?JOURNALS[x.kind]:null;
    const open=()=>{
      if(name&&T.validId(x.id)){
       if(Vault.locked(x.kind))return toast('請先解鎖');
       if(BluuFind.openLog?.(x))return;
       return ACTS.log2(x.kind,x.id)
      }
      if(x.kind==='運動')return UI.go('move','log');
      if(x.kind==='步數'&&x.d===today())return ACTS.steps();
      if(x.kind==='餐桌')return UI.go('kitchen','plan');
      UI.go('health','timeline')
    };
    if(!name&&!['運動','步數','餐桌'].includes(x.kind))continue;
    const n=name?name[0]:x.kind;
    out.push(result('健康',name?.[1]||'pulse',join(n,x.tag,x.value),join(x.d,x.t,x.note),open,x.files?.map(a=>a.n).join(' ')))
   }
   for(const x of DB.all('remind'))if(!Vault.locked(x.kind)&&!Health.hidden(x.kind))out.push(result('提醒','bell',x.name,join(x.date,x.time),()=>ACTS.reminders()));
   return out
 });
 add('trip','旅行',t=>T.list().flatMap(p=>links(p,t,true)));
 add('food','廚房',()=>{
   const a=[];
   const rows=(table,func)=>DB.all(table).filter(x=>T.validId(x.id)&&!DB.isDemo(table,x.id)).forEach(x=>a.push(func(x)));
   rows('fridge',x=>result('冰箱','stack',x.n,join(x.z,x.exp,nq(x.q,x.u),x.note),()=>ACTS.fitem(x.id)));
   rows('shop',x=>result('採買','pantryBag',x.n,join(x.done?'已採買':'待採買',nq(x.q,x.u)),()=>UI.go('kitchen','shop')));
   rows('diary',x=>result('飲食手帳','camera',x.title,join(x.d,x.note,x.m),()=>ACTS.dyopen(x.id)));
   for(const x of Pantry.rows)a.push(result('食材','harvest',x.n,join(x.en,x.ja,x.ko),()=>ACTS.foodOpen(x.id,'market'),join(x.alias.join(' '),x.look,x.region,x.flavor)));
   for(const x of allRecipes())if(T.validId(x.id)&&!avoid(x).length)a.push(result('食譜','pot',x.n,join(x.cu,x.min?x.min+' 分鐘':''),()=>ACTS.recipe(x.id),x.ing?.map(a=>a.n).join(' ')));
   return a
 });
 add('collect','小屋',()=>{
  const a=[];
  for(const x of BluuBook.byId.values())if(T.validId(x.id))a.push(result('圖鑑','album',x.name,join(x.code,BluuBook.groups[x.cat]?.[0]),()=>UI.go('collection','view',x.id)));
  for(const x of allCourses())if(T.validId(x.id))a.push(result('課程','move',x.n,join(x.sub,x.scene),()=>ACTS.course(x.id)));
  return a
 });
 const commands=q=>{
  const a=[],t=fold(q).trim().replace(/^(布嚕|請|幫我|新增|登記|記下|記錄)+/g,'');
  const m=t.match(/^(?:剛剛)?(?:喝了?|飲水|喝水|水)\s*(\d{1,4})\s*(?:ml|毫升|cc|ml的水)?\s*水?$/i);
  if(m&&Number(m[1])>0&&Number(m[1])<=3000&&!Health.hidden('water'))a.push(result('快捷草稿','drop','飲水 · '+m[1]+' mL','先確認時間與容量，再儲存',()=>ACTS.cup(m[1])));
  const d=t.match(/^(心情|日記|夢境|症狀|用藥|月汐|看診|就醫|睡眠|提醒|皮膚|刷牙)(?:[ :]+(.*))?$/);
  if(d){
   const kind=({心情:'mood',日記:'journal',夢境:'dream',症狀:'symptom',用藥:'med',月汐:'period',看診:'visit',就醫:'visit',睡眠:'sleep',提醒:'remind',皮膚:'skin',刷牙:'oral'})[d[1]];
   if(!Health.hidden(kind))a.push(result('快捷草稿','plus','新增'+d[1],'開啟表單，確認後才會儲存',()=>kind==='remind'?ACTS.remindNew('habit'):ACTS.log2(kind,'',{note:d[2]||''})))
  }
  const target=t.match(/^(?:去|旅行|旅遊|出發到|想去|規劃旅行)\s*([^\d]{1,28})(?:旅行|旅遊|玩)?$/);
  if(target){
   const city=target[1].replace(/(玩|旅行|旅遊)$/,'').trim();
   if(city)a.push(result('快捷草稿','plane','規劃到'+city+'的旅行','可自行更改日期、地點和人數',()=>J.launch({cities:[BluuAtlas.get(city)]})))
  }
  return a
 };
 const mark=(text,t)=>{
   const a=String(text||''),s=t.filter(x=>x&&!/[<>]/.test(x)).sort((a,b)=>b.length-a.length).find(x=>a.toLowerCase().includes(x));
   if(!s)return a;
   const i=a.toLowerCase().indexOf(s);return h`${a.slice(0,i)}<mark>${a.slice(i,i+s.length)}</mark>${a.slice(i+s.length)}`
 };
 function search(q,which,p){
  const t=terms(q);if(!t.length)return [];
  if(p)return links(p,t);
  let out=which?[]:commands(q);
  const rank=x=>t.every(a=>fold(x.title).includes(a))?0:1;
  for(const [key,{query}]of providers)if(!which||which===key)out.push(...query(t).filter(r=>match(r,t)).sort((a,b)=>rank(a)-rank(b)));
  return out
 }
 function panel(p=null,q=''){
  const dlg={title:p?'搜尋這趟旅行':'在布嚕搜尋',protected:true,list:[],query:q,kind:'',count:35,
   body:()=>h`<form class="bkForm" data-s="apQueryFirst" id="apFinder">${K.input('q',p?p.name:'應用、日誌、物品或工具',dlg.query,'search',{input:'apQuery',ph:p?'例如　車站、日期或物品':'也可以輸入「喝水 200 ml」或「去東京」'})}
    ${p?'':h`<div class="trPrompts" id="apScopes"></div>`}<div id="apHitList" class="apHits"></div></form>`,
   after:()=>{dlg.draw();if(!dlg.query)$('#apFinder input')?.focus({preventScroll:true})},
   onClose:()=>{dlg.list=[];dlg.query=''},
   draw:()=>{
    const t=terms(dlg.query),picks=[['','全部'],...[...providers].map(([id,x])=>[id,x.n])];
    if(!p)$('#apScopes').innerHTML=val(picks.map(([k,n])=>chip('apScope:'+k,n,dlg.kind===k)));
    dlg.list=search(dlg.query,dlg.kind,p);const visible=dlg.list.slice(0,dlg.count);
    $('#apHitList').innerHTML=val(t.length?h`
      ${visible.length?h`<span class="apMoreHits" role="status">找到 ${dlg.list.length} 項</span>`:K.empty('search','找不到符合的項目',p?'換個字試試。':'請確認工具已啟用，需要的日誌已解鎖。')}
      ${visible.map((r,i)=>h`${visible[i-1]?.group!==r.group?h`<h3>${r.group}</h3>`:''}
       <button class="apHit" type="button" data-a="apHit:${i}"><i>${ic(r.icon)}</i><span><b>${mark(r.title,t)}</b><small>${mark(r.detail,t)}</small></span>${ic('right')}</button>`)}
      ${dlg.list.length>dlg.count?btn('apNextPage','更多結果','s wide sm'):''}`:K.quiet(p?'只查這本手帳的行程、預約、行李、旅伴和回憶。':'在這台裝置搜尋。已隱藏、尚未解鎖的健康工具及保險庫內容不會出現在這裡。','search'))
   }
  };
  Sheet.open(dlg)
 }
 ACTS.apGlobal=()=>panel(null,$('.apFind input')?.value||'');
 ACTS.apQuery=q=>{const o=Sheet.top();o.query=q;o.count=35;o.draw()};
 ACTS.apScope=k=>{const o=Sheet.top();o.kind=k;o.count=35;o.draw()};
 ACTS.apNextPage=()=>{const o=Sheet.top();o.count+=35;o.draw()};
 ACTS.apQueryFirst=()=>{if(Sheet.top()?.list?.length===1)ACTS.apHit(0);else $('#apHitList button')?.focus()};
 ACTS.apHit=i=>{const o=Sheet.top(),r=o?.list?.[i];if(r){Sheet.closeAll(true);r.run()}};
 ACTS.trSearch=()=>panel(J.work());
 document.addEventListener('keydown',e=>{
  if(e.defaultPrevented||e.isComposing||Sheet.st.length||Edit.on||Player.on||Cook.on||e.target.matches?.('input,select,textarea,[contenteditable=true]'))return;
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'||e.key==='/'){e.preventDefault();panel()}
 });
 return {add,result,terms,match,search,panel,commands,links,providers,runAction}
})();
