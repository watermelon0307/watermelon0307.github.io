// 每一種收藏擺起來的樣子。書插在書架上、唱片露出一點黑膠、電影是一張張海報、漫畫一集一集排開、遊戲是盒裝、跑團是資料夾。
import { html } from '../../core/lib.mjs';
import { link } from '../../core/router.mjs';
import { fmtShort } from '../../core/time.mjs';
import { Icon, cx, toast } from '../../core/ui.mjs';
import { airOf, behind, nextText } from './air.mjs';
import { Cover, toneFor } from './cover.mjs';
import { progressText, setState, step } from './data.mjs';
import { Score, styleOf } from './score.mjs';

export const href = (x) => link('collection', [x.part, x.id]);
export const tap1 = (x, s) => (e) => { e.preventDefault(); e.stopPropagation(); const y = step(x); toast(y.state === 'done' ? `「${x.title}」${s.words.done}了` : `到第 ${y.at} ${s.unit}`, { undo: true, icon: y.state === 'done' ? 'party-popper' : undefined }); };
export const Plus = ({ x, s, big }) => html`<button type="button" class=${cx('cl-plus', big && 'is-big')} aria-label=${`「${x.title}」加一${s.unit}`} onClick=${tap1(x, s)}><${Icon} n="plus" /><span>1</span></button>`;
const countOf = (x) => (x.songs?.length ? `${x.songs.length} 首` : '還沒有歌');
const Lent = ({ x }) => (x.lentTo ? html`<span class="cl-lent"><${Icon} n="hand-helping" />${x.lentTo}</span>` : null);
const Under = ({ x, s, children }) => html`<span class="cl-u"><b>${x.title}</b><small>${children || (s.flat ? countOf(x) : x.state === 'want' ? s.words.want : html`<${Score} n=${x.score} style=${styleOf(s)} />`)}</small></span>`;

/** 書架：讀過的插在架上只看得到書背，在讀的封面朝外，夾著書籤 */
function Spines({ list, s }) {
  return html`<div class="cl-case">${list.map((x) => { const [a, b] = toneFor(x), n = [...x.title].length, thick = Math.max(26, Math.min(54, 20 + (x.total || 220) / 13)), tall = 78 + ([...x.title].reduce((k, c) => k + c.charCodeAt(0), 0) % 19); if (x.state === 'doing') return html`<a key=${x.id} class="cl-face" href=${href(x)} aria-label=${`${x.title}，${progressText(x, s)}`}><${Cover} x=${x} shelf=${s} />${x.total > 0 && html`<i style=${{ '--p': (x.at || 0) / x.total }}><b>${Math.round(((x.at || 0) / x.total) * 100)}%</b></i>`}</a>`;
    return html`<a key=${x.id} class=${cx('cl-sp', x.state === 'want' && 'is-want', x.lentTo && 'is-out')} href=${href(x)} title=${x.title} aria-label=${[x.title, x.creator, s.words[x.state], x.lentTo && `借給${x.lentTo}`].filter(Boolean).join('，')} style=${{ '--a': a, '--b': b, width: `${thick}px`, '--t': (x.lentTo ? 74 : tall) / 100, '--z': n > 9 ? '.72rem' : n > 6 ? '.8rem' : '.9rem' }}>${x.lentTo ? html`<span><b>借給${x.lentTo}</b></span>` : html`<span><b>${x.title}</b></span>${x.creator && tall > 84 && html`<small>${[...x.creator.split(/[・·\s]/).at(-1)].slice(0, 4).join('')}</small>`}`}</a>`; })}</div>`;
}
const Posters = ({ list, s }) => html`<div class="cl-posters">${list.map((x) => html`<a key=${x.id} href=${href(x)}><${Cover} x=${x} shelf=${s} /><${Under} x=${x} s=${s} /><${Lent} x=${x} /></a>`)}</div>`;
const Sleeves = ({ list, s }) => html`<div class="cl-sleeves">${list.map((x) => html`<a key=${x.id} href=${href(x)} class=${cx(x.state === 'doing' && 'is-play')} style=${{ '--tone': toneFor(x)[0] }}><span class="cl-disc" /><${Cover} x=${x} shelf=${s} /><${Under} x=${x} s=${s}>${s.flat ? countOf(x) : x.creator || s.words[x.state]}</${Under}></a>`)}</div>`;
const Cases = ({ list, s }) => html`<div class="cl-cases">${list.map((x) => html`<a key=${x.id} href=${href(x)}><${Cover} x=${x} shelf=${s} /><${Under} x=${x} s=${s}>${[progressText(x, s), x.state === 'done' ? '' : s.words[x.state]].filter(Boolean).join('・') || html`<${Score} n=${x.score} style=${styleOf(s)} />`}</${Under}><${Lent} x=${x} /></a>`)}</div>`;
/** 追番：一格就是一集，看過的塗滿，播出還沒看的留框 */
export function Cells({ x, unit, max = 26 }) { const air = airOf(x), total = x.total || Math.max(x.at || 0, air?.latest || 0) + 3; if (total > max) return html`<span class="cl-line" role="img" aria-label=${`${x.at || 0} / ${x.total || '?'} ${unit}`}><i style=${{ width: `${Math.min(100, ((x.at || 0) / total) * 100)}%` }} /></span>`; return html`<span class="cl-cells" role="img" aria-label=${`${x.at || 0} / ${x.total || '?'} ${unit}`}>${Array.from({ length: total }, (_, i) => html`<i key=${i} class=${i < (x.at || 0) ? 'is-on' : air?.latest && i < air.latest ? 'is-out' : ''} />`)}</span>`; }
function Keys({ list, s }) {
  return html`<div class="cl-keys">${list.map((x) => { const a = airOf(x), late = behind(x), live = ['doing', 'want'].includes(x.state); return html`<a key=${x.id} href=${href(x)} class=${cx(x.state !== 'doing' && 'is-still')}><${Cover} x=${x} shelf=${s} /><span class="cl-k"><b>${x.title}</b><small>${x.state === 'doing' ? [progressText(x, s), late > 0 && `還有 ${late} 集沒看`].filter(Boolean).join('・') : s.words[x.state]}${x.state === 'done' && x.score ? html` <${Score} n=${x.score} style=${styleOf(s)} />` : ''}</small>${live && a && html`<small class="cl-next"><${Icon} n="clock" />${nextText(a) || s.words[x.state]}</small>`}${x.state === 'doing' && html`<${Cells} x=${x} unit=${s.unit} />`}</span>${x.state === 'doing' && html`<${Plus} x=${x} s=${s} />`}</a>`; })}</div>`;
}
/** 漫畫：封面後面跟著一排小書背，看到哪裡顏色就到哪裡 */
function Volumes({ list, s }) {
  return html`<div class="cl-vols">${list.map((x) => { const books = Math.max(1, Math.min(24, Math.ceil((x.total || x.at || 1) / 9))), read = x.total ? (x.at || 0) / x.total : x.state === 'done' ? 1 : 0.5, [a, b] = toneFor(x); return html`<a key=${x.id} href=${href(x)}><${Cover} x=${x} shelf=${s} /><span class="cl-v"><span class="cl-vs" aria-hidden="true" style=${{ '--a': a, '--b': b }}>${Array.from({ length: books }, (_, i) => html`<i key=${i} class=${(i + 0.5) / books <= read ? 'is-on' : ''}><b>${i + 1}</b></i>`)}</span><b>${x.title}</b><small>${[progressText(x, s), x.state !== 'doing' && s.words[x.state]].filter(Boolean).join('・')}</small></span>${x.state === 'doing' && html`<${Plus} x=${x} s=${s} />`}</a>`; })}</div>`;
}
const Folders = ({ list, s }) => html`<div class="cl-folders">${list.map((x) => { const last = x.plays?.at(-1); return html`<a key=${x.id} href=${href(x)} style=${{ '--a': toneFor(x)[0], '--b': toneFor(x)[1] }}><i>${x.creator || 'TRPG'}</i><span><b>${x.title}</b><small>${[s.words[x.state], progressText(x, s)].filter(Boolean).join('・')}</small>${last && html`<p>${last.date ? fmtShort(last.date) + '　' : ''}${last.note || ''}</p>`}${(x.chars || []).length > 0 && html`<em>${x.chars.slice(0, 4).map((c) => html`<u key=${c.id}>${c.name}</u>`)}</em>`}</span></a>`; })}</div>`;
const site = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const Links = ({ list, s }) => html`<div class="cl-links">${list.map((x) => html`<div key=${x.id} class=${cx(x.state === 'done' && 'is-done')}><button type="button" role="checkbox" aria-checked=${x.state === 'done'} aria-label=${`「${x.title}」${s.words.done}`} onClick=${() => { setState(x, x.state === 'done' ? 'want' : 'done'); toast(x.state === 'done' ? s.words.want : s.words.done, { undo: true }); }}>${x.state === 'done' && html`<${Icon} n="check" />`}</button><a href=${href(x)}><b>${x.title}</b><small>${[x.creator || site(x.url), x.review].filter(Boolean).join('・')}</small></a>${x.url && html`<a class="cl-go" href=${x.url} target="_blank" rel="noopener noreferrer" aria-label=${`打開「${x.title}」的網頁`}><${Icon} n="external-link" /></a>`}</div>`)}</div>`;

const HOW = { spine: Spines, poster: Posters, sleeve: Sleeves, case: Cases, key: Keys, volume: Volumes, folder: Folders, link: Links };
/** look：real 照它本來的樣子、covers 一律封面、list 一行一件 */
export function Shelf({ list, s, look = 'real' }) { const View = look === 'covers' ? Posters : look === 'list' ? Rows : HOW[s.shape] || Posters; return html`<${View} list=${list} s=${s} />`; }
const Rows = ({ list, s }) => html`<div class="cl-rows">${list.map((x) => html`<a key=${x.id} href=${href(x)}><${Cover} x=${x} shelf=${s} /><span><b>${x.title}</b><small>${[x.creator, x.year].filter(Boolean).join('・')}</small></span><span class="cl-rs"><${Score} n=${x.score} style=${styleOf(s)} /><small>${s.flat ? countOf(x) : progressText(x, s) || s.words[x.state]}</small></span></a>`)}</div>`;
