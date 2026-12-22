// A souvenir is a fresh drawing of an already public checkpoint. No DOM
// captures, remote images, author text, names, chat, personal IDs or file paths.
import {site,cellOf} from './atlas.mjs';
import {fault} from './session.mjs';

const mint='#8cddce',sand='#ffda99',ink='#102a33',ivory='#fff1cc',gray='#81a7a3';
const allowed=n=>Number.isInteger(n)&&n>=0&&n<96;
const number=n=>Number.isSafeInteger(n)&&n>=0?String(n).padStart(2,'0'):'–';
export function publicMap(data) {
  const map=data?.board?.atlas;
  if(typeof map?.tiles!=='string'||!/^[prbxw?]{96}$/.test(map.tiles))throw fault('FILE');
  const known=i=>allowed(i)&&map.tiles[i]!=='?';
  const marker=data.board.marker&&cellOf(data.board.marker);
  return {
    tiles:map.tiles,round:number(data.round),chapter:number(data.chapter),
    positions:data.cards.filter(c=>known(cellOf(c))&&Number.isInteger(c.seat)&&c.seat>=1&&c.seat<=8)
      .map(c=>[cellOf(c),c.seat]),
    spots:data.scene.spots.filter(p=>!p.used&&known(site(p))).map(site),
    actors:map.actors.map(p=>p.cell).filter(known),
    marker:known(marker)?marker:null
  };
}
function draw(map,canvas) {
  canvas.width=1600;canvas.height=1280;
  const c=canvas.getContext('2d',{alpha:false});
  if(!c)throw fault('FILE');
  const rect=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
  const line=(coords,color,width=2,fill=false)=>{
    c.beginPath();
    for(let i=0;i<coords.length;i+=2)c.lineTo(coords[i],coords[i+1]);
    if(fill){c.closePath();c.fillStyle=color;c.fill();}
    else {c.strokeStyle=color;c.lineWidth=width;c.stroke();}
  };
  const txt=(value,x,y,size,color,align='center',font='monospace')=>{
    c.fillStyle=color;c.font='bold '+size+'px '+font;c.textAlign=align;c.textBaseline='middle';
    c.fillText(value,x,y);
  };
  const ring=(x,y,r,color,fill=false)=>{
    c.beginPath();c.arc(x,y,r,0,2*Math.PI);
    if(fill){c.fillStyle=color;c.fill();}
    else {c.strokeStyle=color;c.lineWidth=2;c.stroke();}
  };
  const star=(x,y,r,color)=>line([x,y-r,x+r*.21,y-r*.21,x+r,y,x+r*.21,y+r*.21,
    x,y+r,x-r*.21,y+r*.21,x-r,y,x-r*.21,y-r*.21],color,1,true);
  const bg=c.createLinearGradient(0,0,1600,1280);
  bg.addColorStop(0,'#1b4a50');bg.addColorStop(.55,ink);bg.addColorStop(1,'#0b1e30');
  rect(0,0,1600,1280,bg);
  c.lineCap='round';c.lineJoin='round';
  c.save();
  c.translate(1320,970);c.rotate(-.55);
  for(let i=1;i<46;i++){
    c.beginPath();c.ellipse(0,0,i*33,i*18,0,0,Math.PI*2);
    c.lineWidth=1.3;c.strokeStyle='#aedcc41c';c.stroke();
  }
  c.restore();
  c.strokeStyle='#9ed6bd75';c.lineWidth=1.6;c.strokeRect(30,30,1540,1220);
  for(const x of [30,1570])for(const y of [30,1250])star(x,y,12,sand);
  txt('W A R M T H   /   T A B L E',136,99,24,mint,'left');
  txt('Expedition Atlas',134,172,73,ivory,'left','Georgia, serif');
  txt('CHAPTER '+map.chapter,1160,114,28,sand,'right');
  txt('ROUND '+map.round,1160,164,28,ivory,'right');
  ring(1377,140,62,gray);ring(1377,140,50,gray);
  for(let i=0;i<16;i++){
    c.save();c.translate(1377,140);c.rotate(i*Math.PI/8);line([0,52,0,i%4===0?72:58],gray);c.restore();
  }
  star(1377,140,61,mint);line([1377,79,1391,140,1377,140],sand,1,true);
  ring(1377,140,8,ink,true);ring(1377,140,4,sand,true);
  const start=140,top=272,side=110;
  for(let i=0;i<12;i++)txt(String.fromCharCode(65+i),start+i*side+55,241,26,gray);
  for(let i=0;i<8;i++)txt(i+1,start-44,top+i*side+55,26,gray);
  const colors={p:'#2f5854',r:'#645740',x:'#3c4953',b:'#79573f',w:'#245479','?':'#132f3a'};
  for(const [i,k] of [...map.tiles].entries()){
    const x=start+side*(i%12)+side/2,y=top+side*Math.floor(i/12)+side/2;
    c.save();c.translate(x,y);
    rect(-53,-53,106,106,colors[k]);
    if(k==='?'){
      // Constant symbol regardless of the terrain or contents under the fog.
      for(const d of [-18,0,18])line([-18+d,-15-d,18+d,21-d],'#30535b',4);
      c.restore();continue;
    }
    if(k==='p'){
      for(const [a,b] of [[-27,17],[15,-22],[29,28]]){
        line([a-6,b-6,a,b+1,a+6,b-8],'#528579',3);
      }
    }
    if(k==='r'){
      line([-38,30,-7,-24,6,-6,15,-16,39,30,-38,30],'#c7ab73',4);
      line([-21,0,-7,-24,6,-6,0,3,-6,-3,-11,4],ivory,1,true);
    }
    if(k==='w'){
      for(const dy of [-20,0,20])line([-32,dy,-24,dy-5,-8,dy+5,8,dy-5,24,dy+5,32,dy],'#80b6c8',4);
    }
    if(k==='x'){
      for(const dy of [-24,0,24]){
        line([-32,dy,32,dy],'#819299',4);
        line([dy===0?-14:12,dy,dy===0?-14:12,dy+20],'#819299',4);
      }
    }
    if(k==='b'){
      for(let j=0;j<6;j++)rect(-33,-38+13*j,66,9,'#ddaf75');
      for(const dx of [-26,26])line([dx,-42,dx,42],'#6b3821',5);
    }
    if(map.marker===i)star(31,30,16,sand);
    if(map.actors.includes(i))line([-35,-46,-24,-34,-35,-22,-46,-34],mint,1,true);
    if(map.spots.includes(i))ring(34,-33,10,sand,true);
    const at=map.positions.find(p=>p[0]===i);
    if(at){
      ring(0,0,31,ink,true);ring(0,0,27,ivory,true);txt(at[1],0,2,34,ink);
    }
    c.restore();
  }
  const explored=map.tiles.replaceAll('?','').length;
  txt('EXPLORED  '+explored+' / 96',140,1204,24,ivory,'left');
  for(let i=0;i<96;i++)rect(550+i*9.5,1197,7,14,i<explored?mint:'#365258');
}
export async function postcard(save) {
  const canvas=document.createElement('canvas');
  try{
    draw(publicMap(save.data),canvas);
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
    if(!blob?.size||blob.type!=='image/png')throw fault('FILE');
    return blob;
  } finally {canvas.width=0;canvas.height=0;}
}
