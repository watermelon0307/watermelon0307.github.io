import * as T from '../../vendor/three/three.min.js';
import {pi,tau} from './interior.js';
import {cloth,wash,mist} from './atmosphere.js';

const ink=0x192959,lapis=0x39578f, shell=0xcad3ff, iris=0x897cc8;

function tracery(b){
  const {at,box,cylinder,ring,ball,lathe,metal,glow,curve,rand,part,block}=b;
  box(ink,0,2.91,-4.41,17,5.82,.14);
  for(const h of [.14,.25,1,5.48,5.62])box(lapis,0,h,-4.27,17,.087,.13);
  const petal=new T.SphereGeometry(1,6,4);
  for(const k of [-1,1]){
    for(const x of [2.18,3.32,7.91])at(x*k,0,-3.88,0,()=>{
      block(0,0,.53,.62);
      cylinder(lapis,0,2.89,0,.189,.243,5.8);
      for(let i=0;i<16;i++)at(0,0,0,i*tau/16,()=>cylinder(0x546aa5,0,2.87,.2,.023,.039,4.93));
      for(const h of [.16,.39,5.34,5.62]){
        cylinder(metal,0,h,0,.304,.298,.063);
        cylinder(lapis,0,h+.078,0,.315,.303,.097);
      }
      for(let j=0;j<4;j++){
        const x=(j-1.5)*.247,z=.39+rand()*.29,end=2.33+rand()*1.85;
        curve(metal,.007,[[0,5.72,0],[x,5.33,z],[x,end,z]]);
        for(let y=end;y<5.45;y+=.097){
          const f=Math.min(1,.45+y-end);
          for(const s of [-1,1])part(petal.clone().scale(.045*f,.078*f,.033*f),
            rand()<.13?glow:rand()<.5?iris:shell,x+s*f*.042,y+rand()*.05,z+rand()*.05,0,0,s*.58);
        }
      }
    });
  }
  petal.dispose();
  for(const x of [-5.55,0,5.55])at(x,2.78,-4.24,0,()=>{
    for(const [r,t,c] of [[1.88,.09,lapis],[1.788,.016,metal],[1.957,.012,glow],[2.05,.042,metal]]){
      ring(c,0,0,0,r,t,0,pi);
      for(const k of [-1,1])cylinder(c,k*r,-1.35,0,t,t,2.7);
    }
    for(let j=0;j<17;j++){
      const a=(j+.5)*pi/17;
      ball(j%2?metal:glow,Math.cos(a)*1.882,Math.sin(a)*1.882,.093,.028);
    }
    for(const k of [-1,1]){
      lathe(metal,k*1.91,0,0,[[.13,0],[.18,.024],[.135,.137],[.176,.163]]);
      for(let i=0;i<4;i++){
        const r=.39-i*.081;
        ring(lapis,k*1.4,1.67,0,r,.018);
      }
    }
  });
}

// A shallow reef, a round observation window and a school circling at different depths.
function tank(b){
  const {at,scene,item,part,ring,metal,glow,halo,box,ball,block,shade,curve,rand,motion,light}=b;
  const sea=cloth(768,768,(c,w,h)=>{
    wash(c,h,['#70eaff','#1477b7','#0e4795','#102355']);
    mist(c,480,40,294,'#ffffffbc');
    for(let i=0;i<38;i++){
      const x=rand()*w;
      c.fillStyle='#a8f6ff0d';c.beginPath();c.moveTo(x,0);c.lineTo(x+rand()*65,0);
      c.lineTo(x-188,h);c.lineTo(x-270,h);c.fill();
    }
    for(let i=0;i<650;i++)mist(c,rand()*w,rand()*h,rand()*4,'#cdedff95');
    for(let i=0;i<140;i++){
      const x=rand()*w;
      c.fillStyle='#15387249';c.beginPath();c.ellipse(x,h,28,114+rand()*159,(x-w/2)*.00051,0,tau);c.fill();
    }
  });
  at(-5.55,0,-3.74,0,()=>{
    item(0,.77,3.2,0,()=>{
      part(new T.CircleGeometry(1.57,96),new T.MeshBasicMaterial({map:sea}),0,2.65,-.49);
      for(const [r,c,t] of [[1.62,metal,.09],[1.53,glow,.016],[1.742,lapis,.058]])ring(c,0,2.65,-.445,r,t);
      for(let j=0;j<36;j++){
        const a=j*tau/36;
        ball(metal,1.62*Math.sin(a),2.65+1.62*Math.cos(a),-.352,.032);
      }
      for(let i=-11;i<=11;i++){
        const x=i*.116, y=2.65-Math.sqrt(2.53-x*x), h=.24+rand()*.49;
        for(const k of [-1,1]){
          curve(i%2?0x4abfcc:0x6995bc,.018,[[x,y,-.31],[x+k*.075,y+h*.46,-.28],[x,y+h,-.37]]);
          ball(i%3?shell:iris,x+.07*k,y+h*.59,-.271,.039,.132,.025,k*.47);
        }
      }
    });
    block(0,-.16,3.25,.62);
    item(1,-.17,1.42,1.81,()=>{
      shade(0,1.77,4,1.68);block(0,1.77,2.66,.96);
      for(const s of [-1,1])for(const k of [-1,1])ball(metal,s*1.07,.13,1.77+k*.33,.062,.171,.062);
      box(lapis,0,.293,1.78,2.39,.193,.9,.092);
      box(shell,0,.49,1.79,2.4,.244,.918,.12);
      for(let i=-5;i<=5;i++)box(i%2?0x7e91d1:0x91a2da,i*.193,.75,1.405,.201,.95-i*i*.016,.222,.098,-.11);
      for(const k of [-1,1]){
        ball(iris,k*.91,.84,1.68,.314,.308,.16,k*.23);
        ball(metal,k*.91,.84,1.838,.031);
      }
    });
  });
  light(-5.55,2.39,-2.52,4.5,0x6fdfff);
  halo(-5.55,3.73,-3.81,2.4);
  const body=new T.SphereGeometry(1,12,8).scale(.163,.066,.043);
  const tail=new T.CylinderGeometry(.012,.084,.124,5).rotateZ(-pi/2).scale(1,1,.19).translate(-.18,0,0);
  const fish=T.mergeGeometries([body,tail]);body.dispose();tail.dispose();
  for(let i=0;i<10;i++){
    const mesh=new T.Mesh(fish,i%4?metal:glow);
    mesh.userData.target=0;
    mesh.scale.setScalar(.46+.61*rand());scene.add(mesh);
    const swim=t=>{
      const a=t*.32+i*1.77;
      mesh.position.set(-5.55+Math.sin(a)*(1.23-i*.05),2.85+Math.sin(a*2+i)*.52,-3.88+Math.cos(a)*.17);
      mesh.rotation.set(0,a+Math.sin(t*6+i)*.11,.14*Math.cos(a*2+i));
    };
    swim(0);motion.push(swim);
  }
}

function tea(b){
  const {box,at,ring,metal,glow,glass,pearl,block,shade,curve,cylinder,lathe,ball,item,cup,vase,halo,light}=b;
  // Fluted apse and shelves behind the tea service.
  for(const k of [-1,1]){
    box(lapis,k*.92,1.72,-4.12,.047,3.44,.16);
    for(const y of [1.36,1.98,2.66,3.26]){
      box(lapis,k*.91,y,-4.08,1.774,.061,.44);
      box(metal,k*.91,y,-3.852,1.774,.013,.011);
      for(let j=0;j<3;j++){
        const x=k*(1.17+j*.188);
        cylinder(j%2?iris:lapis,x,y+.153,-4,.08,.079,.243);
        cylinder(metal,x,y+.285,-4,.083,.083,.029);
        ball(shell,x,y+.154,-3.921,.037,.047,.005);
      }
      cup(k*.41,y+.035,-4.02);
    }
    vase(k*1.32,3.302,-4,.69);
  }
  ring(metal,0,3.33,-4.08,.794,.023,0,pi);
  for(let i=0;i<9;i++)at(0,3.33,-4.08,0,()=>{
    const a=i*pi/8;
    curve(metal,.009,[[0,0,0],[.78*Math.cos(a),.78*Math.sin(a),0]]);
  });
  item(2,.65,3.41,-2.02,()=>{
    for(const r of [.92,1,.138])ring(r===.92?glow:metal,0,3.25,-2.02,r,.019,pi/2);
    cylinder(metal,0,4.97,-2.02,.018,.018,1.71);
    ball(pearl,0,4.21,-2.02,.082);
    for(let j=0;j<16;j++)at(0,3.252,-2.02,j*tau/16,()=>{
      const drop=.236+j%3*.106;
      if(j%4===0)curve(metal,.009,[[0,.96,0],[.37,.27,0],[.97,0,0]]);
      cylinder(metal,.97,-drop/2,0,.005,.005,drop);
      ball(glow,.97,-drop,0,.035,.076,.035);
      ball(glass,.97,-drop,0,.077,.113,.077);
      if(j%2===0)halo(.97,-drop,0,.379);
    });
  });
  // A curved counter with inlaid vertical mouldings.
  at(0,0,-2.33,0,()=>{
    block(0,0,2.65,1.41);shade(0,0,4.7,2.8);
    for(const [y,r,h,c] of [[.54,1.26,1.048,lapis],[.09,1.312,.09,metal],[1.112,1.364,.109,shell],[1.043,1.32,.038,glow]]){
      const g=new T.CylinderGeometry(r,r,h,84).scale(1,1,.513);
      b.part(g,c,0,y,0);
    }
    for(let j=0;j<84;j++){
      const a=j*tau/84;
      cylinder(j%4?0x7895c7:metal,1.255*Math.cos(a),.57,.642*Math.sin(a),.02,.02,.942);
    }
    item(3,-.73,1.88,.25,()=>{
      box(ink,-.738,1.328,.17,.526,.322,.17,.038);
      for(let j=0;j<10;j++)box(metal,-.942+j*.022,1.33,.263,.009,.207,.009);
      box(shell,-.615,1.384,.26,.189,.075,.01);
      for(const x of [-.56,-.669])cylinder(metal,x,1.263,.276,.036,.036,.043,pi/2);
      curve(metal,.006,[[-.84,1.48,.16],[-1.05,1.79,.16]]);
    });
    item(4,.696,1.964,.18,()=>{
      cylinder(metal,.639,1.494,.16,.009,.009,.65);
      ring(metal,.639,1.83,.16,.057,.011);
      for(let j=0;j<3;j++){
        const y=1.229+j*.213,r=.267-.049*j;
        cylinder(pearl,.639,y,.16,r,r*.81,.027);
        ring(metal,.639,y+.014,.16,r,.007,pi/2);
        for(let n=0;n<6-j;n++){
          const a=n*tau/(6-j),x=.639+r*.66*Math.cos(a),z=.16+r*.66*Math.sin(a);
          cylinder(n%2?iris:shell,x,y+.056,z,.051,.041,.079);
          ball(pearl,x,y+.102,z,.046,.034,.046);ball(0xfc8bbc,x,y+.147,z,.017);
        }
      }
    });
    cup(-.16,1.168,.31);vase(.033,1.168,-.268,.88);
    at(-.934,0,1.41,0,()=>{
      block(0,0,.55,.54);shade(0,0,1.15,1.15);
      lathe(metal,0,0,0,[[.29,.01],[.281,.046],[.09,.076],[.031,.21],[.031,.655],[.24,.703]]);
      ring(metal,0,.288,0,.243,.016,pi/2);
      cylinder(iris,0,.744,0,.329,.297,.119);ring(metal,0,.753,0,.328,.016,pi/2);
    });
  });
  light(0,2.44,-1.07,5.5,0x85cfff,5);
  halo(0,3.34,-2,2.56);
}

// Intersect each vertical string with the same splines that form the harp.
function stringEnd(spline,x){
  let lo=0,hi=1;
  for(let j=0;j<10;j++){
    const m=(lo+hi)/2;
    if(spline.getPoint(m).x<x)lo=m;else hi=m;
  }
  return spline.getPoint(lo).y;
}

function music(b){
  const {at,item,ring,metal,pearl,glow,box,ball,curve,cylinder,shade,block,vase,halo,light}=b;
  at(5.55,0,-2.12,0,()=>{
    for(let i=0;i<6;i++)ring(i===2?glow:metal,0,2.76,-2.06,1.4+i*.047,.014);
    for(let j=0;j<48;j++){
      const a=j*tau/48;
      ball(j%4?shell:glow,Math.sin(a)*1.19,2.76+Math.cos(a)*1.19,-2.06,j%4?.014:.045);
    }
    for(const k of [-1,1]){
      vase(k*1.59,0,-1.02,1.72);
      curve(metal,.011,[[0,3.31,-2],[k*.23,2.8,-2],[0,2.17,-2],[k*.58,2.8,-2],[0,3.31,-2]]);
    }
    at(-.33,0,0,.23,()=>{
      item(5,-.722,2.756,0,()=>{
        shade(0,0,2.72,1.31);block(0,0,1.68,1.03);
        box(lapis,0,.118,0,1.54,.21,.61,.089);
        box(metal,0,.211,0,1.551,.054,.614,.024);
        cylinder(metal,-.661,1.28,0,.052,.089,2.234);
        for(const h of [.25,.348,2.29,2.425])cylinder(pearl,-.661,h,0,.11,.111,.058);
        ball(pearl,-.661,2.537,0,.106,.153,.106);
        const crown=[[-.66,2.38,0],[-.43,2.31,0],[.287,1.836,0],[.73,2.048,0]];
        const soundboard=[[-.53,.216,0],[.026,.95,0],[.65,1.975,0]];
        curve(metal,.081,crown);
        ring(metal,.702,2.117,0,.088,.033);
        const [top,bottom]=[crown,soundboard].map(points=>new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p))));
        for(let i=0;i<23;i++){
          const t=i/22, x=-.55+1.124*t;
          const h=stringEnd(top,x), y=stringEnd(bottom,x);
          cylinder(i%5?pearl:glow,x,(y+h)/2,0,.004,.004,h-y);
        }
        curve(lapis,.127,soundboard);
        curve(metal,.021,[[-.53,.216,.121],[.026,.95,.121],[.65,1.975,.121]]);
        for(let j=0;j<8;j++)ball(pearl,-.493+j*.145,.296+j*.222,.148,.017);
      });
    });
    at(.931,0,.493,-.38,()=>{
      item(6,0,1.916,0,()=>{
        shade(0,0,1.18,.92);block(0,0,.75,.62);
        cylinder(metal,0,.596,0,.016,.018,1.192);
        for(let j=0;j<3;j++)at(0,0,0,j*tau/3,()=>curve(metal,.018,[[0,.37,0],[.17,.238,0],[.29,.026,0]]));
        box(lapis,0,1.289,0,.812,.612,.044,.021,-.217);
        box(metal,0,1.001,.099,.824,.029,.122);
        for(const k of [-1,1]){
          box(0xfff2dc,k*.185,1.282,.04,.364,.531,.025,0,-.217);
          for(let j=0;j<15;j++){
            const y=j*.02+Math.floor(j/5)*.067;
            box(ink,k*.185,1.479-y,.021+y*.22,.287,.003,.003);
            if(j%2===0)ball(ink,k*.185+.104*Math.sin(j*8),1.479-y,.025+y*.22,.013,.009,.005);
          }
        }
      });
    });
  });
  light(5.74,2.17,-1.07,6,0xcfbbff,5);halo(5.54,2.89,-4,3.8);
}

export function reef(b){
  tracery(b);tank(b);tea(b);music(b);butterfly(b);
}

// A pair of translucent wings hinged at their roots above the radio.
function butterfly({scene,motion}){
  const wing=cloth(256,256,c=>{
    c.lineCap='round';
    for(const [x,y,r] of [[228,8,68],[186,211,58]]){
      c.beginPath();c.moveTo(3,135);c.bezierCurveTo(55,y,x-r,y-7,x,y);
      c.bezierCurveTo(x+r*.49,131,95,154,3,135);
      c.fillStyle='#bcf8ffb0';c.fill();c.strokeStyle='#f6fdff';c.lineWidth=6;c.stroke();
      for(let j=0;j<5;j++){
        c.beginPath();c.moveTo(7,135);
        c.quadraticCurveTo(x*.47,135+(y-135)*j*.18,x-j*r*.34,y+(135-y)*.12);
        c.lineWidth=2;c.stroke();
      }
    }
  });
  const mat=new T.MeshBasicMaterial({map:wing,side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending});
  for(const k of [-1,1]){
    const mesh=new T.Mesh(new T.PlaneGeometry(.277,.325).translate(.1385,0,0),mat);
    mesh.scale.x=k;scene.add(mesh);
    const flap=t=>{
      mesh.position.set(-1.28+.18*Math.sin(t*.65),2.48+.125*Math.cos(t*1.09),-1.84+.17*Math.cos(t*.61));
      mesh.rotation.set(-.16,k*(.63+.47*Math.sin(t*3.82)),.27*Math.sin(t*.961),'ZXY');
    };
    flap(0);motion.push(flap);
  }
}
