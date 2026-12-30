import {jpeg} from './image.mjs';
import {fits} from './model.mjs';

function check(active){
  if(!active())throw new DOMException('已停止匯出','AbortError');
}
export function imageName(p,index){
  return 'page-'+String(index+1).padStart(2,'0')+(p.blob.type==='image/png'?'.png':'.jpg');
}
export async function folder(pages,active){
  if(!pages.length)throw Error('請先勾選要匯出的圖片。');
  const {zip}=await import('../../fmt/zip.mjs');
  const files={};
  let i=0;
  for(const page of fits(pages)){
    check(active);
    files[imageName(page,i++)]=await page.blob.arrayBuffer();
  }
  check(active);
  return new Blob([zip(files)],{type:'application/zip'});
}

// 文件只含重新編碼後的 JPEG 畫面。避免把原圖、檔名、辨識草稿或影片的字幕夾進匯出檔。
// 結構使用 ASCII，以 Blob 的位元組長度計算偏移。每頁各自依方向置中在 A4 紙上。
export async function imagePDF(pages,active){
  if(!pages.length)throw Error('請先勾選要匯出的圖片。');
  fits(pages);
  return pagesPDF(pages,active);
}

// 長圖分段另有輸出上限，沿用相同的圖片 PDF 編碼器。
export async function pagesPDF(pages,active){
  const offsets=[0],parts=[];
  let cursor=0;
  const push=item=>{parts.push(item);cursor+=typeof item==='string'?item.length:item.size;};
  const object=(body,stream)=>{
    const i=offsets.length;
    offsets.push(cursor);
    push(i+' 0 obj\n<< '+body+(stream?' /Length '+stream.size:'')+' >>\n');
    if(stream){push('stream\n');push(stream);push('\nendstream\n');}
    push('endobj\n');
  };
  const n=v=>Number(v.toFixed(3));
  push('%PDF-1.4\n');
  object('/Type /Catalog /Pages 2 0 R');
  const refs=pages.map((_,i)=>(3+i*3)+' 0 R');
  object('/Type /Pages /Count '+pages.length+' /Kids ['+refs.join(' ')+']');
  for(const {blob,width:w,height:h} of pages){
    check(active);
    const pic=await jpeg(blob);
    check(active);
    if(![w,h].every(v=>Number.isInteger(v)&&v>0)||pic.type!=='image/jpeg')throw Error('頁面格式不正確。');
    const [W,H]=w>h?[842,595]:[595,842];
    const factor=Math.min(W/w,H/h),dw=n(factor*w),dh=n(factor*h);
    const x=n((W-dw)/2),y=n((H-dh)/2),id=offsets.length;
    const ops='q\n'+dw+' 0 0 '+dh+' '+x+' '+y+' cm\n/Img Do\nQ';
    object('/Type /Page /Parent 2 0 R /MediaBox [0 0 '+W+' '+H+'] /Resources << /XObject << /Img '+(id+1)+' 0 R >> >> /Contents '+(id+2)+' 0 R');
    object('/Type /XObject /Subtype /Image /Width '+w+' /Height '+h+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode',pic);
    object('',new Blob([ops]));
  }
  const xref=cursor;
  push('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
  for(const offset of offsets.slice(1))push(String(offset).padStart(10,'0')+' 00000 n \n');
  push('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
  return new Blob(parts,{type:'application/pdf'});
}
