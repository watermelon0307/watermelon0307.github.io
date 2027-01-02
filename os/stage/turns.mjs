// One immutable parent per entry. A fork never copies the discarded tail into
// the new model context. A revised take is a sibling of the original.
export function emptyStory(){
  return {version:1,nodes:[],head:-1};
}
export function path(log,end=log.head){
  const list=[];
  for(let i=end;i!==-1;){
    const item=log.nodes[i];
    if(!item||!Number.isInteger(item.parent)||item.parent>=i)throw Error('bad_scene');
    list.push({...item,i});
    i=item.parent;
  }
  return list.reverse();
}
export function append(log,entry,parent=log.head){
  if(!Number.isInteger(parent)||parent< -1||parent>=log.nodes.length)throw Error('bad_scene');
  log.head=log.nodes.push({...entry,parent})-1;
}
export function tips(log){
  const parents=new Set(log.nodes.map(n=>n.parent));
  return log.nodes.map((_,i)=>i).filter(i=>!parents.has(i)||i===log.head);
}
export function sentences(text){
  // Keep offsets in UTF-16 so a selected endpoint also works with slice().
  // A dot between digits is not a sentence boundary.
  const lines=[];
  let start=0;
  for(const m of text.matchAll(/(?:[。！？!?]+|\.+(?=[」』”’）】"']*(?:\s|$))|\n+)[」』”’）】"']*\s*/gu)){
    const end=m.index+m[0].length;
    if(!text.slice(start,end).trim())continue;
    lines.push(text.slice(start,end));start=end;
  }
  if(start<text.length)lines.push(text.slice(start));
  return lines;
}
export function fork(log,index,until){
  const n=log.nodes[index];
  if(!n||!Number.isInteger(until)||until<=0||until>n.text.length)throw Error('bad_scene');
  if(until===n.text.length){log.head=index;return;}
  // The discarded end may be where the transition/emotion took place.
  // Keep the pre-turn scene when the player picks an earlier sentence.
  const state=n.before||n.state;
  append(log,{...n,text:n.text.slice(0,until),choices:[],state},n.parent);
}
export function loadStory(raw){
  const doc=JSON.parse(raw),D=globalThis.YWStage;
  if(doc?.version!==1||!Array.isArray(doc.nodes)||!Number.isInteger(doc.head)||
    doc.head< -1||doc.head>=doc.nodes.length)throw Error('bad_scene');
  const state=s=>s&&D.sets.includes(s.set)&&D.feelings.includes(s.feeling)&&
    (s.trust==null||(Number.isInteger(s.trust)&&Math.abs(s.trust)<=10))&&
    (s.relationship==null||(typeof s.relationship==='string'&&s.relationship.length<=120))&&
    ['title','time','player','role','part','notes'].every(k=>typeof s[k]==='string');
  doc.nodes.forEach((n,i)=>{
    if(!Number.isInteger(n.parent)||n.parent>=i||n.parent< -1||!state(n.state)||
      (n.before&&!state(n.before))||!['actor','player','setup'].includes(n.kind)||
      typeof n.who!=='string'||typeof n.text!=='string'||!Array.isArray(n.choices)||
      !n.choices.every(x=>typeof x==='string'))throw Error('bad_scene');
  });
  return doc;
}
