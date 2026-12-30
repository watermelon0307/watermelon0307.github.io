import {pairKey,box,axisOf} from './layout.mjs';
import {guard,withMatcher,analyse,bits,identical} from './analyse.mjs';
import {proposals,sequence} from './sequence.mjs';

// 自動重排比單條接縫更保守。大量相同樣式的聊天氣泡可能在短區段看似吻合。
const useful=h=>!!(h?.matched&&!h.duplicate&&h.offset>0&&h.score>=.90);
const complete=(doc,axis=axisOf(doc))=>doc.items.every((f,i)=>{
  if(!i)return true;
  const h=doc.guesses[pairKey(doc.items[i-1],f,axis)];
  return h?.duplicate||useful(h);
});

async function distinct(items,live){
  const rows=[],groups=new Map();
  for(const f of items){
    guard(live);
    let match;
    const peers=groups.get(f.blob.size)||[];
    for(const row of peers)if(await identical(f,row[0],live)){match=row;break;}
    if(match)match.push(f);
    else{
      const row=[f];
      rows.push(row);peers.push(row);
      groups.set(f.blob.size,peers);
    }
  }
  return rows;
}
async function order(doc,groups,axis,test,live,progress,guesses){
  const items=groups.map(g=>g[0]),cross=axis==='y'?'w':'h',width=box(items[0])[cross];
  if(items.some(f=>box(f)[cross]!==width))return null;
  const strips=[];
  for(const item of items){
    const image=await bits(item,live);
    if(!image[axis])return null;
    strips.push(image[axis]);
  }
  guard(live);
  const pairs=proposals(strips),edges=[];
  for(let i=0;i<items.length;i++){
    progress('比對順序 '+(i+1)+' / '+items.length);
    const wanted=new Set(pairs[i]);
    if(i+1<items.length)wanted.add(i+1);
    for(const j of wanted){
      guard(live);
      const a=items[i],b=items[j],key=pairKey(a,b,axis);
      const options={chat:axis==='y'&&doc.chat,video:a.time!=null&&b.time!=null};
      let hit=guesses[key];
      if(!hit||hit.chat!==options.chat){
        hit={...await test(strips[i],strips[j],options),chat:options.chat};
        if(useful(hit))guesses[key]=hit;
      }
      if(useful(hit))edges.push({from:i,to:j,offset:hit.offset});
    }
  }
  return sequence(items.length,edges);
}

// 保留重複原件、遮罩與手動接縫。候選位移只用在這次排序，不寫入全部兩兩配對。
export async function byContent(doc,live,signal,progress=()=>{}){
  guard(live);
  if(doc.items.length<2||doc.mode==='free'||complete(doc))return doc;
  const groups=await distinct(doc.items,live);
  const axes=doc.mode!=='smart'?[axisOf(doc)]:doc.chat?['y']:['y','x'];
  const guesses={...doc.guesses};
  const indices=await withMatcher(live,signal,async test=>{
    let found=null;
    for(const axis of axes){
      const sorted=await order(doc,groups,axis,test,live,progress,guesses);
      if(!sorted)continue;
      if(found&&found.some((j,i)=>j!==sorted[i]))return null;
      found=sorted;
    }
    return found;
  });
  guard(live);
  if(!indices)return null;
  const items=indices.flatMap(i=>groups[i]);
  if(items.every((f,i)=>doc.items[i]===f))return doc;
  const next=await analyse({...doc,items,guesses},live,signal,progress);
  return complete(next)?next:null;
}
