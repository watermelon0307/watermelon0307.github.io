import {html,useMemo,useState,useLayoutEffect,useRef} from '../../core/lib.mjs';
import {Btn,IconBtn,Input,Area,Field,Select,Seg,sheet,download,toast} from '../../core/ui.mjs';
import {outline,design,deckThemes,deckLayouts} from '../../fmt/deck.mjs';
import {Preview} from './slide-preview.mjs';

export function editSlides({text,title,draft,apply}){
  // 工作室沒關閉前保留前一次的分段和版型。換了來源就重新排版。
  const same=draft.current?.source===text&&draft.current?.name===title;
  const initial=same?draft.current:{sections:outline(text,title),at:0,theme:'cheese'};
  return sheet(({close})=>html`<${Editor} initial=${initial}
    keep=${s=>{draft.current={...s,name:title,source:text};}} finish=${s=>{
      const result=s.sections.map((v,i)=>(i?'## ':'# ')+v.title.trim()+(v.body.trim()?'\n'+v.body.trim():'')).join('\n\n');
      const name=s.sections[0].title.trim();
      draft.current={...s,name,source:result};
      apply(name,result);close();
    }}/>`,{title:'簡報設計',size:'l',icon:'presentation-chart'});
}

function Editor({initial,keep,finish}){
  const [state,write]=useState(initial),[sub,show]=useState(0);
  const [busy,wait]=useState(false);
  const [past,history]=useState([]);
  const {sections,at,theme}=state;
  const row=sections[at];
  const frame=useRef(),strip=useRef();
  useLayoutEffect(()=>{keep(state);},[state]);
  useLayoutEffect(()=>{
    const bar=strip.current,button=bar.children[at];
    if(button)bar.scrollLeft=button.offsetLeft-(bar.clientWidth-button.clientWidth)/2;
  },[at,sections.length]);
  const options=deckThemes.map(p=>({v:p.id,label:p.name}));
  const {pages,error}=useMemo(()=>{
    try{return {pages:design(sections,{theme})};}
    catch(e){return {pages:[],error:e.message};}
  },[sections,theme]);
  const start=Math.max(0,pages.findIndex(p=>p.section===at));
  const count=pages.filter(p=>p.section===at).length;
  const pageIndex=start+Math.min(Math.max(0,count-1),sub);
  const incomplete=sections.some(s=>!s.title.trim());
  const go=i=>{write({...state,at:i});show(0);};
  function step(i){
    const idx=pages[i].section;
    write({...state,at:idx});show(i-pages.findIndex(p=>p.section===idx));
  }
  function edit(patch){
    write({...state,sections:sections.map((s,i)=>i===at?{...s,...patch}:s)});
  }
  function change(action){
    const list=sections.slice();
    let cursor=at;
    if(action==='new'||action==='copy'){
      cursor++;
      list.splice(cursor,0,action==='copy'?{...row}:{title:'',body:'',layout:'points'});
    }else if(action==='remove'){
      list.splice(at,1);cursor=Math.min(at,list.length-1);
    }else{
      cursor=at+action;
      [list[at],list[cursor]]=[list[cursor],list[at]];
    }
    history([...past.slice(-19),state]);
    write({...state,sections:list,at:cursor});show(0);
  }
  function undo(){
    write(past.at(-1));history(past.slice(0,-1));show(0);
  }
  async function save(){
    if(busy||incomplete||error)return;
    wait(true);
    try{
      const {toPPTX,pptxType}=await import('../../fmt/pptx-write.mjs');
      if(!frame.current?.isConnected||frame.current.closest('.is-out'))return;
      const data=toPPTX(pages,{theme});
      const name=Array.from(sections[0].title.replace(/[<>:"/\\|?*\x00-\x1f]/g,' ').trim()).slice(0,68).join('');
      download(data,(name||'簡報')+'.pptx',pptxType);
    }catch(e){toast(e.message,{tone:'bad'});}
    finally{wait(false);}
  }
  return html`<div class="studio-deck cz-form" ref=${frame}>
    <nav class="studio-rail" aria-label="簡報段落" ref=${strip}>
      ${sections.map((s,i)=>html`<button type="button" aria-pressed=${i===at} onClick=${()=>go(i)}>
        <small>${i+1}</small><span>${s.title||'未命名'}</span></button>`)}
    </nav>
    <div class="studio-deck-grid">
      <section>
        <${Preview} page=${pages[pageIndex]} label=${row.title||'簡報預覽'}/>
        ${error?html`<p role="alert">${error}</p>`:html`
          <div class="studio-row deck-pager">
            <${IconBtn} n="caret-left" size="s" label="上一頁" disabled=${pageIndex===0} onClick=${()=>step(pageIndex-1)}/>
            <span aria-live="polite">${pageIndex+1} / ${pages.length}</span>
            <${IconBtn} n="caret-right" size="s" label="下一頁" disabled=${pageIndex>=pages.length-1} onClick=${()=>step(pageIndex+1)}/>
          </div>`}
        ${count>1&&html`<small class="cz-dim">這段內容較長，已自動分頁。</small>`}
        <div class="studio-row">
          <${Select} label="簡報配色" size="s" value=${theme} options=${options} onChange=${theme=>write({...state,theme})}/>
          <span class="sp"/>
          <${IconBtn} n="arrow-left" size="s" label="往前移" disabled=${at===0} onClick=${()=>change(-1)}/>
          <${IconBtn} n="arrow-right" size="s" label="往後移" disabled=${at===sections.length-1} onClick=${()=>change(1)}/>
          <${IconBtn} n="copy" size="s" label="複製段落" disabled=${sections.length>=120} onClick=${()=>change('copy')}/>
          <${IconBtn} n="trash" size="s" label="刪除段落" disabled=${sections.length===1} onClick=${()=>change('remove')}/>
          <${IconBtn} n="arrow-counter-clockwise" size="s" label="復原段落操作" disabled=${!past.length} onClick=${undo}/>
        </div>
      </section>
      <section class="cz-form">
        <${Seg} block label="版面" size="s" options=${deckLayouts} value=${row.layout} onChange=${layout=>edit({layout})}/>
        <${Field} label="投影片標題"><${Input} value=${row.title} onInput=${title=>edit({title})}/></${Field}>
        <${Field} label="投影片內容" hint="每行一個重點。">
          <${Area} rows=${4} max=${214} value=${row.body} onInput=${body=>edit({body})}/>
        </${Field}>
      </section>
    </div>
    <div class="studio-row">
      <${Btn} size="s" icon="plus" onClick=${()=>change('new')} disabled=${sections.length>=120}>新增段落</${Btn}>
      <span class="sp"/>
      <${Btn} size="s" disabled=${incomplete||!!error||busy} onClick=${()=>finish(state)}>套用大綱</${Btn}>
      <${Btn} size="s" kind="primary" icon="download" busy=${busy} disabled=${incomplete||!!error} onClick=${save}>PPTX</${Btn}>
    </div>
    <small class="cz-dim">${incomplete?'請先填妥每段標題。':'離開工作室前請下載簡報，或套用大綱後存成筆記。'}</small>
  </div>`;
}
