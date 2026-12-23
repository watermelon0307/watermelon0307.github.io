import {parts} from './miniature.mjs';
import {random,areas,pitch,piers,railInset} from './grid.mjs';
import {letters,blooms,lights} from './jobs.mjs';
const pi=Math.PI,half=pi*.5;
const paper='#fdf0d7',ink='#3c4d62',copper='#d16749',birch='#b07b58',gold='#fec55b',milk='#fff6e9';
const walls=[
  ['#cbd9de','#dfd5c7','#86b1cc','#e7e0d1','#adcbd8'],
  ['#f08a68','#dfac87','#eed9a6','#e4c69a','#e8b493'],
  ['#b4887d','#dcc7b2','#e3d3c9','#cab3b7','#9baabf'],
  ['#9ccac9','#ea9786','#ebdcba','#f3c9b0','#f0cfb7'],
  ['#fff0c9','#c2dad0','#e7c185','#afd5ce','#f4dabe'],
  ['#93c8c6','#e5ebd6','#e4ae8e','#ede3c0','#bad5df']
];
const roof=['#4d708a','#af5845','#85536b','#306383','#527d67','#376b79'];
const greens=['#288369','#84b764','#3d9381','#84af73','#fe9e8e','#92b960'];
const umbrellas=['#f77a62','#2ca09b','#e2b440','#3e849e','#ec8459'];
const nightGlass=['#4c6981','#ffe699','#ffb55e','#6d96be','#675c82'];
const bright=['#f8ce50','#f2986d','#d797df','#5cd4ec','#7de09c','#f4b86b'];
const bulbs=['#fbe5a2','#ffb98f','#9bebff','#ffd08a','#ffe7ae'];
export const skies=[
  ['#a8d7ed','#f2eedc','#6db6c1','#ffe6bd','#fee9d0','#a6a5bc',2.04,2.06],
  ['#6bc3ed','#d5f0f8','#52b1c3','#fff4dc','#fff5e1','#9b99b9',2.26,2.22],
  ['#9576b3','#ffc8aa','#7694ad','#ffd597','#ffd7b9','#8e89ad',2.09,1.99],
  ['#162746','#695788','#284b70','#b6ceff','#95aceb','#696992',1.82,1.62]
];
function planting(p,t){
  const {x,h,z}=t;
  const i=Math.floor(random(x,z,2)*greens.length),f=greens[i];
  p.drum(birch,x,h*.26,z,.105,h*.54);
  p.bud(f,x,h*.72,z,.71,h*.51,.63);
  if(i%2)p.bud(i===1?'#a3c869':f,x+.38,h*.62,z+.26,.48,.62,.48);
  p.drum('#80a18a',x+.12,.015,z,.56,.018,.44);
}
function lane(p,block){
  const {x,z,park,inlet}=block;
  // Keep the canal open except for the nine marked bridges.
  const begin=z===66?68.5:z,end=z===55?63.5:z===121?125.5:z+pitch;
  const mid=(begin+end)/2,d=end-begin,along=x+pitch*.5;
  p.box('#758493',along,-.26,mid,pitch,.39,d);
  const left=begin===z?.94:0,right=end===z+pitch?.94:0;
  p.box(park?'#9ac686':'#e3d6ba',along,-.083,mid+(left-right)/2,9.15,.15,d-left-right);
  if(park){
    p.box('#e9dbb8',along,.005,mid,9.03,.036,.94);
    p.box('#ebd8ad',along,.006,mid,.71,.036,d-left-right);
  }
  if(left)p.box('#e9ddbc',along,-.048,z,3,.04,.06);
  if(!inlet){
    p.box('#e9ddbc',x,-.048,z+5.5,.06,.04,3);
    for(let i=-2;i<=2;i++)p.box('#e1ddd0',x+i*.34,-.04,z+1.85,.17,.032,.68);
  }
  if(z===55&&x%22===11){
    p.box('#d5b384',x,-.25,65.93,5,.45,5.25);
    for(const dx of [-2.48,2.48]){
      p.box('#ad4b48',x+dx,.31,66,.097,.098,5);
      for(const oz of [-2,0,2])p.box('#7c665c',x+dx,.053,66+oz,.13,.66,.13);
    }
  }
  if(z===121){
    p.box('#f8efcb',along,-.36,125.48,11,.76,.27);
    p.box('#9bcfd1',along,-.48,126,10.71,.033,.39);
  }
}

// A row of shops or offices. Upper floors keep their glass bands on all
// four faces, so an orbit doesn't reveal an unfinished rear elevation.
function house(p,b,block,night,detailed){
  const {x,z,h,w,d}=b,{pin,area}=block;
  const n=i=>random(x*2,z*2,i);
  const hue=walls[area][Math.floor(n(0)*5)],c=pin?areas[area].hue:roof[area];
  const edge=pin?paper:ink;
  const glass=night?nightGlass[Math.floor(n(15)*5)]:['#5491a7','#6c9eb0','#799ea7','#99bec4'][Math.floor(n(16)*4)];
  const storefront=pin||n(1)<.52;
  const face=z+d/2,side=x-w/2;
  p.box(hue,x,h/2,z,w,h,d);
  p.box('#b7b7ae',x,.046,z,w+.31,.124,d+.32);
  p.box(c,x,h+.097,z,w+.166,.204,d+.163);
  p.box(night?ink:edge,x,h*.94,z,w+.062,.123,d+.06);
  const pitched=!pin&&area!==0&&h<3.9&&n(7)<.65;
  if(pitched){
    p.cap(roof[area],x,h+.82,z,.806*w,1.4,.806*d);
  }else if(!pin&&detailed){
    p.box(edge,x+w*.14,h+.44,z-d*.155,1.15,.57,1.06);
    p.box(ink,x+w*.14,h+.719,z-d*.155,1.2,.055,1.11);
    if(h>4.4){
      p.drum(ink,x-.27,h+.94,z+d*.243,.037,1.83);
      p.glow('#ff9650',x-.27,h+1.89,z+d*.243,.105,.17,.105);
    }
  }
  const levels=Math.max(0,Math.floor((h-1.15)/1.11));
  const window=night?p.glow:p.box;
  if(detailed){
    for(let i=0;i<levels;i++){
      const y=1.71+i*1.09;
      const glaze=night?nightGlass[Math.floor(n(i+3)*5)]:glass;
      window(glaze,x,y,z,w+.048,.47,d-.74);
      window(glaze,x,y,z,w-.65,.47,d+.048);
    }
    if(levels>0){
      for(const s of [-1,1]){
        p.box(hue,x+s*w*.189,h*.52,z,.102,h*.8,d+.085);
        p.box(hue,x,h*.52,z+s*d*.204,w+.085,h*.72,.106);
      }
    }
  }else if(levels>0){
    window(glass,x,h*.56,z,w+.048,h*.54,d-.81);
    window(glass,x,h*.56,z,w-.8,h*.54,d+.049);
  }
  if(!detailed&&!pin)return;
  const door=x-w*.19;
  const warmth=night?bulbs[Math.floor(n(4)*5)]:glass;
  p.box(ink,door,.58,face,.75,1.174,.109);
  window(warmth,door,.7,face+.067,.57,.709,.058);
  window(warmth,x+w*.16,.72,face,w*.4,.664,.108);
  window(warmth,side,.718,z,.105,.67,d*.7);
  if(storefront){
    const awning=pin?areas[area].hue:umbrellas[Math.floor(n(8)*umbrellas.length)];
    const count=pin?9:5;
    for(let i=0;i<count;i++){
      p.box(i%2?milk:awning,x+(i+.5-count/2)*(w/count),1.18,face+.24,w/count+.002,.14,.67,0,0,.19);
    }
    p.box(c,side+.15,1.662,face+.15,.134,.872,.41);
    p.glow(bright[area],side+.15,1.64,face+.37,.109,.56,.067);
  }
}
function gate(p,block,lit){
  const {pin}=block;
  const {x,z,area}=pin;
  const color=areas[area].hue;
  p.drum(color,x,-.032,z,1.27,.078);
  p.hoop(lit?'#fff4b8':paper,x,.039,z,1.079,1.079,half,true);
  p.drum(ink,x+2.672,.906,z-2.654,.078,1.84);
  p.box(color,x+2.67,1.79,z-2.661,.75,.66,.15);
  p.glow('#ffeba6',x+2.67,1.79,z-2.567,.443,.165,.05);
}
function ferris(p,x,z,h,lit){
  const r=3.82,y=h+4.34;
  p.hoop('#fedb98',x,y,z,r,r,0,true);
  p.hoop('#dd6659',x,y,z+.04,r*.806,r*.806);
  for(let i=0;i<10;i++){
    const a=i*pi/5,u=x+Math.sin(a)*r,v=y+Math.cos(a)*r;
    p.box(lit?gold:milk,(u+x)/2,(y+v)/2,z,.064,r,.061,0,-a);
    p.box(umbrellas[i%5],u,v-.289,z,.685,.462,.72);
    p.glow(lit?paper:'#9ddce0',u,v-.163,z,.59,.173,.76);
  }
  for(const s of [-1,1])p.box('#cf6250',x+s*.83,h+2.37,z+.26,.244,4.911,.18,0,s*.342);
  p.sphere(gold,x,y,z+.46,.364,.364,.237,true);
}
// Tilt the glass toward the sky. Identical flat panels viewed from above
// would otherwise lose almost half a tile at the normal camera elevation.
function skylight(p,x,h,z,panel,colour){
  const yaw=-.58,tilt=-.49,a=Math.cos(yaw),b=Math.sin(yaw),c=Math.cos(tilt),s=Math.sin(tilt);
  const y=h+2.36;
  const front=(material,t,u,v,d,w,height,thickness)=>{
    const depth=s*v+c*d;
    material(t,x+a*u+b*depth,y+c*v-s*d,z-b*u+a*depth,w,height,thickness,yaw,0,tilt);
  };
  for(const u of [-.74,.74])p.box(ink,x+a*u,h+1.37,z-b*u,.125,1.95,.125);
  front(p.box,ink,0,0,0,2.4,2.4,.184);
  front(p.glow,panel.daily?'#9eecff':gold,0,0,.105,2.29,2.29,.066);
  front(p.box,'#243245',0,0,.15,2.2,2.2,.058);
  panel.tiles.forEach((v,k)=>{
    const tint=v===1?(panel.daily?'#affdff':'#ffd676'):v===0?colour:'#384052';
    front(v===1?p.glow:p.box,tint,(k%5-2)*.419,(2-Math.floor(k/5))*.419,.203,.382,.382,.078);
  });
}
// A station planter uses existing instanced primitives. Additional
// contributions fill the planter without adding unbounded geometry.
function planter(p,x,z,seeds){
  // Below the station awning, to the window side of the door. Keep the
  // entire bed clear of the elevated line and its supports.
  p.box('#784e4a',x,.095,z,2.32,.19,.51);
  p.box('#935d55',x,.325,z,2.42,.36,.56);
  p.box('#e6a47d',x,.5,z,2.52,.12,.64);
  p.box('#704a4e',x,.57,z,2.4,.02,.52);
  seeds.forEach((count,i)=>{
    for(let j=0;j<count;j++){
      const u=x+(i-1)*.8+(j===0?0:j===1?-.256:.256),y=j===0?1.11:.896;
      p.box('#30806b',u,(y+.57)*.5,z,.057,y-.57,.057);
      p.bud('#67ad7a',u+.087,.7,z+.074,.148,.104,.127);
      p.sphere(['#ff95b7','#ffca37','#a191fa'][i],u,y,z,.183,.174,.154);
      p.sphere('#fff2be',u,y,z+.142,.096,.091,.055,true);
    }
  });
}
function landmark(p,block,city,night){
  const {pin,area}=block;
  const x=block.x+5.5,z=block.z+5.5;
  const h=(block.buildings[0]?.h||0)+.19;
  const color=areas[area].hue,tint=bright[area];
  const lit=lights(city,area);
  gate(p,block,lit);
  switch(pin.kind){
    case 0:
      if(city.planters?.[area])planter(p,x+.59,z+3.82,city.planters[area]);
      city.windows?.[area]?.forEach((panel,i,all)=>{
        const dx=all.length===1?0:(i-.5)*2.85;
        skylight(p,x+dx*.84-.85,h,z+dx*.55+1.1,panel,color);
      });
      // Curved, cantilevered station roof with a circular station clock.
      for(let i=-2;i<=2;i++)p.box(i%2?'#aed8d8':paper,x+i*1.23,h+.68-Math.abs(i)*.18,z,1.3,.25,6.6,0,-i*.14);
      p.box(color,x,2.196,z+3.119,4.31,.992,.179);
      p.hoop(paper,x,2.217,z+3.248,.36,.36);
      p.box(paper,x+.083,2.26,z+3.255,.26,.068,.109,0,.43);
      p.box(paper,x,2.1,z+3.255,.059,.245,.114);
      for(let i=0;i<3;i++)p.glow(tint,x-1.65+i*.398,2.2,z+3.242,.22,.37,.064);
      break;
    case 1:
      p.box(copper,x,h+1.25,z,2.36,1.88,.35);
      p.box(milk,x,h+1.25,z+.19,2.12,1.7,.17);
      for(const s of [-1,1])p.box(copper,x+s*.493,h+1.58,z+.296,1.44,.122,.08,0,s*.717);
      if(letters(city,area))p.sphere(gold,x+1.282,h+2.097,z,.463,.463,.463,true);
      break;
    case 2:
      for(let j=0;j<3;j++){
        p.box([color,paper,bright[area]][j],x-.56+j*.46,h+.691,z, .421,1.42,.78,0,j===2?-.37:0);
      }
      if(letters(city,area))for(let i=0;i<6;i++)
        p.bud(i%2?'#ffaf22':paper,x+(i-2.5)*.644,2.05,z+3.36,.24,.35,.228);
      break;
    case 3:
      p.sphere('#9ee2d2',x,h,z,2.58,2.186,2.59);
      for(const r of [-.57,0,.57]){
        p.place('hoop',milk,x,h,z,2.635,2.24,1.44,r+half);
      }
      p.drum(paper,x,h+2.211,z,.46,.22);
      break;
    case 4:
      p.drum('#497c7a',x,.115,z,1.29,.25);
      p.drum('#b5e3e6',x,.266,z,1.095,.053);
      p.drum('#f5d596',x,.53,z,.284,.978);
      p.sphere('#d7fcf0',x,1.134,z,.309,.309,.309);
      for(const sign of [-1,1])for(let j=0;j<4;j++){
        const a=x+sign*2.7,b=z+j-1.6;
        p.box(birch,a,.201,b,.88,.46,.969);
        p.bud('#5d9b61',a,.51,b,.47,.31,.46);
        if(blooms(city,area))p.sphere(j%2?'#ff8c97':'#ffdc72',a,.851,b,.326,.286,.3);
      }
      break;
    case 5:
      for(let i=-1;i<=1;i++){
        p.box(color,x+i*1.922,h+.364,z,2.1,.167,6.26,0,.324);
        p.drum(i===1?ink:paper,x+i*1.923,h+.68,z-1.42,.281,2.122);
      }
      break;
    case 6:{
      const tall=[6,2.91,3.8,2.06,3.8,6.44][area];
      if(area===3){
        for(let j=-2;j<=2;j++)p.box(color,x+j*1.15,h+1.24,z,1.162,2.3,.55);
        for(let j=-2;j<=2;j++)p.glow(lit?bright[j+2]:'#94aed3',x+j*1.15,h+1.17,z+.318,.747,1.16+j%2*.6,.213);
      }else{
        for(let i=0;i<4;i++)p.drum(i%2?color:paper,x,h+(i+.5)*tall/4,z,1.06-i*.11,tall/4);
        p.drum(ink,x,h+tall,z,1.232,.33);
        p.drum(lit?'#fff0ac':'#91b6cb',x,h+tall+.68,z,.789,1.33,.789,lit);
        p.cone(area===5?copper:color,x,h+tall+1.9,z,1.255,1.18);
        if(lit){
          for(const r of [1.38,1.73])p.hoop(tint,x,h+tall+.529,z,r,r,half,true);
        }
      }
      break;
    }
    case 7:
      if(area===3){ferris(p,x,z,h,lit||night);break;}
      if(!area){
        for(const s of [-1,1]){
          p.box('#6e97ac',x+s*1.382,h+4,z,2.3,8,3);
          for(let j=1;j<=5;j++)p.glow(night?'#fce2b0':'#b3e0ed',x+s*1.382,h+j*1.49,z,2.36,.317,3.07);
          p.cone(color,x+s*1.382,h+9,z,1.3,2);
        }
      }else{
        for(let i=0;i<4;i++)p.box(milk,x+(i%2?1:-1)*2,h+1.197,z+(i>1?1:-1)*2,.25,2.58,.25);
        p.cap(color,x,h+3.101,z,4.26,1.364);
        p.hoop(tint,x,h+1.41,z,1.075,1.075,0,true);
      }
      break;
  }
}
export function blockParts(block,city,night,detailed){
  const p=parts();
  lane(p,block);
  for(const t of block.trees)planting(p,t);
  for(const b of block.buildings)house(p,b,block,night,detailed);
  if(block.pin)landmark(p,block,city,night);
  return p.list;
}

// Ring viaduct aligned to the six platforms. The rail centre is one and
// a half cells north/west of the walking route, clear of station doors.
export const railHeight=3.26;
export {railInset};
export function railway(){
  const p=parts();
  for(const vertical of [false,true])for(const u of vertical?[33,165]:[33,99]){
    const start=33-railInset,len=vertical?66:132;
    function beam(c,off,h,span,y,d,along=0){
      const mid=start+.5*len+along,side=u-railInset+off;
      p.box(c,vertical?side:mid,h,vertical?mid:side,vertical?d:span,y,vertical?span:d);
    }
    beam('#a2b4be',0,railHeight-.24,len+.11,.32,1.41);
    beam('#4c6177',0,railHeight-.08,len+.12,.13,1.31);
    for(const dir of [-1,1]){
      beam('#e2dace',dir*.363,railHeight,len+.138,.074,.083);
      beam('#ecb75e',dir*.649,railHeight-.228,len+.124,.098,.13);
    }
    for(const col of piers){
      if(col.vertical!==vertical||(vertical?col.x:col.z)!==u-1)continue;
      const pos=(vertical?col.z:col.x)-start-.5*len;
      beam('#c4cdd0',railInset-1,1.41,.347,2.88,.346,pos);
      beam('#778997',0,2.711,.441,.328,1.67,pos);
    }
  }
  return p.list;
}
