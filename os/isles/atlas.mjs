// Grid in map units. A click or VR aim can hop directly between walkable
// tiles. Distances, slots and lamp radii are also enforced by PostgreSQL.
export const districts=[
  {x:0,z:0,key:'show',name:'渡星展場',mark:'燈籠'},
  {x:0,z:-23,key:'forest',name:'星森書屋',mark:'樹葉'},
  {x:23,z:0,key:'peak',name:'九霄雲臺',mark:'銅鈴'},
  {x:0,z:23,key:'sea',name:'聽潮燈塔',mark:'海螺'},
  {x:-23,z:0,key:'neon',name:'新霓月臺',mark:'車票'}
];
export const offsets=[[-5,-4],[-5,4],[5,-4],[5,4],[3,-6],[-3,6]];
export const positions=districts.flatMap(({x,z},i)=>offsets.map(([u,v],j)=>({x:x+u,z:z+v,island:i,slot:i*6+j})));
export const moods=['晴日','晚霞','星夜','拂曉'];
export const themes=['薄荷海岸','秋日琥珀','粉櫻之約','藍莓冰川'];
export const props=['空地','橘子樹','紙燈','花圃','貓耳帳篷','風車','信箱','雲松','玻璃水晶'];
export const reactions=['揮手','星光','喜歡','集合','謝謝','出發'];
export const caps=['旅行帽','兔耳帽','嫩芽帽','星星冠'];
export const coats=['#e56046','#178675','#7667ba','#e8a320','#4899cc','#ca5482'];
export const colors=['珊瑚','松石','堇紫','琥珀','天青','薔薇'];
export const defaults=()=>({v:1,sky:1,style:0,props:[
  5,3,1,2,4,6, 7,1,7,6,8,3, 5,2,2,8,3,7, 6,4,1,5,1,2, 8,6,8,7,2,4
]});
export const fault=(code,status=400)=>Object.assign(new Error(code),{code,status});
export const number=(x,a,b)=>Number.isSafeInteger(x)&&x>=a&&x<=b;
export const uuidLike=id=>typeof id==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id);
const fields=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
export function recipe(v){
  if(!fields(v,['v','sky','style','props'])||v.v!==1||!number(v.sky,0,3)||!number(v.style,0,3)||
      !Array.isArray(v.props)||v.props.length!==30||!Array.from(v.props).every(x=>number(x,0,8)))throw fault('invalid_isles');
  return {v:1,sky:v.sky,style:v.style,props:[...v.props]};
}
export function serialize(layout){
  return JSON.stringify({format:'warmth.isles/1',layout:recipe(layout)});
}
export function deserialize(text){
  if(typeof text==='string'&&text.length<=1024){
    let v=null;
    try{v=JSON.parse(text);}catch{/* unrecognised map */}
    if(fields(v,['format','layout'])&&v.format==='warmth.isles/1')return recipe(v.layout);
  }
  throw fault('invalid_isles');
}
export function region(x,z){
  if(!number(x,-31,31)||!number(z,-31,31))return -1;
  for(const [i,o] of districts.entries()){
    const a=Math.abs(x-o.x),b=Math.abs(z-o.z);
    if(a<=8&&b<=8&&a+b<=12)return i;
  }
  if((Math.abs(x)<=1&&Math.abs(z)>8&&Math.abs(z)<15)||
     (Math.abs(z)<=1&&Math.abs(x)>8&&Math.abs(x)<15))return 5;
  return -1;
}
export function tile(x,z){
  const i=region(x,z);
  if(i===-1||i===5)return i;
  const o=districts[i],a=x-o.x,b=z-o.z;
  return Math.max(Math.abs(a),Math.abs(b))<=1||offsets.some(([u,v])=>a===u&&b===v)?-1:i;
}
export function lamp(x,z){
  const i=tile(x,z),o=districts[i];
  return o&&Math.abs(x-o.x)+Math.abs(z-o.z)<=3?i:-1;
}
export const hasLight=(mask,i)=>number(i,0,4)&&!!(mask&(1<<i));
export const count=mask=>districts.filter((o,i)=>hasLight(mask,i)).length;
export const landing=i=>({x:districts[i].x,z:districts[i].z+3});
export function target(x,z,layout,editor=false){
  if(tile(x,z)>=0)return {x,z};
  const i=region(x,z);
  if(!districts[i])return null;
  const spot=positions.find(p=>p.x===x&&p.z===z);
  if(spot&&editor)return {slot:spot.slot};
  if(!spot)return landing(i);
  return null;
}
export const initial=()=>({v:1,rev:0,avatar:0,layout:defaults(),x:0,z:4,lit:0,receipt:null});
const key='world.isles.v1';
function ensure(state){
  if(!fields(state,['v','rev','avatar','layout','x','z','lit','receipt'])||state.v!==1||
    !number(state.rev,0,2147483647)||!number(state.avatar,0,23)||tile(state.x,state.z)<0||
    !number(state.lit,0,31)||!(state.receipt===null||fields(state.receipt,['id','sig'])&&
      uuidLike(state.receipt.id)&&/^[0-9a-f]{64}$/.test(state.receipt.sig)))throw fault('newer_isles',409);
  recipe(state.layout);
  return state;
}
export function personal({db,current,hash},cmd=null){
  function guard(){if(!current())throw fault('profile_changed',409);}
  guard();
  const get=()=>ensure(db.getSetting(key,initial()));
  if(cmd===null)return get();
  if(!fields(cmd,['id','base','op','data'])||!uuidLike(cmd.id)||!number(cmd.base,0,2147483646))throw fault('invalid_isles');
  const wire=JSON.stringify(cmd);
  if(!wire||wire.length>1400)throw fault('invalid_isles');
  const sig=hash(wire),{op,data}=cmd;
  return db.tx(()=>{
    const s=get();
    if(s.receipt?.id===cmd.id&&s.receipt.sig===sig)return s;
    if(s.receipt?.id===cmd.id||s.rev!==cmd.base)throw fault('isles_conflict',409);
    if(op==='design'&&fields(data,['layout']))s.layout=recipe(data.layout);
    else if(op==='avatar'&&fields(data,['avatar'])&&number(data.avatar,0,23))s.avatar=data.avatar;
    else if(op==='move'&&fields(data,['x','z'])&&tile(data.x,data.z)>=0){s.x=data.x;s.z=data.z;}
    else if(op==='light'&&fields(data,['code'])&&number(data.code,0,4)){
      if(lamp(s.x,s.z)!==data.code)throw fault('LINK_ISLES_DISTANCE',409);
      s.lit|=1<<data.code;
    }else throw fault('invalid_isles');
    s.rev++;
    s.receipt={id:cmd.id,sig};
    guard();
    db.setSetting(key,ensure(s));
    guard();
    return s;
  });
}
