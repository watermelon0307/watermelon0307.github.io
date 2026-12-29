'use strict';
const studioBlob=()=>Photo.rasterFile(SecureStore.bytes(W.photo().split(',')[1]),'image/png');
// The scene shutter reads our own WebGL canvas. No camera, EXIF or location.
// Keep the regular canvas small. Only the one paused frame gets extra pixels.
let brShooting=false;
// Static mode uses the original room from a pre-rendered camera. Read
// exactly the frame shown by CSS. No user album or device camera is read.
async function brPicture(){
 const house=UI.tab==='house'&&!UI.sub,visit=UI.visit,when=Date.now();
 const button=house?$('#hud [data-a=hphoto]'):$('.brShot');
 const eligible=()=>UI.visit===visit&&!Sheet.top()&&!BluuSpace.privateView()&&BluuApps.allowed('mem')&&
   button?.isConnected&&button.getClientRects().length&&!document.hidden&&!window.BluuShell?.covered;
 if(brShooting||!eligible()||!house&&UI.tab!=='home')return;
 const source=getComputedStyle($('#wait'),house?'::before':null).backgroundImage;
 const url=source.match(/^url\(["']?(.*?)["']?\)$/)?.[1];
 if(!url||!(url.startsWith('data:image/webp;base64,')||
    /\/img\/home-(?:(?:portrait|wide)-)?(?:day|night)\.webp$/.test(url)&&new URL(url,location.href).origin===location.origin))
    return toast('小屋圖片載入中');
 brShooting=true;button.setAttribute('aria-busy','true');
 try{
   const image=await loadImg(url);
   if(!eligible())return;
   const c=document.createElement('canvas');
   c.width=image.naturalWidth;c.height=image.naturalHeight;
   c.getContext('2d').drawImage(image,0,0);
   const blob=await Photo.canvas(c);
   if(!blob?.size)throw Error('print');
   if(eligible())await Album.capture(false,'布嚕的小屋',{blob,wear:cleanLook({}),when})
 }catch{if(eligible())toast('小屋照片載入失敗')}
 finally{brShooting=false;button.removeAttribute('aria-busy')}
}
ACTS.brShot=async()=>{
 if(Life.noGL||document.body.classList.contains('roomStill'))return brPicture();
 if(brShooting||UI.tab!=='home'||!Stage.ok||!Stage.painted||Sheet.top()||BluuSpace.privateView()||!BluuApps.allowed('mem'))return;
 const visit=UI.visit,button=$('.brShot'),canvas=W.canvas,when=Date.now(),{width:w,height:h}=canvas;
 if(!button||w<2||h<2||!button.getClientRects().length)return;
 const max=G.software?720:1152;
 const ratio=Math.min(2.25,max/Math.max(w,h));
 const temp=ratio>1.08&&!DB.pref('low',false)&&!W.lowP;
 const previous=W.ddt;
 const wear=cleanLook(window.BluuModes?.outfit(W.outfit)||W.outfit);
 const valid=()=>UI.visit===visit&&Stage.ok&&!Sheet.top()&&button.isConnected&&
    !BluuSpace.privateView()&&BluuApps.allowed('mem');
 brShooting=true;button.setAttribute('aria-busy','true');
 try{
   let ready;
   try{
     if(temp)W.resize(Math.round(w*ratio),Math.round(h*ratio),1);
     W.ddt=0;W.draw();
     ready=Photo.canvas(canvas)
   }finally{
     try{if(temp&&Stage.ok){
       W.resize(w,h,1);W.ddt=0;W.draw()
     }}finally{W.ddt=previous}
   }
   const blob=await ready;
   if(!valid())return;
   if(!blob||!blob.size)throw Error('snapshot');
   await Album.capture(false,'布嚕的小屋',{blob,wear,when})
 }catch{if(valid())toast('拍照失敗，請再試一次')}
 finally{brShooting=false;button.removeAttribute('aria-busy')}
};
// Airmail edging and the cancellation are drawn in the same coordinate
// system at all output sizes. The picture itself is never stretched.
function brPostcard(c,g,im,date){
 const {width:w,height:h}=im,b=Math.max(9,Math.round(Math.min(w,h)*.064));
 c.width=w+b*3;c.height=h+b*5;
 const W=c.width,H=c.height;
 g.fillStyle='#fff9ec';g.fillRect(0,0,W,H);
 g.save();
 g.beginPath();g.rect(0,0,W,H);g.rect(.3*b,.3*b,W-.6*b,H-.6*b);g.clip('evenodd');
 g.lineWidth=.66*b;
 for(let i=-Math.ceil(H/(b*1.13));i<W/(b*1.13)+1;i++){
   const x=i*b*1.13;
   g.strokeStyle=i%2?'#7ba5cf':'#e89685';
   g.beginPath();g.moveTo(x,0);g.lineTo(x+H,H);g.stroke()
 }
 g.restore();g.drawImage(im,Math.round(1.5*b),Math.round(1.35*b));
 const y=h+2.97*b;
 g.textAlign='left';g.textBaseline='middle';g.fillStyle='#356693';
 g.font='900 '+b*1.42+'px "Huninn UI","Chiron GoRound TC",sans-serif';
 g.fillText('bluu.',1.45*b,y,Math.min(4*b,W*.23));
 const side=w>h*1.26;
 if(date){
   g.fillStyle='#617b94';g.font='600 '+b*.82+'px sans-serif';
   g.textAlign='right';
   g.fillText(date,W-1.5*b,y,Math.min(W*.305,6.3*b))
 }
 const a=date?W*.453:W-b*3.5;
 g.save();g.translate(a,y);g.scale(b,b);g.rotate(-.16);
 g.strokeStyle='#749bc2';g.lineWidth=.074;
 g.beginPath();g.arc(0,0,1.15,0,Math.PI*2);g.stroke();
 g.fillStyle=g.strokeStyle;
 for(const [x,v,r] of [[0,.2,.46],[-.56,-.22,.202],[0,-.53,.217],[.56,-.22,.202]]){
   g.beginPath();g.arc(x,v,r,0,Math.PI*2);g.fill()
 }
 if(side||!date)for(const v of [-.36,.01,.38]){
   g.beginPath();g.moveTo(-.91,v);g.bezierCurveTo(-1.67,v+.37,-2.09,v-.41,-2.91,v);g.stroke()
 }
 g.restore()
}


Object.assign(Album,{
 memories(){
  const events=this.recent().filter(x=>this.at(x)&&['event','travel','festival','memory'].includes(x.cat));
  return h`<div class="albumWrap albumOpen">
   ${this.heading('小屋相簿','LITTLE MEMORIES','go:collection','圖鑑')}
   ${brAlbum.page()}
   <div class="memoryEvents">${shelfTitle('小小回憶','books:memory','回憶圖鑑')}
   ${events.length?h`<div class="memoryGrid">${events.map(e=>h`<button data-a="bookView:${e.id}">${toyImg(e.art)}<b>${e.name}</b><span>${albumStamp(this.at(e))}</span></button>`)}</div>`:h`<div class="bookLatest">${['move_trip_letter','move_toy_rail','move_w_cake'].map(id=>this.card(BluuBook.byId.get(id),true))}</div>`}</div>
  </div>`
 },
 async removePhoto(table,id){
  const old=DB.get(table,id);if(!old)return;
  const m=DB.m[table+'/'+id];DB.del(table,id);DB.saveNow();
  if(DB.full){DB.replace(table+'/'+id,m);return toast('未能刪除，請再試一次')}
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
 async capture(share=false,subject='',still=null){
  if(!Stage.ok&&!still?.blob){toast(Life.noGL?'拍照需要支援 WebGL 2 的裝置':'布嚕還在準備中');return}
  const studio=this.wantsStage()&&BluuStudio.active,paused=BluuStudio.paused;
  if(studio){BluuStudio.paused=true;this.sync()}
  const base=subject||(window.BluuCooking?.active?'布嚕的'+BluuCooking.d.title:studio?this.displayItem.name:'布嚕的小屋');
  let blob;
  try{blob=still?.blob||studioBlob()}catch{if(studio){BluuStudio.paused=paused;this.sync()}toast('這個場景無法擷取');return}
  Snd.play('pop');
  if(share){
   await this.shareBlob(blob,base);if(studio&&this.live){BluuStudio.paused=paused;this.sync()}return
  }
  const photo={blob,source:blob,url:Photo.src(blob),title:base,frame:'plain',showDate:true,wear:still?.wear||cleanLook(window.BluuModes?.outfit(W.outfit)||W.outfit),stamp:still?.when||Date.now(),item:studio&&UI.sub==='view'?this.view.id:'',ver:0};
  Sheet.open({title:'定格相片',photo,keepDraft:true,freezeLens:studio,
    capture:()=>{const f=$('#newKeepsake');if(f){photo.title=f.elements.title.value;photo.caption=f.elements.caption.value}},
    after:()=>this.dimensions(photo),
    body:()=>h`<form id="newKeepsake" data-s="saveMemory">
     <div class="brEasel"><img class="capturePic" alt="布嚕的定格相片" src="${photo.url}"></div>
     <div class="brPostTools"><span data-size aria-live="polite">選一款相框</span>${studio&&window.BluuReel?.ready()?h`<button type="button" class="brShoot" data-a="brFilm">${ic('play')}拍成動圖</button>`:''}<label ${photo.frame==='plain'?'hidden':''}><input type="checkbox" data-c="brStamp" ${photo.showDate?'checked':''}>印上日期</label></div>
     <div class="shelfRail frameLine" role="group" aria-label="相框">${[['plain','原圖'],['post','航空信'],['paw','小爪'],['star','星空'],['mint','森林']].map(([k,n])=>shelfTab('photoFrame:'+k,n,k===photo.frame))}</div>
     <input class="in" aria-label="相片名稱" maxlength="32" name="title" value="${photo.title}" required>
     <textarea class="in" aria-label="回憶手記" name="caption" maxlength="320" placeholder="記下今天的小故事…" rows="2">${photo.caption||''}</textarea>
     <div class="bookPair">${btn('savePng','下載照片','s','photo')}${btn('shareMemo','分享照片','s','share')}</div>
    </form>`,foot:()=>h`<button class="btn" type="submit" form="newKeepsake">${ic('album')}存入回憶</button>`,
    onClose:()=>{photo.closed=true;Photo.release(photo.url);if(studio&&this.live){BluuStudio.paused=paused;this.sync()}}
  });
 },
 dimensions(p){
   const img=$('#newKeepsake .capturePic');
   if(!img)return;
   const show=()=>{
     if(p.closed||img.src!==p.url||!img.naturalWidth)return;
     const s=$('#newKeepsake [data-size]');
     if(s)s.textContent=img.naturalWidth+' × '+img.naturalHeight+' px'
   };
   if(img.complete)show();else img.addEventListener('load',show,{once:true})
 },
 async frame(k){
  const p=Sheet.top()?.photo;if(!p?.source||p.saving||!['plain','post','paw','star','mint'].includes(k))return;const id=++p.ver;
  const field=$('#newKeepsake .brPostTools input'),stamp=!!field?.checked;
  p.choice=k;
  p.pending=true;
  try{
   let blob=p.source;
   if(k!=='plain'){
    const tmp=Photo.src(p.source);
    const im=await loadImg(tmp).finally(()=>Photo.release(tmp));
    const c=document.createElement('canvas'),g=c.getContext('2d'),m=Math.min(im.width,im.height),border=Math.max(15,m*.04);
    if(id!==p.ver||p.closed)return;
    const date=stamp?albumStamp(p.stamp):'';
    if(k==='post')brPostcard(c,g,im,date);
    else{
    c.width=im.width+border*2;c.height=im.height+border*4.3;
    g.fillStyle=({paw:'#fffaed',star:'#343d75',mint:'#d6eddd'})[k];g.fillRect(0,0,c.width,c.height);
    g.save();g.beginPath();g.roundRect(border,border,im.width,im.height,border*.39);g.clip();g.drawImage(im,border,border);g.restore();
    const y=c.height-border*1.55;
    g.fillStyle=k==='star'?'#fff0ab':'#516882';g.font='bold '+border*1.45+'px "Huninn UI",sans-serif';g.textBaseline='middle';
    g.fillText('bluu.',border*1.12,y);
    g.textAlign='right';g.font=border*.92+'px sans-serif';g.fillText(date,c.width-border,y,c.width*.34);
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
    }
    blob=await Photo.canvas(c);if(!blob)throw Error()
   }
   if(id!==p.ver||p.closed||Sheet.top()?.photo!==p)return;
   Photo.release(p.url);p.blob=blob;p.frame=k;p.url=Photo.src(blob);
   p.showDate=stamp;
   $('#newKeepsake .capturePic').src=p.url;
   $('#newKeepsake .brPostTools label').hidden=k==='plain';this.dimensions(p);
   for(const el of $$('.frameLine >button'))el.setAttribute('aria-pressed',String(el.dataset.a==='photoFrame:'+k))
  }catch{if(id===p.ver&&!p.closed){if(field)field.checked=p.showDate;toast('無法套用這個相框')}}
  finally{if(id===p.ver){p.pending=false;p.choice=null}}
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
ACTS.brStamp=()=>{const p=Sheet.top()?.photo;if(p?.source)Album.frame(p.choice||p.frame)};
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
// A page of small prints rather than an eager fetch of every photograph.
// Keep filters and cursor on this visit only. Never put the query in storage.
const brAlbum=(()=>{
 const limit=16;
 const canRead=()=>UI.tab==='collection'&&UI.sub==='memory'&&!BluuView.withheld();
 const dates=new WeakMap();
 const day=x=>{
   if(x.journey&&/^\d{4}-\d\d-\d\d$/.test(x.stampDay))return x.stampDay;
   const old=dates.get(x);if(old?.at===x.at&&old)return old.iso;
   const iso=ymd(new Date(x.at));dates.set(x,{at:x.at,iso});return iso
 };
 const monthTitle=k=>k.slice(0,4)+' 年 '+Number(k.slice(5,7))+' 月';
 const where=x=>x.where||({post:'航空信',paw:'小爪',star:'星空',mint:'森林'}[x.frame])||(x.journey?'旅行明信片':x.item?'攝影棚':'小屋');
 const section=[['all','全部'],['house','小屋'],['travel','旅行'],['liked','最愛']];
 const read=()=>{
   const root=$('#brRoll');
   return root?.dataset.visit===String(UI.visit)?{
     q:$('#brQuery')?.value||'',month:$('#brMonth')?.value||'',
     kind:$('[data-a^="brRollKind:"][aria-pressed="true"]',root)?.dataset.a.split(':')[1]||'all',
     i:+root.dataset.page||0
   }:{q:'',month:'',kind:'all',i:0}
 };
 const list=()=>DB.all('souvenir').sort((a,b)=>day(b).localeCompare(day(a))||b.at-a.at);
 function filtered(all,s){
   const words=bookText(s.q.trim()).split(/\s+/).filter(Boolean);
   return all.filter(x=>{
     if(s.kind==='liked'&&!x.liked||s.kind==='house'&&x.journey||s.kind==='travel'&&!x.journey)return false;
     if(s.month&&!day(x).startsWith(s.month))return false;
     if(!words.length)return true;
     const value=bookText([x.title,x.caption,day(x),where(x),x.journey?'旅行':'小屋',x.item&&BluuBook.byId.get(x.item)?.name].join(' '));
     return words.every(w=>value.includes(w))
   })
 }
 const print=(x,i)=>h`<article class="brPrint">
   <button data-a="openMemory:${x.id}" style="--lean:${[-.6,.65,-.85,.45][i%4]}deg" aria-label="查看${x.title}">
    <img data-later data-ph="${x.ph}" alt="" draggable="false" decoding="async">
    <b>${x.title}</b><span>${mdOf(day(x))} ・ ${where(x)}</span>
   </button>
   ${x.liked?h`<i aria-label="我的最愛">${ic('heart')}</i>`:''}</article>`;
 function results(all,s){
   const rows=filtered(all,s),num=rows.length,n=Math.max(1,Math.ceil(num/limit));
   s.i=clamp(s.i,0,n-1);
   const groups=new Map();
   for(const x of rows.slice(s.i*limit,(s.i+1)*limit)){
     const key=day(x).slice(0,7);
     if(!groups.has(key))groups.set(key,[]);
     groups.get(key).push(x)
   }
   return h`<div class="photoHead"><span role="status">${num} 張照片</span>
    ${n>1?h`<div class="brRollStrip">
     <button data-a="brPage:-1" aria-label="上一頁" ${BluuKit.attr('disabled',!s.i)}>${ic('left')}</button>${s.i+1} / ${n}
     <button data-a="brPage:1" aria-label="下一頁" ${BluuKit.attr('disabled',s.i+1===n)}>${ic('right')}</button>
    </div>`:btn('go:collection:closet','前往攝影棚','s sm','camera')}
   </div>
   ${num?Array.from(groups,([k,a])=>h`<section class="brGroup">
     <h2>${monthTitle(k)}</h2>
     <div class="memoryGrid">${a.map(print)}</div>
   </section>`):h`<div class="bookEmpty">${toyImg('camera')}<h2>${s.kind==='liked'&&!s.month&&!s.q?'還沒有最愛':'沒有符合的照片'}</h2>${btn('brRollReset','顯示全部','s sm')}</div>`}
   ${n>1?h`<div class="brRollStrip brEnd">${btn('go:collection:closet','前往攝影棚','s sm','camera')}
     ${s.i+1===n?btn('brPage:0','回第一頁','sm s','up'):btn('brPage:1','下一頁','sm','right')}
   </div>`:''}`
 }
 function page(){
   const all=list();
   if(!all.length)return h`<div class="brFirstPrint">
     <div>${toyImg('move_trip_camera')}</div>
     <h2>第一張合照</h2><p>換好衣服，和布嚕拍張照吧</p>
     <div class="brRollStrip">${btn('go:collection:closet','前往攝影棚','sm','camera')}${btn('bookView:friend','和芝芝合照','s sm')}</div>
   </div>`;
   const s=read(),months=[...new Set(all.map(x=>day(x).slice(0,7)))];
   if(!months.includes(s.month))s.month='';
   const body=results(all,s);
   return h`<div id="brRoll" data-visit="${UI.visit}" data-page="${s.i}">
    <div class="brSorter">
      <form class="bookQuery" data-s="brFind">${ic('search')}
       <input id="brQuery" name="brQuery" type="search" value="${s.q}" data-i="brFilter" aria-label="搜尋照片" maxlength="96" autocomplete="off" enterkeyhint="search" placeholder="相片名稱、地點或手記">
       <button data-a="brEmpty" type="button" aria-label="清空搜尋" ${BluuKit.attr('hidden',!s.q)}>${ic('x')}</button>
      </form>
      <div class="brPick"><div class="shelfRail" role="group" aria-label="相簿分類">
        ${section.map(([k,n])=>shelfTab('brRollKind:'+k,n,s.kind===k))}
      </div><label class="brMonths">${ic('cal')}<span>${s.month?md(s.month):'月份'}</span>
        <select id="brMonth" data-c="brFilter" aria-label="照片月份"><option value="">所有月份</option>
          ${months.map(m=>h`<option value="${m}" ${BluuKit.attr('selected',m===s.month)}>${monthTitle(m)}</option>`)}
        </select>
      </label></div>
    </div>
    <div id="brPrints">${body}</div>
   </div>`
 }
 const md=m=>String(Number(m.slice(-2)))+' 月';
 function draw(s=read()){
   const box=$('#brRoll');if(!box||!canRead())return;
   const body=results(list(),s);
   $('#brPrints').innerHTML=val(body);box.dataset.page=s.i;
   $('#brQuery').value=s.q;$('#brMonth').value=s.month;
   $('.brMonths span',box).textContent=s.month?md(s.month):'月份';
   $('[data-a=brEmpty]',box).hidden=!s.q;
   for(const b of $$('[data-a^="brRollKind:"]',box))b.setAttribute('aria-pressed',String(b.dataset.a==='brRollKind:'+s.kind));
   fillPhotos();window.BluuBreeze?.after()
 }
 const first=()=>$('.brPrint button')?.focus();
 ACTS.brFind=first;
 ACTS.brEmpty=()=>{draw({...read(),q:'',i:0});$('#brQuery')?.focus()};
 ACTS.brFilter=()=>draw({...read(),i:0});
 ACTS.brRollKind=kind=>draw({...read(),kind,i:0});
 ACTS.brPage=dir=>{
   const s=read();draw({...s,i:+dir?s.i+Number(dir):0});
   $('#brPrints')?.scrollIntoView({block:'start'});first()
 };
 ACTS.brRollReset=()=>{draw({kind:'all',q:'',month:'',i:0});first()};


 // Views keep an ordered list of ids, never copies of notes or URIs
 // for neighbouring pages. A deleted record is skipped on navigation.
 const current=()=>{
   const s=Sheet.top();
   return canRead()&&s?.brAlbum&&s.visit===UI.visit?s:null
 };
 const saved=s=>DB.get('souvenir',s?.id);
 const valid=(s,p)=>current()===s&&p===s.photo&&saved(s)?.ph===p.key;
 const flip=(s,step)=>{
   if(current()!==s)return;
   let i=s.i;
   do{i+=step}while(i>=0&&i<s.ids.length&&!DB.get('souvenir',s.ids[i]));
   if(i>=0&&i<s.ids.length)select(s,i)
 };
 function select(s,i,opening=false){
   const rec=DB.get('souvenir',s.ids[i]);
   if(!rec||!canRead())return;
   s.i=i;s.id=rec.id;s.title=rec.title;s.sc=0;
   s.photo={title:rec.title,key:rec.ph,pending:true};
   if(opening)Sheet.open(s);
   else Sheet.draw(false,Sheet.bookmark())
 }
 async function load(s){
   const p=s.photo;
   if(!p.pending||p.loading||!valid(s,p))return;
   p.loading=true;
   try{
     const url=await Photo.load(p.key);
     if(!url||!valid(s,p))return;
     let blob;
     const inline=/^data:(image\/(?:jpeg|webp|png));base64,/.exec(url);
     if(inline)blob=Photo.rasterFile(SecureStore.bytes(url.slice(inline[0].length)),inline[1]);
     else{
       const r=await fetch(url);
       if(!r.ok||!valid(s,p))return;
       blob=await r.blob()
     }
     if(!blob.size||!valid(s,p))return;
     await loadImg(url);
     if(valid(s,p)){p.blob=blob;p.url=url}
   }catch{}finally{
     p.loading=false;
     if(valid(s,p)){
       p.pending=false;
       const box=$('#brLightbox');
       if(box){
         box.innerHTML=val(frame(s));box.setAttribute('aria-busy','false');
         for(const b of $$('.brSend button'))b.disabled=!p.blob
       }
     }
   }
 }
 const frame=s=>{
   const p=s.photo;
   if(p.pending)return h`<span role="status">正在讀取照片…</span>`;
   return p.url?h`<img class="capturePic" src="${p.url}" alt="${p.title}" draggable="false">`:h`<span>${ic('photo')} 找不到這張照片</span>`
 };
 function gestures(s){
   const box=$('#brLightbox');if(!box)return;
   let down=null;
   box.onpointerdown=e=>{
     if(!e.isPrimary||e.button!==0){down=null;return}
     down={x:e.clientX,y:e.clientY,id:e.pointerId};
     try{box.setPointerCapture(e.pointerId)}catch{}
   };
   box.onpointercancel=box.onlostpointercapture=()=>{down=null};
   box.onpointerup=e=>{
     const a=down;down=null;
     if(!a||e.pointerId!==a.id)return;
     const dx=e.clientX-a.x,dy=e.clientY-a.y;
     if(Math.abs(dx)>Math.max(36,Math.abs(dy)*1.3))flip(s,dx<0?1:-1)
   };
   $('#modal .panel').onkeydown=e=>{
     if(e.defaultPrevented||e.isComposing||e.ctrlKey||e.altKey||e.metaKey||e.shiftKey)return;
     if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
       e.preventDefault();e.stopPropagation();flip(s,e.key==='ArrowLeft'?-1:1)
     }
   }
 }
 ACTS.openMemory=id=>{
   if(!canRead()||Sheet.top())return;
   const ids=filtered(list(),read()).map(x=>x.id),i=ids.indexOf(id);
   if(i<0)return;
   const s={brAlbum:true,ids,visit:UI.visit,
     tools:()=>h`<button class="ico brStar" data-a="brLike" aria-label="我的最愛" aria-pressed="${!!saved(s)?.liked}">${ic('heart')}</button>`,
     body:()=>{
       const rec=saved(s);
       if(!rec||!canRead())return h`<p class="note">找不到這筆回憶</p>`;
       return h`<div class="brGallery">
        <div id="brLightbox" aria-busy="${s.photo.pending}">${frame(s)}</div>
        <div class="brCursor">
          <button data-a="brSlide:-1" aria-label="上一張" ${BluuKit.attr('disabled',!s.i)}>${ic('left')}</button>
          <div aria-live="polite" aria-atomic="true"><b>${day(rec).replaceAll('-',' / ')}</b>
          <span>${where(rec)} ・ ${s.i+1} / ${ids.length}</span></div>
          <button data-a="brSlide:1" aria-label="下一張" ${BluuKit.attr('disabled',s.i+1===ids.length)}>${ic('right')}</button>
        </div>
        <button class="brEditCaption" data-a="brEditMemory" aria-label="編輯名稱和手記">
         <span class="memoCaption">${rec.caption||'寫下這張照片的故事…'}</span>${ic('edit')}
        </button>
        ${rec.wear?jump('memoLook:'+s.id,'shirt','試穿當時的搭配'):''}${rec.item?jump('bookView:'+rec.item,'album','查看當時的收藏'):''}
       </div>`
     },
     after:()=>{
       for(const b of $$('.brSend button'))b.disabled=!s.photo.blob;
       gestures(s);load(s)
     },
     foot:()=>h`<div class="brSend">${btn('savePng','下載照片','s','photo')}${btn('shareMemo','分享照片','','share')}</div>
       ${icoBtn('delMemory:'+s.id,'trash','刪除相片','brErase')}`,
     onClose:()=>{
       if(!canRead()||s.visit!==UI.visit)return;
       const state=read();
       const i=filtered(list(),state).findIndex(x=>x.id===s.id);
       if(i>=0)state.i=Math.floor(i/limit);
       if(state.i!==read().i||s.updated)draw(state);
       const btn=$$('.brPrint button').find(el=>el.dataset.a==='openMemory:'+s.id)||$('.brPrint button')||$('#brQuery');
       if(!btn)return;
       Sheet.from=btn;
       if(s.i!==s.start||s.updated)requestAnimationFrame(()=>{if(btn.isConnected&&!Sheet.top())btn.scrollIntoView({block:'nearest'})})
     },start:i
   };
   select(s,i,true)
 };
 ACTS.brSlide=step=>{const s=current();if(s)flip(s,Number(step))};
 ACTS.brLike=()=>{
   const s=current(),r=s&&saved(s);if(!r)return;
   if(Health.save('souvenir',r.id,{...r,liked:!r.liked})){
     s.updated=true;
     $('.brStar').setAttribute('aria-pressed',String(!r.liked))
   }
 };
 ACTS.brEditMemory=()=>{
   const s=current(),r=s&&saved(s);if(!r)return;
   Sheet.open({title:'編輯回憶',brParent:s,base:r,body:()=>h`<form id="brSaveNote" data-s="brNote">
    <label class="lab">相片名稱<input class="in" required maxlength="32" name="title" value="${r.title}"></label>
    <label class="lab">回憶手記<textarea class="in" name="caption" maxlength="320" rows="5" placeholder="寫下當時的小故事…">${r.caption||''}</textarea></label>
    </form>`,foot:()=>h`<button type="submit" form="brSaveNote" class="btn">儲存</button>`})
 };
 ACTS.brNote=v=>{
   const o=Sheet.top(),s=o?.brParent,r=s&&saved(s);
   if(!r||!canRead()||s.visit!==UI.visit)return;
   if(!v.title.trim())return toast('請輸入相片名稱');
   if(r.ph!==o.base.ph||r.title!==o.base.title||r.caption!==o.base.caption)return toast('內容已變更，請重新開啟');
   const title=v.title.trim(),caption=v.caption.trim();
   if(Health.save('souvenir',r.id,{...r,title,caption})){
     s.updated=true;s.title=s.photo.title=title;
     Sheet.close();toast('已儲存手記')
   }
 };
 return {page}
})();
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
