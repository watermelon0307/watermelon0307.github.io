import { html, useState, useRef, useLayoutEffect, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { Btn, IconBtn, Seg, sheet, toast, pickFiles, cx } from '../../core/ui.mjs';
import { Cover, TINTS, tintOf, artworks, illustration } from './card-face.mjs';
import { adjust, alignPhoto, aspect, frame, material, orient, setFramed } from './card-frame.mjs';
import { framing } from './card-history.mjs';
import { photoFile, useSaveCard } from './card-photo.mjs';
import { shut } from './lock.mjs';
import { missingEntries, veiled } from './data.mjs';
import { me } from '../../core/account.mjs';
import { screen } from './deferred.mjs';
import { maskPhoto } from './receipt-photo.mjs';

const Solid=screen(()=>import('./card-model.mjs'),'CardModel');
function preview(a,look,art){
  if(veiled())return;
  const source=a.id&&a.id!=='none'?store.get(a.id):null,owner=me.peek().id;
  if(source&&(source.deletedAt||missingEntries(source.id)))return;
  const design={art,tint:tintOf(a),...frame(look),finish:material(look.finish),pat:look.pat,img:look.img,draft:look.draft};
  sheet(({close})=>html`<${Solid} design=${design} source=${source} owner=${owner} close=${close}/>`,
    {title:'立體卡面',icon:'cube',privateArea:'money',size:'m'});
}

const colors={cheese:'黃',caramel:'焦糖',matcha:'綠',sea:'藍',taro:'紫',strawberry:'粉紅',cocoa:'可可',gray:'灰'};
const finish=[{v:'gloss',label:'亮面'},{v:'foil',label:'珠光'},{v:'matte',label:'霧面'}];
const layouts=[{v:'fill',label:'滿版'},{v:'frame',label:'相框'}];
const patterns=[{v:'',label:'素色'},{v:'stripe',label:'條紋'},{v:'dot',label:'圓點'}];

function gesture(points) {
  const [a,b=a]=points.values();
  return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)};
}
function reposition(read,edit,points,end) {
  const update=e=>{
    if(!points.has(e.pointerId))return;
    const old=gesture(points),look=read();
    points.set(e.pointerId,{x:e.clientX,y:e.clientY});
    const next=gesture(points),r=e.currentTarget.getBoundingClientRect();
    edit({...look,...adjust(look,r.width,r.height,next.x-old.x,next.y-old.y,
      old.d>1?next.d/old.d:1,old.x-r.left,old.y-r.top)},'drag');
  };
  const clear=e=>{if(points.delete(e.pointerId)&&!points.size)end();};
  return {
    onPointerDown:e=>{
      if(e.button!==0||points.size>=2)return;
      e.currentTarget.setPointerCapture(e.pointerId);
      points.set(e.pointerId,{x:e.clientX,y:e.clientY});
    },
    onPointerMove:update,onLostPointerCapture:clear,onPointerUp:clear,onPointerCancel:clear,
    onKeyUp:end,onBlur:end,onKeyDown:e=>{
      if(e.metaKey||e.ctrlKey||e.altKey)return;
      const dir={ArrowRight:[1,0],ArrowLeft:[-1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
      const scale={'+':1.1,'=':1.1,'-':1/1.1}[e.key];
      if(!dir&&!scale&&e.key!=='Home')return;
      e.preventDefault();
      const look=read(),r=e.currentTarget.getBoundingClientRect(),step=e.shiftKey?10:2;
      edit({...look,...(e.key==='Home'?{x:50,y:50}:adjust(look,r.width,r.height,
        (dir?.[0]||0)*step,(dir?.[1]||0)*step,scale||1))},'key');
    }
  };
}

export function CardEditor({a,amount,change,loading,setLoading,binding}) {
  const look=a.look||{},photo=!!(look.draft||look.img),art=illustration(a);
  const points=useRef(new Map()),job=useRef(0);
  const [mode,setMode]=useState(photo?'photo':art<0?'plain':'art'),[error,setError]=useState('');
  // 換圖或遮蓋時重建歷史。快速連續移動時讀取最新的座標，不用等上一幀重畫。
  const history=useMemo(()=>framing(look),[look.img,look.draft,look.ratio]);
  useLayoutEffect(()=>{points.current.clear();},[history,mode]);
  const read=()=>({...look,...history.value});
  const apply=value=>{if(value&&!shut()&&!loading)change({...look,...value});};
  const edit=(value,group)=>{
    if(shut()||loading)return;
    if(photo)apply(history.edit(value,group));else change(value);
  };
  const restore=redo=>{
    if(shut()||loading)return;
    points.current.clear();
    apply(redo?history.redo():history.undo());
  };
  const keys=e=>{
    if(e.isComposing||e.altKey||!(e.ctrlKey||e.metaKey))return;
    const key=e.key.toLowerCase();
    if(key!=='z'&&key!=='y')return;
    e.stopPropagation();e.preventDefault();
    if(photo)restore(key==='y'||e.shiftKey);
  };
  const reset=()=>edit({...frame({framed:look.framed}),finish:history.value.finish});
  const zoom=e=>{
    const now=read(),scale=Number(e.currentTarget.value)/100/now.zoom;
    edit({...now,...adjust(now,aspect*100,100,0,0,scale)},'range');
  };
  const pick=async file=>{
    if(!file||shut()||loading)return;
    const seq=++job.current;
    setLoading(true);setError('');
    try{
      const data=await photoFile(file);
      if(seq===job.current&&!shut()){
        change({...data,finish:look.finish});
        setMode('photo');
      }
    }catch(e){if(seq===job.current)setError(e.message);}
    finally{if(seq===job.current)setLoading(false);}
  };
  useLayoutEffect(()=>()=>{job.current++;points.current.clear();},[]);
  // 直接用預覽圖補齊舊卡的長寬比。保留原本取景，不建立第二份照片網址。
  const [failed,setFailed]=useState(null);
  const source=look.draft||look.img,missing=!!source&&failed===source;
  const measured=ratio=>{
    if(shut())return;
    if(!Number.isFinite(ratio)||ratio<=0){setFailed(source);return;}
    setFailed(null);
    if(look.img&&!look.ratio)change({...look,...frame(look),ratio});
  };
  const choose=alt=>{change({...alt,finish:look.finish});setError('');};
  const tabs=[{v:'art',label:'插畫'},{v:'photo',label:'我的照片'},{v:'plain',label:'純色'}];
  const drag=mode==='photo'&&photo&&!missing;
  return html`<div class="le-designer" data-own-undo="" onKeyDown=${keys}
      onDragOver=${e=>e.preventDefault()} onDrop=${e=>{e.preventDefault();pick(e.dataTransfer.files[0]);}}
      onPaste=${e=>{if(e.clipboardData?.files.length){e.preventDefault();pick(e.clipboardData.files[0]);}}}>
    <div class=${cx('le-card-preview',drag&&'is-moving')} ...${drag?reposition(read,edit,points.current,history.end):{}}
        tabindex=${drag?0:null} role=${drag?'group':null} aria-label=${drag?'照片取景，可拖曳、雙指縮放或使用方向鍵':null}>
      <${Cover} a=${a} big editing=${drag} amount=${amount} binding=${!!binding} onPhotoRatio=${measured}>${binding}</${Cover}>
    </div>
    <div class="le-design-row"><b>卡片質感</b>
      <${Seg} size="s" label="卡片質感" options=${finish} value=${material(look.finish)} onChange=${finish=>edit({...look,finish})}/>
    </div>
    <${Seg} label="卡面來源" block options=${tabs} value=${mode} onChange=${setMode}/>
    ${mode==='art'&&html`<div class="le-art-options" role="group" aria-label="插畫封面">
      ${[4,5,6,7,0,1,2,3].map(i=>html`<button type="button" key=${i} aria-pressed=${art===i} onClick=${()=>choose({art:i})}>
        <i class=${'art-'+i}></i>${artworks[i]}</button>`)}
    </div>`}
    ${mode==='plain'&&html`<div class="le-colors">
      <div role="group" aria-label="顏色">${TINTS.map(t=>html`<button type="button" key=${t}
        aria-pressed=${art<0&&!photo&&tintOf(a)===t} aria-label=${colors[t]} class=${'t-'+t}
        onClick=${()=>choose({tint:t,art:-1,pat:look.pat})}><i/></button>`)}</div>
      <${Seg} block label="花樣" value=${look.pat||''} options=${patterns}
        onChange=${pat=>choose({tint:tintOf(a),art:-1,pat:pat||null})}/>
    </div>`}
    ${drag&&html`<div class="le-frame">
      <div class="le-design-row"><b>照片排版</b>
        <${Seg} size="s" label="照片排版" options=${layouts} value=${look.framed?'frame':'fill'}
          onChange=${v=>edit(setFramed(read(),v==='frame'))}/>
      </div>
      <label>縮放<input type="range" aria-label="照片縮放" value=${Math.round(frame(look).zoom*100)} min="100" max="400"
        disabled=${loading} onInput=${zoom} onChange=${history.end} onBlur=${history.end}
        onPointerUp=${history.end} onKeyUp=${history.end} onPointerCancel=${history.end}/><span>${Math.round(frame(look).zoom*100)}%</span></label>
      <div class="le-frame-tools" role="group" aria-label="調整照片">
        <${IconBtn} label="復原取景" n="undo-2" disabled=${loading||!history.canUndo} onClick=${()=>restore(false)}/>
        <${IconBtn} label="重做取景" n="redo-2" disabled=${loading||!history.canRedo} onClick=${()=>restore(true)}/>
        <${IconBtn} label="向左旋轉照片" n="rotate-ccw" onClick=${()=>edit(orient(read(),'left'))}/>
        <${IconBtn} label="向右旋轉照片" n="rotate-cw" onClick=${()=>edit(orient(read(),'right'))}/>
        <${IconBtn} label="水平翻轉照片" n="flip-horizontal-2" on=${!!look.mirror} onClick=${()=>edit(orient(read(),'mirror'))}/>
        ${look.draft instanceof Blob&&html`<${IconBtn} label="遮住敏感資料" n="eye-off" disabled=${loading}
          onClick=${()=>maskPhoto(look.draft,draft=>change({...look,draft}),'匯入的照片')}/>`}
      </div>
      <div class="le-design-row">
        <${Btn} size="s" kind="plain" onClick=${()=>edit({...read(),x:50,y:50})}>照片置中</${Btn}>
        ${look.framed&&html`<${Btn} size="s" kind="plain" onClick=${()=>edit(alignPhoto(read()))}>靠右上角</${Btn}>`}
        <${Btn} size="s" kind="plain" onClick=${reset}>重設取景</${Btn}>
      </div>
    </div>`}
    <div class="le-design-row le-photo-actions">
      <${Btn} kind="soft" icon="image" disabled=${loading} onClick=${async()=>{const [f]=await pickFiles({accept:'image/*'});pick(f);}}>
        ${loading?'處理中…':photo?'更換照片':'匯入照片'}</${Btn}>
      ${!binding&&!veiled()&&html`<${Btn} kind="soft" icon="cube" disabled=${loading||missing}
        onClick=${()=>preview(a,look,art)}>立體預覽</${Btn}>`}
      ${photo&&html`<${Btn} size="s" kind="plain" onClick=${()=>{choose({});setMode('art');}}>移除照片</${Btn}>`}
    </div>
    ${(error||missing)&&html`<p role="alert">${error||'找不到原照片，請重新匯入。'}</p>`}
    ${drag&&look.draft instanceof Blob&&html`<div class="le-frame-store">
      <label><input type="checkbox" checked=${!!look.cropToFrame} disabled=${loading}
        onChange=${e=>change({...look,cropToFrame:e.currentTarget.checked})}/>只保留取景範圍</label>
      <p class="cz-dim">${look.cropToFrame?(look.framed?'相框會和照片合併，儲存後無法分開。':'儲存後無法再向外移動取景。'):'會保留整張照片，方便日後重新取景。'}</p>
    </div>`}
    ${mode==='photo'&&html`<p class="cz-dim">${look.framed?'縮放 100% 可保留整張照片。':'可拖曳取景。'}請避開卡號、證件與其他私密資料。</p>`}
  </div>`;
}

export function openCard(id) {
  if(shut())return;
  return sheet(({close})=>{
    const a=store.get(id),[look,setLook]=useState(a?.look||{}),[busy,save]=useSaveCard(id),[loading,set]=useState(false);
    if(shut()||!a||a.deletedAt)return null;
    if(missingEntries(id))return html`<p>請先解鎖相關帳本，再修改卡面。</p>`;
    return html`<form class="le-form le-card-form" onSubmit=${e=>{
      e.preventDefault();
      if(loading)return;
      save(look,value=>{
        if(missingEntries(id))throw Error('請先解鎖相關帳本。');
        store.update(id,{look:value},{label:'更換卡面'});
        close();toast('已更換卡面',{undo:true,icon:'check-circle'});
      });
    }}>
      <${CardEditor} a=${{...a,look}} change=${setLook} loading=${loading} setLoading=${set}/>
      <footer><${Btn} kind="plain" onClick=${()=>close()}>取消</${Btn}><span class="sp"/>
        <${Btn} type="submit" kind="primary" disabled=${loading||busy}>儲存卡面</${Btn}></footer>
    </form>`;
  },{title:'設計卡面',icon:'image',size:'m',privateArea:'money'}).done;
}
