import {h} from '../shared/markup.mjs';
import {t} from './strings.mjs';
import {limits,position,origin} from './document.mjs';
import {icon} from './art.mjs';

const strideX=192,strideY=140,w=154,hgt=100;
const edgeX=300,edgeY=240;
const W=edgeX*2+strideX*limits.cols,H=edgeY*2+strideY*limits.rows;
function center(slot){
  const [x,y]=position(slot);
  return [edgeX+strideX*(x+.5),edgeY+strideY*(y+.5)];
}
function connector(e,slots){
  const [x,y]=center(slots.get(e.from)),[a,b]=center(slots.get(e.to));
  const dx=a-x,dy=b-y;
  const gap=Math.max(Math.abs(dx)/(w/2+5),Math.abs(dy)/(hgt/2+5));
  const u=x+dx/gap,v=y+dy/gap,r=a-dx/gap,s=b-dy/gap;
  const mx=(x+a)/2,my=(y+b)/2;
  const ratio=Math.hypot(dx,dy);
  const d=`M${u} ${v}Q${mx-14*dy/ratio} ${my+14*dx/ratio} ${r} ${s}`;
  return h`<path class="edge" marker-end="url(#tip)" d="${d}"><title>${e.label}</title></path>`;
}
export function graph(book,heads){
  const {cards,links}=book.doc;
  const slots=new Map(cards.map(c=>[c.id,c.slot]));
  const ctrl=(id,name,key)=>h`<button type="button" data-zoom="${id}" aria-label="${t(name)}" title="${t(name)}">${icon(key)}</button>`;
  return h`<section class="paper" aria-label="${t('graph')}">
    <div id="pan" tabindex="0" role="region" aria-label="${t('hint')}">
      <div id="scale"><div id="plane" style="width:${W}px;height:${H}px">
        <svg class="wires" width="${W}" height="${H}" aria-hidden="true">
          <defs><marker id="tip" viewBox="0 0 6 6" refX="5" refY="3" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L6 3 0 6Z"/></marker></defs>
          ${links.map(e=>connector(e,slots))}
        </svg>
        ${cards.map(c=>{
          const head=heads.get(c.id),ok=head.state==='ok',title=ok?head.title:t(head.state);
          const [x,y]=center(c.slot);
          return h`<div class="node tone${c.color} ${!ok?'unavailable':''}" data-node="${c.id}" style="left:${x-w/2}px;top:${y-hgt/2}px">
            <button class="face" type="button" data-act="read" data-id="${c.id}">
              <span>${icon(c.kind)}${t('p'+c.phase)}</span><bdi>${title}</bdi>
            </button>
            <button class="grip" type="button" aria-label="${t('move')} · ${title}" data-act="move" data-id="${c.id}">${icon('grip')}</button>
          </div>`;
        })}
      </div></div>
    </div>
    <div class="gtools">${ctrl('out','zoomOut','sub')}${ctrl('center','center','fit')}${ctrl('in','zoomIn','add')}</div>
  </section>`;
}
const clamp=(n,max)=>Math.max(0,Math.min(max,n));
export function mount(section,book,move,positioning={}){
  const pan=section.querySelector('#pan'),scale=section.querySelector('#scale'),plane=section.querySelector('#plane');
  const slots=new Map(book.doc.cards.map(c=>[c.id,c.slot]));
  let ratio=positioning.ratio||1,drag=null;
  function save(){
    positioning.ratio=ratio;
    positioning.x=(pan.scrollLeft+pan.clientWidth/2)/ratio;
    positioning.y=(pan.scrollTop+pan.clientHeight/2)/ratio;
  }
  function resize(to,x,y){
    ratio=Math.max(.65,Math.min(1.45,to));
    plane.style.transform='scale('+ratio+')';
    scale.style.width=Math.ceil(W*ratio)+'px';scale.style.height=Math.ceil(H*ratio)+'px';
    pan.scrollLeft=x*ratio-pan.clientWidth/2;
    pan.scrollTop=y*ratio-pan.clientHeight/2;
    save();
  }
  function fit(){
    const points=Array.from(slots.values(),center);
    const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
    const l=Math.min(...xs),t=Math.min(...ys),r=Math.max(...xs),b=Math.max(...ys);
    const zoom=Math.min(1,(pan.clientWidth-24)/(r-l+w),(pan.clientHeight-84)/(b-t+hgt));
    // At smaller sizes the type would become hard to read. If a large
    // graph cannot fit, return to the first card as a reliable landmark.
    if(zoom<.65)return resize(1,...points[0]);
    resize(zoom,(r+l)/2,(b+t)/2);
  }
  function focus(){
    if(!positioning.target&&positioning.x==null)return fit();
    const card=slots.get(positioning.target)??book.doc.cards[0]?.slot??origin;
    const [x,y]=center(card);
    const locate=!!positioning.target;
    resize(ratio,locate?x:positioning.x??x,locate?y:positioning.y??y);
    positioning.target='';
  }
  focus();
  pan.addEventListener('scroll',save,{passive:true});
  section.querySelectorAll('[data-zoom]').forEach(b=>b.onclick=()=>{
    const key=b.dataset.zoom;
    if(key==='center')fit();
    else resize(ratio+(key==='in'?.15:-.15),positioning.x,positioning.y);
  });
  pan.addEventListener('keydown',e=>{
    if(!e.shiftKey||e.altKey||e.metaKey||e.ctrlKey||e.repeat)return;
    const el=e.target.closest('[data-node]');
    const delta=({ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]})[e.key];
    if(!el||!delta)return;
    e.preventDefault();
    const id=el.dataset.node,[x,y]=position(slots.get(id));
    const col=x+delta[0],row=y+delta[1];
    if(col>=0&&col<limits.cols&&row>=0&&row<limits.rows)move(id,col+row*limits.cols);
  });
  pan.addEventListener('pointerdown',e=>{
    const grip=e.target.closest('.grip');
    if(!grip||e.button!==0||!e.isPrimary||drag)return;
    grip.setPointerCapture(e.pointerId);
    drag={id:grip.dataset.id,grip,node:grip.parentElement,pointer:e.pointerId,x:e.clientX,y:e.clientY,
      sx:pan.scrollLeft,sy:pan.scrollTop,moved:false};
  });
  pan.addEventListener('pointermove',e=>{
    if(!drag||drag.pointer!==e.pointerId)return;
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!drag.moved&&Math.hypot(dx,dy)<7)return;
    drag.moved=true;
    const box=pan.getBoundingClientRect();
    pan.scrollBy(e.clientX<box.left+23?-8:e.clientX>box.right-23?8:0,e.clientY<box.top+24?-8:e.clientY>box.bottom-24?8:0);
    const [x,y]=position(slots.get(drag.id));
    const col=clamp(x+Math.round((dx+pan.scrollLeft-drag.sx)/(ratio*strideX)),limits.cols-1);
    const row=clamp(y+Math.round((dy+pan.scrollTop-drag.sy)/(ratio*strideY)),limits.rows-1);
    drag.node.classList.add('moving');
    drag.node.style.transform=`translate(${(col-x)*strideX}px,${(row-y)*strideY}px)`;
    drag.slot=row*limits.cols+col;
  });
  function end(e){
    if(!drag||drag.pointer!==e.pointerId)return;
    const p=drag;drag=null;
    p.node.classList.remove('moving');
    p.node.style.transform='';
    if(p.moved&&e.type==='pointerup'){
      const ignore=ev=>{ev.stopImmediatePropagation();ev.preventDefault();};
      p.grip.addEventListener('click',ignore,{once:true,capture:true});
      setTimeout(()=>p.grip.removeEventListener('click',ignore,true),400);
      if(p.slot!==slots.get(p.id))move(p.id,p.slot);
    }
  }
  for(const name of ['pointerup','pointercancel','lostpointercapture'])pan.addEventListener(name,end);
}
