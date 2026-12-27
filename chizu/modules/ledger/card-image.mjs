import {frame} from './card-frame.mjs';

// 即使尺寸很小也重新編碼，讓定位、相機和原始檔名留在裝置相簿。
export async function photoFile(file) {
  if(!file||file.size>25*1024*1024)throw Error('請選擇 25 MB 以內的相片。');
  if(!/^image\/(jpe?g|png|webp|heic|heif|avif|gif|bmp)$/i.test(file.type))
    throw Error('請選擇 JPG、PNG 或手機相片。');
  const url=URL.createObjectURL(file),img=new Image(),canvas=document.createElement('canvas');
  try{
    img.src=url;
    await img.decode();
    const w=img.naturalWidth,h=img.naturalHeight,scale=Math.min(1,2048/Math.max(w,h));
    if(!(w&&h))throw Error();
    canvas.width=Math.max(1,Math.round(w*scale));
    canvas.height=Math.max(1,Math.round(h*scale));
    const g=canvas.getContext('2d',{alpha:false});
    g.fillStyle='#fff6df';g.fillRect(0,0,canvas.width,canvas.height);
    g.drawImage(img,0,0,canvas.width,canvas.height);
    const draft=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.93));
    if(!draft)throw Error();
    return {draft,ratio:canvas.width/canvas.height,...frame()};
  }catch{
    throw Error('這張照片無法讀取，請改用 JPG 或 PNG。');
  }finally{
    URL.revokeObjectURL(url);canvas.width=canvas.height=0;
  }
}
