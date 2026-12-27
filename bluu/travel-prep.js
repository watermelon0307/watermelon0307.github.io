'use strict';
(()=>{
 const A=BluuAtlas,T=BluuTravel,J=BluuJournal,K=BluuKit;
 const {input,num,select,area,check,group,row,attr,quiet,tag,empty,link,form,amount,ensure}=K;
 const {work,go,url,state,sub,action,edit,item,remove,day,span,ticket,views,current,daysBar}=J;

 const counted=(arr,k='done')=>arr.filter(x=>x[k]).length;
 const ratio=(arr,k='done')=>counted(arr,k)+' / '+arr.length;
 const kg=g=>K.balance(g/1000,3)+' kg';
 const grams=rows=>rows.reduce((a,x)=>a+x.q*(+x.g||0),0);
 const checkRow=(x,act,next,detail='',after='',mark='done',pic='')=>h`<div class="trCheckline ${x[mark]?'packed':''}"><button aria-label="${x.n}" data-a="${act}" aria-pressed="${!!x[mark]}"><i>${ic('check')}</i></button>
  <button class="trCheckname" data-a="${next}">${pic}<span><b>${x.n}</b>${detail?h`<small>${detail}</small>`:''}</span>${after}${ic('right')}</button></div>`;
 const upsert=(p,k,r)=>{const i=p[k].findIndex(x=>x.id===r.id);if(i===-1)p[k].push(r);else p[k][i]=r};
 const close={all:true,msg:'已更新手帳'};
 const title={pack:'行李物品',todo:'準備待辦',notes:'旅行須知',checks:'準備事項'};
 function toss(k,x,extra={}){
  if(!x?.id)return '';
  return btn('trRemovePrep:'+k+':'+x.id,'移除','warn s','trash')
 }
 ACTS.trRemovePrep=(k,id)=>{
  if(!Object.hasOwn(title,k))return;
  const x=item(work(),k,id);if(!x)return;
  remove(k,id,title[k],p=>{
   if(x.ref)p.declined=[...new Set([...(p.declined||[]),k+'/'+x.ref])]
  },{after:()=>K.drop(x.photo)})
 };
 ACTS.trTick=(k,id,flag)=>{
  if(!Object.hasOwn(title,k))return;
  const key=k==='pack'&&flag==='back'?'back':'done';
  action(p=>{
   const x=item(p,k,id);if(!x)throw Error('找不到這一項。');
   x[key]=!x[key];
   if(k==='notes')x.read=x.done?today():''
  })
 };
 const boxOf=(p,x)=>item(p,'bins',x.bin)||p.bins[0];
 // Open groups belong to a view and a trip. They never enter exports or the shared ledger.
 const foldState=p=>state(p).openLists??=new Map();
 function folds(p,scope,groups,showAll=false){
   if(!groups.length)return '';
   const states=foldState(p),first=groups.find(g=>!g.complete)||groups[0];
   const open=g=>showAll||(states.get(scope+'-'+g.id)??(g===first||groups.length===1));
   const expanded=groups.every(open);
   return h`<div class="trFolds">
     ${groups.length>1?h`<div class="trFoldTop"><small>共 ${groups.reduce((s,g)=>s+g.count,0)} 項</small><button data-a="trFoldAll">${expanded?'全部收合':'全部展開'}</button></div>`:''}
     <div class="trFoldGrid">${groups.map(g=>h`<details class="trFold" data-key="${showAll?'':scope+'-'+g.id}" ${open(g)?new Raw('open'):''}>
       <summary><i class="${g.complete?'trFoldDone':''}">${ic(g.complete?'check':g.icon||'list')}</i><b>${g.title}</b><small>${g.stats}</small>${ic('right')}</summary>
       <div class="trFoldBody">${g.body}</div>
     </details>`)}</div>
   </div>`
 }
 const foldLabel=box=>{
   const toggle=box?.querySelector('[data-a=trFoldAll]');
   if(toggle)toggle.textContent=box.querySelector('.trFold:not([open])')?'全部展開':'全部收合'
 };
 document.addEventListener('toggle',e=>{
   const el=e.target;
   if(!el.isConnected||!el.matches?.('details.trFold')||UI.tab!=='travel')return;
   const p=work();
   if(p&&el.dataset.key)foldState(p).set(el.dataset.key,el.open);
   foldLabel(el.closest('.trFolds'))
 },true);
 ACTS.trFoldAll=()=>{
   const box=document.querySelector('#page .trFolds');if(!box)return;
   const expand=!!box.querySelector('.trFold:not([open])');
   for(const el of box.querySelectorAll('details.trFold'))el.open=expand;
   foldLabel(box)
 };
 // The compact bag bar lists counts and any exceeded limits. Open one for
 // dimensions, measured weight, photos and location.
 function bags(p,key){
  return h`<div class="trBagFrame"><div class="trBagBar">${p.bins.map((b,i)=>{
   const list=p.pack.filter(x=>boxOf(p,x).id===b.id),g=grams(list)+(+b.empty||0);
   return h`<button class="trCabin" style="--bagHue:${[204,157,24,278][i%4]}" data-a="trBin:${b.id}">
    <span>${ic('suitcase')}<b>${b.n}</b>${ic('edit')}</span>
    <small>${ratio(list,key)} 項${g?' · '+kg(g):''}</small>
    ${b.limit&&g>b.limit?h`<strong class="trWarm">超出 ${kg(g-b.limit)}</strong>`:''}
   </button>`
  })}</div><button data-a="trBin" class="trCabinAdd" aria-label="新增行李箱" title="新增行李箱">${ic('plus')}</button></div>`
 }
 const packingIcons=['paper','camera','suitcase','pin','heart','stampMail','list'];
 const clean=q=>String(q??'').normalize('NFKC').toLowerCase().replaceAll('臺','台').trim();
 function packingRows(p,s){
  const key=s.packing==='back'?'back':'done',layout=s.packBy||'category',terms=clean(s.packWord).split(/\s+/).filter(Boolean);
  const categories=layout==='bin'?p.bins.map(b=>[b.id,b.n,x=>boxOf(p,x).id===b.id,'suitcase']):
    layout==='who'?[...p.members.map(b=>[b.id,b.n,x=>x.who===b.id,'pals']),['free','未分配',x=>!item(p,'members',x.who),'pals']]:
    T.packGroups.map((name,i)=>[i,name,x=>x.kind===name,packingIcons[i]]);
  const filtered=p.pack.filter(x=>{
    if(layout==='pending'&&x[key])return false;
    if(!terms.length)return true;
    const tokens=clean([x.n,x.kind,boxOf(p,x).n,x.place,x.note,x.why,item(p,'members',x.who)?.n].join(' '));
    return terms.every(t=>tokens.includes(t))
  });
  const groups=[];
  for(const [id,title,test,icon]of categories){
    const rows=filtered.filter(test);if(!rows.length)continue;
    groups.push({id,title,icon,count:rows.length,complete:rows.every(x=>x[key]),
      stats:layout==='pending'?rows.length+' 項':ratio(rows,key),
      body:rows.map(x=>checkRow(x,'trTick:pack:'+x.id+':'+key,'trPack:'+x.id,
       [layout!=='bin'?boxOf(p,x).n:'',x.place,layout!=='who'&&p.size>1?item(p,'members',x.who)?.n:'',x.g?x.g*x.q+' g':''].filter(Boolean).join(' · '),h`<em>×${x.q}</em>`,key,K.photo(x.photo)))})
  }
  if(!groups.length)return !p.pack.length?empty('suitcase','還沒放進物品','可以從收納櫃挑選'):terms.length?empty('search','沒有符合的物品','試試別的名稱或位置'):empty('check','已全部勾選','隨時可以補上物品');
  return folds(p,'packing-'+key+'-'+layout,groups,!!terms.length)
 }
 function packPage(p,s){
  const returning=s.packing==='back',key=returning?'back':'done',arr=p.pack,n=counted(arr,key),pct=arr.length?Math.round(n*100/arr.length):0;
  const layout=s.packBy||'category',mode=[['category','類別'],['bin','行李箱'],['who','旅伴'],['pending','未完成']];
  return h`${J.mode('trPackTab',[['out','出發打包'],['back','回程清點']],s.packing)}
   <div class="trPackStat"><b>${returning?'已清點':'已打包'} ${ratio(arr,key)}</b>${K.progress(n,arr.length||1,'打包進度')}<b>${pct}%</b></div>
   ${bags(p,key)}
   <div class="trPackTools">${btn('trPack','加物品','sm','plus')}${btn('hmFromHome','從收納櫃','s sm','hmBox')}${icoBtn('trPackOptions','more','更多行李工具')}</div>
   ${J.mode('trPackBy',mode,layout)}
   <div class="trPackSearch">${ic('search')}<input type="search" data-i="trPackFind" autocomplete="off" aria-label="搜尋行李" placeholder="物品、位置或旅伴" value="${s.packWord||''}"></div>
   <div id="trPackingResults">${packingRows(p,s)}</div>
   ${jump('trBringHome','lodge','出發、退房與回家檢查')}
   ${jump(url('prep',p),'safePin','行李規定與旅行須知')}`
 }
 ACTS.trPackFind=q=>{
   const p=work(),box=$('#trPackingResults');if(!p||!box)return;
   const s=state(p);s.packWord=q;box.innerHTML=val(packingRows(p,s))
 };
 ACTS.trPackOptions=()=>Sheet.open({title:'行李工具',body:()=>h`
   ${jump('trPackOption:trSync','paw','更新建議','依照目前行程整理')}
   ${jump('trPackOption:trBins','suitcase','行李箱收納圖','查看照片和物品位置')}
   ${jump('trPackOption:trPackFile','download','下載行李清單','CSV 檔案')}
   ${quiet('重量限制請向承運商核對')}`});
 ACTS.trPackOption=k=>{if(!['trPackFile','trSync','trBins'].includes(k))return;Sheet.close();ACTS[k]()};
 J.folds=folds;
 sub('pack','行李箱','suitcase',packPage,'行李');
 ACTS.trPackTab=k=>{state(work()).packing=k;UI.render()};
 ACTS.trPackBy=k=>{state(work()).packBy=k;UI.render()};
 function binSummary(p,x){
   const list=p.pack.filter(a=>boxOf(p,a).id===x.id),g=grams(list)+(+x.empty||0);
   const missing=list.filter(a=>!a.g).length;
   return h`<div class="trBinInfo">
     <b>已填重量 ${kg(g)}</b>${x.limit?h`<span>上限 ${kg(x.limit)}</span>`:''}
     ${x.limit?K.progress(g,x.limit,'行李重量'):''}
     ${x.limit&&g>x.limit?h`<b class="trWarm">超出 ${kg(g-x.limit)}</b>`:''}
     ${missing?h`<small>${missing} 項未填重量</small>`:''}
     ${quiet('重量限制請向承運商核對')}
   </div>`
 }
 ACTS.trBin=id=>{
  const p=work(),x=item(p,'bins',id);
  form(x?'行李箱資料':'新增行李箱',()=>h`${x?binSummary(p,x):''}${input('n','行李箱名稱',x?.n,'text',{req:true,ph:'例　藍色小箱'})}
   ${group(num('empty','空箱重量（kg）',(x?.empty||0)/1000,{max:250,step:.001}),num('limit','重量上限（kg）',x?.limit?x.limit/1000:'',{max:500,step:.001}))}
   ${input('dims','尺寸 · 長 × 寬 × 高',x?.dims)}${input('where','最後放在哪裡？',x?.where)}
   ${input('ticket','託運標籤備註',x?.ticket)}${area('note','外觀、遺失或領取資訊',x?.note,'顏色、辨識特徵或聯絡窗口')}
   ${K.filePick(x?.photo,'ph','行李箱照片')}`,async(v,f,o)=>{
    const n=ensure(v.n),photo=await K.upload(f,o,x?.photo);
    edit(q=>upsert(q,'bins',{n,photo,id:x?.id||uid('b'),empty:Math.round(1000*v.empty),limit:Math.round(1000*v.limit),dims:v.dims,where:v.where,note:v.note,ticket:v.ticket}),{p,...close,after:()=>K.drop(x?.photo)})
   },{extra:()=>x&&p.bins.length>1&&x.id!=='b0'?btn('trDropBin:'+id,'移除','s warn'):''})
 };
 ACTS.trDropBin=id=>{
  const p=work(),x=item(p,'bins',id);if(!x||p.bins.length<=1||id==='b0')return;
  ask2('移除這只箱子？','這裡的物品會移到「'+p.bins[0].n+'」。','確認移除',()=>action(q=>{
    q.bins=q.bins.filter(b=>b.id!==id);for(const a of q.pack)if(a.bin===id)a.bin=q.bins[0].id
  },{p,...close,after:()=>K.drop(x.photo)}))
 };
 ACTS.trPack=id=>{
  const p=work(),x=item(p,'pack',id),list=p.bins.map(b=>[b.id,b.n]);
  form(x?'編輯行李':'新增行李',()=>h`${input('n','物品名稱',x?.n,'text',{req:true,ph:'例　帆布袋'})}
    ${group(num('q','數量',x?.q||1,{min:1,max:9999,step:1,req:true}),num('g','每件重量（g）',x?.g||'',{max:1e6}))}
    ${group(select('kind','類別',T.packGroups,x?.kind||'其他'),select('bin','行李箱',list,x?.bin))}
    ${group(input('place','箱內位置',x?.place),select('who','負責人',J.who(p),x?.who||p.members[0].id))}
    ${area('note','備註',x?.note,'物品特徵、歸還或借用資訊')}
    ${check('done','已打包',x?.done)}${check('back','回程已清點',x?.back)}
    ${K.filePick(x?.photo,'ph','物品及位置照片')}
    ${x?.why?quiet('加入原因 · '+x.why,'paw'):''}`,async(v,f,o)=>{
     const n=ensure(v.n),photo=await K.upload(f,o,x?.photo);
     edit(q=>upsert(q,'pack',{...x,n,q:+v.q,g:+v.g,kind:v.kind,bin:v.bin,who:v.who,note:v.note,place:v.place,done:!!v.done,back:!!v.back,keep:true,id:x?.id||uid('i'),photo}),{p,...close,after:()=>K.drop(x?.photo)})
    },{extra:()=>toss('pack',x)})
 };
 ACTS.trPackFile=()=>{const p=work();K.saveCSV('BLUU-'+p.start+'-packing',[
  ['類別','物品','數量','單件克數','行李箱','箱內位置','負責人','去程','回程','備註'],
  ...p.pack.map(x=>[x.kind,x.n,x.q,x.g||'',boxOf(p,x).n,x.place,item(p,'members',x.who)?.n,x.done?'是':'',x.back?'是':'',x.note])
 ])};
 const doorGroups=[
  ['離家前',['確認門窗與電器','清理垃圾及冰箱','安排植物和寵物照護','核對證件與交通','記得充電設備']],
  ['退房前',['查看抽屜、床邊與插座','檢查浴室、冰箱與保險箱','收回寄放物品','確認退房帳單與交通','交回房卡']],
  ['抵達後',['領取行李並確認外觀','確認下一段交通','整理退稅與收據','歸還借用物品','收好票券和證件']]
 ];
 ACTS.trBringHome=()=>{
  const dlg={title:'旅行防遺忘',body:()=>{
   const p=work();
   return h`${doorGroups.map(([n,arr],i)=>h`<h3>${n}</h3>${arr.map((x,j)=>check('c',x,p.door?.includes('c'+i+j),'1','trDoor:c'+i+j))}`)}
    ${jump('trTodo','cal','加上自己的待辦')}`
  }};
  Sheet.open(dlg)
 };
 ACTS.trDoor=(v,id)=>action(q=>q.door=v?K.uniq([...(q.door||[]),id]):(q.door||[]).filter(x=>x!==id));
 const topics=['全部','未讀','已確認'];
 function ref(p,x){
  const c=p.cities.find(c=>c.name===x.city)||p.cities[0],source=x.url?[x.source||'自行收藏的網址',x.url]:A.ref(c,x.key||'');
  return source&&source[1]?source:null
 }
 function since(x){return x.updated?'更新 '+x.updated:x.auto?'清單整理於 2026.12.27':'自訂項目'}
 function notes(p,s){
  const i=+s.topic||0,arr=p.notes.filter(x=>i===0||x.done===(i===2));
  return h`<div class="trListHead"><h2>旅行須知</h2>${icoBtn('trNote','plus','新增須知')}</div>
   ${quiet('請依國籍向官方核對簽證、海關與安全規定','safePin')}
   <div class="trShortcuts">${topics.map((n,j)=>chip('trTopic:'+j,n,i===j))}</div>
   <div class="trPaperGrid">${arr.map(x=>{
    const r=ref(p,x);
    return h`<article class="trMemo"><h3>${x.n}${icoBtn('trNote:'+x.id,'edit','編輯須知')}</h3>
      <p class="trText">${x.body}</p>${x.applies?quiet(x.applies,'pin'):''}
      ${r?link(r[1],r[0]):h`<span class="trMuted">請加入適用的官方來源</span>`}
      <div class="trRead">${checkRow({id:x.id,n:x.done?'已讀':'我已閱讀',done:x.done},'trTick:notes:'+x.id,'trNote:'+x.id,x.read||since(x))}</div>
    </article>`
   })}</div>${arr.length?'':empty('book',i===1?'都讀過了':'沒有符合的項目','可自行增加須知與查證網址。')}`
 }
 function task(p,x,k){
  const person=item(p,'members',x.who);
  const opts=[person?.n,x.note,x.before===-1?'回程前一天':x.before===0?'出發日':x.before?'出發前 '+x.before+' 天':''].filter(Boolean);
  return h`<div class="trTask">${x.d?h`<time>${day(x.d)} ${x.t||''}</time>`:''}
   ${checkRow(x,'trTick:'+k+':'+x.id,(k==='checks'?'trCheck:':'trTodo:')+x.id,opts.join(' · '))}
   </div>`
 }
 function prep(p,s){
  const a=T.prep(p),m=s.prep||'todo',list=p.todo.slice().sort(T.compare);
  return h`<div class="trProgress">${head2('準備進度 '+a.pct+'%')}${K.progress(a.n,a.total,'旅行準備')}<p>${a.n} / ${a.total} 項，入境資格請另查</p></div>
    ${J.mode('trPrepTab',[['todo','準備時間軸'],['notes','須知 '+ratio(p.notes)],['checks','出發檢查']],m)}
    ${m==='notes'?notes(p,s):m==='todo'?h`
     <div class="trColumns"><div>${head2('出發與回程','trTodo','加待辦')}${list.map(x=>task(p,x,'todo'))}</div>
     <div>${head2('核對資料')}${jump('trPrepTab:notes','safePin','旅行須知',ratio(p.notes)+' 項已讀')}
      ${jump(url('pack',p),'suitcase','行李箱',ratio(p.pack)+' 項已打包')}
      ${jump('trBringHome','lodge','出發、退房與回家檢查')}
      ${jump('trSync','layers','檢視行程變動與建議')}
      ${jump('trAgenda','cal','匯出準備日曆','下載 iCalendar 檔案')}
      ${jump('trSafety','careCase','安全與聯絡方式')}
      ${quiet('請按申請期限調整，可匯出行事曆')}
     </div></div>`:h`
     ${head2('旅行準備好了嗎？','trCheck','加項目')}
     <div class="trPaperGrid"><section class="trMemo">${p.checks.slice(0,Math.ceil(p.checks.length/2)).map(x=>task(p,x,'checks'))}</section>
      <section class="trMemo">${p.checks.slice(Math.ceil(p.checks.length/2)).map(x=>task(p,x,'checks'))}</section></div>
     ${quiet('行程有變時，請重新核對勾選項目')}`}`
 }
 sub('prep','出發準備','safePin',prep,'須知');
 ACTS.trPrepTab=k=>{state(work()).prep=k;UI.render()};
 ACTS.trTopic=i=>{state(work()).topic=i;UI.render()};
 ACTS.trNote=id=>{
  const p=work(),x=item(p,'notes',id);
  form(x?'旅行須知':'新增旅行須知',()=>h`
   ${input('n','要確認的事',x?.n,'text',{req:true})}${area('body','須知內容',x?.body,'',2500,4,true)}
   ${input('applies','適用條件',x?.applies,'text',{ph:'城市、日期、轉機情境等'})}
   ${input('source','來源名稱',x?.source)}${input('url','查證網址',x?.url,'url',{ph:'https://',maxlength:1400})}
   ${input('updated','最後核對日期',x?.updated||'','date')}
   ${check('done','我已閱讀',x?.done)}
   ${x&&ref(p,x)?link(ref(p,x)[1],ref(p,x)[0]):''}`,v=>{
    if(v.url&&!K.validLink(v.url))throw Error('請填寫 https 網址。');
    const n=ensure(v.n),body=ensure(v.body,'請填寫內容。'),done=!!v.done;
    edit(q=>upsert(q,'notes',{...x,...v,n,body,id:x?.id||uid('n'),done,read:done?x?.read||today():'',keep:true}),{p,...close})
   },{extra:()=>toss('notes',x)})
 };
 function taskForm(k,id,preset={}){
  const p=work(),x=item(p,k,id),a=x||preset,dated=k==='todo';
  form(title[k],()=>h`${input('n','要做什麼？',a.n,'text',{req:true})}
    ${dated?group(input('d','日期',a.d||p.start,'date',{req:true}),input('t','時間',a.t,'time')):''}
    ${select('who','負責人',J.who(p),a.who)}
    ${area('note','備註',a.note)}${check('done','已完成',a.done)}`,v=>{
      const n=ensure(v.n),auto=a.auto&&(!dated||v.d===a.d),r={...a,...v,auto,n,id:x?.id||uid('t'),done:!!v.done,keep:true};
      if(!auto)delete r.before;
      edit(q=>upsert(q,k,r),{p,...close})
    },{extra:()=>toss(k,x)})
 }
 ACTS.trTodo=id=>taskForm('todo',id);
 ACTS.trCheck=id=>taskForm('checks',id);
 Object.assign(J,{counted,ratio,kg,grams,boxOf,checkRow,upsert,bags,ref,taskForm})
})();
