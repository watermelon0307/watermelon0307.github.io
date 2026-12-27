'use strict';
(()=>{
 const V=BluuSafe,S=SecureStore,U=BluuHomeUI,H=BluuHome,K=BluuKit,T=BluuTravel;
 const {input,area,select,group,label,row,quiet,attr,tag,empty,check,form}=K;
 const {text,stamp,fmt,matches}=H;
 const art=['passport','folder','wallet','camera','book','case','key'];
 const picture=k=>'hm_'+art[Math.max(0,V.cats.indexOf(k))];
 const paper=(name,icon)=>h`<i class="svIcon">${ic(icon)}</i><strong>${name}</strong>`;
 const state={q:'',cat:'',link:'',limit:36};
 const opened=()=>V.ready()&&UI.tab==='safe';
 const valid=d=>()=>opened()&&!d.closed&&Sheet.top()===d;
 const clear=()=>Object.assign(state,{q:'',cat:'',limit:36});
 function onLock(why,wasOpen){
   clear();
   if(why==='leave')state.link='';
   if(why!=='present')window.BluuPresent?.end?.();
   if(UI.tab!=='safe')return;
   if(why==='leave')return;
   if(wasOpen||Sheet.st.some(o=>o.protected))Sheet.closeAll(true);
   if(typeof Life!=='undefined'&&$('#page'))UI.render();
   if(why==='idle')toast('時間到了，保險庫已上鎖。')
 }
 const labelFor=x=>({
   trip:'旅行文件',date:'效期文件',care:'健康文件',med:'用藥附件',skin:'私人相片',record:'健康檔案',visit:'就醫文件',item:'物品附件'
 })[(x||'').split('/')[0]]||'全部文件';
 function caption(key){
    const [type,id]=(key||'').split('/');
    const name=type==='trip'?T.root(id)?.name:['date','item'].includes(type)?H.get(type,id)?.n:'';
    return name?labelFor(key)+' · '+name:labelFor(key)
 }
 const simple=x=>text(x.cat,x.files.length?x.files.length+' 個附件':'純文字',x.due?H.dueLabel(x.due):'');
 const start=(type,id)=>{
   const link=type&&id&&V.okScope(type+'/'+id)?type+'/'+id:'';
   clear();state.link=link;UI.go('safe')
 };
 function shortcut(k,x,n='相關私人文件'){
    const id=(typeof x==='string'?x:x?.id)||'';
    return id&&V.okScope(k+'/'+id)?jump('svJump:'+k+':'+id,'safePin',n,'在保險庫解鎖與管理'):''
 }
 function backTo(){
    if(!state.link)return back('go:me','我的');
    const [kind,id]=state.link.split('/');
    if(kind==='trip'&&T.root(id))return back(BluuJournal.url('travelbook',T.root(id)),'旅行手帳');
    if(kind==='date'||kind==='item')return back(kind==='date'?'go:storage:dates':'go:storage',kind==='date'?'文件到期':'物品位置');
    if(kind==='skin')return back('go:skin','肌膚研究所');
    return back('go:health','健康中心')
 }
 function hero(show){
   const title=show?'私人收藏':V.configured()?'保險庫已上鎖':'把私人文件收在一起';
   return h`<section class="svSky${show?' svOpen':''}">
     <div class="svArt" aria-hidden="true"><i class="svCase"><span>${ic('paw')}</span></i>${img(show?'hm_folder':'hm_key')}</div>
     <div class="svCopy"><small>BLUU · PRIVATE</small><h2>${title}</h2><p>${show?V.all().length+' 份紀錄 · '+V.root().minutes+' 分鐘閒置後上鎖':V.configured()?'解鎖後才能查看內容':'用獨立密碼保護照片、證件和備忘。'}</p></div>
    </section>`
 }
 function gate(){
    const has=V.configured(),able=S.available()&&!DB.invalid&&!DB.stale&&!DB.unavailable;
    return h`${hero(false)}
    <div class="svGate">
     ${state.link?tag(labelFor(state.link),'safePin'):''}
     ${able?h`${btn(has?'svPass:open':'svPass:new',has?'輸入保險庫密碼':'設定獨立密碼','wide','lock')}
       ${has&&V.device()&&V.possible()?btn('svDevice','使用裝置驗證','wide s','safePin'):''}`:quiet('請使用支援 Web Crypto 的安全網頁或 localhost，並允許本機儲存。')}
     <div class="svFacts">
        <div>${paper('留在這台裝置','safePin')}<p>標題、文字、附件與存取日誌都會加密。這裡的內容不會交給 AI，也不會用於全域搜尋或雲端同步。</p></div>
        <div>${paper('記得單獨備份','download')}<p>清除瀏覽器資料可能失去檔案。離開保險庫、切換到背景或閒置後，都需要重新解鎖。</p></div>
     </div>
     ${row(btn('restore','從整份備份復原','g sm','paper'),btn('svExplain','保護範圍','g sm','info'))}
    </div>`
 }
 const searchList=()=>V.all().filter(x=>(!state.link||state.link===x.link)&&(!state.cat||state.cat===x.cat)&&matches(state.q,x.n,x.tags,x.note,x.due,x.cat,x.files.map(f=>f.name)));
 const list=()=>{
    const a=searchList();
    return h`${head2(text(labelFor(state.link),a.length+' 份'))}
     ${a.length?h`<div class="svEntries">${a.slice(0,state.limit).map(x=>h`<button data-a="svShow:${x.id}" class="svEntry">
       ${img(picture(x.cat),'')}<span><b>${x.n}</b><small>${simple(x)}</small></span>${ic('right')}</button>`)}</div>
       ${a.length>state.limit?btn('svMore','接著看','s wide sm','down'):''}`:
       state.cat||state.q?empty('search','這次沒有找到','試著放寬搜尋條件。','svReset','清除篩選'):
       empty('lock','先放入第一份資料',state.link?'新增檔案後，連結只會保存在加密內容裡。':'想留給自己看的文件與日記都能放在這裡。','svEdit','新增資料')}`
 };
 const openView=()=>h`${hero(true)}
    ${V.readonly()?quiet('本機空間不足，保險庫目前唯讀，暫時無法記下存取日誌。請先備份。','info'):''}
    ${state.link?h`<div class="svScope"><strong>${caption(state.link)}</strong>${btn('svAll','看全部','s sm','right')}</div>`:''}
    <div class="svToolbar">${!V.readonly()?btn('svEdit','新增資料','','plus'):''}${btn('svOptions','管理','s','gear')}${btn('svLog','存取日誌','s','list')}</div>
    <div class="svTools"><label class="svSearch">${ic('search')}<input autocomplete="off" autocorrect="off" spellcheck="false" aria-label="只在保險庫搜尋" value="${state.q}" placeholder="搜尋標題、標籤、文字或檔名" data-i="svQuery"></label>
    ${U.tabs([['','全部'],...V.cats.map(n=>[n,n])],state.cat,'svFilter')}</div>
    <section id="svList">${list()}</section>`;
 PAGES.safe=()=>h`<div class="svRoot">${backTo()}${title2('PERSONAL VAULT','個人資料保險庫',opened()?btn('svLock','上鎖','s sm','lock'):icoBtn('svExplain','info','保險庫說明'))}${opened()?openView():gate()}</div>`;
 ACTS.svJump=start;ACTS.svLock=()=>V.lock('manual');
 ACTS.svQuery=q=>{state.q=q;state.limit=36;const box=$('#svList');if(box&&opened())box.innerHTML=val(list())};
 ACTS.svFilter=k=>{state.cat=k;state.limit=36;UI.render()};
 ACTS.svAll=()=>{clear();state.link='';UI.render()};
 ACTS.svReset=()=>{clear();UI.render()};ACTS.svMore=()=>{state.limit+=36;UI.render()};
 const noteError=e=>toast(/[一-龥]/.test(e?.message)?e.message:'未完成這次操作，請確認裝置空間和檔案是否可用。');
 async function attempt(fn){try{await fn()}catch(e){noteError(e)}}
 const finish=msg=>{Sheet.closeAll(true);UI.render();if(msg)toast(msg)};
 const pass=(key,n,mode='current-password')=>h`<label class="fld bkField"><span>${n}</span><input class="in" autocomplete="${mode}" name="${key}" type="password" required minlength="8" maxlength="160" placeholder="至少 8 個字元"></label>`;
 const fresh=()=>h`${pass('next','新密碼','new-password')}${pass('again','再輸入一次','new-password')}`;
 ACTS.svPass=type=>{
    const create=type==='new',update=type==='change';
    form(create?'建立私人保險庫':update?'變更保險庫密碼':'解鎖保險庫',()=>h`
      ${create?'':pass('current',update?'目前密碼':'保險庫密碼')}
      ${create||update?h`${fresh()}${quiet(update?'僅變更目前的密碼，裝置驗證會停用。先前的備份仍使用原來的密碼。':'請妥善保存密碼。設定後無法由布嚕找回或重設。','lock')}`:''}
      ${create?check('accept','我了解密碼遺失時無法復原資料'):''}`,async(v,f,o)=>{
       if(create&&!v.accept)throw Error('請確認密碼遺失時無法復原資料。');
       if((create||update)&&v.next!==v.again)throw Error('新密碼不一致，請重新輸入。');
       const ok=()=>!o.closed&&Sheet.top()===o&&UI.tab==='safe';
       if(update)await V.changePass(v.current,v.next,ok);
       else await V.enter(v.current||v.next,create?'new':'open',ok);
       if(ok())finish(update?'密碼已更新':create?'已建立保險庫':'')
    },{protected:true,button:create?'建立保險庫':update?'確認變更':'解鎖',icon:'lock'})
 };
 ACTS.svDevice=()=>attempt(async()=>{await V.enter(null,'device',()=>UI.tab==='safe');finish('')});
 ACTS.svExplain=()=>Sheet.open({title:'保護範圍',body:()=>h`
   <div class="svFacts">
   <div>${paper('只有放進來的內容會加密','lock')}<p>保險庫採用 AES-GCM，獨立密碼經 PBKDF2 處理。備份可看出紀錄數量、附件大小及修改時間。解鎖時請留意共用裝置。</p></div>
   <div>${paper('手帳與提醒仍保留原來的設定','bell')}<p>連到這裡的旅行、提醒、收納或就醫資料不會自動搬入或加密。請避免在一般欄位填寫證號或身分資料。</p></div>
   <div>${paper('離開前請先儲存','clock')}<p>切換分頁、離開或閒置時會清除未儲存的編輯。資料跟著瀏覽器與這個網站保存，請定期匯出包含附件的加密備份。</p></div>
   <div>${paper('限時展示只開放勾選的內容','eye')}<p>展示前會關閉其餘文件。結束後需再次輸入密碼或使用裝置驗證。對方仍可能另行抄寫或拍攝，匯出到其他地方的副本無法遠端收回。</p></div></div>`});
 const linkList=x=>{
    const opts=[['','不連結']];
    const add=(scope,name)=>{if(!opts.some(a=>a[0]===scope))opts.push([scope,name])};
    if(state.link)add(state.link,caption(state.link));
    if(x?.link)add(x.link,caption(x.link));
    for(const p of T.list())add('trip/'+p.id,'旅行 · '+p.name);
    for(const a of H.all('date'))add('date/'+a.id,'效期 · '+a.n);
    return opts
 };
 const fileLabel=f=>text(f.name,Math.max(1,Math.round(f.size/1024))+' KB');
 const fileIcon=f=>f.type.startsWith('image/')?'photo':f.type==='application/pdf'?'paper':'voice';
 const fileList=(files,edit=false,x)=>h`<div class="svFiles">${files.map((file,i)=>h`<div>
    <button type="button" data-a="${edit?'svDraftFile:'+i:'svFile:'+x.id+':'+i}">${ic(fileIcon(file))}${fileLabel(file)}</button>
    ${edit?icoBtn('svDiscardFile:'+i,'x','移除附件'):''}</div>`)}</div>`;
 const iconTitle=x=>h`<section class="svArticle">${img(picture(x.cat))}<div>${tag(x.cat)}<h2>${x.n}</h2></div></section>`;
 ACTS.svShow=k=>attempt(async()=>{
    const x=V.get(k),epoch=V.session();if(!x)return;
    await V.audit('查看文件',k);
    if(!opened()||V.session()!==epoch)return;
    const open={title:'私人資料',protected:true,body:()=>{
      if(V.get(k)!==x)return '';
      return h`${iconTitle(x)}
       <dl>${U.line('標籤',x.tags)}${U.line('連結',x.link?caption(x.link):'')}
        ${U.line('標示期限',x.due?text(x.due,H.dueLabel(x.due)):'')}${U.line('最後更新',stamp(x.updated))}</dl>
       ${x.note?h`<article class="svNote">${x.note}</article>`:''}
       ${fileList(x.files,false,x)}
       ${row(btn('svPresent:'+k,'限時展示','s sm','eye'),btn('svExport:'+k,'加密副本','s sm','download'))}
       ${!V.readonly()?btn('svRemove:'+k,'刪除這份資料','sm g danger','trash'):''}`
    },foot:()=>h`${btn('svLock','上鎖','s','lock')}${!V.readonly()?btn('svEdit:'+k,'編輯資料','','edit'):''}`};
    Sheet.open(open)
 });
 ACTS.svRemove=k=>{
    const x=V.get(k);if(!x)return;
    ask2('刪除這份資料？','本機的文字和所有附件都會刪除，已匯出的副本不受影響。','確認刪除',()=>attempt(async()=>{
       const parent=Sheet.top();await V.remove(x,()=>Sheet.top()===parent);finish('已刪除')
    }))
 };
 const validateBlob=async file=>{
   const type=String(file.type).split(';')[0],ext=CareFiles.ext[type];
   if(!ext||!Object.hasOwn(CareFiles.ext,type)||!file.size||file.size>8388608)throw Error('請選擇 8 MB 以內的 JPG、PNG、WebP、PDF 或常用音訊。');
   if(type==='application/pdf'&&await file.slice(0,5).text()!=='%PDF-')throw Error('無法確認 PDF 格式。');
   if(type.startsWith('image/')){
      let bitmap;try{bitmap=await createImageBitmap(file);if(!bitmap.width||bitmap.width*bitmap.height>40000000)throw Error()}catch{throw Error('請選擇可開啟、低於四千萬像素的影像。')}finally{bitmap?.close()}
   }
   const name=(file.name||'檔案').replace(/\.[a-z0-9]+$/i,'').replace(/[\\/\u0000-\u001f\u200e-\u200f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,100)||'附件';
   return {blob:file,file:{name:name+'.'+ext,type,size:file.size}}
 };
 function edit(x,draft,queued=[]){
   const data=x||draft||{},scope=data.link||state.link||'';
   const files={busy:false,closed:false,queue:x?x.files.map(file=>({file})):queued.slice()};
   const cat=data.cat||({date:'合約與保固',trip:'旅行證件',care:'醫療文件',skin:'私人相片',med:'醫療文件',visit:'醫療文件',record:'醫療文件'})[scope.split('/')[0]]||'其他';
   const opts=linkList(x);
   const dlg=form(x?'編輯私人資料':'新增私人資料',()=>h`
      ${input('n','標題',data.n,'text',{req:true,maxlength:140})}
      ${group(select('cat','分類',V.cats,cat),input('due','標示期限',data.due,'date'))}
      ${select('link','連結',opts,scope)}
      ${input('tags','標籤',data.tags,'text',{maxlength:430,ph:'用空格隔開'})}
      ${area('note','備忘',data.note,'私人筆記留在這裡',24000,5)}
      ${BluuReader.scanButton('note')}
      <section id="svAttach"></section>
      <label class="btn s svPick">${ic('paper')}加入附件<input type="file" class="sr" multiple data-c="svAttach" accept="${Object.keys(CareFiles.ext).join(',')}"></label>
      ${quiet('最多 4 份，每份 8 MB 以內。原始照片可能包含位置資訊。期限只在解鎖後顯示。','safePin')}`,
      async(v,f,o)=>{
        if(files.busy)throw Error('正在讀取附件，請稍候。');
        const n=K.ensure(v.n);
        const out=await V.write({n,cat:v.cat,due:H.checkDate(v.due),tags:v.tags.trim(),note:v.note.trim(),link:v.link},x,files,valid(o));
        if(valid(o)()){
          if(state.link&&state.link!==out.link)state.link='';
          clear();finish('資料已加密儲存')
        }
      },{protected:true,button:'加密儲存',icon:'lock',after:(f,o)=>{
        f.autocomplete='off';f.spellcheck=false;o.privateQueue=files;updateQueue(o)
      },onClose:()=>{files.closed=true;files.queue=[]}});
   return dlg
 }
 function updateQueue(d){
    const box=$('#svAttach'),s=d?.privateQueue;if(!box||!s||s.closed||Sheet.top()!==d)return;
    box.innerHTML=val(h`${fileList(s.queue.map(r=>r.file),true)}${s.busy?tag('讀取中…','clock'):''}`)
 }
 ACTS.svEdit=k=>{if(!opened())return;const x=typeof k==='string'?V.get(k):null;if(typeof k==='string'&&!x)return;edit(x)};
 ACTS.svDiscardFile=i=>{const d=Sheet.top();if(!d?.busy&&!d?.privateQueue?.busy)d?.privateQueue?.queue.splice(+i,1);updateQueue(d)};
 ACTS.svAttach=files=>attempt(async()=>{
    const d=Sheet.top(),s=d?.privateQueue;
    if(!s||!files?.length||s.busy||d.busy)return;
    const chosen=[...files];
    $('#modal [data-c=svAttach]').value='';
    if(s.queue.length+chosen.length>4)throw Error('每筆最多 4 個附件。');
    s.busy=true;updateQueue(d);
    try{
     const a=[];for(const file of chosen){if(s.closed)return;a.push(await validateBlob(file))}
     if(!s.closed)s.queue.push(...a)
    }finally{s.busy=false;updateQueue(d)}
 });


 ACTS.svLog=()=>Sheet.open({title:'加密存取日誌',protected:true,body:()=>h`
     ${quiet('本機最近 96 筆開啟與變更，解鎖後才會顯示。刪除文件後不再顯示該文件的名稱。','lock')}
     <ul class="svEvents">${V.logs().map(e=>h`<li>${ic('safePin')}<div><b>${e.what}</b>
       ${e.doc?h`<p>${V.get(e.doc)?.n||'已移除文件'}</p>`:''}<time>${stamp(e.at)}</time></div></li>`)}</ul>`});
 ACTS.svOptions=()=>{
    const disabled=V.readonly();
    Sheet.open({title:'保險庫管理',protected:true,body:()=>h`
       ${!disabled?h`${select('minutes','閒置上鎖',[[1,'1 分鐘'],[5,'5 分鐘'],[15,'15 分鐘']],V.root().minutes,'svMinutes')}
        ${jump('svPass:change','lock','變更保險庫密碼')}
        ${V.device()?jump('svUnpair','safePin','停用裝置驗證'):V.possible()?jump('svPair','safePin','啟用裝置驗證','通行金鑰與本機驗證'):quiet('在支援 WebAuthn PRF 的 HTTPS 網站可啟用裝置驗證。這個環境使用獨立密碼。','safePin')}`:''}
       ${jump('svExplain','info','保護範圍與注意事項')}
       ${jump('svLog','list','存取日誌')}
       ${head2('檔案管理')}
       ${jump('sealedBackup','download','加密備份整個布嚕','請包含相片和附件，另存到安全位置')}
       ${!disabled?jump('svImport','paper','開啟加密副本','匯入先前單獨匯出的私人資料'):''}
       ${!disabled?btn('svWipe','清除本機保險庫','g danger sm','trash'):''}`})
 };
 ACTS.svMinutes=n=>attempt(async()=>{await V.timeout(+n);UI.render();toast('已更新自動上鎖時間')});
 ACTS.svPair=()=>form('連結裝置驗證',()=>h`
   ${quiet('會在系統建立一把通行金鑰並要求驗證。支援方式由裝置決定，包括指紋、臉部或系統 PIN。布嚕不會取得生物特徵。','safePin')}
   ${quiet('可通過此裝置驗證的人也能解鎖。金鑰可能由系統同步，移除布嚕連結後仍需在裝置的通行金鑰管理刪除。綁定失敗時也請檢查系統。')}
   ${pass('current','保險庫密碼')}${check('accept','這是我的私人裝置，我同意建立通行金鑰')}`,async(v,f,o)=>{
    if(!v.accept)throw Error('尚未同意，未建立金鑰。');
    await V.pair(v.current,valid(o));finish('已啟用裝置驗證')
   },{protected:true,button:'啟用',icon:'safePin'});
 ACTS.svUnpair=()=>ask2('停用裝置驗證？','下次請用獨立密碼解鎖。如果要移除通行金鑰本身，請另在系統設定操作。','停用',()=>attempt(async()=>{await V.unpair();finish('已停用裝置驗證')}));
 ACTS.svWipe=()=>form('清除本機保險庫',()=>h`
    ${quiet('會移除這台裝置上的整個保險庫、日誌、密碼和裝置驗證連結。已匯出的副本與其他健康資料仍會保留。','trash')}
    ${pass('current','再次輸入保險庫密碼')}${input('confirm','輸入「清除保險庫」確認','','text',{req:true})}`,
    async(v,f,o)=>{
      if(v.confirm!=='清除保險庫')throw Error('請逐字輸入「清除保險庫」。');
      await V.wipe(v.current,valid(o));toast('已清除本機保險庫')
    },{protected:true,button:'永久清除本機資料',icon:'trash'});
 BluuApps.add('safe','個人資料保險庫','safePin','go:safe',5,'加密、密碼、文件、私人照片、備忘與存取日誌','hm_key','保險庫');
 BluuJournal.vaultJump=p=>shortcut('trip',p,'我的旅行證件夾');
 window.BluuVaultUI={state,opened,onLock,start,shortcut,caption,art,attempt,valid,edit,validateBlob,fileLabel,fileIcon,iconTitle,pass,fresh,finish,noteError}
})();
