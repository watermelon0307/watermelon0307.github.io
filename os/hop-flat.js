// 兔兔跳跳的輕量畫面。投影同一條賽道與實際碰撞輪廓，遊戲狀態仍由 HopGame 管理。
import {THEME, plan, edgeOut} from './hop-visual.js';
const E = window.HopEngine;
const {clamp, lerp} = E, TAU = Math.PI * 2, ISO = Math.SQRT1_2, UP = .84, DEPTH = .39;
const tint = {bunny:'#FFF1F2',cat:'#45405F',bear:'#F4B582',ghost:'#E4E4FF',jelly:'#88E0E7',doll:'#FFD3B2'};
const special = {spring:'↑',music:'♫',chest:'◆',ice:'❄',move:'↔',spin:'↻',portal:'◎',rainbow:'×2',hidden:'?',goal:'⚑'};

function runner(o, people) {
  const r = {
    o,tr:o.track,mode:'stand',idx:0,rel:{x:0,z:0},charge:0,qv:0,q:0,visible:true,pos:{x:0,y:0,z:0},ofs:{x:0,z:0},
    setOffset(x,z) { this.ofs={x,z}; },
    stand(idx,rel) { this.idx=idx; this.rel=rel || {x:0,z:0}; this.mode='stand'; this.seq=null; this.down=null; },
    setCharge(k) { this.charge=clamp(k,0,1); },
    play(result) { this.seq=plan(result); this.mode='seq'; this.ofsA={...this.ofs}; this.charge=0; this.qv=-3; },
    respawn(idx,t) { this.stand(idx); this.drop={t0:t,h:5}; },
    remove() { people.delete(this); },
    setVisible(v) { this.visible=v; }
  };
  people.add(r);
  return r;
}

function advance(r,t,dt,reduce) {
  let angle=0, squash=r.charge*.39, pt;
  if (r.mode==='seq') {
    const step=r.seq.segs.find(x=>t<x.b);
    if (!step) {
      const z=r.seq.last;
      if (z.kind==='land' || z.kind==='stay') { r.stand(z.idx,z.rel); r.qv=3; }
      else { r.mode='down'; r.down=z.kind==='fall'?z.to:edgeOut(z,1); }
    } else {
      const z=step.r, f=clamp((t-step.a)/(step.b-step.a || .01),0,1);
      if (step.k==='air') {
        const offset=step===r.seq.segs[0] && r.ofsA;
        pt={x:lerp(z.from.x,z.to.x,f)+(offset?offset.x*(1-f):0),
          z:lerp(z.from.z,z.to.z,f)+(offset?offset.z*(1-f):0),
          y:lerp(z.from.y,z.kind==='fall'?0:z.top1,f)+4*E.apex(z.p)*f*(1-f)};
        const style=r.o.style;
        angle=style==='flip'||style==='backflip'?TAU*f*(style==='flip'?1:-1):Math.sin(f*Math.PI)*.18*Math.sign(z.dir.x-z.dir.z);
      } else if (step.k==='slide') {
        const k=1-(1-f)**2;
        pt={x:lerp(z.to.x,z.slide.x,k),z:lerp(z.to.z,z.slide.z,k),y:z.top1};
      } else if (step.k==='spring') {
        pt=E.where(r.tr,z,t); squash=.34*Math.sin(f*Math.PI);
      } else {
        const drop=step.k==='drop';
        pt=edgeOut(z,drop ? .5+f*.5:f*.5);
        pt.y=z.top1*(drop?1-f*f:1-f*.1);
        angle=(drop?1.1+f*.45:f*1.1)*(z.short?-1:1);
      }
    }
  }
  if (r.mode==='stand') {
    pt=E.where(r.tr,r,t); pt.x+=r.ofs.x; pt.z+=r.ofs.z;
    if (r.drop) {
      const k=clamp((t-r.drop.t0)/.45,0,1);
      if (!reduce) pt.y+=r.drop.h*(1-k*k);
      if (k===1) r.drop=null;
    }
  } else if (r.mode==='down') { pt={...r.down,y:0}; angle=1.46; }
  r.pos=pt; r.angle=reduce?0:angle;
  const delta=Math.min(dt,.04);
  r.qv+=(-(r.q-squash)*168-r.qv*16)*delta;
  r.q=reduce?squash:clamp(r.q+r.qv*delta,-.28,.46);
}

function outline(p) {
  if (p.shape==='poly') return p.poly;
  if (p.shape==='round') return Array.from({length:36},(_,i)=>[p.r*Math.cos(i*TAU/36),p.r*Math.sin(i*TAU/36)]);
  const a=p.w/2,b=p.d/2;
  return [[-a,-b],[a,-b],[a,b],[-a,b]];
}

export function create(canvas,opts={}) {
  const g=canvas.getContext('2d',{alpha:false});
  if (!g) throw Error('無法開啟畫布');
  let W=0,H=0,pixel=1,quality=opts.quality||'auto',reduce=!!opts.reduce,lookId=opts.look||'soft';
  let themeId=opts.theme||'sweet',layers=1,marker=null,now=0,background=null,viewShift={x:0,y:0};
  const cameras=[{},{}],tracks=new Map(),people=new Set(),dust=[];
  const theme=()=>THEME[themeId]||THEME.sweet;
  function resize(){
    W=canvas.clientWidth||innerWidth; H=canvas.clientHeight||innerHeight;
    pixel=Math.min(quality==='low'?1:2,devicePixelRatio||1,Math.sqrt(2500000/(W*H)));
    canvas.width=Math.round(W*pixel); canvas.height=Math.round(H*pixel);
    g.setTransform(pixel,0,0,pixel,0,0); background=null;
    for (const c of cameras) if(c.dx) c.u=Math.min(W/c.dx,H/layers/c.dy);
  }
  function project(x,y,z,vi=0) {
    const c=cameras[vi], h=H/layers, u=c.u||1;
    return {x:W*(.5+(layers===1?viewShift.x:0))+((x-c.x)-(z-c.z))*ISO*u,
      y:h*((layers===2 && !vi?1:0)+.56+(layers===1?viewShift.y:0))+(((x-c.x)+(z-c.z))*DEPTH-y*UP)*u};
  }
  function look(vi,ax,az,bx,bz,ext){
    const c=cameras[vi];
    c.tx=(ax+bx)/2; c.tz=(az+bz)/2;
    c.dx=Math.abs((bx-ax)-(bz-az))*ISO+(ext||1.75)*2+.9;
    c.dy=Math.abs((bx-ax)+(bz-az))*DEPTH+6.7;
    if (!c.u) { c.x=c.tx;c.z=c.tz;c.u=Math.min(W/c.dx,H/layers/c.dy); }
  }
  function moveView(c,dt) {
    const k=1-Math.exp(-dt*6);
    c.x=lerp(c.x,c.tx,k); c.z=lerp(c.z,c.tz,k);
    const u=Math.min(W/c.dx,H/layers/c.dy);
    c.u=lerp(c.u,u,k);
  }
  function oval(x,y,w,h,color,angle=0){
    g.beginPath(); g.ellipse(x,y,w,h,angle,0,TAU);g.fillStyle=color;g.fill();
  }
  function line(pts,color,width){
    g.beginPath(); for(const [x,y] of pts)g.lineTo(x,y);
    g.strokeStyle=color; g.lineWidth=width; g.lineCap='round'; g.lineJoin='round'; g.stroke();
  }
  function sky() {
    const th=theme();
    if(!background){
      background=g.createLinearGradient(0,0,0,H);
      background.addColorStop(0,th.bg[0]);background.addColorStop(.63,th.ground);background.addColorStop(1,th.bg[1]);
    }
    g.fillStyle=background;g.fillRect(0,0,W,H);
    const d=Math.max(52,Math.min(W,H)*.16);
    g.save();g.globalAlpha=.34;
    for(let j=0;j<Math.ceil(H/d)+1;j++)for(let i=0;i<Math.ceil(W/d)+1;i++){
      const x=(i+.53*(j%2))*d, y=(j+.32)*d, n=(j*5+i*3)%7;
      if (!n || n===4) {
        if (themeId==='star'||themeId==='cat') {
          line([[x-4,y],[x+4,y]],th.dots,1.6);line([[x,y-4],[x,y+4]],th.dots,1.6);
        } else oval(x,y,d*.13,d*.068,th.dots);
      } else if (n===1) oval(x,y,2.3,2.3,th.dots);
    }
    g.restore();
  }
  function platform(p,vi,t,alpha) {
    const th=THEME[p.theme]||theme(), u=cameras[vi].u;
    const ps=E.pose(p,t), a=project(ps.x,p.h,ps.z,vi);
    if (a.x < -3*u || a.x > W+3*u || a.y < -4*u || a.y > H+2*u) return;
    const points=outline(p).map(([x,z])=>{
      const w=E.toWorld(ps,x,z), pt=project(w.x,p.h,w.z,vi);
      return [pt.x-a.x,pt.y-a.y];
    });
    const path=new Path2D();
    for(const [x,y] of points) path.lineTo(x,y);
    path.closePath();
    const radius=Math.max(...points.map(([x])=>Math.abs(x)));
    const shade=th.pal[(p.i*2+(p.i%3===1?1:0))%th.pal.length];
    const color=({ice:'#A2E1FE',goal:'#FFDC70',spring:'#FF9CAE',chest:'#FFD28C',rainbow:'#F8E8FF'})[p.special]||shade;
    const depth=p.h*u*UP;
    g.save();g.translate(a.x,a.y);g.lineJoin='round';
    g.globalAlpha=p.special==='hidden'?Math.max(.1,alpha||0):1;
    if (lookId==='glass') g.globalAlpha*=.84;
    function layer(y,paint,outline) {
      g.save();g.translate(0,y);g.fillStyle=paint;g.fill(path);
      if(outline) {g.strokeStyle=outline;g.lineWidth=Math.max(1.1,u*.035);g.stroke(path);}
      g.restore();
    }
    g.save();g.translate(u*.09,u*.09);layer(depth,'#35234723');g.restore();
    const side=g.createLinearGradient(-radius,0,radius,0);
    side.addColorStop(0,color);side.addColorStop(.38,'#FFF4DC');side.addColorStop(.98,color);
    // 逐邊連起上下輪廓。以相同方向填色，凹多邊形不會在側面留下破洞。
    function walls(height,paint) {
      g.beginPath();
      points.forEach(([x,y],i)=>{
        const [b,c]=points[(i+1)%points.length];
        g.moveTo(x,y);
        if (x<b) { g.lineTo(b,c);g.lineTo(b,c+height);g.lineTo(x,y+height); }
        else { g.lineTo(x,y+height);g.lineTo(b,c+height);g.lineTo(b,c); }
        g.closePath();
      });
      g.fillStyle=paint;g.fill();
    }
    layer(depth,side,'#42385A24'); walls(depth,side);
    layer(depth*.38,'#FFFCF4'); walls(depth*.38,'#FFFCF4');
    layer(depth*.25,color,'#56367229'); walls(depth*.25,color);
    const fill=g.createLinearGradient(0,-radius*.6,0,radius*.45);
    fill.addColorStop(0,lookId==='clay'?color:'#FFF9ED');fill.addColorStop(.43,color);fill.addColorStop(1,shade);
    layer(0,fill,p.theme==='neon'?th.acc[1]:'#FFFFFFC9');
    if (p.special && special[p.special]) {
      g.textAlign='center';g.textBaseline='middle';g.font='900 '+Math.max(14,Math.min(radius*.9,u*.58))+'px system-ui,sans-serif';
      g.fillStyle='#423553';g.fillText(p.opened?'✓':special[p.special],0,0);
    } else if (p.kind==='cake') {
      for(let i=0;i<6;i++){
        const angle=TAU*i/6,x=radius*.83*Math.cos(angle),y=radius*.45*Math.sin(angle);
        oval(x,y,u*.125,u*.09,'#94527633');
        oval(x,y-u*.1,u*.10,u*.125,'#E94F79');
        oval(x-u*.04,y-u*.13,u*.022,u*.04,'#FFE5DD');
        oval(x+u*.025,y-u*.21,u*.068,u*.035,'#43AB82',-.42);
      }
    } else if (p.shape==='round') {
      g.beginPath();g.ellipse(0,0,radius*.84,radius*.46,0,0,TAU);
      g.strokeStyle='#FFFFFF95';g.lineWidth=Math.max(1.4,.054*u);g.stroke();
    } else if (p.shape==='box') {
      g.clip(path);
      for(const [i,j] of [[0,2],[1,3]]){
        const x=points[i],z=points[j];
        line([[x[0]+x[1],x[1]],[z[0]+z[1],z[1]]],'#FFFFFF55',u*.07);
      }
    }
    g.restore();
  }

  function drawRunner(r,vi,t) {
    if (!r.visible) return;
    const {x,y,z}=r.pos, u=cameras[vi].u, foot=project(x,y,z,vi);
    const skin=r.o.skin, base=r.o.tint?.body||tint[skin]||'#F9E5EE';
    const ink=skin==='cat'?'#FFFBDB':'#53374F';
    const ground=project(x,r.mode==='stand'?y:0,z,vi);
    oval(ground.x,ground.y+.035*u,.49*u,.20*u,'#38214F34');
    g.save();g.translate(foot.x,foot.y);g.scale(u,u);
    const bounce=reduce?0:Math.sin(t*3.9)*.017;
    g.scale(1+r.q*.48,1-r.q+bounce);
    g.translate(0,-.55);g.rotate(r.angle);
    const lean=reduce?0:Math.sin(t*3.9)*.052;
    const outline='#603A562F';
    const body=g.createRadialGradient(-.18,-.26,.05,.04,.06,.68);
    body.addColorStop(0,skin==='cat'?'#746995':'#FFFFFF');body.addColorStop(.5,base);body.addColorStop(1,skin==='cat'?'#2D214D':'#E2ABC0');
    for(const sign of [-1,1]){
      if (skin==='bunny'){
        const angle=sign*.18+lean;
        oval(sign*.22,-.56,.132,.393,outline,angle);
        oval(sign*.22,-.56,.112,.37,base,angle);
        oval(sign*.22,-.57,.051,.246,'#FFB5C3',angle);
      } else if (skin==='cat'){
        g.fillStyle=base;g.beginPath();g.moveTo(sign*.51,-.24);g.lineTo(sign*.42,-.73);g.lineTo(sign*.03,-.41);g.fill();
        line([[sign*.41,-.38],[sign*.39,-.57],[sign*.24,-.43]],'#F4ACBB',.057);
      } else if (skin==='bear'||skin==='doll'){
        oval(sign*.365,-.42,.18,.18,base);oval(sign*.365,-.42,.10,.10,'#DB8668');
      }
      if(skin!=='ghost') oval(sign*.28,.44,.16,.106,base);
    }
    oval(0,0,.57,.535,body);g.lineWidth=.017;g.strokeStyle=outline;g.stroke();
    if (skin==='jelly'||skin==='ghost') for(let i=-2;i<=2;i++)oval(i*.19,.399,.102,.126,base,lean);
    if (skin==='chibi') {
      const hair=r.o.tint?.hair||'#7F4675';
      oval(0,-.33,.475,.225,hair);oval(-.33,-.16,.12,.255,hair,.52);
    }
    for(const sign of [-1,1]){
      oval(sign*.213,.012,.054,.076,ink);
      oval(sign*.213-.014,-.018,.018,.02,skin==='cat'?'#41345F':'white');
      oval(sign*.33,.121,.087,.05,skin==='cat'?'#CE839C':'#F18AA9');
      oval(sign*.474,.26,.091,.12,base,sign*.45);
    }
    oval(0,.071,.04,.028,ink);
    g.beginPath();g.moveTo(-.108,.118);g.quadraticCurveTo(-.047,.202,0,.12);
    g.quadraticCurveTo(.05,.202,.108,.118);g.strokeStyle=ink;g.lineWidth=.022;g.stroke();
    if(lookId==='jelly'||lookId==='glass')oval(-.25,-.27,.119,.058,'#FFFFFFC4',-.59);
    g.restore();
  }
  function flare(kind,x,y,z){
    if (reduce||dust.length>44) return;
    dust.push({kind,x,y,z,life:kind==='trail' ? .32:.6});
  }
  const fx={
    effect:flare, trail(kind,x,y,z){flare('trail',x,y,z);},
    land:(...pt)=>flare('land',...pt),perfect:(...pt)=>flare('stars',...pt),
    chest:(...pt)=>flare('confetti',...pt),portal:(...pt)=>flare('ripple',...pt),
    goal:(...pt)=>flare('stars',...pt),music:(...pt)=>flare('notes',...pt),
    dizzy(x,y,z){ if (!dust.some(d=>d.kind==='dizzy'))flare('dizzy',x,y,z); }
  };
  function drawFx(vi){
    const u=cameras[vi].u;
    for(const p of dust){
      const pt=project(p.x,p.y,p.z,vi), f=clamp(p.life/.6,0,1);
      g.save();g.globalAlpha=f;
      if (p.kind==='trail') oval(pt.x,pt.y-u*.34,u*.22*f,u*.22*f,'#FFFFDB');
      else if (p.kind==='land'||p.kind==='ripple'){
        g.beginPath();g.ellipse(pt.x,pt.y,(1-f)*u*1.65,(1-f)*u*.83,0,0,TAU);
        g.lineWidth=u*.06;g.strokeStyle='#FFFFFF';g.stroke();
      } else {
        const glyph=({stars:'✦',notes:'♪',hearts:'♥',dizzy:'★',petals:'❀'})[p.kind]||'✶';
        g.textAlign='center';g.font='bold '+Math.max(10,u*.32)+'px system-ui';
        for(let i=0;i<7;i++){
          const a=TAU*i/7;
          g.fillStyle=['#FFEF93','#FFF9ED','#FC88B4'][i%3];
          g.fillText(glyph,pt.x+(1-f)*Math.cos(a)*u*1.8,pt.y-(1-f)*(1.4+Math.sin(a))*u);
        }
      }
      g.restore();
    }
    if(marker){
      const pt=project(marker.x,marker.y,marker.z,vi);
      oval(pt.x,pt.y,.28*u,.16*u,marker.good?'#137D60':'#D54879');
      g.strokeStyle='#FFFDFB';g.lineWidth=2;g.stroke();
      oval(pt.x,pt.y,.09*u,.047*u,'#FFFFFF');
    }
  }
  function frame(t,dt){
    now=t;
    for(const r of people) advance(r,t,dt,reduce);
    for(let i=dust.length-1;i>=0;i--) if ((dust[i].life-=dt)<=0) dust.splice(i,1);
    sky();
    const rows=Array.from(tracks), h=H/layers;
    for(let vi=0;vi<layers;vi++){
      const c=cameras[vi];
      if (!rows[vi] || !c.u) continue;
      moveView(c,dt);
      const [tr,q]=rows[vi];
      g.save();g.beginPath();g.rect(0,vi===0&&layers===2?h:0,W,h);g.clip();
      for(let i=q.hi;i>=q.lo;i--){
        const p=E.plat(tr,i);
        if(p)platform(p,vi,t,q.alpha.get(i));
      }
      drawFx(vi);
      for (const r of people) if(r.tr===tr) drawRunner(r,vi,t);
      g.restore();
    }
  }
  resize();
  return {
    THEME,flat:true,fx,resize,project,look,frame,
    get themeId(){return themeId;},get views(){return layers;},get W(){return W;},get H(){return H;},get quality(){return quality;},
    setTheme(id){themeId=id; background=null;},setLook(id){lookId=id;},
    setReduce(v){reduce=!!v; if(reduce)dust.length=0;},
    setQuality(q){quality=q;resize();},
    setShift(x,y){viewShift={x,y};},
    setViews(n){layers=n;for (const c of cameras)c.u=0;},
    addRunner(o){return runner(o,people);},
    addTrack(tr){tracks.set(tr,{lo:0,hi:-1,alpha:new Map()});},
    sync(tr,lo,hi){
      const q=tracks.get(tr); q.lo=lo;q.hi=hi;
      for(const i of q.alpha.keys())if(i<lo)q.alpha.delete(i);
    },
    reveal(tr,i,f){tracks.get(tr)?.alpha.set(i,f);},
    guide(on,x,y,z,good){marker=on?{x,y,z,good}:null;},
    clearFx(){dust.length=0;},clearTracks(){tracks.clear();},
    snapshot(w=720){
      frame(now,0);
      const c=document.createElement('canvas');c.width=w;c.height=Math.round(w*H/W);
      c.getContext('2d').drawImage(canvas,0,0,c.width,c.height);
      return c;
    },
    dispose(){dust.length=0;people.clear();tracks.clear();canvas.width=canvas.height=1;}
  };
}
