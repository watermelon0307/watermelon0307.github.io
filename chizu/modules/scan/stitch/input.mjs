import {newId} from '../../../core/id.mjs';
import {seek,sampleVideo} from '../../chat/media.mjs';
import {assertImage,decode,encode,videoType} from '../image.mjs';
import {ensure,MAX_FILES,arrange} from './layout.mjs';
import {guard,sample,analyse,withMatcher} from './analyse.mjs';
import {route,consistent,movement} from './travel.mjs';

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
// seeked 有時比畫面合成早一幀。定位前先登記解碼通知，背景頁或沒有該介面的裝置仍能繼續。
async function decoded(video,t,live){
  let id,timer,frame;
  try{
    if(video.requestVideoFrameCallback){
      frame=new Promise(resolve=>{
        const next=(_,info)=>{
          if(!live()||Math.abs(info.mediaTime-t)<.125)resolve();
          else id=video.requestVideoFrameCallback(next);
        };
        id=video.requestVideoFrameCallback(next);
      });
    }
    await seek(video,t,live);
    guard(live);
    await Promise.race([frame||new Promise(resolve=>requestAnimationFrame(resolve)),
      new Promise(resolve=>{timer=setTimeout(resolve,128);})]);
    guard(live);
  }finally{
    clearTimeout(timer);
    if(id!=null)video.cancelVideoFrameCallback?.(id);
  }
}
function camera(video,live){
  const w=video.videoWidth,h=video.videoHeight;
  valid(w,h);
  if(w*h>16000000)throw Error('影片解析度太高，請先縮小。');
  const image=Object.assign(document.createElement('canvas'),{width:w,height:h});
  const g=image.getContext('2d',{alpha:false,willReadFrequently:true});
  if(!g)throw Error('裝置記憶體不足，請先縮小影片。');
  const area={x:0,y:0,w,h};
  // 在同一張定格上比對兩個方向並匯出，避免多次繪製 video 讀到下一個時間點。
  async function take(t,axis){
    await decoded(video,t,live);
    if(w!==video.videoWidth||h!==video.videoHeight)throw Error('影片尺寸有變化，請分段匯入。');
    g.drawImage(video,0,0,w,h);
    return {at:t,y:axis==='x'?null:sample(image,area,'y'),x:axis==='y'?null:sample(image,area,'x')};
  }
  async function snapshot(t){
    const blob=await encode(image,'image/png');
    guard(live);
    return item(blob,w,h,t);
  }
  return {take,snapshot,release:()=>{image.width=image.height=0;}};
}

// 先試跨過一段，再在間距太大時二分回頭取樣。輸出只留有用的靜止畫面，不帶音軌或影片。
async function rolling(movie,items,live,signal,progress){
  if(!movie.size)throw Error('影片檔案是空的。');
  return sampleVideo(movie,live,video=>withMatcher(live,signal,async test=>{
    const frames=[],distances=[],duration=video.duration;
    const {take,snapshot,release}=camera(video,live);
    try{
      let axis=null;
      const add=async t=>{
        if(frames.length+items.length>=MAX_FILES)throw Error('錄影需要超過 80 張畫面，請分段匯入。');
        frames.push(await snapshot(t));ensure([...items,...frames]);
      };
      const start=await take(0);
      await add(0);
      async function advance(a,t,depth,last){
        const b=await take(t,axis);
        const hit=await movement(a,b,axis,test);
        if(hit.still)return b;
        const distance=Math.abs(hit.delta||0),span=a[hit.axis]?.length;
        // 靜止後才開始捲動時，二分仍要檢查後半段，避免把整段移動當作跳頁。
        if((!distance||distance>span*.74)&&t-a.at>.152&&depth<5){
          const mid=await advance(a,(a.at+t)*.5,depth+1,true);
          if(mid.at!==a.at)return advance(mid,t,depth+1,last);
        }
        if(!last&&distance&&distance<span*.27)return a;
        if(hit.axis)axis=hit.axis;
        distances.push(hit.delta);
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
      return {...route(frames,distances),axis:axis||'y'};
    }finally{release();}
  }));
}
export async function intake(doc,files,live,signal,progress,sorted=true){
  guard(live);
  if(!files.length)return doc;
  const items=doc.items.slice(),film=files.some(f=>!f.blob&&videoType(f));
  if(film&&files.length!==1)throw Error('滾動錄影請一次匯入一部影片。');
  const record=film?await rolling(files[0],items,live,signal,progress):null;
  if(record)items.push(...record.primary);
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
  const next={...doc,items,...(record&&{mode:'smart',chat:record.axis==='y'})};
  const checked=await analyse(next.mode==='free'?arrange(next,'down',true):next,live,signal,progress);
  if(consistent(checked,doc.items.length,record))return checked;
  return analyse({...next,items:[...doc.items,...record.fallback]},live,signal,progress);
}
