// 只壓縮橫向的取樣，捲動方向保留每一列。橫向長圖交換兩軸後走相同的比對。
// 重複圖案、整片純色或只在導覽列相似時，保留原圖，交給使用者看接縫。
export const BANDS=40;
const W=(BANDS-2)*3;

export function strip(rgba,length){
  if(rgba.length!==BANDS*length*4)throw Error('圖片尺寸無法比對。');
  const rgb=new Uint8Array(W*length);
  const edge=new Float32Array(length);
  for(let y=0;y<length;y++){
    let t=0;
    for(let x=0;x<BANDS-2;x++){
      const i=(y*BANDS+x+1)*4,j=y*W+x*3;
      for(let c=0;c<3;c++){
        const v=rgb[j+c]=rgba[i+c];
        if(y)t+=Math.min(70,Math.abs(v-rgb[j+c-W]));
      }
    }
    edge[y]=t/W;
  }
  return {length,rgb,edge};
}
function delta(a,b,x,y,fast){
  const stride=fast?7:1,end=x*W+W;
  let sum=0;
  for(let i=x*W,j=y*W;i<end;i+=stride,j+=stride)sum+=Math.min(72,Math.abs(a[i]-b[j]));
  return sum/(fast?Math.ceil(W/7):W);
}

// 固定的標題列、輸入框不參與接縫評分。它們不會從第一張頂端或最後一張底端移除。
function fixed(a,b,reverse,chat){
  if(a.length!==b.length)return 0;
  const length=a.length,limit=Math.floor(length*(chat ? .36 : .245));
  const margin=Math.max(2,Math.floor(length*.005));
  let reliable=0,streak=0;
  for(let k=0;k<limit;k++){
    const i=reverse?length-k-1:k;
    const d=delta(a.rgb,b.rgb,i,i,false);
    if(d<(chat?3:1.75)){
      reliable=k+1;streak=0;
    }else if(++streak>margin&&k>=(chat?length*.042:margin))break;
  }
  return reliable>margin?reliable:0;
}

function rates(a,b,d,first,last){
  let s=0,m=0,bad=0,n=0,detail=0,worst=0;
  const margin=d?Math.min(3,Math.max(1,Math.floor((last-first)*.05))):1;
  const left=first+margin,right=last-margin;
  for(let j=left;j<right;j++){
    const v=delta(a.rgb,b.rgb,j+d,j,false);
    const weight=(a.edge[j+d]+b.edge[j])*.5;
    s+=Math.max(0,v-.95);
    m+=weight;
    if(weight>.8)detail++;
    if(v>3.25)bad++;
    worst=Math.max(worst,v);
    n++;
  }
  const loss=s/(m+n*.3);
  return {n,loss,detail,worst,bad:bad/Math.max(1,n),error:s/Math.max(1,n),strength:m/Math.max(1,n)};
}
function enough(r){
  return r.detail>=Math.max(4,r.n*.008)&&r.strength>=.15;
}

// 先用每段內變化最大的一列投票，避免大量白底把短文字的錯位沖淡。
// 每個位移只讀固定數量的取樣，最後再完整驗證分數靠前的候選。
function candidates(a,b,top,endA,endB,minimum){
  const height=Math.min(endA-top,endB-top);
  const step=Math.max(2,Math.floor(height/55));
  const markers=[];
  for(let start=top+1;start<endB;start+=step){
    let k=start;
    for(let i=start+1;i<Math.min(start+step,endB);i++)if(b.edge[i]>b.edge[k])k=i;
    markers.push(k);
  }
  const best=[];
  let bound=Infinity;
  for(let offset=1;offset<=endA-top-minimum;offset++){
    const end=Math.min(endA-offset,endB);
    let loss=0,mass=0,count=0;
    for(const j of markers){
      if(j>=end)break;
      const i=j+offset;
      const diff=delta(a.rgb,b.rgb,i,j,true);
      const u=a.edge[i],v=b.edge[j];
      loss+=Math.max(0,diff-1.7)+Math.abs(u-v)*.3;
      mass+=1+u+v;
      count++;
    }
    if(!count||!mass)continue;
    const score=loss/mass+.0003*height/(end-top);
    if(score>=bound)continue;
    const k=best.findIndex(x=>x.score>score);
    best.splice(k===-1?best.length:k,0,{score,offset});
    if(best.length>18)best.pop();
    if(best.length===18)bound=best.at(-1).score;
  }
  return best;
}

// 接縫選在重疊區中央附近，避開筆畫和色塊邊緣。兩個切邊的差永遠等於位移。
function quiet(a,b,d,lo,hi){
  const mid=(lo+hi)*.5,span=hi-lo;
  let at=Math.round(mid),best=Infinity;
  const margin=Math.max(1,Math.floor(span*.21));
  for(let i=lo+margin;i<hi-margin;i++){
    const energy=(a.edge[i+d]+b.edge[i])*.5;
    const cost=energy+delta(a.rgb,b.rgb,i+d,i,false)*1.8+Math.abs(i-mid)/(span*.5);
    if(cost<best){at=i;best=cost;}
  }
  return at;
}
export function match(a,b,{chat=false,video=false}={}){
  const none={head:0,tail:0,matched:false,score:0};
  const size=Math.min(a.length,b.length);
  if(size<18)return none;
  if(a.length===b.length){
    const same=rates(a,b,0,0,size);
    if(enough(same)&&(same.worst===0||video&&same.worst<3&&same.error<.055)){
      // 圖片首尾亦須相同。時鐘或提示新增一行字時，寧可留著。
      const margin=Math.max(delta(a.rgb,b.rgb,0,0,false),delta(a.rgb,b.rgb,size-1,size-1,false));
      if(margin<=(video?1.5:0))return {...none,duplicate:true,score:1,matched:true};
    }
  }
  const top=fixed(a,b,false,chat),bottom=fixed(a,b,true,chat);
  const endA=a.length-bottom,endB=b.length-bottom;
  const min=Math.max(14,Math.min(180,Math.ceil(size*.055)));
  const checks=[];
  for(const {offset:d} of candidates(a,b,top,endA,endB,min)){
    const end=Math.min(endA-d,endB);
    const r=rates(a,b,d,top,end);
    if(!enough(r))continue;
    if(r.bad>(video ? .17 : .115)||r.error>(video?1.85:1.3)||r.loss>(video ? .42 : .32))continue;
    const penalty=r.bad*.8+r.loss+r.error*.1;
    checks.push({d,end,penalty});
  }
  checks.sort((x,y)=>x.penalty-y.penalty||x.d-y.d);
  if(!checks.length)return none;
  const {d,end,penalty}=checks[0];
  const rival=checks.find(c=>Math.abs(c.d-d)>2);
  if(rival&&rival.penalty<=penalty*1.25+.024)return {...none,ambiguous:true};
  if(endB<(endA-d)-1)return none; // 第二張停在第一張內，不能直接截掉後面的內容。
  const head=quiet(a,b,d,top,end);
  return {head,tail:a.length-head-d,matched:true,score:Math.max(.01,1-penalty),offset:d,top,bottom};
}
