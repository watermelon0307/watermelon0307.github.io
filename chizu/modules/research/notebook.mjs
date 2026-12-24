// 筆記：像實驗記錄簿，自己寫的一筆一筆排在日子底下，做了什麼芝芝會自動記；另一頁是所有的摘錄。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { fmtRelDay, dateOf, timeOf } from '../../core/time.mjs';
import { Btn, IconBtn, Icon, Seg, Area, Empty, menu, toast, cx, useMore } from '../../core/ui.mjs';
import { evidenceOf, jot, shortOf, peek } from './data.mjs';
import { openEvidence } from './evidence.mjs';
import { Mark } from './parts.mjs';

const ICON = { room: 'flag', source: 'book-marked', claim: 'message-square-quote', evidence: 'quote', note: 'notebook-text', report: 'file-text', feed: 'rss', event: 'history' }, SAY = { claim: '主張：' };
async function newNote(room, go) { const { createNote } = await import('../notes/data.mjs'); const n = await createNote({ title: `${room.title.slice(0, 40)}：筆記`, type: 'block_document', tags: room.tags || [], links: [{ to: room.id, rel: '研究題目' }] }, { label: '寫研究筆記' }); jot(room.id, 'note', '寫了一則筆記', n.id); go('#/notes/' + n.id); }
export function Notebook({ room, query }) {
  const pane = usePane(), [t, set] = useState(''), loose = query.loose !== undefined, notes = store.linked(room.id, 'note'), save = () => { if (!t.trim()) return; store.update(room.id, (o) => ({ log: [...(o.log || []), { id: Math.random().toString(36).slice(2, 8), at: new Date().toISOString(), what: 'hand', text: t.trim().slice(0, 4000) }] }), { label: '寫研究日誌' }); set(''); };
  const log = (room.log || []).slice().reverse(), [n, mark] = useMore(log.length, 60), days = []; for (const x of log.slice(0, n)) { const d = dateOf(x.at); if (days.at(-1)?.d !== d) days.push({ d, l: [] }); days.at(-1).l.push(x); }
  const drop = (x) => { store.update(room.id, (o) => ({ log: o.log.filter((y) => y.id !== x.id) }), { label: '刪除一筆日誌' }); toast('刪掉了', { undo: true, icon: 'trash' }); };
  return html`<div class="rs-bar"><${Seg} size="s" label="筆記的分頁" value=${loose ? 'quotes' : 'log'} onChange=${(v) => pane.go(`#/research/${room.id}/notes${v === 'quotes' ? '?loose=1' : ''}`, { replace: true })} options=${[{ v: 'log', label: '日誌' }, { v: 'quotes', label: '摘錄' }]} /><span class="sp" />${loose ? html`<${Btn} size="s" icon="plus" onClick=${() => openEvidence({ roomId: room.id })}>摘一句</${Btn}>` : html`<${Btn} size="s" icon="notebook-pen" onClick=${() => newNote(room, pane.go)}>寫長一點的</${Btn}>`}</div>
    ${loose ? html`<${Quotes} room=${room} />` : html`<div class="rs-jot"><${Area} rows=${2} value=${t} onInput=${set} placeholder="今天發現了什麼、還有什麼想不通" aria-label="寫一筆日誌" onKeyDown=${(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) save(); }} />${t.trim() && html`<${Btn} size="s" onClick=${save}>記下來</${Btn}>`}</div>
      ${notes.length > 0 && html`<div class="rs-notes">${notes.map((x) => html`<a key=${x.id} href=${'#/notes/' + x.id}><${Icon} n="notebook-text" /><span>${x.title || '沒有標題的筆記'}</span></a>`)}</div>`}
      <div class="rs-log">${days.map((g) => html`<section key=${g.d}><h3>${fmtRelDay(g.d)}</h3>${g.l.map((x) => html`<div key=${x.id} class=${cx('rs-l', x.what === 'hand' && 'is-hand')}><time>${timeOf(x.at)}</time>${x.what === 'hand' ? html`<p>${x.text}</p>` : html`<p><${Icon} n=${ICON[x.what] || 'info'} size=${15} />${SAY[x.what] || ''}${x.text}</p>`}<${IconBtn} n="dots-three" size="s" label="這一筆的更多" onClick=${(e) => menu(e.currentTarget, [{ label: '刪除這一筆', icon: 'trash', danger: true, run: () => drop(x) }])} /></div>`)}</section>`)}${mark}</div>`}`;
}
function Quotes({ room }) {
  const all = evidenceOf(room.id), loose = all.filter((e) => !e.claimId), on = all.filter((e) => e.claimId), row = (e) => { const s = peek(e.sourceId), c = room.claims.find((x) => x.id === e.claimId); return html`<button type="button" class="rs-quote" key=${e.id} onClick=${() => openEvidence(e)}><span>${e.quote || e.note}</span><small>${c && html`<${Mark} stance=${e.stance} />`}${s ? shortOf(s) : '來源不見了'}${c && html`<i>・</i>${c.text}`}</small></button>`; };
  if (!all.length) return html`<${Empty} icon="quote" title="還沒有摘錄" text="從剪藏或書架加進來的來源，畫線會自己變成摘錄。" />`; return html`${loose.length > 0 && html`<h2 class="rs-h">還沒掛到主張</h2>${loose.map(row)}`}${on.length > 0 && html`<h2 class="rs-h">用上的</h2>${on.map(row)}`}`;
}
