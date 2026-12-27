// PDF 全程讀記憶體裡的檔案。只向本站讀程式與中日韓字型對照表，不把文件交給伺服器。
function check(signal){
  if(signal?.aborted)throw new DOMException('已取消','AbortError');
}
async function withPDF(input,signal,use,draw=false){
  check(signal);
  if(input.size>25*1024*1024)throw Error('附件超過 25 MB，請先分段。');
  const pdf=await import('../../vendor/pdfjs/pdf.min.mjs');
  check(signal);
  const bytes=new Uint8Array(await input.arrayBuffer());
  check(signal);
  pdf.GlobalWorkerOptions.workerSrc=new URL('../../vendor/pdfjs/pdf.worker.min.mjs',import.meta.url).href;
  const job=pdf.getDocument({
    data:bytes,cMapUrl:new URL('../../vendor/pdfjs/cmaps/',import.meta.url).href,cMapPacked:true,
    useWorkerFetch:false,isEvalSupported:false,disableFontFace:!draw,enableXfa:false,maxImageSize:32000000
  });
  let ended;
  const finish=()=>ended??=job.destroy().catch(()=>{});
  signal?.addEventListener('abort',finish,{once:true});
  try{
    const doc=await job.promise;
    check(signal);
    if(doc.numPages>300)throw Error('PDF 超過 300 頁，請先分段。');
    return await use(doc);
  }catch(e){
    check(signal);
    if(e.name==='PasswordException')throw Error('這份 PDF 已加密，請改用可直接開啟的副本或匯出檔。');
    if(['InvalidPDFException','MissingPDFException'].includes(e.name))throw Error('無法讀取 PDF，請確認檔案完整。');
    throw e;
  }finally{
    signal?.removeEventListener('abort',finish);
    await finish();
  }
}

export async function eachPDFPage(input,read,{signal}={}){
  return withPDF(input,signal,async doc=>{
    let chars=0;
    for(let number=1;number<=doc.numPages;number++){
      check(signal);
      const page=await doc.getPage(number);
      try{
        const {items}=await page.getTextContent();
        check(signal);
        for(const item of items)chars+=(item.str?.length||0)+1;
        if(chars>500000)throw Error('文字超過 50 萬字，請先分段。');
        await read(items,number,doc.numPages,page.getViewport({scale:1}));
      }finally{page.cleanup();}
    }
    check(signal);
    return doc.numPages;
  });
}

export async function pdfText(input,{signal,numbered=false}={}){
  const pages=[];
  await eachPDFPage(input,(items,i)=>{
    const text=items.map(x=>(x.str||'')+(x.hasEOL?'\n':numbered?' ':'')).join('').trim();
    if(text)pages.push((numbered?'[p.'+i+']\n':'')+text);
  },{signal});
  return pages.join('\n\n');
}

// 掃描件只轉使用者選的一頁，限制畫布大小，離開面板時取消繪製並清空像素。
export async function pdfPicture(input,number,{signal}={}){
  return withPDF(input,signal,async doc=>{
    if(!Number.isInteger(number)||number<1||number>doc.numPages)throw Error('請選擇一頁。');
    const page=await doc.getPage(number),canvas=document.createElement('canvas');
    let task;
    const stop=()=>task?.cancel();
    try{
      check(signal);
      const v=page.getViewport({scale:1});
      const viewport=page.getViewport({scale:Math.min(4,2048/Math.max(v.width,v.height))});
      canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);
      if(!canvas.width||!canvas.height)throw Error('無法讀取這一頁。');
      task=page.render({canvas,viewport,background:'#fff'});
      signal?.addEventListener('abort',stop,{once:true});
      await task.promise;
      check(signal);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.96));
      check(signal);
      if(!blob)throw Error('無法讀取這一頁。');
      return new File([blob],'PDF-'+number+'.jpg',{type:'image/jpeg'});
    }finally{
      signal?.removeEventListener('abort',stop);
      canvas.width=canvas.height=0;
      page.cleanup();
    }
  },true);
}
