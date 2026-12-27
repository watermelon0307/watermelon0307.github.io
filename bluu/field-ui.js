'use strict';
/* Collectible ingredient prints. Only names, model studies and public facts
   enter the composition. Never rasterize the page or the user's notes. */
const FieldPrints=(()=>{
 const ink='#243f54',quiet='#516976',lake='#327b83',paper='#f8faf6',cream='#fffdf8';
 const palettes=[
   ['#ddeedc','#34684c','#bfdaa9','#fafdf6'],
   ['#ffe1d8','#994a3b','#ffb4a4','#fff9ef'],
   ['#e2edfc','#356699','#aacdeb','#fff9ed'],
   ['#fff0c9','#875629','#eec284','#fbf9f2'],
   ['#ece2fc','#665192','#c9b7ef','#fdfaff']
 ];
 const style=d=>palettes[d.cat==='水果'?(d.kind==='莓果類'?1:3):Number(d.no)<56?0:(Number(d.no)+1)%5];
 const name=(d,mode)=>mode===0?'圖鑑造型':HarvestCuts.table[d.id][mode===1?'section':'slice'];
 const info=(d,mode)=>mode===0?d.look:HarvestCuts.table[d.id][mode===1?'hint':'cut'];
 const cv=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
 function pen(canvas){
   const ctx=canvas.getContext('2d');
   ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';ctx.textBaseline='alphabetic';
   const rect=(x,y,w,h,r,color)=>{
     const c=ctx;c.fillStyle=color;c.beginPath();
     c.moveTo(x+r,y);c.arcTo(x+w,y,x+w,y+h,r);c.arcTo(x+w,y+h,x,y+h,r);
     c.arcTo(x,y+h,x,y,r);c.arcTo(x,y,x+w,y,r);c.closePath();c.fill()
   };
   const dot=(x,y,r,color)=>{ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fillStyle=color;ctx.fill()};
   const font=(px,bold,latin)=>ctx.font=(bold?700:500)+' '+px+'px '+(latin?'system-ui, "Noto Sans CJK TC", sans-serif':'"Huninn UI", "PingFang TC", "Noto Sans CJK TC", sans-serif');
   const label=(msg,x,y,px,col=ink,bold=true,max=1400,align='left',latin=false)=>{
      font(px,bold,latin);ctx.fillStyle=col;ctx.textAlign=align;
      if(ctx.measureText(msg).width>max)font(Math.floor(px*max/ctx.measureText(msg).width),bold,latin);
      ctx.fillText(msg,x,y,max)
   };
   const note=(msg,x,y,w,maxLines=3,px=34)=>{
     let lines;
     do{
       font(px,false,false);lines=[''];
       for(const ch of String(msg)){
         const j=lines.length-1;
         if(ctx.measureText(lines[j]+ch).width>w&&!/[，、。．！？」）]/.test(ch))lines.push(ch);
         else lines[j]+=ch
       }
       if(lines.length<=maxLines)break;
       px--
     }while(px>=24);
     if(lines.length>maxLines)throw Error('Food note too long');
     lines.forEach((line,i)=>label(line,x,y+i*(px+16),px,quiet,false,w+14))
   };
   const brand=(caption,code,color)=>{
     label('bluu.',77,109,67,lake,true,194,'left',true);
     rect(280,61,3,49,1.4,'#bfd4d1');
     label(caption,312,102,39,color,true,760);
     label(code,canvas.width-77,104,33,color,true,362,'right',true)
   };
   const glint=(x,y,r,color)=>{
     ctx.save();ctx.fillStyle=color;ctx.translate(x,y);ctx.beginPath();ctx.moveTo(0,-r);
     for(let i=0;i<4;i++){ctx.quadraticCurveTo(r*.1,-r*.15,r*.9,0);ctx.rotate(Math.PI/2)}
     ctx.closePath();ctx.fill();ctx.restore()
   };
   const paw=(x,y,r,col)=>{
     ctx.save();ctx.translate(x,y);ctx.rotate(-.187);ctx.scale(r,r);
     ctx.fillStyle=col;ctx.beginPath();ctx.moveTo(-.61,.26);
     ctx.bezierCurveTo(-.49,.071,-.29,-.158,0,-.158);ctx.bezierCurveTo(.29,-.158,.49,.071,.61,.26);
     ctx.bezierCurveTo(.926,.886,.319,.793,0,.694);ctx.bezierCurveTo(-.319,.793,-.926,.886,-.61,.26);ctx.fill();
     for(const i of [-1,1]){dot(i*.76,-.227,.222,col);dot(i*.301,-.656,.27,col)}
     ctx.restore()
   };
   const tile=(im,x,y,n,clip=false)=>{
     ctx.save();
     if(clip)ctx.clip();else{
       ctx.shadowColor='#1d475b20';ctx.shadowBlur=Math.round(n*.038);ctx.shadowOffsetY=n*.031
     }
     ctx.drawImage(im,x,y,n,n);ctx.restore()
   };
   const footer=y=>{
     rect(72,y-48,canvas.width-144,2,1,'#d9e3df');
     paw(104,y+8,23,lake);label('布嚕健康　食材圖鑑',151,y+18,29,lake,true,418);
     label('模型各自縮放，大小請以實物為準。',canvas.width-72,y+18,27,quiet,false,703,'right')
   };
   return {ctx,rect,dot,label,note,brand,glint,paw,tile,footer}
 }
 function single(d,mode,pictures,macro){
    const c=cv(1440,1728),p=pen(c),{ctx,rect,dot,label,note,brand,glint,paw,tile}=p;
    const [wash,deep,accent,base]=style(d);
    const idx=macro?0:mode;
    const upper=ctx.createLinearGradient(0,0,0,1086);
    upper.addColorStop(0,base);upper.addColorStop(1,paper);
    rect(0,0,c.width,c.height,0,upper);
    brand(macro?'細節觀察卡':'食材觀察卡','ING. '+d.no,deep);
    dot(1019,502,351,wash);dot(1325,266,15,accent);glint(753,278,31,'#ffffff');
    glint(1312,677,25,'#ffffff');glint(724,733,23,accent);dot(687,355,9,accent);
    tile(pictures[0],642,130,753);
    rect(944,789,159,58,29,'#ffffffee');
    label(name(d,idx),1023,828,30,deep,true,132,'center');
    label(d.cat+'   /   '+d.kind,83,254,36,deep,true,524);
    label(d.n,74,396,123,ink,true,550);
    label(d.en,82,467,45,quiet,false,548,'left',true);
    for(const [i,code,word] of [[0,'日',d.ja],[1,'韓',d.ko]]){
       const y=551+68*i;
       rect(82,y-41,50,53,15,wash);label(code,107,y-2,30,deep,true,40,'center');
       label(word,153,y,37,ink,false,472,'left',true)
    }
    rect(82,675,72,7,3,accent);
    note(info(d,idx),82,739,532,3,34);
    const order=macro?[0,1]:[0,1,2].filter(i=>i!==idx);
    order.forEach((k,i)=>{
       const x=i?740:66,y=914;
       const point=macro&&BluuLandmarks[d.id][k],title=macro?point[0]:name(d,k);
       const content=macro?point[5]:info(d,k);
       rect(x,y,634,671,50,'#e6eee9');
       rect(x,y-6,634,671,50,'#ffffff');
       if(macro){
         const px=x+317,py=y+273;
         dot(px,py,205,wash);tile(pictures[i+1],px-200,py-200,400,true);
         ctx.beginPath();ctx.arc(px,py,200,0,Math.PI*2);ctx.strokeStyle='#ffffff';ctx.lineWidth=7;ctx.stroke()
       }else tile(pictures[i+1],x+106,y+61,422);
       rect(x+37,y+28,86,53,26,wash);
       label('0'+(i+1),x+80,y+66,28,deep,true,65,'center',true);
       label(title,x+143,y+69,37,ink,true,397);
       note(content,x+44,y+523,543,3,32)
    });
    p.footer(1647);return c
 }
 function compare(rows,pictures){
    const w=1552,h=342+475*rows.length;
    const c=cv(w,h),p=pen(c),{ctx,rect,dot,label,brand,tile}=p;
    rect(0,0,w,h,0,paper);brand('食材對照卡','BLUU   /   '+rows.length+' 樣',lake);
    const xs=[577,947,1317];
    ['圖鑑造型','構造觀察','備料造型'].forEach((s,i)=>{
       rect(xs[i]-109,147,218,59,28,'#dcece7');label(s,xs[i],189,32,'#2a6059',true,204,'center')
    });
    label('食材名稱',95,189,32,quiet);
    rows.forEach((d,i)=>{
       const [wash,deep,accent]=style(d),y=229+475*i;
       rect(53,y,1446,447,44,'#ffffff');rect(53,y,357,447,44,wash);
       label('ING. '+d.no,91,y+68,25,deep,true,217,'left',true);
       label(d.n,87,y+157,61,ink,true,294);label(d.en,91,y+210,33,ink,false,287,'left',true);
       rect(91,y+245,49,6,3,accent);
       label(d.ja,91,y+310,34,quiet,false,282,'left',true);label(d.ko,91,y+368,34,quiet,false,285,'left',true);
       for(let k=0;k<3;k++){
         if(k)rect(xs[k]-188,y+42,2,358,1,'#e8eeec');
         tile(pictures[i*3+k],xs[k]-164,y+17,328);
         label(k===0?d.kind:name(d,k),xs[k],y+396,34,deep,true,305,'center')
       }
    });
    p.footer(h-59);return c
 }
 return {single,compare,name,info}
})();


Object.assign(IC,{
 fieldSave:'<path d="M12 3v12m-5-5 5 5 5-5M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
 fieldShare:'<path d="M12 14V3m-4 4 4-4 4 4M7 10H5a1 1 0 0 0-1 1v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a1 1 0 0 0-1-1h-2"/>',
 fieldCard:'<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 17h8M8 13l4-4m-2 2c-1-3 1-5 6-5 0 5-2 7-6 6"/>'
});
const FieldCards=(()=>{
 const toggle={card:'觀察卡',spot:'特寫卡',cut:'透明圖'};
 const asBlob=canvas=>new Promise((accept,reject)=>canvas.toBlob(blob=>blob?accept(blob):reject(Error('Canvas unavailable')),'image/png'));
 const nextPaint=()=>new Promise(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));
 let session=null;
 function live(s){return s&&s===session&&Sheet.top()===s.sheet}
 function tabs(s){
   return h`<div class="fieldTabs" role="group" aria-label="圖片版型">${Object.entries(toggle).map(([k,v])=>
     h`<button data-a="pressView:${k}" aria-pressed="${String(k===s.kind)}">${v}</button>`)}</div>`
 }
 function body(s){
   const d=s.rows[0],a=s.kind==='cut',one=s.rows.length===1;
   return h`<div class="fieldBook">
     ${one&&!s.part?tabs(s):''}
     ${a&&!s.part?h`<div class="printForms" role="group" aria-label="透明圖造型">${[0,1,2].map(k=>h`<button data-a="pressShape:${k}" aria-pressed="${String(k===s.mode)}">${FieldPrints.name(d,k)}</button>`)}</div>`:''}
     <div class="fieldPreview ${a?'transparent':''}" aria-busy="true">
       <div class="fieldBusy" role="status">${ic('paw')}<span>準備食材模型</span></div>
     </div>
     <p class="fieldNote">${a?'保留觀看角度，自動收進完整輪廓。格紋表示透明背景。':s.kind==='spot'?'放大兩個觀察點，和原來的造型一起看。':!one?'每種食材各有三個 3D 視角。卡片只包含圖鑑資料。':s.angle[0]?'保留觀看角度，搭配另外兩個造型。':'三種立體造型合在一張卡片。'}</p>
   </div>`
 }
 function foot(s){
   return h`<div class="fieldFooter">
    <span class="fieldSize"></span>
    ${navigator.share&&navigator.canShare?icoBtn('pressShare','fieldShare','分享圖片','printShare'):''}
    <button class="btn printSave" data-a="pressSave" disabled>${ic('fieldSave')}儲存 PNG</button>
   </div>`
 }
 function revoke(s){
   if(s.url)URL.revokeObjectURL(s.url);
   s.url='';s.selected=null
 }
 function display(s,res){
   const prev=$('#modal .fieldPreview');if(!prev)return;
   revoke(s);
   s.selected=res;
   s.url=URL.createObjectURL(res.blob);
   const img=document.createElement('img');
   img.src=s.url;img.alt=s.rows.map(d=>d.n).join('、')+(s.rows.length>1?'食材對照卡':toggle[s.kind]);
   prev.replaceChildren(img);prev.setAttribute('aria-busy','false');
   $('#modal .fieldSize').textContent=res.w+' × '+res.h;
   $('#modal .printSave').disabled=false;
   const b=$('#modal .printShare');
   if(b){
     try{b.hidden=!navigator.canShare({files:[file(res)]})}catch{b.hidden=true}
     b.disabled=b.hidden
   }
 }
 const file=res=>new File([res.blob],res.name,{type:'image/png'});
 const jobKey=s=>s.kind+(s.kind==='cut'?'_'+s.mode:'');
 function requests(s){
   const d=s.rows[0];
   const photo=(i,m)=>[s.rows[i].id,m,s.current===m?s.angle[i]:null];
   if(s.rows.length>1)return s.rows.flatMap((_,i)=>[0,1,2].map(k=>photo(i,k)));
   if(s.kind==='cut')return [photo(0,s.mode)];
   if(s.kind==='spot')return [photo(0,0),...BluuLandmarks[d.id].map(r=>[d.id,0,[r[1]*DEG,r[2]*DEG],r])];
   return [s.current,...[0,1,2].filter(k=>k!==s.current)].map(m=>photo(0,m))
 }
 async function render(s){
   if(!live(s))return;
   const job=++s.job,valid=()=>live(s)&&s.job===job,key=jobKey(s);
   const cached=s.cache.get(key);
   if(cached)return display(s,cached);
   const share=$('#modal .printShare');if(share)share.disabled=true;
   revoke(s);
   let booth=null;
   const photos=[];
   try{
     const samples=requests(s),n=samples.length;
     const compact=W.lowP||navigator.deviceMemory&&navigator.deviceMemory<=3;
     const side=n===1?(compact?768:1024):n===3?(compact?548:776):(compact?376:480);
     const text=$('#modal .fieldBusy span');
     for(let i=0;i<n;i++){
       text.textContent='繪製中　'+(i+1)+' / '+n;
       await nextPaint();
       if(!valid())return;
       if(!booth){booth=new FieldCamera.Booth(side);s.active=booth}
       photos.push(s.part?booth.portion(s.part,s.angle[0]||FieldCamera.canonical(s.rows[0].id,2)):booth.picture(...samples[i]))
     }
     booth.release();booth=null;s.active=null;
     if(document.fonts)await document.fonts.ready;
     if(!valid())return;
     const out=n===1?photos[0]:n===3?FieldPrints.single(s.rows[0],s.current,photos,s.kind==='spot'):FieldPrints.compare(s.rows,photos);
     const w=out.width,h=out.height;
     const blob=await asBlob(out);
     if(out!==photos[0])out.width=out.height=0;
     if(!valid())return;
     const type=s.part?'piece_'+s.part.number:s.rows.length>1?'compare':key;
     const name='BLUU-'+s.rows.map(d=>d.id).join('-')+'-'+type+'.png';
     const res={blob,w,h,name};
     s.cache.set(key,res);display(s,res)
   }catch(error){
     if(!valid())return;
     const p=$('#modal .fieldPreview');p.setAttribute('aria-busy','false');
     p.innerHTML=val(h`<div class="fieldBusy">這次沒能製作圖片。${btn('pressRetry','重試','s sm','turntable')}</div>`)
   }finally{
     if(booth)booth.release();
     if(s.active===booth)s.active=null;
     for(const c of photos)c.width=c.height=0
   }
 }
 function stop(s){
   ++s.job;s.active?.release();s.active=null;revoke(s)
 }
 function open(){
   const owner=BluuShowcase.live;
   if(!Stage.ok||![Market,BluuCompare].includes(owner))return toast('觀看立體食材時可以製作圖片');
   const single=owner===Market,rows=single?[Market.food]:owner.data;
   const current=single?(Market.detailPhoto?0:Market.study):owner.still?0:owner.mode;
   const part=window.PrepStudy?.exported;
   const s=session={owner,rows,current,mode:current,spin:owner.spin,job:0,cache:new Map(),part,
       kind:part?'cut':single&&Market.enlarged&&!current&&FoodLens.selection!==-1&&!FoodLens.siteMode?'spot':'card',
       angle:rows.map((_,i)=>FieldCamera.visible(owner,i))};
   owner.drag();
   const close=()=>{
     stop(s);s.cache.clear();
     if(s===session)session=null;
     if(s.spin&&s.owner===BluuShowcase.live){
       if(single)s.owner.setSpin(true);
       else{s.owner.spin=true;s.owner.controls()}
     }
   };
   s.sheet={title:part?rows[0].n+' · 第 '+part.number+' 件':single?rows[0].n+'觀察卡':'食材對照卡',body:()=>body(s),foot:()=>foot(s),after:()=>render(s),onClose:close};
   Sheet.open(s.sheet)
 }
 const change=(kind,mode,force=false)=>{
   const s=session;
   if(!live(s)||!Object.hasOwn(toggle,kind)||![0,1,2].includes(mode))return;
   if(!force&&s.kind===kind&&s.mode===mode)return;
   stop(s);s.kind=kind;s.mode=mode;Sheet.refresh()
 };
 ACTS.pressView=k=>change(k,session?.mode);
 ACTS.pressShape=k=>change('cut',+k);
 ACTS.pressRetry=()=>change(session?.kind,session?.mode,true);
 ACTS.foodPrint=open;
 ACTS.pressSave=async()=>{
   const s=session;if(!live(s)||!s.selected)return;
   const {name,blob}=s.selected;
   try{if(await Saver.save(name,blob)<0)toast('可長按圖片，選擇儲存')}
   catch{toast('可長按圖片，選擇儲存')}
 };
 ACTS.pressShare=async()=>{
   const s=session;if(!live(s)||!s.selected)return;
   try{await navigator.share({files:[file(s.selected)]})}
   catch(error){if(error.name!=='AbortError')toast('無法開啟分享，請用「儲存 PNG」')}
 };
 return {open}
})();
