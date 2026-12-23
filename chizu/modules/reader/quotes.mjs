// 摘句：所有書裡畫過的句子，照書排在一起。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { has } from '../../core/find.mjs';
import { go } from '../../core/router.mjs';
import { Page, Search, Empty, IconBtn, Chip, useMore } from '../../core/ui.mjs';
import { isExcerpt, byPlace, markHash, markPlace, COLORS } from './data.mjs';
import { MarkList } from './select.mjs';
import { marksMenu } from './panels.mjs';
import { Cover, hashOf } from './shelf.mjs';

export default function Quotes({ tabs }) {
  const [q, setQ] = useState(''), [color, setColor] = useState(''), every = store.all('mark').filter((m) => isExcerpt(m) && store.peek(m.bookId) && !store.peek(m.bookId).deletedAt), used = COLORS.filter(([c]) => every.some((m) => m.color === c));
  const list = every.filter((m) => (!color || m.color === color) && has([m.text, m.note, titleOf(store.peek(m.bookId)), m.where], q)), by = new Map(); for (const m of list) (by.get(m.bookId) || by.set(m.bookId, []).get(m.bookId)).push(m);
  const latest = (l) => l.reduce((x, m) => (m.createdAt > x ? m.createdAt : x), ''), groups = [...by].map(([id, l]) => ({ b: store.peek(id), l: l.sort(byPlace), at: latest(l) })).sort((a, b) => (a.at < b.at ? 1 : -1)), [n, mark] = useMore(groups.length, 12);
  return html`<${Page} title="閱讀" tabs=${tabs}>${!every.length ? html`<${Empty} icon="quote" title="還沒有摘句" text="讀書時選取一段話，標上顏色就會收在這裡。" />` : html`<div class="qt">
    ${every.length > 6 && html`<${Search} value=${q} onInput=${setQ} placeholder="找一句話" />`}${used.length > 1 && html`<div class="qt-c" role="group" aria-label="照顏色看">${used.map(([c, name]) => html`<${Chip} key=${c} on=${color === c} class=${'t-' + c} onClick=${() => setColor(color === c ? '' : c)}><i />${name}色</${Chip}>`)}</div>`}
    ${groups.slice(0, n).map(({ b, l }) => html`<section key=${b.id}><div class="qt-b"><${Cover} b=${b} /><h2><a href=${hashOf(b)}>${titleOf(b)}</a><small>${[b.author, l.length + ' 處'].filter(Boolean).join('・')}</small></h2><${IconBtn} n="ellipsis" label=${`匯出《${titleOf(b)}》的摘句`} onClick=${(e) => marksMenu(e, l, b)} /></div><${MarkList} marks=${l} showDay groupOf=${(m) => m.where || (m.page ? markPlace(m) : '')} onOpen=${(m) => go(markHash(m))} /></section>`)}${mark}
    ${!groups.length && html`<${Empty} small icon="quote" title="沒有找到" text="換個字，或把顏色篩選拿掉。" />`}</div>`}</${Page}>`;
}
