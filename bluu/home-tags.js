'use strict';
(()=>{
 const D=BluuGoods,H=BluuHome,U=BluuHomeUI,K=BluuKit,C=BluuCodes,T=BluuTravel;
 const {input,num,select,area,check,group,row,attr,quiet,tag,empty,link}=K;
 const {text,get,all,matches,path,location,kids,stamp,fmt,event,put,checkDate,values}=H;
 const {scope,entry,result,save,attempt,openers,editors,addons,history,trash,pics,line,details,detailTop,editFoot,selectItem,renderers,view}=U;
 ACTS.hmQR=(k,id)=>{
    const x=get(k,id);
    if(x&&['box','stock','item'].includes(k))C.qr(H.uuid(k,x),text(x.code,x.n),'這張標籤只含本機識別碼。下載後可自行列印並貼在收納箱或物品上。','BLUU-'+k+'-'+id)
 };
 function lookup(code){
    const found=H.resolve(String(code||'').trim());
    if(!found.length)return toast('這個編號沒有連結本機紀錄。');
    if(found.length===1){const {k,x}=found[0];return view(k,x.id)}
    Sheet.open({title:'這個編號有幾筆結果',protected:true,body:()=>h`${found.map(({k,x})=>entry(k,x))}`})
 }
 ACTS.hmLocate=ACTS.hmReader=()=>K.form('讀取物品標籤',()=>h`
    ${row(btn('hmScan','掃描 QR 標籤','s sm','scan'),btn('hmScan:bar','掃描商品條碼','s sm','scan'),window.NDEFReader?btn('hmNfc','感應 NFC','s sm','hmTag'):'')}
    ${input('code','或輸入箱號、自訂編號或條碼','','text',{maxlength:112,req:true})}
    ${quiet('每件物品、用品與收納箱都可以建立 QR 標籤。只查詢這台裝置的資料。'+(window.NDEFReader?'':'這個瀏覽器不支援 Web NFC。'),'lock')}`,v=>{
      const s=K.ensure(v.code,'請填寫編號。');if(!H.resolve(s).length)throw Error('找不到本機紀錄，請確認編號。');
      Sheet.close();lookup(s)
 },{protected:true,button:'查找物品',icon:'search'});
 ACTS.hmScan=k=>C.scan(code=>lookup(code),{barcode:k==='bar',label:k==='bar'?'掃描條碼':'掃描收納標籤',test:s=>H.resolve(s).length>0});
 ACTS.hmNfc=(k,id)=>{
    const write=['item','box','stock'].includes(k),item=write&&get(k,id);
    if(!window.NDEFReader)return toast('這個瀏覽器不支援 NFC。');
    if(write&&!item)return;
    const ctrl=new AbortController(),{signal}=ctrl;
    const dlg={title:write?'寫入 NFC 標籤':'讀取 NFC 標籤',protected:true,
      body:()=>h`${item?detailTop(k,item):''}${quiet(write?'請靠近一張空白、可寫入的標籤。只寫入物品編號，不覆寫已有資料的標籤。':'靠近貼有布嚕標籤的物品，讀取後會停止感應。','hmTag')}
        <p role="status" id="hmNfcMsg"></p>`,
      foot:()=>btn('hmNfcStart',write?'確認寫入空白標籤':'開始感應','wide','hmTag'),
      async run(){
       if(dlg.busy)return;
       const msg=n=>{if(!signal.aborted&&Sheet.top()===dlg)$('#hmNfcMsg').textContent=n};
       dlg.busy=true;msg('把裝置靠近標籤…');
       try{
        const reader=new NDEFReader();dlg.reader=reader;
        if(write){
          await reader.write({records:[{recordType:'text',data:H.uuid(k,item)}]},{overwrite:false,signal});
          if(!signal.aborted&&Sheet.top()===dlg){Sheet.close();toast('已寫入本機識別碼。')}
        }else{
          reader.onreadingerror=()=>msg('無法讀取，請再靠近一點。');
          reader.onreading=({message})=>{
            if(signal.aborted||Sheet.top()!==dlg)return;
            for(const r of message.records){
             if(r.recordType!=='text'||(r.data?.byteLength||0)>128)continue;
             const raw=new TextDecoder().decode(r.data);
             if(!/^BLUU#/.test(raw)||!H.resolve(raw).length)continue;
             Sheet.close();lookup(raw);return
            }
            msg('標籤沒有連結這台裝置的資料。')
          };
          await reader.scan({signal})
        }
       }catch{dlg.busy=false;msg('無法使用這張標籤。請檢查權限、NFC 支援及標籤內容。')}
      },
      onClose(){ctrl.abort();document.removeEventListener('visibilitychange',hidden)}
    };
    const hidden=()=>{if(document.hidden&&Sheet.top()===dlg)Sheet.close()};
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
     ${quiet('只新增表單所列內容，不附上居家位置、個人備註或照片。打包和回程須另外確認。','lock')}`,v=>{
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
