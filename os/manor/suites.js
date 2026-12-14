import * as T from '../../vendor/three/three.min.js';
import {interior,pi,tau} from './interior.js';
import {reef} from './reef.js';
import {outlook,cloth,wash,mist} from './atmosphere.js';

const ice=0xe3ecff, linen=0xfffbfa, slate=0x40537b, blue=0x9eb8e1, navy=0x172353;
function floorTexture(water,rand){
  return cloth(1536,1024,(c,w,h)=>{
    wash(c,h,water?['#567eb7','#364080','#242753']:['#ffffff','#e2e6f6','#ebedf6']);
    for(let x=15;x<w;x+=188)for(let y=0;y<h;y+=188){
      c.strokeStyle='#41497633';c.strokeRect(x,y,188,188);
      c.strokeStyle='#ffffff55';c.strokeRect(x+1,y+1,186,186);
      c.beginPath();c.moveTo(x+rand()*100,y);
      c.bezierCurveTo(x+120,y+34,x+110,y+64,x+174,y+188);
      c.strokeStyle='#fff3fc38';c.stroke();
    }
    if(!water)for(let i=-4;i<=4;i++){
      const x=768+i*172;
      c.fillStyle='#7983ad20';c.beginPath();c.moveTo(x,0);c.lineTo(x+7,0);c.lineTo(x-234,h);c.lineTo(x-257,h);c.fill();
    }
    for(let i=0;i<22;i++)mist(c,rand()*w,rand()*h,70+rand()*250,'#ffffff22');
    const g=c.createLinearGradient(0,0,0,h);
    for(const [n,col] of [[0,'#24386638'],[.06,'#ffffff08'],[.28,'#ffffff04'],[1,'#12204b38']])g.addColorStop(n,col);
    c.fillStyle=g;c.fillRect(0,0,w,h);
  });
}

function weave(rand){
  return cloth(768,768,(c,w)=>{
    c.fillStyle='#e7e4df';c.fillRect(0,0,w,w);
    c.translate(384,384);
    for(let r=3;r<384;r+=3){
      c.strokeStyle=r%9?'#fdfbfa':'#b1b6c4';c.lineWidth=1.2;
      c.beginPath();c.arc(0,0,r,0,tau);c.stroke();
    }
    for(let i=0;i<25000;i++){
      c.fillStyle=rand()>.5?'#ffffffaa':'#9a918744';
      c.fillRect(rand()*w-384,rand()*w-384,1,2);
    }
  });
}

function architecture(b,water,night){
  const {scene,box,panel,ring,curve,ball,metal,glow,at,shaded,rand,halo,shade,block,books,vase}=b;
  const wall=water?0x36477b:0xdbdff3, trim=water?0x739ac5:linen;
  const floor=new T.Mesh(new T.PlaneGeometry(17,10.5),shaded({map:floorTexture(water,rand),specular:0x45465b,shininess:16}));
  floor.position.z=.85;floor.rotation.x=-pi/2;scene.add(floor);
  box(wall,0,5.94,.8,17,.22,10.5);
  for(let i=0;i<3;i++){
    const w=16.3-i*.36,d=9.97-i*.34;
    for(const k of [-1,1]){
      box(i===1?glow:trim,0,5.76,.83+k*d/2,w,.057,.093);
      box(i===1?glow:trim,k*w/2,5.76,.83,.093,.057,d);
    }
  }
  for(const [x,z,angle,w] of [[0,6,pi,17],[-8.43,.8,pi/2,10.4],[8.43,.8,-pi/2,10.4]]){
    at(x,0,z,angle,()=>{
      box(wall,0,2.92,0,w,5.84,.1);
      for(const h of [.13,.25,1.01,1.14,5.5,5.62])box(trim,0,h,.07,w,.046,.082);
      for(let j=0;j<Math.floor(w/2);j++){
        const u=(j+.5-Math.floor(w/2)/2)*2;
        for(const k of [-1,1])box(trim,u+k*.84,3.29,.068,.034,3.42,.036);
        for(const h of [1.58,5])box(trim,u,h,.068,1.71,.038,.036);
      }
      if(angle===pi){
        box(trim,0,1.74,.102,1.87,3.48,.14);
        for(const k of [-1,1]){
          box(wall,k*.45,1.71,.2,.84,3.31,.1);
          ball(metal,k*.12,1.6,.31,.046);
          at(k*4,.0,.49,0,()=>{
            box(trim,0,.48,0,3.3,.95,.74,.035);
            for(let i=-1;i<=1;i++){
              box(wall,i*1.07,.48,.37,1.018,.86,.035);
              ball(metal,i*1.07,.66,.42,.035);
            }
            vase(.94,.96,0,1.4);books(-.73,.96,.02,4);
            ring(metal,0,2.67,-.368,1.13,.03);
            ring(trim,0,2.67,-.368,1.23,.043);
            block(0,0,3.3,.8);shade(0,0,5,1.93);
          });
        }
      }
    });
  }
  return floor;
}

function windowWall(b,night){
  const {scene,box,cylinder,at,rand,part,metal,glass,item}=b;
  outlook(scene,night,rand);
  box(ice,0,-.06,-5.5,17,.11,2.36);
  // Turned porcelain balusters on the terrace.
  const post=new T.LatheGeometry([[.07,0],[.07,.09],[.04,.12],[.031,.4],[.061,.47],[.057,.55],[.03,.67],[.03,.76],[.064,.8],[.064,.85]].map(a=>new T.Vector2(...a)),10);
  for(let i=-40;i<=40;i++)part(post.clone(),linen,i*.21,.12,-6.32);
  post.dispose();
  for(const y of [.06,.98,1.026])box(linen,0,y,-6.32,17,.097,.19);
  box(0x7986a2,0,5.52,-4.35,17,.35,.11);
  for(const h of [.028,5.41,5.5,5.58,5.71])box(ice,0,h,-4.23,17,.055,.17);
  for(let i=-3;i<=3;i++)box(0xb6c0dc,2.7*i,2.72,-4.24,.043,5.49,.051);
  // Sheer pleated drapes at both ends of the panorama.
  for(const k of [-1,1]){
    for(let i=0;i<8;i++){
      const x=k*(8.31-i*.131);
      cylinder(ice,x,2.77,-4+.049*Math.cos(i*3),.082,.134,5.52);
      box(glass,x-k*.27,2.77,-3.84,.15,5.52,.045);
    }
  }
  item(0,.79,3.35,-4.28,()=>box(new T.MeshBasicMaterial({color:0xd5ecff,transparent:true,opacity:.045,depthWrite:false}),0,2.68,-4.32,16.72,5.32,.013));
}

function chandelier(b){
  const {at,ring,metal,cylinder,glow,halo,part,ball,curve,light,pearl}=b;
  const crystal=new T.OctahedronGeometry(.039);
  const drop=(x,y,z)=>part(crystal.clone().scale(1,2.28,1),pearl,x,y,z);
  cylinder(metal,0,4.99,-1.73,.018,.018,1.65);
  at(0,3.74,-1.73,0,()=>{
    cylinder(metal,0,.34,0,.082,.048,.75);
    for(const h of [.045,.32,.62])ring(metal,0,h,0,.16,.017,pi/2);
    ball(pearl,0,.15,0,.11,.145,.11);drop(0,-.075,0);
    for(let i=0;i<10;i++)at(0,0,0,i*tau/10,()=>{
      const r=i%2?.49:.72,h=i%2?.41:.21;
      curve(metal,.016,[[0,.16,0],[r*.25,.06,0],[r*.72,-.01,0],[r,.07,0],[r,h,0]]);
      curve(metal,.007,[[.04,.65,0],[r*.36,.2+h*.5,0],[r*.65,h*.7,0],[r,h,0]]);
      for(let n=2;n<=8;n++){
        const f=n/10;
        ball(pearl,r*f,.65*(1-f)**2+h*f*f+.025,0,.021);
      }
      cylinder(metal,r,h,0,.082,.039,.042);
      cylinder(pearl,r,h+.081,0,.021,.023,.14);
      ball(glow,r,h+.18,0,.033,.069,.033);halo(r,h+.18,0,.42);
      drop(r*.75,-.13,0);
    });
  });
  crystal.dispose();light(0,3.97,-1.73,3.6,0xffedcd,4.85);
}

function bed(b){
  const {at,item,box,shade,block,metal,ball,glow,cylinder,vase,curve,halo,part,light}=b;
  at(-5.65,0,-1.18,0,()=>{
    item(1,0,.77,.58,()=>{
      block(0,0,2.45,2.22);shade(0,0,4.5,4.4);
      box(0x7586a8,0,.19,0,2.44,.32,2.21,.091);
      box(linen,0,.433,0,2.4,.28,2.17,.1);
      box(blue,-1.21,.73,0,.15,1.35,2.37,.055);
      for(let i=-5;i<=5;i++)box(0xb2c4e2,-1.114,.89,i*.204,.128,.92,.195,.05);
      for(const k of [-1,1]){
        box(linen,-.88,.795,k*.52,.31,.59,.89,.14,0,-.28);
        box(blue,-.57,.707,k*.53,.27,.44,.52,.125,0,-.46);
      }
      // Two continuous draped meshes with rolled hems and irregular folds.
      for(const throwBlanket of [false,true]){
        const g=new T.PlaneGeometry(1,1,54,62);
        const p=g.attributes.position;
        for(let i=0;i<p.count;i++){
          const x=(p.getX(i)+.5)*(throwBlanket?.57:1.96)+(throwBlanket?.42:-.62);
          const z=-p.getY(i)*2.92,edge=Math.max(0,Math.abs(z)-1.05),foot=Math.max(0,x-1.14);
          const fold=.021*Math.sin(z*12+x*3)+.012*Math.sin(x*16-z*6);
          p.setXYZ(i,Math.min(x,1.14)+.136*Math.tanh(foot*11),
            .686+fold+(throwBlanket?.038:0)-edge*edge*1.92-foot*.81,
            Math.sign(z)*(Math.min(Math.abs(z),1.05)+(.143+fold+(throwBlanket?.034:0))*Math.tanh(edge*8)));
        }
        g.computeVertexNormals();
        part(g,throwBlanket?0x829ec7:0xf8faff);
      }
    });
    item(2,-1,1.63,-1.61,()=>{
      block(-1,-1.61,.75,.74);
      box(ice,-1,.34,-1.61,.75,.64,.73,.04);
      ball(metal,-1,.46,-1.233,.028);
      cylinder(metal,-1,.907,-1.61,.012,.023,.55);
      cylinder(glow,-1,1.22,-1.61,.142,.23,.287);halo(-1,1.18,-1.51,.91);
      light(-6.65,1.24,-2.56,1.36,0xffcb95,2.15);
    });
    vase(-1.34,0,1.68,1.3);
    for(let i=0;i<5;i++)curve(metal,.006,[[-2.44,1.5+i*.16,-1],[-2.44,1.65+i*.185,0],[-2.44,1.5+i*.16,1]]);
  });
}

function lounge(b){
  const {item,at,block,shade,pearl,metal,box,ball,part,curve,ring,lathe,shaded,rand,cup,books,cylinder}=b;
  part(new T.CircleGeometry(1.78,92).scale(1,.77,1),shaded({map:weave(rand)}),0,.015,-1.23,-pi/2);
  for(let i=0;i<4;i++)part(new T.TorusGeometry(1.77-i*.043,.009,5,96).scale(1,.77,1),ice,0,.026,-1.23,-pi/2);
  at(.53,0,-1.42,-.26,()=>{
    item(3,0,1.53,0,()=>{
      block(0,0,1.17,1.15);shade(0,0,2.15,1.92,.036);
      for(const k of [-1,1]){
        curve(metal,.024,[[k*.425,.108,-.68],[k*.425,.046,-.3],[k*.425,.046,.32],[k*.425,.12,.7]]);
        for(const z of [-.29,.28])curve(slate,.024,[[k*.425,.06,z],[k*.36,.37,z*.85]]);
      }
      box(0x7d97bf,0,.34,0,1.05,.276,.93,.125);
      box(blue,0,.744,-.382,1.08,.826,.283,.138,-.12);
      for(const k of [-1,1]){
        box(0x91adcf,k*.463,.564,.04,.213,.623,.974,.106,.104);
      }
      box(0xd6e5f6,0,.519,.09,.762,.18,.809,.09);
      box(linen,-.055,.842,-.109,.59,.56,.245,.12,-.17,.092);
      for(let i=-2;i<3;i++)ball(0x9ab5d7,i*.114,.879,.013,.013);
    });
  });
  item(4,-.659,1.157,-1.443,()=>{
    at(-.659,0,-1.443,0,()=>{
      block(0,0,.74,.74);shade(0,0,1.16,.98,.033);
      lathe(pearl,0,.028,0,[[0,0],[.217,0],[.198,.04],[.078,.074],[.034,.15],[.022,.48],[.094,.6],[.34,.626],[.36,.646],[0,.65]]);
      ring(metal,0,.671,0,.363,.009,pi/2);
      cup(-.117,.68,.035);cup(.124,.68,-.048);
    });
  });
  item(5,-.937,.18,-.47,()=>{
    shade(-.94,-.48,.89,.65,.037);books(-.941,.04,-.532,3);
    at(-.42,.16,-.31,.29,()=>{
      box(slate,0,0,0,.21,.157,.12,.018);box(metal,0,.041,0,.218,.05,.125);
      cylinder(slate,0,.003,.097,.056,.056,.08,pi/2);ring(metal,0,.003,.138,.054,.007);
    });
    for(let i=0;i<5;i++)at(-.11+Math.sin(5*i)*.68,.043+i*.003,-.16+rand()*.23,rand()*1.3,()=>{
      box(linen,0,0,0,.164,.006,.196);box(i%2?0x8399c5:0x505882,0,.005,0,.139,.004,.13);
    });
  });
}

function desk(b){
  const {at,box,cylinder,ring,metal,shade,block,item,books,vase,pearl,glow,halo,light}=b;
  at(5.55,0,-1.77,0,()=>{
    block(0,0,2.47,1);
    item(6,-.045,1.17,0,()=>{
      shade(0,0,4,1.93);
      box(linen,0,.88,0,2.46,.11,1,.035);
      box(metal,0,.834,0,2.42,.019,.98);
      box(ice,-.864,.415,0,.618,.83,.88,.026);
      for(let i=0;i<3;i++){
        box(linen,-.864,.161+.26*i,.44,.571,.223,.057,.016);
        box(metal,-.864,.201+.26*i,.477,.203,.015,.039);
      }
      for(const z of [-.4,.4])box(metal,1.05,.428,z,.041,.843,.04,0,0,.145);
      box(slate,-.08,.963,.02,.714,.042,.448,.018);
      box(slate,-.08,1.201,-.21,.714,.491,.034,.015,-.098);
      box(0x94c5eb,-.08,1.2,-.181,.661,.435,.01,0,-.098);
      for(let i=0;i<6;i++)box(blue,-.14,1.299-i*.032,-.154,.419,.009,.004);
      books(.76,.95,.08,3);vase(.76,1.141,.087,.729);
    });
    item(7,-.932,1.91,0,()=>{
      cylinder(metal,-.914,1.25,.117,.016,.017,.63);
      cylinder(pearl,-.914,.968,.117,.166,.178,.051);
      cylinder(glow,-.91,1.56,.118,.104,.22,.202);
      halo(-.91,1.54,.119,.86);light(4.6,1.42,-1.571,1.5,0xffd69c,2.1);
    });
    item(8,.41,.87,1.02,()=>{
      block(.41,1.02,.69,.67);
      shade(.41,1.02,1.28,1.04);
      cylinder(metal,.41,.275,1.02,.034,.052,.55);
      ring(metal,.41,.06,1.02,.29,.023,pi/2);
      cylinder(blue,.41,.569,1.02,.34,.32,.142);
      box(blue,.41,.826,1.298,.62,.529,.138,.064,.13);
    });
  });
}

export function buildSuite(id,mode){
  const water=id==='tide', night=water||mode==='night', b=interior(water,night);
  const floor=architecture(b,water,night);
  if(water)reef(b);
  else {
    windowWall(b,night);chandelier(b);bed(b);lounge(b);desk(b);
    if(night)b.light(-.19,1.98,.03,1.94,0xffdfbc,3.54);
  }
  return b.finish(floor);
}
