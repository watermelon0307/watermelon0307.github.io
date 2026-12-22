// Loaded only when an island trip uses WebGL. The camera, accessible map,
// outfits, renderer lifetime and material pool belong to the coastal view.
import {parts} from './miniature.mjs';
import {random,pitch} from './grid.mjs';
import {pins,lots,trees,width,depth,land,key,areas,location,SEA,FLAT,SAND,WOOD} from './tide-grid.mjs';
import {palette,ground,level,strips,revision} from './tide-art.mjs';
import {installed} from './tide-work.mjs';

export {level,revision};
const half=Math.PI*.5;
const white='#fff1d3',wood='#ab754d',ink='#32455c',pink='#ef6547',butter='#ffcf5e',glass='#457292';
export const blocks=[];
for(let x=0;x<width;x+=pitch)for(let z=0;z<depth;z+=pitch){
  const inside=q=>q.x>=x&&q.z>=z&&q.x<x+pitch&&q.z<z+pitch;
  const rows=[];
  const ends=new Map();
  strips(x,z,pitch,pitch,(kind,area,left,top,w)=>{
    const id=[kind,area,left,w].join('.');
    const last=ends.get(id);
    if(last&&last.top+last.d===top)last.d++;
    else{const r={kind,area,left,top,w,d:1};rows.push(r);ends.set(id,r);}
  });
  blocks.push({x,z,rows,trees:trees.filter(inside),lots:lots.filter(inside),pins:pins.filter(inside)});
}

export function sea(p,city,hue,night){
  const y=level(city);
  p.box(hue,98,y-.17,39,420,.34,277);
  for(let j=0;j<370;j++){
    const x=random(j,5)*260-30,z=random(j,17)*117-19;
    if(x>=0&&z>=0&&x<width&&z<depth&&land[key(Math.floor(x),Math.floor(z))]>FLAT)continue;
    p.box(night?'#4e789f':j%4?'#afe0d7':'#f2eddd',x,y+.007,z,.84+j%3*.42,.018,.083);
  }
  for(let i=0;i<3;i++){
    const x=areas[i].x;
    for(const side of [-1,1]){
      p.drum('#c9493c',x+side*4.3,y+.09,68.8,.38,.32);
      p.drum(white,x+side*4.3,y+.39,68.8,.18,.4);
      p.sphere(night?'#ff9d45':pink,x+side*4.3,y+.66,68.8,.24,.2,.24,night);
    }
  }
}
function wheel(p,x,y,z,angle,hue){
  for(let i=0;i<4;i++){
    const a=angle+i*half,s=Math.cos(a),v=Math.sin(a);
    p.box(wood,x+s*1.51,y+v*1.51,z,3.19,.17,.14,0,a);
    p.box(hue,x+s*2.1-v*.27,y+v*2.1+s*.27,z-.06,2.25,.57,.15,0,a);
    p.box(white,x+s*2.83-v*.28,y+v*2.83+s*.28,z+.03,.26,.57,.07,0,a);
  }
  p.sphere(butter,x,y,z+.09,.37,.37,.17);
}
function tower(p,x,z,area,lit,night){
  const pal=palette[area];
  p.drum('#887d71',x,.25,z,2.36,.5);
  if(area===2){
    p.cone(pal.wall,x,4,z,2.14,10.2);
    p.drum(pal.roof,x,.71,z,2.08,.37);
    p.drum(wood,x,4.24,z,1.66,.31);
    p.drum(pal.wall,x,6,z,1.19,2.8);
    p.cone(pal.roof,x,8,z,1.51,1.91);
    p.box(ink,x,5.85,z+1.24,.29,.3,1.1);
    wheel(p,x,5.85,z+1.78,lit?.48:.06,lit?butter:'#dcbaca');
    if(lit)p.glow('#fff6a4',x,6.62,z,2.5,.14,2.5);
  }else{
    for(let j=0;j<5;j++)p.drum(j%2?pal.light:white,x,1.05+j*1.1,z,1.58-j*.105,1.11);
    p.drum(ink,x,6.06,z,1.68,.19);
    p.drum(lit?'#ffe495':'#658096',x,6.76,z,.98,1.45,.98,lit);
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4;
      p.box(ink,x+Math.cos(a),6.72,z+Math.sin(a),.078,1.4,.078);
    }
    p.cone(pal.roof,x,7.98,z,1.52,1.39);
    p.sphere(lit?butter:white,x,8.81,z,.178,.24,.178,lit||night);
    if(lit)for(let i=0;i<2;i++)p.hoop('#ffdf89',x,6.78,z,1.36+i*.37,1.36+i*.37,half,true);
  }
  p.box(pal.roof,x,1,z+1.62,.69,1.21,.12);
}

function home(p,lot,city,night,detail){
  const {x,z,area,w,d,h,kind,pin}=lot;
  const pal=palette[area],accent=pal.light,roof=pal.roof;
  const done=pin!=null&&installed(city,pins[pin]);
  const win=night?'#ffd892':glass;
  const walls=kind===8&&random(x,z,7)>.52?['#93d1cf','#e59a72','#f7bb9f'][area]:pal.wall;
  const front=z+d/2;
  if(kind===4)return tower(p,x,z,area,done,night);
  p.box('#af9e83',x,.12,z,w+.17,.24,d+.17);
  if(kind===2){
    p.box('#92c4c2',x,.27,z,w-.3,.09,d-.3);
    for(const u of [-2.24,2.24]){
      p.box(wood,x+u,.34,z,.33,.26,4.6);
      p.box(wood,x,.34,z+u,4.6,.26,.31);
    }
    for(let i=0;i<(done?10:3);i++){
      const u=x+random(i,z)*3.46-1.72,v=z+random(x,i)*3.39-1.69;
      p.bud(done?'#6aa95b':'#949e83',u,.34,v,.41,.13,.43);
      if(done){
        p.drum('#417d5b',u,.71,v,.048,.74);
        p.bud(i%3?'#ff9c83':'#fcf1c1',u,1.12,v,.24,.22,.21);
      }
    }
    if(done)for(const u of [-1.3,1.2]){
      p.bud(white,x+u,1,z+1.7,.38,.29,.25);
      p.sphere(white,x+u+.22,1.34,z+1.7,.21);
      p.box('#f3a03d',x+u+.43,1.33,z+1.7,.34,.087,.1);
      for(const dx of [-.1,.1])p.drum(ink,x+u+dx,.61,z+1.7,.026,.51);
    }
    return;
  }
  if(kind===7){
    for(const u of [-1.8,1.8])for(const v of [-1.8,1.8])p.drum(wood,x+u,1.55,z+v,.13,3.1);
    p.box(roof,x,3.19,z,5.11,.33,5.11);
    p.cap(roof,x,4.26,z,3.98,2.33);
    p.drum(white,x,.7,z,1.29,.94);
    p.hoop(pal.light,x,2.04,z,1,1,.32);
    p.sphere(night?butter:glass,x,2,z,.45,.45,.45,night);
    return;
  }
  p.box(walls,x,h*.5,z,w,h,d);
  p.box(roof,x,h+.07,z,w+.24,.19,d+.25);
  p.cap(area===1&&kind!==8?'#3979a7':roof,x,h+.44,z,Math.max(w,d)*.76,.97,Math.max(w,d)*.76);
  p.box(wood,x,.32,z,w+.1,.29,d+.1);
  if(kind===6){
    p.box(ink,x,1.64,front+.07,4.37,2.23,.15);
    for(let i=0;i<8;i++)for(let j=0;j<4;j++){
      const color=done?[white,butter,accent,roof][(i+j*(area+1))%4]:['#b4bdbe','#d3cec4'][(i+j)%2];
      p.box(color,x+(i-3.5)*.514,.87+j*.516,front+.168,.49,.49,.094);
    }
    return;
  }
  p.box(roof,x,1.05,front+.054,.89,1.81,.11);
  for(const side of [-1,1]){
    p.box(win,x+side*(w*.31),1.33,front+.06,.66,.92,.105);
    for(let i=0;i<2;i++)p.box(win,x+w*.5*side,1.37,z+(i-.5)*d*.42,.135,.85,.65);
    if(h>3.35)p.box(win,x+side*(w*.31),2.71,front+.06,.66,.52,.105);
  }
  if(kind===0||kind===1||kind===5){
    for(let n=0;n<7;n++)p.box(n%2?white:accent,x+(n-3)*.603,2.19,front+.35,.61,.148,.89,0,0,.19);
    if(area===1&&kind===5){
      p.drum('#ae5642',x+1.6,h+1,z-.88,.35,2.2);
      p.drum('#773a39',x+1.6,h+2,z-.88,.44,.26);
    }
  }
  if(!detail)return;
  p.box('#ffd88c',x+.27,1,front+.15,.086,.126,.06);
  p.box(win,x,1.47,front+.12,.53,.49,.04);
  if(kind!==8){
    p.drum(wood,x-1.3,h+1.15,z-.11,.041,1.57);
    p.box(accent,x-.87,h+1.64,z-.11,.87,.53,.055);
    p.box(white,x-.99,h+1.64,z-.08,.12,.53,.036);
  }
}

export function blockParts(block,city,night,detail){
  const p=parts();
  for(const {left,top,w,d,area,kind} of block.rows){
    const x=left+(w-1)/2,z=top+(d-1)/2;
    if(kind===WOOD){
      p.box(ground(area,kind),x,-.115,z,w,.21,d);
      if(detail){
        for(let j=top;j<top+d;j++)p.box('#b88358',x,0,j+.36,w,.024,.066);
        if(top<=32&&top+d>32)for(let i=left;i<left+w;i++)for(const side of [-1,1]){
          if(i%3===1){
            p.drum(wood,i,.03,32+side*1.47,.11,1.37);
            p.drum(night?butter:white,i,.73,32+side*1.47,.133,.17,.133,night);
          }
          p.box(wood,i,.49,32+side*1.48,1,.07,.072);
        }
      }
    }else if(kind===FLAT){
      p.box(ground(area,kind),x,-.75,z,w,.46,d);
    }else{
      p.box(ground(area,kind),x,-.45,z,w,.85,d);
      if(detail&&kind===SAND&&w>2)p.bud('#e2b784',x,.03,z,.31,.1,.36);
    }
  }
  for(const lot of block.lots)home(p,lot,city,night,detail);
  for(const {x,z,h,area,tone} of block.trees){
    const colour=palette[area].trees[tone];
    if(detail){
      p.drum(wood,x,h*.35,z,.12,h*.7);
      p.drum('#749457',x,.008,z,.54,.04,.44);
    }
    if(area===1)p.cone(colour,x,h*.84,z,.79,h*.99);
    else{
      p.bud(colour,x,h*.75,z,.82,h*.48,.76);
      if(detail)p.bud(colour,x+.34,h*.69,z+.36,.59,.62,.55);
    }
  }
  for(const pin of block.pins){
    const {x,z,area,kind}=pin;
    const done=installed(city,pin);
    p.drum(areas[area].hue,x,.018,z,1.018,.046,1.018,night);
    p.drum(done?butter:white,x,.046,z,.81,.034,.81,night);
    if(kind===0)for(const side of [-1,1]){
      // Keep both lamps above the steps and out of the arrival camera's
      // cutaway around the traveler.
      const lampX=x+side*2.18,lampZ=z-2.16;
      p.drum(wood,lampX,.82,lampZ,.138,3.03);
      p.drum(ink,lampX,2.08,lampZ,.256,.11);
      p.drum(night?'#ffe27b':white,lampX,2.29,lampZ,.164,.46,.164,night);
      p.cone(pink,lampX,2.6,lampZ,.28,.27);
      p.drum('#734939',x+side*2.12,-.29,z+1.31,.25,1.47);
      p.drum(white,x+side*2.12,.45,z+1.31,.27,.1);
    }
  }
  return p.list;
}

export function launch(){
  const p=parts();
  p.box('#25557b',0,.14,0,5.3,.56,2.22);
  for(const side of [-1,1]){
    p.box(white,side*2.76,.21,0,.5,.51,1.94);
    p.box(white,side*3.11,.29,0,.33,.45,1.48);
    p.box('#e77946',0,.34,side*1.12,5.49,.19,.06);
    p.box(white,0,.58,side*1.04,5.23,.19,.11);
    for(const x of [-2.1,-1.56,2]){
      p.drum(ink,x,.94,side*.99,.031,.69);
    }
    p.box(white,-1.97,1.2,side,1.34,.06,.054);
    p.box(white,2.08,1.2,side,.95,.06,.054);
    p.hoop(pink,-.77,.93,side*1.06,.36,.36);
  }
  p.box(wood,0,.48,0,5.75,.075,2.01);
  p.box('#ffeacb',.27,.89,0,2.75,.91,1.81);
  p.box(glass,.22,1.36,0,2.84,.61,1.85);
  for(let i=0;i<=4;i++)p.box(white,-1.19+i*.7,1.34,0,.064,.65,1.89);
  p.box('#dd6044',.26,1.75,0,3.1,.18,2.03);
  p.drum('#344352',-.47,2.22,0,.24,.86);
  p.drum(white,-.47,2.35,0,.249,.19);
  p.drum(ink,1.17,2.34,0,.045,1.04);
  p.sphere('#ffe798',1.17,2.89,0,.16,.17,.16,true);
  return p.list;
}
export function moor(group,city,x,z,ride){
  const area=areas[location(city.at)];
  group.position.set(ride?x:area.x,level(city)+.07,ride?Math.max(67,z):68);
  group.rotation.y=ride?ride.angle:0;
}
