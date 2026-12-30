import {html,useEffect,useRef} from '../../core/lib.mjs';
import {Btn,IconBtn,Check,Face,Icon} from '../../core/ui.mjs';
import {Photo} from './editor.mjs';
import {selected,LIMIT,labelOf} from './model.mjs';

export function Intake({busy,full,open,empty,share}){
  const options=[
    ['image','images','圖片','支援多張照片與截圖'],
    ['camera','camera','拍照','拍攝文件或手寫筆記'],
    ['video','film-strip','影片','挑選影格、搭配字幕'],
    ['screen','monitor','螢幕','授權擷取一張畫面']
  ];
  const items=share?options:options.slice(0,3);
  return html`<div class=${empty?'im-landing im-card':'im-source'}>
    ${empty&&html`<div class="im-welcome">
      <div class="im-emblem" aria-hidden="true"><i></i><i></i><${Face} size=${80} mood="idle"/></div>
      <h2>想從哪裡開始？</h2>
      <p>裁切、遮蔽、讀字，或存成 PDF。</p>
    </div>`}
    <div class=${'im-choices'+(share?'':' three')} aria-label="加入畫面">
      ${items.map(([key,icon,title,sub])=>html`<button key=${key} type="button" disabled=${busy||full} onClick=${()=>open(key)}>
        <i aria-hidden="true"><${Icon} n=${icon} size=${empty?26:20}/></i>
        <b>${title}</b>
        ${empty&&html`<small>${sub}</small>`}
      </button>`)}
    </div>
    ${empty&&html`<small class="im-help">${share?'也可以拖入檔案，或在這裡貼上圖片。':'無法分享螢幕時，可以上傳或貼上截圖。'}</small>`}
  </div>`;
}

function Thumb({page,pages,i,current,busy,select,toggle}){
  const item=useRef();
  useEffect(()=>{
    if(!current||!item.current)return;
    // 只移動縮圖列，保留整頁捲動位置，尤其是手機正在播放影片時。
    const node=item.current,parent=node.parentNode;
    const outer=parent.getBoundingClientRect(),box=node.getBoundingClientRect();
    if(box.right>outer.right)parent.scrollLeft+=box.right-outer.right+6;
    else if(box.left<outer.left)parent.scrollLeft-=outer.left-box.left+6;
  },[current,i]);
  return html`<div ref=${item} class=${'im-thumb'+(current?' current':'')}>
    <button type="button" aria-current=${current?'true':undefined} disabled=${busy} onClick=${select}
      aria-label=${'檢視第 '+(i+1)+' 張 · '+labelOf(page,pages)}>
      <${Photo} page=${page} alt=""/><small>${i+1}</small>
    </button>
    <${Check} on=${page.checked} onChange=${toggle} label=${'勾選第 '+(i+1)+' 張'} disabled=${busy}/>
  </div>`;
}

export function Board({pages,page,busy,select,act}){
  const i=pages.indexOf(page),total=selected(pages).length;
  return html`<section class="im-card im-pages" aria-label="已加入的畫面">
    <div class="im-title"><div class="im-line"><b>畫面</b><small>${pages.length} / ${LIMIT}</small></div>
      <div class="im-line"><small>已選 ${total} 張</small>
        <${Btn} size="s" disabled=${busy} onClick=${()=>act('all')}>${total===pages.length?'取消全選':'全選'}</${Btn}>
      </div>
    </div>
    <div class="im-reel">${pages.map((p,k)=>html`<${Thumb} key=${p.id} page=${p} pages=${pages} i=${k}
      current=${page===p} busy=${busy} select=${()=>select(p.id)} toggle=${()=>act('toggle',p)}/>`)}</div>
    <div class="im-title">
      <div class="im-line">
        <${IconBtn} n="caret-left" label="往前移" disabled=${busy||i===0} onClick=${()=>act('left')}/>
        <${IconBtn} n="caret-right" label="往後移" disabled=${busy||i===pages.length-1} onClick=${()=>act('right')}/>
      </div>
      <b>${labelOf(page,pages)}</b>
      <${IconBtn} n="trash" label="移除目前畫面" disabled=${busy} onClick=${()=>act('remove')}/>
    </div>
    <button type="button" class="im-view" aria-label="放大檢視圖片" disabled=${busy} onClick=${()=>act('zoom')}>
      <${Photo} key=${page.id} page=${page} alt=${labelOf(page,pages)}/>
      <span><${Icon} n="arrows-out-simple" size=${17}/></span>
    </button>
    <div class="im-title">
      <small>${page.width} × ${page.height} px${page.hidden&&html`<span> · <span>已遮蔽</span></span>`}</small>
      <div class="im-line"><${Check} on=${page.checked} disabled=${busy} onChange=${()=>act('toggle',page)} label="選取目前畫面"/>
        <small>${page.checked?'已選取':'未選取'}</small></div>
    </div>
    <div class="im-edit">
      <${Btn} icon="crop" disabled=${busy} onClick=${()=>act('crop')}>裁切</${Btn}>
      <${Btn} icon="arrow-clockwise" disabled=${busy} onClick=${()=>act('rotate')}>旋轉</${Btn}>
      <${Btn} icon="eye-off" disabled=${busy} onClick=${()=>act('hide')}>遮蔽</${Btn}>
    </div>
  </section>`;
}
