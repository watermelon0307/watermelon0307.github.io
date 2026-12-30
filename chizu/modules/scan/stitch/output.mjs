import {LIMIT,MAX_SIDE} from '../model.mjs';
import {slices} from './breaks.mjs';
import {SIDE,AREA,MAX_PARTS,withGrid,scaled} from './partitions.mjs';
import {pagesPDF} from '../output.mjs';
import {guard} from './analyse.mjs';
import {paint,release,surface} from './paint.mjs';

export const defaults=()=>({format:'png',quality:'original',width:'',split:''});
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
  const spec={width,height,scale,format,mime:names[format],quality};
  if(config.grid)return withGrid(spec,scaled(config.grid,width,height));
  // 雙向安全上限。較長的邊能保留到 14,000 px，對應的另一邊由像素總量決定。
  let tw=Math.min(width,SIDE),th=Math.min(height,SIDE);
  if(split!=='')th=Math.min(th,+split);
  if(format==='pdf'&&split==='')th=Math.min(th,Math.max(1,Math.floor(tw*842/595)));
  if(tw*th>AREA){
    if(height>width||split!==''&&th<=Math.floor(AREA/Math.min(tw,1024)))th=Math.max(1,Math.floor(AREA/tw));
    else tw=Math.max(1,Math.floor(AREA/th));
  }
  const rows=Math.ceil(height/th),cols=Math.ceil(width/tw);
  if(rows*cols>MAX_PARTS)throw Error('分段過多，請加大分段高度或縮小寬度。');
  const parts=[];
  for(let top=0;top<height;top+=th)for(let left=0;left<width;left+=tw)
    parts.push({left,top,w:Math.min(tw,width-left),h:Math.min(th,height-top)});
  const ext=parts.length>1&&format!=='pdf'?'zip':format;
  return {...spec,parts,rows,cols,ext,
    capacity:th,flow:split===''&&config.flow!==false};
}
// 給文字辨識的頁面限制和下載不同。優先保留寬度，避免把整張長圖壓成看不清字的細條。
export function readerPlan(art,config){
  const base=plan(art,config);
  if(config.grid){
    if(base.parts.length>LIMIT||base.parts.some(p=>p.w>MAX_SIDE||p.h>MAX_SIDE))
      throw Error('影像工具最多放 24 張，單邊最多 2,400 像素。請調整分段。');
    return {...base,format:'png',mime:names.png,ext:base.parts.length>1?'zip':'png'};
  }
  const width=Math.min(MAX_SIDE,base.width,Math.floor(MAX_SIDE*LIMIT*art.width/art.height));
  if(width<1)throw Error('長圖過長，請分批拼接。');
  const height=Math.max(1,Math.round(art.height*(width/art.width)));
  const split=config.split===''?Math.ceil(height/Math.ceil(height/MAX_SIDE)):Math.min(MAX_SIDE,+config.split);
  const out=plan(art,{...config,format:'png',width,split});
  if(out.parts.length>LIMIT)throw Error('成品超過 24 張，請加大分段高度或縮小寬度。');
  return {...out,capacity:MAX_SIDE,flow:config.split===''&&config.flow!==false};
}

async function encode(canvas,type,quality){
  const blob=await new Promise(ok=>canvas.toBlob(ok,type,quality));
  if(!blob||!blob.size||blob.type!==type)throw Error('此裝置無法儲存該格式或尺寸，請改用 PNG 或縮小圖片。');
  return blob;
}
// 同一批小切片共享一次解碼與縮放。整批像素和任一邊都有上限，長圖仍逐塊處理。
// 先畫到共用畫布再按整數座標取出，避免瀏覽器重採樣時在切點兩側出現不同色階。
async function* batches(art,out,live){
  const limit=4000000;
  let batch;
  for await(const part of slices(art,out,live)){
    guard(live);
    const {left,top,w,h}=part;
    if(batch){
      const width=Math.max(batch.w,left+w-batch.left),height=Math.max(batch.h,top+h-batch.top);
      if(left>=batch.left&&width<=SIDE&&height<=SIDE&&width*height<=limit){
        batch.w=width;batch.h=height;
        batch.tiles.push(part);
        continue;
      }
      yield batch;
    }
    batch={left,top,w,h,tiles:[part]};
  }
  if(batch)yield batch;
}

export async function* rasterPages(art,out,live,progress){
  const sharp=art.style.sharp||out.quality==='hd',margin=sharp?2:0;
  const scene=sharp?{...art,style:{...art.style,sharp:true}}:art;
  const type=out.format==='pdf'?'image/jpeg':out.mime;
  const quality=out.quality==='small'?.76:out.quality==='hd'?.98:.96;
  let n=0;
  for await(const batch of batches(art,out,live)){
    const {w,h,left,top,tiles}=batch;
    guard(live);
    const g=surface(w+2*margin,h+2*margin,sharp);
    try{
      progress('製作圖片 '+(n+1)+' / '+out.parts.length);
      guard(live);
      await paint(g,scene,{left:left-margin,top:top-margin,scale:out.scale},live);
      for(const tile of tiles){
        if(tile!==tiles[0])progress('製作圖片 '+(n+1)+' / '+out.parts.length);
        guard(live);
        let blob;
        if(margin||tiles.length>1){
          const page=surface(tile.w,tile.h);
          try{
            page.drawImage(g.canvas,left-margin-tile.left,top-margin-tile.top);
            blob=await encode(page.canvas,type,quality);
          }finally{release(page.canvas);}
        }else blob=await encode(g.canvas,type,quality);
        guard(live);
        n++;
        yield {width:tile.w,height:tile.h,blob};
      }
    }finally{release(g.canvas);}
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
  let bytes=0,n=0;
  for await(const item of rasterPages(art,out,live,progress)){
    bytes+=item.blob.size;
    if(bytes>256000000)throw Error('輸出超過 256 MB，請改用壓縮或分批儲存。');
    if(pack)await pack.push('long-stitch-'+String(n+1).padStart(3,'0')+'.'+out.format,item.blob);
    else list.push(item);
    n++;
  }
  guard(live);
  const blob=pdf?await pagesPDF(list,live):pack?pack.blob():list[0].blob;
  guard(live);
  return new File([blob],'long-stitch.'+out.ext,{type:blob.type});
}
