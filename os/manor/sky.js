// An independent, low-resolution weather layer. The cutaways themselves stay still.
const tau=Math.PI*2;
const color={ocean:'#7be5ff',vapor:'#ffabed',christmas:'#fff5df',valentine:'#ffe1c2',gothic:'#ffbd96'};
export function createSky(canvas){
  const ctx=canvas.getContext('2d');
  let w=1,h=1,theme,night,weather,still,paused=false,timer,frame,last=0,t=0;
  const points=Array.from({length:138},(_,i)=>({
    x:Math.random(),y:Math.random(),speed:.5+Math.random(),r:.45+Math.random()**3*2.05,phase:i*1.65
  }));
  function spark(x,y,r){
    ctx.beginPath();ctx.moveTo(x-r,y);ctx.quadraticCurveTo(x,y,x,y-r*1.5);
    ctx.quadraticCurveTo(x,y,x+r,y);ctx.quadraticCurveTo(x,y,x,y+r*1.5);ctx.quadraticCurveTo(x,y,x-r,y);ctx.fill();
  }
  function glow(x,y,r,col){
    const a=ctx.createRadialGradient(x,y,0,x,y,r);
    a.addColorStop(0,col);a.addColorStop(1,col.slice(0,7)+'00');
    ctx.fillStyle=a;ctx.fillRect(x-r,y-r,2*r,2*r);
  }
  function fish(x,y,s){
    ctx.save();ctx.translate(x,y);ctx.scale(s,s);
    ctx.fillStyle=night?'#80dcff':'#267aa3';
    ctx.beginPath();ctx.ellipse(0,0,11,4.7,0,0,tau);ctx.fill();
    ctx.beginPath();ctx.moveTo(-8,0);ctx.lineTo(-16,-5);ctx.quadraticCurveTo(-13,0,-16,5);ctx.fill();
    ctx.fillStyle='#efffff';ctx.beginPath();ctx.arc(6,-1,1,0,tau);ctx.fill();
    ctx.restore();
  }
  function draw(now){
    if(!theme||paused)return;
    if(!still)t+=Math.min(.13,(now-last)/1000);
    last=now;
    ctx.clearRect(0,0,w,h);
    const room=canvas.parentNode.classList.contains('immersive');
    const rain=weather==='rain'||weather==='storm',snow=weather==='snow',fog=weather==='fog';
    if(rain){
      ctx.fillStyle=weather==='storm'?'#13193460':'#20345a22';
      ctx.fillRect(0,0,w,h);
    }
    ctx.globalAlpha=1;
    if(!room)glow(w*.55,h*.42,w*.6,color[theme]+(night?'1d':'4b'));
    if(theme==='ocean'){
      const beam=ctx.createLinearGradient(0,0,0,h*.75);
      beam.addColorStop(0,night?'#88ceff10':'#f0ffff47');
      beam.addColorStop(1,'#cfefff00');
      ctx.fillStyle=beam;
      for(let i=0;i<8;i++){
        const x=(.08+i*.14+Math.sin(t*.22+i)*.032)*w;
        ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x+15+i*1.7,0);ctx.lineTo(x-h*.26,h);ctx.lineTo(x-h*.52,h);ctx.fill();
      }
      ctx.globalAlpha=room?.3:.56;
      for(let i=0;i<6;i++){
        const x=room ? w*.5+Math.min(w,h*.56)*(.39*((t*.047+.12*i)%1)-.195) : ((.04+i*.09+t*.018)%1.14-.07)*w;
        if(room)ctx.globalAlpha=.38*Math.sin(Math.PI*((t*.047+.12*i)%1));
        fish(x,h*((room?.42:.24)+Math.sin(i*7.8)*.035)+Math.cos(t+i)*5,.44+.06*i);
      }
    }
    if(!room&&theme==='vapor'){
      const x=w*.83,y=h*.22,r=Math.min(w,h)*.086;
      glow(x,y,r*2,'#ff97f14c');
      ctx.save();ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.clip();
      ctx.fillStyle='#ffcebc';ctx.globalAlpha=.63;
      for(let i=0;i<18;i++)ctx.fillRect(x-r,y-r+i*r/9,r*2,r/9-i*r/190);
      ctx.restore();
    }
    if(!room&&theme==='gothic'){
      ctx.save();ctx.translate(w*.84,h*.131);ctx.rotate(-.34);
      const r=Math.min(w,h)*.044;
      glow(0,0,r*2.6,'#ffdcc953');
      ctx.fillStyle='#ffe7b1';ctx.beginPath();ctx.arc(0,0,r,-Math.PI*.5,Math.PI*.5);
      ctx.bezierCurveTo(r*.67,r*.42,r*.67,-r*.42,0,-r);ctx.fill();ctx.restore();
    }
    for(let i=0;i<points.length;i++){
      const p=points[i];
      const x=p.x*w,y=p.y*h;
      ctx.globalAlpha=.5+.35*Math.sin(t*p.speed+p.phase);
      ctx.fillStyle=night?color[theme]:'#ffffff';
      if(i%14===0)spark(x,y,p.r*2.2);
      else{
        ctx.beginPath();ctx.arc(x,y,p.r*.56,0,tau);ctx.fill();
      }
    }
    const count=weather==='storm'?125:rain||snow?76:theme==='christmas'?47:27;
    for(let i=0;i<count;i++){
      const p=points[i],r=p.r;
      const rise=theme==='ocean'&&!snow&&!rain;
      const speed=weather==='storm'?325:rain?215:snow?37:14;
      const y=((p.y*h+t*speed*p.speed)%(h+36))-18;
      const x=rain?(p.x*w-y*.21+w)%w:p.x*w+13*Math.sin(y*.007+p.phase);
      ctx.globalAlpha=.31+r*.17;
      ctx.fillStyle='#ffffff';ctx.strokeStyle='#c7efff';
      if(rain){
        ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x-r*1.45,y+r*7);ctx.stroke();
      }else if(rise){
        ctx.beginPath();ctx.arc(x,h-y,r*2,0,tau);ctx.stroke();
        ctx.beginPath();ctx.arc(x-r*.66,h-y-r*.7,r*.39,0,tau);ctx.fill();
      }else if(!snow&&(theme==='gothic'||theme==='valentine')){
        ctx.fillStyle=theme==='gothic'?'#ed546c':'#fff2d4';
        ctx.beginPath();ctx.ellipse(x,y,r*1.4,r*2.3,p.phase+t,0,tau);ctx.fill();
      }else{
        ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fill();
      }
    }
    ctx.globalAlpha=1;
    if(fog)for(let i=0;i<6;i++)glow(w*(.15+.73*(i%2)+.22*Math.sin(t*.23+i)),i*h*.18,h*.42,'#e4f4ff82');
    if(!still)timer=setTimeout(()=>{frame=requestAnimationFrame(draw);},48);
  }
  function refresh(){
    clearTimeout(timer);cancelAnimationFrame(frame);
    if(!paused&&theme)draw(performance.now());
  }
  new ResizeObserver(()=>{
    const d=Math.min(1.5,devicePixelRatio,Math.sqrt(760000/(canvas.clientWidth*canvas.clientHeight||1)));
    w=canvas.clientWidth;h=canvas.clientHeight;
    canvas.width=Math.max(1,Math.round(w*d));canvas.height=Math.max(1,Math.round(h*d));
    ctx.scale(d,d);if(w&&h)refresh();
  }).observe(canvas);
  return {
    set(id,dark,condition,reduce){theme=id;night=dark;weather=condition;still=reduce;refresh();},
    pause(value){paused=value;refresh();}
  };
}
