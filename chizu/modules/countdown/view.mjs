// 倒數：一張一張的日子，數字最大
import { html, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { today, addDays, toDate, WEEK } from '../../core/time.mjs';
import { nextFestival } from '../../cal/lunar.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Page, Btn, IconBtn, Icon, Img, Empty, Section, Clamp, Relations, menu, objectMenu, usePress, useNow, toast, cx, loadCSS } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { look, sayOf, isOver, milestones, spanText, lunarLine, turnText } from './days.mjs';
import { openEdit } from './edit.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const num = (n) => n.toLocaleString('en-US');
export const dateText = (d) => { const x = toDate(d); if (!x) return '還沒選日子'; const y = x.getFullYear() === new Date().getFullYear() ? '' : x.getFullYear() + '年'; return `${y}${x.getMonth() + 1}月${x.getDate()}日 週${WEEK[x.getDay()]}`; };
const lunarOf = (c, l) => (c.lunar || c.festival ? lunarLine(l.target) : '');
const share = async (c) => (await import('./share.mjs')).openShare(c);

// 數字和前後的字：還有 128 天
export const Days = ({ c, l }) => html`<p class="cd-n">${l.dir === 'today' ? html`<b class="is-now">今天</b>` : html`<span>${sayOf(c, l)}</span><b data-len=${String(num(l.days)).length}>${num(l.days)}</b><span>天</span>`}</p>`;
export const tint = (c) => ({ '--c': c.color || '#F2B5BC' });

function Tile({ c, l, big }) {
  const press = usePress((at) => menu(at, cardMenu(c), { title: titleOf(c) }));
  return html`<a href=${'#/countdown/' + c.id} class=${cx('cd-t', big && 'is-big', c.cover && 'has-pic', isOver(c, l) && 'is-over')} style=${tint(c)} ...${press}>
    ${c.cover && html`<${Img} id=${c.cover} class="cd-pic" />`}
    <span class="cd-tx"><b>${titleOf(c)}</b><small>${[dateText(l.target), l.years && turnText(c, l.years), big && lunarOf(c, l)].filter(Boolean).join('・')}</small></span>
    <${Days} c=${c} l=${l} />
  </a>`;
}
const cardMenu = (c) => objectMenu(c, { extra: [{ label: '修改', icon: 'pencil-simple', run: () => openEdit(c.id) }, { label: '做成圖片', icon: 'image', run: () => share(c) }], hide: ['rename', 'dup', 'copy', 'tags'] });

// 還沒有倒數時，一鍵放一個常用的
function Quick() {
  const list = useMemo(() => ['跨年夜', '春節', '情人節', '母親節', '中秋節', '聖誕節'].map((n) => ({ n, d: nextFestival(n, addDays(today(), 1)) })).filter((x) => x.d).sort((a, b) => a.d.localeCompare(b.d)).slice(0, 3), []);
  const add = (f) => { const o = store.create('countdown', { title: f.n, mode: 'yearly', festival: f.n, date: today(), color: '#FFD66B' }, { label: '加倒數' }); toast(`「${o.title}」加好了`, { undo: true }); };
  return html`<div class="cd-q"><${Btn} kind="primary" icon="plus" onClick=${() => openEdit()}>加一個日子</${Btn}><div class="cz-chips">${list.map((f) => html`<button type="button" class="cz-chip" key=${f.n} onClick=${() => add(f)}><span>${f.n}</span></button>`)}</div></div>`;
}
function Home() {
  const pane = usePane(); useNow(60000); const T = today(), all = store.all('countdown', { archived: false }).map((c) => ({ c, l: look(c, T) }));
  const far = ({ c, l }) => (c.pinned ? -1e6 : 0) + (isOver(c, l) ? 5e5 + l.days : c.mode === 'since' ? 4e5 - l.days / 1e3 : l.days), list = [...all].sort((a, b) => far(a) - far(b)), live = list.filter((x) => !isOver(x.c, x.l)), over = list.filter((x) => isOver(x.c, x.l));
  usePlace({ title: '倒數', ids: all.map((x) => x.c.id), text: () => list.map(({ c, l }) => `${titleOf(c)}：${sayOf(c, l)}${l.days} 天（${l.target}）`).join('\n') });
  const kept = store.all('countdown').filter((c) => c.archived).length;
  return html`<${Page} title="倒數" class="cd" wide=${pane.size === 'wide' && list.length > 3} actions=${all.length > 0 && html`<${IconBtn} n="plus" label="加一個日子" onClick=${() => openEdit()} />`} more=${kept ? [{ label: `收起來的 ${kept} 個`, icon: 'archive', run: () => pane.go('#/countdown/kept') }] : null}>
    ${!all.length && html`<${Empty} art=${html`<${Chizu} state="wait" size=${120} label="" />`} title="有在等的日子嗎" text="考試、旅行、生日，或從某一天算到今天。" action=${html`<${Quick} />`} />`}
    <div class=${cx('cd-g', 'is-' + pane.size)}>${live.map((x, i) => html`<${Tile} key=${x.c.id} ...${x} big=${!i} />`)}</div>
    ${over.length > 0 && html`<${Section} title="過去的" class="cd-past"><div class=${cx('cd-g', 'is-' + pane.size)}>${over.map((x) => html`<${Tile} key=${x.c.id} ...${x} />`)}</div></${Section}>`}
  </${Page}>`;
}
function Kept() {
  const list = store.all('countdown').filter((c) => c.archived), T = today();
  return html`<${Page} title="收起來的" back class="cd">${list.length ? html`<div class="cd-g is-narrow">${list.map((c) => html`<${Tile} key=${c.id} c=${c} l=${look(c, T)} />`)}</div>` : html`<${Empty} icon="archive" title="這裡是空的" text="過去的日子可以收進來。" />`}</${Page}>`;
}

const Fact = ({ icon, name, children }) => html`<div class="cd-f"><${Icon} n=${icon} /><dt>${name}</dt><dd>${children}</dd></div>`;
const remindText = (c) => (!c.remind?.length ? '不提醒' : c.mode === 'since' ? `整數日 ${c.time}` : c.remind.map((n) => (n === 0 ? '當天' : n === 7 ? '前一週' : n === 30 ? '前一個月' : `前 ${n} 天`)).join('、') + ' ' + c.time);
function One({ id }) {
  const c = store.get(id); useNow(60000); const T = today(), l = c && look(c, T);
  usePlace(c ? { title: titleOf(c), ids: [id], text: `${titleOf(c)}：${sayOf(c, l)} ${l.days} 天（${l.target}）` } : null);
  if (!c || c.deletedAt) return html`<${Page} title="倒數" back><${Empty} icon="hourglass" title="這個倒數不在了" text="可能已經移到垃圾桶。" action=${html`<a class="cz-btn is-soft" href="#/countdown"><span>看其他的</span></a>`} /></${Page}>`;
  const round = milestones(c, T), over = isOver(c, l), up = (x, label) => { store.update(id, x, { label }); toast(label, { undo: true }); };
  return html`<${Page} title="" back class="cd cd-one" actions=${html`<${IconBtn} n="image-down" label="做成圖片" onClick=${() => share(c)} /><${IconBtn} n="pencil-simple" label="修改" onClick=${() => openEdit(id)} />`} more=${() => cardMenu(c)}>
    <div class="cd-o"><article class=${cx('cd-t is-hero', c.cover && 'has-pic')} style=${tint(c)}>${c.cover && html`<${Img} id=${c.cover} class="cd-pic" />`}<span class="cd-tx"><b role="heading" aria-level="1">${titleOf(c)}</b>${l.years ? html`<small>${turnText(c, l.years)}</small>` : null}</span><${Days} c=${c} l=${l} /></article>
    <div class="cd-side">
      ${over && html`<div class="cd-over"><p>這一天已經過了。</p><div class="cz-line"><${Btn} size="s" onClick=${() => up({ mode: 'yearly' }, '改成每年這一天')}>每年都記得</${Btn}><${Btn} size="s" onClick=${() => up({ mode: 'since' }, '改成從那天算起')}>從那天算起</${Btn}><${Btn} size="s" onClick=${() => up({ archived: true }, '收起來了')}>收起來</${Btn}></div></div>`}
      <dl class="cd-fs"><${Fact} icon="calendar-days" name=${c.mode === 'yearly' ? '下一次' : '日期'}>${dateText(l.target)}${lunarLine(l.target) && html`<small>${lunarLine(l.target)}</small>`}</${Fact}>
        ${l.days > 31 && html`<${Fact} icon="ruler" name="也就是">${spanText(T, l.target)}</${Fact}>`}
        ${round.length > 0 && html`<${Fact} icon="flag" name="快到了">${round.map((m) => html`<span class="cd-m" key=${m.name}><b>${m.name}</b><small>${m.left ? `還有 ${num(m.left)} 天` : '就是今天'}</small></span>`)}</${Fact}>`}
        <${Fact} icon="bell-simple" name="提醒">${remindText(c)}</${Fact}>
        ${c.note && html`<${Fact} icon="text-align-start" name="備註"><${Clamp} lines=${6}><span class="cd-note">${c.note}</span></${Clamp}></${Fact}>`}</dl>
      ${store.linksOf(id).length > 0 && html`<${Relations} id=${id} />`}
    </div></div>
  </${Page}>`;
}
export default function Countdown({ path }) { return path[0] === 'kept' ? html`<${Kept} />` : path[0] ? html`<${One} key=${path[0]} id=${path[0]} />` : html`<${Home} />`; }
