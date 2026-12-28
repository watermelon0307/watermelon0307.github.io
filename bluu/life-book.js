'use strict';
/* Tasks and bookmarks use the same optional local journal lock and
   attachment store as private notes. They never count as health events. */
const BluuLife=window.BluuLife=(()=>{
 const C=BluuCare,K=BluuKit,A=BluuApps,T=BluuTravel;
 const {input,area,select,group,row,quiet,check,tag,link,form,ensure,empty}=K;
 const colorList=[['晴空','#9BCBF5'],['薄荷','#8CCFB9'],['晚霞','#F4A697'],['檸檬','#FFD784'],['藤花','#C6AFE7'],['海洋','#648DC9'],['雲霧','#ABB9C7']];
 const code=s=>/^#[a-f0-9]{6}$/i.test(s)?s:colorList[0][1];
 const isId=s=>typeof s==='string'&&T.validId(s);
 const cleanId=id=>isId(id)?id:'';
 const journal=()=>Health.records('journal').filter(x=>!DB.isDemo('care',x.id));
 const records=type=>journal().filter(x=>type==='color'?x.colorDay:x.book?.type===type);
 const find=id=>isId(id)&&C.find('journal',id);
 const titles={later:'稍後收藏',inbox:'智慧收件箱',task:'生活任務',handoff:'生活交接',plain:'白話筆記'};
 const topics=['文章','影片','想去的餐廳','料理','護膚知識','圖片','靈感','其他'];
 const parts=['家務','植物','包裹','寵物照護','其他'];
 const templates={
   '旅行':['確認行程和交通','整理證件與行李','安排家務和植物照護','儲存聯絡資訊和地址'],
   '搬家':['確認交屋時間','整理要帶走的物品','分箱並標上房間','安排搬運和清潔','確認水電與網路'],
   '入學':['核對報到日和文件','準備課表與學用品','確認交通路線','整理隨身物品'],
   '自訂':[]
 };
 const go=(name,sub='')=>'go:'+name+(sub?':'+sub:'');
 const safeDate=d=>T.date(d)?d:today();
 function guard(fn){return C.guard('journal',fn)}
 const gate=()=>jump('pass:open:journal','lock','解鎖生活手帳','使用私人筆記密碼');
 const button=(a,n,art,sub='')=>h`<button data-a="${a}">${img(art)}<span>${n}${sub?h`<small>${sub}</small>`:''}</span></button>`;
 const partsOf=x=>[x.tag,x.value,x.note,x.book?.group,x.book?.url,x.book?.who,x.book?.area,x.book?.text,x.book?.due,...(x.book?.steps||[]).map(s=>s.n)].filter(Boolean);
 function changeScreen(d){if(UI.tab==='health'&&UI.sub==='timeline'&&d){const {start,end}=BluuRecords.range();if(d<start||d>end)BluuRecords.change({kind:'',start:d,end:d})}}
 const colorChip=(color,small='')=>h`<i class="dayPalette ${small}" style="background:${code(color)}"></i>`;
 function editColor(id='',preset={}){
    return C.pageForm('journal',id,preset,{
      n:'色彩日記',body:x=>{
       const color=code(x.colorDay?.color);
       return h`${C.dt(x)}<fieldset class="colorChooser"><legend>今天的顏色</legend>
        <div>${colorList.map(([n,c],i)=>h`<button type="button" data-a="lifeTint:${i}" aria-pressed="${color.toUpperCase()===c}">${colorChip(c)}${n}</button>`)}</div>
        <label>自訂顏色<input type="color" name="color" value="${color}" data-i="lifeCustom"></label>
        </fieldset>${input('value','一句話',x.value,'text',{ph:'記住今天的小事',maxlength:80})}
        ${area('note','日記',x.note,'文字、照片或聲音都可以',4000,3)}`
      },
      read:(v,f,x,o)=>{
       const color=code(v.color).toUpperCase();
       const title=colorList.find(([,c])=>c===color)?.[0]||'我的顏色';
       return {...C.checkWhen(v),tag:'色彩日記',colorDay:{color,title},value:v.value.trim()||title,note:v.note.trim()}
      },
      afterSave:x=>changeScreen(x.d)
    })
 }
 const markColor=f=>{
   const c=f.elements.color.value.toUpperCase();
   for(const [i,b] of [...f.querySelectorAll('.colorChooser button')].entries())b.setAttribute('aria-pressed',String(colorList[i][1]===c))
 };
 ACTS.lifeTint=(i,b)=>{if(!colorList[i]||!b.form)return;b.form.elements.color.value=colorList[i][1];markColor(b.form)};
 ACTS.lifeCustom=()=>{const f=$('.colorChooser')?.closest('form');if(f)markColor(f)};
 ACTS.lifeColor=id=>editColor(cleanId(id),{d:Sheet.top()?.logDate});
 function colors(){
    const a=records('color');
    const o={title:'色彩日記',protected:true,n:24,body:()=>h`<div class="colorList">
      ${a.length?a.slice(0,o.n).map(x=>h`<button data-a="lifeColor:${x.id}">${colorChip(x.colorDay.color)}
       <div><small>${x.d}　${x.t}</small><b>${x.value}</b>${x.files?.length?tag(x.files.length+' 個附件'):''}</div>${ic('right')}</button>`):empty('book','今天是什麼顏色？','用一個顏色留住今天')}</div>
      ${a.length>o.n?btn('lifeMore','顯示更多','s wide'):''}`,foot:()=>btn('lifeColor','寫色彩日記','wide','plus')};
    Sheet.open(o)
 }
 ACTS.lifeColors=()=>guard(colors);
 ACTS.lifeMore=()=>{const o=Sheet.top();if(o?.n){o.n+=24;Sheet.refresh()}};
 function open(x){
    if(!x||Vault.locked('journal'))return toast('請重新開啟手帳');
    if(x.colorDay)return editColor(x.id);
    if(x.book?.type==='task')return showTask(x.id);
    if(x.book?.type==='handoff')return editPass(x.id);
    if(x.book?.type==='plain')return plain(x.id);
    if(x.book?.type)return keep(x.book.type,x.id);
    ACTS.log2('journal',x.id)
 }
 ACTS.lifeItem=id=>guard(()=>open(find(id)));
 function keep(type='later',id='',draft={}){
   if(!['later','inbox'].includes(type))return;
   return C.pageForm('journal',id,draft,{
     n:type==='later'?'收藏':'收件項目',
     body:x=>{
       const d=x.book||{},arr=type==='later'?topics:['截圖','照片','通知','文件','說明書','商品標籤','其他'];
       return h`${input('value','標題',x.value,'text',{ph:type==='inbox'?'檔名或重點':'想稍後再看的內容',maxlength:90})}
         ${group(select('group','分類',arr,d.group),input('d','日期',x.d||today(),'date',{max:today(),req:true}))}
         ${type==='later'?input('url','網址',d.url,'url',{ph:'https://',maxlength:1500}):''}
         ${type==='later'?group(input('minutes','預計分鐘',d.minutes||'','number',{min:1,max:1440,step:1}),check('seen','已看完',d.seen)):''}
         ${type==='later'?input('position','接續位置',d.position,'text',{ph:'例如第 12 頁或 03:25'}):''}
         ${area('note','內容或備註',x.note,'貼上文字，或加入下方附件',6000,4)}
         ${d.url?link(d.url,'開啟已存網址'):''}
         ${btn('lifeRead','從圖片或文件讀字','s sm','camera')}`
     },
     read:(v,f,x,o)=>{
        const url=String(v.url||'').trim();if(url&&!K.validLink(url))throw Error('請填寫有效的 HTTPS 網址');
        const value=(v.value.trim()||v.note.trim().split('\n')[0]||o.localFiles?.queue?.[0]?.file?.name||url).slice(0,90);
        const book={type,group:v.group,url,minutes:+v.minutes||0,seen:!!v.seen,position:v.position?.trim()||''};
        if(!T.date(v.d)||v.d>today())throw Error('請核對日期');
        return {tag:titles[type],value:ensure(value,'請輸入內容或加入檔案'),note:v.note.trim(),book,d:v.d,t:x.t||nowHM()}
     },
     afterFields:x=>h`${x.id&&x.note&&!A.hidden(7)?btn('lifeExplain:'+x.id,'整理重點','s sm','spark'):''}
      ${x.id&&type==='inbox'?btn('lifeConvert:'+x.id,'移到稍後收藏','s sm','heart'):''}`,
     afterSave:()=>{if(type==='later'&&UI.tab==='journal'&&UI.sub==='keep')keepState.filter=''}
   })
 }
 ACTS.lifeRead=()=>{
    const d=Sheet.top();
    BluuReader.pickText(text=>{
       if(d.closed||Sheet.top()!==d)return;
       const field=document.getElementById(d.id)?.elements.note;
       if(!field)return;
       if((field.value+'\n'+text).trim().length>field.maxLength)return toast('內容太長，請分段帶入');
       field.value=(field.value+'\n'+text).trim();field.focus()
    },{limit:6000})
 };
 ACTS.lifeSave=(kind,id)=>guard(()=>keep(kind,cleanId(id)));
 ACTS.lifeConvert=id=>{
    const x=find(id);if(x?.book?.type!=='inbox')return;
    ask2('移到稍後收藏？','使用已儲存的內容與附件','移動',async()=>{
       if(!x||x!==find(id))return toast('資料已變更');
       if(await Vault.save(id,{...x,tag:titles.later,book:{...x.book,type:'later',group:'其他'}})){
         Sheet.closeAll(true);UI.render();toast('已移到收藏')
       }
    })
 };
 const keepState={filter:'',q:'',n:30};
 function combined(){
   const entries=records('later').map(x=>({cmd:'lifeItem:'+x.id,n:x.value,tag:x.book.group,im:'hf_postnote',memo:x.note,sub:[x.book.seen?'看完了':'',x.book.minutes?x.book.minutes+' 分鐘':'',x.d].filter(Boolean).join(' · ')}));
   if(A.allowed('recipes'))for(const id of DB.pref('favr',[])){
      const r=isId(id)&&getRecipe(id);if(r)entries.push({cmd:'recipe:'+id,n:r.n,tag:'食譜',im:r.im||'d_'+id,memo:r.cu,sub:[r.cu,r.min?r.min+' 分鐘':''].filter(Boolean).join(' · ')})
   }
   if(A.allowed('move'))for(const id of DB.pref('favc',[])){
      const c=isId(id)&&getCourse(id);if(c)entries.push({cmd:'course:'+id,n:c.n,tag:'課程',im:'m_'+(c.mv?.[0]||'co_ready'),sub:c.min+' 分鐘'})
   }
   if(A.allowed('vanity')&&!Vault.locked('skin'))for(const p of BluuSkin.products(true)){
      if(p.favorite&&isId(p.id))entries.push({cmd:'skInfo:'+p.id,n:p.n,tag:'產品',im:'hf_mirror',memo:p.note,sub:p.brand})
   }
   return entries
 }
 const keepResults=()=>{
   const {filter,q,n}=keepState,s=q.trim().normalize('NFKC').toLowerCase();
   const a=combined().filter(x=>(!filter||x.tag===filter)&&(!s||[x.n,x.memo,x.tag,x.sub].join(' ').normalize('NFKC').toLowerCase().includes(s)));
   return h`<div class="lifeKeepGrid">${a.slice(0,n).map(x=>h`<button data-a="${x.cmd}">
    ${img(x.im&&imgSrc(x.im)?x.im:'hf_book')}<span><small>${x.tag}</small><b>${x.n}</b><small>${x.sub||''}</small></span>${ic('right')}
    </button>`)}</div>${a.length>n?btn('lifeNext','顯示更多','s wide'):''}
    ${!a.length?empty('heart',s||filter?'找不到符合的收藏':'把喜歡的事物收起來','食譜、課程和產品收藏會一起顯示','lifeSave:later','新增收藏'):''}`
 };
 PAGES['journal-keep']=()=>{
    const choices=K.uniq(['食譜','課程','產品',...combined().map(x=>x.tag)]);
    return h`${back('go:journal','生活手帳')}${title2('LIBRARY','我的收藏',icoBtn('lifeSave:later','plus','新增收藏'))}
     ${Vault.locked('journal')?gate():''}
     <div class="apFind">${ic('search')}<input type="search" value="${keepState.q}" data-i="lifeQuery" placeholder="搜尋我的收藏" aria-label="搜尋我的收藏"></div>
     <div class="chips x lifeKinds">${['',...choices].map((c,i)=>chip('lifePickKind:'+i,c||'全部',keepState.filter===c))}</div>
     <div id="lifeResult">${keepResults()}</div>`
 };
 ACTS.lifePickKind=i=>{
   const pick=['',...K.uniq(['食譜','課程','產品',...combined().map(x=>x.tag)])][i];
   if(pick!=null){keepState.filter=pick;keepState.n=30;UI.render();$('.lifeKinds [aria-pressed=true]')?.scrollIntoView({block:'nearest',inline:'center'})}
 };
 ACTS.lifeQuery=q=>{keepState.q=q;keepState.n=30;const el=$('#lifeResult');if(el)el.innerHTML=val(keepResults())};
 ACTS.lifeNext=()=>{keepState.n+=30;UI.render()};
 function itemRow(x){
    const d=x.book;
    return jump('lifeItem:'+x.id,({task:'check',inbox:'paper',plain:'spark',later:'heart',handoff:'stampMail'})[d.type]||'book',x.value,
      [d.group||d.who||titles[d.type],d.type==='task'?d.steps.filter(v=>v.done).length+' / '+d.steps.length:d.due||x.d].filter(Boolean).join(' · '))
 }
 function listing(type){
    const a=records(type),act=({inbox:'lifeSave:inbox',handoff:'lifePass',task:'lifeNewTask',plain:'lifePlain'})[type];
    if(!act)return;
    const o={title:titles[type],protected:true,n:24,body:()=>h`
      ${type==='inbox'?h`<div class="lifeTools">${button('lifeSave:inbox','照片與文件','hf_file')}${button('lifeScan','本機文字辨識','hf_lens')}</div>`:''}
      ${type==='handoff'?row(btn('lifeOut','預覽交接單','s sm','paper')):''}
      ${a.length?a.slice(0,o.n).map(itemRow):empty('book','還沒有'+titles[type],({task:'把事情拆成容易接續的步驟',inbox:'截圖、照片和通知都能收在這裡',plain:'整理指示、日期和待辦',handoff:'整理家務、植物或包裹的照顧方式'})[type])}
      ${a.length>o.n?btn('lifeMore','顯示更多','s wide'):''}`,foot:()=>btn(act,'新增','wide','plus')};
    Sheet.open(o)
 }
 ACTS.lifeList=t=>guard(()=>listing(t));
 ACTS.lifeScan=()=>guard(()=>BluuReader.pickText(text=>keep('inbox','',{value:text.split('\n')[0].slice(0,48),note:text,book:{group:'文件'}}),{limit:6000}));
 function editPass(id='',draft={}){
   return C.pageForm('journal',id,draft,{
     n:'交接事項',attach:false,body:x=>h`
      ${group(select('group','類別',parts,x.book?.group),input('who','交給誰',x.book?.who))}
      ${input('value','事項',x.value,'text',{ph:'陽台上的薄荷',req:true})}
      ${group(input('area','位置',x.book?.area),input('due','日期',x.book?.due,'date'))}
      ${area('note','做法與注意事項',x.note,'請勿填入密碼或私密資料',1600,5,true)}
      ${check('done','已交接',x.book?.done)}
      ${quiet('只在手帳整理，不會自動傳送')}`,
     read:(v,f,x)=>({tag:titles.handoff,d:x.d||today(),t:x.t||nowHM(),value:ensure(v.value),note:ensure(v.note,'請補充交接說明'),
       book:{type:'handoff',who:v.who.trim(),area:v.area.trim(),group:v.group,due:v.due,done:!!v.done}})
   })
 }
 ACTS.lifePass=id=>editPass(cleanId(id));
 ACTS.lifeOut=()=>{
    const a=records('handoff');if(!a.length)return toast('請先新增交接事項');
    form('挑選交接內容',()=>h`${a.map(x=>check('pick',x.value,!x.book.done,x.id))}`,(v,f)=>{
       const ids=C.ticks(f,'pick'),list=ids.map(find).filter(x=>x?.book?.type==='handoff');
       if(!list.length)throw Error('請至少選一項');
       const text=list.map(x=>[[x.book.group,x.value].filter(Boolean).join(' · '),[x.book.due,x.book.area,x.book.who].filter(Boolean).join(' ／ '),x.note].filter(Boolean).join('\n')).join('\n\n');
       form('交接單預覽',()=>h`${area('content','核對並編輯',text,'',Math.max(6000,text.length+300),10,true)}
         ${quiet('下載純文字前請確認內容','lock')}`,v=>{saveLocal('BLUU-交接單-'+today()+'.txt',v.content,'text/plain;charset=utf-8');Sheet.close()},{button:'下載到本機',protected:true})
    },{button:'預覽',protected:true})
 };
 ACTS.lifeNewTask=()=>guard(()=>Sheet.open({title:'選擇任務',protected:true,body:()=>h`<div class="lifeTools">
    ${Object.keys(templates).map((t,i)=>button('lifeDraft:'+i,t,['s_walk','hf_work','hf_book','hf_board'][i]))}</div>`}));
 ACTS.lifeDraft=i=>{const t=Object.keys(templates)[+i];if(t)editTask('',{value:t==='自訂'?'':t+'準備',book:{group:t,steps:templates[t].map(n=>({n}))}})};
 function editTask(id='',draft={}){
    return C.pageForm('journal',id,draft,{
      n:'生活任務',attach:false,
      body:x=>h`${input('value','名稱',x.value,'text',{req:true,ph:'新任務'})}
       ${group(input('due','預計完成日期',x.book?.due,'date'),input('who','負責人',x.book?.who))}
       ${area('steps','每行一個步驟',x.book?.steps?.map(s=>s.n).join('\n'),'輸入或貼上步驟',4000,6,true)}
       ${area('note','備註',x.note)}`,
      read:(v,f,x)=>{
        const old=x.book?.steps||[],items=K.uniq(v.steps.split(/\n+/).map(s=>s.trim()));
        if(!items.length||items.length>80)throw Error('請輸入 1 至 80 個步驟');
        return {tag:titles.task,d:x.d||today(),t:x.t||nowHM(),value:ensure(v.value),note:v.note.trim(),
        book:{type:'task',group:x.book?.group||'自訂',who:v.who.trim(),due:v.due,steps:items.map(n=>({n,done:!!old.find(s=>s.n===n)?.done}))}}
      },afterSave:x=>showTask(x.id)
    })
 }
 function showTask(id){
   const render=()=>{
      const x=find(id);if(!x?.book)return '';
      const {steps,due,who,group}=x.book,done=steps.filter(s=>s.done).length;
      return h`<h2>${x.value}</h2><p class="note">${[due,who].filter(Boolean).join(' · ')}</p>
        <div class="lifeTask">${K.progress(done,steps.length,'任務進度')}<span>${done} / ${steps.length}</span></div>
        ${steps.map(({n,done},i)=>h`<button class="lifeCheck" data-a="lifeTick:${i}" aria-pressed="${done}"><i>${done?ic('check'):''}</i>${n}</button>`)}
        ${x.note?h`<p class="note">${x.note}</p>`:''}
        ${group==='旅行'?h`${A.hidden(2)?'':jump('go:travel','plane','開啟旅行手帳')}${jump('lifeList:handoff','stampMail','生活交接')}`:''}`
   };
   Sheet.open({title:'生活任務',protected:true,task:id,body:render,foot:()=>btn('lifeEditTask:'+id,'編輯任務','s wide','edit')})
 }
 ACTS.lifeEditTask=id=>editTask(id);
 ACTS.lifeTick=async i=>{
   const o=Sheet.top(),x=find(o?.task),a=x?.book?.steps;
   if(!a?.[i]||o.busy)return;
   o.busy=true;
   try{
     const steps=a.map((s,j)=>j===+i?{...s,done:!s.done}:s);
     if(await Vault.save(x.id,{...x,book:{...x.book,steps}})&&Sheet.top()===o){Sheet.refresh();UI.render()}
   }finally{o.busy=false}
 };


 // Local extraction retains literal dates. It never schedules or confirms
 // anything from the text of a document.
 function extract(text){
    const source=String(text||'').trim().slice(0,6000);
    const parts=K.uniq(source.split(/[。\n；！？]+/).map(s=>s.trim()).filter(Boolean));
    const dates=K.uniq(source.match(/(?:20\d\d[.年/-])?\d{1,2}[.月/-]\d{1,2}日?(?:\s*(?:下午|上午)?\d{1,2}[:：]\d{2})?|(?:上午|下午)?\d{1,2}[:：]\d{2}|(?:今日|明日|明天|今天|後天|下週[一二三四五六日])/g)||[]);
    const todo=parts.filter(s=>/需|請|帶|準備|確認|必須|完成|繳|付款|歸還|到期|注意|禁止|截止|記得/.test(s)).slice(0,12);
    const terms={'有效期限':'標示可以使用的期限','開封後':'打開包裝之後','攜帶':'記得帶上','須知':'需要知道的事','切勿':'不要','繳交':'交出','逾期':'超過指定時間','檢附':'一起附上','收訖':'已收到','核對':'逐項檢查','辦理':'處理','截止':'最後期限','請於':'請在'};
    const points=(todo.length?todo:parts).slice(0,8).map(s=>s.replace(new RegExp(Object.keys(terms).join('|'),'g'),m=>terms[m]).slice(0,250));
    return {dates:dates.slice(0,16).join('、'),items:points.join('\n')}
 }
 function plain(id='',draft={}){
   return C.pageForm('journal',id,draft,{
     n:'白話筆記',attach:false,
     body:x=>h`${area('text','原文',x.book?.text||'','通知、商品標籤或說明書',6000,4,true)}
       ${row(btn('lifeReadText','讀取文件','s sm','camera'),btn('lifeLocal','本機整理','s sm','book'),
         window.BluuHelp?.ready()?btn('lifeAIText','AI 白話整理','s sm','spark'):'')}
       ${input('value','標題',x.value,'text',{maxlength:80,ph:'這是什麼通知？'})}
       ${input('dates','日期與時間',x.book?.dates,'text',{maxlength:400})}
       ${area('note','重點與待辦',x.note,'整理後請核對原文',3400,6)}
       ${quiet('本機會擷取原文並替換常見用語')}
       ${btn('lifeSteps','帶入生活任務','s sm','check')}`,
     read:(v,f,x)=>{
        const src=ensure(v.text,'請先加入文字');
        return {d:x.d||today(),t:x.t||nowHM(),tag:titles.plain,value:(v.value.trim()||src.split('\n')[0]).slice(0,80),
            note:ensure(v.note,'請先整理或填寫重點'),book:{type:'plain',dates:v.dates,text:src}}
     }
   })
 }
 ACTS.lifePlain=id=>plain(cleanId(id));
 ACTS.lifeExplain=id=>{
   const x=find(id);if(!x)return;
   plain('',{value:x.value,book:{text:x.note}})
 };
 ACTS.lifeReadText=()=>{
    const owner=Sheet.top();
    BluuReader.pickText(t=>{
      if(owner.closed||Sheet.top()!==owner)return;
      const f=document.getElementById(owner.id);
      if(f)f.elements.text.value=t
    },{limit:6000})
 };
 ACTS.lifeLocal=b=>{
   const e=b.form.elements;
   const src=e.text.value.trim();if(!src)return toast('請先加入文字');
   const info=extract(src),write=()=>{
      if(!e.value.value.trim())e.value.value=src.split('\n')[0].slice(0,45);
      e.dates.value=info.dates.slice(0,400);e.note.value=info.items;e.note.focus();
      BluuActions.note('通知重點')
   };
   if(e.note.value||e.dates.value)ask2('重新整理？','會替換草稿中的日期和重點','替換',write);
   else write()
 };
 ACTS.lifeSteps=b=>{
   const e=b.form.elements,lines=K.uniq(e.note.value.split('\n').map(v=>v.trim()));
   if(!lines.length)return toast('先加入重點和待辦');
   editTask('',{value:e.value.value,book:{steps:lines.map(n=>({n}))}})
 };
 function batches(){
    const d=Sheet.top()?.logDate;
    const options=[
     ['water','飲水','白開水','容量（mL）'],['mood','心情','自由書寫','我的心情'],
     ['oral','口腔','刷牙','清潔備註'],['habit','生活習慣','清潔','清潔項目'],
     ['journal','生活筆記','日記','生活小事'],['eyes','用眼','休息','感受或時長']
    ].filter(([k])=>A.allowed('h_'+k)&&!Vault.has(k));
    if(!options.length)return toast('請個別開啟已上鎖的工具');
    form('批次紀錄',()=>h`${C.dt({d})}${quiet('已上鎖的項目與用藥請個別記錄')}
      <div class="batchRows">${options.map(([k,title,tag,ph])=>h`<label><span><input type="checkbox" name="choose" value="${k}">${title}</span>
      <input class="in" aria-label="${ph}" placeholder="${ph}" name="${k}" type="${k==='water'?'number':'text'}" maxlength="220" data-i="batchCheck:${k}"></label>`)}</div>`,
      (v,f,o)=>{
       const changed=C.checkWhen(v);
       const selected=options.filter(([k])=>C.ticks(f,'choose').includes(k));
       if(!selected.length)throw Error('請先勾選要記錄的項目');
       const entries=selected.map(([k,n,tag])=>{
          const id=uid('j'),value=v[k].trim();
          if(k==='water'&&(!Number.isInteger(+value)||+value<1||+value>10000))throw Error('請確認飲水容量');
          if(!value&&k!=='oral')throw Error('請填寫'+n);
          return ['care/'+id,{id,kind:k,tag,...changed,value,note:''}]
       });
       ask2('新增 '+entries.length+' 筆紀錄？',selected.map(a=>a[1]).join('、'),'確認新增',()=>{
          if(Sheet.top()!==o||selected.some(([k])=>Vault.has(k)||!A.allowed('h_'+k)))return toast('工具設定已變更');
          if(!DB.commit(entries,{title:'批次新增 '+entries.length+' 筆',toast:'已儲存 '+entries.length+' 筆'}))return toast('尚未儲存，請核對可用空間');
          Sheet.closeAll(true);changeScreen(changed.d);UI.render()
       })
      },{button:'核對紀錄',protected:true})
 }
 ACTS.batchCheck=(v,k)=>{const el=$('.batchRows [value="'+k+'"]');if(el&&v.trim())el.checked=true};
 ACTS.lifeBatch=batches;
 const days30=()=>addDay(today(),-29);
 function page(){
    const day=today(),colors=records('color'),on=colors.find(x=>x.d===day);
    const a=records('task').filter(x=>x.book.steps?.some(t=>!t.done)),later=records('later').filter(x=>!x.book.seen);
    const locked=Vault.locked('journal');
    return h`<div class="lifePage">
      <div class="rowHead heading"><div><small class="over">BLUU JOURNAL</small><h1>生活手帳</h1></div>
       <div class="spaceBtns">${icoBtn('apGlobal','search','搜尋紀錄')}${icoBtn('quick','plus','快速紀錄')}</div></div>
      <div class="recordSwitch"><button data-a="go:health:timeline">時間軸</button><span aria-current="page">生活手帳</span><button data-a="go:health:stats">健康報告</button></div>
      ${locked?gate():h`<section class="lifeColorHead">
        <div><small>${mdOf(today())} ・ 星期${wdOf(today())}</small><h2>${on?on.value:'今天是什麼顏色？'}</h2>
          ${btn(on?'lifeColor:'+on.id:'lifeColor',on?'編輯今天':'寫色彩日記','s sm',on?'edit':'plus')}</div>
        ${on?colorChip(on.colorDay.color,'big'):img('hf_bloom')}
        <button class="pastColors" data-a="lifeColors"><span>${colors.slice(0,7).reverse().map(x=>colorChip(x.colorDay.color))}</span>
          ${colors.length?'色彩日記':'查看日記'} ${ic('right')}</button>
      </section>`}
      <div class="lifeTools">
         ${button('go:journal:keep','稍後收藏','hf_book',later.length?later.length+' 項待看':'食譜、影片和靈感')}
         ${button('lifeResume','繼續上次','s_wave','回到進行中的事')}
         ${button('lifeList:task','生活任務','hf_board',a.length?a.length+' 項進行中':'把事情分成小步驟')}
         ${button('lifeList:handoff','生活交接','hf_postnote','家務、植物和包裹')}
      </div>
      ${A.hidden(7)?'':h`<div class="lifeLinks">${jump('lifeList:inbox','paper','智慧收件箱')}
        ${jump('lifePlain','spark','白話整理')}${jump('lifeMemory','search','搜尋生活記憶')}${jump('lifeFree','time','空閒推薦')}</div>`}
      ${a.length?head2('進行中','lifeList:task','全部任務'):''}${a.slice(0,2).map(itemRow)}
      <div class="lifeLinks">${jump('go:health:journal','lock','私人筆記')}${jump('go:health:mood','heart','心情花園')}
        ${jump('actHistory','time','操作歷史與復原')}</div></div>`
 }
 PAGES.journal=page;
 const menu=[
  ['scrap','生活手帳','book','go:journal','色彩、照片與生活任務','hf_postnote'],
  ['later','稍後收藏','heart','go:journal:keep','閱讀、影片、產品與食譜','hf_book'],
  ['colors','色彩日記','petal','lifeColors','用照片與顏色記住今天','hf_bloom'],
  ['projects','生活任務','check','lifeList:task','旅行、搬家與入學清單','hf_board'],
  ['handoff','生活交接','stampMail','lifeList:handoff','家務、包裹和植物','hf_file'],
  ['resume','繼續上次','time','lifeResume','料理、課程和閱讀進度','s_wave'],
  ['batch','批次紀錄','list','lifeBatch','一次記下幾件事','hf_clock'],
  ['inbox','智慧收件箱','paper','lifeList:inbox','照片、文件與通知','hf_file'],
  ['plain','白話整理','spark','lifePlain','擷取日期、重點與待辦','hf_book'],
  ['memory','生活記憶','search','lifeMemory','找上次的生活紀錄','hf_clock'],
  ['free','空閒推薦','time','lifeFree','有空時想做點什麼','s_rest'],
  ['historyAI','操作歷史','time','actHistory:ai','查看建議與復原變更','hf_board']
 ];
 for(const [id,n,i,a,note,pic] of menu)A.add(id,n,i,a,A.folder(id),note,pic);
 const extras=()=>[['lifeBatch','批次紀錄','hf_board'],['lifeColor','色彩日記','hf_bloom'],['lifeSave:later','稍後收藏','hf_book'],['lifeNewTask','生活任務','hf_steps']];
 const quick=()=>h`<div class="bkRow">${btn('lifeBatch','批次紀錄','s sm','list')}${btn('actHistory','操作歷史','s sm','time')}</div>${BluuActions.button()}`;
 BluuFind.stream('life','手帳',function*(){
   if(Vault.locked('journal')||Health.hidden('journal'))return [];
   for(const x of journal())if(x.book&&(!window.BluuLibrary||BluuLibrary.visible(x)))yield BluuFind.result(titles[x.book.type]||'手帳','book',x.value,[x.d,x.book.group].filter(Boolean).join(' · '),()=>ACTS.lifeItem(x.id),partsOf(x).join(' '))
 });
 const reset=()=>Object.assign(keepState,{filter:'',q:'',n:30});
 addEventListener('bluu:covered',reset);
 document.addEventListener('visibilitychange',()=>{if(document.hidden)reset()});
 return {records,editColor,keep,editTask,open,plain,extract,editPass,guard,extras,quick,combined,reset,changeScreen,
    mount(){if(UI.tab!=='journal'||UI.sub!=='keep')reset()}
 }
})();
