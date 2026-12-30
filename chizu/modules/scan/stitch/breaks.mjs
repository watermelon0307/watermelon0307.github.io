import {guard} from './analyse.mjs';
import {paint,release,surface} from './paint.mjs';

// 從明暗或彩色背景都找得到段落間隔。跨越文字的一列通常有很多顏色變化，
// 比較相鄰樣本也能捕捉到只佔一小部分寬度的頁碼或單一筆劃。
export function quietLine({data,width,height},ideal,low,high){
  const step=Math.max(1,Math.floor(width/900));
  const energy=new Float64Array(height);
  for(let y=0;y<height;y++){
    const begin=y*width*4;
    let score=0;
    for(let x=0;x<width;x+=step){
      const i=begin+x*4,a=x===0?i:i-step*4,b=y===0?i:i-width*4;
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
async function boundary(art,out,ideal,low,high,live){
  const padding=4,top=Math.max(0,low-padding),bottom=Math.min(out.height,high+padding);
  const g=surface(out.width,bottom-top,true);
  try{
    await paint(g,art,{top,scale:out.scale},live);
    guard(live);
    return top+quietLine(g.getImageData(0,0,out.width,bottom-top),ideal-top,low-top,high-top);
  }finally{release(g.canvas);}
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
