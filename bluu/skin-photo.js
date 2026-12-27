'use strict';
(()=>{
 const B=BluuSkin,D=BluuGoods,H=BluuHome,U=BluuHomeUI,K=BluuKit,C=BluuCare,T=BluuTravel,L=BluuINCI;
 const {input,num,select,area,check,group,row,attr,quiet,tag,empty,link,form}=K;
 const {text,stamp,fmt,event,put,checkDate,values,sort,clean,matches}=H;
 const {tiny,entry,line,details,history,trash,pics,editFoot,attempt}=U;
 const {state,view,route,action,record,get,products,kindOf,designOf,done,reset,choose,focus,dates,fields,allRows,guard,page,actionIcon,guide}=B;
 // Observation previews are local, display-only transforms. No servers,
 // face recognition, image rankings or "before / after" judgments.
 const styles=[['natural','原圖'],['texture','明暗紋理'],['color','色彩分區']];
 const descriptions={
   natural:'顯示日誌裡的相片。盡量挑相同角度、光線與距離的照片來看。',
   texture:'用鄰近像素的明暗差顯示邊緣。陰影、毛髮與相機銳化都會影響紋理。',
   color:'每一格顯示該區域的平均顏色。光線、白平衡與濾鏡會改變結果。'
 };
 const prefs=()=>({ids:['',''],angle:'',style:'natural',scale:1,offsets:[[0,0],[0,0]],sync:true});
 let st=prefs();
 const loaded=new WeakMap();
 function images(){
    return allRows().flatMap(x=>(Array.isArray(x.files)?x.files:[]).flatMap((file,i)=>{
       if(!/^image\/(png|webp|jpeg)$/.test(file?.type)||!/^l:pf[0-9a-f]{24}$/.test(file.id))return [];
       const angle=file.angle||x.angle||'未指定';
       return [{file,angle,d:x.d,t:x.t,n:text(x.d,x.t,angle,x.files.length>1?'附件 '+(i+1):''),r:x.id}]
    }))
 }
 function selectPair(a){
    const list=st.angle?a.filter(x=>x.angle===st.angle):a;
    const old=st.ids.map(id=>list.find(x=>x.file.id===id));
    const left=old[0]||list[0];
    const right=old[1]&&old[1]!==left?old[1]:list.find(x=>x!==left&&x.angle===left?.angle)||list.find(x=>x!==left);
    st.ids=[left?.file.id||'',right?.file.id||''];
    return {list,pair:[left,right]}
 }
 // Return a new image for the display canvas. Source pixels are unchanged.
 function preview(ctx,pic,style){
    const {width:w,height:h}=pic;
    ctx.drawImage(pic,0,0);
    if(style==='natural')return;
    const out=ctx.getImageData(0,0,w,h),pixels=out.data;
    if(style==='texture'){
       const luma=new Float32Array(w*h);
       for(let k=0;k<w*h;k++)luma[k]=.2126*pixels[4*k]+.7152*pixels[4*k+1]+.0722*pixels[4*k+2];
       for(let y=0;y<h;y++)for(let x=0;x<w;x++){
         const t=y*w+x,j=4*t;
         const dx=luma[x<w-1?t+1:t]-luma[x?t-1:t];
         const dy=luma[y<h-1?t+w:t]-luma[y?t-w:t];
         pixels[j]=pixels[j+1]=pixels[j+2]=244-Math.min(208,Math.sqrt(dx*dx+dy*dy)*2.3)
       }
    }else if(style==='color'){
       const size=Math.max(4,Math.ceil(Math.max(w,h)/26));
       for(let y=0;y<h;y+=size)for(let x=0;x<w;x+=size){
          const xx=Math.min(w,x+size),yy=Math.min(h,y+size);
          let r=0,g=0,b=0,n=0;
          for(let i=y;i<yy;i++)for(let l=x;l<xx;l++){
             const j=4*(i*w+l);
             r+=pixels[j];g+=pixels[j+1];b+=pixels[j+2];n++
          }
          for(let i=y;i<yy;i++)for(let l=x;l<xx;l++){
            const j=4*(i*w+l);pixels[j]=r/n;pixels[j+1]=g/n;pixels[j+2]=b/n
          }
       }
    }
    ctx.putImageData(out,0,0)
 }
 const safe=el=>el?.isConnected&&!document.hidden&&UI.tab==='skin'&&UI.sub==='compare'&&!Vault.locked('skin');
 function paint(c){
    const source=loaded.get(c);
    if(!safe(c)||!source)return;
    c.width=source.width;c.height=source.height;preview(c.getContext('2d',{willReadFrequently:true}),source,st.style);
    const note=c.parentElement.querySelector('[role=status]');note.hidden=true;
    c.parentElement.classList.add('skLoaded')
 }
 async function draw(c,x){
    let url,img;
    try{
       const blob=await CareFiles.read(x);
       if(!safe(c))return;
       url=URL.createObjectURL(blob);img=new Image();img.src=url;
       await img.decode();if(!safe(c))return;
       const scale=Math.min(1,1000/Math.max(img.naturalWidth,img.naturalHeight));
       if(!(scale>0))throw Error('dimensions');
       const pic=document.createElement('canvas');
       pic.width=Math.max(1,Math.round(img.naturalWidth*scale));pic.height=Math.max(1,Math.round(img.naturalHeight*scale));
       pic.getContext('2d').drawImage(img,0,0,pic.width,pic.height);
       loaded.set(c,pic);paint(c)
    }catch{if(safe(c))c.parentElement.querySelector('[role=status]').textContent='無法讀取。請核對這台裝置的附件或還原含附件的備份。'}
    finally{if(url)URL.revokeObjectURL(url);if(img)img.removeAttribute('src')}
 }
 function transform(){
    $$('.skFrame canvas').forEach(c=>{
       const box=c.parentElement,off=st.offsets[+c.dataset.side];
       const max=50*(st.scale-1);
       off[0]=clamp(off[0],-max,max);off[1]=clamp(off[1],-max,max);
       c.style.transform=`translate(${off[0]}%,${off[1]}%) scale(${st.scale})`;
       box.classList.toggle('skZoom',st.scale>1)
    });
    const meter=$('#skScale');if(meter)meter.textContent=Math.round(100*st.scale)+'%'
 }
 function pan(i,x,y){
    const off=st.offsets[i];off[0]+=x;off[1]+=y;
    if(st.sync)st.offsets[1-i]=[...off];
    transform()
 }
 function mount(pair){
    $$('.skFrame canvas').forEach(c=>{
       const i=+c.dataset.side,box=c.parentElement,source=pair[i];
       if(!source||!safe(c))return;
       draw(c,source);
       let drag;
       box.onpointerdown=e=>{
          if(st.scale===1||drag||e.button!==0)return;
          box.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:e.clientX,y:e.clientY}
       };
       box.onpointermove=e=>{
          if(!drag||drag.id!==e.pointerId)return;
          pan(i,100*(e.clientX-drag.x)/box.clientWidth,100*(e.clientY-drag.y)/box.clientHeight);
          drag.x=e.clientX;drag.y=e.clientY
       };
       box.onlostpointercapture=box.onpointercancel=box.onpointerup=()=>drag=null;
       box.onkeydown=e=>{
          const d={ArrowUp:[0,4],ArrowDown:[0,-4],ArrowLeft:[4,0],ArrowRight:[-4,0]}[e.key];
          if(d&&st.scale>1){e.preventDefault();pan(i,...d)}
       }
    });
    transform()
 }
 ACTS.skScale=v=>{st.scale=clamp(+v||1,1,4);transform()};
 ACTS.skCenter=()=>{st.offsets=[[0,0],[0,0]];st.scale=1;const f=$('#skZoom');if(f)f.value=1;transform()};
 ACTS.skSync=v=>{st.sync=v;if(v)pan(0,0,0)};
 ACTS.skStyle=(v,el)=>{
    if(!styles.some(([id])=>id===v)||Vault.locked('skin'))return;
    st.style=v;$$('.skLooks button').forEach(x=>x.setAttribute('aria-pressed',x===el?'true':'false'));
    const note=$('#skStyleTip');if(note)note.textContent=descriptions[v];
    $$('.skFrame canvas').forEach(paint)
 };
 ACTS.skFilter=v=>{st.angle=v;st.ids=['',''];st.offsets=[[0,0],[0,0]];UI.render()};
 ACTS.skSelect=(v,n)=>{
    const i=+n;if(![0,1].includes(i))return;
    if(v===st.ids[1-i])st.ids[1-i]=st.ids[i];
    st.ids[i]=v;st.offsets=[[0,0],[0,0]];UI.render()
 };


 const pane=(x,i,list)=>x?h`<section>
   ${select('pair'+i,i?'相片 B':'相片 A',list.map(y=>[y.file.id,y.n]),x.file.id,'skSelect:'+i)}
   <div class="skFrame" tabindex="0" aria-label="相片 ${i?'B':'A'} 放大後可用方向鍵移動">
    <canvas data-side="${i}" aria-label="${x.n}" width="2" height="2"></canvas><span role="status">正在開啟…</span>
   </div>
   <div class="skCaption"><small>${text(x.d,x.angle)}</small>${icoBtn('log2:skin:'+x.r,'book','查看這筆觀察')}</div></section>`:h`
   <div class="skMissing"><div>${ic('photo')}<p>加入另一張相片，就可以並排查看。</p>${btn('skAdd','加入相片','s sm','plus')}</div></div>`;
 view.compare=()=>{
    if(Vault.locked('skin')){st=prefs();return B.lock()}
    const a=images(),angles=K.uniq(a.map(x=>x.angle));if(!angles.includes(st.angle))st.angle='';
    if(!a.length)return h`${empty('photo','相冊裡還沒有照片','新增肌膚日誌時可加入相片，替每張標記拍攝角度。','skAdd','新增觀察')}
       ${C.gate('skin')}${quiet('相片保存在本機。若要跨裝置保留附件，請匯出含相片的加密備份。','safePin')}`;
    const {list,pair}=selectPair(a);
    const after=UI.after;UI.after=()=>{after?.();mount(pair)};
    return h`<div class="skPhotoBar">
      ${select('filter','依角度篩選',[['','全部角度'],...angles],st.angle,'skFilter')}
      ${btn('skAdd','新增觀察','s sm','plus')}
     </div>
     ${U.tabs(styles,st.style,'skStyle','skLooks')}
     <p class="skTip" id="skStyleTip">${descriptions[st.style]}</p>
     <div class="skPair">${pair.map((x,i)=>pane(x,i,list))}</div>
     <div class="skZoomBar">${ic('search')}<input id="skZoom" type="range" aria-label="同步縮放兩張相片" min="1" max="4" step=".05" value="${st.scale}" data-i="skScale">
      <output id="skScale"></output>${btn('skCenter','還原','g sm','undo')}</div>
     ${check('sync','放大後同步拖曳兩張照片',st.sync,'1','skSync')}
     ${quiet('只在本機轉換預覽，不會覆蓋原檔。手機照片無法量測皮膚屏障、深層色素或疾病程度。','safePin')}
     ${C.gate('skin')}`
 };
 const inAlbum=()=>UI.tab==='skin'&&UI.sub==='compare';
 function clear(){
    st=prefs();
    $$('.skFrame canvas').forEach(c=>{
       const x=loaded.get(c);if(x)x.width=x.height=1;loaded.delete(c);c.width=c.height=1
    })
 }
 document.addEventListener('visibilitychange',()=>{
    if(document.hidden)clear();
    else if(inAlbum()&&!Sheet.st.length)UI.render()
 });
 addEventListener('pagehide',clear);
 addEventListener('pageshow',e=>{if(e.persisted&&inAlbum())UI.render()});
 B.photos={images,preview,clear}
})();
