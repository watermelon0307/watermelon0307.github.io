import {html,useState,useEffect,useRef,useLayoutEffect} from '../../../core/lib.mjs';
import {active as translated} from '../../../core/lang.mjs';
import {Btn,Icon,IconBtn} from '../../../core/ui.mjs';
import {paint,release} from './paint.mjs';
import {arrange,blank,box,clamp,dimensions,connection,changeJoin,freeBox,reorder,replace,MODES} from './layout.mjs';

const modes=[translated?'智能拼接':'智能','垂直','水平','自由'];
export function Modes({value,change,busy}){
  return html`<div class="ls-modes" role="group" aria-label="拼接方式">
    ${MODES.map((k,i)=>html`<button type="button" key=${k} disabled=${busy} aria-pressed=${value===k} onClick=${()=>change(k)}>
      ${i===0&&html`<${Icon} n="sparkles" size=${15}/>`}<span>${modes[i]}</span></button>`)}
  </div>`;
}

const actions=[['files','image-plus','匯入'],['order','arrow-up-down','排序'],['crop','crop','裁切'],
  ['seams','rows-2','接縫'],['privacy','eye-off','隱私'],['style','sliders-horizontal','外觀']];
// 窄螢幕的六個工具都用短標籤，和完整設定頁的名稱分開翻譯。
const short={files:'拼接匯入',order:'拼接排序',crop:'拼接裁切',privacy:'拼接隱私',style:'拼接外觀',arrange:'拼接排列'};
export function Tray({doc,tool,panel,busy}){
  return html`<div class="ls-tray" role="group" aria-label="編輯工具">
    ${actions.map(a=>{
      const [key,icon,label]=a[0]==='seams'&&doc.mode==='free'?['arrange','layout-grid','排列']:a;
      const off=busy||(!doc.items.length&&key!=='files')||key==='seams'&&doc.items.length<2;
      return html`<button type="button" key=${key} disabled=${off} aria-pressed=${tool===key} onClick=${()=>panel(key)}>
        <${Icon} n=${icon} size=${21}/><span>${translated&&short[key]||label}</span>
      </button>`;
    })}
  </div>`;
}

// 縮圖只顯示目前可見的部分，沿用匯出的遮罩，避免在排序列露出已經遮住的內容。
let work=Promise.resolve();
function Thumb({item}){
  const at=useRef();
  useEffect(()=>{
    const c=at.current;c.hidden=true;
    let active=true,started=false;
    const ok=()=>active&&c.isConnected;
    const go=()=>{
      if(started)return;
      started=true;
      work=work.then(async()=>{
        if(!ok())return;
        const a=dimensions({...blank(),items:[item]});
        const scale=144/Math.max(a.width,a.height);
        c.width=Math.max(1,Math.ceil(a.width*scale));c.height=Math.max(1,Math.ceil(a.height*scale));
        await paint(c.getContext('2d',{alpha:false}),a,{scale},ok);
        if(ok())c.hidden=false;
      }).catch(()=>{if(ok())release(c);});
    };
    const io=globalThis.IntersectionObserver?new IntersectionObserver(list=>{if(list.some(x=>x.isIntersecting))go();}):null;
    if(io)io.observe(c.parentElement);else go();
    return ()=>{active=false;io?.disconnect();release(c);};
  },[item]);
  return html`<canvas data-private ref=${at}></canvas>`;
}
export function Rail({doc,idx,apply,busy,pick,sort=false}){
  const rail=useRef(),drag=useRef();
  const {items}=doc;
  useLayoutEffect(()=>{
    const r=rail.current,el=r.querySelector('[aria-current="true"]');
    if(!el)return;
    const a=r.getBoundingClientRect(),b=el.getBoundingClientRect();
    if(b.left<a.left)r.scrollLeft-=a.left-b.left+6;
    if(b.right>a.right)r.scrollLeft+=b.right-a.right+6;
  },[idx,items]);
  function down(e,i){
    if(!sort||e.button!==0||busy||drag.current||e.isPrimary===false||items.length<2)return;
    e.preventDefault();
    const node=e.currentTarget;
    node.setPointerCapture(e.pointerId);
    drag.current={id:e.pointerId,i,node,at:i,x:e.clientX,scroll:rail.current.scrollLeft};
  }
  // 手指停在邊緣也可以繼續捲動，讓一張圖片能移到螢幕外的目的位置。
  function slide(d){
    const list=rail.current;
    if(!list||drag.current!==d||!d.node.isConnected)return;
    cancelAnimationFrame(d.tick);
    const range=list.getBoundingClientRect();
    const speed=Math.min(14,Math.max(0,Math.min(34,34-Math.min(d.pointer-range.left,range.right-d.pointer))*.44));
    const before=list.scrollLeft;
    if(speed)list.scrollLeft+=d.pointer<range.left+range.width/2?-speed:speed;
    const nodes=list.children,step=nodes[1]?.offsetLeft-nodes[0].offsetLeft;
    if(!step||!nodes[d.at])return;
    const dx=d.pointer-d.x+list.scrollLeft-d.scroll;
    d.node.style.translate=Math.max(-d.i*step,Math.min((nodes.length-1-d.i)*step,dx))+'px 0';
    d.node.classList.add('dragging');
    nodes[d.at].classList.remove('dest');
    d.at=clamp(d.i+dx/step,0,nodes.length-1);
    if(d.i!==d.at)nodes[d.at].classList.add('dest');
    if(before!==list.scrollLeft)d.tick=requestAnimationFrame(()=>slide(d));
  }
  function go(e){
    const d=drag.current;
    if(d?.id!==e.pointerId)return;
    if(Math.abs(e.clientX-d.x)<4&&!d.moved)return;
    d.moved=true;
    d.pointer=e.clientX;
    slide(d);
  }
  function end(e,abort){
    const d=drag.current;
    if(d?.id!==e.pointerId)return;
    drag.current=null;
    cancelAnimationFrame(d.tick);
    d.node.classList.remove('dragging');
    d.node.style.translate='';
    rail.current?.children[d.at]?.classList.remove('dest');
    if(!abort){
      if(d.moved&&d.i!==d.at)apply(reorder(doc,d.i,d.at),items[d.i].id);
      else pick(items[d.i].id);
    }
  }
  useLayoutEffect(()=>()=>{const d=drag.current;if(d)end({pointerId:d.id},true);},[items,sort,busy]);
  return html`<div ref=${rail} class=${'ls-rail'+(sort?' sortable':'')} role="group" aria-label="圖片順序">
    ${items.map((item,i)=>html`<button type="button" disabled=${busy} key=${item.id} aria-current=${i===idx?'true':undefined}
      aria-label=${'選取圖片 '+(i+1)} onClick=${e=>{if(!sort||!e.detail||items.length<2)pick(item.id);}}
      onKeyDown=${e=>{
        if(!sort||!e.altKey||busy||!['ArrowLeft','ArrowRight'].includes(e.key))return;
        e.preventDefault();
        const to=i+(e.key==='ArrowLeft'?-1:1);
        if(items[to])apply(reorder(doc,i,to),item.id);
      }}
      onPointerDown=${e=>down(e,i)} onPointerMove=${go} onPointerUp=${e=>end(e,false)}
      onPointerCancel=${e=>end(e,true)} onLostPointerCapture=${e=>end(e,true)}>
      <${Thumb} item=${item}/><b>${i+1}</b>
    </button>`)}
  </div>`;
}

export function Step({label,value,change,min=0,max=100000,busy}){
  const [text,edit]=useState(String(value));
  useLayoutEffect(()=>edit(String(value)),[value]);
  function done(){
    const next=text.trim()&&Number.isFinite(+text)?clamp(text,min,max):value;
    if(next!==value)change(next);
    edit(String(next));
  }
  return html`<label class="ls-step">
    <span>${label}</span>
    <input type="number" step="1" aria-label=${label} value=${text} min=${min} max=${max}
      disabled=${busy} onInput=${e=>edit(e.currentTarget.value)} onBlur=${done}
      onKeyDown=${e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur();}}}/>
  </label>`;
}

export function ArrowSet({label,i,last,prev,next,busy}){
  return html`<div class="ls-arrows">
    <${IconBtn} size="s" n="caret-left" label="上一個" disabled=${busy||i<=0} onClick=${prev}/>
    <span>${label} <b>${i+1} / ${last+1}</b></span>
    <${IconBtn} size="s" n="caret-right" label="下一個" disabled=${busy||i>=last} onClick=${next}/>
  </div>`;
}

function Seams({doc,pair,select,commit,apply,magnet,snap,busy}){
  const edge=connection(doc,pair);
  const {lengthA,lengthB,head,tail,guess,duplicate,vertical}=edge;
  const set=v=>commit(changeJoin(doc,pair,v));
  function toggle(){
    apply({...doc,chat:!doc.chat,mode:'smart'});
  }
  return html`<div class="ls-seams">
    <div class="ls-line">
      <${ArrowSet} i=${pair} last=${doc.items.length-2} label="接縫" busy=${busy}
        prev=${()=>select(pair-1)} next=${()=>select(pair+1)}/>
      <span class="ls-fill"></span>
      <button type="button" class="ls-option" disabled=${busy} aria-pressed=${doc.chat&&doc.mode==='smart'} onClick=${toggle}>聊天模式</button>
      <button type="button" class="ls-option" disabled=${busy} aria-pressed=${snap} onClick=${()=>magnet(!snap)}>吸附</button>
    </div>
    ${duplicate?html`<small>重複圖片，已略過後一張。</small>`:
      html`<div class="ls-two">
        <${Step} label=${vertical?'上圖底部':'左圖右側'} max=${lengthA-1} value=${tail} busy=${busy} change=${tail=>set({head,tail})}/>
        <${Step} label=${vertical?'下圖頂部':'右圖左側'} max=${lengthB-1} value=${head} busy=${busy} change=${head=>set({head,tail})}/>
      </div>`}
    <div class="ls-line">
      <small>${duplicate?'重複圖片':edge.manual||guess?.matched?'重疊 '+(head+tail)+' px':'未偵測到可靠的接縫'}</small>
      <span class="ls-fill"></span>
      <${Btn} size="s" disabled=${busy||!guess?.matched} onClick=${()=>set(guess)}>自動對齊</${Btn}>
      <${Btn} size="s" disabled=${busy||!(head||tail||duplicate)} onClick=${()=>set({head:0,tail:0})}>保留整張</${Btn}>
    </div>
  </div>`;
}
function Position({doc,current,commit,busy}){
  const r=freeBox(current);
  const put=key=>value=>commit(replace(doc,current.id,f=>({...f,free:{...r,[key]:value}})));
  return html`<div class="ls-three">
    <${Step} label="X" min=${-500000} max=${500000} value=${r.x} busy=${busy} change=${put('x')}/>
    <${Step} label="Y" min=${-500000} max=${500000} value=${r.y} busy=${busy} change=${put('y')}/>
    <${Step} label="寬度" min=${Math.min(16,box(current).w)} max=${Math.max(8192,box(current).w*4)}
      value=${r.w} busy=${busy} change=${put('w')}/>
  </div>
  <div class="ls-line">
    ${[['down','直排'],['row','橫排'],['grid','雙欄']].map(([key,label])=>html`<${Btn}
      size="s" disabled=${busy} onClick=${()=>commit(arrange(doc,key))}>${label}</${Btn}>`)}
  </div>`;
}
export function Controls(props){
  const {tool,doc,idx,current,busy,apply,panel}=props;
  const {items}=doc;
  const drop=()=>apply({...doc,items:items.filter(x=>x!==current)},items[idx+1]?.id||items[idx-1]?.id);
  return html`<div class="ls-drawer"><div>
    ${tool==='seams'?html`<${Seams} ...${props}/>`:html`
      <${Rail} ...${props} sort=${tool==='order'}/>
      ${tool==='arrange'?html`<${Position} ...${props}/>`:html`<div class="ls-line">
        <${IconBtn} n="arrow-left" label="往前移" disabled=${busy||idx===0} onClick=${()=>apply(reorder(doc,idx,idx-1))}/>
        <${IconBtn} n="arrow-right" label="往後移" disabled=${busy||idx===items.length-1} onClick=${()=>apply(reorder(doc,idx,idx+1))}/>
        <${Btn} size="s" disabled=${busy||items.length<2} onClick=${()=>apply({...doc,items:[...items].reverse()})}>反轉順序</${Btn}>
        ${doc.mode!=='free'&&html`<${Btn} size="s" disabled=${busy||items.length<2} onClick=${props.smartOrder}>智能排序</${Btn}>`}
        <span class="ls-fill"></span>
        <${IconBtn} n="trash" label="移除圖片" disabled=${busy} onClick=${drop}/>
      </div>`}
    `}
  </div></div>`;
}
