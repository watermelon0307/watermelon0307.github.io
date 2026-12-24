import {width,depth,canal,coast,bridge,areas,pins,pitch,lots,loop,point,piers} from './grid.mjs';
import {lights,blooms,letters} from './jobs.mjs';
import {light} from './engine.mjs';
import {portrait} from './portrait.mjs';
const circle=Math.PI*2;

// Draw a bounded set of blooms beside each station entrance. Keep rooftop
// glass and walking routes visible even on phones at the smallest zoom.
function bedOnMap(ctx,at,planter,step){
  const unit=Math.max(2,Math.min(5,step*.19));
  ctx.save();
  ctx.translate(at.x,at.y);
  ctx.scale(unit,unit);
  ctx.fillStyle='#2b4757';ctx.fillRect(-7,-1,14,3);
  ctx.fillStyle='#e39e70';ctx.fillRect(-6.5,0,13,1.5);
  planter.forEach((count,i)=>{
    for(let j=0;j<count;j++){
      const x=(i-1)*4+(j===0?0:j===1?-1.15:1.15),y=j===0?-3.5:-2.3;
      ctx.fillStyle='#237b60';ctx.fillRect(x-.27,y,.54,-y);
      ctx.fillStyle=['#ff95b7','#ffca37','#a191fa'][i];
      ctx.strokeStyle='#523c52';ctx.lineWidth=.25;
      ctx.beginPath();ctx.arc(x,y,1.09,0,circle);ctx.fill();ctx.stroke();
      ctx.fillStyle='#fff4c9';ctx.fillRect(x-.42,y-.42,.84,.84);
    }
  });
  ctx.restore();
}

export function chart(canvas,atlas=null){
  const ctx=canvas.getContext('2d',{alpha:false});
  if(!ctx)throw Error('graphics');
  const paper=document.createElement('canvas'),scale=9;
  const rows=atlas?.depth||depth;
  paper.width=width*scale;paper.height=rows*scale;
  const g=paper.getContext('2d',{alpha:false});
  if(!g)throw Error('graphics');
  const ocean='#7bcbd0';
  function terrain(){
    g.scale(scale,scale);g.translate(.5,.5);
    const line=(a,b,w,c)=>{
      g.strokeStyle=c;g.lineWidth=w;
      g.beginPath();g.moveTo(a.x,a.z);g.lineTo(b.x,b.z);g.stroke();
    };
    const box=(x,z,w,d,c)=>{
      g.fillStyle=c;g.fillRect(x-.5,z-.5,w,d);
    };
    box(0,0,width,depth,ocean);
    box(0,0,width,coast,'#a7bbc3');
    for(const site of lots){
      const {x,z,park,buildings,trees}=site;
      box(x+1,z+1,pitch-1,pitch-1,park?'#bed8a5':'#efebd9');
      if(park){
        line({x:x+1,z:z+5},{x:x+10,z:z+6},.58,'#f8f0d5');
        line({x:x+5,z:z+1},{x:x+5,z:z+10},.58,'#f8f0d5');
      }
      if(site.pin)box(x+1,z+1,pitch-1,pitch-1,areas[site.area].hue+'22');
      if(site.pin?.kind===4){
        for(const i of [3,8])box(x+i,z+4,1,4,'#519775');
        g.beginPath();g.fillStyle='#288da2';g.arc(x+5.5,z+5.5,1.24,0,circle);g.fill();
      }
      for(const b of buildings){
        const i=b.x-(b.w-1)/2,j=b.z-(b.d-1)/2;
        box(i+.35,j+.28,b.w,b.d,'#8d99a0');
        box(i,j,b.w,b.d,site.pin?areas[site.area].hue:b.h>5?'#b2cbd8':'#d4ada3');
        box(i+.38,j+.45,b.w-.76,.28,'#fff1ce');
      }
      for(const t of trees){
        g.fillStyle='#6fa589';g.beginPath();g.arc(t.x,t.z,.76,0,circle);g.fill();
        g.fillStyle='#91bf81';g.beginPath();g.arc(t.x-.2,t.z-.25,.54,0,circle);g.fill();
      }
    }
    for(let z=0;z<depth;z++)if(canal(z))box(0,z,width,1,ocean);
    box(0,coast,width,depth-coast,ocean);
    for(let x=0;x<width;x++){
      if(bridge(x))box(x,64,1,5,'#f3debd');
      if(x%5===2)box(x,128,2,.3,'#c5f0e5');
    }
    const rail=loop.map(i=>areas[i]);
    g.lineJoin='round';
    for(const [w,c] of [[.87,'#ffe7c2'],[.39,'#b2583f']]){
      rail.forEach((p,i)=>line(p,rail[(i+1)%rail.length],w,c));
    }
    for(const col of piers)box(col.x,col.z,1,1,'#697b89');
    for(const node of pins){
      g.fillStyle='#f7f0d6';g.beginPath();g.arc(node.x,node.z,1.45,0,circle);g.fill();
      g.strokeStyle=areas[node.area].hue;g.lineWidth=.32;g.stroke();
    }
  }
  if(!atlas)terrain();
  let chartKey='';
  let w=1,h=1,step=1,ox=0,oz=0;
  function resize(x,y,dpr){
    w=x;h=y;
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
  }
  const project=(x,z)=>({x:x*step+ox,y:z*step+oz});
  function paint({x,z,zoom,city,trail,mode,elapsed,ride}){
    const overview=mode==='index';
    if(atlas){
      const key=atlas.keyForDrawing(city);
      if(key!==chartKey){
        atlas.draw(g,scale,city);
        chartKey=key;
      }
    }
    step=overview?Math.min((w-20)/width,(h-14)/rows):Math.max(9,Math.min(w,h)/20)*zoom;
    ox=w/2-(overview?(width-1)*.5:x)*step;
    oz=h/2-(overview?(rows-1)*.5:z)*step;
    ctx.fillStyle=ocean;ctx.fillRect(0,0,w,h);
    ctx.imageSmoothingEnabled=overview;
    ctx.drawImage(paper,ox-step/2,oz-step/2,width*step,rows*step);
    const l=light(city);
    ctx.fillStyle=['#fff5cd15','#faffff0b','#ff98572d','#18275675'][l.period];
    ctx.fillRect(0,0,w,h);
    for(const site of atlas?.pins||pins){
      const p=project(site.x,site.z);
      if(!atlas&&site.kind===0&&!overview&&city.planters?.[site.area])
        bedOnMap(ctx,project(site.x+6.09,site.z-1.68),city.planters[site.area],step);
      if(site.kind===0&&!overview&&city.windows?.[site.area]?.length){
        const panels=city.windows[site.area],n=Math.max(3,Math.min(8,Math.round(step*.26)));
        const span=n*5+6;
        const roof=project(site.x+5.5,site.z-5.5);
        const left=Math.round(roof.x-(span*panels.length+(panels.length-1)*4)*.5),top=Math.round(roof.y-span*.5);
        panels.forEach(({tiles,daily},i)=>{
          const x=left+i*(span+4);
          ctx.fillStyle='#1b334e';ctx.fillRect(x,top,span,span);
          tiles.forEach((v,j)=>{
            ctx.fillStyle=v===1?(daily?'#affdff':'#ffd676'):v===0?areas[site.area].hue:'#3a4a5c';
            ctx.fillRect(x+3+j%5*n,top+3+Math.floor(j/5)*n,n-1,n-1);
          });
        });
      }
      const completed=atlas?atlas.installed(city,site):[null,null,letters,null,blooms,null,lights][site.kind]?.(city,site.area);
      if(p.x<-10||p.y<-10||p.x>w+10||p.y>h+10)continue;
      ctx.fillStyle=completed?'#ffc238':city.seen.includes(site.id)?'#239680':site.hue||areas[site.area].hue;
      ctx.beginPath();ctx.arc(p.x,p.y,overview?(site.kind===0?4:1.6):4.5,0,circle);ctx.fill();
    }
    if(!overview&&trail?.length){
      ctx.save();ctx.lineWidth=4;ctx.strokeStyle='#fc7952';ctx.setLineDash([5,6]);ctx.lineCap='round';ctx.beginPath();
      const start=point(trail[0]),a=project(start.x,start.z);ctx.moveTo(a.x,a.y);
      for(const at of trail){const q=point(at),b=project(q.x,q.z);ctx.lineTo(b.x,b.y);}
      ctx.stroke();ctx.restore();
    }
    for(const peer of city.peers||[]){
      const p=project(peer.x,peer.z);
      if(p.x<-24||p.x>w+24||p.y<-24||p.y>h+40)continue;
      ctx.save();ctx.translate(p.x,p.y);
      ctx.fillStyle=peer.relay?'#ffd04c':'#d8584a';ctx.strokeStyle='#fff9e5';ctx.lineWidth=2;
      ctx.beginPath();ctx.arc(0,0,overview?4:8,0,circle);ctx.fill();ctx.stroke();
      if(!overview){
        ctx.translate(-16,-37);ctx.scale(.32,.32);
        portrait(ctx,peer.face);
      }
      ctx.restore();
    }
    const p=project(x,z);
    ctx.save();
    ctx.translate(p.x,p.y);
    if(!overview&&ride&&atlas?.ferry){
      atlas.ferry(ctx,ride.angle);
      ctx.restore();
      return;
    }
    ctx.fillStyle='#153753';ctx.strokeStyle='#fff8dc';ctx.lineWidth=2.5;
    ctx.beginPath();ctx.arc(0,0,overview?5:9,0,circle);ctx.fill();ctx.stroke();
    if(!overview){
      ctx.translate(-21,-44+Math.sin(elapsed*.015)*1.3);ctx.scale(.42,.42);
      portrait(ctx,city.face);
    }
    ctx.restore();
  }
  const tap=(x,y)=>({x:Math.round((x-ox)/step),z:Math.round((y-oz)/step)});
  return {resize,paint,project,tap,dispose:()=>{paper.width=canvas.width=0;}};
}
