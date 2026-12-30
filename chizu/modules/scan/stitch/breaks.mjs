import {guard} from './analyse.mjs';
import {paint,release,surface} from './paint.mjs';

// 從明暗或彩色背景都找得到段落間隔。跨越文字的一列通常有很多顏色變化，
// 比較相鄰樣本也能捕捉到只佔一小部分寬度的頁碼或單一筆劃。
export function quietLine({data,width:w,height:h},ideal,low,high,axis='y'){
  const across=axis==='x',width=across?h:w,height=across?w:h;
  const dx=across?4*w:4,dy=across?4:4*w;
  const step=Math.max(1,Math.floor(width/900));
  const energy=new Float64Array(height);
  for(let y=0;y<height;y++){
    const begin=y*dy;
    let score=0;
    for(let x=0;x<width;x+=step){
      const i=begin+x*dx,a=x===0?i:i-step*dx,b=y===0?i:i-dy;
      const lateral=Math.abs(data[i]-data[a])+Math.abs(data[i+1]-data[a+1])+Math.abs(data[i+2]-data[a+2]);
      const vertical=Math.abs(data[i]-data[b])+Math.abs(data[i+1]-data[b+1])+Math.abs(data[i+2]-data[b+2]);
      score+=Math.max(0,Math.min(100,lateral)-8)+.24*Math.max(0,Math.min(80,vertical)-18);
    }
    energy[y]=score;
  }
  // 寧可稍微移動分頁點，也別剛好切在字的邊緣。整張都是照片時優先平均分配。
  let best=ideal,cost=Infinity;
  for(let y=low;y<=high;y++){
    let q=0;
    for(let j=-3;j<=2;j++)q+=energy[Math.max(0,Math.min(height-1,y+j))]*(j===-1||j===0?2:1);
    const value=q+Math.abs(y-ideal)*.7;
    if(value<cost){best=y;cost=value;}
  }
  return cost>width/step*65?ideal:best;
}
async function boundary(art,out,ideal,low,high,live,axis='y'){
  const padding=4,across=axis==='x',start=Math.max(0,low-padding);
  const end=Math.min(across?out.width:out.height,high+padding);
  const g=across?surface(end-start,out.height,true):surface(out.width,end-start,true);
  try{
    const offset=across?{left:start}:{top:start};
    await paint(g,art,{...offset,scale:out.scale},live);
    guard(live);
    const image=g.getImageData(0,0,g.canvas.width,g.canvas.height);
    return start+quietLine(image,ideal-start,low-start,high-start,axis);
  }finally{release(g.canvas);}
}

// 手動上下分割沿橫列找留白，左右分割直接讀直欄，不建立旋轉後的長圖。
export async function snapToSpace(art,out,at,min,max,live,axis='y'){
  const radius=60,low=Math.max(at-radius,min),high=Math.min(at+radius,max);
  if(low>=high||(axis==='x'?out.height:out.width)>14000)return at;
  return boundary(art,out,at,low,high,live,axis);
}

// 只繪製分頁點附近的小帶狀區，下一段從前一段的終點開始，不丟列也不重複。
// 指定高度或橫向分塊時，沿用原本的固定切法。
export async function* slices(art,out,live){
  const {parts,rows,cols,width,height,capacity,flow}=out;
  if(!flow||rows<=1||cols>1||height/rows<40){
    yield* parts;return;
  }
  const radius=Math.min(120,Math.floor(height/rows*.15));
  let top=0;
  for(let n=1;n<=rows;n++){
    guard(live);
    let end=height;
    if(n<rows){
      const ideal=Math.round(height*n/rows);
      // 前一段最多偏移一個搜尋半徑。當後面所剩空間不多，保留必要的最小頁高。
      const low=Math.max(top+1,height-(rows-n)*capacity,ideal-radius);
      const high=Math.min(height-(rows-n),top+capacity,ideal+radius);
      const target=Math.min(high,Math.max(low,ideal));
      end=low<high?await boundary(art,out,target,low,high,live):target;
      guard(live);
    }
    yield {left:0,top,w:width,h:end-top};
    top=end;
  }
}
