import {newId} from '../../../core/id.mjs';
import {seek,sampleVideo} from '../../chat/media.mjs';
import {assertImage,decode,encode,videoType} from '../image.mjs';
import {ensure,MAX_FILES,arrange} from './layout.mjs';
import {guard,sample,analyse,withMatcher} from './analyse.mjs';

const valid=(w,h)=>{
  if(!Number.isSafeInteger(w)||!Number.isSafeInteger(h)||w<=0||h<=0)throw Error('圖片沒有可用的內容。');
  if(w*h>48000000||Math.max(w,h)>100000)throw Error('單張圖片超過 4,800 萬像素或邊長限制，請先縮小。');
};
const natural=new Intl.Collator('en',{numeric:true,sensitivity:'base'});
export function inOrder(files){
  return files.slice().sort((a,b)=>natural.compare(a.name,b.name));
}
function item(blob,width,height,time=null){
  valid(width,height);
  return {id:newId('strip'),blob,width,height,time,crop:null,masks:[]};
}
export async function picture(file,live){
  assertImage(file);
  const [w,h]=await decode(file,(_,w,h)=>[w,h]);
  guard(live);
  return item(file,w,h);
}
async function take(video,t,live){
  await seek(video,t,live);
  guard(live);
  const width=video.videoWidth,height=video.videoHeight;
  valid(width,height);
  if(width*height>16000000)throw Error('影片解析度太高，請先縮小。');
  return {at:t,rows:sample(video,{x:0,y:0,w:width,h:height})};
}
async function snapshot(v,time,live){
  await seek(v,time,live);
  guard(live);
  const w=v.videoWidth,h=v.videoHeight;
  const c=Object.assign(document.createElement('canvas'),{width:w,height:h});
  try{
    c.getContext('2d',{alpha:false}).drawImage(v,0,0);
    const blob=await encode(c,'image/png');
    guard(live);
    return item(blob,w,h,time);
  }finally{c.width=c.height=0;}
}

// 先試跨過一段，再在間距太大時二分回頭取樣。輸出只留有用的靜止畫面，不帶音軌或影片。
async function rolling(movie,items,live,signal,progress){
  if(!movie.size)throw Error('影片檔案是空的。');
  return sampleVideo(movie,live,video=>withMatcher(live,signal,async test=>{
    const frames=[],duration=video.duration;
    let forward=0,back=0;
    const add=async t=>{
      if(frames.length+items.length>=MAX_FILES)throw Error('錄影需要超過 80 張畫面，請分段匯入。');
      frames.push(await snapshot(video,t,live));ensure([...items,...frames]);
    };
    const start=await take(video,0,live);
    await add(0);
    const opt={chat:true,video:true};
    async function advance(a,t,depth,last){
      const b=await take(video,t,live);
      if(!a.rows||!b.rows)throw Error('這段影片無法自動比對，請改用擷取畫面。');
      const down=await test(a.rows,b.rows,opt);
      // 靜止後才開始捲動時，二分仍要檢查後半段，避免把整段移動當作跳頁。
      if(down.duplicate)return b;
      const up=!down.matched?await test(b.rows,a.rows,opt):null;
      const distance=down.offset||up?.offset;
      if((!distance||distance>a.rows.length*.74)&&t-a.at>.152&&depth<5){
        const mid=await advance(a,(a.at+t)*.5,depth+1,true);
        if(mid.at!==a.at)return advance(mid,t,depth+1,last);
      }
      if(!last&&distance&&distance<a.rows.length*.27)return a;
      if(down.matched)forward++;
      else if(up?.matched)back++;
      await add(t);
      return b;
    }
    let prev=start;
    const end=Math.max(0,duration-Math.min(.04,duration*.05));
    const steps=Math.max(1,Math.min(140,Math.ceil(end/.7)));
    for(let i=1;i<=steps;i++){
      progress('擷取錄影 '+i+' / '+steps);
      prev=await advance(prev,Math.min(end,i*end/steps),0,i===steps);
    }
    if(back>forward)frames.reverse();
    return frames;
  }));
}
export async function intake(doc,files,live,signal,progress,sorted=true){
  guard(live);
  if(!files.length)return doc;
  const items=doc.items.slice(),film=files.some(f=>!f.blob&&videoType(f));
  if(film&&files.length!==1)throw Error('滾動錄影請一次匯入一部影片。');
  if(film)items.push(...await rolling(files[0],items,live,signal,progress));
  else{
    if(items.length+files.length>MAX_FILES)throw Error('一次最多拼接 80 張圖片。');
    const ordered=sorted&&files.every(f=>!f.blob)?inOrder(files):files;
    let n=0;
    for(const file of ordered){
      guard(live);
      progress('處理圖片 '+(++n)+' / '+files.length);
      // 由影像工具帶來的是校對或遮蔽過的新圖，不重新讀取相機原件。
      const f=file.blob?item(file.blob,file.width,file.height,file.time):await picture(file,live);
      items.push(f);ensure(items);
    }
  }
  guard(live);
  const next={...doc,items,...(film&&{mode:'smart',chat:true})};
  return analyse(next.mode==='free'?arrange(next,'down',true):next,live,signal,progress);
}
