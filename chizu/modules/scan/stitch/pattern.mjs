// 只比較截圖的局部像素，不推測人物或文字內容。先用差異最大的色塊排除空白，再核對圖案。
const distance=(a,b)=>Math.abs(a.r-b.r)+Math.abs(a.g-b.g)+Math.abs(a.b-b.b);
const difference=(p,i,s)=>Math.abs(p[i]-s.r)+Math.abs(p[i+1]-s.g)+Math.abs(p[i+2]-s.b);
const point=(p,i,x,y)=>({x,y,r:p[i],g:p[i+1],b:p[i+2]});
const MAX_HITS=320;
export function pattern({data,width:w,height:h}){
  if(w<8||h<8||w>512||h>512)throw Error('請框選 8 至 512 像素的頭像、名稱或圖案。');
  const samples=[],countX=Math.min(28,w),countY=Math.min(28,h);
  const average={r:0,g:0,b:0};
  for(let j=0;j<countY;j++)for(let i=0;i<countX;i++){
    const x=Math.floor((i+.5)*w/countX),y=Math.floor((j+.5)*h/countY);
    const s=point(data,(y*w+x)*4,x,y);
    samples.push(s);
    average.r+=s.r;average.g+=s.g;average.b+=s.b;
  }
  const n=samples.length;
  average.r/=n;average.g/=n;average.b/=n;
  const contrast=samples.reduce((v,s)=>v+distance(average,s),0)/n;
  if(contrast<17)throw Error('這一區太接近單色，請連同圖案的邊緣一起框選。');
  // 用不同顏色且分散的採樣點先比對，免得一整列氣泡都當作同一個圖案。
  const anchors=[];
  for(let i=0;i<7;i++){
    let best=null,score=-1;
    for(const p of samples){
      let min=Infinity;
      for(const q of anchors){
        const x=(p.x-q.x)/w,y=(p.y-q.y)/h;
        min=Math.min(min,Math.min(distance(p,q),240)+250*(x*x+y*y));
      }
      const value=i?min:distance(p,average);
      if(value>score){best=p;score=value;}
    }
    anchors.push(best);
  }
  // 由高反差開始，容許壓縮後的小量色差。
  samples.sort((a,b)=>distance(b,average)-distance(a,average));
  return {w,h,anchors,samples,budget:Math.min(30,contrast*.22)*n};
}
function add(found,next){
  // 同一圖案旁邊常有數個只差一個像素的候選，保留差異最小的一個。
  for(let i=found.length-1;i>=0;i--){
    const old=found[i];
    if(Math.abs(next.x-old.x)>=next.w*.6||Math.abs(next.y-old.y)>=next.h*.6)continue;
    if(next.cost<old.cost)found[i]=next;
    return;
  }
  checkCount(found.length+1);
  found.push(next);
}
export function checkCount(n){
  if(n<=MAX_HITS)return;
  throw Error('相近的圖案太多，請改框更有特色的範圍。');
}
export function search(tile,needle,found,ox=0,oy=0){
  const {w,h,anchors,samples,budget}=needle,{data,width,height}=tile;
  const offset=p=>4*(width*p.y+p.x),a=anchors.map(offset),b=samples.map(offset);
  const first=anchors[0];
  for(let y=0;y<=height-h;y++){
    check: for(let x=0,k=4*y*width;x<=width-w;x++,k+=4){
      if(difference(data,k+a[0],first)>102)continue;
      for(let i=1;i<a.length;i++)if(difference(data,k+a[i],anchors[i])>105)continue check;
      let cost=0,wrong=0;
      for(let i=0;i<b.length;i++){
        const d=difference(data,k+b[i],samples[i]);
        cost+=d;
        if(cost>budget||d>120&&++wrong>samples.length*.018)continue check;
      }
      add(found,{x:ox+x,y:oy+y,w,h,cost});
    }
  }
}
