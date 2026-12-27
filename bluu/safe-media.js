'use strict';
(()=>{
 const V=BluuSafe,S=SecureStore,U=BluuHomeUI,H=BluuHome,K=BluuKit,T=BluuTravel;
 const {input,area,select,group,label,row,quiet,attr,tag,empty,check,form}=K;
 const {text,stamp,fmt,matches}=H;
 const W=BluuVaultUI,{attempt,opened,valid,fileLabel,fileIcon,iconTitle,pass,fresh,finish}=W;
 async function draw(host,entry,signal){
   if(!host||signal.aborted)return;
   try{
    const blob=await CareFiles.read(entry);
    if(signal.aborted)return;
    const type=blob.type.split(';')[0];
    if(type==='application/pdf')return await BluuReader.documentCanvas(blob,host,signal);
    const image=type.startsWith('image/');
    if(!image&&!type.startsWith('audio/'))throw Error();
    const url=URL.createObjectURL(blob),node=document.createElement(image?'img':'audio');
    if(image){node.alt='私人照片';node.draggable=false}else{node.controls=true;node.preload='metadata'}
    signal.addEventListener('abort',()=>{
      if(!image)node.pause();
      node.removeAttribute('src');node.remove();URL.revokeObjectURL(url)
    },{once:true});
    node.src=url;host.replaceChildren(node)
   }catch{
     if(!signal.aborted)host.textContent='無法預覽。請檢查檔案格式或復原含附件的備份。'
   }
 }
 const view=(x,entry,i)=>attempt(async()=>{
   const parent=Sheet.top();if(!opened()||!entry)return;
   if(x)await V.audit('預覽附件',x.id,()=>Sheet.top()===parent);
   if(!opened())return;
   let ctrl;
   const dlg={title:'私人附件',protected:true,body:()=>h`${tag(fileLabel(entry.file),fileIcon(entry.file))}<div class="svMedia" data-private>載入中…</div>
      ${x?quiet('另存副本會在你的下載位置留下未加密的檔案。','lock'):''}`,
    foot:()=>x?btn('svDownload:'+x.id+':'+i,'另存未加密副本','wide s','download'):btn('close','返回編輯','s wide','left'),
    after(m){ctrl?.abort();ctrl=new AbortController();draw(m.querySelector('.svMedia'),entry,ctrl.signal)},
    onClose(){ctrl?.abort()}
   };
   Sheet.open(dlg)
 });
 ACTS.svFile=(id,i)=>{const x=V.get(id),file=x?.files[+i];if(file)view(x,{file},i)};
 ACTS.svDraftFile=i=>view(null,Sheet.top()?.privateQueue?.queue[+i],i);
 ACTS.svDownload=(id,i)=>{
    const x=V.get(id),file=x?.files[+i];if(!file)return;
    const dlg=Sheet.top();
    ask2('下載未加密副本？','保險庫以外的副本沒有密碼保護。只有在信任的裝置上才建議儲存。','另外儲存',()=>attempt(async()=>{
      const blob=await CareFiles.read({file});await V.audit('匯出附件',id,()=>dlg===Sheet.top());
      if(V.get(id)===x&&dlg===Sheet.top())saveLocal(file.name,blob)
    }))
 };
 const schema='bluu.envelope.v1';
 ACTS.svExport=id=>{
   const x=V.get(id);if(!x)return;
   form('單獨加密副本',()=>h`${iconTitle(x)}
     ${quiet('另設傳輸密碼。只包含這份文件、備忘與附件。關聯、日誌和保險庫密碼不會一起匯出。副本不會自動失效。','lock')}
     ${fresh()}`,async(v,f,o)=>{
       if(v.next!==v.again||!v.next.trim())throw Error('請兩次輸入相同的傳輸密碼。');
       const ok=valid(o),files=[];
       for(const file of x.files){
         if(!ok())return;
         const b=await CareFiles.read({file});
         files.push({name:file.name,type:file.type,data:S.b64(await b.arrayBuffer())})
       }
       const {n,cat,tags,due,note}=x;
       const salt=S.b64(S.fresh(16)),key=await S.key(v.next,salt);
       const sealed=await S.seal(key,{n,cat,tags,due,note,files},schema);
       if(!ok())return;
       await V.audit('匯出加密副本',id,ok);
       if(!ok())return;
       saveLocal('BLUU-private-file-'+today()+'.json',JSON.stringify({schema,salt,...sealed}),'application/json');
       Sheet.close();toast('已產生加密副本')
   },{button:'下載加密副本',icon:'lock',protected:true})
 };
 ACTS.svImport=()=>{
   form('匯入加密副本',()=>h`
     ${quiet('選擇從保險庫單獨匯出的 JSON，解鎖後再確認內容。原有資料不會被覆寫。','paper')}
     <label class="fld bkField"><span>副本檔案</span><input name="sealed" type="file" accept=".json" required class="in"></label>
     ${pass('transfer','傳輸密碼')}`,async(v,f,o)=>{
     const source=f.elements.sealed.files[0];if(!source||source.size>64*1024*1024)throw Error('請選擇 64 MB 以內的單一副本。');
     const ok=valid(o),queue=[];
     let draft;
     try{
       const pack=JSON.parse(await source.text());
       if(pack.schema!==schema||typeof pack.salt!=='string'||pack.salt.length!==24||typeof pack.ct!=='string'||typeof pack.iv!=='string'||pack.iv.length!==16)throw Error();
       const {n,cat,tags,due,note,files}=await S.read(await S.key(v.transfer,pack.salt),pack,schema);
       if(!n||typeof n!=='string'||n.length>140||!V.cats.includes(cat)||typeof tags!=='string'||tags.length>430||typeof note!=='string'||note.length>24000||!Array.isArray(files)||files.length>4)throw Error();
       draft={n,cat,tags,due:H.checkDate(due),note,link:W.state.link};
       for(const file of files){
          if(!ok())return;
          if(typeof file.name!=='string'||file.name.length>130||!Object.hasOwn(CareFiles.ext,file.type)||typeof file.data!=='string'||file.data.length>11200000)throw Error();
          queue.push(await W.validateBlob(new File([S.bytes(file.data)],file.name,{type:file.type})))
       }
     }catch{throw Error('無法開啟副本。請確認傳輸密碼與檔案內容。')}
     if(!ok())return;
     Sheet.closeAll(true);W.edit(null,draft,queue)
   },{protected:true,button:'解鎖並預覽',icon:'eye'})
 };
 let guest=null;
 function end(){
   const d=guest;if(!d)return;guest=null;
   clearInterval(d.timer);d.ctrl.abort();
   if(d.node.open)d.node.close();
   d.node.replaceChildren();d.node.remove();delete document.body.dataset.present
 }
 function present(data,sec){
   end();
   V.lock('present');
   const node=document.createElement('dialog'),ctrl=new AbortController();
   node.className='svPresent';if(data.card)node.classList.add('svShowCard');node.setAttribute('aria-label','限時展示');
   node.innerHTML=val(h`<header>${ic('safePin')}<b>限時展示</b><time></time><button class="btn s sm" type="button">結束</button></header>
     <div class="svScroll">${data.n?h`<h2>${data.n}</h2>`:''}
      ${data.note?h`<article class="svNote">${data.note}</article>`:''}
      ${data.files.map(()=>h`<div class="svMedia" data-private>讀取中…</div>`)}
     </div>`);
   const d=guest={node,ctrl,until:Date.now()+1000*sec,limit:performance.now()+1000*sec};
   const tick=()=>{
     if(d!==guest)return;
     const n=Math.ceil(Math.min(d.until-Date.now(),d.limit-performance.now())/1000);
     if(n<=0||document.hidden)return end();
     node.querySelector('time').textContent=Math.floor(n/60)+':'+String(n%60).padStart(2,'0')
   };
   node.querySelector('button').onclick=end;
   node.onclose=()=>{if(guest===d)end()};node.oncancel=end;
   document.body.append(node);document.body.dataset.present='1';node.showModal();
   d.timer=setInterval(tick,250);tick();
   node.querySelectorAll('.svMedia').forEach((host,i)=>draw(host,{file:data.files[i]},ctrl.signal))
 }
 ACTS.svPresent=k=>{
   const x=V.get(k);if(!x)return;
   form('只在這台裝置上展示',()=>h`
     ${quiet('請逐項勾選。開始前其餘文件會上鎖，時間到或切往背景就會關閉。旁人仍可能拍攝或抄寫內容。','eye')}
     ${check('n','標題 · '+x.n,false)}
     ${x.note?check('note','備忘文字'):''}
     ${x.files.map((f,i)=>check('file'+i,fileLabel(f)))}
     ${select('sec','展示時間',[[30,'30 秒'],[60,'1 分鐘'],[180,'3 分鐘'],[300,'5 分鐘']],60)}`,async(v,f,o)=>{
        const selected=x.files.filter((a,i)=>!!v['file'+i]);
        const payload={n:v.n?x.n:'',note:v.note?x.note:'',files:selected};
        if(!(payload.n||payload.note||selected.length))throw Error('請先勾選允許展示的內容。');
        const sec=+v.sec;if(![30,60,180,300].includes(sec))throw Error('請選擇展示時間。');
        const ok=valid(o);await V.audit('限時展示 '+sec+' 秒',x.id,ok);
        if(ok())present(payload,sec)
   },{button:'上鎖並開始展示',protected:true,icon:'eye'})
 };
 window.BluuPresent={end,draw,showText(n,note,sec){
   if(![30,60,180,300].includes(+sec)||typeof note!=='string'||!note.trim())return;
   present({n,note,files:[],card:true},+sec)
 }};
 document.addEventListener('visibilitychange',()=>{if(document.hidden)end()});
 addEventListener('popstate',end);addEventListener('pagehide',end);
})();
