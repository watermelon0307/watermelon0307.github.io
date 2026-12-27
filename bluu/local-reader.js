'use strict';
/* All text recognition runs in a disposable, local Web Worker.
   No external scripts or scanned documents leave this origin. Parsed text
   stays in the preview until the user picks a destination field. */
const BluuReader=window.BluuReader=(()=>{
 const K=BluuKit;
 const cap=24*1024*1024,hard=160000;
 const txt=u=>new TextDecoder().decode(u),bytes=str=>Uint8Array.from(atob(str),c=>c.charCodeAt(0));
 const inflate=str=>fflate.gunzipSync(bytes(str));
 const aborted=()=>new DOMException('Cancelled','AbortError');
 const ready=()=>{if(typeof fflate==='undefined')throw Error('離線辨識工具尚未載入，請稍候。')};
 const urlFor=(b,type='application/javascript')=>URL.createObjectURL(new Blob([b],{type}));
 const small=(s,n=hard)=>String(s||'').replace(/\u0000/g,'').slice(0,n);
 function validateSize(file){
  if(!file||!file.size||file.size>cap)throw Error('請選擇 24 MB 以內的檔案。')
 }
 const languages=[['chi_tra+eng','繁體中文、英文'],['chi_sim+eng','簡體中文、英文'],['jpn+eng','日文、英文'],['kor+eng','韓文、英文'],['eng','英文'],['chi_tra','繁體中文'],['jpn','日文']];
 async function inputImage(file,max=2300){
  validateSize(file);
  if(!/^image\/(?:jpg|jpeg|png|webp|bmp|gif|heif|heic|avif)$/i.test(file.type))throw Error('請選擇一般圖片檔。');
  const path=URL.createObjectURL(file);
  try{
   const im=await loadImg(path),s=Math.min(2.4,max/Math.max(im.width,im.height));
   if(!s||!Number.isFinite(s))throw Error('圖片大小不正確。');
   const cv=document.createElement('canvas');cv.width=Math.max(1,Math.floor(im.width*s));cv.height=Math.max(1,Math.floor(im.height*s));
   const g=cv.getContext('2d',{alpha:false});g.fillStyle='#fff';g.fillRect(0,0,cv.width,cv.height);g.drawImage(im,0,0,cv.width,cv.height);
   const blob=await new Promise(ok=>cv.toBlob(ok,'image/png'));cv.width=cv.height=1;
   if(!blob)throw Error();return new Uint8Array(await blob.arrayBuffer())
  }catch{throw Error('圖片無法開啟，請改用 JPG 或 PNG')}finally{URL.revokeObjectURL(path)}
 }
 const workerProgram=`
  self.onmessage=async e=>{
   let api;
   try{
    const {packs,img,sparse}=e.data;
    const mod=await TesseractCore({print(){},printErr(){}});
    const lang=packs.map(x=>x.code).join('+');
    for(const {code,buf}of packs)mod.FS.writeFile('/'+code+'.traineddata',buf);
    api=new mod.TessBaseAPI();
    if(api.Init(null,lang,1,undefined)===-1)throw Error('engine');
    if(sparse)api.SetVariable('tessedit_pageseg_mode','11');
    api.SetVariable('preserve_interword_spaces','1');
    api.SetVariable('user_defined_dpi','240');
    mod.FS.writeFile('/input',img);
    if(api.SetImageFile(1,0)===1)throw Error('image');
    self.postMessage({status:'辨識文字中…'});
    api.Recognize(null);
    self.postMessage({done:true,text:api.GetUTF8Text()});
   }catch{self.postMessage({error:true})}
   finally{if(api)try{api.End()}catch{}}
  };
 `;
 async function recognize(file,opt={}){
  await window.BluuPacks?.load('reader');
  ready();
  if(typeof Worker==='undefined'||!window.WebAssembly)throw Error('這台裝置不支援本機圖片辨識。');
  const {signal,sparse=false,status=()=>{},lang='chi_tra+eng'}=opt;
  const img=await inputImage(file);
  if(signal?.aborted)throw aborted();
  if(!languages.some(x=>x[0]===lang))throw Error('沒有這個離線語言。');
  status('開啟本機文字辨識…');
  await new Promise(ok=>setTimeout(ok,5));
  if(signal?.aborted)throw aborted();
  const {engine,langs}=BluuReaderFiles;
  const src=URL.createObjectURL(new Blob([inflate(engine),'\n',workerProgram],{type:'text/javascript'}));
  let worker;
  try{
   worker=new Worker(src);
   const packs=lang.split('+').map(code=>({code,buf:inflate(langs[code])}));
   const result=await new Promise((ok,no)=>{
    const abort=()=>no(aborted());
    signal?.addEventListener('abort',abort,{once:true});
    worker.onmessage=e=>{
     if(e.data?.error)no(Error('無法辨識，請裁出清晰端正的文字'));
     else if(e.data?.done)ok(small(e.data.text).trim());
     else if(e.data?.status)status(e.data.status)
    };
    worker.onerror=e=>{e.preventDefault();no(Error('這台裝置無法執行本機辨識，仍可手動輸入。'))};
    worker.postMessage({img,packs,sparse},[img.buffer,...packs.map(p=>p.buf.buffer)])
   });
   return result
  }finally{worker?.terminate();URL.revokeObjectURL(src)}
 }
 let pdfLoader;
 async function pdfLib(){
  await window.BluuPacks?.load('reader');
  ready();
  if(!pdfLoader)pdfLoader=(async()=>{
   const src=urlFor(inflate(BluuReaderFiles.pdf));
   try{return await import(src)}finally{URL.revokeObjectURL(src)}
  })();
  return pdfLoader
 }
 class LocalCMaps {
  async fetch({name}){
   if(!Object.hasOwn(BluuReaderFiles.cmaps,name))throw Error('missing CMap');
   return {cMapData:inflate(BluuReaderFiles.cmaps[name]),isCompressed:true}
  }
 }
 async function pdf(file,opt){
  const {status=()=>{},signal,limit=50}=opt;
  let lib;try{lib=await pdfLib()}catch{throw Error('無法讀取 PDF，請貼上文字')}
  if(signal?.aborted)throw aborted();
  const workerURL=urlFor(inflate(BluuReaderFiles.pdfWorker)),content=[];
  let task;
  try{
   lib.GlobalWorkerOptions.workerSrc=workerURL;
   task=lib.getDocument({data:await file.arrayBuffer(),disableFontFace:true,isEvalSupported:false,useSystemFonts:false,useWorkerFetch:false,CMapReaderFactory:LocalCMaps,stopAtErrors:false,enableXfa:false,disableAutoFetch:true,verbosity:0,useWasm:false,maxImageSize:8400000});
   const doc=await task.promise;
   if(doc.numPages>limit)throw Error('請選擇 '+limit+' 頁以內的 PDF。');
   let n=0;
   for(let i=1;i<=doc.numPages;i++){
    if(signal?.aborted)throw aborted();
    status('讀取第 '+i+' / '+doc.numPages+' 頁');
    const page=await doc.getPage(i),body=await page.getTextContent();
    let line='',lastY=null;
    for(const it of body.items){
     if(typeof it.str!=='string')continue;
     const y=it.transform?.[5];
     if(lastY!=null&&Math.abs(y-lastY)>5&&!line.endsWith('\n'))line+='\n';
     if(line&&/[a-z0-9]$/i.test(line)&&/^[a-z]/i.test(it.str))line+=' ';
     line+=it.str+(it.hasEOL?'\n':'');lastY=y;
     if(line.length+n>hard)break
    }
    if(!line.trim()&&opt.ocr){
     if(doc.numPages>6)throw Error('掃描 PDF 一次最多辨識 6 頁。');
     const scale=1950/Math.max(page.view[2],page.view[3],1),vp=page.getViewport({scale});
     if(vp.width*vp.height>4500000)throw Error('這一頁的尺寸過大。');
     const canvas=document.createElement('canvas');canvas.width=vp.width;canvas.height=vp.height;
     await page.render({canvas,viewport:vp}).promise;
     const image=await new Promise(ok=>canvas.toBlob(ok));
     line=await recognize(image,opt);canvas.width=canvas.height=1
    }
    page.cleanup();content.push(line.trim());n+=line.length;
    if(n>hard)break
   }
   return small(content.join('\n\n'))
  }catch(e){
   if(e.name==='AbortError')throw e;
   if(e.name==='PasswordException')throw Error('加密 PDF 請自行開啟再貼上文字');
   throw Error(/[一-鿿]/.test(e.message)?e.message:'無法讀取這份 PDF，請改貼文字。')
  }finally{try{await task?.destroy()}catch{}URL.revokeObjectURL(workerURL)}
 }
 // Draw only pixels from a local PDF. No embedded viewer, links or scripts.
 async function documentCanvas(file,host,signal){
    const lib=await pdfLib();
    if(signal.aborted)throw aborted();
    const uri=urlFor(inflate(BluuReaderFiles.pdfWorker));
    let task,job,seq=0,torn=false;
    const release=()=>{if(torn)return;torn=true;seq++;job?.cancel();task?.destroy().catch(()=>{});URL.revokeObjectURL(uri)};
    signal.addEventListener('abort',release,{once:true});
    try{
      const data=await file.arrayBuffer();
      if(signal.aborted)throw aborted();
      lib.GlobalWorkerOptions.workerSrc=uri;
      task=lib.getDocument({data,disableFontFace:true,isEvalSupported:false,useSystemFonts:false,useWorkerFetch:false,CMapReaderFactory:LocalCMaps,
       stopAtErrors:false,enableXfa:false,disableAutoFetch:true,verbosity:0,useWasm:false,maxImageSize:8400000});
      const doc=await task.promise;
      if(signal.aborted)throw aborted();
      const canvas=document.createElement('canvas'),controls=document.createElement('div'),count=document.createElement('b');
      controls.className='bkRow';host.replaceChildren(canvas,controls);
      let at=1;
      const prev=document.createElement('button'),next=document.createElement('button');
      prev.type=next.type='button';prev.className=next.className='btn sm s';
      prev.textContent='上頁';next.textContent='下頁';controls.append(prev,count,next);
      async function show(i){
       const mark=++seq;job?.cancel();
       at=Math.min(doc.numPages,Math.max(1,i));prev.disabled=at<=1;next.disabled=at>=doc.numPages;
       count.textContent=at+' / '+doc.numPages;
       const page=await doc.getPage(at);
       if(mark!==seq||signal.aborted)return;
       const size=page.getViewport({scale:1}),scale=Math.min(2.4,1800/Math.max(size.width,size.height));
       const viewport=page.getViewport({scale});
       canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
       job=page.render({canvasContext:canvas.getContext('2d'),viewport,annotationMode:0});
       try{await job.promise}catch(e){if(mark===seq&&!signal.aborted)throw e}
      }
      const turn=i=>show(i).catch(()=>{count.textContent='這頁無法預覽'});
      prev.onclick=()=>turn(at-1);next.onclick=()=>turn(at+1);
      await show(1)
    }catch(e){release();throw e}
 }
 const children=(root,n)=>[...root.getElementsByTagNameNS('*',n)];
 function parseXML(raw){
  const s=txt(raw);
  if(/<!DOCTYPE|<!ENTITY/i.test(s))throw Error('不支援含外部實體的檔案。');
  const doc=new DOMParser().parseFromString(s,'application/xml');
  if(doc.getElementsByTagName('parsererror').length)throw Error('檔案格式不正確。');
  return doc
 }
 function wordAndSheets(raw){
  ready();
  let used=0,count=0;
  const select=x=>/^(word\/document.xml|xl\/(sharedStrings.xml|worksheets\/sheet\d+\.xml|styles.xml))$/.test(x.name);
  const files=fflate.unzipSync(raw,{filter:x=>{
   if(!select(x))return false;
   used+=x.originalSize;if(++count>42||used>16*1024*1024)throw Error('文件過大，請縮小後再試。');
   return true
  }});
  if(files['word/document.xml']){
   const doc=parseXML(files['word/document.xml']);
   return small(children(doc,'p').map(r=>children(r,'t').map(x=>x.textContent).join('')).join('\n'))
  }
  const rows=[],shared=files['xl/sharedStrings.xml']?children(parseXML(files['xl/sharedStrings.xml']),'si').map(c=>children(c,'t').map(x=>x.textContent).join('')):[];
  const styles=files['xl/styles.xml']?parseXML(files['xl/styles.xml']):null;
  const fmts=styles?children(styles,'numFmt').reduce((a,x)=>{a[x.getAttribute('numFmtId')]=x.getAttribute('formatCode');return a},Object.create(null)):{};
  const xfs=styles&&children(styles,'cellXfs')[0]?children(children(styles,'cellXfs')[0],'xf').map(x=>Number(x.getAttribute('numFmtId'))):[];
  function dateTime(s,sty){
   const f=xfs[sty],custom=(fmts[f]||'').replace(/"[^"]*"/g,'').toLowerCase();
   if(s===''||!Number.isFinite(+s)||+s<0||+s>200000)return s;
   const date=f>=14&&f<=17||f===22||/[yd]/.test(custom),time=f>=18&&f<=22||custom.includes('h');
   if(!date&&!time)return s;
   const value=new Date(Date.UTC(1899,11,30)+Math.round(+s*86400)*1000).toISOString();
   return [date?value.slice(0,10):'',time?value.slice(11,16):''].filter(Boolean).join(' ')
  }
  for(const file of Object.keys(files).filter(k=>k.startsWith('xl/worksheets/')).sort()){
   for(const row of children(parseXML(files[file]),'row')){
    const parts=[];
    for(const c of children(row,'c')){
      const t=c.getAttribute('t'),s=children(c,'v')[0]?.textContent||'',sty=+c.getAttribute('s');
      const col=(c.getAttribute('r')?.match(/^[A-Z]{1,3}/)?.[0]||'').split('').reduce((n,x)=>n*26+x.charCodeAt(0)-64,0)-1;
      if(col>256)continue;
      parts[col>=0?col:parts.length]=t==='s'?shared[+s]||'':t==='inlineStr'?children(c,'t').map(x=>x.textContent).join(''):!t||t==='n'?dateTime(s,sty):s
    }
    rows.push(parts.join('\t'));if(rows.length>5000)throw Error('請先選取 5,000 列以內的表格。')
   }
  }
  return small(rows.join('\n'))
 }
 const accepts='.pdf,.docx,.xlsx,.csv,.txt,.tsv,.md,.json,.ics,image/*';
 async function read(file,opt={}){
  validateSize(file);if(opt.signal?.aborted)throw aborted();
  if(file.type.startsWith('image/'))return recognize(file,opt);
  if(file.type==='application/pdf'||/\.pdf$/i.test(file.name))return pdf(file,opt);
  if(/\.(docx|xlsx)$/i.test(file.name))return wordAndSheets(new Uint8Array(await file.arrayBuffer()));
  if(!/\.(txt|md|csv|tsv|json|ics)$/i.test(file.name)&&!file.type.startsWith('text/'))throw Error('請選圖片、PDF、表格或文件');
  return small(await file.text())
 }
 function pickText(callback,opt={}){
  const ctrl=new AbortController();
  const dlg=K.form(opt.title||'本機文字辨識',()=>h`
   ${K.pick('doc','選擇相片或檔案',accepts)}
   ${K.quiet('圖片和文件只在本機處理','lock')}
   <details class="trExtra"><summary>支援格式</summary><p>JPG、PNG、PDF</p><p>DOCX、XLSX、CSV</p><p>JSON、ICS、純文字</p></details>
   ${K.select('lang','圖片文字語言',languages,opt.lang||'chi_tra+eng')}
   ${K.check('sparse','零散文字或標籤')}${K.check('ocr','辨識掃描版 PDF（最多 6 頁）')}
   <div class="bkQuiet" id="readStatus" role="status">${ic('paper')}<span>請核對姓名、日期、金額與醫療資訊</span></div>`,
   async(v,f,o)=>{
    const file=f.elements.doc.files[0];if(!file)throw Error('請選擇檔案。');
    const status=m=>{if(!o.closed&&$('#readStatus span'))$('#readStatus span').textContent=m};
    status('正在開啟…');
    const s=await read(file,{lang:v.lang,sparse:!!v.sparse,ocr:!!v.ocr,signal:ctrl.signal,status});
    if(o.closed)return;
    if(!s.trim()){status('沒有讀到文字。');throw Error('可改用清晰的圖片、調整語言，或手動輸入。')}
    const limit=Math.min(opt.limit||hard,hard);
    K.form('核對辨識文字',()=>h`
     ${K.quiet(s.length>limit?'字數超過目標欄位，請精簡或分次處理。':'請逐字確認內容，再選擇帶入。','eye')}
     ${K.area('value','可編輯文字',s,'',hard,11,true)}`,v=>{
      if(v.value.length>limit)throw Error('這個欄位最多可以帶入 '+limit+' 字。');
      if(!v.value.trim())throw Error('請先確認內容。');
      Sheet.close();Sheet.close();callback(v.value)
     },{protected:true,button:opt.button||'帶入草稿'})
   },{protected:true,onClose:()=>ctrl.abort(),icon:'paper',button:'讀取文字'});
  return dlg
 }
 const scanButton=(key,type='text')=>btn('bluuScan:'+key+':'+type,'相片或檔案讀取','s sm','camera');
 ACTS.bluuScan=(key,type)=>{
  const f=$('#modal form'),target=f?.elements[key];
  if(!target)return;
  const existing=target.value;
  pickText(s=>{
   if(!target.isConnected)return;
   target.value=(existing?existing+'\n':'')+s;
   target.dispatchEvent(new Event('input',{bubbles:true}));target.focus()
  },{limit:target.maxLength>0?Math.max(1,target.maxLength-existing.length-(existing?1:0)):hard})
 };
 BluuJournal.scanButton=scanButton;
 return {read,documentCanvas,recognize,wordAndSheets,pickText,scanButton,accepts,languages,small}
})();
