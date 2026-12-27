'use strict';
/* The same plain paragraphs drive the preview, print layout, EPUB and
   offline edition. No scripts, tracking, or external fonts are emitted. */
const BluuPages=window.BluuPages=(()=>{
 const safe=s=>String(s??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'');
 const xml=s=>esc(safe(s));
 const pack=u=>fflate.strToU8(safe(u));
 const style=`
  @page{size:A4;margin:18mm 16mm}
  *{box-sizing:border-box}
  body{font:16px/1.7 system-ui,"PingFang TC","Noto Sans CJK TC",sans-serif;color:#344c63;margin:0 auto;max-width:850px;background:#f2f7fc;padding:34px 18px 70px;overflow-wrap:anywhere}
  header,section{background:#fffefb;border-radius:18px;padding:20px 28px;margin:0 0 18px}
  header{background:linear-gradient(120deg,#d9ebfb,#efe8fb);padding:36px 28px}
  .series{font-size:13px;letter-spacing:.13em;font-weight:700;color:#496c94}
  h1,h2,h3{line-height:1.4;break-after:avoid;margin:0 0 11px}
  h1{font-size:33px;margin:19px 0}h2{font-size:22px;color:#355c82}
  header p{margin:5px 0;white-space:pre-wrap}
  nav{margin:15px 0;line-height:2.25}nav a{margin:0 16px 0 0}
  a{color:#316284;text-decoration:underline}
  article{border-top:1px dashed #d0ddeb;padding:10px 0;break-inside:avoid}
  article h3{font-size:17px;font-weight:600;margin:2px 0 0;white-space:pre-wrap}
  article p{font-size:15px;margin:4px 0;white-space:pre-wrap}
  article b{font-size:12px;color:#597c9f;font-weight:600}
  img{display:block;margin:10px auto;max-width:100%;max-height:440px;border-radius:8px;object-fit:contain}
  @media(max-width:450px){body{padding:16px 12px}header,section{padding:19px}}
  @media print{body{padding:0;background:#fff;max-width:none;font-size:11pt}header,section{padding:8px 0 15px;margin:0;background:#fff}article{padding:6px 0}article p{font-size:11pt}article h3{font-size:12pt}img{max-height:270px}nav{display:none}section:first-of-type h2{margin-top:9px}article.long{break-inside:auto}header{break-after:avoid}}
 `;
 const clean=doc=>({...doc,sections:doc.sections.filter(x=>x&&x.title&&x.rows?.length)});
 function section(x,i,src){
   return '<section id="s'+i+'"><h2>'+xml(x.title)+'</h2>'+x.rows.map(r=>'<article'+(r.text?.length>700?' class="long"':'')+'>'+
    (r.stamp?'<b>'+xml(r.stamp)+'</b>':'')+(r.title?'<h3>'+xml(r.title)+'</h3>':'')+
    (r.photo&&src[r.photo]?'<img src="'+xml(src[r.photo])+'" alt="'+xml(r.title||'相片')+'" />':'')+
    (r.text?'<p>'+xml(r.text)+'</p>':'')+
    (BluuKit.validLink(r.link)?'<a href="'+xml(BluuKit.validLink(r.link))+'" rel="noreferrer noopener">'+xml(r.label||'參考資料')+'</a>':'')+
   '</article>').join('')+'</section>'
 }
 const header=doc=>'<header><span class="series">'+xml(doc.series||'BLUU　 /　JOURNAL')+'</span><h1>'+xml(doc.title)+'</h1><p>'+xml(doc.sub)+'</p></header>';
 const contents=doc=>'<nav>'+doc.sections.map((x,i)=>'<a href="#s'+i+'">'+xml(x.title)+'</a>').join(' ')+'</nav>';
 const layout=(doc,src={})=>header(doc)+contents(doc)+doc.sections.map((x,i)=>section(x,i,src)).join('');
 const page=(doc,src={})=>'<!DOCTYPE html><html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="referrer" content="no-referrer"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data: blob:; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>'+xml(doc.title)+'</title><style>'+style+'</style></head><body>'+layout(doc,src)+'</body></html>';
 function dataURL(b){return new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(r.result);r.onerror=no;r.readAsDataURL(b)})}
 const photos=async(doc,urls=false)=>{
  const src={},media={},ids=new Set(doc.sections.flatMap(s=>s.rows.map(r=>r.photo).filter(Boolean)));
  if(ids.size>160)throw Error('含照片時一次最多 160 張。請縮小日期範圍。');
  let i=0,total=0;
  for(const key of ids){
   const blob=doc.images?.[key]||await BluuKit.getBlob(key);
   if(!blob||!['image/jpeg','image/png','image/webp'].includes(blob.type))throw Error('這台裝置缺少部分照片，可以取消勾選照片後再試。');
   total+=blob.size;if(total>75000000)throw Error('相片合計超過 75 MB，請縮小範圍。');
   const name='photo'+(++i)+'.'+blob.type.split('/')[1];
   src[key]=urls?await dataURL(blob):name;
   media[name]=blob
  }
  return {src,media}
 };
 async function epub(doc){
  const {src,media}=await photos(doc);
  const e={},name='urn:uuid:'+(crypto.randomUUID?.()||uid('bluu')),date=new Date().toISOString().split('.')[0]+'Z';
  const xhtml=body=>'<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="zh-Hant" xml:lang="zh-Hant"><head><title>'+xml(doc.title)+'</title><link rel="stylesheet" type="text/css" href="paper.css" /></head><body>'+body+'</body></html>';
  e.mimetype=[pack('application/epub+zip'),{level:0}];
  e['META-INF/container.xml']=pack('<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
  e['OEBPS/paper.css']=pack(style);
  e['OEBPS/front.xhtml']=pack(xhtml(header(doc)+'<nav epub:type="toc"><h2>目錄</h2><ol>'+doc.sections.map((x,i)=>'<li><a href="s'+i+'.xhtml">'+xml(x.title)+'</a></li>').join('')+'</ol></nav>'));
  let manifest='<item id="css" href="paper.css" media-type="text/css"/><item id="toc" href="front.xhtml" media-type="application/xhtml+xml" properties="nav"/>',spine='<itemref idref="toc"/>';
  for(const [i,x]of doc.sections.entries()){
   const k='s'+i;manifest+='<item id="'+k+'" href="'+k+'.xhtml" media-type="application/xhtml+xml"/>';spine+='<itemref idref="'+k+'"/>';
   e['OEBPS/'+k+'.xhtml']=pack(xhtml(section(x,i,src)))
  }
  let n=0;
  for(const [key,file]of Object.entries(media)){
   manifest+='<item id="p'+n+++'" href="'+key+'" media-type="'+file.type+'"/>';
   e['OEBPS/'+key]=[new Uint8Array(await file.arrayBuffer()),{level:0}]
  }
  e['OEBPS/book.opf']=pack('<?xml version="1.0" encoding="utf-8"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">'+xml(name)+'</dc:identifier><dc:title>'+xml(doc.title)+'</dc:title><dc:language>zh-Hant</dc:language><dc:creator>BLUU</dc:creator><meta property="dcterms:modified">'+date+'</meta></metadata><manifest>'+manifest+'</manifest><spine>'+spine+'</spine></package>');
  return new Blob([fflate.zipSync(e,{level:5})],{type:'application/epub+zip'})
 }
 async function build(doc,mode){
  doc=clean(doc);
  if(!doc.sections.length)throw Error('這個範圍沒有可輸出的內容。');
  if(mode==='epub')return epub(doc);
  if(mode==='txt')return new Blob([doc.title+'\r\n'+doc.sub+'\r\n\r\n',...doc.sections.map(x=>x.title+'\r\n'+x.rows.map(r=>[r.stamp,r.title,r.text,r.link].filter(Boolean).join('　')).join('\r\n')+'\r\n\r\n')],{type:'text/plain;charset=utf-8'});
  const {src}=await photos(doc,true);
  const html=page(doc,src);
  return new Blob([html],{type:'text/html;charset=utf-8'})
 }
 async function preview(doc,mode,filename,owner,opts={}){
  const blob=await build(doc,mode);
  if(owner?.closed)return;
  const print=mode==='pdf';
  if(!print){
   saveLocal(filename+'.'+mode,blob);if(owner&&owner===Sheet.top())Sheet.close();toast('已建立檔案');return
  }
  const src=URL.createObjectURL(blob);
  const dialog={title:'列印或另存 PDF',body:()=>h`
   ${BluuKit.quiet('請在系統列印視窗選擇「儲存為 PDF」。此預覽不會傳送給其他人。')}
   <iframe title="列印版預覽" class="bkPrint" sandbox="allow-same-origin allow-modals" src="${src}"></iframe>`,foot:()=>h`${btn('bkSavePage','離線版','s')}${btn('bkPrintPage','列印 / PDF','','paper')}`,onClose:()=>URL.revokeObjectURL(src),protected:!!opts.protected,blob,filename};
  Sheet.open(dialog)
 }
 ACTS.bkPrintPage=()=>{try{const w=$('.bkPrint').contentWindow;w.focus();w.print()}catch{toast('瀏覽器不支援列印預覽，可先下載離線版。')}};
 ACTS.bkSavePage=()=>{const x=Sheet.top();if(x?.blob)saveLocal(x.filename+'.html',x.blob)};
 // RFC 5545 text fields must be escaped and folded on UTF-8 octet boundaries.
 const enc=new TextEncoder();
 function fold(row){
  let s='',n=0;for(const c of row){const len=enc.encode(c).length;if(n+len>74){s+='\r\n ';n=1}s+=c;n+=len}return s
 }
 const calendar=(key,events)=>{
  const q=s=>safe(s).replace(/\\/g,'\\\\').replace(/\r\n?|\n/g,'\\n').replace(/([,;])/g,'\\$1');
  const date=x=>x.replace(/-/g,''),stamp=now=>new Date(now).toISOString().replace(/[-:]/g,'').slice(0,15)+'Z',now=stamp(Date.now());
  const rows=['BEGIN:VCALENDAR','VERSION:2.0','CALSCALE:GREGORIAN','PRODID:-//BLUU//Life//ZH-Hant'];
  for(const x of events){
   if(!BluuTravel.date(x.d))continue;
   const mins=BluuTravel.time(x.t)?BluuTravel.minutes(x.t):null;
   const offset=(t,dur)=>date(BluuTravel.shift(x.d,Math.floor((t+dur)/1440)))+'T'+BluuTravel.hm((t+dur)%1440).replace(':','')+'00';
   rows.push('BEGIN:VEVENT','UID:'+q(key+'-'+x.id)+'@bluu.local','DTSTAMP:'+now,'SUMMARY:'+q(x.n));
   if(Number.isFinite(x.utc)){
    if(/^[a-zA-Z0-9._+/-]{1,90}$/.test(x.zone||''))rows.push('X-BLUU-ZONE:'+x.zone);
    rows.push('DTSTART:'+stamp(x.utc),'DTEND:'+stamp(x.utc+(+x.dur||30)*60000))
   }else if(mins!=null){
    rows.push('DTSTART:'+offset(mins,0),'DTEND:'+offset(mins,Number(x.dur)||30))
   }else rows.push('DTSTART;VALUE=DATE:'+date(x.d),'DTEND;VALUE=DATE:'+date(BluuTravel.shift(x.d,1)));
   if(x.note)rows.push('DESCRIPTION:'+q(x.note));
   if(x.address)rows.push('LOCATION:'+q(x.address));
   if(x.alarm>0)rows.push('BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:-PT'+Math.round(x.alarm)+'M','DESCRIPTION:'+q(x.n),'END:VALARM');
   rows.push('END:VEVENT')
  }
  rows.push('END:VCALENDAR');return rows.map(fold).join('\r\n')+'\r\n'
 };
 return {calendar,clean,layout,build,preview,page,photos,dataURL}
})();
