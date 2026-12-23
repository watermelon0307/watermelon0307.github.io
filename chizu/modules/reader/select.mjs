// 選到字之後的工具列、點到畫線的小視窗、畫線清單。閱讀器和 PDF 工作室共用。
import { html, useState, useEffect, useRef, useLayoutEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { Btn, IconBtn, Icon, Seg, Area, menu, popover, toast, copyText, isTouch, cx, loadCSS } from '../../core/ui.mjs';
import { fmtRelDay } from '../../core/time.mjs';
import { COLORS, markPlace } from './data.mjs';
loadCSS(new URL('./marks.css', import.meta.url).href);
export const oops = (e) => toast(/[\u4e00-\u9fff]/.test(e?.message || '') ? e.message : '沒有做成，再試一次。', { tone: 'bad' });

export const Colors = ({ value, onPick }) => html`<div class="mk-cs" role="group" aria-label="顏色">${COLORS.map(([c, n]) => html`<button type="button" key=${c} class=${cx('mk-c', 't-' + c, value === c && 'is-on')} aria-label=${n + '色'} aria-pressed=${value === c} onClick=${() => onPick(c)}><i /></button>`)}</div>`;

/** 選取範圍變了就問 read(selection) 選到什麼；等手停下來才顯示，拖的時候不會一直閃 */
export function useSelection(read, on = true) {
  const [at, set] = useState(null), f = useRef(read); f.current = read;
  useEffect(() => {
    if (!on) return; let t = 0; const look = () => { const s = getSelection(); set(s && !s.isCollapsed && s.rangeCount ? f.current(s) : null); }, later = () => { clearTimeout(t); t = setTimeout(look, 220); };
    document.addEventListener('selectionchange', later); return () => { clearTimeout(t); document.removeEventListener('selectionchange', later); };
  }, [on]);
  return [at, () => { getSelection()?.removeAllRanges(); set(null); }];
}

/** 加進詞庫：帶上那一句當例句 */
async function toLexicon(at) { const { openWord } = await import('../lexicon/word.mjs'), { guessLang } = await import('../lexicon/words.mjs'); openWord(null, { title: at.text.trim().slice(0, 60), lang: guessLang(at.text), examples: at.sentence ? [{ text: at.sentence, translation: '' }] : [], source: at.source || '' }); }
export const translate = async (text, spot) => { try { const { openTranslate } = await import('../translate/quick.mjs'); openTranslate({ text, anchor: spot }); } catch (e) { oops(e); } };
export async function toCard(text, back = '') { const { openCardEditor } = await import('../cards/index.mjs'); openCardEditor({ front: back, back: text }); }

/** at：{ text, rect, sentence, source }；onMark(type, color)；onNote()；more：額外的選單項目 */
export function SelectBar({ at, onMark, onNote, more = [], strike = false }) {
  const ref = useRef(), [pos, setPos] = useState(null), touch = isTouch.value, color = settings.get('reader.color', 'cheese');
  useLayoutEffect(() => { if (touch || !ref.current) return; const w = ref.current.offsetWidth, h = ref.current.offsetHeight, r = at.rect; setPos({ left: Math.max(8, Math.min(innerWidth - w - 8, (r.left + r.right) / 2 - w / 2)) + 'px', top: (r.top - h - 10 > 8 ? r.top - h - 10 : Math.min(innerHeight - h - 8, r.bottom + 10)) + 'px' }); }, [at, touch]);
  const spot = { x: (at.rect.left + at.rect.right) / 2, y: at.rect.bottom + 6 }, short = at.text.trim().length <= 60;
  const others = (e) => menu(e, [...(strike ? [{ label: '刪除線', icon: 'strikethrough', run: () => onMark('strike', color) }] : []), ...(short ? [{ label: '加入詞庫', icon: 'book-a', run: () => toLexicon(at).catch(oops) }] : []), { label: '做成卡片', icon: 'cards', run: () => toCard(at.text.trim()).catch(oops) }, ...more]);
  const act = (icon, label, run) => html`<button type="button" class="mk-act" onClick=${run} aria-label=${label}><${Icon} n=${icon} /><span>${label}</span></button>`;
  return html`<div ref=${ref} class=${cx('mk-bar', touch && 'is-touch')} style=${touch ? null : pos || { visibility: 'hidden' }} role="toolbar" aria-label="選取的文字" onPointerDown=${(e) => e.preventDefault()}>
    <${Colors} onPick=${(c) => { settings.set('reader.color', c); onMark('highlight', c); }} /><i class="mk-sep" /><${IconBtn} n="underline" label="畫底線" onClick=${() => onMark('underline', color)} />
    <div class="mk-acts">${act('message-square-text', '眉批', onNote)}${act('copy', '複製', () => { copyText(at.text); toast('複製好了', { icon: 'check' }); })}${act('languages', short ? '查詞' : '翻譯', () => translate(at.text, spot))}${act('ellipsis', '更多', others)}</div></div>`;
}

/** 點到一處畫線：換顏色、寫眉批、刪掉 */
export function openMark(id, { anchor, focus = false, onGone } = {}) {
  return popover(anchor, ({ close }) => html`<${MarkCard} id=${id} close=${close} focus=${focus} onGone=${onGone} />`, { width: 340 });
}
function MarkCard({ id, close, focus, onGone }) {
  const m = store.get(id), [note, setNote] = useState(m?.note || ''), box = useRef(), saved = useRef(m?.note || '');
  useEffect(() => { if (focus) box.current?.querySelector('textarea')?.focus(); }, []);
  const keep = () => { const v = note.trim(); if (v !== String(saved.current).trim() && store.peek(id) && !store.peek(id).deletedAt) { saved.current = v; store.update(id, { note: v }, { label: '寫眉批' }); } }, last = useRef(keep); last.current = keep; useEffect(() => () => last.current(), []);
  if (!m || m.deletedAt) return null; const line = ['highlight', 'underline', 'strike'].includes(m.type), drop = () => { saved.current = note.trim(); store.remove(id, { label: '刪掉畫線' }); close(); onGone?.(); toast('刪掉了', { undo: true }); };
  return html`<div class=${cx('mk-pop', 't-' + (m.color || 'cheese'))} ref=${box}>${m.text && html`<blockquote>${m.text}</blockquote>`}
    <div class="mk-r"><${Colors} value=${m.color} onPick=${(color) => store.update(id, { color }, { label: '換顏色' })} /><span class="is-end" />${line && html`<${Seg} size="s" label="樣式" value=${m.type} onChange=${(type) => store.update(id, { type }, { label: '換樣式' })} options=${[{ v: 'highlight', icon: 'highlighter', title: '螢光筆' }, { v: 'underline', icon: 'underline', title: '底線' }, ...(m.page ? [{ v: 'strike', icon: 'strikethrough', title: '刪除線' }] : [])]} />`}</div>
    <${Area} rows=${3} auto value=${note} onInput=${setNote} placeholder=${m.type === 'note' ? '寫在這裡' : '寫一句想法'} aria-label="眉批" />
    <div class="mk-r">${m.text && html`<${Btn} size="s" icon="copy" onClick=${() => { copyText(m.text); toast('複製好了', { icon: 'check' }); }}>複製</${Btn}><${Btn} size="s" icon="cards" onClick=${() => { close(); toCard(m.text, note.trim()).catch(oops); }}>做成卡片</${Btn}>`}<${IconBtn} n="trash-2" label="刪掉" class="is-end" onClick=${drop} /><${Btn} size="s" kind="soft" onClick=${() => { keep(); close(); }}>好</${Btn}></div></div>`;
}
const KIND = { ink: '手寫', box: '方框', arrow: '箭頭', stamp: '圖章', sign: '簽名', note: '便條', bookmark: '書籤' };
/** 畫線清單。groupOf(m) 給分組的名字；onOpen(m) 跳過去 */
export function MarkList({ marks, groupOf, onOpen, now, showDay }) {
  let last = null; const row = (m) => { const g = groupOf?.(m), head = g && g !== last; last = g || last; return html`${head && html`<div class="mk-group" key=${'g' + m.id}>${g}</div>`}<button type="button" key=${m.id} class=${cx('mk-it', 't-' + (m.color || 'cheese'), m.type === 'underline' && 'is-u', m.type === 'strike' && 'is-s', now === m.id && 'is-on')} onClick=${() => onOpen(m)} onContextMenu=${(e) => { e.preventDefault(); openMark(m.id, { anchor: { x: e.clientX, y: e.clientY } }); }}><i /><span>${(m.text || !m.note) && html`<b>${m.text || m.stamp?.text || KIND[m.type]}</b>`}${m.note && html`<p>${m.note}</p>`}${(showDay || !groupOf) && html`<small>${[!groupOf && markPlace(m), showDay && fmtRelDay(m.createdAt)].filter(Boolean).join('・')}</small>`}</span><span class="cz-ib is-quiet" role="button" tabindex="0" aria-label="編輯" title="編輯" onClick=${(e) => { e.stopPropagation(); openMark(m.id, { anchor: e.currentTarget }); }} onKeyDown=${(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); openMark(m.id, { anchor: e.currentTarget }); } }}><${Icon} n="ellipsis" /></span></button>`; };
  return html`<div class="mk-list">${marks.map(row)}</div>`;
}
