import {html,useState,useRef,useLayoutEffect} from '../../core/lib.mjs';
import {me} from '../../core/account.mjs';
import {usePreviewImage} from '../../core/blobs.mjs';
import {Btn,IconBtn,sheet,loadCSS} from '../../core/ui.mjs';
import {rectangle,validRect,pixels} from './model.mjs';
import {changeImage} from './image.mjs';

export const style=()=>loadCSS(new URL('./style.css',import.meta.url).href);
export function Photo({page,alt='圖片預覽',onLoad}){
  const ref=usePreviewImage(page.blob);
  return html`<img ref=${ref} draggable="false" alt=${alt} onLoad=${onLoad}/>`;
}
const crop={left:10,top:10,right:90,bottom:90};
const hide={left:15,top:40,right:85,bottom:55};
const values=r=>({left:r.left+'%',top:r.top+'%',width:(r.right-r.left)+'%',height:(r.bottom-r.top)+'%'});
const lens={crop:'裁切圖片',hide:'遮住敏感資料',zoom:'檢視圖片'};

function Adjust({r,change,busy}){
  const params=[['left','左邊',0,r.right-.1],['right','右邊',r.left+.1,100],
    ['top','上緣',0,r.bottom-.1],['bottom','下緣',r.top+.1,100]];
  const tenth=n=>Math.round(n*10);
  return html`<div class="im-ranges">
    ${params.map(([key,label,a,b])=>html`<label key=${key}><span>${label}</span>
      <input type="range" min=${tenth(a)} max=${tenth(b)} step="1" value=${tenth(r[key])}
        disabled=${busy} aria-label=${label} aria-valuetext=${r[key]+'%'}
        onInput=${e=>change({...r,[key]:Number(e.currentTarget.value)/10})}/>
      <output>${r[key]}%</output></label>`)}
  </div>`;
}

function Region({page,kind,live,close,willClear}){
  const mask=kind==='hide',zoom=kind==='zoom';
  const [prior,save]=useState([]),[rect,move]=useState(mask?hide:crop);
  const [busy,set]=useState(false),[ready,loaded]=useState(false),[error,warn]=useState('');
  const [size,scale]=useState(1),drag=useRef(null),mounted=useRef(true);
  useLayoutEffect(()=>()=>{mounted.current=false;},[]);
  const point=e=>{
    const b=e.currentTarget.getBoundingClientRect();
    return {x:(e.clientX-b.left)*100/b.width,y:(e.clientY-b.top)*100/b.height};
  };
  function begin(e){
    if(e.button!==0||!ready||busy||drag.current)return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current={...point(e),id:e.pointerId,original:rect};
  }
  function update(e){
    const a=drag.current;
    if(!a||a.id!==e.pointerId)return;
    const next=rectangle(a,point(e));
    if(validRect(next))move(next);
  }
  function cancel(e){
    if(drag.current?.id!==e.pointerId)return;
    move(drag.current.original);drag.current=null;
  }
  function end(e){
    if(drag.current?.id!==e.pointerId)return;
    update(e);drag.current=null;
  }
  const done=async()=>{
    if(!live()||!ready||busy||drag.current)return;
    set(true);warn('');
    try{
      const changed=await changeImage(page,kind,[...prior,rect]);
      if(live()&&mounted.current)close(changed);
    }catch(e){if(mounted.current)warn(e.message);}
    finally{if(mounted.current)set(false);}
  };
  if(zoom)return html`<div class="im-form">
    <div class="im-zoom" tabindex="0" role="region" aria-label="放大的圖片">
      <div style=${{width:100*size+'%'}}><${Photo} page=${page}/></div>
    </div>
    <div class="im-line"><${IconBtn} n="minus" label="縮小" disabled=${size<=1} onClick=${()=>scale(size-.5)}/>
      <output>${Math.round(size*100)}%</output>
      <${IconBtn} n="plus" label="放大" disabled=${size>=4} onClick=${()=>scale(size+.5)}/>
      <${Btn} onClick=${()=>close()}>完成</${Btn}>
    </div></div>`;
  let desc;
  try{
    const {width,height}=pixels(rect,page.width,page.height,mask);
    desc=width+' × '+height+' px';
  }catch{desc='選取範圍太小';}
  return html`<div class="im-form">
    <small>${mask?'拖曳或調整滑桿。套用後黑框無法移除。':'拖曳或調整滑桿，保留亮框內的範圍。'}</small>
    <div class="im-board">
      <div class="im-bounds" onPointerDown=${begin} onPointerMove=${update} onPointerUp=${end}
        onPointerCancel=${cancel} onLostPointerCapture=${cancel}>
        <${Photo} page=${page} onLoad=${()=>loaded(true)}/>
        ${prior.map((r,i)=>html`<i class="im-hide" key=${i} style=${values(r)}></i>`)}
        <i class=${mask?'im-hide last':'im-cut'} style=${values(rect)}></i>
      </div>
    </div>
    <div class="im-line">
      ${mask&&html`<${Btn} size="s" icon="plus" disabled=${busy||prior.length>=31} onClick=${()=>{save([...prior,rect]);move(hide);}}>新增黑框</${Btn}>
        <${IconBtn} n="arrow-counter-clockwise" label="撤銷新增黑框" disabled=${busy||!prior.length}
          onClick=${()=>{move(prior[prior.length-1]);save(prior.slice(0,-1));}}/>`}
      <small>${mask&&html`<span>黑框 ${prior.length+1} · </span>`}${desc}</small>
    </div>
    <${Adjust} r=${rect} change=${move} busy=${busy}/>
    <div class="im-submit">
      ${willClear&&html`<small>套用後會清除本頁文字及相關辨識結果。</small>`}
      ${error&&html`<p role="alert">${error}</p>`}
      <div class="im-line im-end">
        <${Btn} kind="ghost" onClick=${()=>close()}>取消</${Btn}>
        <${Btn} kind="primary" icon="check" disabled=${!ready||busy} onClick=${done}>${mask?'套用遮蔽':'套用裁切'}</${Btn}>
      </div>
    </div>
  </div>`;
}

export async function edit(page,kind,active,willClear=false){
  const owner=me.peek().id;
  await style();
  if(!active()||owner!==me.peek().id)return;
  return sheet(({close})=>{
    const live=()=>active()&&owner===me.peek().id;
    if(owner!==me.value.id||!live()){queueMicrotask(()=>close());return null;}
    return html`<${Region} page=${page} kind=${kind} live=${live} close=${close} willClear=${willClear}/>`;
  },{title:lens[kind],icon:kind==='hide'?'eye-off':kind==='crop'?'crop':'arrows-out-simple',size:'m',cls:'is-scan-edit'}).done;
}
