import {newId} from '../../core/id.mjs';
import {MAX_INPUT,scaled,pixels} from './model.mjs';

export const imageType=file=>file.type.startsWith('image/')||/\.(?:jpe?g|png|webp|bmp|heic|heif|avif|gif)$/i.test(file.name);
export const videoType=file=>file.type.startsWith('video/')||/\.(?:mp4|mov|m4v|webm|ogv)$/i.test(file.name);

export function assertImage(file){
  if(!imageType(file)||/svg|xml/i.test(file.type)||/\.svgz?$/i.test(file.name))throw Error('請選用照片或點陣圖，例如 JPG、PNG。');
  if(!file.size||file.size>MAX_INPUT)throw Error('一張照片最多 32 MB，請縮小後重試。');
}

export async function decode(file,paint){
  let bmp,url;
  try{
    if(globalThis.createImageBitmap){
      try{bmp=await createImageBitmap(file,{imageOrientation:'from-image'});}catch{/* 部分裝置只能由 img 讀取相機照片 */}
    }
    if(!bmp){
      const img=new Image();
      url=URL.createObjectURL(file);
      img.src=url;
      try{await img.decode();}catch{throw Error('圖片打不開，請改用 JPG 或 PNG。');}
      bmp=img;
    }
    if(!bmp.width||!bmp.height)throw Error('圖片沒有可用的內容。');
    return await paint(bmp,bmp.naturalWidth||bmp.width,bmp.naturalHeight||bmp.height);
  }finally{
    bmp?.close?.();
    if(url)URL.revokeObjectURL(url);
  }
}

function surface(width,height){
  const canvas=Object.assign(document.createElement('canvas'),{width,height});
  const ctx=canvas.getContext('2d',{alpha:false});
  if(!ctx)throw Error('裝置記憶體不足，請先匯出部分圖片。');
  ctx.fillStyle='#fff';
  ctx.fillRect(0,0,width,height);
  ctx.imageSmoothingQuality='high';
  return ctx;
}
export async function encode(canvas,format='image/jpeg'){
  const blob=await new Promise(ok=>canvas.toBlob(ok,format,.94));
  if(!blob?.size||blob.type!==format)throw Error('無法匯出圖片，請試試較小的尺寸。');
  return blob;
}

// 解碼後只保留當下可見的像素，不把定位、拍攝資料、檔名或動圖其他畫格帶進工作室。
async function flatten(source,w,h,format){
  const [width,height]=scaled(w,h);
  const g=surface(width,height);
  try{
    g.drawImage(source,0,0,width,height);
    let blob=await encode(g.canvas,format);
    if(format==='image/png'&&blob.size>5000000)blob=await encode(g.canvas);
    return {blob,width,height};
  }finally{g.canvas.width=g.canvas.height=0;}
}
const create=(image,meta)=>({
  id:newId('scan'),...image,checked:true,time:null,text:'',hidden:false,...meta
});
export async function photo(file,name){
  assertImage(file);
  const image=await decode(file,(bmp,w,h)=>flatten(bmp,w,h,file.type==='image/png'?'image/png':'image/jpeg'));
  return create(image,{name});
}
export async function still(video,name,time){
  if(video.seeking||video.readyState<2||!video.videoWidth||!video.videoHeight)
    throw Error('畫面還沒準備好，請稍後再試。');
  const image=await flatten(video,video.videoWidth,video.videoHeight,'image/jpeg');
  return create(image,{name,time});
}
export async function jpeg(blob){
  if(blob.type==='image/jpeg')return blob;
  return decode(blob,async(bmp,w,h)=>(await flatten(bmp,w,h,'image/jpeg')).blob);
}

export async function changeImage(page,kind,rects=[]){
  if(!['crop','hide','rotate'].includes(kind))throw Error('不支援這項編輯。');
  if((kind==='crop'&&rects.length!==1)||(kind==='hide'&&!rects.length))throw Error('請先選取範圍。');
  return decode(page.blob,async(bmp,w,h)=>{
    const turn=kind==='rotate',hide=kind==='hide';
    const box=kind==='crop'?pixels(rects[0],w,h):{x:0,y:0,width:w,height:h};
    const width=turn?h:box.width,height=turn?w:box.height;
    const g=surface(width,height);
    try{
      if(turn){g.translate(width,0);g.rotate(Math.PI/2);}
      g.drawImage(bmp,box.x,box.y,box.width,box.height,0,0,box.width,box.height);
      if(hide){
        g.fillStyle='#17191b';
        for(const rect of rects){
          const r=pixels(rect,w,h,true);
          g.fillRect(r.x-1,r.y-1,r.width+2,r.height+2);
        }
      }
      // 遮罩經過扁平化且不使用有損壓縮，不能從下載的影像移除。舊的辨識文字也要一併清掉。
      const blob=await encode(g.canvas,hide||page.hidden?'image/png':page.blob.type);
      return {...page,width,height,blob,hidden:page.hidden||hide,localOCR:turn&&!!page.localOCR,text:turn?page.text:''};
    }finally{g.canvas.width=g.canvas.height=0;}
  });
}
