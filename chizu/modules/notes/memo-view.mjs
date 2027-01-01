// 筆記左邊的「備忘錄」：餘溫備忘錄的清單。一般文字直接寫，複雜版面交給備忘錄編輯器
import { html, useLayoutEffect, useMemo, useRef, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, IconBtn, Icon, Btn, Input, Area, Check, Field, sheet, Search, Empty, toast, menu, usePress } from '../../core/ui.mjs';
import { fmtRelDay, ymd } from '../../core/time.mjs';
import { host, memos, addMemo, binMemo, openMemo, copyMemo, memoDraft, updateMemo } from './memo.mjs';

const safe = (fn) => { try { return fn(); } catch (e) { toast(e.message, { tone: 'bad' }); return null; } };
const bin = (n) => safe(() => { binMemo(n.id); toast(`「${n.title}」移到備忘錄的垃圾桶`, { action: { label: '復原', run: () => safe(() => binMemo(n.id, false)) } }); });

function EditMemo({draft,close}){
  const [v,change]=useState(draft);
  const update=(i,part)=>change({...v,blocks:v.blocks.map((b,k)=>i===k?{...b,...part}:b)});
  if(!memos.value.list.some(n=>n.id===v.id))return html`<p>這則備忘已移動或上鎖。</p>`;
  const save=()=>safe(()=>{updateMemo(v);close();toast('備忘錄已更新');});
  return html`<div class="nt-draft">
    <${Field} label="標題"><${Input} aria-label="標題" value=${v.title} onInput=${title=>change({...v,title})}/></${Field}>
    ${v.blocks.map((b,i)=>html`<div key=${b.id}>
      ${b.t==='todo'&&html`<${Check} label=${`第 ${i+1} 項完成`} on=${b.d} onChange=${d=>update(i,{d})}/>`}
      <${Area} aria-label=${`第 ${i+1} 段內文`} placeholder="寫下內容…" rows=${v.blocks.length===1?6:2} value=${b.v} onInput=${text=>update(i,{v:text})}/>
    </div>`)}
    <footer><${Btn} kind="plain" icon="pin" onClick=${()=>change({...v,pin:!v.pin})}>${v.pin?'取消置頂':'置頂'}</${Btn}>
      <${Btn} kind="primary" onClick=${save}>儲存備忘</${Btn}></footer>
  </div>`;
}
const edit=id=>safe(()=>{
  const draft=memoDraft(id);
  if(!draft)return openMemo(id);
  return sheet(({close})=>html`<${EditMemo} draft=${draft} close=${close}/>`,{title:'編輯備忘',icon:'notepad',size:'s'});
});
function Memo({ n, open }) {
  const copy = () => safe(() => { const r = copyMemo(n.id); toast(r.left ? `存成筆記了，${r.left} 個附件留在備忘錄` : '存成筆記了', { action: { label: '打開', run: () => open(r.o) } }); });
  const press = usePress((e) => menu(e, [{ label: '完整編輯器', icon: 'square-pen', run: () => openMemo(n.id) }, { label: '存成筆記', icon: 'note', run: copy }, '-', { label: '刪除', icon: 'trash', danger: true, run: () => bin(n) }], { title: n.title }), () => edit(n.id));
  useLayoutEffect(() => () => press.onPointerCancel(), [press]);
  return html`<div class="nt-row" role="button" tabindex="0" ...${press} onKeyDown=${(e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) { e.preventDefault(); edit(n.id); } }}>
    <div class="nt-tx"><b>${n.pin && html`<${Icon} n="pin" />`}<span>${n.title}</span></b><p>${n.at > 0 && html`<time>${fmtRelDay(ymd(new Date(n.at)))}</time>`}${n.todo > 0 && html`<i>${n.done}/${n.todo}</i>`}${n.text}</p></div></div>`;
}

export function QuickMemo(){
  const {id}=usePane(), draft=host()?.WOS.chizu.memoDraft;
  const [t,setT]=useState(()=>draft?.read(id)||'');
  const text=useRef(t), composing=useRef(false);
  const change=value=>{
    text.current=value;
    setT(value);
    draft?.edit(id,value);
  };
  const add=e=>{
    e.preventDefault();
    // 兩次提交可能早於下一次渲染。只在實際寫入成功後清掉這次的輸入。
    const value=text.current;
    if(!composing.current && value.trim() && safe(()=>addMemo(value))) change('');
  };
  return html`<form class="nt-memo" onSubmit=${add}>
    <${Input} value=${t} onInput=${change}
      onCompositionStart=${()=>{composing.current=true;}} onCompositionEnd=${()=>{composing.current=false;}}
      placeholder="記一則備忘…" aria-label="記一則備忘" enterkeyhint="done" maxlength="2000"/>
    <${Btn} type="submit" disabled=${!t.trim()}>記下</${Btn}>
  </form>`;
}

// 不攔截觸控或滾輪。沿用 Page 的捲動區，固定標題一行、內文兩行，
// 依實際字級與面板寬度量第一列。保留焦點列，鍵盤才能走出可見範圍。
function MemoRows({ items, open, scroller, query }) {
  const root = useRef(), prior = useRef(), request = useRef();
  const [focus, setFocus] = useState(null);
  const [range, setRange] = useState({ size: 96, first: 0, after: 16 });
  const large = items.length > 32;
  const positions = useMemo(() => new Map(items.map((n,i) => [n.id,i])), [items]);

  useLayoutEffect(() => {
    const list = root.current, box = scroller.current;
    if (!list || !box) return;
    if (!large) {
      prior.current = null;
      return;
    }
    let frame = 0;
    const paint = () => {
      frame = 0;
      const g = prior.current;
      if (!g || !box.clientHeight) return;
      g.y = box.scrollTop;
      const top = Math.max(0, g.y - g.offset);
      const first = Math.max(0, Math.floor(top / g.size) - 4);
      const after = Math.min(items.length, Math.ceil((top + box.clientHeight) / g.size) + 4);
      setRange(r => r.size === g.size && r.first === first && r.after === after
        ? r : { size:g.size, first, after });
    };
    function measure() {
      const size = list.firstElementChild?.offsetHeight;
      if (!size || !box.clientHeight) return;
      let offset = 0;
      for (let el = list; el && el !== box; el = el.offsetParent) offset += el.offsetTop;
      const last = prior.current;
      let y = box.scrollTop;
      if (last && last.query !== query) y = 0;
      else if (last && last.y > last.offset && (items !== last.items || size !== last.size || offset !== last.offset)) {
        const index = Math.min(last.items.length - 1, Math.floor((last.y - last.offset) / last.size));
        // 別處新增、置頂或上鎖時，讓原本的首列仍在原位。
        const anchor = positions.get(last.items[index].id) ?? index;
        y = offset + anchor * size + (last.y - last.offset - index * last.size);
      }
      prior.current = { size, offset, items, query };
      const height = items.length * size + 'px';
      if (list.style.height !== height) list.style.height = height;
      if (box.scrollTop !== y) box.scrollTop = y;
      if (frame) cancelAnimationFrame(frame);
      paint();
    }
    const scroll = () => {
      if (prior.current) prior.current.y = box.scrollTop;
      if (!frame) frame = requestAnimationFrame(paint);
    };
    measure();
    // 重新計算列高會連帶改變父層高度。在下一幀合併尺寸與捲動通知，
    // 避免在 ResizeObserver 的同一輪中改寫被觀察的大小。
    const ro = new ResizeObserver(() => {
      if (frame) cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => { frame = 0; measure(); });
    });
    ro.observe(box);
    ro.observe(list.firstElementChild);
    ro.observe(list.parentElement);
    box.addEventListener('scroll', scroll, { passive:true });
    return () => {
      ro.disconnect();
      box.removeEventListener('scroll', scroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [items, large, positions, query, scroller]);

  useLayoutEffect(() => {
    if (request.current == null) return;
    const i = positions.get(request.current);
    request.current = null;
    if (i == null) return;
    const target = root.current.querySelector('[data-memo-index="' + i + '"] .nt-row');
    target?.focus({preventScroll:true});
    target?.scrollIntoView({block:'nearest',inline:'nearest'});
  });
  function navigate(e) {
    if (e.isComposing || e.altKey || e.metaKey || e.ctrlKey) return;
    const item = e.target.closest('[data-memo-index]');
    if (!item) return;
    const i = +item.dataset.memoIndex;
    const page = Math.max(1, Math.floor(scroller.current.clientHeight / range.size));
    const keys = { ArrowUp:i-1, ArrowDown:i+1, Home:0, End:items.length-1,
      PageUp:i-page, PageDown:i+page };
    let next = keys[e.key];
    if (e.key === 'Tab' && large) {
      next = i + (e.shiftKey ? -1 : 1);
      if (next < 0 || next >= items.length || root.current.querySelector('[data-memo-index="' + next + '"]')) return;
    }
    if (!Number.isInteger(next)) return;
    e.preventDefault();
    next = Math.min(items.length - 1, Math.max(0, next));
    if (next === i) return;
    request.current = items[next].id;
    setFocus(items[next].id);
  }
  const indices = [];
  const first = large ? range.first : 0;
  const after = large ? Math.min(items.length, range.after) : items.length;
  if (first > 0) indices.push(0); // 量測列
  for (let i=first; i<after; i++) indices.push(i);
  const pinned = positions.get(focus);
  if (pinned != null && !indices.includes(pinned)) {
    indices.push(pinned);
    indices.sort((a,b) => a-b);
  }
  return html`<div ref=${root} class=${large ? 'cz-list nt-memo-window' : 'cz-list'} role="list"
    style=${large ? { height:items.length * range.size + 'px' } : null} onKeyDown=${navigate}>
    ${indices.map(i => html`<div role="listitem" key=${items[i].id} data-memo-index=${i}
      aria-posinset=${i+1} aria-setsize=${items.length} onFocusIn=${() => setFocus(items[i].id)}
      style=${large ? { top:i * range.size + 'px' } : null}>
      <${Memo} n=${items[i]} open=${open} />
    </div>`)}
  </div>`;
}

export function MemoPage({ open, tabs, end }) {
  const { list, lock, bad } = memos.value, [q, setQ] = useState('');
  const scroller = useRef();
  const query = q.trim().toLowerCase();
  const hit = useMemo(() => query ? list.filter(n => n.all.includes(query)) : list, [list, query]);
  return html`<${Page} scrollRef=${scroller} class="nt" title="備忘錄" tabs=${tabs} end=${end} actions=${html`<${IconBtn} n="square-pen" label="打開備忘錄" onClick=${() => openMemo()} />`}>
    <div class="nt-list">
      ${bad ? html`<${Empty} small icon="notepad" title="備忘錄要先整理一次" text="打開備忘錄後，再回來就看得到。" action=${html`<${Btn} onClick=${() => openMemo()}>打開備忘錄</${Btn}>`} />` : html`
      <${QuickMemo}/>
      ${(list.length>5||q) && html`<${Search} class="nt-find" value=${q} onInput=${setQ} placeholder="在備忘錄裡找" />`}
      ${hit.length ? html`<${MemoRows} items=${hit} open=${open} scroller=${scroller} query=${query} />` : q ? html`<${Empty} small icon="magnifying-glass" title="沒有符合的備忘" />` : html`<${Empty} small icon="notepad" scene="blank" title="還沒有備忘" text="想到什麼，先記一句。" />`}
      ${lock > 0 && html`<button type="button" class="nt-lock" onClick=${() => openMemo()}><${Icon} n="lock" />${lock} 則上鎖，到備忘錄解鎖</button>`}`}
    </div></${Page}>`;
}
