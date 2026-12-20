import {t} from './strings.mjs';
import {near,areas} from './grid.mjs';
import {light,location} from './engine.mjs';
import {h} from '../shared/markup.mjs';
import {chip} from './controls.mjs';

// Render immediately after the WebGL draw. Only pixels from the virtual
// scene enter the image. Do not read the OS, journal text, account or camera.
export function souvenir(screen,city,mode,atlas=null){
  const canvas=document.createElement('canvas');
  canvas.width=960;canvas.height=1200;
  const c=canvas.getContext('2d',{alpha:false});
  if(!c||!screen?.width||!screen?.height)throw Error('graphics');
  const here=(atlas?.near||near)(city.at),area=(atlas?.location||location)(city.at);
  const district=(atlas?.areas||areas)[area],clock=light(city);
  const code=here?.code||String.fromCharCode((atlas?71:65)+area);
  const ink='#12384c',red='#bf5241',paper='#fff8e8';
  c.fillStyle=paper;c.fillRect(0,0,960,1200);
  const gradient=c.createLinearGradient(0,0,960,0);
  gradient.addColorStop(0,district.hue);gradient.addColorStop(1,'#264257');
  const line=(x,y,w,h,color)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
  const text=(x,y,str,size,max,color=ink,face='system-ui, sans-serif',weight=720)=>{
    c.fillStyle=color;c.font=weight+' '+size+'px '+face;
    c.fillText(str,x,y,max);
  };
  const mono='ui-monospace, monospace';
  c.imageSmoothingEnabled=true;
  c.imageSmoothingQuality='high';
  const side=Math.min(screen.width,screen.height);
  const y=Math.max(0,Math.min(screen.height-side,screen.height*(mode==='flat'?.5:.595)-side*.55));
  c.drawImage(screen,(screen.width-side)/2,y,side,side,36,36,888,888);
  line(36,924,888,10,gradient);
  line(36,958,13,116,district.hue);
  text(74,986,t(district.name)+'  /  '+clock.shown,28,592,district.hue);
  text(71,1060,t(here?.name||(atlas?'潮汐列島':'新霓市海岸線')),55,588);
  line(36,1102,888,2,'#c5c6b9');
  text(37,1158,atlas?'TIDE   /   ISLANDS':'NEON CITY   /   COAST',26,475,ink,mono);
  text(618,1158,'WARMTH  WORLD',27,305,district.hue,mono);
  c.save();
  c.translate(814,997);c.rotate(-.145);
  c.lineWidth=5;c.strokeStyle=red;c.fillStyle=paper;
  c.beginPath();c.arc(0,0,87,0,Math.PI*2);c.fill();c.stroke();
  c.lineWidth=2;c.beginPath();c.arc(0,0,77,0,Math.PI*2);c.stroke();
  c.textAlign='center';
  text(0,12,code,48,130,red,mono);
  text(0,47,t(clock.sky),21,105,red);
  for(let i=-2;i<=2;i++)line(i*13-3,-48+Math.abs(i)*4,6,6,red);
  c.restore();
  for(let i=0;i<3;i++){
    c.strokeStyle=red;c.lineWidth=4;c.beginPath();
    c.moveTo(664,969+16*i);c.bezierCurveTo(691,945+16*i,712,992+16*i,748,969+16*i);c.stroke();
  }
  return new Promise((ok,fail)=>canvas.toBlob(blob=>{
    canvas.width=canvas.height=0;
    if(!blob||!blob.size||blob.size>6000000)fail(Error('graphics'));else ok(blob);
  },'image/png'));
}
export function postcard(form){
  return {title:'旅行明信片',body:h`<img class="ct-souvenir" src="${form.url}" alt="${t('旅行明信片')}">
    <p>${t('只另存這張圖到一般相簿。圖上有旅人造型、虛構地點、天氣和時間。刪除手帳後仍會保留，開啟雲端相簿時也能隨相簿備份。')}</p>`,
    actions:[chip('close','取消'),chip('keep','確認存入相簿','','strong','photo')]};
}
