// One tenth of a second per timeline tick. All edits, captions and seeks
// share a half-open interval. No device path, URL or cloud identity belongs
// to a cut list. A list imported from another device is untrusted input.
export const format='warmth.cut/1';
export const ticks=10,limit=3000,maxClips=48,maxFile=64*1024*1024,budget=192*1024*1024;
export const sizes=Object.freeze({wide:[1280,720],tall:[720,1280],square:[900,900]});
export const palettes=Object.freeze({
  night:['#182444','#50477c','#b5b9ff'],sea:['#103856','#217a8b','#5de3cf'],rose:['#562744','#a64a5b','#ffd6ba']
});
export function check(ok,code='CUT_FILE'){
  if(!ok)throw Object.assign(new Error(code),{code});
}
export const whole=(x,lo,hi)=>Number.isInteger(x)&&x>=lo&&x<=hi;
function record(o,fields){
  const names=fields.split(' ');
  return o!==null&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===names.length&&
    names.every(k=>Object.hasOwn(o,k));
}
export function wording(text,length,optional=false){
  check(typeof text==='string'&&text.length<=length*2&&!/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069\p{Cs}]/u.test(text),'CUT_TEXT');
  const value=text.normalize('NFC').trim();
  check((optional||value.length)&&Array.from(value).length<=length,'CUT_TEXT');
  return value;
}
export function source(row){
  check(record(row,'kind hash ticks bytes')&&['photo','audio','video'].includes(row.kind));
  const {kind,hash,ticks,bytes}=row;
  check(typeof hash==='string'&&/^[a-f0-9]{64}$/.test(hash)&&whole(bytes,1,kind==='photo'?12*1024*1024:maxFile)&&
    (kind==='photo'?ticks===limit:whole(ticks,3,limit)),'CUT_MEDIA');
  return {kind,hash,ticks,bytes};
}
const sound=asset=>asset?.kind==='video'||asset?.kind==='audio';
export const frame=(media=null,caption='')=>({
  media,caption,from:0,to:media&&media.kind!=='photo'?media.ticks:30,
  fit:'contain',volume:media?.kind==='audio'?100:0,fade:0
});
function clip(o) {
  check(record(o,'media caption from to fit volume fade'));
  const media=o.media===null?null:source(o.media);
  const {from,to,fit,volume,fade}=o;
  check(whole(from,0,limit-3)&&whole(to,from+3,media?.ticks||limit)&&(sound(media)||from===0),'CUT_TRIM');
  check(['contain','cover'].includes(fit)&&whole(fade,0,Math.min(20,Math.floor((to-from)/2)))&&
    whole(volume,0,sound(media)?100:0),'CUT_LEVEL');
  return {media,caption:wording(o.caption,80,!!media),from,to,fit,volume,fade};
}
function soundtrack(data){
  if(data===null)return null;
  check(record(data,'media start offset volume'));
  const media=source(data.media),{start,offset,volume}=data;
  check(media.kind==='audio'&&whole(start,0,limit-3)&&whole(offset,0,media.ticks-3)&&whole(volume,0,100),'CUT_LEVEL');
  return {media,start,offset,volume};
}
export function assets(doc){
  const unique=new Map();
  for(const a of [...doc.clips.map(c=>c.media),doc.music?.media]){
    if(!a)continue;
    const previous=unique.get(a.hash);
    check(!previous||(a.kind===previous.kind&&a.bytes===previous.bytes&&a.ticks===previous.ticks));
    unique.set(a.hash,a);
  }
  check(Array.from(unique.values()).reduce((n,a)=>n+a.bytes,0)<=budget,'CUT_LIMIT');
  return unique;
}
export const length=clip=>clip.to-clip.from;
export const duration=doc=>doc.clips.reduce((n,c)=>n+length(c),0);
export function normalize(obj){
  check(record(obj,'format title canvas palette clips music')&&obj.format===format&&
    typeof obj.canvas==='string'&&Object.hasOwn(sizes,obj.canvas)&&
    typeof obj.palette==='string'&&Object.hasOwn(palettes,obj.palette));
  check(Array.isArray(obj.clips)&&obj.clips.length<=maxClips,'CUT_LIMIT');
  const doc={format,title:wording(obj.title,48),canvas:obj.canvas,palette:obj.palette,
    clips:Array.from(obj.clips,clip),music:soundtrack(obj.music)};
  check(duration(doc)<=limit,'CUT_LIMIT');
  assets(doc);
  return doc;
}
export const create=(title,canvas='wide',palette='night')=>normalize({format,title,canvas,palette,clips:[],music:null});
export const serialize=doc=>JSON.stringify(normalize(doc));
export function parse(text){
  check(typeof text==='string'&&text.length<=98304);
  try{return normalize(JSON.parse(text));}
  catch(e){if(e?.code)throw e;check(false);}
}
export function scenes(doc){
  let at=0;
  return doc.clips.map((clip,i)=>{
    const start=at;
    at+=length(clip);
    return {start,stop:at,clip,i};
  });
}
export function locate(plan,at) {
  const item=plan.find(x=>x.start<=at&&at<x.stop);
  check(item,'CUT_TRIM');
  return {...item,position:item.clip.from+at-item.start};
}
export const opacity=(clip,elapsed)=>clip.fade?
  Math.max(0,Math.min(1,elapsed/clip.fade,(length(clip)-elapsed)/clip.fade)):1;
export function edit(input,action,index,data){
  const doc=normalize(input),list=doc.clips;
  if(action==='settings'){
    return normalize({...doc,title:data.title,canvas:data.canvas,palette:data.palette});
  }
  if(action==='music')return normalize({...doc,music:data});
  if(action==='add'){
    list.push(clip(data));
    return normalize(doc);
  }
  check(whole(index,0,list.length-1),'CUT_TRIM');
  const c=list[index];
  if(action==='remove')list.splice(index,1);
  else if(action==='move'){
    check(whole(data,0,list.length-1),'CUT_TRIM');
    list.splice(data,0,...list.splice(index,1));
  }else if(action==='copy')list.splice(index,0,c);
  else if(action==='set'){
    check(record(data,'from to caption fit volume fade'));
    list[index]=clip({...c,...data});
  }else if(action==='split'){
    check(whole(data,3,length(c)-3),'CUT_TRIM');
    const boundary=c.from+data;
    const right=sound(c.media)?{from:boundary,to:c.to}:{from:0,to:c.to-boundary};
    // Both edges use one fade setting. Reset it on split so the new
    // edit point remains a straight cut.
    list.splice(index,1,{...c,to:boundary,fade:0},{...c,...right,fade:0});
  }else check(false);
  return normalize(doc);
}
const pad=(value,n=2)=>String(value).padStart(n,'0');
export const clock=n=>pad(Math.floor(n/600))+':'+pad(Math.floor(n/10)%60)+'.'+Math.floor(n%10);
function cue(t){return '00:'+clock(t).replace('.',',')+'00';}
export function subtitles(doc){
  return scenes(normalize(doc)).filter(row=>row.clip.caption).map(({clip,start,stop},n)=>
    (n+1)+'\r\n'+cue(start)+' --> '+cue(stop)+'\r\n'+clip.caption.replaceAll('&','&amp;')
      .replaceAll('<','&lt;').replaceAll('>','&gt;')+'\r\n\r\n').join('');
}

// Editing a shared proposal must mean the same thing as editing a personal
// cut. Both forms use decimal seconds; only integer ticks enter the file.
export function formEdit(doc,index,op,d){
  const number=value=>value===undefined?0:Number(value);
  const tick=value=>Math.round(number(value)*ticks);
  if(op==='settings')return edit(doc,'settings',0,d);
  if(op==='title')return edit(doc,'add',0,{...frame(null,d.caption),to:tick(d.to)});
  if(op==='music'&&doc.music){
    return edit(doc,'music',0,{media:doc.music.media,volume:number(d.volume),start:tick(d.start),offset:tick(d.offset)});
  }
  if(op==='clip'){
    return edit(doc,'set',index,{caption:d.caption,from:tick(d.from),to:tick(d.to),
      fit:d.fit||'contain',volume:number(d.volume),fade:tick(d.fade)});
  }
  if(op==='split'){
    const value=tick(d.at);
    check(doc.clips[index]&&whole(value,3,length(doc.clips[index])-3),'CUT_SPLIT');
    return edit(doc,'split',index,value);
  }
  check(false);
}
