// Each mesh has a stable source (its original app). Only allow destinations
// from this local catalogue, including when a preference came from a backup.
const apps={
  'Main.dc':['聊天','Chat'], 'Letters.dc':['信箱','Letters'], 'Music.dc':['音樂','Music'],
  Read:['一起看書','Read'], Dream:['夢境','Dreams'], Album:['相簿','Photos'],
  'Diary.dc':['手帳','Journal'], 'Notes.dc':['備忘錄','Notes'], 'Mood.dc':['心情日曆','Mood'],
  'Clock.dc':['時鐘','Clock'], TimeLab:['專注','Focus'], Weather:['天氣瓶','Weather'],
  Favorites:['收藏','Favorites'], Memory:['記憶館','Memory'], Paint:['畫室','Paint'],
  'Studio.dc':['介面','Studio'], 'Closet.dc':['衣櫃','Closet'], Pet:['桌寵小屋','Pet']
};

export function shortcut(source,choices){
  const saved=choices?.[source];
  const app=typeof saved==='string'&&Object.hasOwn(apps,saved)?saved:source;
  const [name,en]=apps[app];
  return {source,app,name,en,href:app+'.html'};
}

export function editor(spots,choices){
  return spots.map(({object,source},i)=>{
    const {app}=shortcut(source,choices);
    const options=Object.entries(apps).map(([id,[name]])=>
      '<option value="'+id+'"'+(id===app?' selected':'')+'>'+name+(id===source?'（預設）':'')+'</option>').join('');
    return '<label class="mapping"><i>'+(i+1)+'</i><b>'+object+'</b><select data-source="'+source+'">'+options+'</select></label>';
  }).join('');
}

// Apply changed labels and links in place without rebuilding the 3D scene.
export function updateLinks(frame,choices){
  for(const a of frame.querySelectorAll('a[data-source]')){
    const {href,name,en}=shortcut(a.dataset.source,choices);
    if(a.getAttribute('href')===href)continue;
    a.setAttribute('href',href);
    a.setAttribute('aria-label',a.dataset.object+'，開啟'+name);
    const title=a.querySelector('b'),english=a.querySelector('em');
    if(title)title.textContent=name;
    if(english)english.textContent=en;
  }
}
