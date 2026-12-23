// 證據：寬的時候是主張 × 來源的矩陣，窄的時候一個主張一段；另外可以正反兩邊對著看，或做比較表。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { aiReady } from '../../ai/providers.mjs';
import { canShareWithAI } from '../../core/registry.mjs';
import { Btn, IconBtn, Icon, Seg, Field, Input, Area, Select, Empty, Note, Spinner, menu, sheet, toast, prompt, cx } from '../../core/ui.mjs';
import { STANCE, board, evidenceOf, sourcesOf, sources, addClaim, setClaim, dropClaim, moveClaim, addEvidence, setEvidence, placeOf, shortOf, textOfSource, look, peek } from './data.mjs';
import { Balance, Mark, StancePick } from './parts.mjs';
import { findQuote } from '../clipper/marks.mjs';
import { openAdd } from './add.mjs';
import { Compare } from './table.mjs';

const tally = (l) => ({ for: l.filter((e) => e.stance === 'for').length, part: l.filter((e) => e.stance === 'part').length, against: l.filter((e) => e.stance === 'against').length });
const nameOf = (id) => { const s = peek(id); return s && !s.deletedAt ? shortOf(s) : '來源不見了'; };
export function Clash({ list }) { return list.map((x) => (x.type === 'sides' ? html`<span class="rs-clash" key="s"><${Icon} n="git-compare" size=${14} />正反都有</span>` : html`<span class="rs-clash" key=${x.unit}><${Icon} n="triangle-alert" size=${14} />數字不一樣：${x.items.map((i) => i.text).join('、')}</span>`)); }

export function Evidence({ room, query }) {
  const pane = usePane(), ev = evidenceOf(room.id), rows = board(room, ev), src = sourcesOf(room.id), saved = settings.get('research.evidence', 'grid'), view = query.view || (room.table && !rows.length ? 'table' : saved), wide = pane.size !== 'narrow', opened = useRef('');
  useEffect(() => { const k = query.find || query.e; if (!k || opened.current === k) return; opened.current = k; if (query.find) { const c = rows.find((x) => x.id === query.find); if (c) openFinder(room, c); } else { const e = store.peek(query.e); if (e) openEvidence(e); } }, [query.find, query.e]);
  const set = (v) => { settings.set('research.evidence', v); if (query.view) pane.go(`#/research/${room.id}/evidence`, { replace: true }); };
  return html`<div class="rs-bar"><${Seg} size="s" label="怎麼看證據" value=${view} onChange=${set} options=${[{ v: 'grid', label: '主張' }, { v: 'sides', label: '正反兩邊' }, { v: 'table', label: '比較表' }]} /></div>
    ${view === 'table' ? html`<${Compare} room=${room} />` : html`${!rows.length ? html`<${Empty} icon="message-square-quote" title="先寫一個主張" text="一句可以被支持、也可以被反對的話。例如：雨水要好幾年才會變成山泉。" />` : view === 'sides' ? rows.map((c) => html`<${Sides} key=${c.id} room=${room} c=${c} />`) : wide && src.length ? html`<${Matrix} room=${room} rows=${rows} src=${src} ev=${ev} />` : rows.map((c, i) => html`<${Claim} key=${c.id} room=${room} c=${c} i=${i} n=${rows.length} />`)}<${NewClaim} room=${room} auto=${!!query.add} />`}`;
}
function NewClaim({ room, auto }) { const [t, set] = useState(''), save = () => { if (addClaim(room.id, t)) set(''); }; return html`<div class="rs-newc"><${Input} auto=${auto} value=${t} onInput=${set} onEnter=${save} placeholder="再寫一個主張" aria-label="新的主張" /><${Btn} disabled=${!t.trim()} onClick=${save}>加上</${Btn}></div>`; }
const claimMenu = (room, c, i, n) => [{ label: '改這句話…', icon: 'pencil', run: async () => { const v = await prompt({ title: '改主張', value: c.text, multiline: true }); if (v?.trim()) setClaim(room.id, c.id, v); } }, i > 0 && { label: '往上移', icon: 'arrow-up', run: () => moveClaim(room.id, c.id, -1) }, i < n - 1 && { label: '往下移', icon: 'arrow-down', run: () => moveClaim(room.id, c.id, 1) }, '-', { label: '刪除主張', icon: 'trash', danger: true, run: () => { dropClaim(room.id, c.id); toast('刪掉了，摘錄都還在', { undo: true, icon: 'trash' }); } }];
const Tools = ({ room, c, i, n }) => html`<span class="rs-ct"><${Btn} size="s" icon="text-search" onClick=${() => openFinder(room, c)}>找證據</${Btn}><${IconBtn} n="dots-three" size="s" label="這個主張的更多" onClick=${(e) => menu(e.currentTarget, [{ label: '自己摘一句…', icon: 'quote', run: () => openEvidence({ roomId: room.id, claimId: c.id }) }, ...claimMenu(room, c, i, n)], { title: c.text })} /></span>`;

function Claim({ room, c, i, n }) {
  return html`<section class="rs-claim"><h3>${c.text}</h3><${Balance} n=${tally(c.list)} words /><${Clash} list=${c.clash.filter((x) => x.type === 'number')} />${c.list.map((e) => html`<${Quote} key=${e.id} e=${e} />`)}<${Tools} room=${room} c=${c} i=${i} n=${n} /></section>`;
}
const Quote = ({ e }) => html`<button type="button" class="rs-ev" onClick=${() => openEvidence(e)}><${Mark} stance=${e.stance} /><span><b>${e.quote || e.note}</b><small>${nameOf(e.sourceId)}</small></span></button>`;
function Matrix({ room, rows, src, ev }) {
  const [all, setAll] = useState(false), used = src.filter((s) => ev.some((e) => e.sourceId === s.id && e.claimId)), cols = all || !used.length ? src : used, rest = src.length - cols.length;
  return html`<div class=${cx('rs-mx', cols.length > 3 && 'is-big')} tabindex="0" role="region" aria-label="證據矩陣"><table><thead><tr><th scope="col">主張</th>${cols.map((s) => html`<th scope="col" key=${s.id}><a href=${`#/research/s/${s.id}?room=${room.id}`} title=${s.title}>${shortOf(s)}</a></th>`)}${rest > 0 && html`<th class="rs-mx-m"><button type="button" class="cz-link" onClick=${() => setAll(true)}>還有 ${rest} 個來源</button></th>`}</tr></thead>
    <tbody>${rows.map((c, i) => html`<tr key=${c.id}><th scope="row"><b>${c.text}</b><${Balance} n=${tally(c.list)} words /><${Clash} list=${c.clash.filter((x) => x.type === 'number')} /><${Tools} room=${room} c=${c} i=${i} n=${rows.length} /></th>${cols.map((s) => { const l = c.list.filter((e) => e.sourceId === s.id); return html`<td key=${s.id}>${l.map((e) => html`<button type="button" key=${e.id} class=${'rs-cell t-' + STANCE[e.stance].tone} onClick=${() => openEvidence(e)}><small><${Icon} n=${STANCE[e.stance].icon} size=${14} />${STANCE[e.stance].name}</small><span>${e.quote || e.note}</span></button>`)}${!l.length && html`<button type="button" class="rs-cell is-none" aria-label=${`加上${shortOf(s)}的說法`} onClick=${() => openEvidence({ roomId: room.id, claimId: c.id, sourceId: s.id })}><${Icon} n="plus" /></button>`}</td>`; })}${rest > 0 && html`<td />`}</tr>`)}</tbody></table></div>`;
}
/** 觀點比較：支持的在左邊，反對和部分在右邊 */
function Sides({ room, c }) {
  const yes = c.list.filter((e) => e.stance === 'for'), no = c.list.filter((e) => e.stance !== 'for'), col = (t, l, tone) => html`<div class=${'rs-side t-' + tone}><h4>${t}<small>${l.length}</small></h4>${l.map((e) => html`<button type="button" key=${e.id} onClick=${() => openEvidence(e)}><span>${e.quote || e.note}</span><small>${e.stance === 'part' ? '部分支持・' : ''}${nameOf(e.sourceId)}</small></button>`)}${!l.length && html`<p class="rs-dim">${tone === 'ok' ? '還沒有' : '還沒有找到不同的說法'}</p>`}</div>`;
  return html`<section class="rs-vs"><header><h3>${c.text}</h3><${Clash} list=${c.clash.filter((x) => x.type === 'number')} /></header><div>${col('支持', yes, 'ok')}${col('不同的說法', no, 'bad')}</div><${Btn} size="s" icon="text-search" onClick=${() => openFinder(room, c, !no.length)}>${no.length ? '找證據' : '找反方'}</${Btn}></section>`;
}

// ---------- 一句證據 ----------
/** 新增：給 { roomId, claimId?, sourceId? }；編輯：給整筆 */
export function openEvidence(e) { const old = e.id && peek(e.id); return sheet(({ close }) => html`<${One} e=${old || e} old=${old} close=${close} />`, { title: old ? '摘錄' : '摘一句', size: 'm' }).done; }
function One({ e, old, close }) {
  const pane = usePane(), room = e.roomId && look(e.roomId), src = room ? sourcesOf(room.id) : sources(), [f, set] = useState({ claimId: e.claimId || '', sourceId: e.sourceId || src[0]?.id || '', stance: e.stance || 'for', quote: e.quote || '', note: e.note || '', at: e.at || '' }), put = (k) => (v) => set((x) => ({ ...x, [k]: v })), s = look(f.sourceId), full = s && textOfSource(s), hit = full && f.quote.trim().length > 7 ? findQuote(full.text, f.quote) : null, place = s && placeOf({ ...e, ...f }, s);
  if (!src.length) return html`<${Empty} small icon="book-plus" title="先加一個來源" action=${html`<${Btn} onClick=${async () => { close(); await openAdd({ roomId: e.roomId }); }}>加來源</${Btn}>`} />`;
  const save = () => { if (!f.quote.trim() && !f.note.trim()) return; if (old) setEvidence(old.id, f); else { addEvidence({ ...e, ...f }, { label: f.claimId ? '加證據' : '摘一句' }); toast(f.claimId ? '加好了' : '摘好了', { undo: true, icon: 'quote' }); } close(true); };
  return html`<div class="cz-form"><${Field} label="原文"><${Area} auto=${!old} rows=${3} value=${f.quote} onInput=${put('quote')} placeholder="一字不差地抄下來" /></${Field}>
    ${full && f.quote.trim().length > 7 && html`<p class=${cx('rs-check', !hit && 'is-no')}><${Icon} n=${hit ? 'check' : 'info'} size=${16} />${hit ? '在原文裡找得到這一句' : `在${full.part || '存下來的原文'}裡找不到這一句，看看有沒有抄錯`}</p>`}
    <div class="cz-form-2"><${Field} label="出自"><${Select} label="出自" value=${f.sourceId} onChange=${put('sourceId')} options=${src.map((x) => ({ v: x.id, label: shortOf(x) }))} /></${Field}><${Field} label="在哪裡"><${Input} value=${f.at} onInput=${put('at')} placeholder="頁碼或幾分幾秒" /></${Field}></div>
    ${room?.claims?.length > 0 && html`<${Field} label="掛到哪個主張"><${Select} label="掛到哪個主張" value=${f.claimId} onChange=${put('claimId')} options=${[{ v: '', label: '先不掛' }, ...room.claims.map((c) => ({ v: c.id, label: c.text }))]} /></${Field}>`}${f.claimId && html`<${StancePick} value=${f.stance} onChange=${put('stance')} />`}
    <${Field} label="用自己的話說"><${Area} rows=${2} value=${f.note} onInput=${put('note')} placeholder="寫了的話，報告會用這一句" /></${Field}>
    <${Btn} kind="primary" block disabled=${!f.quote.trim() && !f.note.trim()} onClick=${save}>${old ? '儲存' : '加上'}</${Btn}>
    ${old && html`<div class="rs-one-f">${place && html`<${Btn} size="s" kind="plain" icon=${place.out ? 'arrow-up-right' : 'book-open'} onClick=${() => { if (place.out) window.open(place.href, '_blank', 'noopener'); else { close(); pane.go(place.href); } }}>看原文位置</${Btn}>`}<span class="sp" /><${Btn} size="s" kind="plain" icon="trash" onClick=${() => { store.remove(old.id, { label: '刪除摘錄' }); close(); toast('刪掉了', { undo: true, icon: 'trash' }); }}>刪除</${Btn}></div>`}</div>`;
}

// ---------- 從來源裡找有關的句子 ----------
export function openFinder(room, claim, against = false) { return sheet(({ close }) => html`<${Finder} roomId=${room.id} claim=${claim} against=${against} close=${close} />`, { title: '從來源裡找', sub: claim.text, side: true }).done; }
function Finder({ roomId, claim, against, close }) {
  const [list, setList] = useState(null), [had, setHad] = useState(0), [done, setDone] = useState({}), [busy, setBusy] = useState(''), [tip, setTip] = useState(''), ac = useRef(), src = sourcesOf(roomId), read = src.map((s) => ({ s, t: textOfSource(s) })).filter((x) => x.t), none = src.filter((s) => !read.some((x) => x.s === s)), ai = aiReady() && read.some((x) => canShareWithAI(x.s));
  useEffect(() => { ac.current = new AbortController(); (async () => { const { related } = await import('../clipper/answer.mjs'), out = []; for (const { s, t } of read) for (const q of await related(t.text, claim.text, { top: 4 })) out.push({ s, quote: q.text, part: t.part }); const fresh = out.filter((x) => !evidenceOf(roomId).some((e) => e.claimId === claim.id && e.sourceId === x.s.id && e.quote.trim() === x.quote.trim())); setHad(out.length - fresh.length); setList(fresh); if (against && ai) counter(); })(); return () => ac.current.abort(); }, []);
  const add = (x, i, stance) => { const e = addEvidence({ roomId, claimId: claim.id, sourceId: x.s.id, stance, quote: x.quote, note: '' }); setDone((d) => ({ ...d, [x.quote]: { id: e.id, stance } })); }, take = (x) => { store.remove(done[x.quote].id, { label: '拿掉證據' }); setDone(({ [x.quote]: _, ...r }) => r); };
  const run = async (k, fn) => { setBusy(k); setTip(''); try { await fn(await import('./ai.mjs')); } catch (e) { if (e.name !== 'AbortError') setTip(e.message); } setBusy(''); }, open = () => read.filter((x) => canShareWithAI(x.s));
  const judge = () => run('judge', async (m) => { const l = list.filter((x) => canShareWithAI(x.s)), r = await m.judge({ claim: claim.text, quotes: l.map((x) => x.quote), signal: ac.current.signal }); setList((all) => all.map((x) => { const v = r.get(l.indexOf(x)); return v ? { ...x, guess: v } : x; })); });
  const counter = () => run('against', async (m) => { let miss = 0, n = 0; for (const { s, t } of open()) { const r = await m.findAgainst({ title: s.title, text: t.text, claim: claim.text, signal: ac.current.signal }); miss += r.missing; const fresh = r.items.map((x) => ({ s, quote: x.quote, guess: { stance: 'against', why: x.why } })); n += fresh.length; setList((l) => [...fresh, ...(l || []).filter((x) => !fresh.some((y) => y.quote === x.quote))]); } setTip(n ? (miss ? `另外 ${miss} 句在原文裡找不到，沒有放上來。` : '') : '這些來源裡沒有找到反方的說法。'); });
  if (!src.length) return html`<${Empty} small icon="book-plus" title="還沒有來源" action=${html`<${Btn} onClick=${() => { close(); openAdd({ roomId }); }}>加來源</${Btn}>`} />`; if (!list) return html`<div class="rs-wait"><${Spinner} /></div>`;
  return html`<div class="rs-finder">${ai && html`<div class="rs-ai"><${Btn} size="s" class="is-ai" icon="sparkle" busy=${busy === 'against'} disabled=${!!busy} onClick=${counter}>找反方的說法</${Btn}>${list.length > 0 && html`<${Btn} size="s" class="is-ai" icon="sparkle" busy=${busy === 'judge'} disabled=${!!busy} onClick=${judge}>看是支持還是反對</${Btn}>`}</div>`}${tip && html`<${Note}>${tip}</${Note}>`}
    ${!list.length && !busy && html`<${Empty} small icon="text-search" title=${had ? '有關的句子都掛上去了' : read.length ? '沒有找到有關的句子' : '這些來源都沒有存內文'} text=${read.length ? '換個說法寫主張，或自己讀過再摘。' : '把網頁剪下來、放進書架，或在來源貼上摘要，才找得到句子。'} />`}
    ${list.map((x, i) => html`<div class="rs-hit" key=${x.quote}><small>${shortOf(x.s)}${x.part && `・${x.part}`}</small><p>${x.quote}</p>${x.guess && html`<p class="rs-guess">${x.guess.stance === 'none' ? '看起來無關' : STANCE[x.guess.stance].name}${x.guess.why && `：${x.guess.why}`}</p>`}${done[x.quote] ? html`<div class="rs-pick is-done"><${Mark} stance=${done[x.quote].stance} />加成${STANCE[done[x.quote].stance].name}了<button type="button" class="cz-link" onClick=${() => take(x)}>拿掉</button></div>` : html`<div class="rs-pick">${Object.entries(STANCE).map(([k, v]) => html`<button type="button" key=${k} class=${cx('t-' + v.tone, x.guess?.stance === k && 'is-on')} onClick=${() => add(x, i, k)}><${Icon} n=${v.icon} size=${16} />${v.name}</button>`)}</div>`}</div>`)}
    ${none.length > 0 && read.length > 0 && html`<p class="rs-dim">${none.length} 個來源沒有存內文，沒有找：${none.slice(0, 3).map(shortOf).join('、')}${none.length > 3 ? '…' : ''}</p>`}<div class="rs-one-f"><${Btn} size="s" kind="plain" icon="quote" onClick=${() => { close(); openEvidence({ roomId, claimId: claim.id }); }}>自己摘一句</${Btn}></div></div>`;
}
