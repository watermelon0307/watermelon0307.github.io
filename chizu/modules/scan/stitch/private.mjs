import {box,blank,dimensions,rect} from './layout.mjs';
import {paint,surface,release} from './paint.mjs';
import {decode,encode} from '../image.mjs';
import {guard} from './analyse.mjs';

export function category(text){
  const line=String(text||'').normalize('NFKC').replace(/[\s\u200b]+/g,'');
  if(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/i.test(line))return '電子郵件';
  if(/(?:電[話话]|手[機机]|[联聯][络絡][方电電]|電話|tel|phone|mobile)[:+0-9]|(?:\+?[0-9][-()‐–.]*){7}/i.test(line))return '電話或號碼';
  if(/(?:收[件货貨]人|姓名|名[字稱称]|聯絡人|联系人|住址|地址|身[分份][证證]|[帳账][号號]|[學学][号號]|郵箱|邮箱|name|address|account)[:：]/i.test(line))return '個人資料';
  return '';
}
export function printedLines(data){
  if(Array.isArray(data?.lines))return data.lines;
  return (data?.blocks||[]).flatMap(b=>(b.paragraphs||[]).flatMap(p=>p.lines||[]));
}
export function regions(lines,source,ratio,index,kind=''){
  const result=[];
  for(const part of lines){
    const type=kind||category(part.text||part.rawValue);
    if(!type)continue;
    const r=part.bbox||part.boundingBox;
    if(!r)continue;
    const x=r.x0??r.x,y=r.y0??r.y,w=r.width??r.x1-x,h=r.height??r.y1-y;
    if(![x,y,w,h,ratio].every(Number.isFinite)||w<=0||h<=0||ratio<=0||x+w<=0||y+h<=0||x>=source.w*ratio||y>=source.h*ratio)continue;
    const pad=Math.max(3,Math.ceil(h*.13));
    const region=rect({x:Math.floor((x-pad)/ratio),y:Math.floor((y-pad)/ratio),
      w:Math.ceil((w+2*pad)/ratio),h:Math.ceil((h+2*pad)/ratio)},source.w,source.h);
    result.push({...region,x:region.x+source.x,y:region.y+source.y,index,kind:type});
  }
  return result;
}
const scaled=f=>Math.min(1,2400/Math.max(box(f).w,box(f).h));
async function picture(f,live){
  guard(live);
  const art=dimensions({...blank(),items:[f]}),scale=scaled(f);
  const ctx=surface(Math.max(1,Math.round(art.width*scale)),Math.max(1,Math.round(art.height*scale)));
  try{
    await paint(ctx,art,{scale},live);
    return await encode(ctx.canvas,'image/png');
  }finally{release(ctx.canvas);}
}
export async function detect(items,live,progress){
  const detector=globalThis.TextDetector;
  let faces,reader,missed=0;
  try{if(globalThis.FaceDetector)faces=new FaceDetector();}catch{/* 沒有原生人臉框選能力時只檢查文字 */}
  try{if(detector)reader=new detector();}catch{/* 改用已下載的本機讀字 */}
  const candidates=[];
  const advance=i=>progress('檢查圖片 '+(i+1)+' / '+items.length);
  async function photo(item){
    const pic=await picture(item,live);
    if(faces){
      try{
        const hits=await decode(pic,image=>faces.detect(image));
        guard(live);
        candidates.push(...regions(hits,box(item),scaled(item),items.indexOf(item),'人像'));
      }catch{guard(live);}
    }
    return pic;
  }
  const packed=document.documentElement.hasAttribute('data-bundled-text');
  const ready=reader||packed||(await (await import('../../../connect/print-access.mjs')).printAccess()).state==='ready';
  guard(live);
  if(!ready&&!faces)throw Error('這台裝置暫時無法定位文字，請手動框選。');
  if(reader||!ready){
    for(const [i,item] of items.entries()){
      advance(i);const pic=await photo(item);guard(live);
      if(!reader)continue;
      try{
        const values=await decode(pic,image=>reader.detect(image));
        guard(live);
        candidates.push(...regions(values,box(item),scaled(item),i));
      }catch{guard(live);missed++;}
    }
  }else{
    const {readPrintedPages}=await import('../../../connect/print-reader.mjs');
    const pages=await readPrintedPages(items,live,advance,{
      image:photo,read:(data,i)=>regions(printedLines(data),box(items[i]),scaled(items[i]),i)
    });
    for(const list of pages)if(list)candidates.push(...list);else missed++;
  }
  guard(live);
  if(!candidates.length)throw Error(missed?'部分圖片無法讀取，請手動檢查。':'沒有找到可標記的範圍，請自行核對。');
  return {candidates:candidates.sort((a,b)=>a.index-b.index||a.y-b.y),missed};
}
