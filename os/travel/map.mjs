// 地圖舞台：地球儀（撥得動、有慣性）→ 放大後淡入平面地圖。圖釘與城市名畫在最上面一層。
import {RAD,merY,unmerY,wrap,coast,km} from './geo.mjs';
import {style,paintGlobe,flatPaths,paintFlat} from './styles.mjs';
import {Globe} from './globe.mjs';

const clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),ease=t=>1-(1-t)**3;
const pale=c=>{const n=parseInt(String(c).slice(1,7),16);return (n>>16)*.3+(n>>8&255)*.59+(n&255)*.11>165;};   // 淺色圖釘上的數字要用深色
export class MapStage {
  constructor(el,{places=[],onTap=()=>{},onMode=()=>{},reduced=()=>false,lite=false}={}) {
    this.el=el;this.places=places;this.onTap=onTap;this.onMode=onMode;this.reduced=reduced;this.lite=lite;
    [this.cg,this.cf,this.co]=['tv-gl','tv-flat','tv-over'].map(c=>{const n=document.createElement('canvas');n.className=c;n.setAttribute('aria-hidden','true');el.append(n);return n;});
    this.f=this.cf.getContext('2d');this.o=this.co.getContext('2d');
    this.lat=26;this.lng=112;this.z=1;this.v=[0,0];this.pins=[];this.route=null;this.pick=null;this.pad=[0,0,0,0];this.block=null;   // block＝被右邊那排按鈕蓋住的範圍，城市名不放進去
   
    this.styleId='porcelain';this.night=false;this.s=style(this.styleId,false);
    try {this.globe=new Globe(this.cg);} catch {this.globe=null;this.cg.remove();}
    if (!this.globe) this.z=1;
    this.pointers=new Map();
    this.listen();
    this.ro=new ResizeObserver(()=>this.resize());this.ro.observe(el);
    this.resize();
  }
  get hasGlobe() {return !!this.globe;}
  async load() {
    this.geo=await coast(110);this.paths=flatPaths(this.geo);this.detail=110;
    this.repaint();
  }
  async fine() {   // 放大後才載細的海岸線
    if (this.detail===50||this.loadingFine) return;
    this.loadingFine=true;
    try {const g=await coast(50);this.geo=g;this.paths=flatPaths(g);this.detail=50;this.repaint();}
    catch {this.retryFine=Date.now()+8000;} finally {this.loadingFine=false;}
  }
  setStyle(id,night) {
    if (this.styleId===id&&this.night===!!night&&this.painted) return;
    this.styleId=id;this.night=!!night;this.s=style(id,night);this.repaint();
  }
  repaint() {
    if (!this.geo) return;
    if (this.globe&&!this.globe.lost) {
      const w=Math.min(this.globe.maxTexture(),this.detail===50&&!this.lite?4096:2048),c=document.createElement('canvas');
      c.width=w;c.height=w/2;
      paintGlobe(c.getContext('2d'),w,w/2,this.geo,this.s,this.places);
      this.globe.texture(c);c.width=c.height=0;
    }
    this.painted=true;this.dirty();
  }
  resize() {
    const b=this.el.getBoundingClientRect(),d=Math.min(this.lite?1.5:2,devicePixelRatio||1);
    if (b.width<20||b.height<20) return;
    const keep=this.w?this.radius():0,flat=this.k;
    this.w=b.width;this.h=b.height;this.d=d;
    for (const c of [this.cg,this.cf,this.co]) {c.width=Math.round(b.width*d);c.height=Math.round(b.height*d);}
    if (keep&&flat>.99) this.z=clamp(keep/this.base(),this.zmin(),this.zmax());
    this.dirty();
  }
  area() {const [t,r,b,l]=this.pad;return {x:l+(this.w-l-r)/2,y:t+(this.h-t-b)/2,w:this.w-l-r,h:this.h-t-b};}
  base() {const a=this.area();return Math.max(70,Math.min(a.w*.43,a.h*.45));}
  radius() {return this.base()*this.z;}
  zmax() {return 9000/this.base();}
  zmin() {return this.globe?.9:Math.max(this.w/(Math.PI*2)/this.base()*1.02,.5);}
  /** 平面圖佔幾成：0＝只有地球儀，1＝只有平面 */
  mix() {return this.globe?clamp((this.z-2.5)/.9,0,1):1;}
  /** 地圖狀態換算成螢幕座標；背面回 null */
  point(lat,lng) {
    const a=this.area(),R=this.radius();
    if (this.k>.5) {
      const S=R*Math.cos(this.lat*RAD),x=a.x+wrap(lng-this.lng)*RAD*S,y=a.y+(merY(lat)-merY(this.lat))*S;
      return [x,y,1];
    }
    const p=lat*RAD,q=this.lat*RAD,l=(lng-this.lng)*RAD,z=Math.sin(q)*Math.sin(p)+Math.cos(q)*Math.cos(p)*Math.cos(l);
    return z<.06?null:[a.x+R*Math.cos(p)*Math.sin(l),a.y-R*(Math.cos(q)*Math.sin(p)-Math.sin(q)*Math.cos(p)*Math.cos(l)),z];
  }
  unpoint(x,y) {
    const a=this.area(),R=this.radius();
    if (this.k>.5) {const S=R*Math.cos(this.lat*RAD);return {lat:unmerY(merY(this.lat)+(y-a.y)/S),lng:wrap(this.lng+(x-a.x)/S/RAD)};}
    const X=(x-a.x)/R,Y=(a.y-y)/R,d=X*X+Y*Y;if (d>1) return null;
    const Z=Math.sqrt(1-d),q=this.lat*RAD;
    return {lat:Math.asin(clamp(Y*Math.cos(q)+Z*Math.sin(q),-1,1))/RAD,lng:wrap(this.lng+Math.atan2(X,Z*Math.cos(q)-Y*Math.sin(q))/RAD)};
  }
  zoom(f,x,y) {
    const a=this.area(),before=x==null?null:this.unpoint(x,y),old=this.z;
    this.z=clamp(this.z*f,this.zmin(),this.zmax());
    if (before&&this.z!==old&&this.z>1.2) {   // 手指下面的那一點留在原地
      this.k=this.mix();const now=this.unpoint(x,y);
      if (now) {this.lat=clamp(this.lat+before.lat-now.lat,...this.latRange());this.lng=wrap(this.lng+wrap(before.lng-now.lng));}
    }
    void a;this.dirty();
  }
  latRange() {return this.mix()>.5?[-78,82]:[-86,86];}
  move(dx,dy) {
    const R=this.radius();
    if (this.mix()>.5) {
      const S=R*Math.cos(this.lat*RAD),lat=clamp(unmerY(merY(this.lat)-dy/S),-78,82);
      this.lng=wrap(this.lng-dx/S/RAD);
      if (!this.globe||this.z>4) this.z=clamp(S/Math.cos(lat*RAD)/this.base(),this.globe?3.5:this.zmin(),this.zmax());
      this.lat=lat;
    } else {
      this.lng=wrap(this.lng-dx/(R*Math.max(.35,Math.cos(this.lat*RAD)))/RAD);
      this.lat=clamp(this.lat+dy/R/RAD,-86,86);
    }
    this.dirty();
  }
  /** 轉到某個地方。z 不給就維持 */
  fly(lat,lng,z,ms=900) {
    this.v=[0,0];
    const from=[this.lat,this.lng,Math.log(this.z)],to=[clamp(lat,-78,82),lng,Math.log(clamp(z||this.z,this.zmin(),this.zmax()))];
    const dl=wrap(to[1]-from[1]),far=km({lat:this.lat,lng:this.lng},{lat,lng});
    if (this.reduced()||ms<=0) {this.lat=to[0];this.lng=wrap(to[1]);this.z=Math.exp(to[2]);this.fx=null;this.dirty();return;}
    // 從很近的地方飛到很遠：先拉遠再靠近
    const dip=far>1500&&Math.min(from[2],to[2])>.6?Math.min(from[2],to[2])-.25:0;
    this.fx={t0:performance.now(),ms:ms+Math.min(700,far/12),step:t=>{const e=t<.5?2*t*t:1-2*(1-t)**2;
      this.lat=from[0]+(to[0]-from[0])*e;this.lng=wrap(from[1]+dl*e);this.z=Math.exp(from[2]+(to[2]-from[2])*e-dip*Math.sin(Math.PI*e));}};
    this.dirty();
  }
  home() {this.fly(24,this.lng,1,700);}
  get isFlat() {return this.mix()>.5;}
  dirty() {if (!this.raf&&!this.dead) this.raf=requestAnimationFrame(t=>this.frame(t));}
  frame(t) {
    this.raf=0;
    if (this.dead||!this.w) return;
    const dt=Math.min(50,t-(this.last||t));this.last=t;
    if (this.fx) {const p=clamp((performance.now()-this.fx.t0)/this.fx.ms,0,1);this.fx.step(p);if (p>=1) this.fx=null;else this.dirty();}
    else if (!this.pointers.size&&(Math.abs(this.v[0])+Math.abs(this.v[1])>.012)) {
      this.move(this.v[0]*dt,this.v[1]*dt);const f=Math.exp(-dt/(this.isFlat?260:620));this.v=[this.v[0]*f,this.v[1]*f];
    } else if (!this.pointers.size) this.last=0;
    this.draw();
    if (this.z>1.7&&this.detail===110&&!(this.retryFine>Date.now())) this.fine();
  }
  draw() {
    const k=this.k=this.mix(),a=this.area(),d=this.d;
    const flat=k>.5;if (flat!==this.wasFlat) {this.wasFlat=flat;this.onMode(flat);}
    if (this.globe) {
      this.cg.style.visibility=k<1?'':'hidden';
      if (k<1) this.globe.draw({x:a.x*d,y:a.y*d,r:this.radius()*d,lat:this.lat,lng:this.lng,style:this.s});
    }
    this.cf.style.opacity=k;this.cf.style.visibility=k>0?'':'hidden';
    if (k>0&&this.paths) {
      const S=this.radius()*Math.cos(this.lat*RAD);
      // 中心不一定在畫面正中間（底下有卡片），換算成畫布中心
      paintFlat(this.f,this.w,this.h,this.paths,this.s,{cx:this.lng*RAD+(this.w/2-a.x)/S,cy:merY(this.lat)+(this.h/2-a.y)/S,scale:S,dpr:d});
    }
    this.overlay();
  }
  overlay() {
    const g=this.o,s=this.s,d=this.d;
    g.setTransform(d,0,0,d,0,0);g.clearRect(0,0,this.w,this.h);
    g.lineJoin='round';g.textBaseline='middle';
    this.hits=[];
    const boxes=this.block?[this.block]:[],free=(x,y,w,h)=>{const b=[x,y,x+w,y+h];if (boxes.some(o=>o[0]<b[2]&&o[2]>b[0]&&o[1]<b[3]&&o[3]>b[1])) return false;boxes.push(b);return true;};
    const text=(str,x,y,font,color,alpha=1)=>{g.font=font;g.globalAlpha=alpha;g.lineWidth=3.4;g.strokeStyle=s.halo;g.strokeText(str,x,y);g.fillStyle=color;g.fillText(str,x,y);g.globalAlpha=1;};
    const serif='"Songti TC","Noto Serif TC","Source Han Serif TC",serif',sans='-apple-system,"PingFang TC","Noto Sans TC",sans-serif';
    // 路線
    if (this.route?.length>1) {
      g.strokeStyle=s.dot;g.lineWidth=1.8;g.setLineDash([2,5]);g.lineCap='round';g.beginPath();let on=false;
      for (const p of this.route) {const q=this.point(p.lat,p.lng);if (!q) {on=false;continue;}on?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1]);on=true;}
      g.stroke();g.setLineDash([]);
    }
    // 圖釘先佔位置，名字不要蓋住它
    const pins=this.pins.map(p=>({p,q:this.point(p.lat,p.lng)})).filter(o=>o.q&&o.q[0]>-30&&o.q[0]<this.w+30&&o.q[1]>-30&&o.q[1]<this.h+40);
    for (const {q} of pins) boxes.push([q[0]-9,q[1]-28,q[0]+9,q[1]+3]);
    if (this.pick) {const q=this.point(this.pick.lat,this.pick.lng);if (q) {
      g.strokeStyle=s.dot;g.lineWidth=1.6;g.globalAlpha=.55;g.beginPath();g.arc(q[0],q[1],11,0,7);g.stroke();g.globalAlpha=1;
      g.fillStyle=s.dot;g.beginPath();g.arc(q[0],q[1],4,0,7);g.fill();
      g.font='600 15px '+serif;const w=g.measureText(this.pick.zh||'').width;free(q[0]-w/2,q[1]+13,w,18);
      g.textAlign='center';text(this.pick.zh||'',q[0],q[1]+23,'600 15px '+serif,s.ink);g.textAlign='left';
    }}
    // 城市名：大的先放，放得下才放
    const R=this.radius(),need=R<260?9.5:R<420?8.6:R<760?7:R<1400?6:R<2600?4:R<4600?2:0;
    const max=this.w>700?46:this.isFlat?28:14;let n=0;
    for (const p of this.places) {
      if (n>=max) break;
      const big=p.size>=need||(this.places.length&&need>9&&BIG.has(p.en));
      if (!big||(this.pick&&this.pick.zh===p.zh)) continue;
      const q=this.point(p.lat,p.lng);
      if (!q||q[2]<.42||q[0]<6||q[1]<this.pad[0]+8||q[0]>this.w-10||q[1]>this.h-this.pad[2]-4) continue;
      const size=p.size>=8?12.5:11.5;g.font='500 '+size+'px '+sans;const w=g.measureText(p.zh).width;
      if (!free(q[0]-4,q[1]-9,w+15,18)) continue;
      n++;const alpha=clamp((q[2]-.42)*3.4,0,1);
      g.globalAlpha=alpha;g.fillStyle=s.dot;g.beginPath();g.arc(q[0],q[1],p.size>=8?2.6:2,0,7);g.fill();g.globalAlpha=1;
      text(p.zh,q[0]+7,q[1]+.5,'500 '+size+'px '+sans,s.ink,alpha*.92);
      this.hits.push({x:q[0]+w/2,y:q[1],r:Math.max(24,w/2+8),place:p});
    }
    for (const {p,q} of pins) {
      const [x,y]=q,col=p.color||s.dot,e=clamp((q[2]-.05)*5,0,1);
      g.save();g.globalAlpha=e;g.translate(x,y);
      g.fillStyle='#0000002e';g.beginPath();g.ellipse(0,1,5,2,0,0,7);g.fill();
      if (p.kind==='step') {g.fillStyle='#fff';g.beginPath();g.arc(0,0,6,0,7);g.fill();g.fillStyle=col;g.beginPath();g.arc(0,0,4,0,7);g.fill();}
      else {
        g.beginPath();g.moveTo(0,0);g.bezierCurveTo(-3,-7,-10,-10,-10,-18);g.arc(0,-18,10,Math.PI,0);g.bezierCurveTo(10,-10,3,-7,0,0);
        g.fillStyle=col;g.fill();g.strokeStyle='#fff';g.lineWidth=1.6;g.stroke();
        g.fillStyle=pale(col)?'#1b2430':'#fff';g.font='600 11px '+sans;g.textAlign='center';g.fillText(p.n>1?String(p.n):(p.mark||''),0,-17.5);
        if (!p.mark&&!(p.n>1)) {g.beginPath();g.arc(0,-18,3.4,0,7);g.fill();}
      }
      g.restore();
      this.hits.unshift({x,y:y-(p.kind==='step'?0:15),r:24,pin:p});
    }
  }
  tap(x,y) {
    let best=null,score=1e9;
    for (const h of this.hits||[]) {const d=Math.hypot(h.x-x,h.y-y)-(h.pin?8:0);if (d<h.r&&d<score) {score=d;best=h;}}
    if (best) return this.onTap(best.pin?{pin:best.pin}:{place:best.place});
    const at=this.unpoint(x,y);
    this.onTap(at?{at,reach:Math.max(35,46/(this.radius()*RAD)*111)}:{});
  }
  listen() {
    const el=this.co,P=this.pointers,pos=e=>{const b=el.getBoundingClientRect();return [e.clientX-b.left,e.clientY-b.top];};
    let start=null,lastTap=0,trail=[];
    el.addEventListener('pointerdown',e=>{
      if (e.button>0) return;
      try {el.setPointerCapture(e.pointerId);} catch {}
      this.fx=null;this.moving=Math.abs(this.v[0])+Math.abs(this.v[1])>.05;this.v=[0,0];
      P.set(e.pointerId,pos(e));if (P.size===1) {start={p:pos(e),t:e.timeStamp,far:false};trail=[];} else if (start) start.far=true;
      el.classList.add('drag');
    });
    el.addEventListener('pointermove',e=>{
      const old=P.get(e.pointerId);if (!old) return;
      const now=pos(e);
      if (P.size===1) {
        if (!start.far&&Math.hypot(now[0]-start.p[0],now[1]-start.p[1])<6) return;
        start.far=true;P.set(e.pointerId,now);
        this.move(now[0]-old[0],now[1]-old[1]);
        trail.push([now[0],now[1],e.timeStamp]);while (trail.length>2&&e.timeStamp-trail[0][2]>90) trail.shift();
      } else if (P.size===2) {
        const o=[...P.entries()].find(x=>x[0]!==e.pointerId)[1],a=Math.hypot(old[0]-o[0],old[1]-o[1]),b=Math.hypot(now[0]-o[0],now[1]-o[1]);
        P.set(e.pointerId,now);this.move((now[0]-old[0])/2,(now[1]-old[1])/2);
        if (a>8&&b>8) this.zoom(b/a,(now[0]+o[0])/2,(now[1]+o[1])/2);
      }
    });
    const up=e=>{
      if (!P.delete(e.pointerId)) return;
      if (P.size) {trail=[];return;}
      el.classList.remove('drag');
      if (e.type==='pointerup'&&start&&!start.far) {
        const p=pos(e);
        if (this.moving) {this.dirty();return;}
        if (e.timeStamp-lastTap<280) {lastTap=0;this.glide(2.1,p);return;}
        lastTap=e.timeStamp;this.tap(...p);return;
      }
      const a=trail[0],b=trail.at(-1);
      if (a&&b&&b[2]-a[2]>8&&e.timeStamp-b[2]<60&&!this.reduced()) {
        const m=clamp(1/(b[2]-a[2]),0,1),v=[(b[0]-a[0])*m,(b[1]-a[1])*m],n=Math.hypot(...v),top=this.isFlat?3:this.radius()*.0055,c=n>top?top/n:1;   // 再用力甩，也只會轉大約半圈
        this.v=[v[0]*c,v[1]*c*.7];
      }
      this.last=0;this.dirty();
    };
    el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up);
    this.el.addEventListener('wheel',e=>{if (e.target!==el) return;e.preventDefault();this.fx=null;this.zoom(Math.exp(-clamp(e.deltaY*(e.deltaMode?16:1),-90,90)*.0032),...pos(e));},{passive:false});
    this.el.addEventListener('keydown',e=>{
      if (e.target!==this.el) return;
      const m={ArrowLeft:[60,0],ArrowRight:[-60,0],ArrowUp:[0,60],ArrowDown:[0,-60]}[e.key];
      if (m) this.move(...m);else if (e.key==='+'||e.key==='=') this.glide(1.5);else if (e.key==='-') this.glide(1/1.5);else return;
      e.preventDefault();
    });
    this.cg.addEventListener('webglcontextlost',e=>{   // 系統收走了繪圖資源：等它還回來，等不到就改用平面圖
      e.preventDefault();clearTimeout(this.lostT);
      this.lostT=setTimeout(()=>{if (this.dead||!this.globe?.lost||document.hidden) return;this.globe=null;this.cg.remove();this.z=Math.max(this.z,this.zmin());this.wasFlat=null;this.dirty();},5000);
    });
    this.cg.addEventListener('webglcontextrestored',()=>{try {this.globe.setup();this.repaint();} catch {this.globe=null;this.cg.remove();this.dirty();}});
  }
  /** 按鈕或點兩下：平順地放大縮小 */
  glide(f,at) {
    if (this.reduced()) return this.zoom(f,...(at||[]));
    let done=0;const total=Math.log(f);this.v=[0,0];
    this.fx={t0:performance.now(),ms:320,step:t=>{const e=ease(t)*total;const raf=this.raf;this.raf=1;this.zoom(Math.exp(e-done),...(at||[]));this.raf=raf;done=e;}};
    this.dirty();
  }
  destroy() {this.dead=true;clearTimeout(this.lostT);cancelAnimationFrame(this.raf);this.ro.disconnect();this.globe?.dispose();}
}
// 地球儀最遠的時候也標出來的幾個城市，讓人認得方向
const BIG=new Set(['Tokyo','Beijing','Paris','London','New York','Cairo','Moscow','Sydney','São Paulo','Mumbai','Los Angeles','Cape Town','Reykjavik','Istanbul','Nairobi','Buenos Aires','Singapore']);

/** 明信片、紀念卡和沒有照片的停留點用的小地圖。真的海岸線，不是裝飾圖。 */
export async function vignette(g,w,h,{lat,lng,span=14,styleId='porcelain',night=false,dpr=1}) {
  const geo=await coast(span<30?50:110).catch(()=>coast(110)),s=style(styleId,night);
  geo.paths||=flatPaths(geo);
  paintFlat(g,w,h,geo.paths,s,{cx:lng*RAD,cy:merY(lat),scale:w/(span*RAD),dpr});
  return s;
}
