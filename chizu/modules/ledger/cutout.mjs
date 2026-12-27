// 從四角取樣，僅移除與邊緣連通的單色背景。物品內部的白色文字、圖案照常保留。
export function clearEdges({width:w,height:h,data:p},threshold=43) {
  const n=w*h;
  if(!n||n>2e6||p.length!==4*n)return false;
  const pixel=i=>[p[i*4],p[i*4+1],p[i*4+2]];
  const corners=[0,w-1,n-w,n-1].map(pixel);
  const distance=([r,g,b],[a,c,d])=>(r-a)**2+(g-c)**2+(b-d)**2;
  const limit=threshold*threshold;
  const cluster=corners.map(c=>corners.filter(x=>distance(x,c)<limit)).sort((a,b)=>b.length-a.length)[0];
  if(cluster.length<3)return false;
  const color=cluster[0].map((_,i)=>cluster.reduce((a,v)=>a+v[i],0)/cluster.length);
  const seen=new Uint8Array(n),q=new Uint32Array(n);
  let count=0;
  function push(i){
    if(seen[i])return;
    seen[i]=1;
    if(p[i*4+3]<8||distance(pixel(i),color)<=limit)q[count++]=i;
  }
  for(let x=0;x<w;x++){push(x);push(n-w+x);}
  for(let y=0;y<h;y++){push(y*w);push(y*w+w-1);}
  for(let j=0;j<count;j++){
    const i=q[j];
    if(i>=w)push(i-w);
    if(i<n-w)push(i+w);
    if(i%w)push(i-1);
    if(i%w<w-1)push(i+1);
  }
  if(count>=n*.997||count<n*.025)return false;
  for(let k=0;k<count;k++)p[q[k]*4+3]=0;
  return true;
}
