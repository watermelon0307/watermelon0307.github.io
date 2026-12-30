// 水平和垂直切點用整數輸出像素表示。所有分段共用同一組座標，前一段的終點就是下一段的起點。
export const SIDE=14000,AREA=12000000,MAX_PARTS=320;
export const count=({x,y})=>(x.length-1)*(y.length-1);
const between=(n,lo,hi)=>Math.max(lo,Math.min(hi,Math.round(n)));
const longest=a=>a.slice(1).reduce((length,v,i)=>Math.max(length,v-a[i]),0);

export function gridFor(out,parts=out.parts){
  const x=[0],y=[0];
  for(const p of parts){
    if(!p.top)x.push(p.left+p.w);
    if(!p.left)y.push(p.top+p.h);
  }
  return {x,y};
}
function validate(list,length){
  if(!Array.isArray(list)||list.length<2||list.length>MAX_PARTS+1||list[0]!==0||list.at(-1)!==length||
     Array.from(list).some((v,i)=>!Number.isSafeInteger(v)||(i&&v<=list[i-1])))throw Error('請重新設定分界。');
}
function safe(grid){
  if(count(grid)>MAX_PARTS)throw Error('分段過多，請移除部分分界。');
  const w=longest(grid.x),h=longest(grid.y);
  if(w>SIDE||h>SIDE||w*h>AREA)throw Error('單段過大，請保留這條分界或縮小寬度。');
}
// 始終以使用者最後一次套用的座標換算，連續改寬度不會累積四捨五入誤差。
export function scaled(grid,width,height){
  const fit=(lines,size)=>{
    // 兩軸繪製時共用寬度比例，整張圖的總高度只在末行取整。
    const end=Array.isArray(lines)?lines.at(-1):0;
    validate(lines,end);
    if(end===size)return lines;
    const n=lines.length-1;
    if(n>size)throw Error('圖片太小，請加大寬度或重設分段。');
    const out=[0];
    for(let i=1;i<n;i++)out.push(between(width*lines[i]/grid.x.at(-1),out[i-1]+1,size-(n-i)));
    out.push(size);
    return out;
  };
  return {x:fit(grid.x,width),y:fit(grid.y,height)};
}
export function withGrid(out,grid){
  validate(grid.x,out.width);validate(grid.y,out.height);safe(grid);
  const {x,y}=grid,parts=[];
  for(let r=1;r<y.length;r++)for(let c=1;c<x.length;c++){
    parts.push({left:x[c-1],top:y[r-1],w:x[c]-x[c-1],h:y[r]-y[r-1]});
  }
  const ext=parts.length>1&&out.format!=='pdf'?'zip':out.format;
  return {...out,ext,parts,rows:y.length-1,cols:x.length-1,flow:false};
}
export function range(grid,axis,index){
  const line=grid[axis],cross=grid[axis==='x'?'y':'x'];
  if(!Number.isInteger(index)||index<1||index>=line.length-1)return null;
  const cap=Math.min(SIDE,Math.floor(AREA/longest(cross)));
  const a=line[index-1],b=line[index+1];
  return {min:Math.max(a+1,b-cap),max:Math.min(b-1,a+cap)};
}
export function moved(grid,axis,index,value){
  const bound=range(grid,axis,index);
  if(!bound||!Number.isFinite(value))return grid;
  const at=between(value,bound.min,bound.max);
  const lines=grid[axis].slice();
  if(at===lines[index])return grid;
  lines[index]=at;
  return {...grid,[axis]:lines};
}
export function removed(grid,axis,index){
  if(!range(grid,axis,index))return grid;
  const next={...grid,[axis]:grid[axis].filter((_,i)=>i!==index)};
  safe(next);
  return next;
}

// 預覽中央適合就直接切開。若剛好停在舊分界，把最長的分段對半切。
export function added(grid,axis,position){
  const lines=grid[axis].slice();
  let at=Math.round(position),index=lines.findIndex(v=>v>at);
  if(index<=0||!Number.isFinite(at)||at<=lines[index-1]||Math.min(lines[index]-at,at-lines[index-1])<8){
    const n=longest(lines);
    if(n<2)throw Error('沒有可再分割的範圍。');
    index=lines.findIndex((v,i)=>i>0&&v-lines[i-1]===n);
    at=lines[index-1]+Math.floor(n/2);
  }
  lines.splice(index,0,at);
  const next={...grid,[axis]:lines};
  safe(next);
  return {grid:next,index};
}
