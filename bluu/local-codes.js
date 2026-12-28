'use strict';
/* Camera frames are decoded in memory. A scanned string is data only.
   Every caller must check its format; no links or actions auto-launch. */
const BluuCodes=window.BluuCodes=(()=>{
 const K=BluuKit;
 IC.scan??='<path d="M3 8V4a1 1 0 0 1 1-1h4m8 0h4a1 1 0 0 1 1 1v4m0 8v4a1 1 0 0 1-1 1h-4m-8 0H4a1 1 0 0 1-1-1v-4M2 12h20M7 8v8m3-8v8m4-8v8m3-8v8"/>';
 function draw(cv,data){
  if(!cv||!data)return;
  const qr=qrcode(0,'M');
  qrcode.stringToBytes=qrcode.stringToBytesFuncs['UTF-8'];
  qr.addData(data);qr.make();
  const size=qr.getModuleCount(),scale=Math.max(3,Math.round(864/(size+8)));
  cv.width=cv.height=(size+8)*scale;
  const ctx=cv.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,cv.width,cv.height);
  ctx.fillStyle='#192b3a';
  for(let y=0;y<size;y++)for(let x=0;x<size;x++)if(qr.isDark(y,x))ctx.fillRect((x+4)*scale,(y+4)*scale,scale,scale);
  return cv
 }
 const qr=(code,name='物品標籤',message='只包含本機識別碼。',label='BLUU-tag')=>{
  const d={code,label,title:name,body:()=>h`<canvas class="bkQR" aria-label="${name}"></canvas>${K.quiet(message,'scan')}<p class="bkCode">${code}</p>`,
   after:()=>draw($('#modal .bkQR'),code),foot:()=>h`${btn('bkCopyCode','複製','s','copy')}${btn('bkSaveCode','儲存圖片','','download')}`};
  Sheet.open(d)
 };
 const copy=async s=>{try{await navigator.clipboard.writeText(s);toast('已複製')}catch{toast('可以長按文字手動複製。')}};
 ACTS.bkCopyCode=()=>{const d=Sheet.top();if(d?.code)copy(d.code)};
 ACTS.bkSaveCode=()=>{const d=Sheet.top();if(d?.code)$('#modal .bkQR')?.toBlob(b=>{if(b)saveLocal(d.label+'.png',b)})};
 async function decode(img,barcode=false,wide=false){
  if(window.BarcodeDetector)try{
    const read=await new BarcodeDetector(barcode?{}:{formats:['qr_code']}).detect(img);
    const r=read.find(x=>typeof x.rawValue==='string'&&x.rawValue.length>0);
    if(r)return r.rawValue
  }catch{}
  const w=img.naturalWidth||img.videoWidth||img.width,h=img.naturalHeight||img.videoHeight||img.height;
  if(!w||!h)return '';
  const limit=wide?2048:1120,scale=Math.min(1,limit/Math.max(w,h));
  const cv=document.createElement('canvas');cv.width=Math.max(1,Math.round(w*scale));cv.height=Math.max(1,Math.round(h*scale));
  const c=cv.getContext('2d',{willReadFrequently:true});c.drawImage(img,0,0,cv.width,cv.height);
  const pixels=c.getImageData(0,0,cv.width,cv.height);
  let found,linearTried=false;
  if(typeof jsQR!=='function'){
    if(barcode){linearTried=true;if((found=linear(pixels)))return found}
    try{await window.BluuPacks?.load('scanner')}
    catch{throw Error('掃碼工具未載入，請連線重試')}
  }
  try{found=jsQR(pixels.data,cv.width,cv.height,{inversionAttempts:'dontInvert'})?.data}catch{}
  if(!found&&barcode&&!linearTried)found=linear(pixels);
  return found||''
 }
 const L=['0001101','0011001','0010011','0111101','0100011','0110001','0101111','0111011','0110111','0001011'];
 const R=L.map(w=>[...w].map(c=>1-c).join('')),G=R.map(w=>w.split('').reverse().join(''));
 const parity=['LLLLLL','LLGLGG','LLGGLG','LLGGGL','LGLLGG','LGGLLG','LGGGLL','LGLGLG','LGLGGL','LGGLGL'];
 function digits(bits){
   const len=bits.length;
   if(![67,95].includes(len)||!bits.startsWith('101')||!bits.endsWith('101'))return '';
   const n=len===67?4:6,mid=3+7*n;
   if(bits.slice(mid,mid+5)!=='01010')return '';
   let text='',layout='';
   for(let i=0;i<2*n;i++){
     const j=3+7*i+(i>=n?5:0),key=bits.slice(j,j+7);
     if(i<n){
       const d=L.indexOf(key),g=G.indexOf(key);
       if(d<0&&(g<0||n===4))return '';
       layout+=d<0?'G':'L';text+=d<0?g:d
     }else{
       const d=R.indexOf(key);if(d<0)return '';text+=d
     }
   }
   if(n===6){const lead=parity.indexOf(layout);if(lead<0)return '';text=lead+text}
   return [...text].reverse().reduce((a,d,i)=>a+d*(i%2?3:1),0)%10?'':text
 }
 function linear({width:w,height:h,data}){
  // EAN guard bars anchor a sample line. Require the same validated result
  // on separate scan lines. Unsupported symbols are left for manual entry.
  const seen=new Map();
  for(const across of [true,false])for(let s=0;s<20;s++){
    const n=across?w:h,depth=across?h:w,level=Math.floor((.5+(s%2?-1:1)*s*.022)*depth);
    const row=new Uint8Array(n);let lo=255,hi=0;
    for(let i=0;i<n;i++){
     const k=4*(across?w*level+i:w*i+level);
     const v=row[i]=Math.round(.3*data[k]+.59*data[k+1]+.11*data[k+2]);
     lo=Math.min(lo,v);hi=Math.max(hi,v)
    }
    if(hi-lo<70)continue;
    for(const f of [.5,.39,.6]){
     const threshold=lo+(hi-lo)*f,dark=i=>row[i]<threshold;
     let signal=false;const edges=[];
     for(let i=0;i<n;i++)if(dark(i)!==signal){edges.push(i);signal=!signal}
     for(let i=0;i<edges.length-42;i+=2)for(const k of [59,43]){
       if(i+k>=edges.length)continue;
       const start=edges[i],end=edges[i+k],len=k===59?95:67,step=(end-start)/len;
       if(step<1.1||start-(edges[i-1]||0)<3*step||(edges[i+k+1]||n)-end<3*step)continue;
       let bits='';
       for(let j=0;j<len;j++)bits+=dark(Math.floor(start+(j+.5)*step))?'1':'0';
       const v=digits(bits)||digits(bits.split('').reverse().join(''));
       if(!v)continue;
       if(seen.has(v)&&seen.get(v)!==level)return v;
       seen.set(v,level)
     }
    }
  }
  return ''
 }
 async function fromFile(b,barcode=false){
   if(b.size>25*1024*1024||!/^image\/(jpeg|png|webp|bmp|gif|heic|avif)$/i.test(b.type))throw Error('請選擇 25 MB 以內的點陣圖。');
   const img=new Image(),url=URL.createObjectURL(b);
   try{
    img.src=url;await img.decode();
    const code=await decode(img,barcode)||await decode(img,barcode,true);
    if(code)return code;
    throw Error('請讓完整條碼入鏡，並確認光線')
   }finally{URL.revokeObjectURL(url)}
 }
 function scan(onCode,{barcode=false,label=barcode?'掃描商品條碼':'掃描 QR Code',test}={}){
   let timer,stream,pending=false;
   const clear=()=>{clearTimeout(timer);stream?.getTracks().forEach(t=>t.stop());stream=null};
   const msg=s=>{const el=$('#blCodeMsg');if(el)el.textContent=s};
   const show=s=>{
    if(o!==Sheet.top()||!s)return;
    if(s.length>8192||test&&!test(s)){msg('這個代碼不符合本功能。請確認掃描對象。');return false}
    clear();Sheet.close();onCode(s);return true
   };
   const tick=async()=>{
     if(!stream||o!==Sheet.top())return;
     const current=stream;
     try{
        const code=await decode($('#blCodeVideo'),barcode);
        if(stream!==current)return;
        if(code&&show(code))return
     }catch(e){
        if(stream!==current)return;
        if(typeof jsQR!=='function'){clear();if(o===Sheet.top())msg(e.message);return}
     }
     if(stream)timer=setTimeout(tick,270)
   };
   const hidden=()=>{if(document.hidden){clear();msg('已暫停鏡頭。可以再按一次開始。')}};
   const o={title:label,protected:true,
     body:()=>h`<video playsinline muted id="blCodeVideo" hidden></video>
      ${K.quiet('僅在本機掃碼，不自動開啟網址','lock')}
      ${barcode?K.quiet('支援 EAN-13、EAN-8 與 QR') :''}
      <p role="status" id="blCodeMsg"></p>
      <label class="fld bkField"><span>從相片掃描</span><input type="file" class="in" data-c="bkReadCode" accept="image/*"></label>`,
     foot:()=>btn('bkCameraCode','開啟鏡頭','wide','camera'),
     camera:async()=>{
       if(pending)return;
       clear();pending=true;msg('等待裝置授權…');
       try{
        const s=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280}},audio:false});
        if(o!==Sheet.top()||document.hidden){s.getTracks().forEach(t=>t.stop());return}
        stream=s;const v=$('#blCodeVideo');v.hidden=false;v.srcObject=s;await v.play();msg('讓完整代碼進入畫面。');tick()
       }catch{clear();msg('無法使用鏡頭，請選擇相片或改用手動輸入。')}finally{pending=false}
     },
     read:async b=>{if(!b)return;clear();msg('正在辨識…');try{show(await fromFile(b,barcode))}catch(e){if(o===Sheet.top())msg(e.message)}},
     onClose:()=>{clear();document.removeEventListener('visibilitychange',hidden)}
   };
   document.addEventListener('visibilitychange',hidden);Sheet.open(o)
 }
 ACTS.bkCameraCode=()=>Sheet.top()?.camera?.();
 ACTS.bkReadCode=files=>Sheet.top()?.read?.(files?.[0]);
 const field=(name,barcode=true)=>btn('bkFillCode:'+name+':'+(barcode?'bar':'qr'),barcode?'掃描條碼':'掃描 QR Code','s sm','scan');
 ACTS.bkFillCode=(k,type)=>{
  const f=$('#modal form'),target=f?.elements[k];if(!target)return;
  scan(v=>{if(target.isConnected){target.value=v.slice(0,target.maxLength>0?target.maxLength:800);target.dispatchEvent(new Event('input',{bubbles:true}));target.focus()}},{barcode:type==='bar'})
 };
 return {scan,decode,fromFile,draw,copy,qr,field,linear}
})();
