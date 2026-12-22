// 沒有照片的停留點（用真的海岸線畫）和紀念卡。都是畫布畫的，不是 AI 生的圖。
import {vignette} from './map.mjs';
import {yearText} from './ai.mjs';

const SERIF='"Songti TC","Noto Serif TC","Source Han Serif TC",serif',SANS='-apple-system,"PingFang TC","Noto Sans TC",sans-serif';
const SKY={清晨:['#f6c7b4','#8fb2cf',.5],上午:['#cfe6f2','#ffffff',.18],午後:['#f7dfae','#dcebe6',.34],傍晚:['#ef9a6c','#5b4a7d',.6],夜裡:['#16264a','#0a1226',.62]};
export const make=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c;};
function wrapText(g,text,max,lines) {
  const out=[];let cur='';
  for (const ch of String(text)) {if (ch==='\n'||g.measureText(cur+ch).width>max) {out.push(cur);cur=ch==='\n'?'':ch;if (out.length===lines) break;} else cur+=ch;}
  if (out.length<lines&&cur) out.push(cur);
  else if (out.length===lines&&(cur||out.join('').length<String(text).length)) out[lines-1]=out[lines-1].slice(0,-1)+'…';
  return out;
}
const spanOf=(i,n)=>[13,8,5.2,3.6,2.6][Math.min(4,i)]||13;
/** 一個停留點的畫面：城市附近的地圖，照時段換光線 */
export async function scene(g,w,h,trip,i,styleId) {
  const stop=trip.stops[i]||{},c=trip.city,dark=stop.time==='夜裡',span=spanOf(i),shift=span*.16;
  const s=await vignette(g,w,h,{lat:c.lat-shift*.35,lng:c.lng+shift*(i%2?-1:1),span,styleId:styleId||'porcelain',night:dark||styleId==='lamp'});
  const [a,b,k]=SKY[stop.time]||SKY.午後;
  g.save();
  const sky=g.createLinearGradient(0,0,w*.3,h);sky.addColorStop(0,a);sky.addColorStop(1,b);
  g.globalCompositeOperation=dark?'multiply':'soft-light';g.globalAlpha=dark?.55:Math.min(1,k*1.5);g.fillStyle=sky;g.fillRect(0,0,w,h);
  g.globalCompositeOperation='source-over';g.globalAlpha=k*.34;g.fillRect(0,0,w,h);
  g.restore();
  const x=w/2-shift*(i%2?-1:1)*w/span,y=h/2-shift*.35*w/span,u=w/720,ink=dark||styleId==='lamp'?'#f3ecdc':s.ink;
  g.save();g.strokeStyle=s.dot;g.fillStyle=s.dot;
  for (const [r,o] of [[62,.18],[40,.32],[21,.55]]) {g.globalAlpha=o;g.lineWidth=1.6*u;g.beginPath();g.arc(x,y,r*u,0,7);g.stroke();}
  g.globalAlpha=1;g.beginPath();g.arc(x,y,6.5*u,0,7);g.fill();g.strokeStyle='#fff';g.lineWidth=2.4*u;g.stroke();
  g.restore();
  // 字放在暗下來的底邊上，什麼底色都讀得到
  const shade=g.createLinearGradient(0,h*.52,0,h);shade.addColorStop(0,s.halo+'00');shade.addColorStop(1,(dark?'#0a1226':s.halo)+'e6');g.fillStyle=shade;g.fillRect(0,h*.52,w,h*.48);
  g.fillStyle=ink;g.textBaseline='alphabetic';
  g.font='600 '+40*u+'px '+SERIF;const l=wrapText(g,stop.place||c.zh,w-80*u,2);
  l.forEach((t,n)=>g.fillText(t,40*u,h-(l.length-1-n)*50*u-68*u));
  g.font='500 '+19*u+'px '+SANS;g.globalAlpha=.78;g.fillText('第 '+(i+1)+' 站 · '+(stop.time||''),40*u,h-34*u);g.globalAlpha=1;
}
function seal(g,x,y,r,color,top,bottom) {   // 郵戳
  g.save();g.translate(x,y);g.rotate(-.16);g.strokeStyle=color;g.fillStyle=color;g.globalAlpha=.72;
  g.lineWidth=r*.045;g.beginPath();g.arc(0,0,r,0,7);g.stroke();g.lineWidth=r*.022;g.beginPath();g.arc(0,0,r*.72,0,7);g.stroke();
  g.font='600 '+r*.17+'px '+SANS;g.textAlign='center';g.textBaseline='middle';
  const t=Array.from(top.toUpperCase().slice(0,20)),step=Math.min(.24,4.4/t.length);
  t.forEach((ch,i)=>{g.save();g.rotate((i-(t.length-1)/2)*step);g.fillText(ch,0,-r*.86);g.restore();});
  const l=bottom.split('\n');l.forEach((s,i)=>{g.font='600 '+r*(i?.17:.27)+'px '+(i?SANS:SERIF);g.fillText(s,0,(i-(l.length-1)/2)*r*.36);});
  g.lineWidth=r*.04;for (let i=0;i<3;i++) {g.beginPath();for (let k=0;k<=20;k++) {const px=r*1.12+k*r*.055,py=(i-1)*r*.26+Math.sin(k*.9)*r*.05;k?g.lineTo(px,py):g.moveTo(px,py);}g.stroke();}
  g.restore();
}
function round(g,x,y,r,img,name,bg) {
  g.save();g.beginPath();g.arc(x,y,r,0,7);g.fillStyle=bg;g.fill();g.clip();
  if (img) {const k=Math.max(2*r/img.width,2*r/img.height);g.drawImage(img,x-img.width*k/2,y-img.height*k/2,img.width*k,img.height*k);}
  else {g.fillStyle='#fff';g.font='600 '+r*.9+'px '+SERIF;g.textAlign='center';g.textBaseline='middle';g.fillText(Array.from(name||'·')[0],0+x,y+r*.05);}
  g.restore();g.save();g.strokeStyle='#fff';g.lineWidth=5;g.beginPath();g.arc(x,y,r,0,7);g.stroke();g.restore();
}
/** 紀念卡 1080×1440。cover＝第一張照片（沒有就畫地圖） */
export async function souvenir(trip,{cover=null,who,userName='',faces=[],styleId='porcelain'}) {
  const c=make(1080,1440),g=c.getContext('2d'),H=880;
  g.fillStyle='#f8f4ec';g.fillRect(0,0,1080,1440);
  g.save();g.beginPath();g.rect(48,48,984,H-48);g.clip();
  if (cover) {const k=Math.max(984/cover.width,(H-48)/cover.height),w=cover.width*k,h=cover.height*k;g.drawImage(cover,48+(984-w)/2,48+(H-48-h)/2,w,h);}
  else {const m=make(984,H-48);await vignette(m.getContext('2d'),984,H-48,{lat:trip.city.lat,lng:trip.city.lng,span:16,styleId});g.drawImage(m,48,48);m.width=0;
    const x=540,y=48+(H-48)/2;g.strokeStyle='#b4533a';g.lineWidth=3;for (const [r,o] of [[120,.16],[78,.3],[42,.5]]) {g.globalAlpha=o;g.beginPath();g.arc(x,y,r,0,7);g.stroke();}g.globalAlpha=1;g.fillStyle='#b4533a';g.beginPath();g.arc(x,y,13,0,7);g.fill();g.strokeStyle='#fff';g.lineWidth=5;g.stroke();}
  g.restore();
  g.strokeStyle='#d8cdb8';g.lineWidth=2;g.strokeRect(48,48,984,H-48);
  const d=new Date(trip.doneAt||trip.at),date=d.getFullYear()+'.'+String(d.getMonth()+1).padStart(2,'0')+'.'+String(d.getDate()).padStart(2,'0');
  g.fillStyle='#2f2a24';g.textBaseline='alphabetic';
  let size=104;g.font='700 '+size+'px '+SERIF;while (g.measureText(trip.city.zh).width>640&&size>52) {size-=6;g.font='700 '+size+'px '+SERIF;}
  g.fillText(trip.city.zh,72,H+138);
  g.font='500 30px '+SANS;g.fillStyle='#8b7f6e';
  g.fillText([trip.city.en,trip.old&&trip.old!==trip.city.zh?'當時叫「'+trip.old+'」':'',trip.year!=null?yearText(trip.year):date].filter(Boolean).join('　'),74,H+192);
  seal(g,860,H+92,92,'#a8482f',trip.city.en||'TRAVEL',(trip.year!=null?(trip.year<0?'前 '+-trip.year:String(trip.year)):date.slice(5))+'\n'+(trip.year!=null?'穿越紀念':date.slice(0,4)));
  g.fillStyle='#3d362d';g.font='500 44px '+SERIF;
  wrapText(g,trip.card||trip.order||'',936,3).forEach((t,i)=>g.fillText(t,72,H+292+i*64));
  const names=trip.mode==='together'?[who,userName||'你']:[who];
  names.forEach((n,i)=>round(g,112+i*74,1368-14,40,faces[i],n,i?'#7f93a5':'#b48a72'));
  g.textBaseline='middle';g.fillStyle='#3d362d';g.font='600 31px '+SANS;g.fillText(names.join(' ＆ '),112+(names.length-1)*74+62,1340);
  g.fillStyle='#978b7a';g.font='400 24px '+SANS;g.fillText((trip.mode==='together'?'一起去的 · ':'一個人去的 · ')+date,112+(names.length-1)*74+62,1378);
  g.textAlign='right';g.font='400 22px '+SANS;g.fillText(trip.copied?'餘溫 · 平行漫遊':'餘溫 · 文字由 AI 生成',1008,1378);
  return c;
}
