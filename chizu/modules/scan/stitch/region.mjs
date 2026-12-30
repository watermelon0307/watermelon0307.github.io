import {html,useRef,useState,useMemo} from '../../../core/lib.mjs';
import {useMagnifier} from './zoom.mjs';
import {Btn,Check,confirm,sheet} from '../../../core/ui.mjs';
import {usePreviewImage} from '../../../core/blobs.mjs';
import {PrintChoice} from '../../../connect/print-choice.mjs';
import {box,clamp,rect,TYPES} from './layout.mjs';
import {addMasks,removeMask,groups,revise} from './masks.mjs';
import {Step,ArrowSet} from './tools.mjs';

const style=(r,item)=>({left:r.x/item.width*100+'%',top:r.y/item.height*100+'%',width:r.w/item.width*100+'%',height:r.h/item.height*100+'%'});
const unit=(n,f)=>Math.round(n*f);
const original=f=>({x:0,y:0,w:f.width,h:f.height});
const example=f=>{
  const r=box(f);
  return rect({x:r.x+unit(r.w,.12),y:r.y+unit(r.h,.42),w:unit(r.w,.52),h:unit(r.h,.115)},f.width,f.height);
};
const projected=(r,src,f)=>{
  const sx=f.width/src.width,sy=f.height/src.height;
  return rect({x:r.x*sx,y:r.y*sy,w:r.w*sx,h:r.h*sy},f.width,f.height);
};
const names=['實色','馬賽克','模糊'];
function Selector({header,item,region,move,busy,crop,readonly=false,editing,frame}){
  const ref=usePreviewImage(item.blob),drag=useRef(null),node=useRef();
  const {host,space,plane,controls,events,pan,interaction,centerRegion}=useMagnifier(item.width,item.height,{fitOnly:true,canPan:!readonly,focus:readonly||editing?region:null});
  function point(e){
    const b=node.current.getBoundingClientRect();
    return {x:clamp((e.clientX-b.left)*item.width/b.width,0,item.width),y:clamp((e.clientY-b.top)*item.height/b.height,0,item.height)};
  }
  const enlarge=()=>centerRegion(region,8);
  if(frame)frame.current=enlarge;
  function onKey(e){
    if(busy||readonly||pan||e.metaKey||e.ctrlKey)return;
    const delta={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
    if(!delta&&e.key!=='Enter')return;
    e.preventDefault();e.stopPropagation();
    if(!delta)return enlarge();
    const [dx,dy]=delta.map(n=>n*(e.shiftKey?10:1));
    const {x,y,w,h}=region;
    move(e.altKey?rect({x,y,w:w+dx,h:h+dy},item.width,item.height):
      {...region,x:clamp(x+dx,0,item.width-w),y:clamp(y+dy,0,item.height-h)});
  }
  function begin(e){
    if(busy||e.button!==0||drag.current||readonly||pan||e.isPrimary===false)return;
    e.preventDefault();
    let mode=e.target.dataset.edge||'draw';
    const b=node.current.getBoundingClientRect();
    if(mode!=='draw'&&mode!=='move'){
      // 小框的觸控熱區重疊時選最近的角，框中央始終保留移動區域。
      const a=e.target.parentElement.getBoundingClientRect();
      const x=e.clientX-a.left-a.width/2,y=e.clientY-a.top-a.height/2;
      mode=Math.abs(x)<Math.min(8,a.width*.24)||Math.abs(y)<Math.min(8,a.height*.24)
        ?'move':(y<0?'t':'b')+(x<0?'l':'r');
    }
    node.current.setPointerCapture(e.pointerId);
    drag.current={id:e.pointerId,ref:point(e),mode,region,cx:e.clientX,cy:e.clientY,kx:item.width/b.width,ky:item.height/b.height};
    interaction.current=()=>{move(region);drag.current=null;interaction.current=null;};
  }
  function update(e){
    const d=drag.current;
    if(!d||d.id!==e.pointerId)return;
    const a=d.ref,r=d.region,kind=d.mode;
    const dx=Math.round((e.clientX-d.cx)*d.kx),dy=Math.round((e.clientY-d.cy)*d.ky);
    if(kind==='move'){
      move({...r,x:clamp(r.x+dx,0,item.width-r.w),y:clamp(r.y+dy,0,item.height-r.h)});
      return;
    }
    // 以按下時的角和手指位移計算，輕點或按在熱區外緣不會讓選框跳動。
    const left=kind.includes('l'),top=kind.includes('t');
    const x=kind==='draw'?a.x:left?r.x+r.w:r.x;
    const y=kind==='draw'?a.y:top?r.y+r.h:r.y;
    const b=kind==='draw'?point(e):{
      x:clamp((left?r.x:r.x+r.w)+dx,0,item.width),
      y:clamp((top?r.y:r.y+r.h)+dy,0,item.height)
    };
    if(x!==b.x&&y!==b.y)move({x:Math.min(x,b.x),y:Math.min(y,b.y),w:Math.abs(x-b.x),h:Math.abs(y-b.y)});
  }
  function done(e,cancel){
    if(e.pointerId!==drag.current?.id)return;
    if(cancel)move(drag.current.region);else update(e);
    drag.current=null;interaction.current=null;
  }
  return html`${header?.(controls,region)}
    <div class="ls-stage ls-choose">
    <div class=${'ls-scroll-photo'+(pan||readonly?' panning':'')} ref=${host} ...${events}>
      <div class="ls-space" style=${space}>
      <div class="ls-region" ref=${node} style=${plane}
        onPointerDown=${begin} onPointerMove=${update} onPointerUp=${e=>done(e,false)}
        onPointerCancel=${e=>done(e,true)} onLostPointerCapture=${e=>done(e,true)}>
        <img ref=${ref} data-private draggable="false" alt="圖片預覽"/>
        ${item.masks.map(m=>m!==editing&&html`<i class="ls-covered" style=${style(m,item)}></i>`)}
        <div class=${crop?'ls-box cut':'ls-box'} data-edge="move" style=${style(region,item)}
          tabIndex=${readonly||pan||busy?undefined:0} role="group" aria-label="選取範圍"
          onKeyDown=${onKey} onDblClick=${!readonly&&!pan&&!busy?enlarge:null}>
          ${!readonly&&['tl','tr','bl','br'].map(k=>html`<i data-edge=${k}></i>`)}
        </div>
      </div>
      </div>
    </div>
    ${!header&&controls}
  </div>`;
}

function Review({doc,detected,type,close}){
  const {candidates,missed}=detected;
  const [i,select]=useState(0),[chosen,mark]=useState([]);
  const r=candidates[i],item=doc.items[r.index],active=chosen.includes(i);
  const apply=()=>close(addMasks(doc,chosen.map(k=>candidates[k]),type));
  return html`<div class="ls-form">
    <div class="ls-sample"><${Selector} readonly item=${item} region=${r} key=${i}/></div>
    <div class="ls-line">
      <${ArrowSet} label="候選" i=${i} last=${candidates.length-1} prev=${()=>select(i-1)} next=${()=>select(i+1)}/>
      <${Btn} size="s" onClick=${()=>mark(chosen.length===candidates.length?[]:candidates.map((_,j)=>j))}>
        ${chosen.length===candidates.length?'取消全選':'全選'}
      </${Btn}>
    </div>
    <div class="ls-line">
      <${Check} label="加入遮罩" on=${active} onChange=${yes=>mark(yes?[...chosen,i]:chosen.filter(x=>x!==i))}/>
      <span>加入遮罩</span><span>第 ${r.index+1} 張</span><b>${r.kind}</b>
    </div>
    <small>${missed?'部分圖片無法讀取，請手動檢查。':'辨識可能有遺漏，請逐張核對。'}</small>
    <${Btn} kind="primary" disabled=${!chosen.length} onClick=${apply}>套用遮罩 · ${chosen.length}</${Btn}>
  </div>`;
}

export function Region({header,doc,current,idx,tool,pick,apply,commit,busy,panel,run}){
  const frame=useRef(null);
  const crop=tool==='crop',items=doc.items;
  const list=useMemo(()=>crop?[]:groups(doc),[crop,doc]);
  const [selected,select]=useState(null),entry=selected==null?null:list[selected];
  const f=entry?items[entry.index]:current;
  const [r,move]=useState(()=>crop?box(f):example(f)),[type,set]=useState('solid'),[all,batch]=useState(false);
  const change=(key,value)=>move(rect({...r,[key]:value},f.width,f.height));
  function edit(i){
    const a=list[i];
    select(a?i:null);
    move(a?rect(a.mask,items[a.index].width,items[a.index].height):example(current));
    set(a?a.mask.type:'solid');
    batch(false);
  }
  const changed=entry&&(type!==entry.mask.type||['x','y','w','h'].some(k=>entry.mask[k]!==r[k]));
  async function browse(i){
    if(changed&&!await confirm({title:'放棄遮罩調整？',text:'更新遮罩後才能保留這次修改。',ok:'放棄',danger:true}))return;
    edit(i);
  }
  async function erase(){
    if(entry.parts>1&&!await confirm({title:'移除整組遮罩？',text:'重疊圖片上的關聯遮罩也會移除。',ok:'移除',danger:true}))return;
    commit(removeMask(doc,f,entry.mask));
    edit(null);
  }
  async function done(){
    if(entry){
      commit(revise(doc,entry,r,type),f.id);
      panel(tool);return;
    }
    if(all&&!await confirm({title:crop?'裁切全部圖片？':'遮蔽全部圖片？',text:'同一相對位置會套用到每張圖片。',ok:'套用'}))return;
    const area=it=>it===f?r:all?projected(r,f,it):null;
    const next=crop?{...doc,items:items.map(it=>area(it)?{...it,crop:area(it)}:it)}:
      addMasks(doc,items.flatMap((it,index)=>area(it)?[{...area(it),index}]:[]),type);
    if(crop)await apply(next);else commit(next);
    panel(tool);
  }
  function detectAll(copies=false){
    run(copies?'比對圖案':'檢查圖片',async(live,signal,progress)=>{
      const detected=copies
        ?await (await import('./find.mjs')).findCopies(doc,idx,r,live,progress)
        :await (await import('./private.mjs')).detect(items,live,progress);
      if(!live())return;
      const review=sheet(({close})=>{
        if(!live()){queueMicrotask(()=>close());return null;}
        return html`<${Review} doc=${doc} detected=${detected} type=${type} close=${close}/>`;
      },{title:'核對遮罩',icon:'shield-check',size:'m',privateArea:'know'});
      const stop=()=>review.close();
      signal.addEventListener('abort',stop,{once:true});
      try{
        const next=await review.done;
        if(next&&live()){commit(next);panel(tool);}
      }finally{signal.removeEventListener('abort',stop);}
    });
  }
  const changeMask=()=>commit(removeMask(doc,f));
  const first=list.findIndex(e=>e.index===idx||e.mask.link&&current.masks.some(m=>m.link===e.mask.link));
  return html`<${Selector} header=${header} key=${selected??'add'} frame=${frame} editing=${entry?.mask} item=${f} region=${r} move=${move} busy=${busy} crop=${crop}/>
    <div class="ls-drawer" key=${selected??'add'}><div>
      ${entry?html`<div class="ls-line">
        <${ArrowSet} label="遮罩" i=${selected} last=${list.length-1} busy=${busy}
          prev=${()=>browse(selected-1)} next=${()=>browse(selected+1)}/>
        <span class="ls-fill"></span>
        <${Btn} size="s" disabled=${busy} onClick=${()=>edit(null)}>取消</${Btn}>
        <${Btn} size="s" disabled=${busy} kind="primary" onClick=${done}>更新遮罩</${Btn}>
      </div>`:html`<div class="ls-line">
        <${ArrowSet} label="圖片" i=${idx} last=${items.length-1} busy=${busy} prev=${()=>pick(items[idx-1].id)} next=${()=>pick(items[idx+1].id)}/>
        <span class="ls-fill"></span>
        ${crop?html`<${Btn} size="s" disabled=${busy} onClick=${()=>move(original(f))}>全圖</${Btn}>`:
          html`<${Btn} size="s" disabled=${busy||!f.masks.length} onClick=${changeMask}>移除上一個</${Btn}>`}
        <${Btn} kind="primary" disabled=${busy} size="s" onClick=${done}>套用</${Btn}>
      </div>`}
      ${!crop&&html`<div class="ls-line">
        ${TYPES.map((v,i)=>html`<button type="button" class="ls-option" disabled=${busy} aria-pressed=${type===v} onClick=${()=>set(v)}>${names[i]}</button>`)}
        ${!entry&&html`<${PrintChoice} locations disabled=${busy} unsupported=${globalThis.FaceDetector?html`<${Btn} size="s" disabled=${busy} onClick=${()=>detectAll()}>批次偵測</${Btn}>`:null}>
          <${Btn} size="s" disabled=${busy} onClick=${()=>detectAll()}>批次偵測</${Btn}>
        </${PrintChoice}>`}
      </div>
      <div class="ls-line">
        ${entry?html`
          <small>第 ${entry.index+1} 張</small>${entry.parts>1&&html`<small>連動 ${entry.parts} 處</small>`}
          <span class="ls-fill"></span>
          <${Btn} size="s" onClick=${erase} disabled=${busy}>移除遮罩</${Btn}>
        `:html`
          <${Btn} size="s" icon="scan" onClick=${()=>detectAll(true)} disabled=${busy}>找相同圖案</${Btn}>
          ${!!list.length&&html`<${Btn} size="s" onClick=${()=>edit(Math.max(0,first))} disabled=${busy}>調整遮罩 · ${list.length}</${Btn}>`}
        `}
      </div>
      ${type!=='solid'&&html`<small>敏感文字建議使用實色。</small>`}`}
      <div class="ls-line">
        <details class="ls-fine"><summary>微調範圍</summary>
          <div class="ls-two">
            ${[['x','X',0,f.width-r.w],['y','Y',0,f.height-r.h],['w','寬度',1,f.width-r.x],['h','高度',1,f.height-r.y]].map(
              ([k,name,min,max])=>html`<${Step} label=${name} value=${r[k]} min=${min} max=${max} change=${v=>change(k,v)} busy=${busy}/>`)}
          </div>
          <${Btn} size="s" disabled=${busy} onClick=${()=>frame.current?.()}>聚焦選區</${Btn}>
        </details>
        ${!entry&&items.length>1&&html`<div class="ls-line">
          <${Check} on=${all} label="套用全部圖片" disabled=${busy} onChange=${batch}/><small>套用全部圖片</small>
        </div>`}
      </div>
    </div></div>`;
}
