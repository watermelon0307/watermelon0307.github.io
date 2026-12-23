// 編輯一份簡報。大畫面：左邊縮圖、中間一張、下面備註，右邊的設定要用才打開。手機：上面看樣子、下面改內容，一次一張。
import { html, useState, useRef, useEffect } from '../../core/lib.mjs';
import { Page as Shell, Btn, IconBtn, Icon, EditText, Area, menu, popover, sheet, toast, cx, inField, useLatest, confirm } from '../../core/ui.mjs';
import { removeObject } from '../../core/ui/object.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePlace } from '../../ai/context.mjs';
import { aiReady } from '../../ai/agent.mjs';
import { newSlide, setPath, wordsOf } from './model.mjs';
import { crowded, splitSlide } from './scene.mjs';
import { deckOf, editSlide, insertSlides, removeSlides, duplicate, saveSlides } from './deck.mjs';
import { playDeck, copyDeck } from './list.mjs';
import { Stage } from './stage.mjs';
import { Rail, Overview } from './rail.mjs';
import { Panel, LayoutGrid } from './panel.mjs';
import { SlideForm } from './form.mjs';
import { insertItems, objectKeys } from './free.mjs';

const clamp = (v, n) => Math.max(0, Math.min(n - 1, v));
export function Editor({ id, query = {} }) {
  const deck = deckOf(id), pane = usePane(), phone = pane.size === 'narrow', n = deck.slides.length, [cur, setCur] = useState(() => deck.slides[clamp((+query.at || 1) - 1, n)].id), last = useRef(0), root = useRef();
  const [edit, setEdit] = useState(null), [sel, setSel] = useState([]), [tab, setTab] = useState('');
  let i = deck.slides.findIndex((s) => s.id === cur); if (i < 0) i = clamp(last.current, n); last.current = i;
  const slide = deck.slides[i], pick = (sid) => { setCur(sid); setEdit(null); setSel([]); };
  const ed = {
    id, deck, i, slide, phone, edit, setEdit, sel, setSel, tab, setTab, pick, root,
    go: (k) => pick(deck.slides[clamp(k, n)].id),
    change: (fn, opts) => editSlide(id, slide.id, fn, opts),
    set: (path, v) => editSlide(id, slide.id, (s) => setPath(s, path, v), { label: '改文字', merge: `slides:${slide.id}:${path}` }),
    add: (lay = 'bullets', data) => { const s = newSlide(lay, data); insertSlides(id, [s], i + 1); pick(s.id); return s; },
    copy: () => { const k = duplicate(id, slide.id); pick(store.peek(id).slides[k].id); },
    remove: (ids = [slide.id]) => { const k = i; removeSlides(id, ids); const left = store.peek(id).slides; pick(left[clamp(k, left.length)].id); toast(ids.length > 1 ? `已刪除 ${ids.length} 張` : '已刪除這一張', { undo: true, icon: 'trash' }); },
    split: () => { const parts = splitSlide(deck, i, () => newSlide().id); if (parts.length < 2) return; saveSlides(id, [...deck.slides.slice(0, i), ...parts, ...deck.slides.slice(i + 1)], { label: '拆成幾張' }); toast(`已拆成 ${parts.length} 張`, { undo: true }); },
    play: (at) => { flushEdit(); playDeck(id, at); }
  };
  // 已經開著時又點了別的連結（?at=6）：直接換到那一張
  const landed = useRef(query.at); useEffect(() => { if (query.at === landed.current) return; landed.current = query.at; if (query.at) ed.go(+query.at - 1 || 0); }, [query.at]);
  const flushEdit = () => { if (document.activeElement?.closest?.('.sl-app')) document.activeElement.blur(); setEdit(null); };
  usePlace({ title: `簡報「${titleOf(deck)}」第 ${i + 1} 張`, ids: [id], text: wordsOf(slide, { notes: true }) });
  // 沒有在打字的時候才聽：上下換張、Enter 加一張、Delete 刪除
  const keys = useLatest((e) => {
    const box = root.current; if (!box?.isConnected || e.defaultPrevented || inField(e.target) || document.querySelector('.cz-sheet-w, .cz-pop-w')) return; const own = document.activeElement === document.body || box.contains(document.activeElement); if (!own && !box.closest('.sl-app')?.contains(document.activeElement)) return;
    const cmd = e.metaKey || e.ctrlKey, k = e.key.toLowerCase(), done = () => { e.preventDefault(); e.stopPropagation(); };
    if (e.key === 'F5' || (cmd && e.key === 'Enter')) { done(); return ed.play(e.shiftKey || cmd ? i + 1 : 1); }
    // 從上面的按鈕加完東西，焦點還在按鈕上：選到的東西照樣能搬、能刪，但不要順手刪掉整張
    if (objectKeys(ed, e)) return done(); if (!own && !cmd) return;
    if (cmd && k === 'd') { done(); return ed.copy(); } if (cmd && k === 'm') { done(); return void ed.add(); } if (cmd || e.altKey) return;
    if (e.target.closest?.('button, a, [role=button]') && (e.key === 'Enter' || e.key === ' ')) return;
    const step = { ArrowDown: 1, ArrowRight: 1, PageDown: 1, ArrowUp: -1, ArrowLeft: -1, PageUp: -1 }[e.key];
    if (step) { done(); ed.go(i + step); } else if (e.key === 'Home') { done(); ed.go(0); } else if (e.key === 'End') { done(); ed.go(n - 1); } else if (e.key === 'Enter') { done(); ed.add(); } else if (e.key === 'Delete' || e.key === 'Backspace') { done(); ed.remove(); } else if (e.key === 'Escape') { setSel([]); setTab(''); }
  });
  useEffect(() => { const h = (e) => keys.current(e); addEventListener('keydown', h); return () => removeEventListener('keydown', h); }, []);
  const outline = () => import('./outline-edit.mjs').then((m) => m.editOutline(id));
  const more = () => [
    ...(phone ? [{ label: '總覽', icon: 'squares-four', run: () => overview(ed) }] : []), { label: '改大綱', icon: 'list-bullets', run: outline }, { label: '動畫與自動播放', icon: 'film-strip', run: () => open('motion') }, { label: '演講者視窗', icon: 'presentation-chart', run: () => import('./speaker.mjs').then((m) => m.openSpeaker(id, i)) }, { label: '練習', icon: 'timer', hint: '記下每張花多久', run: () => { flushEdit(); playDeck(id + '', '1&practice=1'); } }, '-',
    { label: '匯出', icon: 'download', run: () => import('./export.mjs').then((m) => m.exportSheet(id, i)) }, { label: '從檔案加入投影片', icon: 'folder-input', run: () => import('./import.mjs').then((m) => m.addFromFile(id, i + 1)) }, { label: '複製一份', icon: 'copy', run: () => copyDeck(deck) }, '-', { label: '刪除簡報', icon: 'trash', danger: true, run: async () => { if (await confirm({ title: `刪除「${titleOf(deck)}」？`, text: '會移到垃圾桶，30 天內可以放回來。', ok: '刪除', danger: true })) { removeObject(deck); pane.back(); } } }
  ];
  const open = (t) => { if (phone) return panelSheet(ed, t); setTab(tab === t ? '' : t); setEdit(null); }, title = html`<div class="sl-title"><${EditText} value=${deck.title} placeholder="未命名的簡報" onSave=${(t) => store.update(id, { title: t }, { label: '改簡報名稱' })} /></div>`, warn = crowded(deck, i);
  const crowd = warn && html`<div class="sl-warn" role="status"><${Icon} n="warning" size=${16} /><span>${warn.text}</span>${warn.split && html`<button type="button" onClick=${ed.split}>拆成兩張以上</button>`}</div>`;
  if (phone) return html`<${Shell} back title=${title} flush more=${more} class="sl-app is-phone" actions=${html`<${Btn} kind="primary" icon="play" onClick=${() => ed.play(i + 1)}>播放</${Btn}>`} foot=${html`<${PhoneNav} ed=${ed} />`}><div class="sl-ph" ref=${root}>
    <div class="sl-ph-view"><${Stage} ed=${ed} /></div>${crowd}
    <div class="sl-ph-tools"><button type="button" onClick=${() => open('layout')}><${Icon} n="layout" />版型</button><button type="button" onClick=${() => open('theme')}><${Icon} n="palette" />主題</button><button type="button" onClick=${() => open('motion')}><${Icon} n="film-strip" />動畫</button><button type="button" onClick=${(e) => menu(e.currentTarget, insertItems(ed))}><${Icon} n="plus-circle" />加東西</button></div>
    <div class="sl-ph-form"><${SlideForm} key=${slide.id} ed=${ed} /><${Notes} ed=${ed} /></div></div></${Shell}>`;
  const wide = pane.size === 'wide', tool = (t, icon, label) => html`<${Btn} kind="plain" icon=${icon} class=${tab === t ? 'is-on' : ''} aria-pressed=${tab === t} aria-label=${label} onClick=${() => open(t)}>${wide && label}</${Btn}>`;
  return html`<${Shell} back title=${title} flush more=${more} class="sl-app" actions=${html`${tool('layout', 'layout', '版型')}${tool('theme', 'palette', '主題')}<${Btn} kind="plain" icon="plus-circle" aria-label="加東西" onClick=${(e) => menu(e.currentTarget, insertItems(ed))}>${wide && '加東西'}</${Btn}><${Btn} kind="primary" icon="play" onClick=${() => ed.play(i + 1)}>播放</${Btn}>`}>
    <div class=${cx('sl-g', tab && 'has-panel')} ref=${root}><${Rail} ed=${ed} /><main class="sl-main"><${Stage} ed=${ed} />${crowd}<${Notes} ed=${ed} /></main>${tab && html`<${Panel} ed=${ed} />`}</div>
  </${Shell}>`;
}
function Notes({ ed }) {
  const [busy, set] = useState(false), write = async () => { set(true); try { const { writeNotes } = await import('./help.mjs'); const t = await writeNotes(wordsOf(ed.slide), ed.deck.title); ed.change((s) => setPath(s, 'notes', [s.notes, t].filter(Boolean).join('\n\n')), { label: '寫備註' }); } catch (e) { toast(e.message, { tone: 'bad' }); } set(false); };
  return html`<div class="sl-notes"><label><span>備註${aiReady() && wordsOf(ed.slide) && html`<button type="button" class="sl-ai" disabled=${busy} onClick=${(e) => { e.preventDefault(); write(); }}><${Icon} n="sparkle" size=${14} />${busy ? '正在寫…' : '寫講稿'}</button>`}</span><${Area} value=${ed.slide.notes || ''} rows=${ed.phone ? 3 : 2} max=${ed.phone ? 320 : 150} placeholder="要講的話，播放時只有你看得到" onInput=${(v) => ed.set('notes', v)} /></label></div>`;
}
/** 手機最下面一列：總覽、前後張、加一張 */
function PhoneNav({ ed }) {
  const n = ed.deck.slides.length;
  return html`<nav class="sl-nav" aria-label="投影片"><${IconBtn} n="squares-four" label="總覽" onClick=${() => overview(ed)} /><span><${IconBtn} n="caret-left" label="上一張" disabled=${!ed.i} onClick=${() => ed.go(ed.i - 1)} /><b aria-live="polite">${ed.i + 1} / ${n}</b><${IconBtn} n="caret-right" label="下一張" disabled=${ed.i >= n - 1} onClick=${() => ed.go(ed.i + 1)} /></span><${IconBtn} n="plus" label="加一張" onClick=${(e) => addMenu(ed, e.currentTarget)} /></nav>`;
}
const overview = (ed) => sheet(({ close }) => html`<${Overview} id=${ed.id} at=${ed.slide.id} onPick=${(sid) => { ed.pick(sid); close(); }} />`, { title: '所有投影片', size: 'l' });
function LiveGrid({ id, close, onAdd }) { const deck = deckOf(id); return deck && html`<div class="sl-pop"><${LayoutGrid} deck=${deck} fresh onPick=${(lay) => { close(); onAdd(lay); }} /></div>`; }
export const addMenu = (ed, anchor) => popover(anchor, ({ close }) => html`<${LiveGrid} id=${ed.id} close=${close} onAdd=${ed.add} />`, { width: 420, cls: 'sl-popover' });
/** 手機上的設定：從下面升起來，改了馬上看到 */
function SheetBody({ id, sid, tab }) { const deck = deckOf(id), i = deck ? deck.slides.findIndex((s) => s.id === sid) : -1; if (i < 0) return null; const slide = deck.slides[i]; return html`<${Panel} bare ed=${{ id, deck, i, slide, phone: true, tab, setTab: () => {}, change: (fn, o) => editSlide(id, sid, fn, o), set: (p, v) => editSlide(id, sid, (s) => setPath(s, p, v), { label: '改文字', merge: `slides:${sid}:${p}` }) }} />`; }
const TITLES = { layout: '版型', theme: '主題', motion: '動畫', content: '內容' };
export const panelSheet = (ed, tab) => sheet(() => html`<${SheetBody} id=${ed.id} sid=${ed.slide.id} tab=${tab} />`, { title: TITLES[tab], size: 'm' });
