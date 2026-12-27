'use strict';
// Inner wall is a straight-sided frustum. Volume, fill height and the outer
// gauge use the exact same profile. All vertical dimensions are in model units.
window.BluuCupShape=(()=>{
 const paints={'布嚕藍':'#609dd8','薄荷綠':'#61bb99','奶油黃':'#f3b24b','蜜桃粉':'#ed8c9a','芋泥紫':'#9682d3','海洋藍':'#3583ac'};
 const models={
   mug:{n:'小爪馬克杯',floor:-.485,top:.495,lo:.405,hi:.468,wall:.089,scale:1.07},
   ear:{n:'垂耳早餐杯',floor:-.34,top:.355,lo:.439,hi:.549,wall:.09,scale:.97},
   flask:{n:'星空隨行杯',floor:-.701,top:.615,lo:.274,hi:.361,wall:.086,scale:1.0},
   tea:{n:'花朵茶碗',floor:-.292,top:.308,lo:.332,hi:.555,wall:.1,scale:1.20}
 };
 const drinks={'白開水':'#7bc4e9','氣泡水':'#90d9ef','茶':'#c4893b','果汁':'#f9ad4c','牛奶':'#fff8d9','豆漿':'#fae6ba','燕麥飲':'#e7bc88','可可':'#92563d','湯品':'#e8914b','其他':'#e491b4'};
 const bounded=x=>Math.min(1,Math.max(0,+x||0));
 const depth=(o,fraction)=>{
    const f=bounded(fraction),a=o.lo,b=o.hi;
    const u=a===b?f:(Math.cbrt(a**3+(b**3-a**3)*f)-a)/(b-a);
    return (o.top-o.floor)*u
 };
 const radius=(o,y)=>o.lo+(o.hi-o.lo)*(y-o.floor)/(o.top-o.floor);
 const glaze=(c,f)=>{
   const u=Math.round(Math.min(255,Math.max(0,255*f)));
   const v=(i)=>Math.round(parseInt(c.slice(i,i+2),16)*(1-u/255)+u).toString(16).padStart(2,'0');
   return '#'+v(1)+v(3)+v(5)
 };
 const liquid=(o,f)=>{
    if(!(f>0))return [];
    const y=o.floor,d=depth(o,f),end=y+d,eps=Math.min(d*.02,.002);
    const ri=t=>radius(o,t)-.004;
    const b=Math.min(.014,d*.32);
    // Leave a little headspace, even when the user records a full cup.
    return [[0,y+eps],[ri(y)-.012,y+eps],[ri(y+b),y+b],
      [ri(end-b),end-b],[ri(end)-.003,end],[ri(end)-.018,end-.27*b],[0,end-.27*b]]
 };
 const draw=(g,view,c,fraction=0,drink='白開水')=>{
    const o=models[c.style]||models.mug,paint=paints[c.color]||paints['布嚕藍'];
    const {floor:y,top:z,lo,hi,wall:w}=o;
    const ore=glaze(paint,.5),cream='#fff7e4',blue='#355b83',gleam={gloss:.53,seg:64};
    const outer=h=>radius(o,h)+w;
    const b=y-.1,r=z+.085,cap=outer(r),foot=outer(y),F=bounded(fraction);
    const mid=(a,p,t=0)=>[Math.sin(a)*(outer(p)+t),p,Math.cos(a)*(outer(p)+t)];
    const dot=(a,h,d,sz,col,opt={})=>g.ball(mid(a,h,d),sz,col,{rot:[0,a*180/Math.PI,0],seg:20,gloss:.34,...opt});
    const loop=(h,offset,d,col)=>g.torus([0,h,0],outer(h)+offset,d,col,{seg:48,gloss:.51});
    const cord=(p,r,col)=>g.tube(p,r,col,{seg:15,sm:5,gloss:.38});
    const stroke=(pts,r,col)=>cord(pts.map(([a,h])=>mid(a,h,.007)),r,col);
    const shell=[[0,b],[foot-.128,b],[foot-.067,b+.009],[foot-.025,b+.038],
      [foot-.009,b+.072],[foot,y],[outer(z),z],[cap,r],[cap-.006,r+.03],[cap-.021,r+.047],
      [cap-.045,r+.052],[cap-w+.018,r+.049],[cap-w+.005,r+.035],[cap-w,r+.014],
      [cap-w,r],[lo,y],[lo-.04,y],[0,y]];
    g.section('shell');
    g.lathe([0,0,0],shell,ore,gleam);
    loop(r+.014,-.033,.041,paint);
    g.lathe([0,0,0],[[lo-.072,b],[lo-.062,b-.03],[lo-.013,b-.039],[lo+.013,b-.016],[lo+.01,b+.012]],paint,gleam);
    if(c.style==='mug'){
       const a=outer(.276),b=outer(-.262);
       cord([[a+.015,.276,0],[a+.152,.31,0],[.852,.224,0],[.912,.05,0],[.86,-.101,0],[b+.145,-.22,0],[b+.015,-.262,0]],.083,paint);
       loop(y+.013,.003,.026,paint);
       dot(0,-.086,0,[.14,.107,.043],cream);
       for(const [a,h] of [[-.33,.046],[-.122,.127],[.122,.127],[.33,.046]])dot(a,h,0,[.046,.065,.027],cream,{rot:[0,a*57.3,-a*55]});
       for(const s of [-1,1])stroke([[.55*s,-.019],[s*.7,-.014],[s*.93,.021]],.014,paint)
    }else if(c.style==='ear'){
       for(const s of [-1,1]){
         const a=s*1.4;
         dot(a,.18,.091,[.154,.292,.133],paint,{rot:[0,a*57.3,-31*s]});
         dot(s*.335,.105,0,[.043,.054,.024],blue);
         dot(s*.327,.124,.02,.011,cream);
         dot(s*.537,.007,.002,[.075,.034,.019],'#f09fa5');
         dot(s*.086,-.037,.001,[.121,.095,.037],cream);
         cord([[0,-.02],[s*.044,-.066],[s*.097,-.074],[s*.145,-.054]].map(([a,h])=>mid(a,h,.036)),.012,blue)
       }
       dot(0,.008,.026,[.053,.037,.031],blue);
       loop(y+.014,.001,.023,cream)
    }else if(c.style==='flask'){
       for(let j=0;j<3;j++)loop(y+.04+j*.052,0,.023,paint);
       for(const h of [z-.061,z-.134])loop(h,.002,.024,paint);
       dot(0,.14,0,[.18,.19,.057],cream);
       dot(.16,.193,.004,[.137,.15,.061],ore);
       for(const [a,h,u] of [[-.59,.42,.034],[.47,-.027,.036],[.18,.14,.033],[-.43,-.16,.023],[.27,.363,.017]]){
          dot(a,h,.018,[u*.45,u*1.64,.024],'#ffcf68');
          dot(a,h,.018,[u*1.29,u*.53,.024],'#ffcf68')
       }
       stroke([[-1.16,-.29],[-.6,-.32],[0,-.25],[.54,-.29],[1.08,-.225]],.025,cream)
    }else{
       loop(y+.047,0,.027,paint);
       loop(z+.008,.002,.014,cream);
       for(let j=0;j<5;j++){
          const a=j*2*Math.PI/5;
          for(let n=0;n<6;n++){
             const t=n/6*2*Math.PI;
             dot(a+Math.cos(t)*.17,.001+Math.sin(t)*.095,.004,[.065,.064,.029],cream)
          }
          dot(a,.001,.019,[.069,.062,.041],'#f8b94e');
          stroke([[a+.31,-.1],[a+.44,-.081],[a+.55,-.02]],.015,paint);
          dot(a+.469,-.029,.007,[.031,.068,.016],paint,{rot:[0,(a+.469)*57.3,37]})
       }
    }
    g.section('gauge');
    // The back scale is volumetric (not linear in height).
    const at=(angle,t,delta=.006)=>mid(angle,y+depth(o,t),delta);
    for(const a of [Math.PI]){
       for(let i=0;i<=8;i++){
          const t=i/8;
          cord([at(a+.081,t),at(a+(i%2?.17:.27),t)],.0092,paint)
       }
       cord([at(a,0),at(a,1)],.025,cream);
       if(F>0)cord([at(a,0,.025),at(a,F,.025)],.018,blue)
    }
    const water=liquid(o,F);
    if(water.length){
       g.section('drink');
       g.lathe([0,0,0],water,drinks[drink]||drinks['其他'],{...gleam,gloss:.76})
    }
    view.yaw=c.style==='mug'?-.28:-.14;view.pitch=.48;view.scale=o.scale
 };
 return {models,paints,drinks,depth,radius,liquid,draw}
})();
