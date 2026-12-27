'use strict';
const studioBlob=()=>{
 const source=W.photo().split(',')[1],bytes=atob(source),data=new Uint8Array(bytes.length);
 for(let i=0;i<bytes.length;i++)data[i]=bytes.charCodeAt(i);
 return new Blob([data],{type:'image/png'})
};
Object.assign(Album,{
 memories(){
  const album=DB.all('souvenir').sort((a,b)=>b.at-a.at),events=this.recent().filter(x=>this.at(x)&&['event','travel','festival','memory'].includes(x.cat));
  return h`<div class="albumWrap albumOpen">
   ${this.heading('小屋相簿','LITTLE MEMORIES','go:collection','圖鑑')}
   <div class="photoHead"><span>${album.length} 張照片</span>${btn('go:collection:closet','前往攝影棚','sm','camera')}</div>
   ${album.length?h`<div class="memoryGrid">${album.map((p,i)=>h`<button data-a="openMemory:${p.id}" style="--lean:${[-1.5,1,.4][i%3]}deg">
    ${pimg(p.ph,p.title)}<b>${p.title}</b><span>${albumStamp(p.at)}</span></button>`)}</div>`:
   h`<div class="bookEmpty firstPhoto">${toyImg('move_trip_camera')}<h2>第一張合照</h2><p>選一套喜歡的衣服，按下相機，<br>就能把布嚕留在今天。</p>${btn('bookView:friend','和芝芝合照','s','camera')}</div>`}
   <div class="memoryEvents">${shelfTitle('小小回憶','books:memory','回憶圖鑑')}
   ${events.length?h`<div class="memoryGrid">${events.map(e=>h`<button data-a="bookView:${e.id}">${toyImg(e.art)}<b>${e.name}</b><span>${albumStamp(this.at(e))}</span></button>`)}</div>`:h`<div class="bookLatest">${['move_trip_letter','move_toy_rail','move_w_cake'].map(id=>this.card(BluuBook.byId.get(id),true))}</div>`}</div>
  </div>`
 },
 async removePhoto(table,id){
  const old=DB.get(table,id);if(!old)return;
  const m=DB.m[table+'/'+id];DB.del(table,id);DB.saveNow();
  if(DB.full){DB.m[table+'/'+id]=m;return toast('未能刪除，請再試一次')}
  Sheet.closeAll();if(old.ph)await Photo.del(old.ph);
  toast('已刪除');UI.render()
 },
 async shareBlob(blob,title){
   if(!blob)return toast('找不到照片');
   const name='BLUU-'+today()+(blob.type==='image/jpeg'?'.jpg':'.png');
   try{
    if(navigator.share&&typeof File!=='undefined'){
      const data={title,files:[new File([blob],name,{type:blob.type})]};
      if(navigator.canShare?.(data)){await navigator.share(data);return}
    }
   }catch(error){if(error.name==='AbortError')return}
   toast('這台裝置沒有分享選單，改為下載照片');
   await Saver.save(name,blob)
 },
 async capture(share=false,subject=''){
  if(!Stage.ok){toast(Life.noGL?'拍照需要支援 WebGL 2 的裝置':'布嚕還在準備中');return}
  const studio=this.wantsStage()&&BluuStudio.active,paused=BluuStudio.paused;
  if(studio){BluuStudio.paused=true;this.sync()}
  const base=subject||(window.BluuCooking?.active?'布嚕的'+BluuCooking.d.title:studio?this.displayItem.name:'布嚕的小屋');
  let blob;
  try{blob=studioBlob()}catch{if(studio){BluuStudio.paused=paused;this.sync()}toast('這個場景無法擷取');return}
  Snd.play('pop');
  if(share){
   await this.shareBlob(blob,base);if(studio&&this.live){BluuStudio.paused=paused;this.sync()}return
  }
  const photo={blob,source:blob,url:URL.createObjectURL(blob),title:base,frame:'plain',wear:cleanLook(window.BluuModes?.outfit(W.outfit)||W.outfit),stamp:Date.now(),item:studio&&UI.sub==='view'?this.view.id:'',ver:0};
  Sheet.open({title:'定格相片',photo,
    body:()=>h`<form id="newKeepsake" data-s="saveMemory">
     <img class="capturePic" alt="布嚕的定格相片" src="${photo.url}">
     <div class="shelfRail frameLine">${[['plain','原圖'],['paw','爪印相紙'],['star','星空邊框'],['mint','森林明信片']].map(([k,n])=>shelfTab('photoFrame:'+k,n,k===photo.frame))}</div>
     <input class="in" aria-label="相片名稱" maxlength="32" name="title" value="${photo.title}" required>
     <textarea class="in" aria-label="回憶手記" name="caption" maxlength="320" placeholder="記下今天的小故事…" rows="2"></textarea>
     <div class="bookPair">${btn('savePng','下載照片','s','photo')}${btn('shareMemo','分享照片','s','share')}</div>
    </form>`,foot:()=>h`<button class="btn" type="submit" form="newKeepsake">${ic('album')}存入回憶</button>`,
    onClose:()=>{photo.closed=true;URL.revokeObjectURL(photo.url);if(studio&&this.live){BluuStudio.paused=paused;this.sync()}}
  })
 },
 async frame(k){
  const p=Sheet.top()?.photo;if(!p||p.saving)return;const id=++p.ver;
  p.pending=true;
  try{
   let blob=p.source;
   if(k!=='plain'){
    const tmp=URL.createObjectURL(p.source);
    const im=await loadImg(tmp).finally(()=>URL.revokeObjectURL(tmp));
    const c=document.createElement('canvas'),g=c.getContext('2d'),m=Math.min(im.width,im.height),border=Math.max(15,m*.04);
    c.width=im.width+border*2;c.height=im.height+border*4.3;
    g.fillStyle=({paw:'#fffaed',star:'#343d75',mint:'#d6eddd'})[k];g.fillRect(0,0,c.width,c.height);
    g.save();g.beginPath();g.roundRect(border,border,im.width,im.height,border*.39);g.clip();g.drawImage(im,border,border);g.restore();
    const y=c.height-border*1.55;
    g.fillStyle=k==='star'?'#fff0ab':'#516882';g.font='bold '+border*1.45+'px "Huninn UI",sans-serif';g.textBaseline='middle';
    g.fillText('bluu.',border*1.12,y);
    g.textAlign='right';g.font=border*.92+'px sans-serif';g.fillText(albumStamp(p.stamp),c.width-border,y);
    for(const dx of [-1,0,1]){
      g.save();g.translate(c.width*.46+dx*border*1.6,y);g.scale(border,border);g.rotate(dx*.23);
      g.fillStyle=({paw:'#92b9df',star:'#f6d98c',mint:'#6aa98e'})[k];
      if(k==='paw'){
        for(const [x,y,r] of [[0,.16,.32],[-.35,-.17,.142],[0,-.35,.158],[.35,-.17,.142]]){
          g.beginPath();g.arc(x,y,r,0,Math.PI*2);g.fill()
        }
      }else if(k==='star'){
        g.beginPath();
        for(let i=0;i<10;i++){const a=i*Math.PI/5,r=i%2?.24:.53;g.lineTo(r*Math.sin(a),-r*Math.cos(a))}
        g.closePath();g.fill()
      }else{
        g.beginPath();g.ellipse(.06,0,.25,.52,.64,0,Math.PI*2);g.fill()
      }
      g.restore()
    }
    blob=await new Promise(r=>c.toBlob(r,'image/png'));if(!blob)throw Error()
   }
   if(id!==p.ver||p.closed)return;
   URL.revokeObjectURL(p.url);p.blob=blob;p.frame=k;p.url=URL.createObjectURL(blob);
   $('.capturePic').src=p.url;
   for(const el of $$('.frameLine >button'))el.setAttribute('aria-pressed',String(el.dataset.a==='photoFrame:'+k))
  }catch{toast('無法套用這個相框')}finally{if(id===p.ver)p.pending=false}
 },
 async saveArt(table,record,blob){
  let ph='';
  try{
   if(blob)ph=await Photo.add(blob);
   const id=uid(table==='costume'?'c':'s');
   if(Health.save(table,id,{...record,ph})){return id}
   if(ph)await Photo.del(ph);
  }catch{toast('照片未能存入本機，請檢查可用空間')}
  return null
 }
});
ACTS.bookShot=()=>Album.capture();
ACTS.bookShare=()=>Album.capture(true);
ACTS.photoFrame=k=>Album.frame(k);
ACTS.saveMemory=async v=>{
 const p=Sheet.top()?.photo;if(!p||p.saving||p.pending)return;
 if(!v.title.trim()){toast('請輸入相片名稱');return}
 p.saving=true;
 const id=await Album.saveArt('souvenir',{title:v.title.trim(),at:p.stamp,caption:v.caption.trim(),frame:p.frame,item:p.item,wear:p.wear},p.blob);
 if(!id){p.saving=false;return}
 if(Sheet.top()?.photo===p)Sheet.close();
 Album.earn('diary','第一次拍照');Album.earn('cloudFrame','攝影棚留影');
 if(p.frame!=='plain')Album.earn('board','相片裝飾');
 if(p.item==='friend'){Album.earn('friend','雙人合照');Album.earn('chizhi','雙人合照')}
 toast('照片已存入回憶',['看相簿',()=>UI.go('collection','memory')])
};
ACTS.openMemory=async id=>{
 const rec=DB.get('souvenir',id);if(!rec)return;
 const url=await Photo.load(rec.ph);if(!url){toast('找不到這張照片');return}
 let blob;try{blob=await (await fetch(url)).blob()}catch{}
 const p={url,title:rec.title,blob};
 Sheet.open({title:rec.title,photo:p,body:()=>h`<img class="capturePic" src="${url}" alt="${rec.title}">
  <p class="bookDesc">${albumStamp(rec.at)}</p><p class="memoCaption">${rec.caption}</p>
  <div class="bookPair">${btn('savePng','下載照片','s','photo')}${btn('shareMemo','分享照片','s','share')}</div>
  ${rec.wear?jump('memoLook:'+id,'shirt','試穿當時的搭配'):''}${rec.item?jump('bookView:'+rec.item,'album','查看當時的收藏'):''}`,
  foot:()=>btn('delMemory:'+id,'刪除相片','danger','trash')})
};
ACTS.memoLook=id=>{const rec=DB.get('souvenir',id);if(rec){Album.welcomeWear=cleanLook(rec.wear);UI.go('collection','closet')}};
ACTS.savePng=async()=>{const p=Sheet.top().photo;if(p.pending)return;if(!p.blob)return toast('找不到這張照片');await Saver.save('BLUU-'+today()+(p.blob.type==='image/jpeg'?'.jpg':'.png'),p.blob)};
ACTS.shareMemo=()=>{const p=Sheet.top().photo;if(!p.pending)Album.shareBlob(p.blob,p.title)};
ACTS.delMemory=id=>ask2('刪除這張相片？','刪除後無法復原，已收藏的物件不受影響。','刪除',()=>Album.removePhoto('souvenir',id));
ACTS.bookSaveLook=()=>{
 const wear=cleanLook(Album.edited);
 const m=Album.matched(wear),name=BluuBook.byId.get(m)?.name||'我的布嚕';
 const worn=Album.garment;
 if(worn){Album.garment=false;Album.exhibit(true)}
 const blob=Stage.ok?studioBlob():null;
 if(worn){Album.garment=true;Album.exhibit(true)}
 Sheet.open({title:'儲存搭配',wear,blob,body:()=>h`<form id="fittingName" data-s="saveLook">
  <label class="lab">搭配名稱<input class="in" name="name" required maxlength="32" value="${name}"></label>
  <p class="bookDesc">${Object.keys(BluuBook.parts).map(k=>bookEntry(wear,k)).filter(Boolean).join(' · ')||'原味布嚕'}</p></form>`,
  foot:()=>h`<button class="btn" form="fittingName" type="submit">存到我的搭配</button>`})
};
ACTS.saveLook=async v=>{
 const s=Sheet.top();if(!s||s.saving||!v.name.trim())return;
 s.saving=true;
 const record={name:v.name.trim(),wear:s.wear,at:Date.now()};
 let id=await Album.saveArt('costume',record,s.blob);
 if(!id&&s.blob)id=await Album.saveArt('costume',record,null);
 if(id){if(Sheet.top()===s)Sheet.close();Album.includeParts(s.wear,'自訂搭配');Album.topic='saved';UI.render();toast('已加入我的搭配')}
 else s.saving=false
};
ACTS.delLook=id=>ask2('刪除搭配？','已收藏的衣服與配件仍會保留。','刪除',()=>Album.removePhoto('costume',id));
