'use strict';
/* Keep one atomic localStorage write. Format 1 remains the default. Format 2
   adds opt-in paging for longer histories. The 1.1 reader refuses to overwrite
   an unknown format. Exports, sync and the in-memory schema never use pages.
   Compression is for capacity and latency. It does not encrypt data. */
const BluuVolume=window.BluuVolume=(()=>{
 const slot='pref/spaceLifePages',pageSize=128,threshold=1000;
 const maxPage=1024*1024,maxTotal=72*1024*1024;
 const mode='pref/spaceCompact';
 const enabled=m=>m[mode]?.v?.v===true;
 const local=k=>k.startsWith('lifeEntry/')||k.startsWith('lifeEvent/');
 const life=/^life(?:Entry|Event)\/[A-Za-z0-9_.-]+$/;
 const history=/^(?:care|diary|steps|fridge|move)\/[A-Za-z0-9_.-]+$/;
 function accepts(k,r,format){
    return typeof k==='string'&&(life.test(k)||format===2&&history.test(k))&&
       r&&typeof r==='object'&&(r.x||r.v&&typeof r.v==='object'&&r.v.id===k.slice(k.indexOf('/')+1))
 }
 const encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true});
 const valid=b=>{if(!b)throw Error('volume')};
 const previous=new WeakMap();
 function base64(bytes){
   if(bytes.toBase64)return bytes.toBase64();
   let s='';
   for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));
   return btoa(s)
 }
 const binary=s=>{
    if(Uint8Array.fromBase64)return Uint8Array.fromBase64(s);
    const chars=atob(s),a=new Uint8Array(chars.length);
    for(let i=0;i<a.length;i++)a[i]=chars.charCodeAt(i);
    return a
 };
 function unpack(p){
    valid(typeof p.data==='string'&&p.data.length<=maxPage*2&&p.data.length%4===0);
    const b=binary(p.data);
    valid(b.length>6);
    const out=fflate.unzlibSync(b,{out:new Uint8Array(p.n+1)});
    valid(out.length===p.n);
    // fflate's synchronous decoder leaves checksum verification to the
    // caller. Check the standard zlib trailer before decoding the JSON.
    let a=1,c=0;
    for(let i=0;i<out.length;){
       const end=Math.min(out.length,i+5552);
       for(;i<end;i++){a+=out[i];c+=a}
       a%=65521;c%=65521
    }
    valid(new DataView(b.buffer,b.byteOffset,b.byteLength).getUint32(b.length-4)===(c*65536+a));
    const pairs=JSON.parse(decoder.decode(out));
    valid(Array.isArray(pairs)&&pairs.length<=pageSize&&pairs.length>0);
    return pairs
 }
 function fromDisk(m){
    if(!Object.hasOwn(m,slot))return m;
    const v=m[slot]?.v?.v;
    valid((v?.format===1||v?.format===2&&enabled(m))&&Array.isArray(v.pages)&&v.pages.length&&v.pages.length<=30000);
    const blocks=[];let total=0,count=0;
    for(const page of v.pages){
       valid(Number.isInteger(page?.n)&&page.n>0&&page.n<=maxPage&&(total+=page.n)<=maxTotal);
       const pairs=unpack(page),keys=[],rows=[];
       for(const item of pairs){
          valid(Array.isArray(item)&&item.length===2);
          const [k,r]=item;
          valid(accepts(k,r,v.format)&&!Object.hasOwn(m,k));
          m[k]=r;keys.push(k);rows.push(r);count++
       }
       blocks.push({keys,rows,page})
    }
    valid(v.count===count&&v.size===total);
    delete m[slot];
    previous.set(m,{blocks,format:v.format});
    return m
 }
 // During a read-only preview the driver yields between blocks. A normal
 // transaction drains the same generator synchronously before DB.emit.
 function* build(m,force,format,preview,tables){
    valid(!Object.hasOwn(m,slot));
    const old=previous.get(m);
    const last=old?.format===format&&old.blocks.length?old.blocks:null;
    const raw=()=>({text:JSON.stringify({m}),format,blocks:[]});
    if(format===1&&!last&&!force){
       let n=0;
       if(tables)n=(tables.get('lifeEntry')?.keys.size||0)+(tables.get('lifeEvent')?.keys.size||0);
       else for(const k in m){if(local(k)&&++n>=threshold)break}
       if(n<threshold)return raw()
    }
    const keep=Object.create(null),all=[];
    for(const k of Object.keys(m)){
       if(format===2?accepts(k,m[k],format):local(k))all.push(k);
       else keep[k]=m[k]
    }
    if(!all.length)return raw();
    if(typeof fflate==='undefined'){
       if(format===2)throw Error('codec');
       return raw()
    }
    const blocks=[];let total=0;
    for(let i=0;i<all.length;){
       const prev=last?.[blocks.length];
       if(prev&&prev.keys.every((key,j)=>key===all[i+j]&&prev.rows[j]===m[key])&&
             (i+prev.keys.length===all.length||prev.keys.length===pageSize||prev.page.n>maxPage/3)){
          blocks.push(prev);i+=prev.keys.length;total+=prev.page.n;continue
       }
       let keys,rows,bytes,len=Math.min(pageSize,all.length-i);
       do{
          keys=all.slice(i,i+len);
          rows=keys.map(k=>m[k]);
          if(format===1&&keys.some((k,j)=>!accepts(k,rows[j],format)))return raw();
          bytes=encoder.encode(JSON.stringify(keys.map((k,j)=>[k,rows[j]])));
          if(bytes.length<=maxPage)break;
          len=Math.floor(len/2)
       }while(len>0);
       if(!len)return raw();
       const page={n:bytes.length,data:base64(fflate.zlibSync(bytes,{level:2,mem:5}))};
       blocks.push({keys,rows,page});
       total+=page.n;i+=len;
       if(preview){
          valid(JSON.stringify(unpack(page))===decoder.decode(bytes));
          yield
       }
    }
    valid(total<=maxTotal&&blocks.length<=30000);
    const v={format,size:total,count:all.length,pages:blocks.map(x=>x.page)};
    keep[slot]={t:Date.now(),v:{id:'spaceLifePages',v}};
    return {text:JSON.stringify({m:keep}),format,blocks}
 }
 function save(m,force=false,tables=null){
    const {text,format,blocks}=build(m,force,enabled(m)?2:1,false,tables).next().value;
    if(blocks.length)previous.set(m,{format,blocks});else previous.delete(m);
    return text
 }
 function preview(m,on){
    const pref={id:mode.slice(5),v:on};
    const copy={...m,[mode]:{v:pref,t:Date.now()}};
    const it=build(copy,false,on?2:1,true,null);
    const generation=DB.revision;
    const fresh=()=>DB.revision===generation&&DB.m===m&&!DB.invalid&&!DB.stale;
    return {fresh,next(){
       valid(fresh());
       const result=it.next();
       if(!result.done)return null;
       const {text,format,blocks}=result.value;
       const size=s=>encoder.encode(s).byteLength;
       return {from:size(DB.base||'{"m":{}}'),to:size(text),
         apply(){
           if(!fresh()||DB.outdated())return false;
           // Only prepared blocks for the exact version being reviewed can
           // be reused. save() still checks every key and row before reuse.
           const old=previous.get(m);
           if(blocks.length)previous.set(m,{blocks,format});else previous.delete(m);
           if(DB.commit([[mode,pref]]))return true;
           if(old)previous.set(m,old);else previous.delete(m);
           return false
         }}
    }}
 }
 return {fromDisk,save,slot,enabled,preview,mode}
})();

/* Public files are owned by the scoped Bluu service worker. The private
   single file contains everything and never tries to control another app. */
(()=>{
 // Keep the original aggregate key for older service workers during a rolling update.
 const choices={
   clay:['3D 料理與食材','dy_kitchen','小屋與廚房'],market:['食材與料理圖片','dy_shopping','小屋與廚房'],
   stills:['料理劇場圖解','dy_bento','小屋與廚房'],
   rooms:['擴充小屋','dy_box','小屋與廚房'],objects:['玩具與布置','dy_pet','小屋與廚房'],
   sound:['音景與料理音效','dy_night','小屋與廚房'],
   journey:['旅行手帳與地標','dy_travel','外出與工具'],map:['旅行地圖與城市','dy_world','外出與工具'],
   scanner:['相機掃碼','dy_camera','外出與工具'],reader:['本機文字辨識','dy_papers','外出與工具'],
   skin:['護膚品與成分','dy_skin','外出與工具'],
   clinics:['醫療院所與標籤','dy_health','醫療名冊'],
   clinic_pack:['藥品標籤','hf_kit','醫療名冊'],
   clinic_cn:['中國','hf_file','醫療名冊'],clinic_hospital:['中國台灣','hf_file','醫療名冊'],
   clinic_jp:['日本','hf_file','醫療名冊'],clinic_kr:['韓國','hf_file','醫療名冊'],clinic_us:['美國','hf_file','醫療名冊']
 };
 const sizes=n=>n>=1e6?(n/1e6).toLocaleString('zh-TW',{maximumFractionDigits:1})+' MB':Math.ceil(n/1000)+' KB';
 const sum=(a,k)=>a.reduce((s,x)=>s+x[k],0);
 const todo=x=>x.have<x.count,kept=x=>x.have>0;
 const filters=['全部','已儲存','待下載'];
 const visible=o=>o.items.filter(x=>o.filter===1?kept(x):o.filter===2?todo(x):true);
 const marked=o=>o.items.filter(x=>o.chosen.has(x.part));
 const flag=b=>b?new Raw('disabled'):'';
 const alive=o=>o&&!o.closed&&Sheet.top()===o;
 const show=(o,text)=>{
    o.msg=text;
    if(alive(o)){const box=$('#volStatus');if(box&&box.textContent!==text)box.textContent=text}
 };
 // Keep progress when the sheet is put away. No filenames or profile
 // data are persisted by the panel. The worker is the source of truth.
 let running=null,lastSelection=null;
 const drawer=o=>o.local?null:o.job?.op==='get'?()=>h`<button class="btn s" data-a="close">繼續使用</button>
    <button class="btn" data-a="volPause"${BluuKit.attr('hidden',!o.job.canPause)}>暫停下載</button>`:
    o.picking?()=>actions(o):null;
 const get=async(o,op='list',part='')=>{
    if(o.busy)return;
    o.busy=true;o.failure=false;
    const tick=op==='remove'?'移除中':op==='get'?'下載中':'計算中';
    const job=o.job={op,part,controller:new AbortController(),canPause:op==='get'};
    if(op==='get')running=o;
    const read=items=>{
       const a=items.filter(x=>Object.hasOwn(choices,x.part)&&['count','have','bytes','held'].every(k=>Number.isSafeInteger(x[k])&&x[k]>=0));
       o.items=Object.keys(choices).map(id=>a.find(y=>y.part===id)).filter(Boolean)
    };
    const track=()=>{
       show(o,job.controller.signal.aborted?'正在暫停…':tick+(job.total?' '+job.at+' / '+job.total:'…'));
       if(!alive(o)||o.local)return;
       const pause=$('#modal [data-a=volPause]'),bar=$('#volBar');
       if(pause)pause.hidden=!job.canPause;
       if(bar){bar.max=job.total||1;bar.value=job.at||0}
    };
    track();o.foot=drawer(o);
    if(alive(o)&&o.items.length){
       if(op==='get')$('#modal .body').scrollTop=0;
       Sheet.refresh()
    }
    try{
       read(await BluuShell.materials(job,track));
       if(op!=='list'){
          o.chosen.clear();o.picking=false;
          if(op==='get')lastSelection=null
       }
       if(lastSelection&&!o.items.some(x=>lastSelection.includes(x.part)&&todo(x)))lastSelection=null;
       show(o,op==='list'?'僅計選用素材':op==='get'?'已儲存離線副本':'已移除所選副本')
    }catch(e){
       o.failure=e.message!=='paused';
       if(op==='get'&&e.message!=='busy'){
          lastSelection=Array.isArray(part)?part:[part];
          o.picking=false;o.chosen.clear();
          try{read(await BluuShell.materials({op:'list',controller:new AbortController()},()=>{}))}catch{}
       }
       const msg={paused:'已暫停，完成的素材會保留',quota:'空間不足，可先移除部分素材',busy:'另有素材處理中，請稍後更新'};
       show(o,msg[e.message]||(op==='list'?'素材清單尚未就緒':op==='get'?'下載中斷，已保留進度':'未完成，請更新清單'))
    }finally{
       if(o===running)running=null;
       o.busy=false;o.job=null;o.foot=drawer(o);
       if(alive(o))Sheet.refresh()
    }
 };
 const view=(o,x)=>{
    const done=!todo(x),selected=o.chosen.has(x.part);
    const [n,p]=choices[x.part];
    const note=done?'已儲存 · '+sizes(x.bytes):x.have?sizes(x.held)+' / '+sizes(x.bytes):sizes(x.bytes);
    const id=x.part,entry=h`${img(p)}<div><b>${n}</b><small>${note}</small></div>`;
    if(o.picking)return h`<button class="volPart" data-a="volToggle:${id}" aria-pressed="${selected}" ${flag(o.busy)}>
      ${entry}<i>${selected?ic('check'):''}</i></button>`;
    return h`<div class="volPart">${entry}
      ${done?'':icoBtn('volPart:get:'+id,'download','下載'+n)}
      ${x.have?icoBtn('volPart:remove:'+id,'trash','移除'+n):''}</div>`
 };
 const state=()=>window.BluuInstall?(document.documentElement.dataset.offline||'installing'):'';
 const offline=o=>{
    const status=state(),update=document.documentElement.dataset.offlineUpdate;
    if(status&&status!=='ready'){
      const failed=status==='unavailable';
      return h`<section class="volSpace">
        <div class="volInfo"><div class="volFigure" aria-hidden="true" style="--done:0deg">${img('dy_box')}</div>
          <div role="status"><b>${failed?'離線安裝未完成':'正在準備離線版'}</b>
            <small>${failed?'連線後可重試，保留現有紀錄':'可以先使用其他功能'}</small></div>
        </div>
        ${failed?btn('volRetry','重試安裝','s sm','download'):''}
      </section>`
    }
    const all=sum(o.items,'bytes'),held=sum(o.items,'held');
    const pts=visible(o),groups=new Set(pts.map(x=>choices[x.part][2]));
    return h`<section class="volSpace">
      <div class="volTop"><b>離線素材</b>${btn('volRefresh','更新','g sm')}</div>
      ${status?h`<small role="status">${update==='waiting'?'新版就緒，關閉全部布嚕分頁再開啟':update==='loading'?'離線版可用，正在更新':'離線版可用'}</small>`:''}
      ${o.items.length?h`<div class="volInfo">
        <div class="volFigure" style="--done:${all?360*held/all:0}deg" aria-hidden="true">${img('dy_box')}</div>
        <div><small>已儲存</small><strong>${sizes(held)}</strong>
         <span>共 ${sizes(all)} · ${o.items.filter(x=>!todo(x)).length} / ${o.items.length} 組</span></div>
      </div>`:''}
      <small id="volStatus" role="status">${o.msg}</small>
      ${o.job?.op==='get'?h`<progress class="volProgress" id="volBar" aria-label="素材進度" max="${o.job.total||1}" value="${o.job.at||0}"></progress>`:
        window.BluuShell?.downloading?btn('volJob','查看下載進度','s sm'):
        !o.busy&&lastSelection&&o.items.some(x=>lastSelection.includes(x.part)&&todo(x))?btn('volResume','繼續下載','s sm','download'):''}
    </section>
    ${!o.items.length?'':h`<div class="volTabs">
       <div role="group" aria-label="顯示素材">${filters.map((n,i)=>h`<button data-a="volFilter:${i}" aria-pressed="${o.filter===i}" ${flag(o.busy)}>${n}</button>`)}</div>
       ${o.items.some(x=>x.part==='journey')?h`<button class="volPick" data-a="volPick" aria-pressed="${o.picking}" ${flag(o.busy)}>${o.picking?'取消':'選取'}</button>`:''}
    </div>
    <div class="volList" aria-busy="${o.busy}">
      ${!pts.length?BluuKit.quiet(o.filter===2?'已全部儲存':'這裡還沒有素材'):''}
      ${[...groups].map(k=>h`<section><h3>${k}</h3>
        ${pts.filter(x=>choices[x.part][2]===k).map(x=>view(o,x))}
      </section>`)}
    </div>
    ${BluuKit.quiet('移除副本會保留個人資料')}`}`
 };
 const local=()=>{
    const enabled=BluuVolume.enabled(DB.m);
    const size=DB.base?new TextEncoder().encode(DB.base).byteLength:0;
    const hidden=BluuSpace.privateView();
    return h`<section class="volLocal">
      <div class="volSpace">
        <div class="volInfo">
          <div class="volFiles">${img('dy_inbox')}</div>
          <div><small>${hidden?'隱私模式':'已儲存文字 · UTF-8'}</small>
             <strong>${hidden?'已隱藏':showBytes(size)}</strong>
             <span>${enabled?'精簡格式':'相容格式'} · 照片另存</span>
          </div>
        </div>
      </div>
      ${jump('volCompact','layers','精簡儲存',enabled?'已開啟 · 變更格式':'預覽儲存大小')}
      ${jump('sealedBackup','lock','建立加密備份','可包含照片與附件')}
      ${jump('restore','paper','匯入備份','預覽後再合併')}
    </section>`
 };
 const main=o=>h`<div class="dyDetails volPanel">
    ${o.can?h`<div class="volArea" role="group" aria-label="管理項目">
      <button data-a="volArea:0" aria-pressed="${!o.local}">離線素材</button>
      <button data-a="volArea:1" aria-pressed="${o.local}">本機資料</button>
    </div>`:BluuKit.quiet(location.protocol==='file:'||window.BLUU_ASSETS?'單檔素材無需另外下載':'素材管理可在餘溫使用')}
    ${!o.can||o.local?local():offline(o)}
 </div>`;
 ACTS.volArea=id=>{
    const o=Sheet.top(),next=id==='1';
    if(!o?.volume||!o.can||o.local===next)return;
    o.local=next;o.foot=drawer(o);
    Sheet.refresh();
    const pane=$('#modal .body');
    if(pane)pane.scrollTop=0
 };
 // Show sizes only. No record values enter the dialog, including in errors.
 const showBytes=n=>n<1000?n+' B':n<1e6?(n/1000).toFixed(1)+' KB':(n/1e6).toFixed(2)+' MB';
 function compactState(s){
    const data=s.data,on=s.on,less=data&&data.from>data.to;
    const gap=data?Math.abs(data.from-data.to):0;
    return h`<section class="volCompact">
       <div class="volSpace">
         <b>本機紀錄</b>
         <div class="volEstimate" role="status">${!data?(s.error||'正在核對紀錄…'):h`
           <div><small>目前已儲存</small><strong>${showBytes(data.from)}</strong></div>
           ${ic('right')}
           <div><small>切換後約</small><strong>${showBytes(data.to)}</strong></div>`}</div>
         ${data?h`<small>${gap?(less?'預計減少 ':'預計增加 ')+showBytes(gap):'資料大小不變'} · UTF-8</small>`:''}
       </div>
       <div class="volSummary">
         <b>${on?'精簡格式':'相容格式'}</b>
         <span>${on?'適用於大量日常紀錄':'恢復 1.1 的儲存格式'}</span>
         <span>${on?'分段壓縮健康、活動與餐桌資料':'生活清單仍可分段保存'}</span>
         <span>${on?'精簡格式需 1.2 以上版本':'空間不足時會保留現有格式'}</span>
         <span>照片、附件和匯出格式不變</span>
       </div>
       ${BluuKit.quiet('壓縮不含加密','lock')}
       ${data||s.error?jump('sealedBackup','lock','建立加密備份','切換前可先備份'):''}
     </section>`
 }
 function compactFoot(s){
    return h`${btn('close','取消','s')}${s.error?btn('volRecalc','重新估算'):s.data?btn('volChange',s.on?'開啟精簡':'改回相容'):''}`
 }
 function recalc(s){
    cancelAnimationFrame(s.frame);
    s.error='';s.data=null;
    if(s.started)Sheet.refresh();
    s.started=true;
    let it;
    function read(){
       if(!alive(s))return;
       try{
          it||=BluuVolume.preview(DB.m,s.on);
          const until=performance.now()+9;
          do{
             const data=it.next();
             if(data){s.data=data;Sheet.refresh();return}
          }while(performance.now()<until);
          s.frame=requestAnimationFrame(read)
       }catch{
          s.error=it&&!it.fresh()?'紀錄已更新，請重算':'請先確認本機儲存狀態';
          Sheet.refresh()
       }
    }
    s.frame=requestAnimationFrame(read)
 }
 ACTS.volCompact=()=>{
    if(DB.invalid||DB.outdated()||DB.unavailable)return DB.warn();
    const s={compact:true,protected:true,on:!BluuVolume.enabled(DB.m),title:'精簡儲存',
      body:()=>compactState(s),foot:()=>compactFoot(s),
      onClose(){s.closed=true;cancelAnimationFrame(s.frame);s.data=null}};
    Sheet.open(s);
    recalc(s)
 };
 ACTS.volRecalc=()=>{
    const s=Sheet.top();
    if(!s?.compact)return;
    if(DB.invalid||DB.outdated()||DB.unavailable)return DB.warn();
    recalc(s)
 };
 ACTS.volChange=()=>{
    const s=Sheet.top();
    if(!s?.compact||!s.data)return;
    const ok=s.data.apply();s.data=null;
    if(!ok){
       s.error=DB.stale?'請重新載入後再試':DB.full?'空間不足，已保留原格式':'紀錄已變更，請重新估算';
       Sheet.refresh();return
    }
    Sheet.close();
    toast(s.on?'已開啟精簡儲存':'已恢復相容格式')
 };
 const actions=o=>{
    const a=marked(o),held=sum(a,'held'),left=sum(a.filter(todo),'bytes')-sum(a.filter(todo),'held');
    return h`<div class="volActions"><small role="status">已選 ${a.length} 組</small>
      <button class="btn s" data-a="volMany:remove" ${flag(!held||o.busy)}>移除<small>${sizes(held)}</small></button>
      <button class="btn" data-a="volMany:get" ${flag(!left||o.busy)}>下載<small>${sizes(left)}</small></button>
    </div>`
 };
 ACTS.volPanel=()=>{
    if(running){
       if(Sheet.st.includes(running))return;
       running.closed=false;running.local=false;running.foot=drawer(running);Sheet.open(running);return
    }
    const o={volume:true,protected:true,local:false,title:'儲存管理',can:!!window.BluuShell?.offline,msg:'',items:[],
       filter:0,picking:false,chosen:new Set(),body:()=>main(o),onClose:()=>{o.closed=true}};
    Sheet.open(o);
    if(o.can&&(!state()||state()==='ready'))get(o)
 };
 window.addEventListener('bluu:offline',()=>{
    const o=Sheet.top();
    if(!o?.volume||!o.can||o.busy||o.closed)return;
    if(state()==='ready'&&!o.items.length){
       if(!o.local)Sheet.refresh();
       get(o)
    }else if(!o.local){
       const y=$('#modal .body')?.scrollTop||0;
       Sheet.refresh();if($('#modal .body'))$('#modal .body').scrollTop=y
    }
 });
 ACTS.volRetry=()=>{if(owner()&&state()==='unavailable')window.BluuInstall?.retry()};
 const owner=()=>{const o=Sheet.top();return o?.volume&&o.can&&!o.busy?o:null};
 ACTS.volJob=()=>window.BluuShell?.revealJob?.();
 ACTS.volPause=()=>{
    const o=Sheet.top();
    if(o&&o===running&&o.job?.canPause)o.job.controller.abort()
 };
 ACTS.volResume=()=>{
    const o=owner();
    if(o&&lastSelection)prompt(o,'get',o.items.filter(x=>lastSelection.includes(x.part)))
 };
 window.addEventListener('bluu:library',()=>{
    const o=owner();if(o)get(o)
 });
 ACTS.volRefresh=()=>{const o=owner();if(o)get(o)};
 ACTS.volFilter=k=>{
    const o=owner();if(!o||!filters[+k])return;
    o.filter=+k;
    const y=$('#modal .body'),inset=$('.volTabs')?.offsetTop||0;
    if(y)y.scrollTop=Math.min(y.scrollTop,inset);
    Sheet.refresh()
 };
 ACTS.volPick=()=>{
    const o=owner();if(!o)return;
    o.picking=!o.picking;o.chosen.clear();o.foot=o.picking?()=>actions(o):null;Sheet.refresh()
 };
 ACTS.volToggle=k=>{
    const o=owner();if(!o?.picking||!visible(o).some(x=>x.part===k))return;
    if(!o.chosen.delete(k))o.chosen.add(k);
    Sheet.refresh()
 };
 function prompt(o,op,items){
    if(!['get','remove'].includes(op))return;
    const remove=op==='remove',verb=remove?'移除':'下載';
    const todoList=items.filter(remove?kept:todo),ids=todoList.map(x=>x.part);
    if(!ids.length)return;
    const label=ids.length===1?choices[ids[0]][0]:ids.length+' 組素材';
    const held=sum(todoList,'held'),bytes=remove?held:sum(todoList,'bytes')-held;
    const apply=()=>{if(owner()===o)get(o,op,ids.length===1?ids[0]:ids)};
    Sheet.open({title:verb+label+'？',body:()=>h`<div class="volConfirm">
      <b>${remove?'移除約 ':'新增約 '}${sizes(bytes)}</b>
      ${ids.length<2?'':h`<ul>${ids.map(k=>h`<li>${choices[k][0]}</li>`)}</ul>`}
      ${remove?BluuKit.quiet('只移除離線副本，個人資料會保留'):BluuKit.quiet('大小以解壓後的檔案估算')}
      ${remove?BluuKit.quiet('再次開啟時需要連線'):''}
    </div>`,foot:()=>h`${btn('close','取消','s')}${btn('yes2',verb)}`,yes:apply})
 }
 ACTS.volMany=op=>{const o=owner();if(o?.picking)prompt(o,op,marked(o))};
 ACTS.volPart=(op,key)=>{
    const o=owner();if(o&&!o.picking)prompt(o,op,o.items.filter(x=>x.part===key))
 };
})();
