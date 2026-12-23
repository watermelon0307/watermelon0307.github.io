// 書架：一本一本的手帳，和每年一本的年度小冊。
import { html, useRef } from '../../core/lib.mjs';
import { Page, IconBtn, Icon, menu, toast, confirm, prompt, useSize } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { today } from '../../core/time.mjs';
import { Tabs } from './view.mjs';
import { Cover, designCover, askBook } from './cover.mjs';
import { books, mainBook, pagesIn, allPages, isBlank } from './data.mjs';
import { isShut, shutBook } from './shut.mjs';
import { askLock, askOpen, askUnlock } from './lock.mjs';
import { saveBook } from './share.mjs';
import { yearBook } from './report.mjs';

export const yearsOf = () => { const m = new Map(); for (const p of allPages()) if (!p.report && !isBlank(p) && p.date <= today()) { const y = p.date.slice(0, 4); m.set(y, (m.get(y) || 0) + 1); } return [...m].sort((a, b) => b[0].localeCompare(a[0])); };

export default function Shelf() {
  const pane = usePane(), list = books(), cur = mainBook(), box = useRef(), { w } = useSize(box), cols = w < 420 ? 2 : Math.max(3, Math.floor((w + 28) / 188)), cw = Math.floor(Math.min(172, (w - (cols - 1) * 28) / cols)), years = yearsOf();
  const open = async (b) => { if (isShut(b) && !(await askOpen(b.id))) return; pane.go('#/journal/book/' + b.id); };
  const move = (b, d) => { const l = list.slice(), i = l.indexOf(b), j = i + d; [l[i], l[j]] = [l[j], l[i]]; store.tx('換順序', () => l.forEach((x, n) => store.update(x.id, { order: n }, { keepTime: true }))); };
  const drop = async (b) => { const n = pagesIn(b.id).length; if (!(await confirm({ title: `刪除「${b.title}」？`, text: n ? `裡面的 ${n} 頁會一起放進垃圾桶，之後還找得回來。` : '會放進垃圾桶，之後還找得回來。', ok: '刪除', danger: true }))) return; store.tx('刪除手帳本', () => { store.remove(pagesIn(b.id).map((p) => p.id)); store.remove([b.id]); }); toast(`刪掉「${b.title}」了`, { undo: true }); };
  const more = (e, b) => { const i = list.indexOf(b), shut = isShut(b); return menu(e.currentTarget, [!shut && { icon: 'palette', label: '設計封面', run: () => designCover(b) }, { icon: 'pencil-line', label: '改名', run: async () => { const v = await prompt({ title: '本子的名字', value: b.title }); if (v?.trim()) store.update(b.id, { title: v.trim().slice(0, 40) }, { label: '改名' }); } }, b.id !== cur?.id && !b.report && { icon: 'bookmark', label: '以後寫在這一本', run: () => { settings.set('journal.book', b.id); toast(`以後寫在「${b.title}」`); } }, !shut && { icon: 'file-down', label: '存成 PDF', run: () => saveBook(b) }, i > 0 && { icon: 'arrow-left', label: '往前移', run: () => move(b, -1) }, i < list.length - 1 && { icon: 'arrow-right', label: '往後移', run: () => move(b, 1) },
    !b.lock && { icon: 'lock-keyhole', label: '上鎖', run: () => askLock(b.id) }, b.lock && !shut && { icon: 'lock-keyhole', label: '現在鎖起來', run: () => { shutBook(b.id); toast('鎖好了'); } }, b.lock && { icon: 'lock-open', label: '不再上鎖', run: () => askUnlock(b.id) }, !shut && { icon: 'trash', label: '刪除', danger: true, run: () => drop(b) }]); };
  const item = (key, cover, name, sub, onClick, extra) => html`<div class="jn-bk" key=${key}><button type="button" class="jn-bk-b" onClick=${onClick}>${cover}<b>${name}</b><small>${sub}</small></button>${extra}</div>`;
  return html`<${Page} title="書架" tabs=${html`<${Tabs} at="shelf" />`} more=${[{ icon: 'plus', label: '新的一本', run: askBook }, { icon: 'import', label: '從餘溫帶進來', run: async () => (await import('./bring.mjs')).askBring() }, { icon: 'sliders-horizontal', label: '手帳設定', run: () => pane.go('#/settings/journal') }]}>
    <div class="jn-shelf" ref=${box} style=${{ '--n': cols }}>${w > 0 && html`${list.map((b) => { const n = pagesIn(b.id).filter((p) => !isBlank(p)).length, shut = isShut(b); return item(b.id, html`<${Cover} book=${b} w=${cw} lock=${shut} />`, html`${b.lock && html`<${Icon} n=${shut ? 'lock-keyhole' : 'lock-open'} size=${14} />`}${b.title}`, shut ? '鎖著' : `${n} 頁${b.id === cur?.id && list.length > 1 ? '・正在寫' : ''}`, () => open(b), html`<${IconBtn} n="dots-three" size="s" label=${`「${b.title}」的選項`} onClick=${(e) => more(e, b)} />`); })}
      ${item('new', html`<span class="jn-new" style=${{ width: cw + 'px', height: cw * 1.4 + 'px' }}><${Icon} n="plus" size=${24} /></span>`, '新的一本', '\u00a0', askBook)}`}</div>
    ${years.length > 0 && w > 0 && html`<section class="jn-years"><h2>年度小冊</h2><div class="jn-shelf" style=${{ '--n': cols }}>${years.map(([y, n]) => item(y, html`<${Cover} book=${yearBook(y)} w=${cw} />`, `${y} 年`, `從 ${n} 頁整理出來`, () => pane.go('#/journal/report/' + y)))}</div></section>`}</${Page}>`;
}
