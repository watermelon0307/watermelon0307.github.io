import {html,useRef,useState} from '../../../core/lib.mjs';
import {useMagnifier} from './zoom.mjs';
import {Btn,Check,confirm,sheet} from '../../../core/ui.mjs';
import {usePreviewImage} from '../../../core/blobs.mjs';
import {PrintChoice} from '../../../connect/print-choice.mjs';
import {box,clamp,rect,TYPES} from './layout.mjs';
import {addMasks,removeMask} from './masks.mjs';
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
function Selector({header,item,region,move,busy,crop,readonly=false}){
  const ref=usePreviewImage(item.blob),drag=useRef(null),node=useRef();
  const {host,space,plane,controls,events,pan,interaction}=useMagnifier(item.width,item.height,{fitOnly:true,canPan:!readonly});
  function point(e){
    const b=node.current.getBoundingClientRect();
    return {x:clamp((e.clientX-b.left)*item.width/b.width,0,item.width),y:clamp((e.clientY-b.top)*item.height/b.height,0,item.height)};
  }
  function begin(e){
    if(busy||e.button!==0||drag.current||readonly||pan||e.isPrimary===false)return;
    e.preventDefault();
    const mode=e.target.dataset.edge||'draw';
    node.current.setPointerCapture(e.pointerId);
    drag.current={id:e.pointerId,ref:point(e),mode,region};
    interaction.current=()=>{move(region);drag.current=null;interaction.current=null;};
  }
  function update(e){
    const d=drag.current;
    if(!d||d.id!==e.pointerId)return;
    const a=d.ref,r=d.region,b=point(e),kind=d.mode;
    if(kind==='move'){
      move({...r,x:clamp(r.x+b.x-a.x,0,item.width-r.w),y:clamp(r.y+b.y-a.y,0,item.height-r.h)});
      return;
    }
    const x=kind==='draw'?a.x:kind.includes('l')?r.x+r.w:r.x;
    const y=kind==='draw'?a.y:kind.includes('t')?r.y+r.h:r.y;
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
        ${item.masks.map(m=>html`<i class="ls-covered" style=${style(m,item)}></i>`)}
        <div class=${crop?'ls-box cut':'ls-box'} data-edge="move" style=${style(region,item)}>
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
    <div class="ls-sample"><${Selector} readonly item=${item} region=${r} key=${item.id}/></div>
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
  const crop=tool==='crop',f=current,items=doc.items;
  const [r,move]=useState(()=>crop?box(f):example(f)),[type,set]=useState('solid'),[all,batch]=useState(false);
  const change=(key,value)=>move(rect({...r,[key]:value},f.width,f.height));
  async function done(){
    if(all&&!await confirm({title:crop?'裁切全部圖片？':'遮蔽全部圖片？',text:'同一相對位置會套用到每張圖片。',ok:'套用'}))return;
    const area=it=>it===f?r:all?projected(r,f,it):null;
    const next=crop?{...doc,items:items.map(it=>area(it)?{...it,crop:area(it)}:it)}:
      addMasks(doc,items.flatMap((it,index)=>area(it)?[{...area(it),index}]:[]),type);
    if(crop)await apply(next);else commit(next);
    panel(tool);
  }
  function detectAll(){
    run('檢查圖片',async(live,signal,progress)=>{
      const {detect}=await import('./private.mjs');
      const detected=await detect(items,live,progress);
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
  return html`<${Selector} header=${header} item=${f} region=${r} move=${move} busy=${busy} crop=${crop}/>
    <div class="ls-drawer"><div>
      <div class="ls-line">
        <${ArrowSet} label="圖片" i=${idx} last=${items.length-1} busy=${busy} prev=${()=>pick(items[idx-1].id)} next=${()=>pick(items[idx+1].id)}/>
        <span class="ls-fill"></span>
        ${crop?html`<${Btn} size="s" disabled=${busy} onClick=${()=>move(original(f))}>全圖</${Btn}>`:
          html`<${Btn} size="s" disabled=${busy||!f.masks.length} onClick=${changeMask}>移除上一個</${Btn}>`}
        <${Btn} kind="primary" disabled=${busy} size="s" onClick=${done}>套用</${Btn}>
      </div>
      ${!crop&&html`<div class="ls-line">
        ${TYPES.map((v,i)=>html`<button type="button" class="ls-option" disabled=${busy} aria-pressed=${type===v} onClick=${()=>set(v)}>${names[i]}</button>`)}
        <${PrintChoice} locations disabled=${busy} unsupported=${globalThis.FaceDetector?html`<${Btn} size="s" disabled=${busy} onClick=${detectAll}>批次偵測</${Btn}>`:null}>
          <${Btn} size="s" disabled=${busy} onClick=${detectAll}>批次偵測</${Btn}>
        </${PrintChoice}>
      </div>
      ${type!=='solid'&&html`<small>敏感文字建議使用實色。</small>`}`}
      <div class="ls-line">
        <details class="ls-fine"><summary>微調範圍</summary>
          <div class="ls-two">
            ${[['x','X',0,f.width-r.w],['y','Y',0,f.height-r.h],['w','寬度',1,f.width-r.x],['h','高度',1,f.height-r.y]].map(
              ([k,name,min,max])=>html`<${Step} label=${name} value=${r[k]} min=${min} max=${max} change=${v=>change(k,v)} busy=${busy}/>`)}
          </div>
        </details>
        ${items.length>1&&html`<div class="ls-line">
          <${Check} on=${all} label="套用全部圖片" disabled=${busy} onChange=${batch}/><small>套用全部圖片</small>
        </div>`}
      </div>
    </div></div>`;
}
