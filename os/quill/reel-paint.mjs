import {sizes,palettes,opacity,check} from './reel-model.mjs';

export function prepare(canvas,doc) {
  const [w,h]=sizes[doc.canvas];
  if(canvas.width!==w)canvas.width=w;
  if(canvas.height!==h)canvas.height=h;
  const ctx=canvas.getContext('2d',{alpha:false});
  check(ctx,'CUT_MEDIA');
  return ctx;
}
export function layout(width,height,w,h,fill){
  const scale=fill?Math.max(width/w,height/h):Math.min(width/w,height/h);
  return [(width-w*scale)/2,(height-h*scale)/2,w*scale,h*scale];
}
function sky(c,colors,w,h){
  const ink=c.createLinearGradient(0,0,w*.6,h);
  ink.addColorStop(0,colors[0]);ink.addColorStop(1,colors[1]);
  c.fillStyle=ink;c.fillRect(0,0,w,h);
  const r=Math.max(w,h)*.27,x=w*.82,y=h*.13;
  const glow=c.createRadialGradient(x,y,0,x,y,r*1.9);
  glow.addColorStop(0,colors[2]+'70');glow.addColorStop(1,colors[2]+'00');
  c.fillStyle=glow;c.fillRect(0,0,w,h);
  c.strokeStyle=colors[2]+'60';c.lineWidth=1.4;
  for(let i=0;i<6;i++){
    c.beginPath();c.arc(x,y,r*(.75+i*.24),0,Math.PI*2);c.stroke();
  }
  for(let i=0;i<5;i++){
    c.beginPath();c.moveTo(0,h*(.83+.025*i));
    c.bezierCurveTo(w*.3,h*.65,w*.64,h*(1.3-.052*i),w,h*(.76+.043*i));c.stroke();
  }
}
function card(c,colors,w,h,at,cache){
  // Only the dots move. Rasterize the two gradients and eleven strokes
  // once per playback, even when the editor goes through several cards.
  if(cache&&!cache.sky){
    const plate=document.createElement('canvas');
    plate.width=w;plate.height=h;
    const ctx=plate.getContext('2d',{alpha:false});
    if(ctx){sky(ctx,colors,w,h);cache.sky=plate;}
  }
  if(cache?.sky)c.drawImage(cache.sky,0,0);
  else sky(c,colors,w,h);
  const r=Math.max(w,h)*.27,x=w*.82,y=h*.13;
  c.fillStyle=colors[2];
  for(let i=0;i<6;i++){
    const angle=at*.003+i*2.38;
    c.beginPath();
    c.arc(x+r*(.75+i*.24)*Math.cos(angle),y+r*(.75+i*.24)*Math.sin(angle),3+i*.5,0,Math.PI*2);c.fill();
  }
}
function label(c,text,w,h,center) {
  const units=globalThis.Intl?.Segmenter?
    Array.from(new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(text),x=>x.segment):Array.from(text);
  const mw=w*.86;
  let size=Math.round(Math.min(w,h)*(center ? .079 : .054)),lines,gap;
  do{
    c.font='650 '+size+'px system-ui,"Noto Sans TC","Noto Sans CJK TC",sans-serif';
    lines=[];let row='';
    for(const u of units){
      if(row&&c.measureText(row+u).width>mw){lines.push(row.trim());row='';}
      row+=u;
    }
    if(row)lines.push(row.trim());
    gap=Math.ceil(size*1.38);
    if(lines.length*gap<=h*(center ? .62 : .32))break;
    size-=2;
  }while(size>22);
  const height=gap*lines.length,y=center?(h-height)/2:h*.93-height;
  if(!center){
    const shade=c.createLinearGradient(0,Math.max(0,y-gap),0,h);
    shade.addColorStop(0,'#070e2000');shade.addColorStop(.55,'#070e20b3');shade.addColorStop(1,'#070e20ea');
    c.fillStyle=shade;c.fillRect(0,0,w,h);
  }
  c.textAlign='center';c.textBaseline='middle';
  c.fillStyle='#fff';c.shadowBlur=8;c.shadowColor='#101522f0';c.shadowOffsetY=2;
  lines.forEach((line,i)=>c.fillText(line,w/2,y+gap*(i+.5),mw));
}
export function draw(c,doc,scene,frame,at,cache){
  const {width,height}=c.canvas,clip=scene.clip;
  c.save();
  try{
    if(frame){
      c.fillStyle='#0d121d';c.fillRect(0,0,width,height);
      c.imageSmoothingEnabled=true;
      c.drawImage(frame.el,...layout(width,height,frame.width,frame.height,clip.fit==='cover'));
    }else card(c,palettes[doc.palette],width,height,at,cache);
    if(clip.caption)label(c,clip.caption,width,height,!frame);
    const a=opacity(clip,at-scene.start);
    if(a<1){
      c.shadowColor='transparent';c.globalAlpha=1-a;c.fillStyle='#0d121d';c.fillRect(0,0,width,height);
    }
  }finally{c.restore();}
}
