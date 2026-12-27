'use strict';
(()=>{
 const A=BluuAtlas,T=BluuTravel,J=BluuJournal,K=BluuKit;
 const {input,num,select,area,check,group,row,attr,quiet,tag,empty,link,form,amount,ensure}=K;
 const {work,go,url,state,sub,action,edit,item,remove,day,span,ticket,views,current,daysBar}=J;

 const member=(p,id)=>item(p,'members',id)||p.members[0];
 const who=p=>member(p,state(p).who).id;

 const swatch=['#dcf0fb','#fce3d4','#dbeddb','#e6dffa','#f9f2c8','#f8e1eb'];
 const tabs=[['tasks','分工'],['meet','集合'],['poll','投票'],['note','筆記'],['read','須知']];
 const iconFor={集合:'pin',公告:'stampMail',筆記:'paper',照片:'photo'};
 function people(p,k){
  return h`<div class="trPeople">${p.members.map((x,i)=>h`<button data-a="trWho:${x.id}" aria-pressed="${k===x.id}">
   <b style="background-color:${swatch[i%swatch.length]}">${Array.from(x.n.trim())[0]||i+1}</b><small>${x.n}</small>
  </button>`)}</div>`
 }
 const by=p=>p.members.map(x=>[x.id,x.n]);
 const nextTasks=(p,id)=>[...p.todo.filter(x=>x.who===id&&!x.done),...p.pack.filter(x=>x.who===id&&!x.done)];
 const groups=[
   ['todo','準備待辦','trTodo','list'],['pack','負責打包','trPack','suitcase'],['checks','出發檢查','trCheck','check'],['files','預約與票券','trFile','pass'],['stops','負責的行程','trStop','pin']
 ];
 function tasks(p,m){
  const list=[];
  for(const [k,n,act,icon]of groups){
    const rows=p[k].filter(x=>(x.who||'')===(m?.id||'')).sort(T.compare);
    if(!rows.length)continue;
    const plain=k==='stops'||k==='files';
    // One person may be carrying all the luggage. Reuse the packing categories
    // instead of opening dozens of checkboxes as a single section.
    const byKind=k==='pack'&&rows.length>6;
    const sets=byKind?T.packGroups.map((name,i)=>[k+i,name,rows.filter(x=>(T.packGroups.includes(x.kind)?x.kind:'其他')===name)]):[[k,n,rows]];
    for(const [id,title,items]of sets)if(items.length)list.push({id,icon,title,
       stats:plain?items.length+' 項':J.ratio(items),count:items.length,complete:!plain&&items.every(x=>x.done),
       body:items.map(x=>{
        const extra=[x.d||'',x.t||'',x.kind||x.status,x.q?'× '+x.q:''].filter(Boolean).join(' · ');
        return plain?jump(act+':'+x.id,icon,x.n,extra):J.checkRow(x,'trTick:'+k+':'+x.id,act+':'+x.id,extra)
       })})
  }
  return h`<div class="trTasks">${btn('trHandOut','分配','s sm','pals')}${btn('trNewTask','加待辦','s sm','plus')}${btn('trWhoFree',m?'未分配':'看個人','s sm','list')}</div>
   ${m?quiet(m.n+' · 待辦和行李剩 '+nextTasks(p,m.id).length+' 項','suitcase'):tag('尚未分配')}
   ${list.length?J.folds(p,'member-'+(m?.id||'free'),list):empty('check','還沒有分工','可分配現有項目或新增待辦')}`
 }
 function story(p,x){
  const name=J.member(p,x.by),has=x.kind==='集合';
  return h`<div class="trPostcardNote ${has?'meeting':''}">
   <div>${ic(iconFor[x.kind]||'paper')}${x.kind}　·　${name}<button data-a="trGroupPost:${x.id}">編輯</button></div>
   ${x.d?h`<small>${x.d}　${x.t||''}</small>`:''}
   <h3>${x.n}</h3>
   ${x.address?h`<p>${ic('pin')} ${x.address}</p>`:''}
   ${x.note?h`<p class="trText">${x.note}</p>`:''}
   ${x.photo?K.photo(x.photo,x.n):''}
   ${has?row(btn('trMeeting:'+x.id,'加入行程','s sm','cal'),x.address?btn('trMeetMap:'+x.id,'查路線','s sm','tripMap'):''):''}
  </div>`
 }
 function messages(p,meeting=false){
  const rows=(p.posts||[]).filter(x=>meeting?['集合','公告'].includes(x.kind):!['集合','公告'].includes(x.kind)).slice().sort(meeting?T.compare:(a,b)=>b.at-a.at);
  return h`${row(btn('trGroupNew:'+(meeting?'集合':'筆記'),meeting?'安排集合':'寫筆記','','plus'),btn('trGroupNew:'+(meeting?'公告':'照片'),meeting?'新增公告':'放張照片','s',meeting?'stampMail':'photo'))}
   ${rows.length?rows.map(x=>story(p,x)):empty(meeting?'pin':'paper',meeting?'一起約個時間吧':'一起留下小片段',meeting?'先記在集合板，確認後再加入行程。':'請核對署名，訊息只在本機顯示')}
   ${meeting?jump('trSafety','careCase','安全與聯絡方式','只供自己查閱'):''}`
 }
 function votes(p,x,id){
  const a=p.members.map(m=>x.picks[m.id]).filter(Boolean);
  return h`<section class="trPoll"><div>${tag(x.kind)}<small>${a.length} / ${p.size} 人已選擇</small></div>
   <h3>${x.n}</h3>${x.note?h`<p>${x.note}</p>`:''}
   ${x.options.map((v,i)=>{
    const count=a.filter(n=>v.id===n).length;
    return h`<button aria-pressed="${x.picks[id]===v.id}" data-a="${(x.closed?'trBallotShow':'trVote')+':'+x.id+':'+v.id}"><i style="width:${100*count/(p.size||1)}%"></i><span>${v.n}</span><b>${count} 票</b></button>`
   })}
   ${row(btn('trBallotShow:'+x.id,'投票詳情','s sm','info'),btn('trBallotEnd:'+x.id,x.closed?'重開投票':'結束投票','s sm','check'))}
  </section>`
 }
 function polls(p,m){
   const list=p.ballots||[];
   return h`${head2('想去哪一站？','trBallotNew','發起投票')}
     ${quiet('記錄 '+m.n+' 的票，每人一票，再點可收回','pals')}
     ${list.length?list.slice().reverse().map(x=>votes(p,x,m.id)):empty('pals','還沒有投票','列出想一起選的景點或餐廳','trBallotNew','建立投票')}`
 }
 function read(p,m){
  const rows=p.notes.map(x=>({...x,yes:m.id==='m0'?x.done:!!x.readBy?.includes(m.id)}));
  return h`${head2(m.n+' 的旅行須知')}
   ${quiet('由本人勾選，不代表符合入境資格')}
   ${K.progress(rows.filter(x=>x.yes).length,rows.length,'已閱讀的須知')}
   ${rows.map(x=>J.checkRow(x,'trPersonRead:'+x.id,'trNote:'+x.id,x.body,'','yes'))}`
 }
 sub('group','旅伴分工','pals',(p,s)=>{
  const id=who(p),m=member(p,id),k=s.together||'tasks';
  return h`<div class="trColumns"><div>
    ${head2('同行　'+p.size+' 人','trPeopleEdit','編輯暱稱')}
    ${people(p,id)}
    ${quiet('同機共用，旅伴可見全部資料','pals')}
    <details class="trManageRows"><summary>${ic('pals')}同行設定與帳本${ic('right')}</summary>
      ${J.peerEntry?.(p)||''}
      ${jump(url('ledger',p),'wallet','共同帳本','多幣別支出與分帳')}
      ${jump('trEdit','edit','調整人數與預算')}
    </details>
   </div><div>
    ${J.mode('trTogether',tabs,k)}
    ${k==='tasks'?tasks(p,s.free?null:m):k==='poll'?polls(p,m):k==='read'?read(p,m):messages(p,k==='meet')}
   </div></div>`
 },'旅伴');
 ACTS.trTogether=k=>{state(work()).together=k;UI.render()};
 ACTS.trWho=id=>{const s=state(work());s.who=id;s.free=false;UI.render()};
 ACTS.trWhoFree=()=>{const s=state(work());s.free=!s.free;UI.render()};
 ACTS.trPersonRead=id=>{
  const p=work(),k=who(p);
  if(k==='m0')return ACTS.trTick('notes',id);
  action(q=>{const x=item(q,'notes',id);x.readBy=(x.readBy||[]).includes(k)?x.readBy.filter(m=>m!==k):[...(x.readBy||[]),k]},{p})
 };
 ACTS.trPeopleEdit=()=>{
  const p=work();
  form('旅伴暱稱',()=>h`${quiet('分工和帳目會同步更名，請勿填證號')}
   <div class="bkFields">${p.members.map((m,i)=>input('member_'+m.id,i?'旅伴 '+i:'自己',m.n,'text',{req:true,maxlength:32}))}</div>`,v=>{
     const names=p.members.map(m=>ensure(v['member_'+m.id]));
     if(K.uniq(names).length!==p.size)throw Error('請用不同暱稱以便分辨。');
     edit(q=>q.members.forEach((m,i)=>m.n=names[i]),{p,all:true})
   })
 };
 ACTS.trNewTask=()=>J.taskForm('todo','',{who:who(work()),d:current()});
 ACTS.trHandOut=()=>{
   const p=work(),k=who(p);
   const eligible=groups.slice(0,3);
   const a=eligible.map(([name,title])=>[name,title,p[name].filter(x=>!x.done)]);
   form('指派準備工作',()=>h`${select('who','交給誰？',J.who(p),k)}
    ${quiet('勾選要移交的項目，已完成的請個別修改')}
    ${a.map(([name,title,list])=>list.length?h`<details class="trImportRows" ${attr('open',name==='todo')}><summary>${title} · ${list.length}</summary>
     ${list.map(x=>check('items',h`<b>${x.n}</b><small>${J.member(p,x.who)}</small>`,false,name+'/'+x.id))}</details>`:'')}`,(v,f)=>{
      const list=new FormData(f).getAll('items');if(!list.length)throw Error('請先選擇一項。');
      edit(q=>{for(const k of list){const [t,id]=k.split('/');item(q,t,id).who=v.who}},{p,all:true,msg:'分工已更新',after:()=>{state(p).who=v.who;state(p).free=!v.who;UI.render()}})
   },{button:'更新分工'})
 };
 function post(p,x,kind){
  const a=x||{},id=a.id||uid('b'),meet=kind==='集合';
  form('旅伴'+kind,()=>h`
    ${input('n',meet?'集合地點':'標題',a.n,'text',{req:true})}
    ${select('by','署名',by(p),a.by||who(p))}
    ${group(input('d','日期',a.d||current(p),'date',{req:true}),input('t','時間',a.t,'time',{req:meet}))}
    ${meet?input('address','詳細地址',a.address):''}
    ${area('note',meet?'集合方式與備案':'內容',a.note)}
    ${K.filePick(a.photo,'ph','附上照片')}
    ${quiet('儲存在這本手帳，不會傳送給其他裝置。')}`,async(v,f,o)=>{
      const n=ensure(v.n),photo=await K.upload(f,o,a.photo);if(kind==='照片'&&!photo)throw Error('請選擇一張照片。');
      edit(q=>{q.posts=q.posts||[];J.upsert(q,'posts',{id,n,kind,d:v.d,t:v.t,by:v.by,photo,address:v.address||'',note:v.note,at:Date.now()})},
        {p,all:true,after:()=>K.drop(a.photo)})
    },{extra:()=>x?btn('trGroupDel:'+id,'移除','s warn'):''})
 }
 ACTS.trGroupPost=id=>{const p=work(),x=item(p,'posts',id);if(x)post(p,x,x.kind)};
 ACTS.trGroupNew=k=>{if(Object.hasOwn(iconFor,k))post(work(),null,k)};
 ACTS.trGroupDel=id=>{const p=work(),x=item(p,'posts',id);remove('posts',id,'旅伴紀錄',null,{after:()=>K.drop(x?.photo)})};
 ACTS.trMeeting=id=>{
  const p=work(),x=item(p,'posts',id);if(!x)return;
  J.addStop(p,null,{n:x.n,d:x.d,t:x.t,kind:'集合',note:x.note,address:x.address,who:x.by,dur:20,keep:true})
 };
 ACTS.trMeetMap=id=>{const x=item(work(),'posts',id);if(x)Sheet.open({title:x.n,body:()=>J.journey(x)})};
 function pollForm(prefill=''){
  const p=work(),defaults=p.stops.filter(x=>x.d===current(p)&&x.kind!=='休息');
  form('一起投票',()=>h`
    ${input('n','想一起決定的事','','text',{ph:'明天午餐吃什麼？',req:true})}
    ${select('kind','主題',['景點','餐廳','活動','其他'])}
    ${area('choices','選項',prefill,'每行一個，最多 12 個',1500,4,false)}
    ${defaults.length?h`<details><summary>從今天的安排挑選</summary><div class="trImportRows">${defaults.map((x,i)=>check('from',x.n,false,i))}</div></details>`:''}
    ${area('note','附註')}`,(v,f)=>{
      const names=K.uniq([...v.choices.split('\n'),...new FormData(f).getAll('from').map(i=>defaults[i].n)].map(s=>s.trim()));
      const id=uid('b'),n=ensure(v.n);
      if(names.length<2||names.length>12||names.some(n=>n.length>100))throw Error('填 2 至 12 項，每項限 100 字');
      const r={id,n,kind:v.kind,options:names.map((n,i)=>({id:'o'+i,n})),note:v.note,picks:{},closed:false};
      edit(q=>{q.ballots=q.ballots||[];J.upsert(q,'ballots',r)},{p,all:true,go:'group',after:()=>ACTS.trTogether('poll')})
   },{button:'放上投票板'})
 }
 ACTS.trBallotNew=()=>pollForm();
 ACTS.trBallotStop=id=>{const p=work(),x=item(p,'stops',id);if(x)pollForm(x.n+'\n')};
 ACTS.trVote=(id,k)=>{
    const p=work(),m=who(p);
    action(q=>{
      const x=item(q,'ballots',id);if(!x||x.closed||!x.options.some(y=>y.id===k))throw Error('投票已結束。');
      if(x.picks[m]===k)delete x.picks[m];else x.picks[m]=k
    },{p})
 };
 ACTS.trBallotShow=id=>{
  const p=work(),x=item(p,'ballots',id);if(!x)return;
  const names=k=>p.members.filter(y=>x.picks[y.id]===k).map(y=>y.n);
  Sheet.open({title:x.n,body:()=>h`${quiet(x.closed?'已結束':'仍在投票','pals')}
   ${x.options.map(a=>jump('trBallotAdd:'+id+':'+a.id,'plus',a.n,names(a.id).join('、')||'暫時沒有人選擇'))}
   ${quiet('點選選項可加入行程草稿。')}
   ${btn('trBallotRemove:'+id,'移除投票','s warn sm','trash')}`})
 };
 ACTS.trBallotEnd=id=>{
   const p=work(),x=item(p,'ballots',id);if(!x)return;
   action(q=>{item(q,'ballots',id).closed=!x.closed},{p,msg:x.closed?'已重開投票':'投票已結束'})
 };
 ACTS.trBallotRemove=id=>remove('ballots',id,'投票');
 ACTS.trBallotAdd=(id,k)=>{
  const p=work(),x=item(p,'ballots',id),a=x?.options.find(r=>r.id===k);
  if(a)J.addStop(p,null,{n:a.n,kind:x.kind==='餐廳'?'美食':'自由探索',note:'投票提案 · '+x.n})
 };
 J.stopExtras=(p,x)=>p.size>1?jump('trBallotStop:'+x.id,'pals','發起旅伴投票'):'';
 Object.assign(J,{whoId:who,teamNames:by})
})();
