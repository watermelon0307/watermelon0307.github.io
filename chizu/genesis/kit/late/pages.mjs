// 版面、導覽與文字：步驟精靈、列印版型、本頁目錄、全部一起找、一排頭像、防雷文字、數學式、日曆牌
import { html, useEffect, useMemo, useRef, useState } from '../../../core/lib.mjs';
import { Icon, Btn, IconBtn, Input, cx, loadCSS, toast, useNow, useSize } from '../../../core/ui.mjs';
import { addDays, dateOf, isDate, toDate, today, WEEK } from '../../../core/time.mjs';
import { themeNow } from '../../../core/theme.mjs';
import { isEmpty } from '../../../views/fields.mjs';
import { Nodes } from '../../node.mjs';
import { list } from '../../spec.mjs';
import { themeAttrs } from '../../theme.mjs';
import { queryRows, rowView } from '../../scope.mjs';
import { initial } from './chance.mjs';
import { Nothing, Pic, itemOf, splitList, srcOf, tap, toneFor, words } from '../parts.mjs';

export const css = loadCSS(new URL('./pages.css', import.meta.url).href);

// ---------- 步驟精靈 ----------
/** 這一步裡面還沒填的必填欄位，第一個 */
function firstMissing(nodes, rt, ctx) {
  for (const n of list(nodes)) {
    if (n.hidden || (n.show !== undefined && !rt.test(n.show, ctx))) continue;
    if (n.bind && n.props?.required && isEmpty(rt.read(n.bind, ctx))) return n; const inner = firstMissing(n.children, rt, ctx); if (inner) return inner;
  } return null;
}
function Wizard(v) {
  const { p, n, rt, ctx, kids, set, fire, design } = v, steps = list(n.children), names = splitList(p.titles), last = steps.length - 1, [at, setAt] = useState(0), [seen, setSeen] = useState([0]), [bad, setBad] = useState(''), box = useRef(), now = Math.min(at, Math.max(0, last)), name = (i) => names[i] || `第 ${i + 1} 步`;
  if (design || !steps.length) return html`<div class="gk-wiz">${steps.length > 0 && html`<${Trail} name=${name} count=${steps.length} at=${0} />`}${kids()}</div>`;
  const move = (i) => { setBad(''); setAt(i); setSeen((l) => (l.includes(i) ? l : [...l, i])); set(i + 1); fire('step', { value: i + 1, name: name(i) }); requestAnimationFrame(() => box.current?.querySelector('h4')?.focus({ preventScroll: true })); };
  const next = async () => {
    const miss = firstMissing([steps[now]], rt, ctx); if (miss) { setBad(`「${words(miss.props?.label) || '這一格'}」還沒填`); return box.current?.querySelector(`[data-gid="${miss.id}"]`)?.querySelector('input,textarea,select,button')?.focus(); }
    if (now < last) return move(now + 1); if (ctx.submit) await ctx.submit(); fire('done', { value: steps.length });
  };
  return html`<div class="gk-wiz" ref=${box}><${Trail} name=${name} count=${steps.length} at=${now} go=${p.free ? move : null} /><h4 tabindex="-1">${name(now)}<small>第 ${now + 1} 步，共 ${steps.length} 步</small></h4>
    ${steps.map((s, i) => (seen.includes(i) ? html`<div key=${s.id} class="gk-wiz-s" hidden=${i !== now}><${Nodes} nodes=${[s]} ctx=${ctx} /></div>` : null))}
    ${bad && html`<p class="gk-wiz-e" role="alert"><${Icon} n="circle-alert" />${bad}</p>`}<footer>${now > 0 && html`<${Btn} icon="arrow-left" onClick=${() => move(now - 1)}>${words(p.back) || '上一步'}</${Btn}>`}<span class="sp" /><${Btn} kind="primary" onClick=${next}>${now < last ? words(p.next) || '下一步' : words(p.done) || '完成'}</${Btn}></footer></div>`;
}
const Trail = ({ name, count, at, go }) => html`<ol class="gk-wiz-t">${Array.from({ length: count }, (_, i) => html`<li key=${i} class=${i < at ? 'is-done' : i === at ? 'is-on' : ''} aria-current=${i === at ? 'step' : undefined} ...${tap(go && i !== at ? () => go(i) : null, `到${name(i)}`)}><i aria-hidden="true">${i < at ? html`<${Icon} n="check" />` : i + 1}</i><span>${name(i)}</span></li>`)}</ol>`;

// ---------- 列印版型 ----------
// 紙的寬高（毫米）。畫面上照真的紙那麼寬排好再縮小，看到的換行就是印出來的換行
const PAPER = { a4: [210, 297], a4l: [297, 210], a5: [148, 210], a5l: [210, 148], photo: [102, 152], card: [90, 54] }, MARGIN = { none: 0, narrow: 8, normal: 15, wide: 24 }, PX = 96 / 25.4;
function printSheet(paper, { w, h, title }) {
  if (typeof window.print !== 'function') return toast('這個瀏覽器沒有列印功能，換 Chrome 或 Safari 試試看', { tone: 'warn' });
  const app = paper.closest('.gn'), copy = paper.cloneNode(true), from = paper.querySelectorAll('canvas'), outer = document.createElement('div'), rule = document.createElement('style'), was = document.title;
  copy.querySelectorAll('canvas').forEach((c, i) => { try { c.getContext('2d')?.drawImage(from[i], 0, 0); } catch { /* 這張畫布讀不出來就留白 */ } });
  copy.style.transform = 'none'; copy.style.minHeight = '0'; outer.className = `gk-print ${app?.className || 'gn'}`; outer.append(copy); rule.textContent = `@page { size: ${w}mm ${h}mm; margin: 0; }`; document.head.append(rule); document.body.append(outer); document.documentElement.classList.add('is-printing-sheet'); document.title = title;
  let ended = false; const end = () => { if (ended) return; ended = true; removeEventListener('afterprint', end); outer.remove(); rule.remove(); document.documentElement.classList.remove('is-printing-sheet'); document.title = was; };
  addEventListener('afterprint', end); setTimeout(end, 120000); window.print();
}
function Sheet(v) {
  // 第一次畫的時候紙還沒放上去（paper.current 是空的），高度先不算；useSize 量到之後會再畫一次
  const { p, rt, kids, fire, design } = v, [w, h] = PAPER[p.paper] || PAPER.a4, pad = MARGIN[p.margin] ?? MARGIN.normal, box = useRef(), paper = useRef(), dim = useSize(box), grown = useSize(paper), inner = grown && paper.current?.offsetHeight, wide = w * PX, k = Math.min(1, (dim?.w || wide) / wide), theme = themeAttrs(rt.spec.theme, { outer: themeNow.value, dark: true, force: 'light' }), title = words(p.title) || rt.app?.title || '列印';
  const print = () => { if (design) return; fire('print', { value: title }); printSheet(paper.current, { w, h, title }); };
  return html`<div class="gk-sheet"><header><span>${w} × ${h} 公釐</span><${Btn} icon="printer" onClick=${print}>${words(p.action) || '列印'}</${Btn}></header><div class="gk-sheet-b" ref=${box} style=${{ height: `${Math.max(h * PX, inner || 0) * k}px` }}><div class="gk-sheet-p" ref=${paper} ...${theme.attrs} style=${{ ...theme.style, width: `${wide}px`, minHeight: `${h * PX}px`, padding: `${pad * PX}px`, transform: `scale(${k})` }}>${kids()}</div></div></div>`;
}

// ---------- 本頁目錄 ----------
/** 這一頁的標題。清單裡重複的不算 */
function titlesIn(nodes, rt, ctx, out = []) {
  for (const n of list(nodes)) {
    if (n.hidden) continue; const text = n.type === 'heading' ? n.props?.text : n.type === 'section' ? n.props?.title : ''; if (text) out.push({ id: n.id, text: words(rt.soft(text, ctx)), level: n.type === 'section' ? 2 : +n.props?.level || 2 });
    if (!n.data && n.type !== 'printsheet') titlesIn(n.children, rt, ctx, out);
  } return out;
}
function Toc(v) {
  const { p, rt, ctx, fire, design } = v, screen = [...rt.spec.pages, ...rt.spec.dialogs].find((x) => x.id === (ctx.screen || rt.page.value.id)), deep = +p.depth || 2, all = titlesIn(screen?.children, rt, ctx).filter((x) => x.text), top = Math.min(...all.map((x) => x.level)), show = all.filter((x) => x.level < top + deep), [on, setOn] = useState(show[0]?.id), box = useRef(), ids = show.map((x) => x.id).join();
  const find = (id) => box.current?.closest('.gn')?.querySelector(`[data-gid="${id}"]`);
  useEffect(() => { if (design) return; const eye = new IntersectionObserver((l) => { const hit = l.filter((e) => e.isIntersecting).at(-1); if (hit) setOn(hit.target.dataset.gid); }, { rootMargin: '0px 0px -65% 0px' }); ids.split(',').forEach((id) => { const el = id && find(id); if (el) eye.observe(el); }); return () => eye.disconnect(); }, [ids, design]);
  if (!show.length) return html`<${Nothing} text="這一頁還沒有標題" icon="table-of-contents" design=${design} hint="放幾個標題，這裡就會列出來" />`;
  const go = (x) => { if (design) return; const el = find(x.id); setOn(x.id); el?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); fire('click', { value: x.text }); };
  return html`<nav class="gk-toc" ref=${box} aria-label=${words(p.title) || '本頁目錄'}>${words(p.title) && html`<b>${words(p.title)}</b>`}<ul>${show.map((x) => html`<li key=${x.id}><button type="button" class=${x.id === on ? 'is-on' : ''} aria-current=${x.id === on ? 'true' : undefined} style=${{ paddingInlineStart: `${12 + (x.level - top) * 16}px` }} onClick=${() => go(x)}>${x.text}</button></li>`)}</ul></nav>`;
}

// ---------- 全部一起找 ----------
function Finder(v) {
  const { p, rt, fire, design, on } = v, [word, setWord] = useState(''), box = useRef(), key = word.trim(), most = Math.max(1, +p.top || 5), skip = splitList(p.skip);
  const groups = useMemo(() => (!key ? [] : rt.spec.tables.filter((t) => !skip.includes(t.name)).map((t) => { const s = rt.table(t.id); if (!s) return null; const r = queryRows(s, { search: key }); return r.items.length ? { t, s, items: r.items.slice(0, most), total: r.items.length } : null; }).filter(Boolean)), [key, rt.spec, most, p.skip, ...rt.spec.tables.map((t) => rt.table(t.id)?.items)]);
  const open = (g, item) => { const row = rowView(g.s, item), page = rt.spec.pages.find((x) => x.of === g.t.id), pop = rt.spec.dialogs.find((x) => x.of === g.t.id); if (on('click')) return fire('click', { item: row, id: item.id, value: item.title, table: g.t.name }); if (page) rt.go(page.id, { id: item.id }); else if (pop) rt.open(pop.id, { id: item.id }); else toast('這張表還沒有「一筆」的頁面可以打開'); };
  /** 哪一欄找到的：標題沒有才說 */
  const where = (g, item) => { const k = key.toLowerCase(); if (String(item.title || '').toLowerCase().includes(k)) return ''; const row = rowView(g.s, item), f = g.s.fields.find((x) => !x.main && words(row[x.id]).toLowerCase().includes(k)); return f ? `${f.name}：${words(row[f.id])}` : ''; };
  const step = (e) => { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (!d) return; const all = [...box.current.querySelectorAll('input,li button')], i = all.indexOf(document.activeElement); e.preventDefault(); all[Math.max(0, Math.min(all.length - 1, i + d))]?.focus(); };
  return html`<div class="gk-find" ref=${box} onKeyDown=${step}><${Input} icon="search" clear value=${word} placeholder=${words(p.placeholder) || '找全部的資料'} aria-label="找全部的資料" onInput=${(t) => !design && setWord(t)} />
    ${key && html`<div role="status">${groups.length ? groups.map((g) => html`<section key=${g.t.id}><h4>${g.t.name}<small class="num">${g.total}</small></h4><ul>${g.items.map((it) => { const at = where(g, it); return html`<li key=${it.id}><button type="button" onClick=${() => open(g, it)}><span>${it.title || '沒有名稱'}</span>${at && html`<small>${at}</small>`}</button></li>`; })}</ul></section>`) : html`<p class="gk-dim">找不到「${key}」</p>`}</div>`}</div>`;
}

// ---------- 一排頭像 ----------
function Avatars(v) {
  const { p, rows, one, on, fire, design } = v, all = v.n.data ? rows.entries.map((e, i) => { const o = one(i); return { name: words(o.p.title) || '？', src: srcOf(o.p.image), o }; }) : splitList(p.items).map((name) => ({ name })), most = Math.max(1, +p.max || 5), show = all.length > most ? all.slice(0, most - 1) : all, rest = all.length - show.length, go = (x) => (on('click') && !design ? () => fire('click', x.o ? itemOf(x.o) : { value: x.name }, x.o?.ctx) : null);
  if (!all.length) return html`<${Nothing} text="還沒有人" icon="users" design=${design} hint="寫下名字，或選一張有名字的表" />`;
  return html`<div class=${cx('gk-avas', p.names && 'has-names')} style=${{ '--s': (+p.size || 40) + 'px' }} role="group" aria-label=${v.label || `${all.length} 個人`}>${show.map((x, i) => html`<span key=${x.o?.key || x.name + i} title=${x.name} ...${tap(go(x), x.name)}><i class=${'t-' + toneFor(x.name)}>${x.src ? html`<${Pic} src=${x.src} alt=${x.name} />` : initial(x.name)}</i>${p.names && html`<small>${x.name}</small>`}</span>`)}${rest > 0 && html`<span class="more" title=${all.slice(show.length).map((x) => x.name).join('、')}><i class="num">+${rest}</i>${p.names && html`<small>還有 ${rest} 個</small>`}</span>`}</div>`;
}

// ---------- 防雷文字 ----------
function Spoiler(v) {
  const { p, fire, design } = v, text = words(p.text), parts = /\|\|[\s\S]+?\|\|/.test(text) ? text.split(/\|\|([\s\S]+?)\|\|/) : ['', text], total = parts.length >> 1, [open, setOpen] = useState([]), show = (i) => { if (design) return; setOpen((l) => (l.includes(i) ? l.filter((x) => x !== i) : [...l, i])); if (!open.includes(i)) fire('open', { value: parts[i] }); }, all = open.length === total;
  if (!text) return html`<${Nothing} text="還沒有內容" icon="eye-off" design=${design} />`;
  return html`<p class="gk-spo">${parts.map((t, i) => (i % 2 ? html`<button type="button" key=${i} class=${open.includes(i) ? 'is-open' : ''} aria-expanded=${open.includes(i)} aria-label=${open.includes(i) ? undefined : words(p.cover) || '點一下看'} title=${open.includes(i) ? '再蓋起來' : words(p.cover) || '點一下看'} onClick=${() => show(i)}><span>${t}</span></button>` : html`<span key=${i}>${t}</span>`))}</p>${total > 1 && html`<button type="button" class="gk-quiet" onClick=${() => !design && setOpen(all ? [] : parts.map((_, i) => i).filter((i) => i % 2))}>${all ? '全部蓋起來' : '全部打開'}</button>`}`;
}

// ---------- 數學式 ----------
let tex = null; const loadTex = () => (tex ||= import('../../../fmt/tex-out.mjs').catch((e) => { tex = null; throw e; }));
function MathText(v) {
  const { p, design } = v, src = words(p.tex).trim(), block = p.block !== false, [made, set] = useState({ html: '', bad: '' });
  useEffect(() => { let here = true; if (!src) return; loadTex().then((m) => { let out; try { out = { html: m.texToMathML(src, { display: block }), bad: '' }; } catch { out = { html: '', bad: '這條式子看不懂，檢查一下大括號和反斜線' }; } if (here) set(out); }, () => here && set({ html: '', bad: '沒有載入成功，等一下再試' })); return () => { here = false; }; }, [src, block]);
  if (!src) return html`<${Nothing} text="還沒有算式" icon="sigma" design=${design} />`;
  return html`<figure class=${cx('gk-math', !block && 'is-line')}>${made.bad ? html`<p class="gk-dim">${made.bad}</p>` : html`<div role="math" aria-label=${v.n.aria || src} dangerouslySetInnerHTML=${{ __html: made.html }} />`}${words(p.caption) && html`<figcaption>${words(p.caption)}</figcaption>`}</figure>`;
}

// ---------- 日曆牌 ----------
let moon = null; const loadMoon = () => (moon ||= import('../../../cal/lunar.mjs').catch((e) => { moon = null; throw e; }));
function DayCard(v) {
  const { p, on, fire, design } = v; useNow(60000); const given = words(p.date), base = isDate(given.slice(0, 10)) ? given.slice(0, 10) : today(), [off, setOff] = useState(0), [m, setM] = useState(null), day = addDays(base, off), d = toDate(day); useEffect(() => { let here = true; if (p.lunar !== false || p.fest !== false) loadMoon().then((x) => here && setM(x), () => {}); return () => { here = false; }; }, []); useEffect(() => setOff(0), [base]);
  const extra = useMemo(() => { if (!m) return {}; const term = m.solarTerm(day), fests = list(m.festivals(day)).map((x) => (typeof x === 'string' ? x : x.name)); return { lunar: m.lunarText(day), marks: [...new Set([typeof term === 'string' ? term : term?.name, ...fests].filter(Boolean))].slice(0, 3) }; }, [m, day]), rest = d.getDay() === 0 || d.getDay() === 6;
  return html`<div class=${cx('gk-day', p.tone && 't-' + p.tone + ' is-tone')} ...${tap(on('click') && !design ? () => fire('click', { value: day }) : null, day)}><header>${p.turn !== false && html`<${IconBtn} n="chevron-left" size="s" label="前一天" onClick=${(e) => { e.stopPropagation(); if (!design) setOff(off - 1); }} />`}<span>${d.getFullYear()} 年 ${d.getMonth() + 1} 月</span>${p.turn !== false && html`<${IconBtn} n="chevron-right" size="s" label="後一天" onClick=${(e) => { e.stopPropagation(); if (!design) setOff(off + 1); }} />`}</header><b class=${cx('num', rest && 'is-rest')}>${d.getDate()}</b><p>星期${WEEK[d.getDay()]}${off !== 0 && html`<button type="button" class="gk-quiet" onClick=${(e) => { e.stopPropagation(); setOff(0); }}>回到今天</button>`}</p>${p.lunar !== false && html`<small>${extra.lunar ? `農曆${extra.lunar.replace(/^農曆/, '')}` : '　'}</small>`}${p.fest !== false && extra.marks?.length > 0 && html`<footer>${extra.marks.map((t) => html`<span key=${t}>${t}</span>`)}</footer>`}</div>`;
}
export default { wizard: Wizard, printsheet: Sheet, toc: Toc, finder: Finder, avatars: Avatars, spoiler: Spoiler, math: MathText, daycard: DayCard };
