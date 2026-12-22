// Independent island coordinates. Both map styles use the same shoreline,
// obstruction footprints and signposts. Water level only covers the flats.
import {key,point,width,span,random,streets,valid} from './grid.mjs';
export {key,point,width};
export const depth=77,cells=width*depth;
export const areas=[
  {x:33,hue:'#197983',name:'潮音埠',sites:['潮音碼頭','拾潮站','潮池棧道','海圖工房','霧笛塔','貝彩工坊','音階長廊','燕鷗岬']},
  {x:99,hue:'#9b663a',name:'白瓷灣',sites:['白瓷碼頭','河口小屋','紅樹沙洲','帆布圖室','窯火浮標','練土場','瓷磚廣場','青花亭']},
  {x:165,hue:'#6551ad',name:'風織丘',sites:['風織碼頭','蘆葦站','潮汐草原','風向工房','引航風車','染料花圃','織風牆','雲梯瞭望台']}
];
export const kinds=['渡口','自然教室','棲地','海圖室','航標','材料所','展牆','觀景點'];
const spots=[[0,64],[-13,46],[13,46],[-14,32],[14,32],[-12,17],[12,17],[0,8]];
export const pins=areas.flatMap((a,area)=>a.sites.map((name,kind)=>{
  const x=a.x+spots[kind][0],z=spots[kind][1];
  return {x,z,name,kind,area,id:8*area+kind,code:String.fromCharCode(71+area)+(kind+1),at:key(x,z),hue:a.hue};
}));
export const location=at=>Math.floor((at%width)/span);
const nearby=new Int16Array(cells).fill(-1);
for(const pin of pins){
  for(const [dx,dz] of [[0,0],[0,-1],[0,1],[-1,0],[1,0]])nearby[key(pin.x+dx,pin.z+dz)]=pin.id;
}
export const near=at=>pins[nearby[at]];
export const SEA=0,FLAT=1,SAND=2,GRASS=3,ROAD=4,WOOD=5;
export const land=new Uint8Array(cells);
const foot=new Uint8Array(cells);
export const {free,walkable,next,trace,routes}=streets(foot,depth);
export const lots=[],trees=[];
const edge=(x,z)=>Math.min(Math.abs(z-17),Math.abs(z-32),Math.abs(z-46),Math.abs(x),Math.abs(Math.abs(x)-13));
for(let at=0;at<cells;at++){
  const {x,z}=point(at);
  const area=location(at),dx=x-areas[area].x,dz=z-33;
  const bend=Math.sin((z+area*5)*.23)*1.5+Math.cos(x*.34)*1.2;
  const radius=Math.hypot(dx,dz*.99)+bend;
  const pier=z>=55&&z<=65&&Math.abs(dx)<=2;
  const bridge=Math.abs(z-32)<=1&&x>=52&&x<=146&&Math.abs(dx)>24;
  const street=edge(dx,z)<=1||Math.abs(z-8)<=1&&Math.abs(dx)<9;
  const channel=z>=66&&Math.abs(dx)<=5;
  const kind=pier||bridge?WOOD:channel||radius>32.5?SEA:radius>29?FLAT:
    street&&radius<=27.9?ROAD:radius>25.2?SAND:GRASS;
  land[at]=kind;
  foot[at]=Number(kind>=SAND);
}
function build(x,z,area,kind,pin,w,d,h){
  const left=x-(w-1)/2,top=z-(d-1)/2;
  for(let u=left;u<left+w;u++)for(let v=top;v<top+d;v++){
    if(!walkable(u,v)||near(key(u,v))||land[key(u,v)]!==GRASS)return false;
  }
  lots.push({x,z,area,kind,pin,w,d,h});
  for(let u=left;u<left+w;u++)for(let v=top;v<top+d;v++)foot[key(u,v)]=0;
  return true;
}
for(const p of pins){
  const {x,z,area,kind}=p;
  const u=x>areas[area].x?x-5:x+5;
  const v=kind===0?52:z+(z<32?5:-5);
  const height=[2.8,3.4,1.6,3.5,6.9,3.3,2.3,5.1][kind];
  if(!build(u,v,area,kind,p.id,5,5,height))throw Error('island_venue_'+p.id);
}
// A second row of houses, stone gardens and trees sit off the main avenues.
for(let area=0;area<areas.length;area++){
  const center=areas[area].x;
  for(const x of [-20,-7,6,20])for(const z of [12,22,26,38,42,51]){
    if(random(center+x,z,79)>.19)build(center+x,z,area,8,null,3,3,1.5+random(center+x,z,43)*2.9);
  }
  for(let x=2;x<span-2;x+=3)for(let z=5;z<60;z+=3){
    const ax=x+area*span,k=key(ax,z),r=random(ax,z,83);
    if(land[k]!==GRASS||!foot[k]||r>.66||near(k))continue;
    trees.push({x:ax,z,area,h:1.34+random(ax,z,9)*1.46,tone:Math.floor(r*6)});
    foot[k]=0;
  }
}
// Isolated landscaping behind a wall should not be a tappable destination.
const links=routes(pins[0].at);
for(let i=0;i<cells;i++)if(links.distance[i]===-1)foot[i]=0;

export const pier=area=>pins[area*8];
export function sailing(from,to){
  if(!valid(from,2)||!valid(to,2)||from===to)return null;
  const a=pier(from),b=pier(to);
  const path=[{x:a.x,z:a.z}];
  for(let z=a.z+1;z<=72;z++)path.push({x:a.x,z});
  for(let x=a.x;x!==b.x;){
    x+=Math.sign(b.x-a.x);
    path.push({x,z:72});
  }
  for(let z=71;z>=b.z;z--)path.push({x:b.x,z});
  return path;
}

// Leave the berth sideways, then ease the double-ended hull into the
// channel. The last eleven samples mirror the first at the other pier.
export function crossing(c,area){
  const start=near(c.at);
  if(start?.kind!==0)return null;
  const lane=sailing(start.area,area)?.slice(4,-4);
  if(!lane)return null;
  const last=lane.length-1,turn=11,heading=Math.sign(area-start.area);
  const path=lane.map((p,i)=>{
    const end=i>last/2,d=end?last-i:i;
    if(d>=turn)return {...p,yaw:0};
    const t=d/turn,side=end?-heading:heading;
    const x=lane[end?last:0].x+side*t*t*(10-3*t);
    const z=72-4*(1-t)**3;
    return {x,z,yaw:-side*.24*Math.sin(Math.PI*t)**2};
  });
  return {path,rail:true,trail:[],duration:1100+Math.abs(start.area-area)*1850};
}
