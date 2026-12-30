import {html,useLayoutEffect,useRef} from '../../../core/lib.mjs';
import {useMagnifier} from './zoom.mjs';
import {Icon} from '../../../core/ui.mjs';
import {surface,paint,release} from './paint.mjs';
import {axisOf,freeBox,replace,connection,changeJoin} from './layout.mjs';

// 視窗之外多畫一小圈，捲動時仍可直接使用瀏覽器原生慣性。只在靠近邊界時重畫。
function useWindow(host,output,art,scale,width,height,live,warn){
  const last=useRef(null);
  useLayoutEffect(()=>{
    const root=host.current,dest=output.current;
    if(!root||!dest||!width||!height)return;
    const ratio=Math.min(2,devicePixelRatio||1,Math.sqrt(5200000/((width+490)*(height+490))));
    const sz=scale*ratio,imageW=Math.max(1,Math.ceil(art.width*sz)),imageH=Math.max(1,Math.ceil(art.height*sz));
    const centerX=Math.max(18,(width-art.width*scale)/2),centerY=Math.max(18,(height-art.height*scale)/2);
    let gone=false,busy=false,changed=false,tick=0,area;
    function display(a){
      dest.style.top=a.top/a.scale*scale+'px';dest.style.left=a.left/a.scale*scale+'px';
      dest.style.width=a.w/a.scale*scale+'px';dest.style.height=a.h/a.scale*scale+'px';
    }
    if(last.current?.art===art)display(last.current);
    else dest.hidden=true;
    const active=()=>!gone&&dest.isConnected&&live();
    async function redraw(){
      tick=0;
      if(!active())return;
      if(busy){changed=true;return;}
      const left=Math.max(0,Math.round((root.scrollLeft-centerX)*ratio));
      const top=Math.max(0,Math.round((root.scrollTop-centerY)*ratio));
      const right=Math.min(imageW,left+Math.ceil(width*ratio)),bottom=Math.min(imageH,top+Math.ceil(height*ratio));
      const extra=Math.ceil(192*ratio);
      if(area&&(area.left===0||left>area.left+48)&&(area.top===0||top>area.top+48)
         &&(area.right>=imageW||right<area.right-48)&&(area.bottom>=imageH||bottom<area.bottom-48))return;
      const a=Math.max(0,left-extra),b=Math.max(0,top-extra);
      const w=Math.min(right+extra,imageW)-a,h=Math.min(bottom+extra,imageH)-b;
      if(w<=0||h<=0)return;
      let g;
      busy=true;
      try{
        g=surface(w,h,art.style.sharp);
        await paint(g,art,{left:a,top:b,scale:sz},active);
        if(!active())return;
        dest.width=w;dest.height=h;
        const ctx=dest.getContext('2d',{alpha:false});
        ctx.drawImage(g.canvas,0,0);
        area={art,left:a,top:b,right:a+w,bottom:b+h,w,h,scale:sz};
        last.current=area;
        display(area);
        dest.hidden=false;
      }catch(e){if(active())warn(e.message);}
      finally{
        if(g)release(g.canvas);
        busy=false;
        if(changed&&!gone){changed=false;refresh();}
      }
    }
    function refresh(){if(!tick)tick=requestAnimationFrame(redraw);}
    root.addEventListener('scroll',refresh,{passive:true});
    refresh();
    return ()=>{gone=true;root.removeEventListener('scroll',refresh);cancelAnimationFrame(tick);};
  },[art,scale,width,height]);
}

export function adjust(doc,i,distance,snap){
  const edge=connection(doc,i),{guess,tail,head,lengthA,lengthB}=edge;
  const offset=Math.round(distance);
  // 優先移動接縫本身。上圖已展開到邊界時，才用剩餘距離展開下圖。
  let next={tail:Math.min(lengthA-1,Math.max(0,tail-offset)),head};
  const leftover=offset+next.tail-tail;
  if(leftover)next.head=Math.min(lengthB-1,Math.max(0,head-leftover));
  if(snap&&guess?.matched&&!guess.duplicate&&Math.abs(next.head+next.tail-guess.head-guess.tail)<=snap)
    next={head:guess.head,tail:guess.tail};
  return changeJoin(doc,i,next);
}

// 依手指主要移動方向等比縮放。窄圖拖下緣、橫圖拖右緣都可以直接調尺寸。
function stretch(width,height,dx,dy){
  const scaleX=dx/Math.max(1,width),scaleY=dy/Math.max(1,height);
  return (scaleX*Math.abs(dx)+scaleY*Math.abs(dy))/Math.max(1,Math.abs(dx)+Math.abs(dy));
}
const pixels=values=>Object.fromEntries(Object.entries(values).map(([k,v])=>[k,v+'px']));
export function Handle({children,interaction,disabled,onDrop,onPick,onKeyDown,position,sizing,label,name,kind}){
  const drag=useRef(null),moved=useRef(false);
  const begin=e=>{
    if(disabled||drag.current||e.isPrimary===false||e.button!==0)return;
    moved.current=false;
    e.stopPropagation();e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current={id:e.pointerId,x:e.clientX,y:e.clientY};
    const el=e.currentTarget,id=e.pointerId;
    interaction.current=()=>end({currentTarget:el,pointerId:id},true);
    el.classList.add('dragging');
  };
  const move=e=>{
    const d=drag.current;
    if(d?.id!==e.pointerId)return;
    const dx=kind==='y'?0:e.clientX-d.x,dy=kind==='x'?0:e.clientY-d.y;
    if(sizing){
      const w=Math.max(1,position.width*(1+stretch(position.width,position.height,dx,dy)));
      e.currentTarget.style.setProperty('--stretch',w/position.width);
    }else e.currentTarget.style.translate=dx+'px '+dy+'px';
  };
  const end=(e,cancel=false)=>{
    const d=drag.current;
    if(d?.id!==e.pointerId)return;
    drag.current=null;interaction.current=null;
    const dx=e.clientX-d.x,dy=e.clientY-d.y;
    e.currentTarget.classList.remove('dragging');
    e.currentTarget.style.removeProperty('--stretch');
    e.currentTarget.style.translate='';
    moved.current=cancel||Math.hypot(dx,dy)>2;
    if(!cancel&&!disabled&&moved.current)onDrop(dx,dy);
  };
  return html`<button type="button" class=${name} disabled=${disabled} aria-label=${label} style=${pixels(position)}
    onKeyDown=${onKeyDown} onPointerDown=${begin} onPointerMove=${move} onPointerUp=${e=>end(e)}
    onLostPointerCapture=${e=>end(e,true)} onPointerCancel=${e=>end(e,true)} onClick=${e=>{if(!e.detail||!moved.current)onPick?.();}}>${children}</button>`;
}

function Guides({interaction,pan,doc,art,scale,tool,active,pick,pair,select,commit,busy,snap}){
  const at=r=>({left:(art.left+r.x)*scale,top:(art.top+r.y)*scale,width:r.w*scale,height:r.h*scale});
  if(pan)return null;
  if(tool==='seams'){
    const vertical=axisOf(doc)==='y';
    return art.joints.map(({index:i,at:k})=>{
      const style=vertical?{top:(art.top+k)*scale}:{left:(art.left+k)*scale};
      const factor=vertical?art.layers[0].full.w:art.layers[0].full.h;
      const b=doc.items[i+1],cross=vertical?(b.crop?.w||b.width):(b.crop?.h||b.height);
      const ratio=cross/(scale*factor);
      return html`<${Handle} interaction=${interaction} key=${i} name=${'ls-joint '+(vertical?'v':'h')+(pair===i?' on':'')} position=${style} kind=${vertical?'y':'x'}
        disabled=${busy} label=${'接縫 '+(i+1)} onPick=${()=>select(i)}
        onDrop=${(x,y)=>{select(i);commit(adjust(doc,i,(vertical?y:x)*ratio,snap?12*ratio:0));}}>
        <span><${Icon} n=${vertical?'arrow-up-down':'arrow-left-right'} size=${15}/>${i+1}</span>
      </${Handle}>`;
    });
  }
  if(doc.mode!=='free'||tool&&!['arrange','order'].includes(tool))return null;
  return art.layers.map(({index:i,item,full})=>{
    const pos=at(full),enabled=active===item.id,f=freeBox(item);
    const apply=patch=>{pick(item.id);commit(replace(doc,item.id,it=>({...it,free:{...f,...patch}})));};
    return html`<${Handle} interaction=${interaction} key=${item.id} name=${'ls-float'+(enabled?' on':'')} position=${pos} label=${'移動圖片 '+(i+1)}
      disabled=${busy} onPick=${()=>pick(item.id)}
      onDrop=${(dx,dy)=>apply({x:Math.round(f.x+dx/scale),y:Math.round(f.y+dy/scale)})}>
      <b>${i+1}</b>
    </${Handle}>
    ${enabled&&html`<${Handle} interaction=${interaction} name="ls-scale" sizing key=${item.id+'size'} disabled=${busy} label="調整圖片大小"
      position=${pos} onDrop=${(dx,dy)=>apply({w:Math.round(f.w*(1+stretch(pos.width,pos.height,dx,dy)))})}>
      <i><${Icon} n="arrows-out-simple" size=${17}/></i>
    </${Handle}>`}`;
  });
}

export function Preview(props){
  const {art,aim,live,warn,header,tool,layer,center}=props;
  const output=useRef();
  const {host,w,h,scale,left,top,controls,space,plane,events,pan,interaction}=useMagnifier(
    art.width,art.height,{free:art.free&&tool!=='parts',resetKey:art.free,canPan:tool==='parts'||tool==='seams'||(art.free&&tool!=='sample')});
  useLayoutEffect(()=>{
    if(!aim||!w||!h)return;
    const p=aim.at(art);
    if(!p)return;
    host.current.scrollTo({left:left+(art.left+p.x)*scale-w/2,top:top+(art.top+p.y)*scale-h/2,behavior:'instant'});
  },[aim,w,h]);
  if(center)center.current=()=>({
    x:(host.current.scrollLeft+w/2-left)/scale,
    y:(host.current.scrollTop+h/2-top)/scale
  });
  useWindow(host,output,art,scale,w,h,live,warn);
  return html`${header?.(controls)}
    <div class="ls-stage">
      <div class=${'ls-scroller'+(pan?' panning':'')} ref=${host} role="region" tabindex="0" aria-label="拼接預覽" ...${events}>
        <div class="ls-space" style=${space}>
          <div class="ls-art" style=${plane}>
            <canvas ref=${output} data-private hidden></canvas>
            ${layer?layer({scale,pan,interaction}):html`<${Guides} ...${props} scale=${scale} pan=${pan} interaction=${interaction}/>`}
          </div>
        </div>
      </div>
      ${!header&&controls}
    </div>`;
}
