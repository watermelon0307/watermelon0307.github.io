import {decode} from '../image.mjs';
import {extendMasks} from './masks.mjs';
import {BANDS,strip,match} from './match.mjs';
import {box,pairKey,imageKey} from './layout.mjs';

export const guard=live=>{if(!live())throw new DOMException('操作已停止','AbortError');};
const strips=new WeakMap();
export function sample(image,source,axis='y'){
  const {x,y,w,h}=source,side=axis==='y'?h:w;
  // 異常長的單張原圖仍可匯出及分割；未能完整抽樣時不自動刪除任何部分。
  if(side<18||side>16384)return null;
  // 高品質雙向縮圖有時會連沒有縮放的軸一起平滑。移動奇數列時，相同台詞會落在不同半像素上。
  // 保持原列，沿另一軸各取四點平均，讓不同捲動距離共用完全相同的座標。
  const width=BANDS*4;
  const canvas=Object.assign(document.createElement('canvas'),{width,height:side});
  try{
    const g=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
    if(!g)return null;
    g.fillStyle='#fff';g.fillRect(0,0,width,side);
    g.imageSmoothingEnabled=false;
    if(axis==='x')g.setTransform(0,1,1,0,0,0);
    g.drawImage(image,x,y,w,h,0,0,axis==='x'?w:width,axis==='x'?width:h);
    const data=g.getImageData(0,0,width,side).data;
    for(let i=0,j=0;i<data.length;i+=16,j+=4){
      for(let c=0;c<3;c++)data[j+c]=(data[i+c]+data[i+4+c]+data[i+8+c]+data[i+12+c]+2)>>2;
    }
    return strip(data.subarray(0,width*side),side);
  }finally{canvas.width=canvas.height=0;}
}
export async function bits(item,live){
  const key=imageKey(item);
  const prev=strips.get(item.blob);
  if(prev?.key===key)return prev;
  const result=await decode(item.blob,bmp=>{
    guard(live);
    const src=box(item);
    return {key,y:sample(bmp,src,'y'),x:sample(bmp,src,'x')};
  });
  guard(live);
  strips.set(item.blob,result);
  return result;
}

// 同一批只啟動一個背景比對。介面停止或帳號變動後，已排隊的結果不得再寫入草稿。
export async function withMatcher(live,signal,run){
  let worker,call;
  const close=()=>{worker?.terminate();worker=null;};
  const cancel=()=>{close();call?.reject(new DOMException('操作已停止','AbortError'));};
  guard(live);
  try{
    worker=new Worker(new URL('./worker.mjs',import.meta.url),{type:'module',name:'chizu-stitch'});
    worker.onmessage=e=>{call?.resolve(e.data);call=null;};
    worker.onerror=e=>{e.preventDefault();close();call?.resolve(null);call=null;};
  }catch{close();}
  signal?.addEventListener('abort',cancel,{once:true});
  async function test(a,b,options){
    guard(live);
    if(!a||!b)return {head:0,tail:0,score:0,matched:false};
    if(worker){
      const hit=await new Promise((resolve,reject)=>{
        call={resolve,reject};
        try{worker.postMessage({a,b,options});}catch{close();call=null;resolve(null);}
      });
      guard(live);
      if(hit)return hit;
    }
    await new Promise(ok=>setTimeout(ok,0));
    guard(live);
    return match(a,b,options);
  }
  try{return await run(test);}
  finally{signal?.removeEventListener('abort',cancel);close();}
}
// 取樣可能剛好略過角落的新訊息。靜態圖只有在原始位元組和裁切範圍都相同才整張略過。
// 同時可辨識沒有線條可供比對的純色連拍，並限制一次比對的記憶體用量。
export async function identical(a,b,live){
  const x=box(a),y=box(b);
  if(x.x!==y.x||x.y!==y.y||x.w!==y.w||x.h!==y.h||a.blob.size!==b.blob.size)return false;
  if(a.blob===b.blob)return true;
  const step=256*1024;
  for(let offset=0;offset<a.blob.size;offset+=step){
    guard(live);
    const [u,v]=await Promise.all([a,b].map(async f=>new Uint8Array(await f.blob.slice(offset,offset+step).arrayBuffer())));
    for(let i=0;i<u.length;i++)if(u[i]!==v[i])return false;
  }
  return true;
}
export async function analyse(doc,live,signal,progress=()=>{}){
  const {items,chat}=doc;
  if(!items.length)return {...doc,axis:'y',guesses:{}};
  if(items.length===1)return {...doc,guesses:{},axis:'y'};
  const scores={y:0,x:0},guesses={};
  return withMatcher(live,signal,async test=>{
    for(let i=1;i<items.length;i++){
      guard(live);
      const a=items[i-1],b=items[i];
      progress('比對接縫 '+i+' / '+(items.length-1));
      let exact;
      for(const axis of ['y','x']){
        const key=pairKey(a,b,axis),cross=axis==='y'?'w':'h';
        if(box(a)[cross]!==box(b)[cross])continue;
        const options={chat:!!(axis==='y'&&chat),video:a.time!=null&&b.time!=null};
        let hit=doc.guesses[key];
        if(!hit||hit.chat!==options.chat){
          exact??=await identical(a,b,live);
          if(exact)hit={matched:true,duplicate:true,score:1,head:0,tail:0,chat:options.chat};
          else{
            const sa=await bits(a,live),sb=await bits(b,live);
            const value=await test(sa[axis],sb[axis],options);
            hit=value.duplicate&&!options.video?{matched:false,score:0,chat:options.chat}:{...value,chat:options.chat};
          }
        }
        guesses[key]=hit;
        if(hit.matched&&!hit.duplicate)scores[axis]+=hit.score;
      }
    }
    return extendMasks({...doc,guesses,axis:!chat&&scores.x>scores.y?'x':'y'});
  });
}
