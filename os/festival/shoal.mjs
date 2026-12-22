// Rill, an original star ray. Parametric 3D fins, trailing tail and horns,
// projected onto a 16:9 canvas. No GPU dependency, sprites or device media.
// The whole shot is a function of a server cue and a time in seconds.
const {cos,sin,min,max,abs,sqrt,PI}=Math;
const turn=2*PI,w=800,h=450;
const smooth=x=>x<=0?0:x>=1?1:x*x*(3-2*x);
const bell=(t,at,width)=>smooth(1-abs(t-at)/width);
const seq=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n,i));
const themes=[
  ['#121441','#273a80','#905eb0','#ffa691','#493770','#251d55','#e8dbff','#88eaff'],
  ['#4b5cba','#f47a8a','#ffc284','#ffe481','#be6478','#6d3973','#fffbd5','#adfeff'],
  ['#09294d','#175976','#4ba6b0','#ffc497','#335570','#112f57','#fff1d4','#9ffae1']
];

function gradient(g,...colors){
  colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c));return g;
}
function ellipse(c,x,y,rx,ry,col,rot=0){
  c.fillStyle=col;c.beginPath();c.ellipse(x,y,rx,ry,rot,0,turn);c.fill();
}
function poly(c,points,col,stroke=null,n=1){
  c.beginPath();c.moveTo(...points[0]);
  for(let i=1;i<points.length;i++)c.lineTo(...points[i]);
  if(col){c.closePath();c.fillStyle=col;c.fill();}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=n;c.stroke();}
}
function sparkle(c,x,y,r,color){
  c.save();c.translate(x,y);c.scale(r,r);
  c.fillStyle=color;
  c.beginPath();c.moveTo(0,-1.25);
  for(let i=0;i<4;i++){
    c.quadraticCurveTo(.12,-.12,1.25,0);c.rotate(PI/2);
  }
  c.fill();c.restore();
}
function glow(c,x,y,r,col){
  ellipse(c,x,y,r,r,gradient(c.createRadialGradient(x,y,0,x,y,r),col,col+'44',col+'00'));
}
function rand(n){const value=sin(n*128.219+65.712)*701.734;return value-Math.floor(value);}
function sky(c,p,t){
  const theme=themes[p.sky],moon=611+16*cos(.53*t),apex=112-5*sin(.4*t);
  const [zenith,blue,rose,haze,peak,dark,gold,cold]=theme;
  c.fillStyle=gradient(c.createLinearGradient(0,0,0,362),zenith,blue,rose,haze);
  c.fillRect(0,0,w,h);
  for(let i=0;i<95;i++){
    const x=(rand(i)*w+t*2.4)%w,y=rand(i+131)*291,r=.84+.67*sin(i+t*2);
    if(i%9)ellipse(c,x,y,r,r,gold+'b9');else sparkle(c,x,y,r*2.8,gold);
  }
  glow(c,moon,apex,138,gold);ellipse(c,moon,apex,47,47,gold);
  c.save();c.translate(moon,apex);c.rotate(-.28);
  for(const radius of [67,79]){
    c.strokeStyle=gold+'73';c.lineWidth=1.3;c.beginPath();c.arc(0,0,radius,0,turn);c.stroke();
    const a=t*.21+radius;ellipse(c,radius*cos(a),radius*sin(a),3.6,3.6,gold);
  }
  ellipse(c,0,13,112,6,'#ffe9af9c');c.restore();
  // Skiffs, ridges and bands of low cloud at different depths.
  for(let i=0;i<20;i++){
    const y=93+rand(44+i)*206,x=(rand(732+i)*1030+(4+rand(i)*5)*t)%1030-115;
    ellipse(c,x,y,20+rand(i+44)*95,1.5+rand(i)*6,gold+'31',-.027);
  }
  for(let layer=0;layer<3;layer++){
    const off=11*(layer+1)*sin(.42*t);
    const ridge=seq(135,u=>{
      const x=u*w,a=x+off;
      return [x,252+layer*31+sin(.023*a+layer)*15+sin(a*.071)*4+sin(.16*a+layer)*2+
        49*cos((x-400)*.009+layer*.35)+cos(a*.056)*5];
    });
    poly(c,[...ridge,[w,364],[0,364]],layer===2?dark:layer===1?peak:peak+'82');
    if(layer===1){
      for(let i=0;i<80;i++){
        const x=(i*9.7+off+w)%w,y=ridge[Math.round(x/w*135)][1];
        if(y<312&&rand(41+i)>.44)ellipse(c,x,y+7+7*rand(i),2.5,1.6,gold);
      }
    }
  }
  const x=117+19*sin(.42*t),y=212;
  poly(c,[[x-18,y+83],[x-8,y],[x+8,y],[x+17,y+83]],peak);
  poly(c,[[x-8,y],[x+8,y],[x+5,y+82],[x-18,y+83]],dark);
  c.fillStyle=dark;c.fillRect(x-13,y-18,26,21);
  poly(c,[[x-18,y-17],[x,y-33],[x+18,y-17]],dark);
  c.fillStyle=gold;c.fillRect(x-9,y-14,18,11);glow(c,x,y-8,27,gold);
  const tilt=sin(1.12*t)*26;
  poly(c,[[x,y-12],[x+213,y-44+tilt],[x+213,y+1+tilt],[x,y-6]],
    gradient(c.createLinearGradient(x,y,x+213,y),gold+'b6',gold+'00'));
  c.fillStyle=gradient(c.createLinearGradient(0,333,0,h),peak,dark,zenith);
  c.fillRect(0,337,w,113);
  for(let i=0;i<100;i++){
    const a=rand(i+17),y=338+a*a*112,x=(rand(i)*w+sin(1.63*t+i)*a*23+w)%w;
    ellipse(c,x,y,4+15*rand(i+23),.6+a,abs(x-moon)<55+a*100?gold+'ad':cold+'5e');
  }
  for(let layer=0;layer<2;layer++){
    const line=seq(84,u=>[u*w,404+layer*22+sin(16*u+t+layer)*8+cos(u*32-1.83*t)*3]);
    poly(c,[...line,[w,h],[0,h]],(layer?zenith:dark)+'a8');poly(c,line,null,cold+'46',1.4);
  }
  if(p.sky===2)for(let i=0;i<85;i++){
    const y=(rand(i)*h+t*(380+rand(i+3)*170))%h,x=rand(i+1)*920-y*.21;
    poly(c,[[x,y],[x+3,y-13]],null,'#b3f4ff69',1.8);
  }
}

export function flight(t,move){
  const s=(t-.6)/7.6,arc=sin(PI*smooth(s)),n=turn*t/3;
  let x=28*sin(t*1.5),y=4+10*cos(n),z=36*cos(n*.5);
  let pitch=-.08+.12*sin(n),yaw=.19*cos(n*.5),roll=.06*sin(n);
  if(move===0){
    y+=arc*(27-45*cos(2*PI*s));x+=112*sin(turn*s)*arc;
    pitch+=.27*cos(turn*s)*arc;roll+=.26*sin(turn*s)*arc;yaw+=.18*cos(turn*s);
  }else if(move===1){
    z-=376*arc;roll+=turn*smooth((t-1.97)/4.85);
    x+=48*sin(turn*s)*arc;y+=5*arc;yaw+=.26*sin(turn*s);
  }else if(move===2){
    z-=120*arc;y+=arc*(31+58*cos(turn*s));x+=129*sin(turn*s)*arc;
    pitch-=.42*arc*sin(turn*s);roll+=.22*cos(turn*s);yaw+=.28*arc;
  }else{
    const beat=sin(turn*t/1.5)*arc;
    y+=16*beat*beat;x+=68*beat;roll+=.24*beat;yaw-=.35*beat;z+=42*sin(n)*arc;
  }
  return {x,y,z,pitch,yaw,roll,beat:n};
}

function swimmer(c,t,pose){
  const {x,y,z,pitch,yaw,roll,beat}=pose;
  const cr=cos(roll),sr=sin(roll),cp=cos(pitch),sp=sin(pitch),cy=cos(yaw),sy=sin(yaw);
  const focal=880;
  // Rotate the articulated local frame about all three axes, then project.
  function point(a,b,d){
    const yy=b*cp-d*sp,zz=b*sp+d*cp,xx=a*cy+zz*sy;
    const k=focal/(focal-z-zz*cy+a*sy);
    return [400+(x+cr*xx-sr*yy)*k,216-(y+sr*xx+cr*yy)*k];
  }
  const spot=(a,b,d,r,q,col,angle=0)=>{
    const [u,v]=point(a,b,d),scale=focal/(focal-d-z);
    ellipse(c,u,v,r*scale,q*scale,col,angle-roll);
  };
  // The tail lags the disc. Successive vertebrae integrate the tangent
  // (fixed link length), so there is no stretching on dives or turns.
  let a=0,b=0,d=-67;
  const spine=[point(a,b,d)];
  for(let i=1;i<=34;i++){
    const q=i/34,ang=1.22+.50*sin(beat*.66-q*4.55),rise=.52+.81*sin(q*5.62-t*.95);
    a+=10*sin(ang)*cos(rise);b+=10*sin(rise);d-=10*cos(ang)*cos(rise);
    spine.push(point(a,b,d));
  }
  poly(c,spine,null,'#24234e',7);poly(c,spine,null,'#f6cb9c',3);
  const tip=spine.at(-1);glow(c,...tip,24,'#fff4ae');sparkle(c,...tip,10,'#fffbe2');
  const [cx,cc]=point(0,0,0);
  for(const sign of [-1,1]){
    // Spanwise wave with delayed trailing edge and a flexible pointed tip.
    function fin(u,v){
      const span=39+212*u+12*sin(u*PI);
      const depth=(1-u**1.52)*(90-178*v)+u*18-37*sin(u*PI);
      const bend=sin(beat*1.5-3.6*u-v*.66*(1-u)+sign*.15);
      const lift=32+u*(84*bend+10)-(63+18*u)*v*(1-u**2)+14*sin(u*PI);
      return point(sign*span,lift,depth);
    }
    function band(start,end,col,rim=null,width=1.5,limit=1){
      const front=seq(27,u=>fin(limit*u,start));
      const back=seq(27,u=>fin(limit*(1-u),end));
      poly(c,[...front,...back],col,rim,width);
    }
    const blue=gradient(c.createLinearGradient(cx,cc,cx+sign*260,cc),'#50479a','#5143a2','#2995c8','#7bf4ed');
    band(0,1,blue,'#201e54',4);
    band(.72,1,'#673994aa');
    band(.89,1,'#ea9daf');
    band(.01,.09,'#b1fcff');
    band(.13,.16,'#feefbb');
    for(let i=0;i<6;i++){
      const u=.34+.086*i,p=fin(u,.41+.07*sin(i));
      if(i===2||i===4)sparkle(c,...p,5.5-i/3,'#ffffdd');
      else ellipse(c,...p,4-i*.36,3-i*.28,'#b4ecff');
    }
  }
  // Body with luminous lateral line and a cream countershaded belly.
  const k=focal/(focal-z);
  c.save();c.translate(cx,cc);c.rotate(-roll);c.scale(k,k);
  const body=gradient(c.createRadialGradient(-24,-23,5,4,4,102),'#86edff','#5287da','#4542a1','#2d245a');
  ellipse(c,0,0,105,64,body);
  c.strokeStyle='#272555';c.lineWidth=4;c.stroke();
  c.clip();
  ellipse(c,0,2,103,57,'#3f479c');
  ellipse(c,0,1,103,55,'#74cef6');
  ellipse(c,0,5,105,54,body);c.restore();
  // Cephalic lobes curl forwards on either side of the nose.
  for(const sign of [-1,1]){
    const curl=seq(16,u=>point(sign*(47+36*sin(u*2.3)),26+11*sin(u*4)+u*(24+6*cos(beat-u)),25+44*u));
    poly(c,curl,null,'#2b285b',14);poly(c,curl,null,'#92dcfa',9);poly(c,curl,null,'#fff4be',4);
    sparkle(c,...curl.at(-1),6,'#fff7d6');
  }
  const chin=point(0,-12,51);
  c.save();c.translate(...chin);c.rotate(-roll);c.scale(k,k);
  const cream=gradient(c.createLinearGradient(0,-30,0,50),'#fffcee','#fff3dd','#f49c9c');
  c.beginPath();c.moveTo(-84,-4);c.bezierCurveTo(-77,-48,-25,-33,0,-39);
  c.bezierCurveTo(25,-33,77,-48,84,-4);c.bezierCurveTo(91,31,44,50,0,50);
  c.bezierCurveTo(-44,50,-91,31,-84,-4);c.fillStyle=cream;c.fill();c.restore();
  const blink=max(bell(t,1.14,.127),bell(t,4.42,.13),bell(t,7.09,.14));
  for(const sign of [-1,1]){
    spot(sign*55,-15,66,11,5,'#f28589b3');
    const ex=sign*39,eye=13*(1-.9*blink);
    spot(ex,-.5,82,10,eye,'#342553');
    if(blink<.76){
      spot(ex+.7,-4,83,7,eye*.47,'#3c5385');
      spot(ex-3,4,84,3.6,3.8*(1-blink),'#ffffff');
      spot(ex+4,-6,84,1.8,1.6*(1-blink),'#fff1e7');
    }
  }
  const voice=.5+.5*sin(t*turn*3.5);
  const smile=seq(16,u=>point(24*(u-.5),-10-sin(u*PI)*(5+voice*4),91));
  poly(c,smile,'#bd526a','#3a2751',3.2);
  const jewel=point(0,34,75);
  glow(c,...jewel,17,'#ffe2a5');sparkle(c,...jewel,10,'#fffad3');
}

export function paint(ctx,plan,seconds){
  const t=min(9,max(0,seconds)),pose=flight(t,plan.move);
  ctx.save();ctx.setTransform(ctx.canvas.width/w,0,0,ctx.canvas.height/h,0,0);
  ctx.lineJoin='round';ctx.lineCap='round';
  sky(ctx,plan,t);
  glow(ctx,400+pose.x,216-pose.y,178,themes[plan.sky][7]);
  swimmer(ctx,t,pose);
  for(let i=0;i<46;i++){
    const v=(rand(i+38)+t*(.19+.06*rand(i)))%1;
    const a=rand(i)*turn+v*turn*.3,depth=.6+rand(i+2);
    const x=400+(66+v*346)*cos(a),y=322-365*v+sin(a)*78;
    if(x>278&&x<522&&abs(216-y-pose.y)<83)continue;
    const r=sin(v*PI)*depth*(i%4===1?6:2.5);
    if(i%4===1)sparkle(ctx,x,y,r,'#fff4bd');
    else ellipse(ctx,x,y,r,r,i%2?'#fffef8aa':'#84ffeeb9');
  }
  ctx.restore();
}
