import { blobs } from '../../core/blobs.mjs';
import { WEEK,toDate } from '../../core/time.mjs';
import { galleryFor,layoutOf,paperOf } from './papers.mjs';

// 只繪製手帳明確選取的照片。原始憑證、帳戶、交易備註不帶進圖片。
export async function journalPNG({date,heading,caption='',rows,photos=[],style,paper,summary,available=()=>true}){
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
  if(!ctx)throw Error('這個瀏覽器無法產生圖片。');
  const theme=paperOf(paper),layout=layoutOf(style);
  style=layout.id;
  const check=()=>{if(!available())throw Error('手帳狀態已改變，請重新匯出。');};
  check();
  const font=(n,w=400,f=layout.font)=>{ctx.font=`${w} ${n}px ${f}`;};
  const wrap=(text,limit)=>{
    const lines=[];
    for(const paragraph of String(text).split('\n')){
      let line='';
      for(const char of paragraph){
        if(ctx.measureText(line+char).width>limit){lines.push(line);line='';}
        line+=char;
      }
      lines.push(line);
    }
    return lines;
  };
  const grid=galleryFor(style,photos.length);
  const size=style==='strip'?34:30, rowSpace=size+16;
  font(size);
  const story=caption?wrap(caption,820):[];
  let height=345+grid.height+story.length*rowSpace;
  const limit=()=>{if(height>15000)throw Error('這一天的內容太長，請改用表格匯出交易。');};
  limit();
  const records=rows.map(([name,price,note,pics=[]])=>{
    font(28,500);
    const num=wrap(price,340);
    font(28);
    const title=wrap(name,450);
    font(25);
    const lines=note?wrap(note,820):[];
    const head=Math.max(title.length,num.length)*40+36;
    const h=head+lines.length*38+Math.ceil(pics.length/4)*216;
    height+=h;limit();
    return {title,num,head,lines,pics,height:h};
  });
  canvas.width=960;canvas.height=height;
  const fill=(color,x,y,w,h)=>{ctx.fillStyle=color;ctx.fillRect(x,y,w,h);};
  fill(theme.bg,0,0,960,height);
  ctx.fillStyle=theme.tone;font(24,600,'sans-serif');
  const center=style==='cover',ticket=style==='ticket',stamp=style==='stamps';
  if(center||style==='grid')ctx.textAlign='center';
  ctx.fillText('CHEESE MONEY JOURNAL',ctx.textAlign==='center'?480:70,68);
  if(style==='strip'||style==='film')fill(theme.leaf,65,91,830,83);
  if(style==='pair')fill(theme.leaf,45,97,10,72);
  const rule=(y,dotted=false)=>{
    ctx.strokeStyle=dotted?theme.tone:theme.leaf;ctx.lineWidth=2;ctx.setLineDash(dotted?[10,10]:[]);
    ctx.beginPath();ctx.moveTo(70,y);ctx.lineTo(890,y);ctx.stroke();
  };
  if(ticket){rule(83,true);rule(174,true);}
  if(stamp){
    ctx.strokeStyle=theme.tone;ctx.lineWidth=3;ctx.setLineDash([4,6]);ctx.strokeRect(58,88,844,88);
  }
  ctx.fillStyle=theme.ink;ctx.textAlign=center?'center':'left';
  font(center?62:52,600);ctx.fillText(heading||date,center?480:80,149,center?820:665);
  ctx.fillStyle=theme.tone;font(26,500,'sans-serif');
  const when=toDate(date);
  const weekday=when?'星期'+WEEK[when.getDay()]:'年度回顧';
  if(style==='postcard'){
    ctx.save();ctx.translate(804,133);ctx.rotate(-.11);
    ctx.beginPath();ctx.ellipse(0,0,80,44,0,0,Math.PI*2);ctx.lineWidth=3;ctx.strokeStyle=theme.tone;ctx.stroke();
    ctx.textAlign='center';ctx.fillText(weekday,0,9);ctx.restore();
  }else if(center||style==='letter')ctx.fillText(weekday,center?480:80,190);
  else{ctx.textAlign='right';ctx.fillText(weekday,877,143);}
  ctx.textAlign='left';
  let y=215;
  const picture=async(id,x,y,w,h,frame=false)=>{
    check();
    const blob=await blobs.blob(id);
    if(!blob)throw Error('有張照片讀不到，請先確認照片還在。');
    const image=new Image(),url=URL.createObjectURL(blob);
    try{
      image.src=url;await image.decode();check();
      if(frame){
        const pair=style==='pair', film=style==='film';
        fill(pair?'#ffffff':film?theme.ink:theme.leaf,x,y,w,h);
        if(stamp){ctx.strokeStyle=theme.tone;ctx.setLineDash([4,6]);ctx.strokeRect(x,y,w,h);}
        const gap=pair||film||stamp?14:6;
        x+=gap;y+=gap;w-=2*gap;h-=2*gap+(pair?24:0);
      }
      const ratio=Math.min(w/image.width,h/image.height),iw=image.width*ratio,ih=image.height*ratio;
      ctx.drawImage(image,x+(w-iw)/2,y+(h-ih)/2,iw,ih);
    }finally{URL.revokeObjectURL(url);}
  };
  const storyFirst=style==='letter'||style==='strip';
  function words(){
    ctx.textAlign=center?'center':'left';font(size);
    for(const l of story){
      if(style==='letter')rule(y+rowSpace-2);
      ctx.fillStyle=theme.ink;ctx.fillText(l,center?480:70,y+size);y+=rowSpace;
    }
    ctx.textAlign='left';
  }
  if(storyFirst)words();
  for(let i=0;i<photos.length;i++){
    const c=grid.cells[i];await picture(photos[i],70+c.x,y+c.y,c.w,c.h,true);
  }
  y+=grid.height;
  if(!storyFirst)words();
  y+=22;
  for(const {title,num,head,height:h,lines,pics} of records){
    rule(y,ticket);ctx.textAlign='left';font(28);ctx.fillStyle=theme.ink;
    title.forEach((l,i)=>ctx.fillText(l,70,y+46+i*40));
    ctx.textAlign='right';font(28,500);num.forEach((l,i)=>ctx.fillText(l,890,y+46+i*40));
    ctx.textAlign='left';font(25);ctx.fillStyle=theme.tone;
    lines.forEach((l,i)=>ctx.fillText(l,70,y+head+12+i*38));
    for(let i=0;i<pics.length;i++)await picture(pics[i],70+i%4*208,y+head+lines.length*38+Math.floor(i/4)*216,190,190);
    y+=h;
  }
  rule(y,ticket);ctx.fillStyle=theme.ink;ctx.textAlign='right';font(34,600);ctx.fillText(summary,890,y+60,820);
  check();
  const image=await new Promise(ok=>canvas.toBlob(ok,'image/png'));
  check();
  if(!image)throw Error('這個瀏覽器無法產生這麼長的圖片。');
  return image;
}
