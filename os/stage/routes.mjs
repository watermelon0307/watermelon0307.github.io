// Longest path layout for playable stories. During editing a broken link,
// cycle or unreachable draft must still be selectable in the graph.
export function structure(scenes) {
  const ids=new Map(scenes.map((s,i)=>[s.id,i]));
  const nodes=scenes.map(({exit,choices},index)=>({
    index,edges:exit==='choose'?choices.map(c=>ids.get(c.to)):
      exit==='next'&&index+1<scenes.length?[index+1]:[],
    end:exit==='end'||exit==='next'&&index===scenes.length-1,
    incoming:0,level:0,reachable:false,sort:false
  }));
  for(const v of nodes)for(const id of v.edges)if(nodes[id])nodes[id].incoming++;
  const reachable=[nodes[0]];
  for(const v of reachable) {
    if(v.reachable)continue;
    v.reachable=true;
    for(const id of v.edges)if(nodes[id]&&!nodes[id].reachable)reachable.push(nodes[id]);
  }
  const queue=nodes.filter(x=>!x.incoming);
  for(const v of queue){
    v.sort=true;
    for(const id of v.edges) {
      const n=nodes[id];if(!n)continue;
      n.level=Math.max(n.level,v.level+1);
      if(!--n.incoming)queue.push(n);
    }
  }
  const overflow=Math.max(0,...nodes.filter(x=>x.reachable&&x.sort).map(x=>x.level))+1;
  for(const v of nodes)if(!v.reachable||!v.sort)v.level=overflow;
  const cols=Array.from({length:Math.max(...nodes.map(x=>x.level))+1},()=>[]);
  for(const v of nodes)cols[v.level].push(v);
  const height=Math.max(...cols.map(c=>c.length))*76+10;
  for(let i=0;i<cols.length;i++){
    const c=cols[i],pad=(height-c.length*76)/2;
    c.forEach((v,j)=>Object.assign(v,{x:12+156*i,y:Math.floor(pad+j*76)+9}));
  }
  return {width:156*cols.length-14,height,nodes,ends:nodes.filter(v=>v.end).length};
}
export function connector(a,b){
  const x=a.x+118,y=a.y+29,ty=b.y+29;
  if(a.x>=b.x)return `M${x} ${y} C${x+10} ${y} ${x+10} ${ty} ${b.x+118} ${ty}`;
  const dx=Math.min(80,(b.x-x)*.46);
  return `M${x} ${y} C${x+dx} ${y} ${b.x-dx} ${ty} ${b.x} ${ty}`;
}
