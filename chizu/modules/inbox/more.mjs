// 收件箱的三個大動作：一次整理、腦袋清空、收集的方法。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { fmtClock } from '../../core/time.mjs';
import { aiReady } from '../../ai/providers.mjs';
import { Page, Btn, IconBtn, Icon, Check, Empty, Spinner, Img, Seg, sheet, menu, toast, useTalk, copyText, isMac, isPhone, cx } from '../../core/ui.mjs';
import { waiting, propose, applyAll, briefOf, headOf, textOf, hostOf } from './sort.mjs';
import { splitDump, dumpRows, saveDump } from './dump.mjs';
import { Plan, start, ready, turn, dayIn } from './plan.mjs';

const ICON = { task: 'check-circle', event: 'calendar-plus', note: 'note', sticky: 'sticker', split: 'arrows-out', drop: 'trash', keep: 'tray', later: 'clock', append: 'file-plus' };
const iconFor = (p) => ICON[p.to] || p.extra?.tool.icon || 'note';
const label = (p) => (p.to === 'split' ? briefOf(p) : p.to === 'task' || p.to === 'event' ? briefOf(p) : { note: '筆記', drop: '丟掉', keep: '放收件箱', sticky: '便利貼', append: '併入筆記', later: '晚點再看' }[p.to] || briefOf(p));

// 一則一列：左邊原本寫的，右邊會變成什麼；點右邊可以改
function Rows({ rows, onChange, off, setOff, keep }) {
  const edit = (r, i) => sheet(({ close }) => html`<${Editor} row=${r} onDone=${(plan) => { onChange(rows.map((x, k) => (k === i ? { ...x, base: r.base || r.plan, plan } : x))); close(); }} />`, { title: '改成別的', size: 'm' });
  // 改過又想改回來：一開始的建議留著，拆好的幾件、別的功能的去處都還在
  const quick = (e, r, i) => {
    const base = r.base || r.plan, now = r.plan.to, d = base.drafts || [], set = (plan) => onChange(rows.map((x, k) => (k === i ? { ...x, base, plan: { ...x.plan, ...plan } } : x))), to = (kind) => set({ drafts: d, ...turn({ ...base, title: r.plan.title }, kind, base) }), extra = base.extra;
    menu(e.currentTarget, [
      extra && { label: extra.tool.inbox.label, icon: extra.tool.inbox.icon || extra.tool.icon, checked: now.startsWith('tool:'), run: () => set({ to: 'tool:' + extra.tool.name, extra }) }, d.length > 1 && { label: `拆成 ${d.length} 件`, icon: ICON.split, checked: now === 'split', run: () => to('split') },
      { label: '待辦', icon: ICON.task, checked: now === 'task', run: () => to('task') }, d.some((x) => dayIn(x)) && { label: '日程', icon: ICON.event, checked: now === 'event', run: () => to('event') }, { label: '筆記', icon: ICON.note, checked: now === 'note', run: () => set({ to: 'note' }) }, { label: keep, icon: 'tray', checked: now === 'keep', run: () => set({ to: 'keep' }) }, '-',
      { label: '改日期、標題…', icon: 'pencil-simple', run: () => edit(r, i) }, { label: '丟掉', icon: 'trash', danger: true, checked: now === 'drop', run: () => set({ to: 'drop' }) }
    ]);
  };
  return html`<div class="ib-rows">${rows.map((r, i) => { const no = off.has(i), im = r.item.files?.find((f) => f.mime?.startsWith('image/')), t = textOf(r.item) || (r.item.url ? hostOf(r.item.url) : headOf(r.item)); return html`<div key=${r.item.id} class=${cx('ib-r', no && 'is-off', r.plan.to === 'drop' && 'is-drop')}><${Check} on=${!no} label=${no ? '加進來' : '這則先不動'} onChange=${(v) => { const n = new Set(off); if (v) n.delete(i); else n.add(i); setOff(n); }} />${im && html`<${Img} id=${im.id} class="ib-th" />`}<p>${t}</p><button type="button" class=${cx('ib-as', (r.plan.to === 'keep' || r.plan.to === 'drop') && 'is-quiet')} aria-haspopup="menu" aria-label=${`變成：${label(r.plan)}，點一下更改`} onClick=${(e) => quick(e, r, i)}><${Icon} n=${iconFor(r.plan)} /><span>${label(r.plan)}</span><${Icon} n="caret-down" /></button></div>`; })}</div>`;
}
function Editor({ row, onDone }) { const [p, set] = useState({ ...start(row.item, row.plan), to: ['keep', 'drop'].includes(row.plan.to) ? 'note' : row.plan.to, tags: row.plan.tags || [] }); return html`<div class="ib-ed"><p class="ib-ed-t">${textOf(row.item)}</p><${Plan} item=${row.item} plan=${p} base=${row.base || row.plan} onChange=${(x) => set((o) => ({ ...o, ...x }))} /><${Btn} kind="primary" block disabled=${!ready(p)} onClick=${() => onDone(p)}>就這樣</${Btn}></div>`; }

export function SortAll() {
  const pane = usePane(), [rows, set] = useState(null), [off, setOff] = useState(new Set()), [by, setBy] = useState('rules'), [busy, setBusy] = useState(false), ac = useRef();
  const load = async (ai) => { ac.current?.abort(); const c = ac.current = new AbortController(); setBusy(ai ? 'ai' : false); try { const r = await propose(waiting().slice(0, 200), { ai, signal: c.signal }); if (c.signal.aborted) return; set(r.rows); setBy(r.by); setOff(new Set()); } catch (e) { if (!c.signal.aborted) toast(e.message, { tone: 'bad' }); } setBusy(false); };
  useEffect(() => { load(false); return () => ac.current?.abort(); }, []);
  const chosen = rows?.filter((r, i) => !off.has(i) && r.plan.to !== 'keep') || [], back = () => pane.go('#/inbox', { replace: true });
  const apply = async () => { setBusy(true); try { const r = await applyAll(chosen); toast(r.message, { undo: r.undo, icon: 'check-circle', ms: 9000 }); back(); } catch (e) { toast(e.message, { tone: 'bad' }); setBusy(false); } };
  return html`<${Page} title="一次整理" back=${back} class="ib-all" sub=${rows && (by === 'ai' ? '芝芝看過以後的建議，可以改。套用前不會動到任何東西。' : '照內容猜的，可以改。套用前不會動到任何東西。')} actions=${aiReady('extract') && by !== 'ai' && rows?.length > 0 && html`<${Btn} size="s" icon="sparkle" busy=${busy === 'ai'} onClick=${() => load(true)}>請芝芝看一遍</${Btn}>`}
    foot=${rows?.length ? html`<${Btn} kind="plain" onClick=${back}>先不要</${Btn}><span class="sp" /><${Btn} kind="primary" busy=${busy === true} disabled=${!chosen.length || busy === 'ai'} onClick=${apply}>整理 ${chosen.length} 則</${Btn}>` : null}>
    ${!rows ? html`<div class="ib-wait"><${Spinner} /></div>` : rows.length ? html`<${Rows} rows=${rows} onChange=${set} off=${off} setOff=${setOff} keep="先放著" />` : html`<${Empty} icon="tray" title="都整理好了" text="收件箱裡沒有東西了。" action=${html`<${Btn} onClick=${back}>回收件箱</${Btn}>`} />`}
  </${Page}>`;
}

// 腦袋清空：一整頁白紙，想到什麼寫什麼。寫完再一起看每一行是什麼
export function Dump() {
  const pane = usePane(), [v, set] = useState(settings.peek('inbox.dump', '')), [rows, setRows] = useState(null), [off, setOff] = useState(new Set()), [busy, setBusy] = useState(false), ta = useRef(), talk = useTalk({ value: v, set, who: 'dump', continuous: true }), mic = talk.on, [left, setLeft] = useState(null), n = splitDump(v).length;
  useEffect(() => { settings.set('inbox.dump', v || undefined); }, [v]); useEffect(() => { if (!rows) setTimeout(() => { const el = ta.current; el?.focus(); el?.setSelectionRange(el.value.length, el.value.length); }, 80); }, [!rows]);
  useEffect(() => { if (left == null || rows) return; if (left <= 0) { setLeft(null); toast('時間到了，寫到這裡就很好', { icon: 'timer' }); return; } const t = setTimeout(() => setLeft(left - 1), 1000); return () => clearTimeout(t); }, [left, !!rows]);
  const look = async () => { setBusy(true); setRows(await dumpRows(await talk.done())); setOff(new Set()); setBusy(false); };
  const save = async () => { setBusy(true); try { const r = await saveDump(rows.filter((_, i) => !off.has(i))); set(''); toast(r.message, { undo: r.undo, icon: 'check-circle', ms: 9000 }); pane.go('#/inbox', { replace: true }); } catch (e) { toast(e.message, { tone: 'bad' }); setBusy(false); } };
  const back = () => (rows ? setRows(null) : pane.go('#/inbox', { replace: true }));
  if (rows) return html`<${Page} title="看一下每一件" back=${back} class="ib-all" sub="認得出來的會變成待辦或日程，其他先放進收件箱。都可以改。" foot=${html`<${Btn} kind="plain" onClick=${back}>回去再寫一點</${Btn}><span class="sp" /><${Btn} kind="primary" busy=${busy} disabled=${rows.length === off.size} onClick=${save}>收好 ${rows.length - off.size} 件</${Btn}>`}><${Rows} rows=${rows} onChange=${setRows} off=${off} setOff=${setOff} keep="放收件箱" /></${Page}>`;
  return html`<${Page} title="腦袋清空" back=${back} class="ib-dump" actions=${html`${left != null ? html`<${Btn} size="s" kind="plain" icon="timer" onClick=${() => setLeft(null)}><span class="num">${fmtClock(left)}</span></${Btn}>` : html`<${IconBtn} n="timer" label="設個時間" onClick=${(e) => menu(e.currentTarget, [3, 5, 10].map((m) => ({ label: `寫 ${m} 分鐘`, run: () => setLeft(m * 60) })), { title: '設個時間' })} />`}`}
    foot=${html`${talk.can && html`<${IconBtn} n="microphone" label=${mic ? '停止聽寫' : '用說的'} class=${mic ? 'is-live' : ''} on=${mic || undefined} onClick=${talk.toggle} />`}<span class="ib-n">${n ? `${n} 件` : ''}</span><span class="sp" /><${Btn} kind="primary" busy=${busy} disabled=${!n} onClick=${look}>寫完了</${Btn}>`}>
    <textarea ref=${ta} class="ib-paper" value=${v} placeholder=${'想到什麼寫什麼，一行一件。\n不用管順序，也不用分類。'} aria-label="想到的事" onInput=${(e) => set(e.target.value)} onKeyDown=${(e) => { if (!e.isComposing && e.key === 'Enter' && (e.metaKey || e.ctrlKey) && n) { e.preventDefault(); look(); } }} />
  </${Page}>`;
}

// 各種丟進來的方法。只列這台裝置真的做得到的
export function Ways() {
  const base = new URL('../../', import.meta.url).href, mark = `javascript:(()=>{const s=String(getSelection()).slice(0,1500);open('${base}#/inbox?url='+encodeURIComponent(location.href)+'&title='+encodeURIComponent(document.title)+(s?'&add='+encodeURIComponent(s):''))})()`, ios = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), android = /Android/.test(navigator.userAgent), [tab, set] = useState(ios ? 'ios' : android ? 'android' : 'pc');
  const L = ({ icon, t, children }) => html`<li><${Icon} n=${icon} /><div><b>${t}</b>${children}</div></li>`;
  return html`<div class="ib-ways"><${Seg} block value=${tab} onChange=${set} label="裝置" options=${[{ v: 'pc', label: '電腦' }, { v: 'ios', label: 'iPhone、iPad' }, { v: 'android', label: 'Android' }]} /><ul>
    <${L} icon="plus" t="快速記錄"><p>${tab === 'pc' ? html`在芝芝裡按 <kbd class="cz-kbd">${isMac ? '⌥N' : 'Alt+N'}</kbd>，或點側欄的「＋」。` : '點底部中間的「＋」。可以打字、說話、拍照。'}</p></${L}>
    ${tab === 'pc' && html`<${L} icon="text-cursor" t="收藏選取的文字"><p>在芝芝的任何一頁選好文字，按 <kbd class="cz-kbd">${isMac ? '⌥S' : 'Alt+S'}</kbd>。</p></${L}><${L} icon="bookmark-simple" t="從別的網頁收藏"><p>把這顆按鈕拖到瀏覽器的書籤列。看到想留的網頁，選好文字（可以不選）再點它。</p><a class="cz-btn is-soft sz-s" href=${mark} onClick=${(e) => { e.preventDefault(); toast('要用拖的：拖到書籤列上放開'); }}>收進芝芝</a> <${Btn} size="s" kind="plain" icon="copy" onClick=${async () => { if (await copyText(mark)) toast('已複製，可以自己新增書籤貼上'); }}>複製</${Btn}></${L}>`}
    ${tab !== 'pc' && html`<${L} icon="text-cursor" t="收藏選取的文字"><p>在芝芝的任何一頁長按選字，下面會出現「收進收件箱」。</p></${L}>`}
    ${tab === 'android' && html`<${L} icon="share-network" t="從別的 App 分享"><p>先把芝芝加到主畫面。之後在任何 App 按「分享」，選「芝芝」。</p></${L}>`}
    ${tab === 'ios' && html`<${L} icon="share-network" t="做一個捷徑"><p>iPhone 不讓網頁 App 出現在分享選單，可以用「捷徑」App 補上：新增捷徑 → 打開「在分享表單中顯示」→ 加入「URL 編碼」與「打開 URL」，網址填：</p><code>${base}#/inbox?add=［已編碼的文字］</code> <${Btn} size="s" kind="plain" icon="copy" onClick=${async () => { if (await copyText(base + '#/inbox?add=')) toast('已複製'); }}>複製網址</${Btn}></${L}>`}
    <${L} icon="image" t="圖片與檔案"><p>${tab === 'pc' ? '直接拖進收件箱，或複製截圖後在輸入框貼上。' : '點輸入框下面的圖片按鈕。'}</p></${L}>
    <${L} icon="cat" t="跟芝芝說"><p>「先記著：……」就會放進收件箱。</p></${L}>
  </ul></div>`;
}
