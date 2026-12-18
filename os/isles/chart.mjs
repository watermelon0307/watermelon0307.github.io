import {districts,positions,coats,hasLight} from './atlas.mjs';
import {seasons,skies} from './palette.mjs';

// An independent, fully interactive Canvas 2D renderer for browsers without
// WebGL2 or for people who prefer a fixed north-up camera.
const cream='#fffbeb',navy='#274f63',gold='#ffc650',red='#df6650',wood='#bb7750';
const pi=Math.PI;
export function chart(canvas){
  const c=canvas.getContext('2d');
  let k=1,dx=0,dz=0,width,height;
  function resize(w,h,dpr){
    width=w;height=h;
    canvas.width=Math.floor(w*dpr);canvas.height=Math.floor(h*dpr);
    c.resetTransform();c.scale(dpr,dpr);
  }
  function fill(col){
    c.fillStyle=col;c.fill();
  }
  function stroke(col,w=.13){
    c.strokeStyle=col;c.lineWidth=w;c.stroke();
  }
  function rect(col,x,z,w,h){
    c.fillStyle=col;c.fillRect(x-w/2,z-h/2,w,h);
  }
  function circ(col,x,z,r,h=r,edge=null,l=.12){
    c.beginPath();c.ellipse(x,z,r,h,0,0,pi*2);fill(col);
    if(edge)stroke(edge,l);
  }
  function route(pts){
    c.beginPath();
    for(let i=0;i<pts.length;i+=2)i?c.lineTo(pts[i],pts[i+1]):c.moveTo(pts[i],pts[i+1]);
  }
  function line(col,w,...p){route(p);stroke(col,w);}
  function poly(col,...p){route(p);c.closePath();fill(col);}
  function star(x,z,r,col=cream){
    poly(col,x-r,z,x-.22*r,z-.21*r,x,z-1.3*r,x+.22*r,z-.21*r,x+r,z,x+.22*r,z+.19*r,x,z+1.3*r,x-.22*r,z+.19*r);
  }
  function spot(kind,x,z,p){
    const [,,leaf,tip,roof,flag]=p;
    circ('#3459473d',x+.16,z+.18,.67,.32);
    if(!kind){circ(cream,x,z,.38,.38,roof,.08);return;}
    rect(wood,x,z-.26,.17,.72);
    if(kind===1||kind===7){
      if(kind===1){
        circ(leaf,x,z-.78,.62);
        circ(tip,x-.14,z-.94,.46);
        for(const n of [-1,1])circ(gold,x+n*.25,z-.84+n*.15,.125);
      }else{
        for(let n=0;n<3;n++){
          const v=z-.28-n*.37,r=.68-n*.123;
          poly(n===2?tip:leaf,x-r,v,x,v-.91,x+r,v);
        }
      }
    }else if(kind===2||kind===6){
      rect(roof,x,z-1.31,.92,.16);
      rect(red,x,z-.91,.73,.67);
      rect(kind===2?gold:cream,x,z-1,.52,.14);
    }else if(kind===3){
      rect(wood,x,z-.06,1.18,.41);
      [-1,0,1].forEach(a=>circ([flag,gold,cream][a+1],x+.36*a,z-.47+(a?.09:0),.24));
    }else if(kind===4||kind===5){
      rect(cream,x,z-.4,1,.89);
      poly(roof,x-.71,z-.78,x,z-1.26,x+.71,z-.78);
      rect(flag,x,z-.25,.28,.4);
      if(kind===5){
        for(const sign of [-1,1])line(wood,.175,x-.57,z-.83-.57*sign,x+.57,z-.83+.57*sign);
        circ(gold,x,z-.83,.165);
      }else for(const a of [-1,1])poly(flag,x+a*.55,z-.87,x+a*.48,z-1.24,x+a*.2,z-1.05);
    }else{
      poly(roof,x,z-1.47,x+.47,z-.81,x,z,x-.47,z-.81);
      star(x-.06,z-.92,.33);
    }
  }
  function icon(o,i,on,p){
    const [,,,,roof,flag]=p;
    const {x,z}=o;
    circ(on?'#ffdf73a8':'#fffaea66',x,z,2.18,2.18,on?'#fffbe0':cream,.14);
    circ('#28345542',x+.15,z+.55,1.67,.66);
    if(i===0){
      for(const a of [-1,1])rect(red,x+a*.91,z-.17,.24,1.92);
      poly(roof,x-1.69,z-1,x,z-2.15,x+1.69,z-1);
      rect(wood,x,z-1,3.12,.19);
      circ(flag,x,z-.23,.55,.71);
      rect(gold,x,z-.27,.96,.2);
      rect(gold,x,z+.58,.21,.44);
    }else if(i===1){
      rect(cream,x,z-.3,2.67,1.97);
      rect(red,x+.81,z-1.34,.29,1.52);
      poly(roof,x-1.72,z-1.1,x,z-2.18,x+1.72,z-1.1);
      for(const a of [-1,1])rect(gold,x+.82*a,z-.32,.49,.63);
      rect(wood,x,z+.15,.51,1.01);
    }else if(i===2){
      for(const a of [-1,1])rect(red,x+a*.99,z-.37,.27,2.41);
      rect(roof,x,z-1.52,3.11,.28);
      circ(wood,x,z+.44,.24);
      circ(gold,x,z-.69,.52,.64);
      poly(gold,x-.47,z-.84,x-.7,z+.26,x+.7,z+.26,x+.47,z-.84);
      rect(wood,x,z+.26,1.42,.17);
    }else if(i===3){
      for(let j=0;j<4;j++)rect(j%2?cream:red,x,z+.46-.47*j,1.59-.17*j,.49);
      rect(roof,x,z-1.24,1.43,.15);
      rect(gold,x,z-1.62,.75,.62);
      poly(roof,x-.82,z-1.89,x,z-2.44,x+.82,z-1.89);
    }else{
      rect(navy,x,z-.36,2.86,2.19);
      rect(roof,x,z-.05,1.29,1.72);
      for(const a of [-1,1])for(let j=0;j<3;j++)rect(j%2?gold:cream,x+1.08*a,z+.35-.61*j,.35,.26);
      circ(cream,x,z-1.27,.71,.71,navy,.14);
      line(navy,.12,x,z-1.74,x,z-1.27,x+.31,z-1.14);
    }
    if(on){
      star(x,z-2.88,.83,'#ffe17b');star(x,z-2.88,.44);
      star(x+1.36,z-1.72,.37);star(x-1.55,z-1.15,.26);
    }
  }
  function avatar(x,z,n,mine,hop){
    const color=coats[n%6],a=Math.floor(n/6);
    c.save();c.translate(x,z);
    if(k<12)c.scale(12/k,12/k);
    circ('#23476560',0,0,.56,.26);
    if(mine)circ('#ffdb631f',0,0,.72,.44,cream,.14);
    c.translate(0,-hop);
    circ(color,0,-.42,.43,.45,navy,.065);
    circ(cream,0,-1.04,.58,.54,color,.14);
    if(a===0){
      rect(gold,0,-1.55,.86,.31);rect('#f9e7ad',0,-1.36,1.4,.136);
    }
    if(a===1)for(const i of [-1,1])circ(cream,i*.33,-1.78,.134,.43,color,.112);
    if(a===2)for(const i of [-1,1])circ('#53a96a',i*.21,-1.74,.25,.1);
    if(a===3)star(0,-1.7,.43,gold);
    for(const i of [-1,1])circ(navy,.18*i,-1,.059,.093);
    c.restore();
  }
  function frame(model,actors,focus,zoom,overview){
    const {layout,lit}=model,p=seasons[layout.style],[grass,path]=p,[ocean,horizon,,,,ref]=skies[layout.sky];
    const grad=c.createLinearGradient(0,0,0,height);
    grad.addColorStop(0,horizon);grad.addColorStop(.29,ocean);grad.addColorStop(1,ocean);
    c.fillStyle=grad;c.fillRect(0,0,width,height);
    k=overview?Math.min(width,height)/69:Math.min(width/16,height/17)*zoom;
    dx=width/2-(overview?0:focus.x*k);dz=height*.51-(overview?0:focus.z*k);
    c.save();c.translate(dx,dz);c.scale(k,k);
    c.lineJoin='round';c.lineCap='round';
    c.globalAlpha=.61;
    for(let u=-60;u<=60;u+=3.5)for(let v=-60;v<=60;v+=2.4){
      const x=u+Math.sin(u+v*13)*1.4,z=v+.51*Math.cos(u+v);
      if(dx+x*k<0||dx+x*k>width||dz+z*k<0||dz+z*k>height)continue;
      circ(ref,x,z,.31+.21*Math.sin(x),.059);
      if(Math.abs((x+z)%7)<.48)star(x+.6,z-.26,.27);
    }
    c.globalAlpha=1;
    for(const a of [-1,1])for(let n=9;n<=14;n++){
      const col=n%2?wood:'#dc9e68';
      rect(col,a*n,0,.97,3.11);rect(col,0,a*n,3.11,.97);
    }
    districts.forEach(({x,z},i)=>{
      function edge(color,gap,y){
        const a=4.5+gap,b=8.5+gap;
        poly(color,x-a,z-b+y,x+a,z-b+y,x+b,z-a+y,x+b,z+a+y,x+a,z+b+y,x-a,z+b+y,x-b,z+a+y,x-b,z-a+y);
      }
      edge('#ffffff47',.64,.22);edge(wood,.13,.42);edge(path,.1,.19);edge(grass,0,0);
      const a=i===0?0:i===2?-4.27:4.27,b=i===0?0:i===1?4.27:-4.27;
      if(i===0||i===2||i===4)rect(path,x+a,z,i===0?17:8.55,2.14);
      if(i===0||i===1||i===3)rect(path,x,z+b,2.14,i===0?17:8.55);
      for(let j=0;j<28;j++){
        const u=Math.sin(j*76)*6.6,v=Math.cos(j*71)*5.28;
        if(Math.abs(u)>1.4&&Math.abs(v)>1.4)circ(j%3?'#ffffff47':cream,x+u,z+v,.12,.084);
      }
      circ(path,x,z,2.55);
      icon({x,z},i,hasLight(lit,i),p);
    });
    for(const {x,z,slot} of positions)spot(layout.props[slot],x,z,p);
    const labels=[];
    for(const actor of Array.from(actors).sort((a,b)=>a.z-b.z)){
      const {x,z,hop,p}=actor;
      avatar(x,z,p.avatar,p.id===model.me,hop);
      labels.push({p,x:x*k+dx,y:z*k+dz-2.23*Math.max(12,k)-hop*k});
    }
    if(layout.sky===2){
      c.restore();c.save();
      c.fillStyle='#11245540';c.fillRect(0,0,width,height);
    }
    c.restore();
    return labels;
  }
  function pick(x,y){return {x:Math.round((x-dx)/k),z:Math.round((y-dz)/k)};}
  return {resize,frame,pick,destroy(){}};
}
