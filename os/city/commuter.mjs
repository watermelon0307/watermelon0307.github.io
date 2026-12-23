import {parts} from './miniature.mjs';
import {tones,cloth,shades} from './engine.mjs';
import {proportions} from './portrait.mjs';

const ink='#20243b',paper='#fff9e9',gold='#ffba48';

function costume(face,attach){
  const skin=tones[face[0]],hair=shades[face[2]],coat=cloth[face[9]],bag=cloth[face[11]];
  const {wide,gap,eye,arch}=proportions(face);
  const {list,box,sphere,drum,hoop}=parts();
  const q=1.31,w=.385*wide;
  // Rucksack, zipped jacket, scarf and buttons.
  box(bag,0,.69,-.23,.46,.5,.24);
  box(paper,0,.79,-.358,.27,.075,.02);
  sphere(coat,0,.698,0,.282,.32,.223);
  drum(coat,0,.599,0,.269,.25,.209);
  drum(paper,0,.923,0,.238,.103,.216);
  box(paper,0,.71,.213,.024,.32,.025);
  box(gold,.055,.8,.23,.036,.055,.023);
  for(const side of [-1,1]){
    const legModel=parts(),armModel=parts();
    legModel.drum(ink,0,-.213,0,.107,.398);
    legModel.box(paper,0,-.414,.047,.211,.135,.302);
    legModel.box(ink,0,-.465,.047,.213,.043,.307);
    armModel.drum(coat,0,-.157,0,.104,.34);
    armModel.drum(paper,0,-.317,0,.104,.049);
    armModel.sphere(skin,0,-.4,0,.088,.103,.088);
    attach(side,legModel.list,armModel.list);
    box(bag,side*.164,.782,.158,.054,.246,.05);
  }
  sphere(skin,0,q,0,w,.385,.358);
  sphere(hair,0,q+.118,-.07,w*1.082,.356,.365);
  const ey=q+.015-(eye-52)*.012,ex=gap*.0107;
  for(const d of [-1,1]){
    sphere(skin,d*w,q-.035,.01,.067,.076,.048);
    sphere(hair,d*w*.936,q+.058,.076,.086,.223,.135);
    if(face[1]===4)sphere(hair,d*w*.81,q-.14,-.133,.127,.38,.18);
    if(face[1]===2)sphere(hair,d*w*.9,q+.348,-.11,.175,.175,.175);
    if(face[8]===2){
      for(let i=0;i<3;i++)sphere('#a86244',d*(.139+.027*i),ey-.105+(i%2)*.016,.328-i*.017,.012);
    }else sphere('#ee997e',d*.219,ey-.085,.289,.046,.028,.018);
    const front=.358*Math.sqrt(Math.max(.1,1-(ex/w)**2))+.005;
    if(arch){
      sphere(ink,d*ex,ey,front,.052,arch*.014,.028);
      sphere(shades[face[12]],d*ex,ey-.012,front+.013,.041,arch*.011,.028);
      sphere(paper,d*ex-.008,ey+.01,front+.041,.013);
    }else{
      for(const n of [-1,1])box(ink,d*ex+n*.024,ey,front,.065,.02,.02,0,-n*.48);
    }
    box(hair,d*ex,ey+.09,front,.09,.017,.025,0,-d*.14);
    if(face[8]===1)hoop(ink,d*ex,ey,.397,.098,.098);
  }
  if(face[8]===1)box(ink,0,ey,.397,2*ex-.179,.016,.02);
  if(face[8]===3){
    box(gold,.29,q+.14,.269,.051,.15,.047,0,.57);
    box(gold,.29,q+.14,.269,.05,.138,.045,0,2.14);
  }
  if([1,2].includes(face[7]))sphere('#752836',0,q-.137,.34,face[7]===1?.063:.033,.04,.013);
  else for(const d of [-1,1])box('#602e31',d*.027,q-.137,.342,.06,.016,.014,0,face[7]===0?d*.39:0);
  for(let i=-2;i<=2;i++){
    const lift=face[1]===1?(i+2)*.028:face[1]===4?.04*Math.abs(i):0;
    sphere(hair,i*w*.315,q+.246+lift,.241-Math.abs(i)*.032,.122,face[1]===3?.116:.153,.111);
  }
  if(face[10]){
    sphere(coat,0,q+.371,-.02,w*1.095,.179,.423);
    drum(face[10]===2?bag:coat,0,q+.333,face[10]===2?.2:0,w*1.084,.034,.422);
    if(face[10]===3)for(const d of [-1,1])sphere(coat,d*.295,q+.48,.014,.106,.165,.095);
    else sphere(gold,0,q+.555,-.01,.058,.035,.053);
    sphere(paper,0,q+.415,.378,.056,.05,.023);
  }
  return list;
}

// Other people are snapshots of committed server tiles. Their limbs do
// not animate locally. Bake the resting or raised arm into each instance,
// then batch the entire group by geometry instead of allocating a rig
// and a separate draw list for each person.
export function visitor(p,angle){
  const joints=[];
  const body=costume(p.face,(side,legs,arms)=>{
    for(const row of legs){
      row[2]+=side*.137;row[3]+=.52;joints.push(row);
    }
    const tilt=p.gesture!==undefined&&side===1?2.32:side*.19;
    for(const row of arms){
      const x=row[2],y=row[3];
      row[2]=side*.287+x*Math.cos(tilt)-y*Math.sin(tilt);
      row[3]=.831+x*Math.sin(tilt)+y*Math.cos(tilt);
      row[9]+=tilt;joints.push(row);
    }
  });
  body.push(...joints);
  const c=Math.cos(angle),s=Math.sin(angle);
  for(const row of body){
    const x=row[2],z=row[4];
    row[2]=p.x+x*c+z*s;row[3]+=.018;row[4]=p.z-x*s+z*c;
    row[8]+=angle;
  }
  return body;
}

// Cache only the visible parts of the projection. A fresh network
// snapshot may change positions or relay status without changing a pose.
export function crowd(parent,library){
  let layer,turn,orientation;
  const saved=[];
  return (peers,angle)=>{
    if(!peers?.length){
      if(turn){layer.clear();turn=null;saved.length=0;}
      return;
    }
    let rebuild=saved.length!==peers.length,moved=orientation!==angle;
    for(let i=0;i<peers.length&&!rebuild;i++){
      const p=peers[i],old=saved[i];
      rebuild=old.waving!==(p.gesture!==undefined)||old.face.length!==p.face.length;
      for(let j=0;j<p.face.length&&!rebuild;j++)rebuild=old.face[j]!==p.face[j];
      if(old.x!==p.x||old.z!==p.z)moved=true;
    }
    if(rebuild){
      layer??=library.layer(parent,true);
      saved.length=peers.length;
      turn=layer.turnable(peers.map((p,i)=>{
        saved[i]={face:p.face.slice(),waving:p.gesture!==undefined};
        return visitor({face:p.face,gesture:p.gesture,x:0,z:0},0);
      }));
    }else if(!moved)return;
    for(let i=0;i<peers.length;i++){
      saved[i].x=peers[i].x;saved[i].z=peers[i].z;
    }
    orientation=angle;
    turn(peers,angle);
  };
}

export function traveler(parent,library){
  const torso=library.layer(parent,true);
  const limbs=[-1,1].map(side=>({side,leg:library.layer(torso.group,true),arm:library.layer(torso.group,true)}));
  let style='';
  function dress(face){
    if(style===face.join('.'))return;
    style=face.join('.');
    const list=costume(face,(side,legs,arms)=>{
      const {leg,arm}=limbs[side===-1?0:1];
      leg.put([legs]);leg.group.position.set(side*.137,.52,0);
      arm.put([arms]);arm.group.position.set(side*.287,.831,0);arm.group.rotation.z=side*.19;
    });
    torso.put([list]);
  }
  function pose(x,z,angle,stride,waving=false){
    torso.group.position.set(x,.018+Math.abs(stride)*.046,z);
    torso.group.rotation.y=angle;
    for(const {side,leg,arm} of limbs){
      leg.group.rotation.x=side*stride*.66;
      arm.group.rotation.x=-side*stride*.45;
      arm.group.rotation.z=waving&&side===1?2.32:side*.19;
    }
  }
  return {group:torso.group,dress,pose};
}
export function train(){
  const {list,box,glow}=parts();
  for(let n=-1;n<=1;n++){
    const x=n*2.68;
    box('#263855',x,.136,0,2.5,.25,.998);
    box('#ef7859',x,.404,0,2.56,.51,1.01);
    box('#f9ede3',x,.828,0,2.56,.6,1.01);
    box('#4e6076',x,1.14,0,2.59,.083,1.05);
    box('#bad2d8',x,1.25,0,1.05,.16,.56);
    for(const d of [-1,1]){
      for(let i=-2;i<=2;i++){
        if(i===0){
          box('#a4c2cc',x,.58,.514*d,.4,.922,.048);
          box(ink,x,.59,.54*d,.02,.834,.01);
        }
        glow(i===0?'#ffe59a':'#a9d8e7',x+i*.469,.845,.519*d,.354,.361,.038);
      }
      glow('#5b86a4',x+d*1.289,.79,0,.03,.464,.764);
      glow('#fef5b0',x+1.291,.354,.365*d,.056,.125,.138);
    }
  }
  return list;
}
