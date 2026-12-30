// 只有整串有唯一方向、每一對相鄰圖片均有可靠接縫，才允許自動重排。
// 一組圖裡混有不同對話、週期圖案或彼此矛盾的位移時，保留使用者原來的順序。
export function sequence(count,edges){
  const nodes=Array.from({length:count},()=>({incoming:0,next:new Map()}));
  for(const {from,to,offset} of edges){
    if(from===to||!nodes[from]||!nodes[to]||!(offset>0))return null;
    if(!nodes[from].next.has(to))nodes[to].incoming++;
    nodes[from].next.set(to,offset);
  }
  const order=[],at=new Map();
  let position=0;
  while(order.length<count){
    let pick=-1;
    for(const [i,node] of nodes.entries())if(node.incoming===0){
      if(pick>=0)return null;
      pick=i;
    }
    if(pick<0)return null;
    const prev=order.at(-1);
    if(prev!=null){
      const gap=nodes[prev].next.get(pick);
      if(!gap)return null;
      position+=gap;
    }
    at.set(pick,position);
    order.push(pick);
    nodes[pick].incoming=-1;
    for(const j of nodes[pick].next.keys())nodes[j].incoming--;
  }
  return edges.some(e=>Math.abs(at.get(e.to)-at.get(e.from)-e.offset)>1)?null:order;
}

// 大批次先從有線條的列找同一段內容，再交給完整接縫比對。
// 只靠取樣不能決定兩張圖相同，也不能根據檔案日期或顏色刪圖。
function features({edge,rgb,length}){
  const stride=rgb.length/length,rows=[];
  for(let y=1;y<length-1;y++)
    if(edge[y]>=.8&&edge[y]>edge[y-1]&&edge[y]>=edge[y+1])rows.push(y);
  if(rows.length>720)rows.sort((a,b)=>edge[b]-edge[a]);
  return rows.slice(0,720).map(y=>{
    let key='';
    for(let start=0;start<stride;start+=12){
      let total=0;
      const end=Math.min(stride,start+12);
      for(let k=start;k<end;k++)total+=rgb[y*stride+k];
      key+=String.fromCharCode(65+Math.round(total/(end-start)/12));
    }
    return {key,y};
  });
}

export function proposals(strips){
  const n=strips.length;
  if(n<=6)return strips.map((_,i)=>strips.map((_,j)=>j).filter(j=>j!==i));
  const lines=new Map();
  for(const [i,s] of strips.entries())for(const {key,y} of features(s)){
    const list=lines.get(key);
    // 導覽列和同一底色在很多位置出現，對排序沒有幫助。
    if(list===null)continue;
    if(!list)lines.set(key,[{i,y}]);
    else if(list.length>=18)lines.set(key,null);
    else list.push({i,y});
  }
  const votes=strips.map(()=>new Map());
  for(const list of lines.values()){
    if(!list||list.length<2)continue;
    for(const a of list)for(const b of list){
      const d=a.y-b.y;
      if(d<=0||a.i===b.i)continue;
      const next=votes[a.i],key=b.i*32768+d;
      next.set(key,(next.get(key)||0)+1);
    }
  }
  return votes.map((table,i)=>{
    const best=new Map();
    for(const [key,count] of table){
      const target=Math.floor(key/32768);
      if(count>=2&&count>(best.get(target)||0))best.set(target,count);
    }
    const likely=[...best.keys()].sort((a,b)=>best.get(b)-best.get(a)).slice(0,5);
    // 檔案編號正好反向時也比對相鄰兩張，低畫質截圖即使顏色有偏差也可使用。
    if(i&&!likely.includes(i-1))likely.push(i-1);
    return likely;
  });
}
