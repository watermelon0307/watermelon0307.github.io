// 回覆：總覽（一題一張圖）、一份一份、表格。點圖上的一條就只看那些人；也能依某一題分開比較。
import { html, useState, useMemo, useEffect, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { Btn, IconBtn, Icon, Seg, Select, Chip, Empty, menu, sheet, toast, download, lightbox, removeObject, cx } from '../../core/ui.mjs';
import { fmtAgo, fmtRelDay, timeOf, dateOf, fmtShort } from '../../core/time.mjs';
import { BarChart } from '../../charts/index.mjs';
import { ViewHost, collectionSource } from '../../views/index.mjs';
import { isInput, isPick, isBlank, textOf, pickIds } from './fill/logic.mjs';
import { Player } from './fill/player.mjs';
import { statOf, sayOf, splitBy } from './stats.mjs';
import { syncCollection, retake, nameQuestion, VIA } from './model.mjs';
import { csvOf, xlsxOf, fileName } from './export.mjs';
import { openInbox } from './inbox.mjs';
import { openFlow } from './flow.mjs';
import { Pic } from './mini.mjs';

const mins = (ms) => (ms < 90000 ? `${Math.max(1, Math.round(ms / 1000))} 秒` : `${Math.round(ms / 60000)} 分鐘`);
const mid = (l) => [...l].sort((a, b) => a - b)[l.length >> 1];

// ---------- 一題的結果 ----------
const people = { unit: '人', height: undefined };
function Voices({ s, limit = 4, open }) { const l = s.items; return html`<div class="fz-voices">${l.slice(0, limit).map((x) => html`<button type="button" key=${x.id} onClick=${() => open(x.id)}><p>${x.text}</p><small>${x.who}</small></button>`)}${l.length > limit && html`<button type="button" class="cz-link" onClick=${() => sheet(({ close }) => html`<${Voices} s=${s} limit=${999} open=${(id) => { close(); open(id); }} />`, { title: s.q.title, size: 'm', center: true })}>看全部 ${l.length} 則</button>`}</div>`; }
const isImage = (f) => /^image\//.test(f.mime || '');
const Files = ({ s }) => html`<div class="fz-got">${s.items.slice(0, 24).map((f, i) => (isImage(f) ? html`<button type="button" key=${i} aria-label=${`${f.who} 的 ${f.name}`} onClick=${() => lightbox(s.items.filter(isImage).map((x) => ({ id: x.blobId, title: x.who })), s.items.filter(isImage).indexOf(f))}><${Pic} id=${f.blobId} /></button>` : html`<a key=${i} class="fz-doc" onClick=${() => saveBlob(f)}><${Icon} n="file" /><span>${f.name}<small>${f.who}</small></span></a>`))}</div>`;
const saveBlob = async (f) => { const { blobs } = await import('../../core/blobs.mjs'), b = await blobs.blob(f.blobId); if (b) download(b, f.name, b.type); else toast('這個檔案不在這台裝置上', { tone: 'warn' }); };
const Ranks = ({ s }) => html`<ol class="fz-ranks">${s.items.map((x) => html`<li key=${x.id}><span>${x.name}</span><small>${x.avg ? `平均第 ${x.avg.toFixed(1)} 名${x.first ? `，${x.first} 人排第一` : ''}` : '沒有人選'}</small></li>`)}</ol>`;
function Chart({ s, pick, open }) {
  const { q } = s, bar = { ...people, table: false, legend: false, valueLabels: 'all' };
  if (s.kind === 'choice') return html`<${BarChart} ...${bar} direction="horizontal" data=${[...s.items].sort((a, b) => b.count - a.count).map((o) => ({ name: o.name, 人數: o.count, id: o.id }))} x="name" y="人數" onPick=${(d) => pick(q, d.rows?.[0]?.id ?? s.items.find((o) => o.name === d.label)?.id)} />${s.others.length > 0 && html`<p class="fz-others">其他：${s.others.map((o) => o.text).join('、')}</p>`}`;
  if (s.kind === 'scale') return html`<${BarChart} ...${bar} direction="vertical" height=${150} xType="category" data=${s.items.map((o) => ({ name: o.name, 人數: o.count }))} x="name" y="人數" />${(q.lo || q.hi) && html`<div class="fz-ends"><span>${q.lo}</span><span>${q.hi}</span></div>`}`;
  if (s.kind === 'number') return html`<${BarChart} ...${bar} direction="vertical" height=${150} xType="category" data=${s.bins.map((b) => ({ name: b.from === b.to ? String(b.from) : `${b.from}–${b.to}`, 人數: b.count }))} x="name" y="人數" />`;
  if (s.kind === 'date') return html`<${BarChart} ...${bar} xType="category" data=${s.items.map((o) => ({ name: q.want === 'time' ? o.name : fmtShort(o.name), 人數: o.count }))} x="name" y="人數" />`;
  if (s.kind === 'matrix') return html`<${BarChart} stacked="percent" direction="horizontal" table=${false} data=${s.rows.map((r) => ({ name: r.name, ...Object.fromEntries(s.cols.map((c, i) => [c.name, r.counts[i]])) }))} x="name" series=${s.cols.map((c) => ({ key: c.name, name: c.name }))} />`;
  if (s.kind === 'rank') return html`<${Ranks} s=${s} />`; if (s.kind === 'files') return html`<${Files} s=${s} />`; if (s.kind === 'text') return html`<${Voices} s=${s} open=${open} />`; return null;
}
/** 依另一題分開看：選擇題看占比、數字看平均 */
function Split({ q, by, rows }) {
  const groups = splitBy(by, rows), st = groups.map((g) => ({ g, s: statOf(q, g.rows) })).filter((x) => x.s.kind !== 'none'); if (!st.length) return null; const kind = st[0].s.kind, name = (g) => `${g.name}（${g.rows.length}）`;
  if (kind === 'choice') return html`<${BarChart} stacked="percent" direction="horizontal" table=${false} data=${st.map(({ g, s }) => ({ name: name(g), ...Object.fromEntries(s.items.map((o) => [o.name, o.count])) }))} x="name" series=${st[0].s.items.map((o) => ({ key: o.name, name: o.name }))} />`;
  if (kind === 'scale' || kind === 'number') return html`<${BarChart} direction="horizontal" table=${false} legend=${false} valueLabels="all" data=${st.map(({ g, s }) => ({ name: name(g), 平均: +s.mean.toFixed(1) }))} x="name" y="平均" unit=${kind === 'scale' ? '分' : q.unit || (q.money ? '元' : '')} />`;
  return html`<div class="fz-split">${st.map(({ g, s }) => html`<div key=${g.id}><h4>${name(g)}</h4><p>${s.kind === 'text' ? s.items.slice(0, 5).map((x) => x.text).join('；') : sayOf(s)}</p></div>`)}</div>`;
}
function Block({ q, rows, by, pick, open, who }) {
  if (who) return html`<section class="fz-stat"><h3>${q.title}</h3><p class="fz-say">${rows.length} 人</p><div class="fz-names-l">${rows.slice(0, 24).map((r) => html`<button type="button" key=${r.id} onClick=${() => open(r.id)}>${r.title}</button>`)}${rows.length > 24 && html`<button type="button" class="cz-link" onClick=${() => open('one')}>看全部</button>`}</div></section>`;
  const s = useMemo(() => statOf(q, rows), [q, rows]), part = by && by.id !== q.id; if (s.kind === 'none') return html`<section class="fz-stat"><h3>${q.title || '沒有題目'}</h3><p class="fz-say">還沒有人回答</p></section>`;
  return html`<section class=${cx('fz-stat', 'is-' + s.kind)}><h3>${q.title || '沒有題目'}</h3><p class="fz-say">${part && s.kind !== 'text' ? `依「${by.title}」分開看` : s.kind === 'text' ? `${s.n} 則` : sayOf(s)}${s.n < s.total && s.kind !== 'text' ? html`<small>${s.n} 人回答</small>` : ''}</p>${part ? html`<${Split} q=${q} by=${by} rows=${rows} />` : html`<${Chart} s=${s} pick=${pick} open=${open} />`}</section>`;
}

// ---------- 一份 ----------
function Edit({ form, row, close }) { return html`<div class="fz-tryin"><${Player} form=${{ ...form, mode: 'page' }} start=${row.answers} ctx=${{ seed: 'e', Img: Pic }} onSend=${async (a) => { await retake(form, row.id, a); close(); toast('改好了', { undo: true }); }} /></div>`; }
export function Answer({ form, q, v }) {
  if (isBlank(v)) return html`<p class="is-none">沒有回答</p>`;
  if (q.type === 'file' || q.type === 'sign') { const l = q.type === 'sign' ? v.images || [] : v; return html`<div class="fz-got">${l.map((f, i) => (isImage(f) ? html`<button type="button" key=${i} aria-label=${f.name} onClick=${() => lightbox([{ id: f.blobId }], 0)}><${Pic} id=${f.blobId} /></button>` : html`<a key=${i} class="fz-doc" onClick=${() => saveBlob(f)}><${Icon} n="file" /><span>${f.name}</span></a>`))}</div>`; }
  if (q.type === 'matrix') return html`<dl class="fz-mxa">${q.rows.map((r) => html`<div key=${r.id}><dt>${r.name}</dt><dd>${[].concat(v[r.id] ?? []).map((c) => q.cols.find((x) => x.id === c)?.name).join('、') || '沒有選'}</dd></div>`)}</dl>`;
  if (q.type === 'rating') return html`<p class="fz-stars" aria-label=${`${v} 分，滿分 ${q.max || 5}`}>${Array.from({ length: q.max || 5 }, (_, i) => html`<${Icon} key=${i} n=${{ heart: 'heart', thumb: 'thumbs-up' }[q.icon] || 'star'} class=${i < v ? 'is-on' : ''} />`)}</p>`;
  if (q.type === 'rank') return html`<ol class="fz-order">${v.map((id) => html`<li key=${id}>${q.options.find((o) => o.id === id)?.name}</li>`)}</ol>`;
  if (q.type === 'picture') return html`<div class="fz-got">${pickIds(v).map((id) => { const o = q.options.find((x) => x.id === id); return html`<figure key=${id}>${o?.img && html`<${Pic} id=${o.img} />`}<figcaption>${o?.name}</figcaption></figure>`; })}</div>`; return html`<p>${textOf(q, v)}</p>`;
}
function One({ form, rows, id, pane, go }) {
  const i = Math.max(0, rows.findIndex((r) => r.id === id)), row = rows[i], narrow = pane.width < 760, picked = !narrow || id !== 'one', list = useRef(); useEffect(() => { list.current?.querySelector('.is-on')?.scrollIntoView({ block: 'nearest' }); }, [row?.id]); if (!row) return null;
  const more = (e) => menu(e, [{ label: '修改這份', icon: 'pencil', run: () => sheet(({ close }) => html`<${Edit} form=${form} row=${row} close=${close} />`, { title: '修改回覆', size: 'full', center: true, cls: 'fz-try' }) }, { label: '列印', icon: 'printer', run: () => print() }, '-', { label: '刪除這份', icon: 'trash-2', danger: true, run: () => { removeObject(row.record); go(rows[i + 1]?.id || rows[i - 1]?.id || ''); } }]);
  return html`<div class=${cx('fz-ones', narrow && 'is-narrow')}>${(!narrow || !picked) && html`<nav ref=${list} aria-label="每一份回覆">${rows.map((r) => html`<button type="button" key=${r.id} class=${cx(r.id === row.id && picked && 'is-on')} onClick=${() => go(r.id)}><b>${r.title}</b><small>${fmtRelDay(dateOf(r.at))} ${timeOf(r.at)}</small></button>`)}</nav>`}
    ${picked && html`<article class="fz-one"><header><div><h2>${row.title}</h2><p>${fmtRelDay(dateOf(row.at))} ${timeOf(row.at)}，${VIA[row.via] || VIA.hand}${row.ms ? `，花了${mins(row.ms)}` : ''}</p></div><${IconBtn} n="caret-left" label="上一份" disabled=${i === 0} onClick=${() => go(rows[i - 1].id)} /><${IconBtn} n="caret-right" label="下一份" disabled=${i === rows.length - 1} onClick=${() => go(rows[i + 1].id)} /><${IconBtn} n="dots-three" label="更多" onClick=${more} /></header>
      ${form.questions.filter((q) => isInput(q) && (!isBlank(row.answers[q.id]) || q.required)).map((q) => html`<div class="fz-qa" key=${q.id}><h3>${q.title || '沒有題目'}</h3><${Answer} form=${form} q=${q} v=${row.answers[q.id]} /></div>`)}</article>`}</div>`;
}

// ---------- 整頁 ----------
export function Answers({ form, rows, path, pane }) {
  const base = `#/forms/${form.id}/answers`, at = path[0] || '', tab = at === 'table' ? 'table' : at ? 'one' : 'sum', [filter, setFilter] = useState([]), [byId, setBy] = useState(''), qs = form.questions.filter(isInput), by = qs.find((q) => q.id === byId), named = nameQuestion(form), picks = qs.filter((q) => isPick(q)), go = (p) => pane.go(base + (p ? '/' + p : ''), { replace: true });
  useEffect(() => { if (rows.length) syncCollection(form); }, [form.questions, form.title, !!rows.length]);
  const shown = useMemo(() => rows.filter((r) => filter.every((f) => pickIds(r.answers[f.q]).includes(f.v))), [rows, filter]);
  if (!rows.length) return html`<div class="fz-share"><${Empty} icon="inbox" title="還沒有人填" text="傳給別人，或把對方傳來的回覆貼進來。" action=${html`<${Btn} kind="primary" onClick=${() => pane.go(`#/forms/${form.id}/share`)}>給人填</${Btn}><${Btn} onClick=${() => openInbox(form)}>收下回覆</${Btn}>`} /></div>`;
  const pick = (q, id) => { if (id === undefined) return; const hit = filter.some((f) => f.q === q.id && f.v === id); setFilter(hit ? filter.filter((f) => !(f.q === q.id && f.v === id)) : [...filter.filter((f) => f.q !== q.id), { q: q.id, v: id }]); }, label = (f) => { const q = qs.find((x) => x.id === f.q); return q ? `${q.title}：${f.v === 'other' ? q.otherName || '其他' : q.options.find((o) => o.id === f.v)?.name}` : ''; };
  const save = async (kind) => { try { if (kind === 'csv') download(csvOf(form, shown), fileName(form) + '.csv', 'text/csv'); else download(await xlsxOf(form, shown), fileName(form) + '.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'); toast(filter.length ? `匯出篩選後的 ${shown.length} 份` : `匯出 ${shown.length} 份`); } catch (e) { toast(e.message || '沒有匯出成功', { tone: 'bad' }); } };
  const more = (e) => menu(e, [{ label: '存成 Excel', icon: 'file-spreadsheet', run: () => save('xlsx') }, { label: '存成 CSV', icon: 'file-text', run: () => save('csv') }, '-', { label: '收到回覆時自動做事', icon: 'workflow', run: () => openFlow(form) }]), took = rows.filter((r) => r.ms > 0).map((r) => r.ms);
  return html`<div class="fz-ans"><div class="fz-ans-t"><p class="fz-count"><b>${shown.length}</b> 份${filter.length ? `，全部 ${rows.length} 份裡符合的` : `回覆，最近一份是${fmtAgo(rows[0].at)}${took.length ? `，多半 ${mins(mid(took))}填完` : ''}`}</p><span class="sp" /><${Seg} size="s" value=${tab} label="怎麼看" onChange=${(t) => go(t === 'sum' ? '' : t === 'table' ? 'table' : pane.width < 760 ? 'one' : rows[0].id)} options=${[{ v: 'sum', label: '總覽' }, { v: 'one', label: '一份一份' }, { v: 'table', label: '表格' }]} />${pane.size === 'narrow' && html`<span class="sp" />`}<${Btn} icon="inbox" onClick=${() => openInbox(form)}>${pane.size === 'narrow' ? '收下' : '收下回覆'}</${Btn}><${IconBtn} n="download" label="匯出" onClick=${more} /></div>
    ${tab !== 'table' && (filter.length > 0 || (tab === 'sum' && picks.length > 1)) && html`<div class="fz-filter">${filter.map((f) => html`<${Chip} key=${f.q} on onRemove=${() => setFilter(filter.filter((x) => x !== f))}>${label(f)}</${Chip}>`)}${tab === 'sum' && picks.length > 0 && html`<${Select} size="s" label="分開比較" value=${byId} options=${[{ v: '', label: '全部一起看' }, ...picks.map((q) => ({ v: q.id, label: `依「${[...q.title].slice(0, 14).join('')}」分開` }))]} onChange=${setBy} />`}</div>`}
    ${tab === 'sum' && html`${shown.length ? html`<div class="fz-stats">${qs.map((q) => html`<${Block} key=${q.id} q=${q} who=${q === named} rows=${shown} by=${by} pick=${pick} open=${go} />`)}</div>` : html`<${Empty} small text="沒有符合的回覆" action=${html`<${Btn} onClick=${() => setFilter([])}>看全部</${Btn}>`} />`}`}
    ${tab === 'one' && html`<${One} form=${form} rows=${shown} id=${at} pane=${pane} go=${go} />`}${tab === 'table' && html`<${Table} form=${form} />`}</div>`;
}
function Table({ form }) { const col = store.get(form.collectionId), src = col && collectionSource(form.collectionId); return src ? html`<${ViewHost} source=${src} views=${src.views} onViews=${src.setViews} height="auto" />` : null; }
