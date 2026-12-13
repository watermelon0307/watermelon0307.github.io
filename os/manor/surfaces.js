// Original tiled floors, woven carpet, and the scenery behind the glazing.
import * as T from '../../vendor/three/three.min.js';

export function texture(size, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d');
  c.scale(size/1024, size/1024);
  draw(c);
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function circle(c, x, y, r, color) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x,y,r,0,Math.PI*2);
  c.fill();
}

export function landscape(id, rand, side=false) {
  return texture(1024, c => {
    const day = id === 'garden', night = id === 'hall';
    const gradient = c.createLinearGradient(0,0,0,1024);
    const colors = day ? ['#4ab4f6','#e4ffff','#ffeac0'] :
      night ? ['#0b1248','#5759ac','#ffa8cc'] : ['#072653','#3596da','#ffcb9a'];
    colors.forEach((color,i)=>gradient.addColorStop(i*.5,color));
    c.fillStyle = gradient;
    c.fillRect(0,0,1024,1024);
    if (!day) {
      for (let i=0;i<580;i++) circle(c,rand()*1024,rand()*700,rand()**5*2+.5,'#fff8da');
      if (!side) {
      circle(c,660,288,102,'#ffefbf30');
      circle(c,660,288,75,'#fff8cf');
      if (night) circle(c,627,262,69,'#32397c');
      }
    }
    for(let i=0;i<14;i++) {
      const x=rand()*1024, y=330+rand()*290;
      for(let j=0;j<12;j++) circle(c,x+rand()*260,y+rand()*32,rand()*36+8,day?'#ffffffa0':'#ffdafa16');
    }
    for(let layer=0;layer<3;layer++) {
      c.fillStyle = (day?['#a5d2dc','#699ebd','#328599']:['#474875','#283865','#142947'])[layer];
      c.beginPath(); c.moveTo(0,1024);
      for(let x=0;x<=1024;x+=16) c.lineTo(x,630+layer*92+85*Math.sin(x/110+layer)+rand()*35);
      c.lineTo(1024,1024); c.fill();
    }
    for(let i=0;i<26;i++) {
      const x=rand()*1024, y=610+rand()*220, w=25+rand()*40;
      c.fillStyle=day?'#fff4dd':'#233760'; c.fillRect(x,y,w,245);
      c.fillStyle=day?'#e07653':'#152044';
      c.beginPath();c.moveTo(x-6,y);c.lineTo(x+w/2,y-45-rand()*85);c.lineTo(x+w+6,y);c.fill();
      for(let j=0;j<5;j++) c.fillRect(x+5,y+10+j*23,6,13);
      for(let j=0;j<5;j++) if(rand()>.4) {c.fillStyle=day?'#24689b':'#ffd091';c.fillRect(x+w-14,y+10+j*23,6,13);}
    }
    if(day) {
      c.fillStyle='#4ac6cd'; c.fillRect(0,843,1024,181);
      c.fillStyle='#ffffffe6'; for(let i=0;i<100;i++)c.fillRect(rand()*1024,850+rand()*160,rand()*70,2);
    }
  });
}

export function floorMap(id, rand) {
  return texture(1024,c=>{
    const wood = id==='study';
    const colors = wood?['#9c5638','#733a26','#87432c','#a15c3a']:
      id==='hall'?['#302e50','#413f65']:['#e2cdb1','#fffae6'];
    for(let row=0;row<16;row++){
      const w=wood?256:64;
      for(let col=-1;col<16;col++) {
        const x=col*w+(wood?(row%3)*84:0), y=row*64;
        c.fillStyle=wood?colors[Math.floor(4*rand())]:colors[(row+col+2)%2];
        c.fillRect(x,y,w,64);
        c.strokeStyle='#23122256';c.strokeRect(x,y,w,64);
        c.fillStyle='#fff1cf25';c.fillRect(x,y+1,w,2);
        if(wood)for(let i=0;i<55;i++){
          c.fillStyle=rand()>.5?'#fff2c211':'#1a051316'; c.fillRect(x+rand()*120,y+rand()*63,rand()*128,1);
        }
      }
    }
  });
}

export function rugMap(id) {
  return texture(1024,c=>{
    c.translate(512,512);
    const gold='#efc27a', base=id==='hall'?'#292057':id==='garden'?'#287b76':'#872337';
    circle(c,0,0,512,base);
    for(const r of [500,487,432,419,390,225,214,84]) {
      c.strokeStyle=gold;c.lineWidth=r===487?9:4;
      c.beginPath();c.arc(0,0,r,0,Math.PI*2);c.stroke();
    }
    for(let i=0;i<24;i++){
      c.rotate(Math.PI/12);
      c.fillStyle=gold;
      c.beginPath();c.moveTo(0,-440);c.lineTo(19,-458);c.lineTo(0,-479);c.lineTo(-19,-458);c.fill();
      c.beginPath();c.moveTo(0,-377);c.bezierCurveTo(94,-268,23,-242,0,-228);c.bezierCurveTo(-23,-242,-94,-268,0,-377);c.stroke();
      if(i%3===0){
        c.beginPath();c.moveTo(0,-210);c.lineTo(39,-76);c.lineTo(0,0);c.lineTo(-39,-76);c.fill();
        c.beginPath();c.moveTo(0,-201);c.lineTo(30,-76);c.lineTo(0,0);c.fillStyle=base;c.fill();
      }
    }
    circle(c,0,0,35,gold);
  });
}

export function halo(dark) {
  return texture(128,c=>{
    const gradient=c.createRadialGradient(512,512,0,512,512,512);
    gradient.addColorStop(0,dark?'#190d20d0':'#fff1b7de');
    gradient.addColorStop(.4,dark?'#190d2088':'#ffb44555');
    gradient.addColorStop(1,'transparent');
    c.fillStyle=gradient;c.fillRect(0,0,1024,1024);
  });
}
