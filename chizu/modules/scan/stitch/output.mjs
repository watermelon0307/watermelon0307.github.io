import {pagesPDF} from '../output.mjs';
import {guard} from './analyse.mjs';
import {paint,release,surface} from './paint.mjs';

export const defaults=()=>({format:'png',quality:'original',width:'',split:''});
const SIDE=14000,AREA=12000000;
const names={png:'image/png',jpg:'image/jpeg',webp:'image/webp',pdf:'application/pdf'};

export function plan(art,config){
  if(!art.layers.length)throw Error('請先加入圖片。');
  const {format,quality,split}=config;
  if(!Object.hasOwn(names,format))throw Error('無法使用這個格式。');
  const factor=quality==='hd'?1.5:quality==='small'?.7:1;
  const width=config.width===''?Math.max(1,Math.round(art.width*factor)):Number(config.width);
  if(!Number.isSafeInteger(width)||width<1||width>4000000)throw Error('請填入有效的圖片寬度。');
  if(split!==''&&(!Number.isSafeInteger(+split)||+split<1))throw Error('分段高度請填入正整數。');
  const scale=width/art.width,height=Math.max(1,Math.round(art.height*scale));
  if(width*height>480000000||scale>8)throw Error('輸出尺寸太大，請改用較小的寬度。');
  // 雙向安全上限。較長的邊能保留到 14,000 px，對應的另一邊由像素總量決定。
  let tw=Math.min(width,SIDE),th=Math.min(height,SIDE);
  if(split!=='')th=Math.min(th,+split);
  if(format==='pdf'&&split==='')th=Math.min(th,Math.max(1,Math.floor(tw*842/595)));
  if(tw*th>AREA){
    if(height>width||split!==''&&th<=Math.floor(AREA/Math.min(tw,1024)))th=Math.max(1,Math.floor(AREA/tw));
    else tw=Math.max(1,Math.floor(AREA/th));
  }
  const rows=Math.ceil(height/th),cols=Math.ceil(width/tw);
  if(rows*cols>320)throw Error('分段過多，請加大分段高度或縮小寬度。');
  const parts=[];
  for(let top=0;top<height;top+=th)for(let left=0;left<width;left+=tw)
    parts.push({left,top,w:Math.min(tw,width-left),h:Math.min(th,height-top)});
  const ext=parts.length>1&&format!=='pdf'?'zip':format;
  return {width,height,scale,parts,rows,cols,format,ext,mime:names[format],quality};
}
async function encode(canvas,type,quality){
  const blob=await new Promise(ok=>canvas.toBlob(ok,type,quality));
  if(!blob||!blob.size||blob.type!==type)throw Error('此裝置無法儲存該格式或尺寸，請改用 PNG 或縮小圖片。');
  return blob;
}
async function raster(art,out,part,live){
  const {w,h,left,top}=part,sharp=art.style.sharp||out.quality==='hd';
  const margin=sharp?2:0;
  let g,clean;
  try{
    g=surface(w+2*margin,h+2*margin,sharp);
    await paint(g,sharp?{...art,style:{...art.style,sharp:true}}:art,
      {left:left-margin,top:top-margin,scale:out.scale},live);
    guard(live);
    if(margin){
      clean=surface(w,h);
      clean.drawImage(g.canvas,-margin,-margin);
      release(g.canvas);g=null;
    }
    const type=out.format==='pdf'?'image/jpeg':out.mime;
    const blob=await encode((clean||g).canvas,type,out.quality==='small'?.76:out.quality==='hd'?.98:.96);
    return {width:w,height:h,blob};
  }finally{
    if(g)release(g.canvas);
    if(clean)release(clean.canvas);
  }
}
async function archive(){
  const lib=await import('../../../../vendor/fflate/fflate.umd.js');
  const {Zip,ZipPassThrough}=lib.default||globalThis.fflate;
  const chunks=[];
  let fail;
  const zip=new Zip((err,bytes)=>{if(err)fail=err;else chunks.push(bytes);});
  return {
    async push(name,blob){
      const stream=new ZipPassThrough(name);
      zip.add(stream);
      stream.push(new Uint8Array(await blob.arrayBuffer()),true);
      if(fail)throw fail;
    },
    blob(){
      zip.end();
      if(fail)throw fail;
      return new Blob(chunks,{type:'application/zip'});
    }
  };
}
export async function render(art,out,live=()=>true,progress=()=>{}){
  guard(live);
  const pdf=out.format==='pdf',pack=out.ext==='zip'?await archive():null;
  const list=[];
  let bytes=0;
  for(const [n,part] of out.parts.entries()){
    guard(live);
    progress('製作圖片 '+(n+1)+' / '+out.parts.length);
    const item=await raster(art,out,part,live);
    guard(live);
    bytes+=item.blob.size;
    if(bytes>256000000)throw Error('輸出超過 256 MB，請改用壓縮或分批儲存。');
    if(pack)await pack.push('long-stitch-'+String(n+1).padStart(3,'0')+'.'+out.format,item.blob);
    else list.push(item);
  }
  guard(live);
  const blob=pdf?await pagesPDF(list,live):pack?pack.blob():list[0].blob;
  guard(live);
  return new File([blob],'long-stitch.'+out.ext,{type:blob.type});
}
