// One tenth of a second per timeline tick. All edits, captions and seeks
// share a half-open interval. No device path, URL or cloud identity belongs
// to a cut list. A list imported from another device is untrusted input.
export const format='warmth.cut/1',layerFormat='warmth.cut/2';
export const tracks=4,maxLayers=24;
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
// Additional audio stays anchored to project time even when video is
// re-ordered. Clips outside the current picture are retained but inaudible.
export const finish=a=>a.start+a.to-a.from;
export const layers=doc=>doc.layers||[];
function layer(o){
  check(record(o,'track media start from to volume fadeIn fadeOut'));
  const media=source(o.media);
  const {track,start,from,to,volume,fadeIn,fadeOut}=o;
  check(media.kind==='audio'&&whole(track,0,tracks-1),'CUT_TRACK');
  check(whole(from,0,media.ticks-3)&&whole(to,from+3,media.ticks)&&whole(start,0,limit-(to-from)),'CUT_TRIM');
  check(whole(volume,0,100)&&whole(fadeIn,0,100)&&whole(fadeOut,0,100)&&fadeIn+fadeOut<=to-from,'CUT_ENVELOPE');
  return {track,media,start,from,to,volume,fadeIn,fadeOut};
}
function timeline(rows){
  check(Array.isArray(rows)&&rows.length&&rows.length<=maxLayers,'CUT_LAYERS');
  const list=Array.from(rows,layer);
  for(const [i,a] of list.entries()){
    for(let n=0;n<i;n++){
      const b=list[n];
      check(b.track!==a.track||a.start>=finish(b)||b.start>=finish(a),'CUT_OVERLAP');
    }
  }
  return list;
}
export function assets(doc){
  const unique=new Map();
  for(const a of [...doc.clips.map(c=>c.media),doc.music?.media,...layers(doc).map(a=>a.media)]){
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
  const multi=obj?.format===layerFormat;
  check(record(obj,'format title canvas palette clips music'+(multi?' layers':''))&&(multi||obj.format===format)&&
    typeof obj.canvas==='string'&&Object.hasOwn(sizes,obj.canvas)&&
    typeof obj.palette==='string'&&Object.hasOwn(palettes,obj.palette));
  check(Array.isArray(obj.clips)&&obj.clips.length<=maxClips,'CUT_LIMIT');
  const doc={format,title:wording(obj.title,48),canvas:obj.canvas,palette:obj.palette,
    clips:Array.from(obj.clips,clip),music:soundtrack(obj.music)};
  if(multi){doc.format=layerFormat;doc.layers=timeline(obj.layers);}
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

// Find the nearest available start at/after the playhead. Never silently
// trim the source, shift an existing segment or place one past five minutes.
export function space(doc,wanted,at,prefer=0){
  check(whole(prefer,0,tracks-1)&&whole(at,0,limit)&&whole(wanted,3,limit),'CUT_TRIM');
  const candidates=[];
  for(let n=0;n<tracks;n++){
    const track=(prefer+n)%tracks;
    const list=layers(doc).filter(a=>a.track===track).sort((a,b)=>a.start-b.start);
    const free=start=>{
      for(const a of list){
        if(start+wanted<=a.start)break;
        start=Math.max(start,finish(a));
      }
      return start+wanted<=limit?start:null;
    };
    const start=free(at)??free(0);
    if(start!==null)candidates.push({track,start});
  }
  // Prefer audible placement, followed by the next free position.
  const end=duration(doc);
  const cost=p=>Number(p.start>=end)*3*limit+Number(p.start<at)*2*limit+p.start;
  check(candidates.length,'CUT_NO_SPACE');
  return candidates.sort((a,b)=>cost(a)-cost(b))[0];
}

export function addSound(doc,media,at,prefer=0){
  const ref=source(media),p=space(doc,ref.ticks,at,prefer);
  return editSound(doc,'append',0,{...p,media:ref,from:0,to:ref.ticks,volume:70,fadeIn:0,fadeOut:0});
}
export function editSound(input,op,index,value){
  const doc=normalize(input),list=layers(doc);
  if(op==='append')list.push(layer(value));
  else{
    check(whole(index,0,list.length-1),'CUT_TRACK');
    const a=list[index];
    if(op==='delete')list.splice(index,1);
    else if(op==='duplicate'){
      const pos=space(doc,length(a),finish(a),a.track);
      list.push({...a,...pos});
    }else if(op==='split'){
      check(whole(value,3,length(a)-3),'CUT_SPLIT');
      // Keep the outer envelopes on their original ends. A cut through
      // the middle of a fade must be resolved by the editor explicitly.
      check(a.fadeIn<=value&&a.fadeOut<=length(a)-value,'CUT_ENVELOPE');
      const boundary=a.from+value;
      list.splice(index,1,{...a,to:boundary,fadeOut:0},{...a,start:a.start+value,from:boundary,fadeIn:0});
    }else if(op==='set'){
      check(record(value,'track start from to volume fadeIn fadeOut'));
      list[index]=layer({...value,media:a.media});
    }else check(false);
  }
  if(!list.length){
    delete doc.layers;
    doc.format=format;
  }else{
    doc.layers=list;
    doc.format=layerFormat;
  }
  return normalize(doc);
}
export function formSound(doc,op,index,d){
  // Reject empty fields, exponents and non-tenth boundaries rather than
  // silently rounding edits made on another browser.
  const number=(k,time=false)=>{
    const v=String(d[k]);
    check(v.length<=16&&(time?/^(?:\d{1,3}|[0-9]{0,3}[.]\d0*)$/:/^\d{1,3}(?:[.]0+)?$/).test(v),'CUT_TRACK');
    return time?Math.round(Number(v)*ticks):Number(v);
  };
  if(op==='layer-split')return editSound(doc,'split',index,number('at',true));
  check(op==='layer');
  return editSound(doc,'set',index,{track:number('track'),volume:number('volume'),
    start:number('start',true),from:number('from',true),to:number('to',true),
    fadeIn:number('fadeIn',true),fadeOut:number('fadeOut',true)});
}
