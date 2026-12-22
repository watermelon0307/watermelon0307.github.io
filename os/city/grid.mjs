// The same discrete street plan is used for walking, both renderers, local
// route search and the journal's validation. No pixel or GPS coordinates.
export const pitch=11,span=66,width=3*span,depth=2*span,cells=width*depth;
export const areas=[
  {x:99,z:33,key:'center',name:'霓虹中心區',hue:'#226ca9',sites:['中央站','雲端郵局','燈箱書店','空中苗圃','稜鏡庭院','天線工房','星圖鐘樓','雙塔天台']},
  {x:33,z:33,key:'alley',name:'舊巷市集',hue:'#b64835',sites:['舊街站','印刷小屋','紙傘店','石階花房','貓眠茶庭','銅線行','紙燈廊','風鈴巷']},
  {x:165,z:33,key:'academy',name:'學院區',hue:'#795698',sites:['學園站','講義部','天文圖書室','種子實驗室','讀詩草坪','放映社','觀星臺','百葉窗畫廊']},
  {x:99,z:99,key:'harbor',name:'星港娛樂區',hue:'#a94971',sites:['星港站','港灣報社','潮汐劇院','玻璃溫室','帆影公園','音響工廠','露天舞臺','夕照摩天輪']},
  {x:33,z:99,key:'green',name:'綠帶住宅區',hue:'#167458',sites:['綠蔭站','白鴿驛站','山茶公寓','果樹苗圃','社區菜園','修理小鋪','小溪水塔','白樺廣場']},
  {x:165,z:99,key:'seawall',name:'海堤外區',hue:'#a7671c',sites:['海堤站','船塢信箱','海圖屋','沙丘育苗所','聽浪步道','航標局','東岸燈塔','海鳥觀測亭']}
];
// The platform order is clockwise from the hub.
export const railInset=1.54;
export const loop=[0,2,5,3,4,1];
export const types=['月臺','寄件處','收件處','苗圃','花園','工房','燈景','觀景臺'];
const offsets=[[0,0],[-22,-22],[0,-22],[22,-22],[-22,0],[22,0],[-11,22],[11,22]];
export const key=(x,z)=>z*width+x;
export const point=at=>({x:at%width,z:Math.floor(at/width)});
export const distance=(a,b)=>Math.abs(a.x-b.x)+Math.abs(a.z-b.z);
export const valid=(n,hi)=>Number.isSafeInteger(n)&&n>=0&&n<=hi;
export const pins=areas.flatMap((a,i)=>a.sites.map((name,j)=>{
  const x=a.x+offsets[j][0],z=a.z+offsets[j][1];
  return {name,x,z,id:i*8+j,area:i,kind:j,at:key(x,z),code:String.fromCharCode(65+i)+(j+1)};
}));
const zoneOrder=[1,0,2,4,3,5];
export const zone=(x,z)=>zoneOrder[Math.floor(z/span)*3+Math.floor(x/span)];
export const inside=(x,z)=>x>=0&&z>=0&&x<width&&z<depth;
export function random(a,b,n=0){
  let h=(Math.imul(a+29,73856093)^Math.imul(b+59,19349663)^Math.imul(n+1,83492791))|0;
  h=Math.imul(h^(h>>>16),0x45d9f3b);
  return ((h^(h>>>16))>>>0)/4294967296;
}
export const coast=126;
export const canal=z=>z>=64&&z<=68;
export const bridge=x=>Math.abs(x%22-11)<=2;
export const water=(x,z)=>z>=coast||canal(z)&&!bridge(x);
const foot=new Uint8Array(cells);
const nearby=new Int16Array(cells).fill(-1);
for(let i=0;i<cells;i++){
  const {x,z}=point(i);
  foot[i]=water(x,z)?0:1;
}
for(const pin of pins){
  for(const [u,v] of [[0,0],[-1,0],[1,0],[0,1],[0,-1]])nearby[key(pin.x+u,pin.z+v)]=pin.id;
}
export const near=at=>pins[nearby[at]];
export const {free,walkable,next,trace,routes}=streets(foot,depth);
export const lots=[];
// Short shops across from a landmark leave a sightline at street level.
const plazas=new Set(pins.map(p=>key(p.x-pitch,p.z)));
const venues=new Map(pins.map(p=>[key(p.x,p.z-pitch),p]));
// Buildings occupy complete cells, from left to right and top to bottom
// inclusive. Awnings and tree canopies can project beyond their bases.
for(let x=0;x<width;x+=pitch)for(let z=0;z<depth;z+=pitch){
  const area=zone(x,z),pin=venues.get(key(x,z));
  const rnd=i=>random(x,z,i);
  const inlet=canal(z+1)||canal(z+10)||z+10>=coast;
  const park=pin?pin.kind===4:inlet||rnd(2)<(area===4?.37:.18);
  const trees=[],buildings=[];
  function tree(dx,dz,h){
    const a=x+dx,b=z+dz;
    if(!walkable(a,b)||near(key(a,b))||canal(b)||b>=coast-1)return;
    foot[key(a,b)]=0;
    trees.push({x:a,z:b,h});
  }
  function house(l,t,r,b,h){
    const left=x+l,top=z+t,right=x+r,bottom=z+b;
    for(let i=left;i<=right;i++)for(let j=top;j<=bottom;j++)foot[key(i,j)]=0;
    if(plazas.has(key(x,z)))h=Math.min(h,1.55+Math.hypot(pitch-r,t)*.148);
    buildings.push({x:(left+right)/2,z:(top+bottom)/2,w:right-left+1,d:bottom-top+1,h});
  }
  if(park){
    for(let j=0;j<6;j++)tree(2+(j%3)*3,3+Math.floor(j/3)*5,1.2+rnd(7+j)*1.6);
    if(pin?.kind===4){
      // The fountain and raised beds occupy the same cells in both views.
      for(const dx of [5,6])for(const dz of [5,6])foot[key(x+dx,z+dz)]=0;
      for(const dx of [3,8])for(let dz=4;dz<=7;dz++)foot[key(x+dx,z+dz)]=0;
    }else if(!inlet)tree(3,5,2.1);
  }else if(pin){
    house(3,3,8,8,[2.6,3.1,3.7,2.2,0,2.6,3.8,2.6][pin.kind]);
    tree(2,6,1.7);tree(9,3,1.85);
  }else{
    const max=[10.4,2,5.6,5,3.5,2.5][area];
    if(rnd(0)<.33){
      house(2,2,8,8,2+max*rnd(4));
      tree(9,9,1.7);tree(4,9,2);
    }else{
      house(2,2,4,8,1.9+max*rnd(4));
      house(6,2,9,5,1.3+max*rnd(3));
      if(rnd(8)<.56)house(6,7,9,9,1.6+max*rnd(5)*.55);
      else {tree(7,7,1.7);tree(9,8,2);}
    }
  }
  lots.push({x,z,area,pin,park,inlet,buildings,trees});
}
export const piers=[];
for(const vertical of [false,true])for(const u of vertical?[33,165]:[33,99]){
  for(let i=0;i<(vertical?66:132);i+=pitch){
    const x=vertical?u-1:39+i,z=vertical?39+i:u-1;
    if(!walkable(x,z)||canal(z))continue;
    foot[key(x,z)]=0;
    piers.push({x,z,vertical});
  }
}
export const directions=[{k:'N',x:0,z:-1},{k:'E',x:1,z:0},{k:'S',x:0,z:1},{k:'W',x:-1,z:0}];
const moves=Object.fromEntries(directions.map(d=>[d.k,d]));
// Both sides of the ferry use the same 198-cell stride and direction
// ordering. Keep the mainland bitmap and multiplayer plan unchanged.
export function streets(foot,depth){
  const cells=foot.length;
  const free=at=>valid(at,cells-1)&&foot[at]===1;
  const walkable=(x,z)=>valid(x,width-1)&&valid(z,depth-1)&&free(key(x,z));
  function next(at,dir){
    const d=moves[dir];
    if(!d||!free(at))return -1;
    const x=at%width+d.x,z=Math.floor(at/width)+d.z;
    return walkable(x,z)?key(x,z):-1;
  }
  function trace(from,steps){
    if(!free(from)||typeof steps!=='string'||steps.length>512||!/^[NESW]+$/.test(steps))return null;
    const path=[from];
    for(const d of steps){
      from=next(from,d);
      if(from===-1)return null;
      path.push(from);
    }
    return path;
  }
  // Compute a complete shortest-path tree once per selected position. This
  // bounds directory lookup to one flood and a cheap backtrace per outing.
  function routes(origin){
    if(!free(origin))throw Error('city_route');
    const distance=new Int16Array(cells).fill(-1),from=new Int32Array(cells),dir=new Uint8Array(cells);
    const queue=new Int32Array(cells);
    let h=0,t=1;
    queue[0]=origin;distance[origin]=0;
    while(h<t){
      const a=queue[h++],x=a%width,z=Math.floor(a/width);
      for(let j=0;j<4;j++){
        const b=x+directions[j].x,c=z+directions[j].z,k=key(b,c);
        if(b<0||b>=width||c<0||c>=depth||foot[k]!==1||distance[k]!==-1)continue;
        distance[k]=distance[a]+1;from[k]=a;dir[k]=j;
        queue[t++]=k;
      }
    }
    return {distance,count:t,path(target){
      if(!free(target)||distance[target]<0||distance[target]>512)return null;
      let s='';
      while(target!==origin){s=directions[dir[target]].k+s;target=from[target];}
      return s;
    }};
  }
  return {free,walkable,next,trace,routes};
}
export function service(start,end){
  const i=loop.indexOf(start),j=loop.indexOf(end);
  if(i<0||j<0||i===j)return [];
  const increment=(j-i+6)%6<=3?1:5;
  const stops=[start];
  for(let n=i;n!==j;){n=(n+increment)%6;stops.push(loop[n]);}
  return stops;
}
