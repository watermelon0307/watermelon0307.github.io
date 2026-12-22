import {land,key,areas,width,depth,location,pins,lots,trees,SEA,FLAT,SAND,GRASS,ROAD,WOOD} from './tide-grid.mjs';
import {tide} from './tide-engine.mjs';
import {installed} from './tide-work.mjs';
import {random} from './grid.mjs';

export const palette=[
  {roof:'#24768b',wall:'#fbdfb1',lawn:'#a5ca8d',light:'#f79a55',trees:['#1e7d66','#329c72','#6fa95d','#d8ba55']},
  {roof:'#3f6eae',wall:'#fff6ec',lawn:'#acca9c',light:'#db6943',trees:['#4c915b','#378478','#db8e62','#f4a17a']},
  {roof:'#75569b',wall:'#fde9c6',lawn:'#a2c8ad',light:'#e69192',trees:['#408f70','#658573','#ab88c9','#f5b0b3']}
];
export const reed='#637d59',board='#cea16b',path='#f0daba',sand='#f4d497',flat='#beb58f';
export const level=city=>[-.68,-.46,-.23,-.35][tide(city.clock).phase];
export const revision=city=>[level(city),...city.done.map(o=>o.id)].join(',');
export function ground(area,kind){
  if(kind===GRASS)return palette[area].lawn;
  return kind===ROAD?path:kind===SAND?sand:kind===WOOD?board:flat;
}
// Horizontal spans keep shore geometry bounded and ensure the two maps
// agree down to the coastline, promenade, causeway and tidal flats.
export function strips(x,z,w,h,fn){
  for(let j=z;j<z+h;j++){
    for(let i=x;i<x+w;){
      const a=key(i,j),kind=land[a],area=location(a),from=i++;
      while(i<x+w&&land[key(i,j)]===kind&&location(key(i,j))===area)i++;
      if(kind!==SEA)fn(kind,area,from,j,i-from);
    }
  }
}

export function draw(g,scale,city){
  const levelNow=level(city);
  const dot=(x,z,r,fill)=>{
    g.fillStyle=fill;g.beginPath();g.arc(x,z,r,0,Math.PI*2);g.fill();
  };
  const box=(x,z,w,d,c)=>{g.fillStyle=c;g.fillRect(x-.5,z-.5,w,d);};
  g.save();g.scale(scale,scale);g.translate(.5,.5);
  box(0,0,width,depth,'#7bcbd0');
  for(let i=0;i<500;i++){
    const x=random(i,42)*width,z=random(i,80)*depth;
    box(x,z,1.4,.15,i%3?'#aedfd8':'#5cb2c2');
  }
  strips(0,0,width,depth,(kind,area,x,z,w)=>{
    const colour=kind===FLAT&&levelNow>-.5?'#9edcd5':ground(area,kind);
    box(x,z,w,1,colour);
    if(kind===WOOD)box(x,z+.84,w,.09,'#b9875c');
  });
  g.strokeStyle='#287a98';g.lineWidth=.36;g.beginPath();g.setLineDash([1.1,.65]);
  for(const area of areas){g.moveTo(area.x,65);g.lineTo(area.x,72);}
  g.moveTo(33,72);g.lineTo(165,72);g.stroke();g.setLineDash([]);
  for(const item of lots){
    const {x,z,w,d,area,pin,kind}=item,pal=palette[area];
    const x0=x-(w-1)*.5,z0=z-(d-1)*.5;
    const done=pin!=null&&installed(city,pins[pin]);
    box(x0+.34,z0+.4,w,d,'#6778626e');
    box(x0,z0,w,d,pal.wall);
    box(x0+.2,z0+.2,w-.4,d-.7,done?'#f2b44e':kind===2?'#4aaa96':pal.roof);
    box(x0+.24,z0+.22,w-.48,.22,'#ffffff82');
    box(x0+.33,z0+d*.48,w-.64,.18,pal.wall);
    if(kind===4||kind===7){
      dot(x,z,1.2,pal.light);dot(x,z,.69,done?'#fff176':'#fff2df');
    }
    if(kind===6)for(let b=0;b<4;b++)box(x+(b%2?1:-1),z+(b>1?1:-1),.77,.77,done?'#428399':pal.light);
  }
  for(const tree of trees){
    dot(tree.x+.17,tree.z+.3,.65,'#68745977');
    dot(tree.x,tree.z,.61,palette[tree.area].trees[tree.tone]);
    dot(tree.x-.18,tree.z-.14,.34,'#fcffd12d');
  }
  for(const p of pins){
    dot(p.x,p.z,1.42,p.hue);dot(p.x,p.z,1.09,installed(city,p)?'#ffc449':'#fff6e1');
  }
  g.restore();
}

export function ferry(ctx,angle){
  ctx.rotate(-angle);
  ctx.fillStyle='#183952';ctx.beginPath();ctx.ellipse(0,1,26,13,0,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#fff6dc';ctx.beginPath();ctx.ellipse(0,-1,24,11,0,0,Math.PI*2);ctx.fill();
  ctx.fillStyle='#ad7244';ctx.fillRect(-17,-7,34,13);
  ctx.fillStyle='#2f697a';ctx.fillRect(-11,-10,22,18);
  ctx.fillStyle='#f56b4a';ctx.fillRect(-12,-8,24,14);
  ctx.fillStyle='#233d56';ctx.fillRect(-7,-5,6,7);
  ctx.fillStyle='#ffc357';ctx.fillRect(6,-5,3,3);
}
