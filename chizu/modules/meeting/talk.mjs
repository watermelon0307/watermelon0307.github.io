// 錄音與逐字稿。規則只有一條：在場的人都同意之後才會開始錄。
// 錄的時候每一頁最上面都看得到，誰都能叫停；一叫停就先暫停收音，再決定要留還是整段丟掉。
import { html, useEffect, useState } from '../../core/lib.mjs';
import { Btn, Check, Seg, Input, sheet, menu, toast, confirm, cx } from './kit.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { fmtClock, nowISO } from '../../core/time.mjs';
import { canListen } from '../../core/speech.mjs';
import { begin, canRecord, cancel, draft, finish, hold, lines, live, tick } from '../recorder/engine.mjs';
import { useWhere } from '../voice/where.mjs';
import { addPerson, endMeeting, quiet } from './data.mjs';
import { agendaOf, peopleOf, recsOf } from './logic.mjs';

/** 正在錄的是不是這一場 */
export const recOf = (m) => (live.value && m?.rec && live.value.id === m.rec.id ? live.value : null);
const recNow = (id) => { const l = live.peek(), m = store.peek(id); return l && m?.rec?.id === l.id ? l : null; };

// ---------- 同意 ----------
export function askTalk(id) {
  if (!canRecord()) return toast('這個瀏覽器不能錄音。用打字記，或換成新版的 Safari、Chrome、Firefox。', { tone: 'warn', ms: 6000 });
  if (live.peek()) return toast('錄音筆正在錄別的，先把那一段停下來。', { tone: 'warn' });
  return sheet(({ close }) => html`<${Consent} id=${id} close=${close} />`, { title: '錄音之前', size: 's', center: true });
}
function Consent({ id, close }) {
  const m = store.get(id), where = useWhere(), can = canListen() && where.kind !== 'shut', [ok, setOk] = useState({}), [text, setText] = useState(can), [t, set] = useState(''), [busy, setBusy] = useState(false), others = peopleOf(m).filter((p) => p.name !== '我'), all = others.length ? others.every((p) => ok[p.id]) : ok.all;
  // 要在按下的當下打開麥克風，手機才會給用
  const start = async () => { if (!all || busy) return; setBusy(true); try { const rid = await begin({ others: true, ear: can && text }); if (rid) quiet(id, { rec: { id: rid, at: nowISO(), who: others.map((p) => p.name) } }, '開始錄音'); close(true); } catch (e) { setBusy(false); toast(e.message, { tone: 'bad', ms: 6000 }); } };
  return html`<div class="mt-ask"><p>先問每一個人。大家都同意，才會開始錄。</p>
    <div class="mt-ask-l">${others.length ? others.map((p) => html`<label key=${p.id}><${Check} on=${!!ok[p.id]} label=${`${p.name} 同意`} onChange=${(v) => setOk({ ...ok, [p.id]: v })} /><span>${p.name} 同意</span></label>`) : html`<label><${Check} on=${!!ok.all} label="在場的每個人都同意" onChange=${(v) => setOk({ all: v })} /><span>在場的每個人都知道會錄音，也都同意</span></label>`}</div>
    <${Input} value=${t} onInput=${set} onEnter=${() => { if (t.trim()) addPerson(id, t); set(''); }} icon="user-plus" placeholder="還有誰在場" aria-label="還有誰在場" enterkeyhint="done" />
    ${can && html`<${Seg} block label="錄什麼" value=${text ? 't' : 'a'} options=${[{ v: 't', label: '錄音，也出文字' }, { v: 'a', label: '只錄音' }]} onChange=${(v) => setText(v === 't')} />`}
    <p class="mt-fine">${can && text ? `錄音會存在這台裝置。${where.short}` : !can ? `只錄音，不出文字。${where.kind === 'shut' ? where.text : '這個瀏覽器沒有聽寫。'}` : '錄音會存在這台裝置，不會送去辨識。'}</p>
    <${Btn} kind="primary" size="l" block icon="mic" disabled=${!all} busy=${busy} onClick=${start}>${all ? '開始錄音' : '還有人沒同意'}</${Btn}><${Btn} kind="plain" block onClick=${() => close(false)}>不錄，用打字記</${Btn}></div>`;
}
/** 錄到一半有人進來：先停一下，問過再繼續 */
export async function personJoined(id, list) {
  const l = recNow(id); if (!l || !list?.length) return; if (l.state === 'on') hold(); const names = list.map((p) => p.name).join('、');
  if (await confirm({ title: `${names}也同意錄音嗎`, text: '剛才先暫停了。', ok: '同意，繼續錄', cancel: '不同意' })) { if (live.peek()?.state === 'held') hold(); quiet(id, (m) => ({ rec: { ...m.rec, who: [...(m.rec?.who || []), ...list.map((p) => p.name)] } }), '同意錄音'); } else stopTalk(id);
}

// ---------- 一直看得到的那一條 ----------
export function RecBar({ m }) {
  const l = recOf(m), said = draft.value || lines.value.at(-1)?.text || ''; if (!l) return null; const on = l.state === 'on';
  return html`<div class=${cx('mt-rec', !on && 'is-held')} role="status"><i class="mt-dot" /><b>${l.state === 'saving' ? '正在存' : on ? '正在錄音' : '暫停了'}</b><span class="num">${fmtClock(tick.value)}</span><p>${l.ear ? said || '聽到的話會出現在這裡' : ''}</p><button type="button" disabled=${l.state === 'saving'} onClick=${(e) => stopTalk(m.id, e.currentTarget)}>停止</button></div>`;
}
/** 叫停。by：從手機要求停止的時候說一聲 */
export async function stopTalk(id, anchor, by) {
  if (!recNow(id)) return; if (live.peek().state === 'on') hold();
  const items = [{ label: '存下來', icon: 'check', run: () => keepTalk(id) }, { label: '繼續錄', icon: 'mic', run: () => { if (live.peek()?.state === 'held') hold(); } }, '-', { label: '整段丟掉', icon: 'trash', danger: true, run: () => dropTalk(id) }];
  await menu(anchor || document.querySelector('.mt-rec button') || { clientX: innerWidth / 2, clientY: innerHeight / 2 }, items, { title: by ? '有人請你停止錄音' : '先暫停了，這一段要留嗎' });
}
export async function dropTalk(id) { if (!(await confirm({ title: '丟掉這段錄音？', text: '聲音和文字都不會留下來，也救不回來。', ok: '丟掉', danger: true }))) return false; await cancel(); quiet(id, { rec: null }, '丟掉錄音'); toast('丟掉了，沒有留下來'); return true; }
export async function keepTalk(id) { const r = store.peek(id)?.rec, o = await finish(); if (o) attach(id, r, o); else quiet(id, { rec: null }, '錄音結束'); return o; }
// 按了存下來又馬上結束會議，兩邊會拿到同一段：只掛一次
const attach = (id, r, o) => { const m = store.peek(id); if (!m || recsOf(m).some((x) => x.id === o.id)) return; store.tx('會議錄音', () => { store.update(o.id, { title: `${titleOf(m)}的錄音` }); store.link(o.id, id, '會議'); store.update(id, (x) => ({ rec: null, recordings: [...recsOf(x), { id: o.id, at: r?.at || nowISO(), who: r?.who || [] }] })); }, { undo: false }); };
/** 錄到一半當掉的，錄音筆重開後會接回來；接回來就掛到這場會議 */
export function useLost(m) {
  const rid = m?.rec?.id, idle = !live.value, found = rid && idle ? store.all('media').find((o) => o.recId === rid) : null;
  useEffect(() => { if (found) attach(m.id, m.rec, found); }, [found?.id]);
}
/** 結束會議：正在錄的先存好 */
export async function finishNow(id) {
  const m = store.peek(id), rest = agendaOf(m).filter((a) => !a.done).length; if (rest > 1 && !(await confirm({ title: '還有沒談到的', text: '現在就結束這場會議？', ok: '結束', cancel: '繼續開' }))) return false;
  if (recOf(m)) await keepTalk(id); endMeeting(id); return true;
}
