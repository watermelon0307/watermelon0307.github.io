import {html,useRef,useState,useLayoutEffect} from '../../../core/lib.mjs';
import {Btn,IconBtn,inField,sheet} from '../../../core/ui.mjs';
import {ArrowSet,Step} from './tools.mjs';
import {Preview,Handle} from './viewport.mjs';
import {guard} from './analyse.mjs';
import {SIDE,gridFor,moved,range,added,removed,count} from './partitions.mjs';
import {slices,snapToSpace} from './breaks.mjs';

const pick=(grid,axis,index)=>({grid,axis,index:Math.max(0,Math.min(grid[axis].length-2,index))});

function Editor({art,out,initial,live,close}){
  const first=initial.y.length>2||initial.x.length===2&&out.height>=out.width?'y':'x';
  const [state,set]=useState(()=>pick(initial,first,1));
  const [busy,wait]=useState(false),[error,warn]=useState('');
  const {grid,axis,index}=state,vertical=axis==='y',line=grid[axis];
  const value=line[index],bound=range(grid,axis,index);
  const history=useRef({past:[],future:[]}),center=useRef(),alive=useRef(true);
  const {past,future}=history.current;
  useLayoutEffect(()=>()=>{alive.current=false;},[]);
  const active=()=>alive.current&&live();
  function focus({axis,grid,index}){
    return {at:()=>{
      if(!index)return null;
      const at=grid[axis][index]/out.scale;
      return {x:(axis==='x'?at:art.width/2)-art.left,y:(axis==='y'?at:art.height/2)-art.top};
    }};
  }
  const [aim,seek]=useState(()=>focus(state));
  function go(next,centered=true){
    if(!active())return;
    set(next);warn('');
    if(centered)seek(focus(next));
  }
  function commit(next,centered=true){
    if(!active())return;
    if(next.grid!==grid){
      past.push(state);future.length=0;
    }
    go(next,centered);
  }
  function undo(forward){
    const from=forward?future:past,to=forward?past:future;
    if(!from.length||busy)return;
    to.push(state);
    go(from.pop());
  }
  function hotkey(e){
    if(busy||e.defaultPrevented||e.isComposing||e.altKey||inField(e.target))return;
    if(!(e.ctrlKey||e.metaKey)||!/^[zy]$/i.test(e.key))return;
    e.preventDefault();e.stopPropagation();
    undo(e.shiftKey||e.key.toLowerCase()==='y');
  }
  function add(){
    const point=center.current?.();
    try{
      const next=added(grid,axis,point?.[axis]*out.scale);
      commit(pick(next.grid,axis,next.index));
    }catch(e){warn(e.message);}
  }
  function remove(){
    try{commit(pick(removed(grid,axis,index),axis,index));}
    catch(e){warn(e.message);}
  }
  function shift(n){commit(pick(moved(grid,axis,index,n),axis,index));}
  async function align(){
    if(busy||!bound)return;
    wait(true);
    try{
      const at=await snapToSpace(art,out,value,bound.min,bound.max,active,axis);
      if(active())shift(at);
    }catch(e){if(active())warn(e.message);}
    finally{if(active())wait(false);}
  }
  function layer({scale,pan,interaction}){
    const k=scale/out.scale;
    return ['y','x'].map(a=>grid[a].slice(1,-1).map((at,j)=>{
      const y=a==='y',i=j+1,on=a===axis&&i===index;
      const position=y?{top:at*k}:{left:at*k};
      if(a!==axis||pan)return html`<i key=${a+i} class=${'ls-guide '+(y?'v':'h')}
        style=${y?{top:at*k+'px'}:{left:at*k+'px'}}></i>`;
      // 切點太密時只讓選中、拖曳或鍵盤聚焦的一條顯示數字，保留其他切點的操作。
      const lines=grid[a];
      const gap=Math.min(i>1?at-lines[i-1]:Infinity,i<lines.length-2?lines[i+1]-at:Infinity);
      const tight=!on&&(gap*k<40||(y?art.width:art.height)*scale<64);
      const select=()=>go(pick(grid,a,i));
      const nudge=e=>{
        if(busy||e.ctrlKey||e.metaKey||e.altKey)return;
        const keys=y?['ArrowUp','ArrowDown']:['ArrowLeft','ArrowRight'];
        if(!keys.includes(e.key))return;
        e.preventDefault();e.stopPropagation();
        const delta=(e.key===keys[0]?-1:1)*(e.shiftKey?10:1);
        commit(pick(moved(grid,a,i,at+delta),a,i));
      };
      return html`<${Handle} key=${a+i} kind=${a} position=${position} interaction=${interaction}
        label=${(y?'上下分界 ':'左右分界 ')+i} disabled=${busy}
        name=${'ls-joint '+(y?'v':'h')+(on?' on':tight?' tight':'')}
        onKeyDown=${nudge} onPick=${select} onDrop=${(dx,dy)=>commit(pick(moved(grid,a,i,at+(y?dy:dx)/k),a,i),false)}>
        <span>${i}</span>
      </${Handle}>`;
    }));
  }
  const header=controls=>html`<div class="ls-line ls-info ls-divide-nav">
    ${controls}<span class="ls-fill"></span>
    <${IconBtn} size="s" n="undo-2" label="復原" disabled=${busy||!past.length} onClick=${()=>undo(false)}/>
    <${IconBtn} size="s" n="redo-2" label="重做" disabled=${busy||!future.length} onClick=${()=>undo(true)}/>
  </div>`;
  return html`<div class="ls-form ls-divide" onKeyDown=${hotkey}>
    <${Preview} art=${art} live=${active} warn=${warn} aim=${aim} center=${center}
      header=${header} tool="parts" layer=${layer}/>
    <div class="ls-divide-keys">
      <div class="ls-line">
        ${['y','x'].map(a=>html`<button type="button" class="ls-option" disabled=${busy} aria-pressed=${a===axis}
          onClick=${()=>go(pick(grid,a,1))}>${a==='y'?'上下分割':'左右分割'}</button>`)}
        <span class="ls-fill"></span>
        <${IconBtn} size="s" n="plus" label="新增分界" disabled=${busy} onClick=${add}/>
        <${IconBtn} size="s" n="trash" label="移除分界" disabled=${busy||!bound} onClick=${remove}/>
      </div>
      ${bound?html`<div class="ls-line">
        <${ArrowSet} label="分界" i=${index-1} last=${line.length-3} busy=${busy}
          prev=${()=>go(pick(grid,axis,index-1))} next=${()=>go(pick(grid,axis,index+1))}/>
        <${Step} label="切點" value=${value} min=${bound.min} max=${bound.max} change=${shift} busy=${busy}/>
        ${(vertical?out.width:out.height)<=SIDE&&html`<${Btn} size="s" disabled=${busy} onClick=${align}>吸附留白</${Btn}>`}
      </div>`:html`<small>點 ＋ 在畫面中央分割</small>`}
      ${error&&html`<small role="alert">${error}</small>`}
      <div class="ls-line">
        <small>共 ${count(grid)} 段</small>
        <span class="ls-fill"></span>
        <${Btn} size="s" kind="ghost" onClick=${()=>close()}>取消</${Btn}>
        <${Btn} size="s" kind="primary" disabled=${busy} onClick=${()=>close(grid)}>套用分段</${Btn}>
      </div>
    </div>
  </div>`;
}

// 預先以同一個產生器取得實際切點。套用之後鎖定這些切點，下載、分享與讀字不重猜。
export async function divide(art,out,live,progress,register){
  const parts=[];
  for await(const part of slices(art,out,live)){
    guard(live);parts.push(part);
    progress('準備分段 '+parts.length+' / '+out.parts.length);
  }
  guard(live);
  const initial=gridFor(out,parts);
  const panel=sheet(({close})=>{
    if(!live()){queueMicrotask(()=>close());return null;}
    return html`<div class="ls-cut-box"><${Editor} art=${art} out=${out} initial=${initial} live=${live} close=${close}/></div>`;
  },{title:'分段預覽',size:'m',privateArea:'know'});
  register(panel);
  try{return await panel.done;}
  finally{register(null);}
}
