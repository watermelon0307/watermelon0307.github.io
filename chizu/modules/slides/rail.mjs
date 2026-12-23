// 左邊的縮圖：點了換張、拖曳換順序、右鍵或長按有更多動作。分節是一行小標，可以收起來。
import { html, useRef, useEffect, useState, useMemo } from '../../core/lib.mjs';
import { Btn, Icon, EditText, menu, prompt, useSort, usePress, cx, toast } from '../../core/ui.mjs';
import { justDragged } from '../../core/ui/sort.mjs';
import { deckOf, saveSlides, moveSlide, setSection, removeSlides, duplicate, editSlide } from './deck.mjs';
import { sectionsOf, nameOf, copySlide } from './model.mjs';
import { crowded } from './scene.mjs';
import { Thumb } from './page.mjs';
import { addMenu } from './editor.mjs';

const move = (id, sid, to) => { const o = deckOf(id); saveSlides(id, moveSlide(o.slides, sid, to), { label: '搬動投影片' }); };
export const slideMenu = (id, s, i, { pick, add } = {}) => [
  { label: '複製一張', icon: 'copy', run: () => { const k = duplicate(id, s.id); pick?.(deckOf(id).slides[k].id); } }, add && { label: '在後面加一張', icon: 'plus', run: () => add(i) },
  { label: s.skip ? '播放時要出現' : '播放時跳過', icon: s.skip ? 'eye' : 'eye-slash', run: () => editSlide(id, s.id, (x) => { const n = { ...x }; if (n.skip) delete n.skip; else n.skip = true; return n; }, { label: '跳過投影片' }) },
  s.sec ? { label: '改節名', icon: 'pencil', run: () => nameSection(id, s) } : { label: '從這張開始分節', icon: 'bookmark', run: () => nameSection(id, s) }, s.sec && { label: '取消分節', icon: 'x', run: () => setSection(id, s.id, '') },
  { label: '搬到最前面', icon: 'arrow-line-up', disabled: !i, run: () => move(id, s.id, 0) }, { label: '搬到最後面', icon: 'arrow-line-down', run: () => move(id, s.id, deckOf(id).slides.length - 1) }, '-',
  { label: '刪除', icon: 'trash', danger: true, run: () => { removeSlides(id, [s.id]); toast('已刪除這一張', { undo: true, icon: 'trash' }); } }
].filter(Boolean);
async function nameSection(id, s) { const t = await prompt({ title: '這一節叫什麼', value: s.sec || '', placeholder: '例如：問題、做法、結論' }); if (t?.trim()) setSection(id, s.id, t.trim()); }

function Cell({ deck, s, i, on, onPick, onMenu, w }) {
  const ref = useRef(), press = usePress(onMenu, () => { if (!justDragged()) onPick(s.id); }), warn = crowded(deck, i);
  useEffect(() => { if (on) ref.current?.scrollIntoView({ block: 'nearest' }); }, [on]);
  return html`<div class=${cx('sl-cell', on && 'is-on', s.skip && 'is-skip')} data-id=${s.id} ref=${ref}><span class="sl-no">${i + 1}${s.skip && html`<${Icon} n="eye-slash" size=${13} title="播放時跳過" />`}${warn && html`<i class="sl-dot" title=${warn.text} />`}</span><button type="button" aria-label=${`第 ${i + 1} 張：${nameOf(s, i)}`} aria-current=${on ? 'true' : undefined} ...${press}><${Thumb} deck=${deck} i=${i} w=${w} /></button></div>`;
}
/** 依分節排好的縮圖；左欄和手機總覽共用 */
function Cells({ deck, at, axis, onPick, extra, w }) {
  const ref = useRef(), secs = useMemo(() => sectionsOf(deck.slides), [deck.slides]), [shut, setShut] = useState({}), named = secs.some((x) => x.name);
  useSort(ref, { onSort: ({ id, to, index }) => { const sec = secs[+to] || secs[0], before = deck.slides.slice(0, sec.from).filter((s) => s.id !== id).length; saveSlides(deck.id, moveSlide(deck.slides, id, before + index), { label: '搬動投影片' }); } });
  const more = (s, i) => (e) => menu(e, slideMenu(deck.id, s, i, extra));
  return html`<div class="sl-cells" ref=${ref}>${secs.map((x, k) => html`<section key=${x.id}>${named && html`<h3 class="sl-sec"><button type="button" aria-expanded=${!shut[x.id]} aria-label=${shut[x.id] ? '展開' : '收起來'} onClick=${() => setShut({ ...shut, [x.id]: !shut[x.id] })}><${Icon} n=${shut[x.id] ? 'caret-right' : 'caret-down'} size=${14} /></button>${x.own ? html`<${EditText} value=${x.name} onSave=${(t) => setSection(deck.id, x.id, t)} />` : html`<span>${x.name || '開頭'}</span>`}<small>${x.to - x.from + 1}</small></h3>`}${!shut[x.id] && html`<div class="sl-cells-l" data-list=${k} data-axis=${axis}>${deck.slides.slice(x.from, x.to + 1).map((s, j) => html`<${Cell} key=${s.id} deck=${deck} s=${s} i=${x.from + j} on=${s.id === at} w=${w} onPick=${onPick} onMenu=${more(s, x.from + j)} />`)}</div>`}</section>`)}</div>`;
}
export function Rail({ ed }) {
  return html`<aside class="sl-rail" aria-label="投影片"><div class="sl-rail-s"><${Cells} deck=${ed.deck} at=${ed.slide.id} onPick=${ed.pick} extra=${{ pick: ed.pick, add: (i) => { ed.go(i); ed.add(); } }} /></div><${Btn} icon="plus" block onClick=${(e) => addMenu(ed, e.currentTarget)}>加一張</${Btn}></aside>`;
}
export function Overview({ id, at, onPick }) { const deck = deckOf(id); return deck && html`<div class="sl-all"><${Cells} deck=${deck} at=${at} axis="grid" onPick=${onPick} extra=${{}} /></div>`; }
export { copySlide };
