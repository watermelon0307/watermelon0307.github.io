'use strict';
(()=>{
 const D=BluuGoods,H=BluuHome,U=BluuHomeUI,K=BluuKit,C=BluuCodes,T=BluuTravel;
 const {input,num,select,area,check,group,row,attr,quiet,tag,empty,link}=K;
 const {text,get,all,matches,path,location,kids,stamp,fmt,event,put,checkDate,values}=H;
 const {scope,entry,result,save,attempt,openers,editors,addons,history,trash,pics,line,details,detailTop,editFoot,selectItem,renderers,view}=U;
 ACTS.hmQR=(k,id)=>{
    const x=get(k,id);
    if(x&&permitted(k))C.qr(H.uuid(k,x),text(x.code,x.n),'標籤只含本機編號，下載後可列印','BLUU-'+k+'-'+id)
 };
 // Labels contain no personal IDs for shortcuts. Only these fixed openers
 // are accepted. Scanning cannot save, confirm, send, or follow a URL.
 const tags={
    water:['飲水紀錄','hf_sip',()=>ACTS.log2('water'),()=>!Health.hidden('water')],
    sleep:['睡眠日誌','hf_skybed',()=>ACTS.log2('sleep'),()=>!Health.hidden('sleep')&&!BluuApps.hidden(1)],
    habit:['日常習慣','hf_board',()=>ACTS.log2('habit'),()=>!Health.hidden('habit')&&!BluuApps.hidden(4)],
    color:['色彩日記','hf_bloom',()=>ACTS.lifeColor(),()=>!Health.hidden('journal')],
    pantry:['我的冰箱','s_cook',()=>UI.go('kitchen','fridge'),()=>!BluuApps.hidden(3)],
    resume:['繼續上次','s_wave',()=>ACTS.lifeResume(),()=>true]
 };
 const codeFor=id=>'BLUU#tool/'+id;
 const shortcut=s=>typeof s==='string'&&Object.keys(tags).find(id=>s===codeFor(id));
 const shortcuts={water:'h_water',sleep:'h_sleep',habit:'h_habit',color:'colors',pantry:'pantry',resume:'resume'};
 const usable=id=>typeof id==='string'&&Object.hasOwn(tags,id)&&BluuApps.allowed(shortcuts[id])&&tags[id][3]();
 const goods={item:'storage',box:'storageBox',stock:'supplies'};
 const permitted=k=>Object.hasOwn(goods,k)&&!BluuSpace.privateView()&&BluuApps.allowed(goods[k]);
 const matchesCode=s=>H.resolve(s).filter(({k})=>permitted(k));
 const known=s=>!!shortcut(s)||!!BluuLabel.read(s)||matchesCode(s).length>0;
 ACTS.hmToolTags=()=>BluuApps.allowed('lifeTags')&&Sheet.open({title:'快捷標籤',tagMenu:true,protected:true,body:()=>h`
    ${row(btn('hmScan','掃描 QR 標籤','s sm','scan'),window.NDEFReader?btn('hmNfc','感應 NFC','s sm','hmTag'):'')}
    ${quiet('只開啟工具，紀錄由你儲存','lock')}
    ${BluuLabel.permit('plant')||BluuLabel.permit('room')?jump('leTagList','hmTag','植物與房間標籤','建立、查看或停用'):''}
    ${head2('製作標籤')}
    ${Object.entries(tags).filter(([id])=>usable(id)).map(([id,[label,icon]])=>h`
       <div class="row">
        <span class="ico f">${img(icon)}</span><strong class="grow">${label}</strong>
        <button class="btn sm s" aria-label="${label} QR" data-a="hmToolQR:${id}">QR</button>
        ${window.NDEFReader?h`<button class="btn sm s" aria-label="${label} NFC" data-a="hmNfc:tool:${id}">NFC</button>`:''}
       </div>`)}
    ${window.NDEFReader?'':quiet('此瀏覽器可使用 QR 標籤')}
    ${jump('hmReader','hmTag','查找物品標籤')}`});
 ACTS.hmToolQR=id=>{if(usable(id))C.qr(codeFor(id),tags[id][0],'只含工具代號，可下載列印','BLUU-tool-'+id)};
 function lookup(code){
    const key=shortcut(code);
    if(key){
      if(!usable(key))return toast('此工具已隱藏');
      Sheet.closeAll(true);return tags[key][2]()
    }
    const s=String(code||'').trim(),local=BluuLabel.read(s);
    if(local)return BluuLabel.open(local);
    const found=matchesCode(s);
    if(!found.length)return toast('這個編號沒有連結本機紀錄。');
    if(found.length===1){const {k,x}=found[0];return view(k,x.id)}
    Sheet.open({title:'這個編號有幾筆結果',protected:true,body:()=>h`${found.map(({k,x})=>entry(k,x))}`})
 }
 ACTS.hmLocate=ACTS.hmReader=()=>K.form('讀取物品標籤',()=>h`
    ${row(btn('hmScan','掃描 QR 標籤','s sm','scan'),btn('hmScan:bar','掃描商品條碼','s sm','scan'),window.NDEFReader?btn('hmNfc','感應 NFC','s sm','hmTag'):'')}
    ${input('code','或輸入箱號、自訂編號或條碼','','text',{maxlength:112,req:true})}
    ${quiet('只查本機標籤與物品','lock')}`,v=>{
      const s=K.ensure(v.code,'請填寫編號。');if(!known(s))throw Error('請確認本機編號');
      Sheet.close();lookup(s)
 },{protected:true,button:'查找物品',icon:'search'});
 ACTS.hmScan=k=>C.scan(code=>lookup(code.trim()),{barcode:k==='bar',label:k==='bar'?'掃描條碼':'掃描收納標籤',test:s=>known(s.trim())});
 ACTS.hmNfc=(k,id)=>{
    const tool=k==='tool',pointer=k==='local',label=pointer&&BluuLabel.get(id);
    if(typeof k!=='string')k='';
    if(k&&!tool&&!pointer&&!permitted(k))return;
    const write=tool||pointer||Object.hasOwn(goods,k),item=write&&!tool&&!pointer&&get(k,id);
    const allowed=()=>!DB.outdated()&&!document.hidden&&!window.BluuShell?.covered&&
        (tool?usable(id):pointer?!!label&&label===BluuLabel.get(id):!write||permitted(k)&&item&&item===get(k,id));
    if(!window.NDEFReader)return toast('這個瀏覽器不支援 NFC。');
    if(!allowed())return;
    const ctrl=new AbortController(),{signal}=ctrl;
    const dlg={title:write?'寫入 NFC 標籤':'讀取 NFC 標籤',protected:true,
      body:()=>h`${tool?h`<h3>${tags[id][0]}</h3>`:pointer?allowed()?h`<h3>${BluuLabel.label(label)}</h3>`:'':item?detailTop(k,item):''}${quiet(pointer?'只寫入隨機編號':tool?'僅寫入工具代號，不含個人紀錄':write?'請靠近空白標籤，只寫入物品編號':'靠近布嚕標籤，讀取後自動停止','hmTag')}
        <p role="status" id="hmNfcMsg"></p>`,
      foot:()=>btn('hmNfcStart',write?'確認寫入空白標籤':'開始感應','wide','hmTag'),
      async run(){
       if(dlg.busy||Sheet.top()!==dlg)return;
       if(!allowed())return toast('請重新開啟標籤');
       const msg=n=>{if(!signal.aborted&&Sheet.top()===dlg)$('#hmNfcMsg').textContent=n};
       dlg.busy=true;msg('把裝置靠近標籤…');
       try{
        const reader=new NDEFReader();dlg.reader=reader;
        if(write){
          await reader.write({records:[{recordType:'text',data:tool?codeFor(id):pointer?BluuLabel.code(label):H.uuid(k,item)}]},{overwrite:false,signal});
          if(!signal.aborted&&Sheet.top()===dlg){Sheet.close();toast(tool?'已寫入快捷標籤':'已寫入本機識別碼')}
        }else{
          reader.onreadingerror=()=>msg('無法讀取，請再靠近一點。');
          reader.onreading=({message})=>{
            if(signal.aborted||Sheet.top()!==dlg||!allowed())return;
            for(const r of message.records){
             if(r.recordType!=='text'||(r.data?.byteLength||0)>128)continue;
             const raw=new TextDecoder().decode(r.data);
             if(!/^BLUU#/.test(raw)||!known(raw))continue;
             Sheet.close();lookup(raw);return
            }
            msg('標籤沒有連結這台裝置的資料。')
          };
          await reader.scan({signal})
        }
       }catch{dlg.busy=false;msg('請核對 NFC 權限和標籤內容')}
      },
      onClose(){ctrl.abort();document.removeEventListener('visibilitychange',hidden);removeEventListener('bluu:covered',hidden);removeEventListener('pagehide',hidden)}
    };
    const hidden=e=>{if(document.hidden||e.type!=='visibilitychange'){
       ctrl.abort();if(Sheet.top()===dlg)Sheet.close()
    }};
    addEventListener('bluu:covered',hidden);addEventListener('pagehide',hidden);
    document.addEventListener('visibilitychange',hidden);Sheet.open(dlg)
 };
 ACTS.hmNfcStart=()=>Sheet.top()?.run?.();
 const trips=()=>T.list().filter(p=>!p.archived);
 function draftPack(p,x){
    if(!p||!x)return;
    if(['loan','lost'].includes(x.status))return toast('請先確認這件物品已歸還或找到。');
    const dup=p.pack.filter(a=>H.clean(a.n)===H.clean(x.n));
    const cat=/護照|票|證件|影本/.test(x.n)?'重要文件':/相機|電|手機|電腦|耳機/.test(x.n)?'電子設備':/衣|服|鞋|襪/.test(x.n)?'衣物用品':'其他';
    K.form('加進旅行行李',()=>h`
     ${tag(p.name,'suitcase')}${input('n','行李名稱',x.n,'text',{req:true})}
     ${dup.length?quiet('已經有同名行李。儲存會另外新增一筆。','info'):''}
     ${group(num('q','數量',Math.min(x.q||1,9999),{req:true,max:9999,min:1,step:1}),num('g','每件重量（g）','',{max:1e6}))}
     ${select('kind','分類',T.packGroups,cat)}
     ${group(select('bin','箱子',p.bins.map(a=>[a.id,a.n])),select('who','負責人',BluuJournal.who(p),p.members[0].id))}
     ${input('place','箱內分區')}
     ${quiet('只加表單項目，不帶住家位置、備註與照片','lock')}`,v=>{
        const next=T.copy(p);
        next.pack.push({id:uid('i'),n:K.ensure(v.n),q:+v.q,g:+v.g,kind:v.kind,bin:v.bin,who:v.who,place:values(v.place),keep:true,done:false,back:false,note:'',photo:''});
        const ok=T.commit(next);
        if(ok!==true)throw Error(ok==='conflict'?'行程有更新，請重新開啟。':'無法新增這項行李。');
        Sheet.close();UI.render();toast('已加入 '+p.name,['看行李',()=>UI.go('travel','pack',p.id)])
     },{button:'確認加入',icon:'suitcase',protected:true})
 }
 ACTS.hmToTrip=id=>{
    const p=trips();
    if(!p.length)return Sheet.open({title:'旅行手帳',body:()=>empty('suitcase','還沒有旅行','先建立一趟旅行，就能把物品加入行李清單。','go:travel','開啟旅行手帳')});
    if(p.length===1)return draftPack(p[0],get('item',id));
    Sheet.open({title:'加入哪次旅行？',protected:true,body:()=>h`${p.map(x=>jump('hmTripPick:'+id+':'+x.id,'suitcase',x.name,text(x.start,x.end)))}`})
 };
 ACTS.hmTripPick=(id,p)=>{Sheet.close();draftPack(T.root(p),get('item',id))};
 ACTS.hmFromHome=()=>{
    const p=BluuJournal.work();if(!p)return;
    const x=all('item').filter(v=>!['lost','loan'].includes(v.status));
    if(!x.length)return Sheet.open({title:'從收納櫃加入',body:()=>empty('hmBox','還沒有可用的物品','借出、遺失中的物品不會出現在這裡。','hmNew:item','登記物品')});
    K.form('從收納櫃加入',()=>h`${select('item','物品',x.map(y=>[y.id,text(y.n,path(y))]))}${quiet('下一步可以設定行李箱與數量。','hmBox')}`,v=>{Sheet.close();draftPack(p,get('item',v.item))},{button:'設定打包方式',protected:true})
 };
})();
