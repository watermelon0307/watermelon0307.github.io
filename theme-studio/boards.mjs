// Portable data only. No HTML, image URLs, scripts, device data or fonts
// are needed to validate an artboard or to move it between devices.
export const BOARD_KIND='warmth.scene';
export const FORMATS=Object.freeze({phone:[390,844],tablet:[820,1180],desktop:[1440,900]});
export const MAX_BOARDS=8,MAX_LAYERS=10,MAX_KEYS=16;
export const SHAPES=Object.freeze(['halo','sun','ridge','dune','boat','spray','star','cloud','arc','leaf','rays','pearl']);
export const PALETTE=Object.freeze(['sky','horizon','accent','light','land','shade']);
export const FIELDS=Object.freeze({x:[-40,140],y:[-40,140],size:[2,240],turn:[-360,360],alpha:[0,100]});
const F=Object.keys(FIELDS);
const ok=(test,code='FORMAT')=>{if (!test)throw Object.assign(Error(code),{code});};
const isPlain=x=>x&&typeof x==='object'&&!Array.isArray(x)&&
  [Object.prototype,null].includes(Object.getPrototypeOf(x));
const list=(value,lo,hi,code)=>{
  ok(Array.isArray(value)&&value.length>=lo&&value.length<=hi&&Object.keys(value).length===value.length,code);
};
const exact=(obj,keys)=>{
  ok(isPlain(obj)&&Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k)));
};
const range=(value,lo,hi)=>Number.isSafeInteger(value)&&value>=lo&&value<=hi;
const idPattern=/^[a-z][a-z0-9_-]{0,39}$/;
const hex=/^#[0-9a-fA-F]{6}$/;
const unique=(items,key='id')=>{
  const keys=new Set();
  for(const item of items){
    const v=item?.[key];
    ok(typeof v==='string'&&idPattern.test(v)&&!keys.has(v),'ID');
    keys.add(v);
  }
};
const colour=value=>typeof value==='string'&&hex.test(value);
export function validateBoard(b){
  exact(b,['kind','version','id','title','format','duration','smooth','ink','palette','layers']);
  ok(b.kind===BOARD_KIND&&b.version===1,'VERSION');
  unique([b]);
  ok(typeof b.title==='string'&&b.title.trim()===b.title&&b.title.length>0&&b.title.length<=36&&
     !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(b.title),'TITLE');
  ok(typeof b.format==='string'&&Object.hasOwn(FORMATS,b.format),'FORMAT');
  ok(range(b.duration,6,120)&&typeof b.smooth==='boolean'&&['light','dark'].includes(b.ink),'DURATION');
  exact(b.palette,PALETTE);
  ok(Object.values(b.palette).every(colour),'COLOUR');
  list(b.layers,1,MAX_LAYERS,'LAYERS');unique(b.layers);
  for(const layer of b.layers){
    exact(layer,['id','shape','fill','keys']);
    ok(SHAPES.includes(layer.shape)&&PALETTE.includes(layer.fill),'SHAPE');
    list(layer.keys,1,MAX_KEYS,'KEYS');
    // The final frame implicitly returns to frame 0. No seam, zero-length
    // segment or duplicate key can be hidden after the end of the loop.
    let prior=-1;
    for(const k of layer.keys){
      exact(k,['at',...F]);
      ok(range(k.at,0,99)&&k.at>prior&&(prior!==-1||!k.at),'ORDER');
      for(const p of F)ok(range(k[p],...FIELDS[p]),'RANGE');
      prior=k.at;
    }
  }
  return b;
}
export function validateBoards(boards) {
  list(boards,0,MAX_BOARDS,'BOARDS');
  unique(boards);
  return boards.map(validateBoard);
}
// Preserve opaque artboards from older editors and optional extensions.
// Only this namespace participates in rendering or editing.
export function boardsOf(doc) {
  if (doc?.artboards==null)return [];
  if (!Array.isArray(doc.artboards))return [];
  return validateBoards(doc.artboards.filter(b=>b?.kind===BOARD_KIND));
}
export function replaceBoards(doc,boards,expected=doc.revision) {
  ok(!doc.official&&Number.isSafeInteger(doc.revision)&&doc.revision===expected,'REVISION');
  ok(!doc.artboards||Array.isArray(doc.artboards),'UNSUPPORTED');
  const others=(doc.artboards||[]).filter(b=>b?.kind!==BOARD_KIND);
  const next=validateBoards(boards);
  ok(!others.some(x=>x?.id&&next.some(y=>x.id===y.id)),'ID');
  return {...doc,artboards:[...others,...structuredClone(next)],revision:doc.revision+1,updatedAt:new Date().toISOString()};
}
export function paletteCSS(palette){
  return PALETTE.map(k=>'--'+k+': '+palette[k]+';').join('\n');
}
export function parsePalette(text,current) {
  ok(typeof text==='string'&&text.length<=512,'CSS');
  const next={...current};
  const seen=new Set(),parts=text.trim().split(';');
  if(!parts.at(-1))parts.pop();
  ok(parts.length>0&&parts.length<=PALETTE.length,'CSS');
  for(const p of parts) {
    const m=/^\s*--([a-z]+)\s*:\s*(#[0-9a-fA-F]{6})\s*$/.exec(p);
    ok(m&&PALETTE.includes(m[1])&&!seen.has(m[1]),'CSS');
    seen.add(m[1]);next[m[1]]=m[2].toUpperCase();
  }
  exact(next,PALETTE);
  ok(Object.values(next).every(colour),'CSS');
  return next;
}
export function pose(layer,at,smooth=true) {
  const keys=layer.keys,t=((at%100)+100)%100;
  const i=keys.findIndex(k=>k.at>t);
  const before=i<0?keys.at(-1):keys[i-1],after=i<0?keys[0]:keys[i];
  let f=(t-before.at)/((i<0?100:after.at)-before.at);
  if(smooth)f=f*f*(3-2*f);
  return Object.fromEntries(F.map(p=>[p,before[p]+(after[p]-before[p])*f]));
}
export function recordKey(layer,at,changes={},smooth=true) {
  ok(range(at,0,99),'ORDER');
  const key={at};
  for(const [field,v] of Object.entries(changes))ok(Object.hasOwn(FIELDS,field)&&Number.isFinite(v),'RANGE');
  const interpolated=pose(layer,at,smooth);
  for(const p of F){
    const [lo,hi]=FIELDS[p];
    key[p]=Math.max(lo,Math.min(hi,Math.round(changes[p]??interpolated[p])));
  }
  const keys=layer.keys.filter(k=>k.at!==at);
  ok(keys.length<MAX_KEYS,'KEYS');
  keys.push(key);keys.sort((a,b)=>a.at-b.at);
  return {...layer,keys};
}
export function dropKey(layer,at) {
  ok(at!==0&&layer.keys.some(k=>k.at===at),'ANCHOR');
  return {...layer,keys:layer.keys.filter(k=>k.at!==at)};
}
export function uid(){
  return 'b'+Array.from(crypto.getRandomValues(new Uint8Array(10)),b=>b.toString(16).padStart(2,'0')).join('');
}
export function layer(shape,fill,x=50,y=50,size=24,turn=0,alpha=100,finish=null) {
  const key={at:0,x,y,size,turn,alpha};
  const keys=finish?[key,{...key,...finish,at:50}]:[key];
  return {id:uid(),shape,fill,keys};
}
export function duplicate(board,format,title){
  return validateBoard({...structuredClone(board),id:uid(),format,title});
}
export function targetFormat(width,height) {
  return width>=900&&width/height>=1.12?'desktop':Math.min(width,height)>=600?'tablet':'phone';
}
export function pick(boards,format) {
  return boards.find(b=>b.format===format)||boards[0]||null;
}

export const PALETTES=Object.freeze({
  inlet:['#183852','#F6A68B','#FFBC7F','#FFF4D9','#335974','#13293F'],
  paper:['#D2E4EC','#F5E4D4','#CE684B','#FFFFEE','#97AFAB','#42736E'],
  perigee:['#12132C','#454277','#9294F9','#FAF4E4','#464980','#202347']
});
export function swatches(name){
  ok(Object.hasOwn(PALETTES,name),'COLOUR');
  return Object.fromEntries(PALETTE.map((k,i)=>[k,PALETTES[name][i]]));
}
export function createBoard(format,title,template='inlet'){
  const wide=format==='desktop';
  const layers=template==='paper'?[
    layer('halo','light',38,32,wide?58:102,0,95,{y:37}),
    layer('sun','accent',36,24,wide?12:21,0,86,{y:28}),
    layer('cloud','light',69,34,wide?35:72,0,83,{x:58}),
    layer('ridge','land',50,wide?70:54,125,0,50),
    layer('dune','land',48,wide?78:65,118,0,86),
    layer('leaf','shade',16,88,wide?34:65,22,97,{turn:26}),
    layer('leaf','land',1,88,wide?30:51,-16,90,{turn:-22}),
    layer('leaf','shade',92,94,wide?27:53,-48,88,{turn:-52})
  ]:template==='perigee'?[
    layer('spray','light',48,23,wide?118:160,0,74,{alpha:93,turn:3}),
    layer('halo','accent',64,42,wide?48:94,0,50,{x:62,alpha:80}),
    layer('arc','light',63,41,wide?39:77,-29,65,{turn:-19}),
    layer('pearl','light',63,41,wide?14:28,0,100,{y:39}),
    layer('star','light',38,24,wide?3:5,0,100,{alpha:42,size:wide?2:3}),
    layer('star','light',80,53,wide?2:4,0,54,{alpha:100,turn:44}),
    layer('ridge','shade',53,wide?98:81,122,0,100),
    layer('dune','shade',50,wide?96:87,120,0,100)
  ]:[
    layer('spray','light',54,21,120,0,78,{x:56,alpha:52}),
    layer('halo','accent',66,45,wide?61:110,0,84,{y:47}),
    layer('sun','light',66,45,wide?13:25,0,100,{y:47}),
    layer('cloud','light',29,41,wide?26:45,0,65,{x:36}),
    layer('ridge','land',50,wide?67:57,116,0,82),
    layer('dune','shade',51,wide?83:67,120,0,100),
    layer('rays','accent',67,wide?74:69,wide?17:34,0,74,{alpha:40,x:69}),
    layer('boat','light',36,wide?80:73,wide?6:12,0,96,{x:42,turn:4}),
    layer('ridge','shade',48,wide?118:91,132,0,88)
  ];
  return validateBoard({kind:BOARD_KIND,version:1,id:uid(),title,format,duration:32,smooth:true,
    ink:template==='paper'?'dark':'light',palette:swatches(template),layers});
}
