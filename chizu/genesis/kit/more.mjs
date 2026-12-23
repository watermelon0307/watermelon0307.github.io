// 第二批元件：手風琴、比較表、價目卡、留言串、標籤雲、樞紐表、計分板、明細、趨勢、公告、名片、週課表、條碼、螢光筆
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { Icon, Btn, IconBtn, Area, cx, toast } from '../../core/ui.mjs';
import { today, addDays, addMonths, startOfWeek, dateOf, diffDays, fmtAgo } from '../../core/time.mjs';
import { Value } from '../../views/index.mjs';
import { Barcode, canBar } from '../../modules/idcards/barcode.mjs';
import { view } from '../node.mjs';
import { list } from '../spec.mjs';
import { calcOf, fieldOf, groupRows, queryRows, textOf, toValues } from '../scope.mjs';
import { Pic, Tag, Nothing, itemOf, num, splitList, tap, toneFor, words } from './parts.mjs';
import { why } from './data.mjs';

const NUMS = ['number', 'currency', 'percent', 'rating', 'progress', 'duration'], warn = (e) => toast(e.message, { tone: 'warn' });
const pickField = (source, id, ...types) => source && (fieldOf(source, id) || source.fields.find((f) => types.includes(f.type)));
/** 有選資料就用資料，沒有就用自己寫的項目 */
const rowsOr = (v, own, read) => (v.rows.none ? own.map((x, i) => ({ key: 'i' + i, ...x })) : v.rows.entries.map((e, i) => { const x = v.one(i); return { key: x.key, ...read(x), x }; }));

view('accordion', (v) => {
  const { p, fire } = v, [open, set] = useState(p.first ? 0 : -1), l = rowsOr(v, list(p.items).map((x) => ({ title: words(x.label), text: words(x.text) })), (x) => ({ title: words(x.p.title) || '未命名', text: words(x.p.text) })); if (!l.length) return why(v, '還沒有項目');
  return html`<div class="gk-acc">${l.map((o, i) => { const on = open === i; return html`<section key=${o.key} class=${on ? 'is-open' : ''}><button type="button" aria-expanded=${on} onClick=${() => { set(on ? -1 : i); if (!on) fire('open', o.x ? itemOf(o.x) : { value: o.title }, o.x?.ctx); }}><span>${o.title}</span><${Icon} n="chevron-down" /></button>${on && html`<div>${o.text && html`<p>${o.text}</p>`}${v.n.children?.length || (v.design && !i) ? v.kids(o.x?.ctx) : ''}</div>`}</section>`; })}</div>`;
});

// ---------- 比較表 ----------
const LESS = /價|錢|費|重量|距離|時間|耗電|噪音|排名/;                                                    // 這些是越少越好
view('versus', (v) => {
  const { p, rows, one, on, fire } = v, source = rows.source, l = rows.entries.slice(0, Math.max(2, Math.min(6, +p.max || 4))); if (!l.length || !source) return why(v, '還沒有可以比的');
  const want = list(p.fields).map((x) => fieldOf(source, x)).filter(Boolean), fields = want.length ? want : source.fields.filter((f) => !f.main && !['image', 'file', 'json', 'created', 'updated', 'longtext'].includes(f.type)).slice(0, 8), pic = v.n.props?.image;
  const best = (f) => { const ns = l.map((e) => source.get(e.item, f.id)).filter((n) => typeof n === 'number'); return p.best === false || !NUMS.includes(f.type) || new Set(ns).size < 2 ? null : (LESS.test(f.name) ? Math.min : Math.max)(...ns); };
  return html`<div class="gk-vs" tabindex="0" role="region" aria-label=${v.n.aria || '比較表'}><table><thead><tr><td />${l.map((e, i) => { const x = one(i), title = words(x.p.title) || '未命名'; return html`<th scope="col" key=${x.key}><div ...${tap(on('click') ? () => fire('click', itemOf(x), x.ctx) : null, title)}>${pic && html`<${Pic} src=${x.p.image} title=${title} ratio="4/3" />`}<b>${title}</b></div></th>`; })}</tr></thead>
    <tbody>${fields.map((f) => { const top = best(f); return html`<tr key=${f.id}><th scope="row">${f.name}</th>${l.map((e) => { const x = source.get(e.item, f.id), win = top !== null && x === top; return html`<td key=${e.key} class=${win ? 'is-best' : ''}><span><${Value} field=${f} value=${x} item=${e.item} source=${source} />${win && html`<${Icon} n="check" label="最好" />`}</span></td>`; })}</tr>`; })}</tbody></table></div>`;
});

view('pricing', (v) => {
  const { p, value, set, fire } = v, l = rowsOr(v, list(p.items).map((x) => ({ title: words(x.label), price: words(x.price), unit: words(x.unit), text: x.text, tag: words(x.tag) })), (x) => ({ title: words(x.p.title), price: words(x.p.price), unit: words(x.p.unit), text: x.p.text, tag: words(x.p.tag) })); if (!l.length) return why(v, '還沒有方案');
  const hot = l.findIndex((o) => o.tag), choose = (o) => { set(o.title, { price: o.price }); fire('click', o.x ? itemOf(o.x) : { value: o.title, price: o.price }, o.x?.ctx); };
  return html`<div class="gk-plans">${l.map((o, i) => html`<article key=${o.key} class=${cx(i === hot && 'is-hot', value === o.title && 'is-on')}><header><b>${o.title}</b>${o.tag && html`<${Tag} tone="cheese">${o.tag}</${Tag}>`}</header><p class="gk-plan-p"><b class="num">${o.price || '—'}</b>${o.unit && html`<small>${o.unit}</small>`}</p><ul>${splitList(o.text).map((t) => html`<li key=${t}><${Icon} n="check" />${t}</li>`)}</ul><${Btn} block kind=${i === hot ? 'primary' : undefined} icon=${value === o.title ? 'check' : undefined} onClick=${() => choose(o)}>${value === o.title ? '選了這個' : words(p.action) || '選這個'}</${Btn}></article>`)}</div>`;
});

// ---------- 留言串 ----------
view('comments', (v) => {
  const { p, rows, one, design, fire, on } = v, source = rows.source, me = words(p.me) || '我', [text, setText] = useState(''), box = useRef();
  const send = () => { const t = text.trim(); if (!t || design) return; if (on('send')) fire('send', { value: t }); else { if (!source) return toast('還沒選留言要存在哪張表'); const who = source.fields.find((f) => f.id === 'who' || /誰|作者|名字|留言的人/.test(f.name)); try { source.create({ title: t, ...(who ? toValues(source, { [who.id]: me }) : null) }); } catch (e) { return warn(e); } } setText(''); };
  const reply = (who) => { setText((t) => `@${who} ${t}`); box.current?.focus(); }, drop = (e) => { source.remove([e.item.id]); toast('刪掉留言了', { undo: !source.memory }); };
  return html`<div class="gk-cmt">${rows.entries.length ? html`<ul>${rows.entries.slice(-200).map((e, i, l) => { const x = one(rows.entries.length - l.length + i), who = words(x.p.who) || me; return html`<li key=${x.key}><span class=${'gk-cmt-a t-' + toneFor(who)} aria-hidden="true">${[...who][0]}</span><div><header><b>${who}</b>${e.item?.createdAt && html`<time>${fmtAgo(e.item.createdAt)}</time>`}</header><p>${words(x.p.text)}</p>${!design && html`<footer><button type="button" onClick=${() => reply(who)}>回覆</button>${who === me && source && html`<button type="button" onClick=${() => drop(e)}>刪除</button>`}</footer>`}</div></li>`; })}</ul>` : html`<${Nothing} text=${words(p.empty) || '還沒有人留言'} icon="message-square-text" design=${design} hint=${rows.none ? '選一張表來存留言' : null} />`}
    <div class="gk-cmt-w"><${Area} areaRef=${box} value=${text} rows=${1} max=${160} placeholder=${words(p.placeholder) || '寫下留言'} aria-label="寫留言" onInput=${setText} /><${Btn} disabled=${!text.trim()} onClick=${send}>送出</${Btn}></div></div>`;
}, { named: true });

view('tagcloud', (v) => {
  const { p, rows, value, set, fire } = v, source = rows.source, f = pickField(source, p.field, 'tags', 'multi', 'select', 'status'); if (!source) return why(v, '還沒選資料表'); if (!f) return html`<${Nothing} text="這張表沒有標籤或選項欄位" icon="tags" />`;
  const l = groupRows(source, rows.entries.map((e) => e.item), { group: f.id }).filter((g) => g.items.length && g.name !== '沒有填').sort((a, b) => b.items.length - a.items.length).slice(0, +p.top || 40), hi = l[0]?.items.length || 1; if (!l.length) return why(v, '還沒有標籤');
  return html`<div class="gk-cloud" role="group" aria-label=${v.n.aria || '標籤雲'}>${[...l].sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant')).map((g) => { const on = value === g.name, k = Math.sqrt(g.items.length / hi); return html`<button type="button" key=${g.name} class=${on ? 'is-on' : ''} aria-pressed=${on} aria-label=${`${g.name}，${g.items.length} 筆`} style=${{ fontSize: `${(0.8125 + k * 0.8125).toFixed(3)}rem`, opacity: 0.62 + k * 0.38 }} onClick=${() => { set(on ? '' : g.name); fire('click', { value: on ? '' : g.name, count: g.items.length }); }}>${g.name}${p.count && html`<small class="num">${g.items.length}</small>`}</button>`; })}</div>`;
});

// ---------- 樞紐表 ----------
view('pivot', (v) => {
  const { p, rows, fire, on } = v, source = rows.source, fr = pickField(source, p.rows, 'select', 'status', 'tags', 'date'), fc = source && (fieldOf(source, p.cols) || source.fields.find((f) => f !== fr && ['select', 'status', 'date', 'multi', 'check'].includes(f.type))); if (!source) return why(v, '還沒選資料表'); if (!fr || !fc) return html`<${Nothing} text="要有兩個可以分組的欄位，例如分類和月份" icon="table-2" />`; if (!rows.entries.length) return why(v, '還沒有資料');
  const items = rows.entries.map((e) => e.item), q = { calc: p.calc || 'count', field: p.field }, cut = (f, max) => groupRows(source, items, { group: f.id, bucket: p.bucket || 'month', ...q }).filter((g) => g.items.length).slice(0, max), R = cut(fr, 40), K = cut(fc, 14).map((g) => ({ ...g, has: new Set(g.items.map((x) => x.id)) }));
  const grid = R.map((r) => K.map((c) => { const hit = r.items.filter((x) => c.has.has(x.id)); return { hit, value: hit.length ? calcOf(source, hit, q) : null }; })), hi = Math.max(1e-9, ...grid.flat().map((x) => Math.abs(+x.value || 0))), show = (n) => (n === null || n === undefined ? '' : num(n)), all = ['sum', 'count'].includes(q.calc) ? '合計' : '全部';
  const cell = (x, r, c) => (x.hit.length && on('click') ? html`<button type="button" onClick=${() => fire('click', { value: x.value, row: r.name, col: c.name, count: x.hit.length })}>${show(x.value)}</button>` : show(x.value));
  return html`<div class=${cx('gk-pv', 't-' + (p.tone || 'cheese'))} tabindex="0" role="region" aria-label=${v.n.aria || `${fr.name}和${fc.name}的交叉表`}><table><thead><tr><th scope="col">${fr.name}</th>${K.map((c) => html`<th scope="col" key=${c.name}>${c.name}</th>`)}<th scope="col" class="sum">${all}</th></tr></thead><tbody>${R.map((r, i) => html`<tr key=${r.name}><th scope="row">${r.name}</th>${K.map((c, j) => { const x = grid[i][j]; return html`<td key=${c.name} class="num" style=${x.value ? { '--k': Math.round((Math.abs(x.value) / hi) * 42) + '%' } : undefined}>${cell(x, r, c)}</td>`; })}<td class="num sum">${show(calcOf(source, r.items, q))}</td></tr>`)}</tbody><tfoot><tr><th scope="row">${all}</th>${K.map((c) => html`<td key=${c.name} class="num">${show(calcOf(source, c.items, q))}</td>`)}<td class="num sum">${show(calcOf(source, items, q))}</td></tr></tfoot></table></div>`;
});

// ---------- 計分板 ----------
view('scoreboard', (v) => {
  const { p, rows, design, fire, value, set } = v, source = rows.source, f = pickField(source, p.field, 'number'), step = +p.step || 1, own = value && typeof value === 'object' && !Array.isArray(value) ? value : {}; if (source && !f) return html`<${Nothing} text="這張表沒有數字欄位可以記分" icon="medal" />`;
  const l = rowsOr(v, splitList(p.items).map((name) => ({ title: name, score: +own[name] || 0 })), (x) => ({ title: words(x.p.title) || '未命名', score: Number(f && source.get(x.raw, f.id)) || 0 })); if (!l.length) return why(v, '還沒有人'); const top = Math.max(...l.map((o) => o.score)), lead = l.filter((o) => o.score === top).length === 1 && top > 0;
  const bump = (o, by) => { if (design) return; const next = o.score + by; if (!o.x) return set({ ...own, [o.title]: next }, { name: o.title, score: next }); try { source.set([o.x.raw.id], f.id, next); fire('change', { ...itemOf(o.x), value: next, name: o.title }, o.x.ctx); } catch (e) { warn(e); } };
  const zero = () => { if (design) return; if (source) { try { source.setMany(l.map((o) => ({ id: o.x.raw.id, field: f.id, value: 0 }))); toast('都歸零了', { undo: !source.memory }); } catch (e) { warn(e); } } else set({}); }, big = p.look !== 'list' && l.length < 5;
  return html`<div class=${cx('gk-tally', big ? 'is-big' : 'is-list')}><div>${l.map((o) => html`<section key=${o.key} class=${lead && o.score === top ? 'is-top' : ''}><h4>${lead && o.score === top && html`<${Icon} n="crown" label="領先" />`}<span>${o.title}</span></h4>${big ? html`<button type="button" class="num" aria-label=${`${o.title}，${o.score} 分，加 ${step}`} onClick=${() => bump(o, step)}>${num(o.score)}</button><${IconBtn} n="minus" label=${`${o.title}減 ${step}`} onClick=${() => bump(o, -step)} />` : html`<${IconBtn} n="minus" label=${`${o.title}減 ${step}`} onClick=${() => bump(o, -step)} /><b class="num" aria-live="polite">${num(o.score)}</b><${IconBtn} n="plus" label=${`${o.title}加 ${step}`} onClick=${() => bump(o, step)} />`}</section>`)}</div>${l.some((o) => o.score) && !design && html`<button type="button" class="gk-quiet" onClick=${zero}>歸零</button>`}</div>`;
});

// ---------- 明細 ----------
view('cart', (v) => {
  const { p, rows, one, design, fire, on } = v, source = rows.source, nums = source?.fields.filter((f) => ['currency', 'number'].includes(f.type)) || [], fp = source && (fieldOf(source, p.price) || nums.find((f) => /價|錢|金額|費/.test(f.name)) || nums.find((f) => f.type === 'currency')), fq = source && (fieldOf(source, p.qty) || nums.find((f) => f !== fp && /數量|幾|件|份|qty/i.test(f.name))); if (!rows.entries.length) return why(v, '這裡還是空的'); if (!fp) return html`<${Nothing} text="要有一個價錢或數字欄位才算得出來" icon="receipt-text" />`;
  const l = rows.entries.map((e, i) => { const x = one(i), price = Number(source.get(e.item, fp.id)) || 0, qty = fq ? Number(source.get(e.item, fq.id)) || 0 : 1; return { key: e.key, id: e.item.id, title: words(x.p.title) || '未命名', sub: words(x.p.sub), price, qty, sum: price * qty }; }), money = (n) => `${words(p.unit) || '$'}${num(Math.round(n * 100) / 100)}`, put = (o, n) => { try { source.set([o.id], fq.id, Math.max(0, n)); } catch (e) { warn(e); } }, edit = fq && p.edit !== false && !design, total = l.reduce((a, o) => a + o.sum, 0);
  return html`<div class="gk-cart"><ul>${l.map((o) => html`<li key=${o.key} class=${o.qty ? '' : 'is-none'}><span class="tx"><b>${o.title}</b><small class="num">${o.sub ? `${o.sub}・` : ''}${money(o.price)}${fq && !edit ? ` × ${o.qty}` : ''}</small></span>${edit && html`<span class="qty"><${IconBtn} n="minus" label=${`${o.title}少一個`} disabled=${!o.qty} onClick=${() => put(o, o.qty - 1)} /><b class="num">${o.qty}</b><${IconBtn} n="plus" label=${`${o.title}多一個`} onClick=${() => put(o, o.qty + 1)} /></span>`}<b class="num sum">${money(o.sum)}</b></li>`)}</ul>
    <footer><span>共 ${num(fq ? l.reduce((a, o) => a + o.qty, 0) : l.length)} 件</span><b class="num">${money(total)}</b></footer>${words(p.action) && html`<p><${Btn} kind="primary" block onClick=${() => fire('pay', { value: total, count: l.length })}>${words(p.action)}</${Btn}></p>`}</div>`;
});

// ---------- 趨勢數字 ----------
const SPAN = { day: ['昨天', (t, k) => addDays(t, -k)], week: ['上週同期', (t, k) => addDays(startOfWeek(t), -7 * k)], month: ['上月同期', (t, k) => addMonths(t.slice(0, 7) + '-01', -k)] };
view('trend', (v) => {
  const { p, n, rt, ctx, on, fire } = v, q = n.data || {}, source = q.table ? rt.table(q.table) : null, f = source && (fieldOf(source, p.date) || source.fields.find((x) => x.type === 'date')); if (!source) return html`<${Nothing} text="還沒選資料表" icon="trending-up" design=${v.design} hint="在右邊選一張有日期的表" />`;
  const [was, at] = SPAN[p.by] || SPAN.month, t = today(), f2 = (x) => rt.resolve(x, ctx), day = (it) => { const d = f ? source.get(it, f.id) : it.createdAt; return d ? dateOf(typeof d === 'object' ? d.start : d) : ''; }, items = queryRows(source, q, f2).items.map((it) => [day(it), it]), sum = (a, b) => Number(calcOf(source, items.filter(([d]) => d >= a && d < b).map(([, it]) => it), { calc: q.calc || 'count', field: q.field }, f2)) || 0;
  // 這個月還沒過完，跟上個月「同樣過了這幾天」比才公平
  const next = addDays(t, 1), past = diffDays(at(t, 0), next), bars = Array.from({ length: 8 }, (_, k) => sum(at(t, 7 - k), k === 7 ? next : at(t, 6 - k))), now = bars[7], before = sum(at(t, 1), [addDays(at(t, 1), past), at(t, 0)].sort()[0]), d = before ? Math.round(((now - before) / Math.abs(before)) * 100) : null, hi = Math.max(1, ...bars), good = d === null || d === 0 ? '' : (d > 0) === !p.less ? 'is-good' : 'is-bad';
  return html`<div class=${cx('gk-trend', good)} ...${tap(on('click') ? () => fire('click', { value: now, before, change: d }) : null, words(p.label))}><small>${words(p.label)}</small><b class="num">${num(now)}${p.unit && html`<i>${words(p.unit)}</i>`}</b><p>${d === null ? html`<span>${was.replace('同期', '')}沒有資料</span>` : html`<em><${Icon} n=${d > 0 ? 'arrow-up-right' : d < 0 ? 'arrow-down-right' : 'minus'} />${d ? Math.abs(d) + '%' : '一樣'}</em><span>比${was}</span>`}</p><div aria-hidden="true">${bars.map((x, i) => html`<i key=${i} style=${{ height: `${Math.max(6, (x / hi) * 100)}%` }} />`)}</div></div>`;
});

view('announce', (v) => {
  const { p, on, fire, design } = v, l = rowsOr(v, String(words(p.text)).split(/\n+/).filter(Boolean).map((text) => ({ text })), (x) => ({ text: words(x.p.line) || words(x.item?.title) })), [i, set] = useState(0), [hold, setHold] = useState(false), [stop, setStop] = useState(false), many = l.length > 1, now = l[i % (l.length || 1)];
  useEffect(() => { if (design || hold || stop || !many) return; const t = setInterval(() => set((n) => n + 1), Math.max(2, +p.seconds || 5) * 1000); return () => clearInterval(t); }, [many, hold, stop, p.seconds, design]); if (!l.length) return why(v, '沒有公告');
  return html`<div class=${cx('gk-ann', p.tone && 't-' + p.tone + ' is-tone')} onMouseEnter=${() => setHold(true)} onMouseLeave=${() => setHold(false)}><${Icon} n=${p.icon || 'megaphone'} /><span key=${i % l.length} ...${tap(on('click') ? () => fire('click', now.x ? itemOf(now.x) : { value: now.text }, now.x?.ctx) : null, now.text)}>${now.text}</span>${many && html`<small class="num">${(i % l.length) + 1}/${l.length}</small><${IconBtn} n=${stop ? 'play' : 'pause'} label=${stop ? '繼續輪流顯示' : '停在這一則'} onClick=${() => setStop(!stop)} />`}</div>`;
});

view('contact', (v) => {
  const { p, fire, design } = v, get = (k) => words(p[k]).trim(), who = get('title') || '名字', site = get('url'), ways = [['phone', '打電話', 'phone', (x) => 'tel:' + x.replace(/[^\d+#*]/g, '')], ['email', '寫信', 'mail', (x) => 'mailto:' + x], ['address', '看地圖', 'map-pin', (x) => 'https://www.openstreetmap.org/search?query=' + encodeURIComponent(x)], ['url', '網站', 'globe', (x) => (/^https?:\/\//i.test(x) ? x : 'https://' + x)]].filter(([k]) => get(k) && (k !== 'url' || !/^\s*javascript:/i.test(site)));
  return html`<div class="gk-card2"><header>${p.image ? html`<${Pic} src=${p.image} title=${who} ratio="1/1" />` : html`<span class=${'gk-card2-a t-' + toneFor(who)} aria-hidden="true">${[...who][0]}</span>`}<div><b>${who}</b>${get('sub') && html`<small>${get('sub')}</small>`}</div></header>${ways.length > 0 && html`<ul>${ways.map(([k, label, icon, to]) => html`<li key=${k}><a href=${design ? undefined : to(get(k))} target=${['address', 'url'].includes(k) ? '_blank' : undefined} rel="noopener noreferrer" aria-label=${`${label}：${get(k)}`} onClick=${() => fire('click', { value: k, text: get(k) })}><${Icon} n=${icon} /><span>${get(k)}</span></a></li>`)}</ul>`}</div>`;
});

// ---------- 週課表 ----------
const WEEK = '一二三四五六日', daysIn = (s) => { const t = String(s ?? ''); if (/^\d{4}-\d{2}-\d{2}/.test(t)) return [new Date(t.slice(0, 10) + 'T12:00').getDay() || 7]; const l = [...t.matchAll(/[一二三四五六日天]/g)].map(([c]) => WEEK.indexOf(c === '天' ? '日' : c) + 1); return l.length ? [...new Set(l)] : /^[1-7]$/.test(t) ? [+t] : []; };
view('timetable', (v) => {
  const { p, rows, one, on, fire, design } = v, source = rows.source; if (!source) return why(v, '還沒選資料表'); const fd = fieldOf(source, p.day) || source.fields.find((f) => /星期|週幾|禮拜|哪天/.test(f.name)), ft = fieldOf(source, p.time) || source.fields.find((f) => f !== fd && /節|時間|幾點|時段/.test(f.name)); if (!fd || !ft) return html`<${Nothing} text="要有「星期」和「節次或時間」兩個欄位" icon="calendar-range" />`;
  const cells = new Map(), when = [], order = ft.options?.map((o) => o.name) || []; rows.entries.forEach((e, i) => { const t = textOf(source, e.item, ft.id); if (!t) return; for (const d of daysIn(textOf(source, e.item, fd.id))) { if (!when.includes(t)) when.push(t); const k = d + '|' + t; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(i); } }); for (const t of order) if (!when.includes(t)) when.push(t); if (!when.length) return why(v, '還沒有課');
  when.sort((a, b) => (order.length ? order.indexOf(a) - order.indexOf(b) : a.localeCompare(b, 'zh-Hant', { numeric: true }))); const last = Math.max(5, ...[...cells.keys()].map((k) => +k[0])), days = Array.from({ length: last }, (_, i) => i + 1), now = new Date().getDay() || 7;
  return html`<div class="gk-tt" style=${{ '--n': last }} role="table" aria-label=${v.n.aria || '週課表'}><div role="row"><span role="columnheader" />${days.map((d) => html`<b role="columnheader" key=${d} class=${d === now ? 'is-now' : ''}>${WEEK[d - 1]}</b>`)}</div>${when.map((t) => html`<div role="row" key=${t}><small role="rowheader">${t}</small>${days.map((d) => { const l = cells.get(d + '|' + t) || []; return html`<span role="cell" key=${d} class=${d === now ? 'is-now' : ''}>${l.map((i) => { const x = one(i), title = words(x.p.title) || '未命名', sub = words(x.p.sub); return html`<i key=${x.key} class=${'t-' + toneFor(title)} title=${sub ? `${title}，${sub}` : title} ...${tap(on('click') ? () => fire('click', itemOf(x), x.ctx) : null, `星期${WEEK[d - 1]}${t}，${title}`)}><b>${title}</b>${sub && html`<small>${sub}</small>`}</i>`; })}${!l.length && on('empty') && !design && html`<button type="button" aria-label=${`星期${WEEK[d - 1]}${t}加一堂`} onClick=${() => fire('empty', { value: t, day: WEEK[d - 1], time: t })}><${Icon} n="plus" /></button>`}</span>`; })}</div>`)}</div>`;
});

view('barcode', ({ p, on, fire }) => { const text = words(p.text); return canBar(text) ? html`<figure class="gk-bc" style=${{ maxWidth: (+p.size || 260) + 'px' }} ...${tap(on('click') ? () => fire('click', { value: text }) : null, `條碼 ${text}`)}><${Barcode} text=${text} />${words(p.caption) && html`<figcaption>${words(p.caption)}</figcaption>`}</figure>` : html`<${Nothing} text="條碼要 4 到 32 個英文字母、數字或符號" icon="barcode" />`; });

// ---------- 螢光筆 ----------
// 存成 ==重點== 的寫法，貼到筆記也看得懂
const cutMarks = (raw) => { const parts = []; let at = 0; raw.replace(/==([^=]+)==/g, (m, t, i) => { if (i > at) parts.push({ t: raw.slice(at, i) }); parts.push({ t, on: true }); at = i + m.length; return m; }); if (at < raw.length) parts.push({ t: raw.slice(at) }); return parts; };
export function markText(raw, a, b) {
  const parts = cutMarks(raw), plain = parts.map((x) => x.t).join(''), l = [[a, b]]; let k = 0; for (const x of parts) { if (x.on) l.push([k, k + x.t.length]); k += x.t.length; }
  const one = l.sort((x, y) => x[0] - y[0]).reduce((o, m) => { const last = o.at(-1); if (last && m[0] <= last[1]) last[1] = Math.max(last[1], m[1]); else o.push([...m]); return o; }, []); let out = '', i = 0; for (const [x, y] of one) { out += plain.slice(i, x) + '==' + plain.slice(x, y) + '=='; i = y; } return out + plain.slice(i);
}
view('highlight', (v) => {
  const raw = typeof v.value === 'string' && v.value ? v.value : words(v.p.text), parts = cutMarks(raw), box = useRef(), [sel, setSel] = useState(null); useEffect(() => { const look = () => { const s = getSelection(), el = box.current; if (!el || !s.rangeCount || s.isCollapsed || !el.contains(s.anchorNode) || !el.contains(s.focusNode)) return setSel(null); const r = s.getRangeAt(0), pre = r.cloneRange(); pre.selectNodeContents(el); pre.setEnd(r.startContainer, r.startOffset); const a = pre.toString().length; setSel([a, a + r.toString().length]); }; document.addEventListener('selectionchange', look); return () => document.removeEventListener('selectionchange', look); }, []);
  const drop = (i) => v.set(parts.map((x, k) => (x.on && k !== i ? `==${x.t}==` : x.t)).join('')), n = parts.filter((x) => x.on).length; if (!raw) return html`<${Nothing} text="還沒有文字" icon="highlighter" />`;
  return html`<div class=${cx('gk-hl', 't-' + (v.p.tone || 'cheese'))}><p ref=${box}>${parts.map((x, i) => (x.on ? html`<mark key=${i} ...${tap(v.design ? null : () => drop(i), `拿掉這段重點：${x.t}`)}>${x.t}</mark>` : x.t))}</p>${!v.design && html`<footer><${Btn} icon="highlighter" disabled=${!sel} onMouseDown=${(e) => e.preventDefault()} onClick=${() => { v.set(markText(raw, ...sel)); getSelection().removeAllRanges(); }}>畫起來</${Btn}><small>${n ? `${n} 處重點，點一下可以拿掉` : '選一段字，再按「畫起來」'}</small></footer>`}</div>`;
});
