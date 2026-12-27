'use strict';
/* The director has one clock, measured in seconds of animation. No callback
   here may confirm cooking, adjust fridge counts or log food for the user. */
const BluuCooking=window.BluuCooking=(()=>{
 const {sin,cos,PI,max,min,abs,sqrt,hypot,round,floor}=Math;
 const Book=BluuTheaterBook,Set3=BluuCookSet,{table,hinge,bake,rack,specs}=Set3;
 const Z=[0,0,0],white='#fff8e9',ivory='#ffe9c1',cinnamon='#b05b25',green='#60a940',gold='#ffc052',sea='#99e2fb';
 const band=(p,a=0,b=.17,c=.83,d=1)=>smooth(a,b,p)*(1-smooth(c,d,p));
 const one=(k,s)=>s.split(' ').includes(k);
 const circle=(t,f=1,p=0)=>sin(TAU*t*f+p);
 const ypr=a=>Q.ypr(a[1]*DEG,a[0]*DEG,a[2]*DEG);
 const frame=(at,rot=Z,k=1)=>M.trs(at,rot.length===4?rot:ypr(rot),k);
 // Preserve the director's choice of small garnishes. Stock, meat, dry goods
 // and seasonings have their own dedicated meshes, sizes and placement cues.
 const basketNames=new Set('青蔥 蒜頭 白蘿蔔 大白菜 香菇 甜椒 青椒 辣椒 番茄 洋蔥'.split(' '));
 const basketItem=name=>basketNames.has(name)&&Pantry.find(name);
 // Recover the support of the moving paw in a chosen world direction.
 // The fingertip shell follows the same three lobes, wrist blend and pads
 // as frontPaw in engine.js. These samples do not move the rig, or depend
 // on frame history. A paused pose therefore holds a stable grip.
 const smin=(a,b,k)=>min(a,b)-max(0,k-abs(a-b))**2/(4*k);
 function palm(side,n){
    const r=W.A.rig.tb;if(!r?.[27])return .103;
    const o=side*28,i=o+24,w=r[i+3];
    const dot=(j,v)=>r[j]*v[0]+r[j+1]*v[1]+r[j+2]*v[2];
    const hand=dot(i,n);
    let far=.955*w;
    for(let j=o;j<i;j+=4)far=max(far,dot(j,n)-hand+r[j+3]+.002);
    const u=84+8*side;
    const axis=V.norm([r[i]-r[i-4],r[i+1]-r[i-3],r[i+2]-r[i-2]]);
    const f=[r[u],r[u+1],r[u+2]],pad=[r[u+4],r[u+5],r[u+6]],xaxis=V.cross(f,pad);
    const tangent=V.norm(V.cross(n,abs(n[1])>.9?[0,0,1]:[0,1,0])),bitangent=V.cross(n,tangent);
    for(let k=0;k<13;k++){
       const angle=k*PI/3+(k>6?.524:0),span=k===0?0:k>6?.39:.195;
       const d=V.norm(V.mad(V.mad(n,tangent,span*cos(angle)),bitangent,span*sin(angle)));
       const s=V.dot(d,axis),wrist=smooth(-.47,.18,s)*smooth(.02,.081,s*w+r[u+3]);
       const x=abs(V.dot(d,xaxis)),y=V.dot(d,f),z=V.dot(d,pad);
       const tip=hypot(x*1.02,y-.695,(z-.03)*1.04)-.454;
       const lateral=hypot((x-.521)*1.07,(y-.524)*.98,(z-.015)*1.03)-.442;
       const round=hypot(.963*x,1.085*y,1.03*z)-1;
       const cushion=min(hypot(.84*(x-.124),1.05*(y+.218+.07*smooth(0,.32,x)))-.277,
         hypot((x-.42)*1.04,(y-.236)*.90)-.160,hypot(x*.99,(y-.408)*.91)-.168);
       const bump=(1-smooth(-.16,.06,cushion))*smooth(.61,.88,z);
       const shift=smin(round,smin(lateral,tip,.088),.22)-.068*bump;
       far=max(far,w*V.dot(d,n)*(1-wrist*clamp(shift,-.17,.068)))
    }
    return far+.0025
 }
 // Minimum forward displacement along local Z of the stage that leaves
 // a separating plane between a prop and one forepaw. The vessel lip,
 // basket handle and tilted bowl are tested with their real vertices.
 function gripShift(mesh,position,rot,size,hand,side){
   if(!mesh?.gripPoints||!W.A.rig.tb?.[27])return 0;
   const pts=mesh.gripPoints,inv=Q.inv(rot),delta=V.sub(hand,position);
   function gap(x,y){
      const n=V.norm([x,y,1]),q=Q.rot(inv,n);
      let near=Infinity;
      for(let k=0;k<pts.length;k+=3)near=min(near,pts[k]*q[0]+pts[k+1]*q[1]+pts[k+2]*q[2]);
      return (V.dot(delta,n)+palm(side,n)-size*near)/n[2]
   }
   let x=0,y=0,best=gap(x,y);
   for(let s=.84;s>.019;s*=.5){
      const a=x,b=y;
      for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++)if(k||j){
         const u=a+s*j,v=b+s*k,w=gap(u,v);
         if(w<best){best=w;x=u;y=v}
      }
   }
   return best
 }
 function serveDepth(c,id,p,rot,size){
   const m=c.mesh(id),q=ypr(rot);
   return max(gripShift(m,p,q,size,c.l,0),gripShift(m,p,q,size,c.r,1))
 }
 const washSec=9;
 const director=(d,v,clean=false)=>{
   const {j,phase:p,progress:u,time:t}=v,k=clean?'tidy':v.kind;
   const shake=circle(t,.62,d.i),beat=circle(t,.41,d.i*1.43),stir=circle(t,.59,d.i*.73);
   const wait=one(k,'chin peek glass yawn cover bubble puff lapse steam oven ring wiggle');
   const bakePan=d.pan==='bake',raw=j<2;
   const wok=one(k,'toss stirfry wok'),sauce=one(k,'sauce amber sweet glaze broth redbroth waterfall thick gloss');
   const spice=one(k,'sesame pepper garlic dust rice leaf spice garlic');
   const work=one(k,'mix stir stirfry toss brush ladle wok heavy caramel soft nest swirl sauce place mushroom clear slide scoop');
   const load=one(k,'carry walk basket fridge tray hug')&&j===0;
   const cut=one(k,'score chop slice cut split cube wedge carve');
   const open=one(k,'cover open steam oven')&&!(d.i===12||d.i===20);
   const tool=k==='brush'?'brush':k==='mix'?'spoon':one(k,'nest place')?'chop':k==='garlic'?'small':work&&!sauce?d.tool:'';
   const a=band(p,.007,.145,.872,.994),swirl=t*TAU*(k==='mix'?.784:.424)+d.i*1.579;
   const left=[.387,.536,.207],right=[-.375,.555,.197];
   let head=6,turn=0,tilt=2*beat,lean=2.4,lift=0,twist=0,tail=12,ears=3;
   let face={smile:.59,spark:.43};
   let grasp=0,reachTip=0;
   // Keep short paws in their natural reach. A prop's actual placement is
   // solved later from the final hand bones, including the cloth correction.
   const put=(h,x,y,z)=>{h[0]=x;h[1]=y;h[2]=z};
   if(k==='tidy'){
      head=10;turn=-11*shake;tilt=3*stir;lean=6;
      put(right,-.359+.116*shake,.507,.401+.018*beat);
      put(left,.346,.54+.064*beat,.258);
      face={happy:.52,beam:.7}
   }else if(j===5){
      head=-2+.93*stir;tail=24;ears=8;tilt=5*beat;
      face={beam:.73,happy:.84};
      if(k==='sour'){
        face={blink:.27,squint:.81,pout:.77,browUp:.64};
        head=-2-6*shake;tilt=8*shake;
        put(left,.397,.728,.192);put(right,-.397,.728,.192)
      }else if(k==='tray'||k==='hug'){
        grasp=.8;head=5;put(left,.308,.562,.334);put(right,-.316,.551,.327);
        face={smile:.68,happy:.63,spark:.48}
      }else if(k==='tilt'){
        tilt=17*beat;head=1;face={wide:.53,browRound:.42,O:.8};ears=14
      }else if(k==='photo'){
        head=7;tilt=-8;face={blinkL:.92,smile:.76};
        put(left,.315,.652,.299);put(right,-.339,.633,.294)
      }else if(k==='smell'){
        head=13+3*beat;face={half:.6,smile:.78,happy:.43};lean=5+beat
      }else if(k==='spin'||k==='turn'){
        twist=28*shake;tilt=9*beat;turn=16*beat;lift=.016*abs(beat);
        put(left,.473,.681,.066);put(right,-.473,.681,.066)
      }else if(k==='openarms'||k==='stars'){
        put(left,.473,.711+.068*beat,.092);put(right,-.473,.711+.068*beat,.092);
        face={wide:.55,spark:1,laugh:.82,browUp:.62};head=-3*beat;ears=12
      }else if(k==='leaf'||k==='sesame'||k==='pepper'){
        head=9;face={spark:.78,beam:.67};put(left,.32+.024*shake,.646+.054*stir,.283)
      }else{
        head=-6+2*beat;
        put(left,.41,.558,.115);put(right,-.435,.578+.065*shake,.084);
        face={smirkL:.35,smile:.75,spark:.81}
      }
      // The last few seconds include a tiny taste and a settled smile.
      const handoff=band(v.progress,.263,.391,.884,.974);
      const taste=band(v.progress,.487,.637,.81,.912);
      twist*=1-handoff;turn*=1-handoff;
      put(right,...V.lerp(right,[-.318,.598,.323],handoff));
      if(taste){
        const v2=V.lerp(right,[-.33,.694+.016*stir,.291],taste);put(right,...v2);
        const bite=band(u,.542,.631,.692,.757),chew=band(u,.683,.745,.873,.943);
        // One mouth shape at a time. Receive the bite, close the lips, chew,
        // and finally return to the dish's expression.
        for(const key in face)if(FACE1[key])face[key]*=1-max(bite,chew*.86);
        face.A=.974*bite;
        face.chew=(.62+.332*sin(12.76*t))*chew;face.M=(.227-.171*sin(12.76*t))*chew;
        face.happy=min(.98,(face.happy||.24)+.534*taste);head+=taste*(2.451+1.74*stir)-bite*4.74;
        tilt*=1-.906*bite;
      }
   }else if(load){
      grasp=.96;head=8;tilt=4*stir;twist=3.2*shake;
      put(left,.301,.555+.026*shake,.332);
      put(right,-.301,.555+.022*shake,.332);
      if(k==='fridge'){
        const focus=1-smooth(.19,.567,p);
        turn=-23*focus;twist=-12*focus;tilt-=6*focus;
        put(right,-.303-.161*focus,.558+.139*focus,.31-.297*focus)
      }
      if(k==='walk'||d.i===2||d.i===6){tilt=7.6*shake;lift=.015*abs(shake);ears=9*stir}
      face={browLevel:.67,smile:.48,focus:.41}
   }else if(k==='cap'){
      put(left,.444,.654+.127*stir,.086);put(right,-.345,.591+.055*beat,.237);
      head=4+8*beat;tilt=7*shake;ears=7;face={happy:.72,smile:.734}
   }else if(k==='roll'){
      head=11;put(right,-.229+.014*beat,.574+.047*stir,.372);
      put(left,.229+.013*beat,.571-.047*stir,.375);
      face={focus:.7,smile:.71};lean=5
   }else if(wait||open){
      head=one(k,'chin yawn')?4+4*beat:9+2*beat;
      tilt=k==='chin'?11:k==='glass'?-10:4*beat;
      turn=one(k,'glass oven')?21:k==='ring'?12:0;
      face=one(k,'bubble puff wiggle ring')?{O:.7,spark:.87,wide:.42}:{smile:.7,half:.43};
      if(k==='yawn'){face={blink:.76,yawn:.92};head=-7}
      if(one(k,'chin glass yawn'))put(left,.392,.733+.01*beat,.157);
      if(one(k,'cover steam open'))put(right,-.324,.704+.036*stir,.267);
      if(k==='peek'||k==='glass'){lean=6;lift=.033*(.5+.5*stir)}
      if(k==='ring'){head-=11;ears=19;tilt=7*stir}
      if(k==='oven'){
        const slide=smooth(.168,.535,p);
        put(left,.316+.126*slide,.527+.161*slide,.337-.154*slide);
        put(right,-.324,.527+.061*slide,.329-.084*slide);
        tilt+=6*slide;twist=7.5*slide;turn=3+23*slide;ears=7*stir;
      }
   }else if(bakePan&&one(k,'mitt rack wrap fold')){
     head=8;grasp=.6;
     put(left,.312+.032*stir,.572+.027*beat,.286);put(right,-.315-.031*stir,.557-.023*beat,.3)
   }else if(tool||sauce||spice||cut){
     head=10+1.5*shake;lean=4+1.6*beat;tilt=3.7*beat;turn=-3.8*stir;twist=3.8*stir;
     face={focus:.81,smile:.52,browLevel:.47};
     if(sauce||spice){
       put(left,.313+.031*stir,.673+.045*shake,.292);
       turn=8;face={smile:.72,spark:.74};
     }else if(cut){
       put(left,.336,.538+.111*abs(sin(8*t)),.295);
       put(right,-.353,.55,.246);tilt=3*shake
     }else{
       reachTip=1;
       put(left,.337+.051*cos(swirl),.616+.048*sin(swirl),.28+.029*sin(swirl));
       put(right,-.324,.531+.03*beat,.263);
       if(wok){put(right,-.339,.556+.092*max(0,stir),.259);turn+=4.8*beat;ears=7}
     }
   }else{
      head=9+1.8*stir;turn=7*beat;tilt=3*stir;
      put(left,.343,.549+.05*beat,.268);put(right,-.338,.541-.043*beat,.266)
   }
   const offset=clean?1:.2+.8*a;
   return {k,j,p,t,u,wait,wok,sauce,spice,work,load,cut,open,bakePan,raw,tool,stir,swirl,shake,beat,a,offset,left,right,head,turn,tilt,lean,lift,twist,tail,ears,face,grasp,reachTip}
 };
 const C={active:false,customGesture:true,mode:'film',time:0,rate:1,playing:false,friend:false,assets:new Map(),frames:0,targets:[],
   pose(actor,p,dt){
     if(!this.active||!this.dir||actor!==W.A)return;
     const b=this.dir,q=this.reduced?.49:1,a=q*b.offset;
     p.hp+=b.head*a;p.hy+=b.turn*a;p.hr+=b.tilt*a;
     p.bend+=b.lean*a;p.side+=1.14*a*b.beat;
     p.twist+=b.twist*a;p.py+=b.lift*a;
     p.ts+=b.tail*circle(b.t,1.09)*q;p.el+=a*(b.ears+b.stir*2);p.er+=a*(b.ears-b.stir*2);
     p.gx+=3*b.beat*a;p.gy-=(b.j===5?1:5)*a;
     F(p,b.face,b.offset);
     for(const [side,h,sign] of [['fl',b.left,1],['fr',b.right,-1]]){
       const to=V.lerp([.385*sign,.544,.186],h,.21+.79*b.offset);
       reach(p,side,...to,1,8+b.beat*5,sign*9)
     }
   },

   mount(){
     this.d=Book.get(UI.arg)||Book.get(this.selected)||Book.list[0];
     this.selected=this.d.id;
     this.reduced=Life.reduced();this.mode=this.reduced?'wide':'film';this.rate=1;this.friend=DB.pref('theaterFriend',false);
     this.playing=!this.reduced;this.clean=false;this.time=0;this.frames=0;this.error=null;
     this.inspecting=false;this.spin=false;
     this.assets.clear();this.targets=[];this.drawn='';this.lastClock=null;this.stillCount=0;
     BluuTouch.clear();BluuStudio.rate=1;BluuStudio.fit=1;
     BluuStudio.set({name:this.d.title,posture:'stand2',wear:{hat:'chefhat',coat:'chef',color:'#6d9cd3'}},{reduced:this.reduced,still:false});
     this.active=true;W.A.lookK=.14;W.A.soft=.75;
     this.layout=this.d.mix?[]:CookClay.layout(this.d);this.shape=CookClay.dishShape(this.d);
     this.freezer=0;this.door=0;this.lastSound=0;
     if(window.KitchenFoley){
       KitchenFoley.muted=DB.pref('kitchenQuiet',false);
       if(!KitchenFoley.muted&&Snd.on)KitchenFoley.load()
     }
     this.installTime(0,true);this.restoreFrame?.();this.display?.(true);
   },
   leave(){
     if(this.hands?.active)this.hands.drop();
     window.KitchenFoley?.reset();
     this.active=false;this.playing=false;this.clean=false;this.spin=false;this.inspecting=false;this.series=null;
     BluuTouch.clear();
     for(const m of this.assets.values())if(m)Harvest.drop(m);
     this.assets.clear();this.targets=[];this.cast=[];this.lastClock=null;this.dir=null;this.shotKey='';
     this.seeking=false;this.stillCount=0;this.deadline=0;this.frame=null;this.activated=false;
   },
   installTime(n,seek){
     const prev=this.v;
     this.time=clamp(n,0,this.clean?washSec:this.d.sec);
     const st=this.clean?{...Book.at(this.d,this.d.sec),time:this.time,phase:this.time/washSec,progress:this.time/washSec}:Book.at(this.d,this.time);
     this.v=st;
     const pose=this.hands?.active?{...st,time:this.hands.poseTime()}:st;
     this.dir=director(this.d,pose,this.clean);
     if(seek){
       window.KitchenFoley?.reset();
       W.snap=1;this.lastClock=null;this.stillCount=0;
       this.frame=null;
       this.aim();W.stepCam(.01);W.A.rig.resetSprings();
       for(let i=0;i<6;i++){W.A.update(.016);W.stepProps(.016)}
       this.display?.(true)
     }else if(prev?.beat!==st.beat||prev?.shot.index!==st.shot.index)this.cue(prev?.beat!==st.beat)
   },
   go(time,play=this.playing,clean=false){
     if(this.inspecting)this.inspect(false);
     if(this.hands?.active)this.hands.drop();
     this.clean=clean;this.playing=play;this.installTime(time,true);
     if(this.active)W.draw();
   },
   cue(newBeat){
     if(!Snd.on||!this.playing||!this.active||window.KitchenFoley?.muted)return;
     const b=this.dir,now=performance.now();if(this.lastSound&&now-this.lastSound<740)return;
     const name=b.cut?'chop':b.wok?'sizzle':b.work?'stir':b.sauce?'water':b.k==='ring'?'ding':b.k==='fridge'?'door':b.k==='smell'?'sniff':b.k==='yawn'?'yawn':b.k==='photo'?'tick':b.j===5?'shine':b.j===4?'clink':b.j===3?'bubble':'rustle';
     // Reserve the existing expressive effects for non-kitchen sounds,
     // or use them as a small fallback on devices without audio decoding.
     if(window.KitchenFoley&&!KitchenFoley.failed){
       if(!newBeat||!one(b.k,'smell ring yawn proud stars'))return;
     }
     if(newBeat||b.cut||b.work||b.wok||b.j===3){Snd.play(name);this.lastSound=now}
   },
   // An independent display stand shares the WebGL context, without
   // advancing the story clock or changing the user's home/wardrobe.
   inspect(value=!this.inspecting){
      if(!this.active||value===this.inspecting)return;
      BluuTouch.clear();
      if(this.hands?.active)this.hands.clearPointer();
      this.inspecting=value;this.spin=false;BluuStudio.objectOnly=value;
      if(value){
        this.wasPlaying=this.playing;this.playing=false;
        this.savedView={mode:this.mode,orbit:{...W.orbit},zm:W.zm,zmT:W.zmT};
        this.door=0;this.freezer=0;this.camera(this.mode);
      }else{
        const {mode,orbit,zm,zmT}=this.savedView;
        this.playing=this.wasPlaying;this.mode=mode;
        Object.assign(W,{orbit,zm,zmT,snap:1});
        this.aim();W.stepCam(1/60);
      }
      this.lastClock=null;this.stillCount=0;W.draw();this.display?.(true)
   },
   showcase(L,e){
      const top=hex(Book.styles[this.d.region][1]);
      Object.assign(e,{fog:[1,1,1,0],winZ:-30,wins:[],lamps:[{p:[-.8,1.5,.88],r:2.48,c:[.293,.245,.17]}],orbC:[0,0,0,0],
        top,mid:V.lerp(top,[1,1,1],.45),bot:top,focus:[0,.185,0],shR:1.513,soft:.672,aoK:1.36,aoR:.17,bloom:.034});
      this.targets=[];this.frames++;this.cast=L;
      L.push({m:BluuStudio.ground,w:M.id(),tint:[...top,.88],cast:0},{m:BluuStudio.plinth,w:M.id()});
      if(this.d.mix)BluuCounter.showcase(this);else this.fit('hero',[0,.008,0],1.677);
      this.cast=null
   },
   lens(){
     if(this.inspecting){
       const yaw=(this.d.mix?23:CookClay.pose(this.d.id)[0])*DEG;
       return {w:2.171,h:1.799,lock:[0,this.d.mix?.239:.158,0],pitch:this.d.mix?.62:.522,yaw}
     }
     const {shot,shotTime:v}=this.v,{k,j,stir}=this.dir,d=this.d;
     const wide={w:3.174,h:2.374,lock:[0,1.039,.126],pitch:.206,yaw:0};
     const duo=this.friend?.29:0;
     if(this.mode==='wide'||this.clean)return {...wide,w:3.284+duo,yaw:.013};
     if(this.mode==='chef')return {w:2.13+duo,h:2.173,lock:[duo*.38,1.04,.11],pitch:.109,yaw:0};
     const onPlate=j>=4&&!this.clean,sign=this.hands?.active?1:shot.index%2?-1:1,roast=d.pan==='bake'&&j===3&&!one(k,'open golden');
     const hero={w:1.546,h:1.009,lock:[0,onPlate?.504:.622,.728],pitch:onPlate?.484:.538,yaw:.335*sign};
     if(this.mode==='table')return hero;
     if(this.mode==='room')return {...wide,w:4.402,h:2.65,lock:[0,1.024,.017],pitch:.299};
     const x=(v-.5)*.24,b=.046*sin(d.i*1.44+shot.index*1.763);
     let mode=shot.lens;
     if(j===0&&!shot.index)return {...wide,w:3.579-.48*v,h:2.524-.146*v,yaw:-.118+x};
     if(k==='fridge'&&(mode!==3||this.v.phase<.47))return {w:3.351,h:2.457,lock:[-.443,.913,-.012],pitch:.189,yaw:-.22-.045*v};
     if((k==='oven'||roast||this.ovenPlan().slide>.531)&&(mode===3||mode===2||shot.cut)){
       const f=this.ovenPlan().slide,close=f>.829?smooth(.829,1,f):0;
       return {w:lerp(2.706,1.356,close),h:lerp(1.753,.925,close),lock:[.552+.784*f,.959,.441*(1-f)],pitch:.137-.059*close,yaw:(.145+x)*(1-.69*close)}
     }
     if(j===5)mode=this.v.progress<.33&&k==='spin'?3:mode===3?0:mode===4?1:mode;
     const slide=.055*cos(shot.index*1.2);
     if(mode===0)return {...wide,w:3.092+.3*v+duo,yaw:sign*(.106+x),pitch:.215+slide};
     if(mode===1)return {w:2.198+duo,h:j===5?2.11:2.045,lock:[duo*.32,j===5?1.035:.924,.191],pitch:.158+b,yaw:sign*(.22+x)};
     if(mode===2)return {w:2.406,h:1.654,lock:[sign*.087,.878,.315],pitch:.335-b,yaw:sign*(.545+x)};
     if(mode===3)return {...hero,w:hero.w*(.919+.147*v),pitch:hero.pitch+slide,yaw:hero.yaw+x};
     return {w:1.952,h:1.432,lock:[0,onPlate?.594:.669,.628],pitch:.732-b,yaw:sign*(.224-x)}
   },
   aim(){
      if(!this.active)return;
      const lens=this.lens();W.shot(lens);
      // A shot with a new focus may cut, but pans within a shot are smooth.
      const key=this.mode==='film'?this.v.shot.index:this.mode;
      if(key!==this.shotKey&&this.mode==='film'&&this.v.shot.cut)W.snap=1;
      this.shotKey=key
   },
   camera(name,instant=true){
     if(!this.active)return;
     this.mode=name;this.manual=false;this.stillCount=0;
     Object.assign(W.orbit,{ty:0,tp:0,idle:0});W.zmT=1;
     if(instant){W.snap=1;W.orbit.y=W.orbit.p=0;W.zm=1}
     this.aim();W.stepCam(1/60);this.display?.(true);
   },
   orbit(dx,dy){
     if(!this.active)return;
     if(this.inspecting&&this.spin){this.spin=false;this.display?.(true)}
     W.orbit.ty=this.inspecting?W.orbit.ty-dx*.012:clamp(W.orbit.ty-dx*.0098,-.932,.932);
     W.orbit.tp=clamp(W.orbit.tp+dy*.006,this.inspecting?-.473:-.32,this.inspecting?.997:.577);
     W.orbit.idle=0;this.stillCount=0;this.manual=true
   },
   zoom(k){W.zmT=clamp(k,this.inspecting?.416:.54,1.563);this.stillCount=0;this.manual=true},
   idle(){
     return this.active&&!this.spin&&!this.playing&&!(this.hands?.active&&this.hands.needsFrame())&&this.stillCount>=1&&!BluuTouch.event&&!BluuTouch.flakes.length&&!this.door&&this.freezer<.005&&this.frames>0&&!W.snap&&
       abs(W.orbit.y-W.orbit.ty)+abs(W.orbit.p-W.orbit.tp)+abs(W.zmT-W.zm)<.0019
   },
   tick(dt){
     const now=performance.now(),sec=this.lastClock?clamp((now-this.lastClock)*.001,0,2):0;
     this.lastClock=now;
     if(this.inspecting){
       this.stillCount++;
       if(this.spin&&!document.hidden){W.orbit.ty+=min(sec,.093)*.42;W.orbit.idle=0}
       W.ddt=0;this.aim();W.stepCam(dt);return
     }
     const assist=this.hands?.active;
     const advancing=assist?this.hands.tick(sec):this.playing&&!(document.hidden||this.seeking);
     if(assist){
       this.stillCount=advancing?0:this.stillCount+1;
     }else if(advancing){
       const end=this.clean?washSec:this.d.sec;
       const time=min(end,this.time+sec*this.rate);
       this.installTime(time,false);
       if(time>=end){
         this.playing=false;this.lastClock=null;
         this.display?.(true);this.cue(true);
         if(!this.clean&&this.series)this.episodeEnded?.()
       }
       this.stillCount=0
     }else this.stillCount++;
     if(this.door&&now>this.deadline)this.door=0;
     this.freezer=damp(this.freezer,this.door,6.2,dt);
     this.aim();
     const hold=BluuTouch.event?.actor===W.A;
     if(!advancing&&!hold){W.ddt=0;W.stepCam(dt)}
     else{
       const delta=advancing?min(.068,max(.001,sec||dt)*this.rate):dt;
       W.ddt=delta;W.step(delta);W.stepPts(delta)
     }
     window.KitchenFoley?.sync(this);
     this.display?.(false)
   },
   toggle(){
     if(!this.active)return;
     if(this.hands?.active){this.hands.help();return}
     if(!this.playing&&this.time>=(this.clean?washSec:this.d.sec))this.go(0,true,this.clean);
     else {this.playing=!this.playing;this.lastClock=null;this.display?.(true)}
   },
   target(id,p,r){
      this.targets.push({id,p,r:Array.isArray(r)?r:[r,r,r]})
   },
   hit(u,v,ray,direct){
     if(this.inspecting)return {type:'none'};
     let result=direct||{type:'none'},near=direct?.t??Infinity;
     for(const {p,r,id} of this.targets){
       const o=V.sub(ray.o,p).map((a,i)=>a/r[i]),dir=ray.d.map((a,i)=>a/r[i]);
       const a=V.dot(dir,dir),b=V.dot(o,dir),c=V.dot(o,o)-1,delta=b*b-a*c;
       if(delta<0)continue;
       const t=(-b-sqrt(delta))/a;
       if(t>.001&&t<near){near=t;result={type:'cooking',id,t}}
     }
     return result
   },
   clickHit(hit){
     if(!this.active||!hit||hit.type!=='cooking')return;
     switch(hit.id){
       case 'fridge':this.door=1;this.deadline=performance.now()+3000;this.showFridge?.();break;
       case 'recipe':this.showCue?.();break;
       case 'timer':this.showClock?.();break;
       case 'pan':case 'oven':this.showProgress?.(hit.id);break;
       case 'plate':this.showDish?.();break;
       case 'sink':if(this.hands?.active){this.hands.jump(this.hands.count);break}
                   this.beforeTidy=this.time;this.go(0,true,true);break;
       case 'table':if(this.hands?.active){this.hands.jump(this.d.beats.findIndex(q=>q.j===5));break}
                    this.go(this.d.segments[5].start,true);break;
       case 'friend':this.showFriend?.();break
     }
   },

   mesh(id){
     if(this.assets.has(id))return this.assets.get(id);
     const m=Set3.get(this.assets,this.d,id);
     if(!m)this.assets.set(id,null);
     return m
   },
   place(id,at=Z,size=1,r=Z,color=null,op=1,parent=null,shade=true){
     if(op<=.005||size<=.0001)return;
     const m=this.mesh(id);if(!m)return;
     const mat=frame(at,r,size),world=parent?M.mul(parent,mat):mat;
     const draw={m,w:world};
     if(!shade||op<.75)draw.cast=0;
     if(op<.998)draw.alpha=op;
     if(color)draw.tint=typeof color==='string'?[...hex(color),1]:color;
     this.cast.push(draw);
     return world
   },
   fit(id,p,span,r=Z,color=null,op=1,parent=null,aspect=Z){
     if(span<.0001||op<.005)return;
     const m=this.mesh(id);
     if(!m)return;
     const scale=span/max(...m.extent),q=r.length===4?r:ypr(r);
     const s=aspect.map(x=>(x||1)*scale);
     const pos=V.sub(p,Q.rot(q,[m.origin[0]*s[0],m.boxMin[1]*s[1],m.origin[2]*s[2]]));
     return this.place(id,pos,s,q,color,op,parent)
   },
   line(a,b,r,c,id='strip',wide=1,op=1){
     const delta=V.sub(b,a),d=V.len(delta);if(d<.002)return;
     const q=Q.from([0,1,0],V.mul(delta,1/d));
     this.place(id,a,[r*wide,d,r],q,c,op)
   },
   veg(name,at,scale,rotation=Z,parent=null){
      const ing=Pantry.find(name);
      if(ing)this.fit('veg:'+ing.id,at,scale,rotation,null,1,parent)
   },
   puff(at,count=9,size=1,kind='steam',amount=1){
     if(this.reduced||amount<.015)return;
     const t=this.hands?.active?this.hands.poseTime():this.time;
     for(let i=0;i<(W.lowP?Math.ceil(count*.65):count);i++){
       const k=i*2.718,phase=(t*(.383+.027*(i%5))+.29*i)%1;
       const h=phase*.343,b=sin(PI*phase),r=.092+.063*sin(k*.57);
       const px=sin(k)*r+sin(k+h*15)*.024,pz=cos(k)*r;
       const z=V.add(at,V.mul([px,h,pz],size));
       if(kind==='steam'){
         const w=(.039+h*.141)*size;
         this.place('steam',z,[w,w*1.27,w],Z,null,.279*b*amount,null,false)
       }else if(kind==='soap'){
         const w=(.024+.021*b)*size;
         this.place('pearl',z,w,Z,sea,.65*b*amount,null,false);
         this.place('pearl',V.add(z,[-w*.3,w*.42,w*.79]),w*.24,Z,white,b*amount,null,false)
       }else{
         this.place('star',z,.239*b*size,[24,phase*86,phase*18],gold,b*amount,null,false)
       }
     }
   },
   ovenPlan(){
     const {k,p,bakePan}=this.dir,d=this.d;
     if(!bakePan)return {slide:0,door:0};
     // First open the door, then lift, travel in front of the clock, slide
     // horizontally along the rails, and close it. Reverse to remove.
     const trip=(progress,insert)=>{
       const s=smooth(.153,.806,progress);
       return {door:band(progress,.019,.171,.826,.975),slide:insert?s:1-s}
     };
     if(k==='oven')return trip(p,true);
     if(k==='ring')return trip(p,false);
     if(k==='open')return trip(p*2.79,false);
     if(k==='brush')return p<.5?trip(p*3.66,false):trip((p-.72)*3.58,true);
     if(k==='golden'&&d.i===8)return trip((p-.592)*2.524,false);
     return {door:0,slide:one(k,'yawn glass chin')||k==='golden'&&d.i===4?1:0}
   },
   draw(L,e){
     if(!this.active||!this.dir)return;
     if(this.inspecting)return this.showcase(L,e);
     const b=this.dir,{k,j,p,u,t,a,shake,beat}=b,d=this.d;
     const dusky=d.region==='dusk';
     Object.assign(e,{
       fog:[1,1,1,0],winZ:-30,wins:[],lamps:[{p:[-.59,1.97,.416],r:2.48,c:[.238,.188,.149]},{p:[1.126,1.291,.371],r:2.14,c:dusky?[.426,.311,.213]:[.151,.114,.089]}],
       orbC:[0,0,0,0],top:[.685,.872,.988],mid:[.93,.949,.972],bot:[.961,.854,.717],
       focus:[0,.78,.174],shR:2.79,soft:W.lowP?.26:.78,aoK:1.34,aoR:.266,bloom:.05
     });
     this.cast=L;this.targets=[];this.frames++;
     this.place('wall');this.place('station');
     const freezer=max(this.freezer,k==='fridge'?band(p,.014,.22,.512,.755):0);
     this.place('fridge',hinge,1,[0,-98*freezer,0]);
     this.target('fridge',[-1.269,.992,-.229],[.46,.842,.269]);
     this.target('sink',[-1.383,.62,-.09],[.378,.207,.371]);
     this.target('recipe',[-.851,.43,1.008],[.282,.09,.23]);
     this.target('timer',[.837,.48,1.035],.176);
     const plan=this.ovenPlan(),opening=plan.door;
     this.place('oven',bake,1,[89*opening,0,0]);
     this.place('glass',bake,1,[89*opening,0,0],null,plan.slide>.816?.165:.323,null,false);
     if(plan.slide>.74)e.lamps.push({p:[1.368,1.036,.127],r:.88,c:[.627,.324,.146]});
     this.target('oven',[1.36,.956,.156],[.456,.342,.255]);
     this.target('table',[0,.211,1.147],[.864,.146,.313]);
     if(this.friend)this.helper();
     this.l=W.A.rig.at('Paw.Front.L');this.r=W.A.rig.at('Paw.Front.R');
     this.mid=V.lerp(this.l,this.r,.5);
     if(this.clean)this.tidy();
     else if(j<=1)this.prep();
     else if(j<=3&&d.pan==='serve')BluuCounter.bowl(this);
     else if(j<=3)this.heat();
     else this.plate();
     this.cast=null
   },
   helper(){
     const b=this.dir,{k,j,p,t,beat,shake,a}=b;
     const cheer=!this.clean&&j===5,book=!this.clean&&(j===1||j===3);
     const cup=!this.clean&&j===2,present=!this.clean&&j===4;
     const energy=this.reduced?.26:1;
     const hop=energy*(cheer?.084:.019)*max(0,beat)**2;
     const root=frame([.781,table+.009+hop,.542],[0,-19+7*shake*energy,0],.589);
     this.place('palBody',Z,1,Z,null,1,root);
     const turn=book?7*beat:cheer?13*beat:-15+9*beat;
     const nod=(book?10:present?6:0)+energy*(k==='photo'?-8:4*shake);
     const face=this.place('palHead',[0,.548,.035],1,[nod,turn,energy*(cheer?10:4)*beat],null,1,root);
     const blink=1-.939*band((t*.315+.32)%1,.006,.028,.038,.079);
     for(const s of [-1,1])this.place('palEye',[.127*s,-.013,.243],[1,blink,1],Z,null,1,face);
     const hands=[];
     const note=[.009,.185+.016*beat,.364],base=[0,.096+.024*beat,.362];
     for(const s of [-1,1]){
       const h=cheer?[s*(.342+.04*shake),.35+.114*cos(t*9+s),.163]:
         this.clean?[.21*s+.091*beat,.138,.294]:
         book?[s*.181,note[1]-.012,.321]:
         cup?[s*.13,.192+beat*.017,.349]:
         present?[s*.195,base[1]+.042,.325]:[s*.199,.174+.027*shake,.286];
       hands.push(h);
       const from=[s*.18,.221,.093],delta=V.sub(h,from);
       this.place('strip',from,[.067,V.len(delta),.067],Q.from([0,1,0],V.norm(delta)),'#f5c16f',1,root);
       this.place('palPaw',h,.961,[0,-14*s,0],null,1,root)
     }
     if(this.clean){
       this.place('wash',[.097*beat,.022,.307],[1.94,1.974,.876],[0,9*shake,0],'#6ccbb5',1,root);
       this.puff(M.pt(root,[0,.094,.349]),5,.48,'soap',a)
     }else if(book){
       this.place('palBook',note,1,[18+beat*4,0,-4*shake],null,1,root)
     }else if(cup){
       const at=V.add(V.lerp(hands[0],hands[1],.5),[0,-.063,.021]);
       this.place('palCup',at,1,[6,-4,8*shake],null,1,root);
       if(b.wait)this.puff(M.pt(root,V.add(at,[0,.119,0])),4,.38,'steam',a)
     }else if(present){
       this.place('palPlatter',base,1,Z,null,1,root);
       this.fit('hot',V.add(base,[0,.034,0]),.248,[2,21*shake,0],null,1,root)
     }else if(!cheer){
       this.place('basket',[0,.097,.308],.631,Z,null,1,root);
       const n=this.d.items.find(basketItem);
       if(n)this.veg(n,[.018,.127,.331],.199,[0,t*23,0],root);
       else this.fit('raw',[.016,.129,.332],.193,[0,t*19,0],null,1,root)
     }else this.puff(M.pt(root,[0,.83,.07]),6,.851,'star',a);
     this.target('friend',M.pt(root,[0,.536,.08]),[.227,.335,.192]);
   },
   prep(){
      const d=this.d,b=this.dir,{k,p,t,j,u,a,beat,load,cut,shake}=b;
      const base=table+.008;
      // Let the near edge touch the two pads instead of centring a thick
      // board between them. Pick it up only once both paws have come back.
      const hand=!load?0:k==='fridge'?band(p,.49,.633,.809,.963):band(p,.202,.447,.767,.948);
      const basket=k==='basket'||k==='walk';
      const span=V.sub(this.l,this.r),w=max(.33,span[0]);
      const tilt=[0,-Math.atan2(span[2],w)/DEG*hand,Math.atan2(span[1],w)/DEG*hand];
      const tray=V.lerp([0,base,.734],V.add(this.mid,[0,basket?-.086:-.019,basket?.22:.34]),hand);
      if(load){
         const shift=serveDepth(this,basket?'basket':'board',tray,tilt,basket?1:.88);
         tray[2]+=max(-.078*hand,shift)
      }
      const f=frame(tray,tilt,1);
      this.place(basket?'basket':'board',Z,basket?1:load?.88:1,Z,null,1,f);
      this.target('plate',V.add(tray,[0,.118,0]),[.415,.181,.256]);
      if(d.mix)return BluuCounter.prep(this,f,.047);
      if(window.BluuBoard?.lay(this,f))return;
      const fruits=d.items.slice(1).filter(basketItem);
      // A different ingredient takes centre stage for each insert.
      const pick={6:'青蔥',9:'甜椒',13:'辣椒',16:'蒜頭',18:'番茄',5:'白蘿蔔',19:'香菇'}[d.i];
      const root=d.i===18&&k==='hug'?'veg:tomato':d.i===6&&k==='walk'?'veg:scallion':'raw';
      const offset=basket?.031:load?.042:.047;
      const long=[12,13,14].includes(d.i);
      const jumbo=one(k,'carry hug walk')||long;
      const size=d.i===2?.461:long?.566:d.i===11?.429:jumbo?.319:.267;
      // Wait until the door clears the shelf. The parcel travels in front
      // of the extended paw before dropping onto the board held by the rig.
      // In gesture mode users may pause on any of these poses indefinitely.
      if(k==='cap'){
        this.puff([0,1.775,0],8,1.5,'star',a);
        return
      }
      if(k==='fridge'){
        const take=smooth(.181,.626,p),out=smooth(.181,.346,p);
        if(take<.002)return;
        const count=d.i===8?3:1;
        for(let i=0;i<count;i++){
           const n=i-(count-1)/2;
           const goal=M.pt(f,[n*.182,offset,.024]);
           const start=[-1.262+n*.092,1.013,-.102];
           const travel=smooth(.291,.626,p);
           const px=lerp(start[0],goal[0],travel);
           const y=lerp(start[1],goal[1],take)+.113*sin(PI*take);
           const z=lerp(start[2],.766,out)+(.745<goal[2]?0:.048)*sin(PI*travel)+(goal[2]-.766)*smooth(.427,.626,p);
           const grow=smooth(.18,.351,p),size0=(count===1?size:.191)*(.38+.62*grow);
           if(p<.626)this.fit(root,[px,y,z],size0,[0,12+n*19,0],null,grow);
           else this.fit(root,[n*.182,offset,.024],size0,[0,12+n*19,0],null,1,f)
        }
        this.puff([-1.15,1.039,.13],6,.82,'star',band(p,.157,.202,.362,.433));
        if(p<.65)return;
        const appear=smooth(.65,.774,p);
        // Garnishes arrive after the main ingredient, outside its footprint.
        if(d.i===1){
          this.fit('veg:scallion',[-.289,offset,.01],.169*appear,[0,-13,0],null,1,f);
          this.fit('meal:ginger:4',[.236,offset,.038],.107*appear,[0,-13,0],null,1,f)
        }else if(d.i===10)this.place('pitcher',[.287,offset,.021],.83*appear,[0,-8,0],null,1,f);
        return
      }
      if(k==='mitt')this.mittens();
      if(k==='roll'){
        const pos=V.add(this.mid,[0,-.139,.107]);
        for(let i=0;i<3;i++)this.fit('raw',[-.232+i*.224,offset,.054],.157,[0,i*22,0],null,1,f);
        this.fit('raw',pos,.251,[4,t*99,beat*9],null,1,null,[1.061,.91+.058*beat,1])
      }else if(k==='mix'){
        this.place('bowl',[-.082,base+.047,.654],1.554);
        this.fit('raw',[.273,offset,.031],.218,[4,22,4],null,1,f);
        this.spoon('spoon',[-.082+.094*sin(b.swirl),base+.151,.654+.073*cos(b.swirl)]);
        for(let i=0;i<5;i++){
          const ang=b.swirl+i*1.277;
          this.place('pearl',[-.082+.127*sin(ang),base+.198+.012*cos(ang),.654+.087*cos(ang)],.017,Z,d.i===8?gold:ivory)
        }
      }else if(k==='wrap'||k==='fold'){
        this.fit('raw',[0,offset,0],.354,[0,7,0],null,1,f);
        const turn=k==='fold'?.66+.342*smooth(.108,.76,p):.66*smooth(.12,.921,p);
        for(let h of [-1,1]){
          this.place('fold',[-h*.178,offset+.01,0],1,[0,h===1?0:180,turn*127],null,1,f)
        }
      }else if(d.i===16){
        const l=['shell','noodle','nest','place','garlic'].indexOf(k);
        for(let i=0;i<3;i++){
          const x=(i-1)*.268,arr=smooth(.143*i,.143*i+.32,p);
          this.fit('raw',[x,offset,.014*abs(i-1)],.23,[0,180+16*(i-1),0],null,1,f);
          if(l>0)this.fit('noodle',[x,offset+.034,0],.155*(l>1?1:arr),[2,180*p,0],null,.875,f);
          if(l>2)this.place('pearl',[x,offset+.086+.18*(1-arr),0],[.048,.033,.046],Z,ivory,arr,f)
        }
      }else if(cut||one(k,'row line rack rice spice')){
        this.prepared(f,offset,cut,pick)
      }else{
        const pan=d.i===15||d.i===3||d.i===4||d.i===8||d.i===19;
        if(pan&&!jumbo){
           for(let i=-1;i<=1;i++)this.fit(root,[i*.173,offset,.025],.205,[0,27+23*i,0],null,1,f)
        }else this.fit(root,[0,offset,0],size,[0,long?5:13+beat*3,k==='fish'?8*shake:0],null,1,f);
      }
      if(!cut&&!one(k,'line row rack spice rice roll mix wrap fold')){
        fruits.slice(0,d.i===10?1:2).forEach((name,i)=>{
          const px=(i===1?1:-1)*(basket?.213:.316);
          this.veg(name,[px,offset+(basket?.042:0),-.012],.179,[4,-17+33*i,0],f)
        })
      }
      if(k==='dust')this.scatter([0,base+.341,.716],.218,white,.019);
      if(k==='garlic')this.scatter([.019,base+.317,.714],.219,ivory,.025)
   },
   prepared(f,offset,cut,pick){
     const {d,dir:b}=this,{k,p}=b;
     let n=[11,12,14].includes(d.i)?1:d.i===1?3:4;
     const turn=k==='rack'?25:12;
     if(k==='spice'){
       this.place('bowl',[-.216,offset,0],.98,[0,0,0],null,1,f);
       for(let i=0;i<4;i++){
         const at=[.126+.076*(i%2),offset+.036,.056-.111*(i>>1)];
         this.place('sugar',at,.68,[i*4,37*i,9*sin(i)],null,1,f)
       }
       for(let i=0;i<3;i++){
         this.fit('meal:ginger:3',[.278,offset,.071*(i-1)],.126,[0,43+7*i,0],null,smooth(i*.112,i*.112+.16,p),f)
       }
       if(d.i!==3)this.fit('star',[-.012,offset,0],.161,[0,17,0],null,1,f);
       return
     }
     if(k==='line'&&d.i===1){
       this.fit('raw',[-.139,offset,0],.339,[0,0,0],null,1,f);
       for(let i=0;i<4;i++){
         this.fit('leek',[.12+i*.044,offset,-.092],.209,[0,18,0],null,1,f);
         this.fit('meal:ginger:3',[.105+i*.038,offset+.005*i,.103],.126,[0,20+i*9,0],null,1,f)
       }
       return
     }
     if(k==='line'&&d.i===7){
       this.place('bowl',[.164,offset,0],1.335,Z,null,1,f);
       this.fit('raw',[.164,offset+.096,0],.24,[0,0,0],null,1,f);
       this.veg('大白菜',[-.187,offset,0],.363,[48,-11,0],f);return
     }
     if(k==='slice'&&d.i!==6)pick=d.i===18?'洋蔥':null;
     const chopped=pick&&one(k,'cube wedge slice cut chop')&&!(k==='cube'&&d.i===9);
     if(n===1&&k==='score'){
       this.fit('raw',[0,offset,0],.542,[0,0,0],null,1,f);
       for(let i=0;i<5;i++){
          const q=smooth(i*.161,i*.16+.153,p);
          this.place('gum',[-.09+i*.043,offset+.119,.044],[.011,.052,.161],[-13,18,0],ivory,q,f)
       }
       return
     }
     if(chopped)n=6;
     const food=chopped?'veg:'+Pantry.find(pick)?.id:'raw';
     const first=cut?smooth(.094,.574,p):1;
     const fruit=k==='wedge'?'wedge':d.i===6?'leek':k==='chop'?'gum':k==='slice'?(d.i===18?'onionRing':'meal:ginger:2'):null;
     const start=chopped&&this.hasIngredient(pick)?food:'raw';
     if(first<1)this.fit(start,[-.149,offset,0],.334*(1-.57*first),[0,0,2],null,1-first,f);
     for(let i=0;i<n;i++){
       const amount=cut?smooth(.194+i*.071,.345+i*.071,p):1;
       if(!amount)continue;
       const r=i/(n-1||1),x=(r-.5)*(n===1?0:.591);
       const shape=[n>4?.101:.215,.097,.133];
       const q=[x,offset+.073*(1-amount),i%2?.035:-.043];
       const rot=[0,turn*(i-2)+14,3.6*sin(p*PI*6)*Number(cut)];
       if(d.i===9&&k==='cut'){
          this.fit(i===1||i===4?'shroomCut':'meal:'+['pepper','pepperY','pepperG'][i%3]+':2',q,.116,rot,null,amount,f)
       }else if(d.i===5&&k==='cube'&&i%2===1){
          this.fit('raw',q,.104,rot,null,amount,f)
       }else if(d.i===20&&k==='cube'){
          this.fit('meal:chicken:4',q,.158,rot,[...hex('#efaa89'),.722],amount,f)
       }else if(k==='rice'){
         this.fit('raw',q,.188,rot,null,amount,f);
         this.fit('hot',q,.193*first,rot,null,smooth(.136,.726,p),f)
       }else if((k==='cube'||k==='chop')&&(chopped||d.i===1)){
         this.place('gum',[x,q[1]+.056,q[2]],shape,rot,d.i===5?'#fff5ca':d.i===13?'#ec4231':'#de8271',amount,f);
         if(d.i===1)for(let m=0;m<2;m++)this.place('gum',[x,q[1]+.049+.041*m,q[2]],[shape[0]+.002,.019,shape[2]+.002],rot,ivory,amount,f)
       }else this.fit(fruit||'raw',q,n===1?.542:n>4?.119:.174,rot,null,amount,f);
       if(cut&&amount<1)for(let m=0;m<4;m++)this.place('pearl',[x+.046*(m-2),q[1]+.151+.041*cos(m),q[2]],.013,Z,ivory,sin(amount*PI),f)
     }
     if(cut){
        if(!chopped&&k==='slice'&&first<.84){
          this.fit('meal:ginger:2',[-.213,offset,.058],.198,[0,-9,0],null,1-first,f,[1.875,3,1]);
        }
        const x=clamp(p*1.375-.32,0,1)*.596-.298;
        this.line([x,.537+.053*abs(sin(8*b.t)),.626],[x,.562+.053*abs(sin(8*b.t)),.76],.009,white,'strip',1,b.a)
     }
   },
   hasIngredient(name){return !!(name&&Pantry.find(name))},

   mittPose(side){
     // Fit after the hand IK. Use the actual rounded tip and thumb, including
     // the raised print, for both worktop clearance and the tray contact.
     const rig=W.A.rig,h=rig.at('Paw.Front.'+side);
     const forward=V.norm(V.sub(h,rig.at('FrontLeg.'+side+'.04')));
     const q=Q.from([0,-1,0],forward),pos=V.mad(h,forward,.041);
     const id=side==='L'?'tool:mitt':'tool:mittR',scale=1.025;
     const v=this.mesh(id).gripPoints,m=frame(pos,q,scale);
     let lift=0,tip=-Infinity;
     for(let i=0;i<v.length;i+=3){
       const x=v[i],y=v[i+1],z=v[i+2];
       const up=m[1]*x+m[5]*y+m[9]*z+m[13];
       const out=m[2]*x+m[6]*y+m[10]*z+m[14];
       // Ease in before reaching the rounded rear edge of the worktop.
       lift=max(lift,min(table+.009-up,(out-.316)*.9));
       tip=max(tip,out)
     }
     pos[1]+=lift;
     return {id,pos,scale,q,tip}
   },
   mittens(pair=[this.mittPose('L'),this.mittPose('R')]){
     for(const {id,pos,scale,q} of pair)this.place(id,pos,scale,q)
   },
   spoon(name,at,hand=this.l,weight=1){
     // Keep the working tip at the recipe target. Rotate the short grip
     // toward the pads and stop the shaft at the end of its rounded knob.
     const side=hand===this.r?1:0;
     const toward=V.norm(V.sub(at,hand)),n=V.norm([.67*toward[0],.67*toward[1],max(.64,toward[2])]);
     const double=name==='chop',r=double?.043:name==='small'?.021:.029;
     const start=V.mad(hand,n,palm(side,n)+r);
     const end=V.lerp(at,start,1/(double?1.074:1.18));
     this.line(at,end,name==='small'?.8:1,null,'tool:'+name,1,weight);
     this.place('ferrule',start,r,Z,double?'#e5975e':name==='shovel'?'#ba7455':ivory,weight);
     return at
   },
   scatter(center,r,c,size=.016,kind='gum',n=15){
     const b=this.dir;
     if(this.reduced||b.a<.19)return;
     for(let i=0;i<n;i++){
       const a=dither(i+2),u=(b.t*1.36+i*.236)%1;
       const target=V.add(center,[r*cos(i*2.38)*a,-.227,r*sin(i*2.38)*a]);
       const pos=V.lerp(V.add(center,[.077,.142,.012]),target,u*u);
       this.place(kind,pos,[size*1.12,size*.68,size],[38,u*95,i*41],Array.isArray(c)?c[i%c.length]:c,band(u,.012,.15,.85,1),null,false)
     }
   },
   sauce(y){
     const {dir:b,d}=this;
     const stream=b.k==='waterfall',amber=b.k==='glaze'||b.k==='brush';
     const broth=b.k==='broth',origin=V.add(this.l,broth?[-.034,.025,.182]:[-.044,.019,.176]);
     if(b.k!=='brush'){
       const prop=broth?'pitcher':'bowl',r=ypr([32*b.a,0,43*b.a]),size=broth?.837:1;
       origin[2]+=clamp(gripShift(this.mesh(prop),origin,r,size,this.l,0),-.085,.126);
       this.place(prop,origin,size,r)
     }
     const from=M.pt(frame(origin,[32*b.a,0,43*b.a]),broth?[-.053,.209,.037]:[-.089,.088,.08]);
     const pour=band(b.p,.136,.256,.816,.924);
     if(pour<.016)return;
     const c=b.k==='broth'?'#e7ae5c':stream?'#d04822':amber?'#e9a133':d.tint;
     const end=[.028+.039*b.stir,y,.701+.062*b.beat];
     let prev=from;
     for(let j=1;j<=10;j++){
       const k=j/10;
       const at=[lerp(from[0],end[0],k),lerp(from[1],end[1],k*k)+.112*sin(PI*k),lerp(from[2],end[2],k)];
       this.line(prev,at,(.011+.008*k)*pour,c,'strip',stream?3.82:1.09,.835);prev=at
     }
     this.place('pearl',end,[.094*pour,.014*pour,.053*pour],Z,c,.815);
     this.place('glaze',end,.667*pour,[0,b.t*94,0],c,.733)
   },
   heat(){
     const b=this.dir,d=this.d,{j,k,p,u,t,beat,shake,a}=b,pan=specs[d.pan];
     const steam=d.pan==='steam',oven=b.bakePan,wok=d.pan==='wok';
     const toss=b.wok?max(0,sin(t*3.971))**3:0;
     const stove=table+.046,stationZ=wok?.798:.762;
     if(!oven)this.place('cooktop',[0,stove,stationZ]);
     const ovenMove=oven?this.ovenPlan().slide:0;
     const raise=smooth(.005,.292,ovenMove),travel=smooth(.22,.613,ovenMove),insert=smooth(.61,1,ovenMove);
     const move=oven?[rack[0]*travel,lerp(table+.014,rack[1],raise)+.054*raise*(1-insert),lerp(.736+.331*raise,rack[2],insert)]:
       [0,stove+.073+toss*.07,stationZ];
     const zoom=1-.323*raise;
     if(oven&&k==='oven')move[1]+=.102*band(p,.051,.141,.191,.282);
     const gloves=oven&&((!b.tool||b.tool==='mitt')&&one(k,'mitt oven open glass ring')||ovenMove>.006&&k==='golden')
       ?[this.mittPose('L'),this.mittPose('R')]:null;
     if(gloves&&travel<.75){
       // The tray is level while baking. Match the nearer rim to the outer
       // glove before lifting, with the meal attached to the same transform.
       // Once the tray passes the hands the oven rails take over.
       const rim=zoom*this.mesh('pan').boxMin[2];
       move[2]=max(move[2],max(gloves[0].tip,gloves[1].tip)+.0035-rim)
     }
     const f=frame(move,[-7*toss,(wok?-30:0)+2.7*shake*toss,6*beat*toss],zoom);
     this.place('pan',Z,1,Z,null,1,f);
     this.target('pan',V.add(move,[0,pan.h*.667,0]),[pan.r,.186,pan.r]);
     const base=pan.y,cook=(j===2?.677*u:.677+.323*u);
     let lid=0;
     if(k==='cover')lid=smooth(.091,.656,p);
     if(k==='steam'&&steam)lid=smooth(.27,.78,p);
     if(k==='puff'||k==='peek'&&steam)lid=1-smooth(k==='puff'?.648:.224,.94,p);
     if(k==='lapse'&&d.beats.some(x=>x.motion==='cover'))lid=1-smooth(.117,.5,p);
     if(k==='open'&&steam)lid=1-smooth(.16,.712,p);
     const settle=smooth(.568,1,lid);
     if(ovenMove<.88&&!steam&&!oven){
       const r=pan.r*(wok?.806:.872),level=base-.018;
       const tint=k==='redbroth'||d.i===18?'#e35930':d.i===5||d.i===7?'#c98842':d.tint;
       this.place('broth',[0,level-.023,0],[r,.034,r],Z,tint,.835,f);
       if(b.sauce||j===3||b.wok){
         for(let i=0;i<(W.lowP?8:17);i++){
           const ph=(t*.862+i*.457)%1,w=.009+.01*abs(sin(i));
           this.place('pearl',[r*.954*sin(i*1.823),level+.007+.021*ph,r*.954*cos(i*1.823)],w*(.356+.649*sin(ph*PI)),Z,ivory,.761*sin(ph*PI),f,false)
         }
       }
       if(!this.reduced)this.place('fire',[0,-.006,0],[.235+.023*beat,.45,.235+.023*beat],Z,null,.546,f,false)
     }
     const big=[2,11,12,13,14].includes(d.i),n=d.mix?(d.mix.ids.length===1?4:6):big?1:d.i===1||d.i===7||d.i===8||d.i===4?3:d.i===15?6:5;
     const span=d.mix?(n===4?.197:.149):big?(d.i===2?.436:d.i===11?.398:.557):d.i===1?.199:d.i===7?.204:d.i===15?.192:d.i===16?.193:.172;
     let ready=clamp((cook-.228)*1.71);
     if(d.i===15||d.i===12)ready=one(k,'red curl')?(k==='curl'?0:p):b.j===2&&k==='wok'?0:1;
     if(d.i===11)ready=one(k,'open golden')?1:0;
     if(k==='golden'||k==='white')ready=smooth(.097,.734,p);
     if(k==='lapse')ready=smooth(.091,.884,p);
     if(one(k,'row leaf heavy'))ready=0;
     const rotor=b.work?sin(t*.947)*.476:0;
     for(let i=0;i<n;i++){
        const ang=i*TAU/n+rotor+(b.k==='stir'?t*.516:0),r=big?0:n===3?.136:steam?.172:.158;
        const jelly=one(k,'jelly wiggle')?1+.104*circle(t,2.16,i*.861):1;
        let s=span*(d.i===19&&k==='swell'?.78+.22*p:1)*lerp(1,big?.742:.792,settle);
        const up=k==='row'||k==='heavy'||k==='rack'||k==='place'?1-smooth(i*.1,i*.1+.273,p):0;
        if(k==='leaf'&&d.i===1||up>.99)continue;
        const hump=toss*(.113+.192*abs(sin(i+1.2)));
        const y=base-(oven||steam?0:.023)-settle*.049+up*.281+hump+.009*circle(t,.397,i);
        const q=[r*sin(ang),y,r*cos(ang)];
        const rot=[toss*65*sin(i),big?0:24+ang*57.3,k==='jelly'||k==='wiggle'?9*beat:i*2.3+toss*28];
        const now=ready>.5+.137*sin(i);
        if(d.i===20&&k==='place'&&i%2===0)q[1]+=.244*(1-smooth(.082*i,.082*i+.242,p));
        const item=d.mix?BluuCounter.pieces(d,i):null;
        const id=item?'piece:'+item:d.i===20&&(i%2||k==='wok')?'meal:chicken:7':d.i===15&&k==='curl'&&i/n<p?'curl':now?'hot':'raw';
        if(item)s=BluuCounter.support(this,id,q,rot,s,up,hump,toss,lid,i);
        const tint=item?BluuCounter.heatTint(d,item,ready):now?null:[...hex(d.tint),.49*ready];
        this.fit(id,q,s,rot,tint,1-up,f,[1/jelly,jelly,1]);
        if(one(k,'coat thick gloss caramel glaze')){
          const mesh=this.mesh(id),h=s*mesh.extent[1]/max(...mesh.extent);
          this.place('pearl',V.add(q,[0,h*.876,0]),[s*.321,.017,s*.241],rot,d.tint,.556*a,f)
        }
     }
     if(k==='leaf'||d.i===6||k==='soft'){
       for(let i=0;i<5;i++){
         const z=(i-2)*.079,amt=smooth(i*.089,i*.089+.309,p);
         this.fit(d.i===18?'wedge':d.i===7?'greens':'leek',[-.013,base+.089*(1-amt),z],.259+.023*shake,[4,93+13*i,6],null,amt,f)
       }
     }
     if(k==='float'||k==='clear'||d.i===5&&j===3){
       for(let i=0;i<4;i++)this.fit('meal:radish:2',[.21*sin(i*1.768),base+.037+.026*circle(t,.51,i),.173*cos(i*1.768)],.113,[0,i*74,6],null,k==='clear'?.868-.269*p:.955,f)
     }
     if(d.i===19&&k==='rice'){
       for(let i=0;i<(W.lowP?27:63);i++){
         const phase=(t*.975+i*.347)%1,ang=i*2.431+.161;
         const r=.119+.117*abs(cos(i*.548));
         this.place('riceKernel',[r*sin(ang),base+.053+.361*(1-phase*phase),r*cos(ang)],.725,[phase*176,ang*56,21*i],null,band(phase,0,.117,.754,1)*a,f,false)
       }
     }
     if(k==='mushroom'||d.i===9&&j===3||k==='pepper'&&d.i===13||k==='garlic'&&d.i===16){
       for(let i=0;i<5;i++){
         const id=k==='mushroom'||d.i===9&&i<2||d.i===19?'cap':d.i===13?'meal:pepper:9':d.i===16?'meal:ginger:2':'meal:'+['pepperY','pepperG','pepper'][i%3]+':9';
         const amt=smooth(.086*i,.086*i+.219,p);
         this.fit(id,[.167*sin(i*2.41),base+.076+.255*(1-amt),.174*cos(i*2.41)],id==='cap'?.109:.086,[0,i*33,0],null,amt,f)
       }
     }
     if(d.i===11&&k!=='golden'){
       const open=k==='open'?smooth(.262,.75,p):0;
       for(let h of [-1,1])this.place('fold',[-h*.185,base+.013,0],1,[0,h===1?0:180,(1-open)*122],null,1,f)
     }
     if(lid>.001){
       const y=pan.h+.017+.371*(1-lid)+.004*abs(sin(8*t));
       this.place('lid',[-.128*(1-lid),y,0],1,[3*(1-lid),0,22*(1-lid)],null,smooth(0,.28,lid),f)
     }
     const topY=move[1]+base+(big?.119:.092);
     if(b.tool&&b.tool!=='mitt'&&ovenMove<.023){
       const at=[.119*cos(b.swirl),topY+.027*beat,.743+.116*sin(b.swirl)];
       this.spoon(b.tool,at);
       if(k==='brush'){
          for(let j=0;j<3;j++)this.line(V.add(at,[j*.013,.018,0]),[at[0]*.91,move[1]+.082,at[2]*.994],.004,gold,'strip',1,.82)
       }
     }
     if(b.sauce)this.sauce(topY);
     if(b.spice&&d.i!==19)this.scatter([0,topY+.179,.728],.187,d.i===13?'#f34b2a':k==='pepper'?['#f85340',green,gold]:ivory,.021);
     if(!oven||one(k,'open golden brush')&&ovenMove<.073)this.puff([move[0],move[1]+pan.h+.025,move[2]],k==='puff'?17:10,k==='puff'?1.312:.866,'steam',oven?.638:.874);
     if(gloves)this.mittens(gloves);
     if(b.wait&&!this.reduced)this.place('clock',[-.726,1.326+.018*shake,.089],.762,[0,0,-t*53],null,.86);
     if(k==='ring')this.puff([.837,.566,1.03],8,1.056,'star',a)
   },

   plate(){
     const {d,dir:b,shape,layout}=this,{j,k,t,u,p,a,beat}=b;
     const turn=k==='spin'?360*smooth(.094,.853,p):k==='turn'?360*smooth(.09,.48,p):k==='fan'?24*(1-smooth(0,.896,p)):0;
     const size=.356/(shape.sx>1.145?1.117:1);
     const lift=b.grasp*band(p,.044,.285,.693,.916);
     const mid=V.lerp([0,table+.006,.771],V.add(this.mid,[0,-.029,.274]),lift);
     const tip=[3.74*lift,turn,2*beat*lift];
     if(lift)mid[2]+=max(-.033*lift,serveDepth(this,'crock',mid,tip,size));
     const f=frame(mid,tip,size);
     this.place('crock',Z,1,Z,null,1,f);
     if(!d.mix)this.place('pool',Z,1,Z,null,1,f);
     const isMeal=j===5,shift=isMeal?1:.06+min(.962,u*(this.v.stage.lines.length>1?1.83:1.171));
     const eaten=isMeal?smooth(.65,.8,u):0;
     const bite=layout.findIndex(x=>x.type==='main'||x.type==='carve');
     const spoon=band(u,.389,.619,.753,.898);
     if(d.mix)BluuCounter.plate(this,f,shift,eaten);
     for(let i=0;i<layout.length;i++){
       const e=layout[i],off=shift-i/layout.length*.562,amt=isMeal?1:smooth(.019,.335,off);
       if(amt<.004)continue;
       const pos=V.add(e.p,[0,shape.base+.566*(1-amt),0]);
       if(k==='slide'||k==='ladle')pos[0]+=.538*(1-amt);
       if(k==='fan'||k==='wheel'){pos[0]*=amt;pos[2]*=amt}
       const rot=V.add(e.rot,[19*(1-amt),-23*(1-amt),8*(1-amt)]);
       // Equal pieces share a GPU mesh. Seed-specific ridges are retained
       // for the little ribs, rice grains, brisket and glazed chicken.
       const group=e.type==='main'&&[3,5,9,10,19].includes(d.i)?i+22:22;
       const keep=bite===i&&layout.filter(v=>v.type==='main').length>1?1-eaten:1;
       const dims=Array.isArray(e.sz)?e.sz.map(x=>x*(.722+.278*amt)):e.sz*(.722+.278*amt);
       if(keep>.008)this.place('meal:'+e.type+':'+group,pos,dims,rot,null,amt*keep,f)
     }
     const garnish=clamp((shift-.633)*3.5);
     if(!d.mix&&garnish>.01)this.place('sprinkle',[0,.188*(1-garnish),0],1,Z,null,garnish,f);
     this.target('plate',V.add(mid,[0,.087,0]),[size*shape.sx,.177,size*shape.sz]);
     if(one(k,'leaf sesame pepper'))this.scatter(V.add(mid,[0,.386,0]),.171,k==='leaf'?green:k==='sesame'?ivory:[green,'#f35735',gold],.014);
     if(b.sauce)this.sauce(mid[1]+.167);
     if(j===4&&one(k,'ladle slide nest')){
       const tip=[.122*beat,.642+.074*b.stir,.723];
       this.spoon(d.tool==='mitt'?'ladle':d.tool,tip)
     }
     if(d.pan!=='serve')this.puff(V.add(mid,[0,.167,0]),7,.82,'steam',.517);
     if(k==='photo'&&u<.395){
        this.place('shot',V.add(this.mid,[0,.042,.217]),1.19,[-13,0,-3]);
        this.puff(V.add(this.mid,[.127,.127,.263]),8,.638,'star')
     }
     if(k==='stars'||k==='proud'||k==='turn'||k==='openarms'){
       for(let side of [-1,1])this.puff([side*.699,1.178,.141],6,.948,'star',band(u))
     }
     if(isMeal&&spoon>.005){
       const mouth=W.A.rig.at('Accessory.Mouth');
       const start=V.add(mid,[-.099,shape.base*size+.144,0]);
       const end=V.add(mouth,[-.008,-.034,.038]);
       const approach=smooth(.402,.659,u)*(1-smooth(.73,.903,u));
       const at=V.lerp(start,end,approach);
       at[2]+=.091*sin(approach*PI);
       this.spoon('small',at,this.r,spoon);
       this.fit('hot',V.add(at,[-.006,.004,0]),.058*(1-smooth(.639,.72,u)),[0,13,5],null,spoon)
     }
   },
   tidy(){
      const {t,p,beat}=this.dir;
      if(p<.411){
        const pos=[-1.358,.653,-.021];
        this.place('crock',pos,.173,[13,46*t,0]);
        this.line([-1.383,.805,-.113],[-1.383,.644,-.106],.012,sea,'strip',1,.613);
        this.puff(pos,14,.781,'soap')
      }
      const base=table+.005,off=palm(1,[0,-1,0]);
      const rise=clamp(this.r[1]-off-base,.012,.082);
      const point=[this.r[0],base+rise*.5,max(.447,this.r[2]+.042)];
      this.place('wash',point,[1,rise/.041,1],[0,18*beat,0]);
      this.puff(point,9,.666,p>.716?'star':'soap',band(p))
   }
 };
 function dither(i){return sqrt(.61+.347*sin(i*7.134))}
 document.addEventListener('visibilitychange',()=>{C.lastClock=null});
 return C
})();
