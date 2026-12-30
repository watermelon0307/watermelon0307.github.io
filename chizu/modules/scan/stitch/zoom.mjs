import {html,useState,useRef,useLayoutEffect} from '../../../core/lib.mjs';
import {IconBtn} from '../../../core/ui.mjs';

// 容器的左上角是捲動原點。雙指縮放、觸控板捏合和縮放鈕共用同一個圖片座標錨點。
export function useMagnifier(width,height,{fitOnly=false,free=false,canPan=false,resetKey,focus}={}){
  const host=useRef(),target=useRef(),geometry=useRef(),interaction=useRef();
  const [zoom,setZoom]=useState(0),[size,resize]=useState({w:0,h:0}),[hand,toggle]=useState(false);
  const pan=hand&&canPan;
  const {w,h}=size;
  const fitX=Math.max(1,w-36)/width,fitY=Math.max(1,h-36)/height;
  // WebKit 的可捲動範圍有限，特別長的圖不要建立超出瀏覽器邊界的圖層。
  const maximum=Math.min(fitOnly?Math.max(8,fitX*8):Math.max(4,Math.min(8,fitX)),8000000/Math.max(width,height));
  const fit=Math.min(fitX,fitY,maximum);
  const longer=height>width?Math.min(fitX,Math.max(250,h*.72)/width):Math.min(fitY,Math.max(250,w*.55)/height);
  const auto=free||fitOnly?fit:Math.min(Math.max(longer,fit),2,maximum);
  const lower=fitOnly?fit:Math.min(fit,.25),limit=Math.max(lower,maximum);
  const scale=zoom===-1?fit:zoom===0?auto:Math.max(lower,Math.min(limit,zoom));
  const left=Math.max(18,(w-width*scale)/2),top=Math.max(18,(h-height*scale)/2);
  const label=scale<.001?Number((scale*100).toPrecision(2))+'%':Math.round(scale*1000)/10+'%';
  geometry.current={scale,left,top,lower,limit};
  const point=(x,y)=>{
    const a=geometry.current,r=host.current,b=r.getBoundingClientRect();
    return {x:(x-b.left+r.scrollLeft-a.left)/a.scale,y:(y-b.top+r.scrollTop-a.top)/a.scale};
  };
  const to=(value,p,x,y)=>{
    const a=geometry.current,n=Math.max(a.lower,Math.min(a.limit,value));
    const r=host.current.getBoundingClientRect(),cx=x??r.left+r.width/2,cy=y??r.top+r.height/2;
    const goal={...(p||point(cx,cy)),cx:cx-r.left,cy:cy-r.top};
    if(n===a.scale){
      if(p)host.current.scrollTo({left:a.left+goal.x*n-goal.cx,top:a.top+goal.y*n-goal.cy,behavior:'instant'});
      return;
    }
    target.current=goal;
    setZoom(n);
  };
  useLayoutEffect(()=>{
    const root=host.current;
    let touch=null;
    const measure=()=>resize({w:root.clientWidth,h:root.clientHeight});
    measure();
    const ro=new ResizeObserver(measure);
    ro.observe(root);
    function pinch(e){
      if(e.touches.length!==2){touch=null;return;}
      if(e.cancelable)e.preventDefault();
      const [a,b]=e.touches,x=(a.clientX+b.clientX)/2,y=(a.clientY+b.clientY)/2;
      const distance=Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
      if(!touch){
        interaction.current?.();
        touch={p:point(x,y),start:Math.max(1,distance),scale:geometry.current.scale};
      }else to(touch.scale*distance/touch.start,touch.p,x,y);
    }
    function wheel(e){
      if(!e.ctrlKey&&!e.metaKey)return;
      e.preventDefault();to(geometry.current.scale*Math.exp(-e.deltaY*.009),null,e.clientX,e.clientY);
    }
    const events={touchstart:pinch,touchmove:pinch,touchend:pinch,touchcancel:pinch,wheel};
    for(const [event,fn] of Object.entries(events))root.addEventListener(event,fn,{passive:false});
    return ()=>{ro.disconnect();for(const [event,fn] of Object.entries(events))root.removeEventListener(event,fn);};
  },[]);
  useLayoutEffect(()=>{
    setZoom(0);toggle(false);target.current=null;
  },[resetKey]);
  useLayoutEffect(()=>{
    const r=target.current;
    if(!r||!w||!h)return;
    target.current=null;
    host.current.scrollTo({left:left+r.x*scale-r.cx,top:top+r.y*scale-r.cy,behavior:'instant'});
  },[scale,w,h,left,top]);
  // 核對候選或調整舊遮罩時，先移到該區域；之後任由使用者平移、縮放。
  const centerRegion=(r,cap=3)=>{
    const factor=Math.min(cap,Math.max(1,w-28)*.68/r.w,Math.max(1,h-48)*.62/r.h);
    to(Math.max(fit,factor),{x:r.x+r.w/2,y:r.y+r.h/2});
  };
  const initial=useRef(focus);
  useLayoutEffect(()=>{
    const r=initial.current;
    if(!w||!h||!r)return;
    initial.current=null;
    centerRegion(r);
  },[w,h]);
  const grab=useRef();
  const onPointerDown=e=>{
    if(!pan||e.button!==0||e.pointerType==='touch')return;
    const r=host.current;
    e.preventDefault();r.setPointerCapture(e.pointerId);
    grab.current={id:e.pointerId,x:r.scrollLeft+e.clientX,y:r.scrollTop+e.clientY};
  };
  const onPointerMove=e=>{
    const a=grab.current;
    if(pan&&a?.id===e.pointerId)host.current.scrollTo({left:a.x-e.clientX,top:a.y-e.clientY,behavior:'instant'});
  };
  const events={onPointerDown,onPointerMove,onLostPointerCapture:()=>{grab.current=null;}};
  const space={width:width*scale+2*left+'px',height:height*scale+2*top+'px'};
  const plane={left:left+'px',top:top+'px',width:width*scale+'px',height:height*scale+'px'};
  const controls=html`<div class="ls-zoom">
    ${canPan&&html`<${IconBtn} n="hand-palm" size="s" label="平移畫面" on=${pan} onClick=${()=>toggle(!hand)}/>`}
    <${IconBtn} n="minus" label="縮小" size="s" disabled=${scale<=lower} onClick=${()=>to(scale/1.4)}/>
    <button type="button" aria-label="符合視窗" onClick=${()=>{
      target.current=null;
      if(scale===fit&&auto===fit)to(Math.max(1,fit*2));else setZoom(scale===fit?0:-1);
    }}>${label}</button>
    <${IconBtn} n="plus" label="放大" size="s" disabled=${scale>=limit} onClick=${()=>to(scale*1.4)}/>
  </div>`;
  return {host,scale,w,h,left,top,pan,events,space,plane,interaction,controls,centerRegion};
}
