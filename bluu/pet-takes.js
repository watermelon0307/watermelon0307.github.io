'use strict';
/* One stable index used by the live reaction book, its 3D thumbnails and
   the two Blender projects. Keep the IDs independent of display ordering. */
const BluuTakes=(()=>{
 const T=BluuTouch,library=[];
 const poses={
   back:'stand',tail:'stand',rump:'stand',coat:'stand2',bag:'stand2',
   chin:'stand2',neck:'stand2',nose:'stand2',earR:'stand2'
 };
 const take=(part,variant,kind='tap',name='',n=1,base='',side=0)=>{
    const spot=T.parts[part],garb=['coat','foot','pawL','pawR','hat','bag'].includes(part)?'hike':'puppy';
    const id=String(library.length+1).padStart(3,'0');
    library.push({id,part,region:spot.name,kind,variant,n,name:name||spot.replies[variant],garb,
     side:side||(part.endsWith('R')?-1:1),posture:base||poses[part]||'sit2'})
 };
 for(const spot of T.zones)spot.replies.forEach((name,i)=>take(spot.id,i));
 for(const row of [
    ['head','hold','長按頭頂 · 慢慢趴下'],['head','strokeX','左右撫摸'],['chest','strokeY','上下撫摸'],
    ['head','circle','畫圈蹭蹭'],['cheekL','knead','輕揉左臉頰'],['earR','pull','拉拉右耳'],
    ['belly','tickle','肚皮好癢'],['neck','swipeUp','往上看，站高高'],['head','swipeDown','趴下歇一會兒'],
    ['forehead','swipeSide','跟著手指轉頭']
 ])take(row[0],0,row[1],row[2]);
 for(const [n,name] of [[2,'驚喜彈跳'],[3,'困惑歪頭'],[4,'鼓鼓臉'],[6,'果凍晃動'],[9,'蚊香眼'],[11,'糰子趴下']])
    take('head',0,'tap',name,n);
 const byId=new Map(library.map(r=>[r.id,r]));
 function finger(ev,frame){
   if(!ev||ev.kind==='tap')return;
   const u=Math.max(0,Math.min(1,frame/82)),a=2*Math.PI*u;
   if(ev.kind==='pull'){ev.dx=-.8*Math.sin(Math.PI*u);ev.dy=-.68*Math.sin(Math.PI*u)}
   else if(ev.kind==='knead'){ev.dx=.68*Math.sin(a);ev.dy=.6*Math.sin(2*a)}
   else if(ev.kind==='swipeUp'||ev.kind==='swipeDown'){ev.dy=(ev.kind==='swipeUp'?-1:1)*Math.sin(Math.PI*u)}
   else if(ev.kind==='swipeSide')ev.dx=Math.sin(a);
   else{ev.dx=.86*Math.sin(2*a);ev.dy=.67*Math.cos(2*a)}
   if(frame>=79)ev.held=false
 }
 return {library,byId,finger}
})();
window.BluuTakes=BluuTakes;
