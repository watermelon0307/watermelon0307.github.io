'use strict';
/* Explicit WebDAV transfers. One encrypted document per application.
   No password store, unattended writes or propagation of deletion. */
const BluuTransfer=window.BluuTransfer=(()=>{
 const K=BluuKit,D=BluuDay,C=SecureStore,T=BluuTravel;
 const {form,select,check,quiet,input,attr}=K;
 const expect=(ok,msg='檔案內容不符')=>{if(!ok)throw Error(msg)};
 const plans={agenda:'生活日曆',lists:'待辦清單',chores:'家務中心',outdoor:'出門清單',study:'學習計畫',progress:'專案進度'};
 const isTask=k=>['lists','chores','outdoor'].includes(k);
 const isPlan=k=>Object.hasOwn(plans,k),available=k=>isPlan(k)&&D.enabled(k);
 const backup='bluu-health-encrypted-v1',version='bluu-plans-v1';
 const limit=16*1024*1024,large=135*1024*1024;
 const idKey=id=>'lifeEntry/'+id;
 const rowsMax=12000,per=18,maxChosen=100;
 const publicKeys=k=>['kind','id','created','n','d','time','repeat','until','note',
   ...(k==='agenda'?['category','end','place','bring']:isTask(k)?['steps','stepIds','who','place']:['where','next','minutes'])];
 function subset(x){
   return Object.fromEntries(publicKeys(x.kind).map(key=>[key,x[key]]))
 }
 function toEntry(a,prior){
   const k=a.kind;
   return {...(prior||{}),...a,photo:prior?.photo||'',remind:!!prior?.remind,updated:Date.now(),
     ...isTask(k)?{source:prior?.source||''}:{},...k!=='agenda'?{url:prior?.url||''}:{}}
 }
 function checked(k,rows){
   expect(isPlan(k)&&Array.isArray(rows)&&rows.length<=rowsMax);
   const data=new Map(),keys=publicKeys(k);
   for(const r of rows){
     expect(r?.kind===k&&T.validId(r.id)&&!data.has(r.id)&&r.id.startsWith('dl')&&
       Object.keys(r).length===keys.length&&keys.every(key=>Object.hasOwn(r,key)));
     const x=subset(r);
     expect(D.valid('lifeEntry',x.id,toEntry(x))&&(!isTask(k)||x.steps.every(v=>typeof v==='string'))&&
       (k!=='outdoor'||x.steps.length)&&(!x.end||x.end>x.time));
     data.set(x.id,x)
   }
   return data
 }
 const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
 function compare(k,other){
    const local=checked(k,D.all(k).filter(x=>!DB.isDemo('lifeEntry',x.id)).map(subset));
    const rows=[];
    let matches=0,deleted=0;
    for(const id of new Set([...local.keys(),...other.keys()])){
      const a=local.get(id),b=other.get(id);
      if(!a&&DB.m[idKey(id)]){
         if(DB.m[idKey(id)].x){deleted++;continue}
         throw Error('編號已使用，沒有合併')
      }
      if(a&&b&&a.created!==b.created)throw Error('編號不同源，請分開管理');
      if(same(a,b)){matches++;continue}
      if(a&&b&&isTask(k)){
        const known=new Map(a.stepIds.map((key,i)=>[key,a.steps[i]]));
        expect(b.stepIds.every((key,i)=>!known.has(key)||known.get(key)===b.steps[i]),'子任務已改名，請先核對')
      }
      rows.push({a,b,id,conflict:!!a&&!!b,hasReminder:!!D.get(id)?.remind})
    }
    rows.sort((x,y)=>Number(y.conflict)-Number(x.conflict)||(y.a||y.b).d.localeCompare((x.a||x.b).d));
    return {rows,matches,deleted}
 }
 const current=()=>!document.hidden&&!window.BluuShell?.covered&&!DB.invalid&&!DB.unavailable&&!DB.stale&&!DB.outdated()&&
   !BluuSpace.privateView()&&(!window.YWIdn?.isCurrent||window.YWIdn.isCurrent());
 function alive(t,owner,verify=true){
    expect(!owner.closed&&Sheet.top()===owner&&current()&&!t.stop.signal.aborted,'狀態已改變，請重新開啟');
    if(t.plan){
      expect(available(t.k),'這個應用已停用');
      if(verify)expect(t.rev===DB.version('lifeEntry'),'本機已變更，請重新核對')
    }
 }
 function baseURL(v){
    let u;
    try{u=new URL(v.trim())}catch{}
    expect(u&&u.protocol==='https:'&&!u.username&&!u.password&&!u.hash&&!u.search&&u.origin!==location.origin&&
       !/[\u0000-\u001f\\?#]/.test(v)&&v.length<=720,'請填 HTTPS 資料夾網址');
    if(!u.pathname.endsWith('/'))u.pathname+='/';
    return u
 }
 function connection(mode,v){
    const u=baseURL(v.host),user=v.user.trim();
    const init=mode==='new',plan=init||mode==='plans',sending=init||mode==='backup',k=v.scope;
    expect(!plan||available(k),'請選擇已啟用的應用');
    expect(user&&v.auth&&!/[:\r\n]/.test(user)&&!/\r|\n/.test(v.auth),'請檢查帳號和應用程式密碼');
    expect(v.keycode?.trim().length>=8,'檔案密碼至少 8 個字元');
    expect(v.auth!==v.keycode,'兩種密碼請分開設定');
    expect(!sending||v.again===v.keycode,'兩次檔案密碼不同');
    expect(plan||/^[a-zA-Z0-9_-]{1,64}$/.test(v.file),'檔名限英數、底線與短線');
    const path=plan?'bluu-life-'+k+'.json':'bluu-save-'+v.file+'.json';
    return {init,plan,k,mode,send:sending,media:!!v.media,limit:plan?limit:large,
      url:new URL(path,u),stop:new AbortController(),pw:v.keycode,
      auth:'Basic '+C.b64(C.encode(user+':'+v.auth)),label:plan?version+'-'+k:backup}
 }
 async function seal(t,data){
    const salt=C.b64(C.fresh(16)),key=await C.key(t.pw,salt);
    const wrap={schema:t.label,salt,...await C.seal(key,data,t.label)};
    const body=JSON.stringify(wrap);
    expect(body.length<=t.limit,'檔案過大，請減少內容');
    return body
 }
 async function open(t,value){
    try{
      const wrap=JSON.parse(value);
      expect(wrap?.schema===t.label&&typeof wrap.salt==='string'&&wrap.salt.length===24&&typeof wrap.iv==='string'&&wrap.iv.length===16&&typeof wrap.ct==='string');
      const data=await C.read(await C.key(t.pw,wrap.salt),wrap,t.label);
      if(!t.plan)return data;
      expect(data?.v===version&&data.scope===t.k);
      return checked(t.k,data.rows)
    }catch{throw Error('請檢查檔案、網址和檔案密碼')}
 }
 async function readBounded(response,max){
   expect(!(Number(response.headers.get('content-length'))>max),'檔案過大');
   expect(response.body?.getReader,'無法讀取資料流');
   const reader=response.body.getReader(),dec=new TextDecoder('utf-8',{fatal:true});
   const chunks=[];let n=0;
   try{
     while(true){
       const {done,value}=await reader.read();if(done)break;
       n+=value.length;
       if(n>max){await reader.cancel();throw Error('檔案過大')}
       chunks.push(dec.decode(value,{stream:true}))
     }
     chunks.push(dec.decode());return chunks.join('')
   }finally{reader.releaseLock()}
 }
 function requestMessage(status){
    if(status===412||status===409)return '版本已改變，請重新核對';
    if(status===401||status===403)return '請檢查帳號與讀寫權限';
    if(status===404)return '找不到檔案或資料夾';
    if(status===423)return '檔案使用中，請稍後再試';
    if(status===507)return '伺服器空間不足';
    return '伺服器無法完成請求'
 }
 const strong=tag=>/^"[^"\s]{1,256}"$/.test(tag||'');
 async function transfer(t,owner,body=null,verify=true){
    alive(t,owner,verify);
    const head={Authorization:t.auth},put=body!==null;
    if(put){
       head['Content-Type']='application/json';
       if(t.send)head['If-None-Match']='*';
       else{
         expect(strong(t.etag),'伺服器未提供可用的 ETag');
         head['If-Match']=t.etag
       }
    }
    const ac=new AbortController(),cancel=()=>ac.abort(),timeout=setTimeout(cancel,t.plan?45000:150000);
    t.stop.signal.addEventListener('abort',cancel,{once:true});
    try{
      const res=await fetch(t.url.href,{headers:head,referrerPolicy:'no-referrer',credentials:'omit',cache:'no-store',redirect:'error',
        mode:'cors',method:put?'PUT':'GET',body,signal:ac.signal});
      expect(!res.redirected&&!res.headers.has('content-range'),'請使用檔案的完整網址');
      if(!res.ok)throw Error(requestMessage(res.status));
      if(put){
        expect([200,201,204].includes(res.status),'尚未確認遠端寫入');
        t.sent=true;return
      }
      expect(res.status===200,'請確認檔案完整');
      const etag=res.headers.get('ETag'),text=await readBounded(res,t.limit);
      alive(t,owner,verify);
      return {etag,text}
    }catch(err){
      if(ac.signal.aborted)throw Error('連線逾時或已中止');
      if(err instanceof TypeError)throw Error('無法連線，請檢查跨來源權限');
      throw err
    }finally{clearTimeout(timeout);t.stop.signal.removeEventListener('abort',cancel)}
 }
 async function write(t,o,body){
    await transfer(t,o,body);
    const {text}=await transfer(t,o,null,false);
    expect(body===text,'無法核對遠端檔案')
 }
 const route=t=>h`<div class="dvSite">${ic('lock')}<b>${t.url.hostname}</b><small>${t.url.href}</small></div>`;
 const clean=t=>{t.stop.abort();t.auth=t.pw=t.text=''};
 const clearFields=f=>{for(const e of f.querySelectorAll('[type=password]'))e.value=''};
 const pick=()=>Object.entries(plans).filter(([k])=>available(k));
 const modes={
   plans:['核對生活計畫','開啟已有的計畫檔'],
   new:['建立計畫檔','第一次使用時建立'],
   backup:['整份加密備份','建立新檔，不覆蓋舊檔'],
   restore:['還原加密備份','合併前再次確認']
 };
 ACTS.dvStart=()=>Sheet.open({
   title:'跨裝置資料',protected:true,
   body:()=>h`<section class="dyDetails dvStart">
     <div class="dyHero">${img('dy_papers')}<div><small>WEBDAV</small><strong>私人資料夾</strong><span>用自己的 WebDAV 伺服器</span></div></div>
     ${!C.available()?quiet('請改用支援加密的安全網頁'):
       !current()?quiet('請確認本機資料與隱私模式'):
       h`${pick().length?h`<h3>生活計畫</h3>${quiet('手動核對，每次一個應用')}`:''}
       ${Object.entries(modes).filter(([k])=>!['plans','new'].includes(k)||pick().length).map(([k,[n,s]])=>h`${k==='backup'?h`<h3>本機備份</h3>`:''}${jump('dvConnect:'+k,'lock',n,s)}`)}
       <details class="trExtra"><summary>連線與隱私</summary>
        <p>請使用自己的 HTTPS 資料夾。</p><p>使用 Basic 和應用程式密碼。</p>
        <p>跨來源須允許讀寫及授權標頭。</p><p>更新需要強 ETag 和條件寫入。</p>
        <p>只在開啟時連線，不保存密碼。</p>
        <p>伺服器可見檔名、時間及大小。</p><p>外部檔案請在伺服器管理。</p>
       </details>`}
   </section>`
 });
 ACTS.dvConnect=mode=>{
    if(!Object.hasOwn(modes,mode)||!current()||!C.available())return;
    const plan=mode==='plans'||mode==='new',sending=mode==='new'||mode==='backup';
    form(modes[mode][0],()=>h`<div class="dvForm">
      ${plan?h`${select('scope','同步哪一種計畫？',pick(),pick()[0]?.[0])}
        ${quiet('帶入文字、時間與備註')}
        <p>照片、連結、提醒和勾選留在本機。</p><p>兩邊都不會自動刪除。</p>`:
       h`${input('file','檔名代號','copy-'+today(),'text',{req:true,maxlength:64})}
       ${mode==='backup'?check('media','包含本機相片和附件',false):''}
       ${quiet('包含健康和私人資料，請妥善保管')}`}
      ${input('host','WebDAV 資料夾','','url',{req:true,maxlength:720,ph:'https://…/'})}
      ${input('user','帳號','','text',{req:true,maxlength:140})}
      ${input('auth','伺服器應用程式密碼','','password',{req:true,maxlength:300})}
      ${input('keycode','布嚕檔案密碼','','password',{req:true,maxlength:160,ph:'獨立密碼，至少 8 個字元'})}
      ${sending?input('again','再次輸入檔案密碼','','password',{req:true,maxlength:160}):''}
      ${quiet('請記妥密碼，遺失無法復原','lock')}
    </div>`,(v,f)=>{
       const t=connection(mode,v);
       clearFields(f);
       connect(t)
    },{protected:true,button:'核對網址'})
 };
 function connect(t){
   t.rev=DB.version('lifeEntry');
   const count=t.plan?D.all(t.k).length:Object.keys(Backup.data().m).length;
   const full=t.mode==='backup';
   const o=form('核對私人資料夾',()=>h`<div class="dvForm">
     ${route(t)}
     ${t.plan?h`<b>${plans[t.k]} · 本機 ${count} 筆</b>
       <p>${t.init?'下一步選擇要上傳的計畫':'先讀取檔案，再逐筆確認'}</p>`:
       full?h`<b>備份全部資料 · 本機 ${count} 項</b><p>包含健康資料及生活帳本。</p>
       <p>${t.media?'含本機照片與附件，上限 60 MB':'不含照片與附件'}</p>
       <p>中途關閉後，請再核對伺服器。</p>`:quiet('下載後另行確認合併')}
     ${check('accept',t.init?'確認使用這個私人資料夾':'同意傳送登入資料至此伺服器')}
     ${full?check('allow','同意上傳整份加密備份'):''}
     <p role="status" class="dvStatus"></p>
   </div>`,async(v,f,o)=>{
      expect(v.accept&&(!full||v.allow),'請先核對並勾選同意');
      alive(t,o);
      expect(!t.sent,'請重新核對遠端版本');
      const status=f.querySelector('.dvStatus');
      status.textContent=t.init?'整理可選計畫…':full?'正在加密…':'讀取中…';
      try{
        if(full){
           const data=Backup.data();
           expect(count===Object.keys(data.m).length&&o.rev===DB.revision,'資料已變更，請重新核對');
           if(t.media){
             try{data.media=await Backup.photos(data)}catch{throw Error('請確認附件完整及大小')}
           }
           const body=await seal(t,data);
           expect(o.rev===DB.revision,'資料已變更，請重新核對');
           status.textContent='上傳並核對檔案…';
           await write(t,o,body);
           alive(t,o);
           Sheet.closeAll(true);toast('已核對遠端備份');return
        }
        if(t.init)t.other=new Map();
        else{
           const doc=await transfer(t,o),data=await open(t,doc.text);
           alive(t,o);
           if(!t.plan){
              try{Backup.inspect(data)}catch{throw Error('檔案與本機資料不相容')}
              Sheet.closeAll(true);Backup.propose(data);return
           }
           t.text=doc.text;t.etag=doc.etag;t.other=data
        }
        const delta=compare(t.k,t.other);
        show(t,delta)
      }catch(e){
        if(t.sent)throw Error('請到伺服器核對寫入結果');
        throw e
      }finally{status.textContent=''}
   },{protected:true,button:t.init?'選擇計畫':full?'加密並上傳':'讀取檔案',onClose:()=>clean(t)});
   o.rev=DB.revision
 }

 const human={once:'單次',day:'每天',week:'每週',work:'平日',month:'每月',year:'每年'};
 function versionLine(name,x){
   if(!x)return '';
   const note=D.words([x.place,x.who,x.category,x.where,x.next,x.minutes?x.minutes+' 分':'',x.bring,x.steps?.join('\n'),x.note],'\n');
   return h`<div><small>${name}</small><strong>${x.n}</strong>
     <p>${D.words([x.d,x.time,x.end?'至 '+x.end:'',human[x.repeat],x.until])}</p>
     ${note?h`<details><summary>查看內容</summary><p>${note}</p></details>`:''}</div>`
 }
 function can(t,row,choice){
   return choice==='out'?!!row.a&&(t.init||strong(t.etag)):
     choice==='in'?!!row.b&&!row.hasReminder:false
 }
 const totals=o=>{
   const list=Array.from(o.selected.values()),send=list.filter(k=>k==='out').length;
   return '送出 '+send+' · 帶回 '+(list.length-send)
 };
 function display(t,o){
   const {rows,matches,deleted,first}=o,end=Math.min(first+per,rows.length);
   return h`<div class="dvReview">${route(t)}
     ${quiet('相同 '+matches+' 筆 · 差異 '+rows.length+' 筆')}
     ${deleted?quiet('略過已在本機刪除的 '+deleted+' 筆'):''}
     ${!t.init&&!strong(t.etag)?quiet('無強 ETag，僅可帶回'):''}
     ${!rows.length?quiet(matches?'兩邊的計畫相同':'沒有可核對的計畫'):h`
       <p>只處理選取的項目，每次最多 100 筆。</p>
       ${rows.length>per?h`<div class="icalActions">
       ${first?icoBtn('dvPage:-1','left','上一頁'):''}<span>${first+1} – ${end} / ${rows.length}</span>
       ${end<rows.length?icoBtn('dvPage:1','right','下一頁'):''}</div>`:''}
       ${rows.slice(first,end).map((r,j)=>{
         const idx=first+j,opts=[['','略過']];
         if(can(t,r,'out'))opts.push(['out',r.conflict?'以本機覆蓋遠端':'送出至伺服器']);
         if(can(t,r,'in'))opts.push(['in',r.conflict?'以遠端覆蓋本機':'帶回本機']);
         return h`<div class="dvItem">
            ${versionLine('本機',r.a)}${versionLine('遠端',r.b)}
            ${r.conflict&&r.hasReminder?quiet('如需帶回請先關閉此項提醒'):''}
            ${opts.length>1?select('pick'+idx,r.conflict?'內容不同':'選擇動作',opts,o.selected.get(idx)||'','dvChoose:'+idx):''}</div>`
       })}`}
     </div>`
 }
 function show(t,delta){
    const o={...delta,first:0,selected:new Map(),dv:t,title:plans[t.k]+' · 核對差異',protected:true,
      body:()=>display(t,o),onClose:()=>{o.closed=true;if(o.busy||t.sent)clean(t)},
      foot:()=>o.rows.length?h`<div class="dvFoot">
        <small class="dvError" role="status"></small>
        ${btn('dvApply',totals(o),'wide','check')}</div>`:btn('close','返回','wide')};
    Sheet.open(o)
 }
 ACTS.dvPage=n=>{
    const o=Sheet.top();
    if(!o?.dv||o.busy||![-1,1].includes(+n))return;
    const first=o.first+per*Number(n);
    if(first>=0&&first<o.rows.length){o.first=first;Sheet.refresh();$('#modal .body')?.scrollTo(0,0)}
 };
 ACTS.dvChoose=(v,i,el)=>{
    const o=Sheet.top(),j=Number(i);
    if(!o?.dv||!o.rows[j])return;
    if(!o.busy&&!v)o.selected.delete(j);
    else if(!o.busy&&can(o.dv,o.rows[j],v)&&(o.selected.size<maxChosen||o.selected.has(j)))o.selected.set(j,v);
    else{el.value=o.selected.get(j)||'';if(!o.busy)toast('一次最多 100 筆')}
    if(!o.busy)$('#modal [data-a=dvApply]').textContent=totals(o)
 };
 ACTS.dvApply=async()=>{
    const o=Sheet.top(),t=o?.dv;
    if(!t||o.busy)return;
    const status=$('#modal .dvError'),button=$('#modal [data-a=dvApply]');
    button.disabled=o.busy=true;
    try{
      alive(t,o);
      expect(!t.sent,'請重新開啟計畫檔');
      expect(o.selected.size&&o.selected.size<=maxChosen,'請先選要核對的計畫');
      const next=new Map(t.other),changes=[];
      let send=0;
      for(const [i,choice]of o.selected){
         const row=o.rows[i];
         expect(row&&can(t,row,choice));
         const {id,a,b}=row,old=D.get(id);
         expect(a?same(subset(old),a):!DB.m[idKey(id)],'本機已更新，請重新核對');
         if(choice==='out'){next.set(id,a);send++}
         else{
           const value=toEntry(b,old);
           expect(D.valid('lifeEntry',id,value));
           changes.push([idKey(id),value])
         }
      }
      expect(next.size<=rowsMax,'檔案筆數超過上限');
      status.textContent=send?'加密並核對中…':'再次確認版本…';
      if(send)await write(t,o,await seal(t,{v:version,scope:t.k,rows:[...next.values()]}));
      else{
         const now=await transfer(t,o);
         expect(now.text===t.text,'遠端已變更，請重新核對')
      }
      alive(t,o);
      if(changes.length)expect(DB.commit(changes,{title:'帶回生活計畫'}),'本機空間不足，未帶回計畫');
      Sheet.closeAll(true);
      UI.render();
      toast('已核對 · '+totals(o))
    }catch(e){
      status.textContent=t.sent?'請核對遠端版本，本機未合併':e.message
    }finally{o.busy=button.disabled=false}
 };
 return {compare,checked,subset}
})();
