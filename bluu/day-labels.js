'use strict';
// Both NFC and QR carry the same random local pointer. The reader can
// navigate to a live record, never run an action from the scanned string.
const BluuLabel=window.BluuLabel=(()=>{
 const A=BluuApps,D=BluuDay,H=BluuHome,U=BluuHomeUI,K=BluuKit,S=BluuSpace;
 const table='lifeLabel',pattern=/^BLUU#local\/([a-f0-9]{32})$/;
 const code=x=>'BLUU#local/'+x.id;
 const valid=x=>typeof x?.id==='string'&&/^[a-f0-9]{32}$/.test(x.id)&&Object.keys(x).length===3&&
   typeof x.target==='string'&&(x.kind==='plant'?BluuTravel.validId(x.target):
     x.kind==='room'&&x.target!==''&&D.text(x.target,200)===x.target);
 const active=()=>!S.privateView()&&!document.hidden&&!window.BluuShell?.covered;
 const permit=k=>active()&&A.allowed('lifeTags')&&(k==='plant'?A.allowed('plants'):k==='room'&&A.allowed('storageRoom')&&A.allowed('storage'));
 const target=(k,t)=>{
    if(!permit(k)||typeof t!=='string'||!t)return '';
    if(k==='room')return H.rooms(t).room===t?t:'';
    const item=D.get(t);return item?.kind==='plants'?item.n:''
 };
 const usable=x=>valid(x)&&!!target(x.kind,x.target);
 const find=(k,t)=>DB.all(table).find(x=>valid(x)&&x.kind===k&&x.target===t);
 const get=id=>{
    const x=DB.get(table,id);
    return x&&x.id===id&&usable(x)?x:null
 };
 const read=s=>{
    const id=typeof s==='string'&&pattern.exec(s)?.[1];return id&&get(id)
 };
 const label=x=>target(x.kind,x.target);
 const open=x=>{
    if(!x||DB.outdated()||get(x.id)!==x)return toast('請重新確認標籤');
    Sheet.closeAll(true);
    if(x.kind==='plant')return ACTS.dyView(x.target);
    Object.assign(U.scope('room'),{room:x.target,where:'',q:'',area:'',box:'',page:0,focus:'',furniture:'',inside:16});
    UI.go('storage','room')
 };
 function ensure(o){
    if(!o?.labelPanel||DB.outdated()||!target(o.k,o.t))return;
    const prior=find(o.k,o.t);
    if(prior===o.prior&&prior)return prior;
    if(prior!==o.prior)return;
    const id=Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('');
    const x={id,kind:o.k,target:o.t};
    if(!usable(x)||DB.m[table+'/'+id]||!DB.commit([[table+'/'+id,x]]))return;
    o.prior=x;Sheet.refresh();return x
 }
 function panel(k,t){
    if(!target(k,t))return toast('請先選擇房間或植物');
    const o={title:k==='plant'?'植物標籤':'房間標籤',protected:true,labelPanel:true,k,t,prior:find(k,t),body:()=>{
       const n=target(k,t);
       return n?h`<div class="leLabel">
        ${img(k==='plant'?'dy_plant':'dy_lodge')}<h3>${n}</h3>
        ${K.quiet('只寫入隨機編號','lock')}
        ${K.quiet('掃描開啟資料，不會新增紀錄')}
       </div>
       ${jump('leTagMake:qr','scan','QR 標籤','預覽或下載列印')}
       ${window.NDEFReader?jump('leTagMake:nfc','hmTag','寫入 NFC','下步確認空白標籤'):''}
       ${o.prior?jump('leTagOff:'+o.prior.id,'trash','停用這組標籤'):''}`:K.quiet('已隱藏或找不到紀錄')
    }};Sheet.open(o)
 }
 ACTS.leTagRoom=()=>{if(UI.tab==='storage'&&UI.sub==='room')panel('room',U.summary('room').room)};
 ACTS.leTagPlant=id=>panel('plant',id);
 ACTS.leTagMake=method=>{
    if(!['qr','nfc'].includes(method))return;
    const x=ensure(Sheet.top());if(!x)return toast('請核對資料與本機空間');
    if(method==='nfc')return ACTS.hmNfc('local',x.id);
    BluuCodes.qr(code(x),label(x),'只含隨機編號，請用布嚕掃描','BLUU-tag')
 };
 ACTS.leTagView=id=>{const x=get(id);if(x)panel(x.kind,x.target)};
 ACTS.leTagOff=id=>{
    const x=DB.get(table,id);
    if(!valid(x)||!permit(x.kind))return;
    ask2('停用這組標籤？','原有 QR 和 NFC 將無法開啟','停用',()=>{
       if(!permit(x.kind)||DB.get(table,id)!==x||DB.outdated())return toast('請重新核對標籤');
       if(!DB.commit([[table+'/'+id,null]]))return toast('停用失敗，請再試一次');
       if(Sheet.top()?.labelPanel)Sheet.close();
       if(Sheet.top()?.labelList||Sheet.top()?.tagMenu)Sheet.refresh();
       toast('標籤已停用')
    })
 };
 ACTS.leTagList=()=>{
   const o={title:'植物與房間標籤',protected:true,labelList:true,limit:20,body:()=>{
     const list=active()?DB.all(table).filter(x=>valid(x)&&permit(x.kind)):[];
     return h`${list.length?list.slice(0,o.limit).map(x=>{
        const n=label(x),type=x.kind==='plant'?'植物':'房間';
        return n?jump('leTagView:'+x.id,type==='植物'?'leaf':'hmRoom',n,type+' · '+x.id.slice(-6))
                :jump('leTagOff:'+x.id,'trash','停用失效標籤',type+' · '+x.id.slice(-6))
      }):K.quiet('選擇一盆植物或房間來製作標籤')}
      ${list.length>o.limit?btn('leTagMore','查看更多','sm wide s','down'):''}
      ${K.row(permit('plant')?btn('go:days:plants','我的植物','s sm','leaf'):'',
               permit('room')?btn('go:storage:room','房間地圖','s sm','hmRoom'):'')}`
   }};
   Sheet.open(o)
 };
 ACTS.leTagMore=()=>{const o=Sheet.top();if(o?.labelList){o.limit+=20;Sheet.refresh()}};
 return {permit,valid,get,code,read,label,open}
})();
