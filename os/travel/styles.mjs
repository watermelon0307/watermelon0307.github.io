// 五款地圖樣式。地球儀的貼圖和平面地圖用同一組顏色，日夜各一份。只畫海岸線、大湖與經緯線，不畫國界。
import {merY,RAD} from './geo.mjs';

const make=(sea,land,edge,line,ink,dot,extra={})=>({sea,land,edge,line,ink,halo:sea,dot,air:'#ffffff',glow:.4,shine:0,shade:.42,...extra});
export const STYLES=[
  {id:'porcelain',name:'瓷白',
    day:make('#dbe5ec','#fbfaf6','#9fb2c0','#8aa3b52e','#3c4f5e','#5f7f96',{shine:.5,shade:.34,air:'#c9dced'}),
    night:make('#2b3946','#53636f','#7f95a5','#a9c2d322','#e3ebf1','#b5cbdb',{shine:.16,shade:.5,air:'#7fa0ba'})},
  {id:'lamp',name:'夜燈',
    day:make('#111b30','#22304c','#3f547c','#7f9bd01f','#dfe7f7','#ffd38a',{air:'#5f83c8',glow:.75,shade:.3}),
    night:make('#0c1425','#1c2943','#3a4e75','#7f9bd01c','#dfe7f7','#ffd38a',{air:'#5f83c8',glow:.75,shade:.3})},
  {id:'antique',name:'古圖',
    day:make('#e6d8b7','#f3e9cf','#8a6b45','#8a6b4530','#5a4027','#9a4c2f',{air:'#e4cf9f',shade:.4}),
    night:make('#3d3324','#56482f','#b0925f','#d9bb8226','#efdfbf','#dc9b6d',{air:'#a98a55',shade:.52})},
  {id:'water',name:'水彩',
    day:make('#cfe3e6','#cfd9b4','#7d9a86','#6f97a02a','#36534f','#c2735b',{air:'#bfe0e4',shade:.3}),
    night:make('#24383d','#435642','#7f9c7e','#a3ccd01c','#dcebe4','#e5a48d',{air:'#6ba0a6',shade:.48})},
  {id:'dots',name:'點陣',
    day:make('#f1f1f3','#5b6070','#00000000','#5b60701c','#363b49','#d2574c',{halo:'#f7f7f8',air:'#d9dbe4',shade:.26}),
    night:make('#1d2027','#a9b0c2','#00000000','#a9b0c21a','#eceef4','#ff9384',{air:'#6d7690',shade:.44})}
];
export const style=(id,night)=>{const s=STYLES.find(x=>x.id===id)||STYLES[0];return {id:s.id,name:s.name,...(night?s.night:s.day)};};

// 固定的亂數：每次畫出來都一樣，換頁回來不會跳
const seeded=n=>()=>{n=(n*1664525+1013904223)>>>0;return n/4294967296;};

/** 整張等距圓柱投影（地球儀貼圖）。w：h ＝ 2：1 */
export function paintGlobe(g,w,h,geo,s,cities) {
  const X=lng=>(lng+180)/360*w,Y=lat=>(90-lat)/180*h,u=w/2048;
  const trace=list=>{g.beginPath();for (const r of list) {const p=r.pts;g.moveTo(X(p[0]),Y(p[1]));for (let i=2;i<p.length;i+=2) g.lineTo(X(p[i]),Y(p[i+1]));g.closePath();}};
  // 接縫和南極那條直線不描邊
  const shore=list=>{g.beginPath();for (const r of list) {const p=r.pts,n=p.length;let on=false;
    for (let i=0;i<=n;i+=2) {const a=i%n,lng=p[a],cut=Math.abs(lng)>179.9||p[a+1]<-89.9;if (cut) {on=false;continue;}if (on) g.lineTo(X(lng),Y(p[a+1]));else g.moveTo(X(lng),Y(p[a+1]));on=true;}}};
  const rand=seeded(7);
  g.fillStyle=s.sea;g.fillRect(0,0,w,h);
  g.lineJoin='round';
  if (s.id==='water') {   // 海的水痕
    for (let i=0;i<150;i++) {
      const x=rand()*w,y=rand()*h,r=(40+rand()*170)*u,a=g.createRadialGradient(x,y,r*.2,x,y,r);
      a.addColorStop(0,i%2?'#ffffff0d':s.edge+'12');a.addColorStop(.86,i%2?'#ffffff14':s.edge+'18');a.addColorStop(1,'#ffffff00');
      for (const dx of [-w,0,w]) {g.save();g.translate(dx,0);g.fillStyle=a;g.fillRect(x-r,y-r,r*2,r*2);g.restore();}
    }
  }
  g.strokeStyle=s.line;g.lineWidth=1.3*u;g.beginPath();
  for (let i=-180;i<180;i+=15) {g.moveTo(X(i),0);g.lineTo(X(i),h);}
  for (let i=-75;i<=75;i+=15) {g.moveTo(0,Y(i));g.lineTo(w,Y(i));}
  g.stroke();
  if (s.id==='dots') {
    const m=document.createElement('canvas');m.width=1024;m.height=512;
    const q=m.getContext('2d',{willReadFrequently:true});
    q.setTransform(1024/w,0,0,512/h,0,0);
    q.beginPath();for (const r of geo.land) {const p=r.pts;q.moveTo(X(p[0]),Y(p[1]));for (let i=2;i<p.length;i+=2) q.lineTo(X(p[i]),Y(p[i+1]));q.closePath();}q.fill();
    const mask=q.getImageData(0,0,1024,512).data;
    g.fillStyle=s.land;
    for (let lat=-88;lat<=88;lat+=1.7) {
      const c=Math.cos(lat*RAD),n=Math.max(4,Math.round(360*c/1.7));
      for (let k=0;k<n;k++) {
        const lng=-180+(k+.5)*360/n;
        if (mask[(Math.floor((90-lat)/180*511)*1024+Math.floor((lng+180)/360*1023))*4+3]<120) continue;
        g.beginPath();g.ellipse(X(lng),Y(lat),3.5*u/c,3.5*u,0,0,7);g.fill();
      }
    }
    m.width=0;return;
  }
  if (s.id==='antique') {   // 海岸外的細波線
    g.save();
    for (const [d,a] of [[15,'18'],[10,'2a'],[5.6,'40']]) {
      shore(geo.land);g.lineWidth=d*2*u;g.strokeStyle=s.edge+a;g.stroke();
      g.lineWidth=(d*2-1.5)*u;g.strokeStyle=s.sea;g.stroke();
    }
    g.restore();
  }
  if (s.id==='porcelain') {g.save();g.shadowColor='#1e33485c';g.shadowBlur=9*u;g.shadowOffsetY=3*u;trace(geo.land);g.fillStyle=s.land;g.fill('evenodd');g.restore();}
  if (s.id==='lamp') {shore(geo.land);g.strokeStyle=s.edge+'44';g.lineWidth=7*u;g.stroke();}
  trace(geo.land);g.fillStyle=s.land;g.fill('evenodd');
  if (s.id==='water'||s.id==='antique') {   // 紙紋和暈色只留在陸地裡
    g.save();g.clip('evenodd');
    for (let i=0;i<(s.id==='water'?420:160);i++) {
      const x=rand()*w,y=rand()*h,r=(20+rand()*90)*u,a=g.createRadialGradient(x,y,0,x,y,r),c=s.id==='water'?['#e8d9a3','#8fae7d','#ffffff','#c99a74'][i%4]:'#8a6b45';
      a.addColorStop(0,c+(s.id==='water'?'40':'1f'));a.addColorStop(.8,c+(s.id==='water'?'26':'10'));a.addColorStop(1,c+'00');g.fillStyle=a;g.fillRect(x-r,y-r,r*2,r*2);
    }
    shore(geo.land);g.strokeStyle=s.edge+(s.id==='water'?'55':'33');g.lineWidth=(s.id==='water'?9:7)*u;g.stroke();
    g.restore();
  }
  trace(geo.lakes);g.fillStyle=s.sea;g.fill('evenodd');
  shore(geo.land.concat(geo.lakes));g.strokeStyle=s.edge;g.lineWidth=(s.id==='antique'?1.9:1.3)*u;g.stroke();
  if (s.id==='lamp'&&cities) {   // 城市座標上的一盞燈
    g.globalCompositeOperation='lighter';
    for (const p of cities) {
      const r=(1.6+p.size*1.05)*u,k=1/Math.max(.25,Math.cos(p.lat*RAD)),x=X(p.lng),y=Y(p.lat);
      g.save();g.translate(x,y);g.scale(k,1);
      const a=g.createRadialGradient(0,0,0,0,0,r);a.addColorStop(0,'#ffe0a4e0');a.addColorStop(.3,'#ffbf6466');a.addColorStop(1,'#ff9a3c00');
      g.fillStyle=a;g.fillRect(-r,-r,r*2,r*2);g.restore();
    }
    g.globalCompositeOperation='source-over';
  }
}

/** 平面地圖：把海岸線先換算成麥卡托路徑，之後每一格只換位置和大小 */
export function flatPaths(geo) {
  const one=(r,lake)=>{
    const p=r.pts,n=p.length,fill=new Path2D(),line=new Path2D();let on=false;
    for (let i=0;i<=n;i+=2) {
      const a=i%n,x=p[a]*RAD,y=merY(p[a+1]);
      if (i<n) i?fill.lineTo(x,y):fill.moveTo(x,y);else fill.closePath();
      if (Math.abs(p[a])>179.9||p[a+1]<-83.9) {on=false;continue;}
      on?line.lineTo(x,y):line.moveTo(x,y);on=true;
    }
    return {fill,line,lake,box:[r.box[0]*RAD,merY(r.box[3]),r.box[2]*RAD,merY(r.box[1])]};
  };
  // 內陸的大水域（像裡海）在資料裡是陸地環的洞：同一條路徑裡用 evenodd 才會挖空，所以陸地另外合一份
  const list=geo.land.map(r=>one(r,false)).concat(geo.lakes.map(r=>one(r,true)));
  return list;
}

/** 平面地圖畫一格。scale＝每弧度幾個像素；cx,cy＝畫面中心的麥卡托座標 */
export function paintFlat(g,w,h,paths,s,{cx,cy,scale,dpr=1}) {
  g.setTransform(dpr,0,0,dpr,0,0);
  g.globalAlpha=1;g.fillStyle=s.sea;g.fillRect(0,0,w,h);
  const x0=cx-w/2/scale,x1=cx+w/2/scale,y0=cy-h/2/scale,y1=cy+h/2/scale,T=Math.PI*2;
  const step=[30,15,10,5,2,1,.5].find(d=>d*RAD*scale<130)||.5;
  g.strokeStyle=s.line;g.lineWidth=1;g.beginPath();
  for (let d=Math.ceil(x0/RAD/step)*step;d*RAD<x1;d+=step) {const x=(d*RAD-x0)*scale;g.moveTo(x,0);g.lineTo(x,h);}
  for (let d=-80;d<=80;d+=step) {const y=(merY(d)-y0)*scale;if (y>0&&y<h) {g.moveTo(0,y);g.lineTo(w,y);}}
  g.stroke();
  const px=1/scale;
  for (let k=Math.floor((x0+Math.PI)/T);k<=Math.floor((x1+Math.PI)/T);k++) {
    const show=paths.filter(p=>p.box[0]+k*T<x1&&p.box[2]+k*T>x0&&p.box[1]<y1&&p.box[3]>y0&&Math.max(p.box[2]-p.box[0],p.box[3]-p.box[1])*scale>1.2);
    g.setTransform(scale*dpr,0,0,scale*dpr,(k*T-x0)*scale*dpr,-y0*scale*dpr);
    g.lineJoin='round';
    if (s.id==='antique'||s.id==='lamp'||s.id==='water') {
      const rings=s.id==='antique'?[[13,'1c'],[8.5,'30'],[4.4,'48']]:s.id==='water'?[[9,'22'],[4,'2c']]:[[8,'26'],[3.6,'3a']];
      for (const [d,a] of rings) {
        g.strokeStyle=s.edge+a;g.lineWidth=d*2*px;for (const p of show) if (!p.lake) g.stroke(p.line);
        if (s.id==='antique') {g.strokeStyle=s.sea;g.lineWidth=(d*2-1.6)*px;for (const p of show) if (!p.lake) g.stroke(p.line);}
      }
    }
    if (s.id==='porcelain') {g.save();g.translate(0,2.2*px);g.fillStyle='#1e334826';for (const p of show) if (!p.lake) g.fill(p.fill,'evenodd');g.restore();}
    const holes=show.filter(p=>!p.lake);
    const all=new Path2D();for (const p of holes) all.addPath(p.fill);
    if (s.id==='dots') {   // 陸地用點鋪，點跟著地圖走
      g.save();g.globalAlpha=.1;g.fillStyle=s.land;g.fill(all,'evenodd');g.globalAlpha=1;g.clip(all,'evenodd');
      const gap=8,m=v=>((v*scale)%gap+gap)%gap,ox=-m(cx)+(w/2)%gap,oy=-m(cy)+(h/2)%gap;
      g.setTransform(dpr,0,0,dpr,0,0);g.beginPath();
      for (let y=oy-gap;y<h+gap;y+=gap) for (let x=ox-gap;x<w+gap;x+=gap) g.rect(x,y,3.8,3.8);
      g.fill();g.restore();
    } else {g.fillStyle=s.land;g.fill(all,'evenodd');}
    g.fillStyle=s.sea;for (const p of show) if (p.lake) g.fill(p.fill);
    if (s.id==='water') {g.save();g.clip(all,'evenodd');g.strokeStyle=s.edge+'40';g.lineWidth=11*px;for (const p of holes) g.stroke(p.line);g.restore();}
    g.strokeStyle=s.id==='dots'?s.land+'88':s.edge;
    g.lineWidth=(s.id==='antique'?1.5:1.1)*px;for (const p of show) g.stroke(p.line);
  }
  g.setTransform(dpr,0,0,dpr,0,0);
}
