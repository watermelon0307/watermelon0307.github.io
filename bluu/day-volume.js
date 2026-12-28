'use strict';
/* Keep one atomic localStorage write for the entire database. Only the new
   device-only LIFE tables are paged. Older data and JSON backups retain their
   original schema. There is no second, competing snapshot or async flushing.
   Compression is for capacity only. It does not encrypt data. */
const BluuVolume=window.BluuVolume=(()=>{
 const slot='pref/spaceLifePages',pageSize=128,threshold=1000;
 const maxPage=1024*1024,maxTotal=72*1024*1024;
 const local=k=>k.startsWith('lifeEntry/')||k.startsWith('lifeEvent/');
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
    valid(v?.format===1&&Array.isArray(v.pages)&&v.pages.length&&v.pages.length<=30000);
    const blocks=[];let total=0,count=0;
    for(const page of v.pages){
       valid(Number.isInteger(page?.n)&&page.n>0&&page.n<=maxPage&&(total+=page.n)<=maxTotal);
       const pairs=unpack(page),keys=[],rows=[];
       for(const item of pairs){
          valid(Array.isArray(item)&&item.length===2);
          const [k,r]=item;
          valid(typeof k==='string'&&/^life(?:Entry|Event)\/[A-Za-z0-9_.-]+$/.test(k)&&!Object.hasOwn(m,k)&&
             r&&typeof r==='object'&&(r.x||r.v&&typeof r.v==='object'&&r.v.id===k.split('/')[1]));
          m[k]=r;keys.push(k);rows.push(r);count++
       }
       blocks.push({keys,rows,page})
    }
    valid(v.count===count&&v.size===total);
    delete m[slot];
    previous.set(m,blocks);
    return m
 }
 function save(m,force=false){
    valid(!Object.hasOwn(m,slot));
    const last=previous.get(m);
    if(!last&&!force){
       let n=0;
       for(const k in m)if(local(k)&&++n>=threshold)break;
       if(n<threshold)return JSON.stringify({m})
    }
    const keep=Object.create(null),all=[];
    for(const k of Object.keys(m)){
       if(local(k))all.push(k);else keep[k]=m[k]
    }
    if(!all.length||typeof fflate==='undefined')return JSON.stringify({m});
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
          if(keys.some((k,j)=>!/^life(?:Entry|Event)\/[A-Za-z0-9_.-]+$/.test(k)||
             !(rows[j]?.x||rows[j]?.v?.id===k.split('/')[1])))return JSON.stringify({m});
          bytes=encoder.encode(JSON.stringify(keys.map((k,j)=>[k,rows[j]])));
          if(bytes.length<=maxPage)break;
          len=Math.floor(len/2)
       }while(len>0);
       if(!len)return JSON.stringify({m});
       const page={n:bytes.length,data:base64(fflate.zlibSync(bytes,{level:2,mem:5}))};
       blocks.push({keys,rows,page});
       total+=page.n;i+=len
    }
    valid(total<=maxTotal&&blocks.length<=30000);
    const v={format:1,size:total,count:all.length,pages:blocks.map(x=>x.page)};
    keep[slot]={t:Date.now(),v:{id:'spaceLifePages',v}};
    previous.set(m,blocks);
    return JSON.stringify({m:keep})
 }
 return {fromDisk,save,slot}
})();

/* Public files are owned by the scoped Bluu service worker. The private
   single file contains everything and never tries to control another app. */
(()=>{
 const choices={
   clay:['3D 料理與食材','dy_kitchen'],rooms:['擴充小屋','dy_box'],objects:['玩具與布置','dy_pet'],
   market:['食材與料理圖片','dy_shopping'],sound:['自然音景與料理音效','dy_night'],
   map:['旅行地圖與城市','dy_travel'],scanner:['相機掃碼','dy_camera'],
   reader:['本機文字辨識','dy_papers'],clinics:['醫療院所與標籤','dy_health'],skin:['護膚品與成分','dy_skin']
 };
 const sizes=n=>n>=1e6?(n/1e6).toLocaleString('zh-TW',{maximumFractionDigits:1})+' MB':Math.ceil(n/1000)+' KB';
 const alive=o=>o&&!o.closed&&Sheet.top()===o;
 const show=(o,text)=>{
    o.msg=text;
    if(alive(o)){const box=$('#volStatus');if(box)box.textContent=text}
 };
 const get=async(o,op='list',part='')=>{
    if(o.busy)return;
    o.busy=true;o.failure=false;
    const tick=op==='remove'?'移除中':op==='get'?'下載中':'計算中';
    show(o,tick+'…');
    let channel,t;
    try{
       const reg=await navigator.serviceWorker.getRegistration('./');
       if(!reg?.active||reg.scope!==new URL('./',location.href).href)throw Error('unavailable');
       channel=new MessageChannel();
       const items=await new Promise((resolve,reject)=>{
          const wait=()=>{clearTimeout(t);t=setTimeout(()=>reject(Error('timeout')),op==='list'?9000:180000)};
          wait();
          channel.port1.onmessage=({data})=>{
             if(data.error)return reject(Error(data.error));
             if(Array.isArray(data.items))return resolve(data.items);
             wait();show(o,tick+' '+data.at+' / '+data.total)
          };
          reg.active.postMessage({type:'bluu:parts',op,part},[channel.port2])
       });
       const a=items.filter(x=>Object.hasOwn(choices,x.part)&&['count','have','bytes','held'].every(k=>Number.isSafeInteger(x[k])&&x[k]>=0));
       o.items=Object.keys(choices).map(id=>a.find(y=>y.part===id)).filter(Boolean);
       show(o,'已存 '+sizes(a.reduce((n,x)=>n+x.held,0))+' · 僅計選用素材')
    }catch(e){
       o.failure=true;
       show(o,e.message==='busy'?'另有素材處理中，請稍後更新':op==='list'?'素材清單尚未就緒':'未完成，請更新清單')
    }finally{
       o.busy=false;clearTimeout(t);channel?.port1.close();
       if(alive(o)){
          const y=$('#modal .body')?.scrollTop||0;Sheet.refresh();if($('#modal .body'))$('#modal .body').scrollTop=y
       }
    }
 };
 const view=(o,x)=>{
    const done=x.have===x.count;
    const [n,p]=choices[x.part];
    const note=done?'已下載 · '+sizes(x.bytes):x.have?sizes(x.held)+' / '+sizes(x.bytes):sizes(x.bytes);
    return h`<div class="volPart">${img(p)}
      <div><b>${n}</b><small>${note}</small></div>
      ${done?'':icoBtn('volPart:get:'+x.part,'download','下載'+n)}
      ${x.have?icoBtn('volPart:remove:'+x.part,'trash','移除'+n):''}</div>`
 };
 const main=o=>h`<div class="dyDetails volPanel">
    <div class="dySummary">${img('dy_box')}<div><b>這台裝置</b>
       <small>${BluuSpace.privateView()?'已隱藏生活摘要':'生活紀錄 '+BluuDay.index().rows.length.toLocaleString('zh-TW')+' 筆'}</small>
       <small>${DB.base?.includes('"pref/spaceLifePages":')?'大量紀錄已分段壓縮':'生活資料優先存本機'}</small></div>
    </div>
    ${BluuKit.quiet('壓縮不含加密，照片另存','lock')}
    ${jump('sealedBackup','lock','建立加密備份','可包含照片與附件')}
    ${o.can?h`<div class="volTop"><b>離線素材</b>${btn('volRefresh','更新清單','g sm')}</div>
       <small id="volStatus" role="status">${o.msg}</small>
       <div class="dyStack">${o.items.map(x=>view(o,x))}</div>
       ${BluuKit.quiet('再次開啟時會按需下載')}
       ${BluuKit.quiet('不會移除基本角色或個人資料')}`:
       BluuKit.quiet(location.protocol==='file:'||window.BLUU_ASSETS?'單檔素材無需另外下載':'素材管理可在餘溫使用')}
 </div>`;
 ACTS.volPanel=()=>{
    const o={volume:true,protected:true,title:'儲存管理',can:!!window.BluuShell?.offline,msg:'',items:[],body:()=>main(o),onClose:()=>{o.closed=true}};
    Sheet.open(o);if(o.can)get(o)
 };
 ACTS.volRefresh=()=>{const o=Sheet.top();if(o?.volume&&o.can)get(o)};
 ACTS.volPart=(op,key)=>{
    const o=Sheet.top();if(!o?.volume||!o.can||!['remove','get'].includes(op))return;
    if(o.busy)return toast('素材處理中');
    const item=o.items.find(x=>x.part===key);if(!item||!Object.hasOwn(choices,key))return;
    const remove=op==='remove',verb=remove?'移除':'下載';
    ask2(verb+choices[key][0]+'？',remove?'只清除離線副本，下次使用需要連線':'素材大小約 '+sizes(item.bytes),verb,()=>{if(alive(o))get(o,op,key)})
 };
})();
