// 說完之後變成什麼：待辦和日程、重點、心智圖。電腦上開在右邊，手機從底下拉起來。
import { html, useEffect, useMemo, useRef, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { fmtDate, fmtRelDay } from '../../core/time.mjs';
import { go } from '../../core/router.mjs';
import { Btn, Check, Chip, EditText, Icon, IconBtn, Note, Spinner, cx, toast, useAsync } from '../../core/ui.mjs';
import { splitWho } from './tidy.mjs';

const ICON = { event: 'calendar', task: 'square-check-big', reminder: 'bell' }, NAME = { event: '日程', task: '待辦', reminder: '提醒' };
const when = (d) => { const day = d.date || (d.due || '').slice(0, 10), t = d.start || d.dueTime; return [day && (/[天]$/.test(fmtRelDay(day)) ? fmtRelDay(day) : fmtDate(day)), t && (d.end && d.kind === 'event' ? `${t}–${d.end}` : t)].filter(Boolean).join(' '); };
/** 一句話 → 直接讀日程；說了一段 → 只挑還沒做的事，講過去的不算。已經是某件日程準備事項的（step）跟著那件日程走，不另外列成一件 */
async function readPlans(text) {
  const [{ nlContext }, { parseSchedule, questionsFor }, { byRules, isPast }] = await Promise.all([import('../../ai/rules.mjs'), import('../../nl/index.mjs'), import('./digest.mjs')]), ctx = nlContext(), bare = text.split('\n').map((l) => splitWho(l).text).join('\n'), one = () => (isPast(bare) ? [] : parseSchedule(bare, ctx).items); let items = [];
  if (text.length > 60 || /[。？！].*\S/.test(text)) { const g = await byRules({ text, at: () => undefined }, ctx); items = [...g.events, ...g.tasks.filter((t) => !t.step).map((t) => ({ kind: 'task', title: t.title, due: t.due, date: t.due, note: t.who ? `${t.who} 說要做` : '' }))]; if (!items.length && text.length <= 160) items = one(); } else items = one();
  return items.map((d, i) => ({ key: i, d, on: true, drop: [], q: questionsFor(d, ctx)[0] || null, ctx }));
}
/** 「…，記得問阿哲有沒有空」會被讀成前一件事底下的小步驟：一樣列出來，才看得到、也拿得掉 */
const steps = (x) => (x.d.checklist || []).map((c, j) => ({ j, title: c.title, on: !x.drop.includes(j) })), kept = (x) => ({ ...x.d, checklist: (x.d.checklist || []).filter((c, j) => !x.drop.includes(j)) });
export function Plans({ text, done }) {
  const [list, setList] = useState(null), [bad, setBad] = useState(''); useEffect(() => { readPlans(text).then(setList, (e) => setBad(e.message)); }, [text]); if (bad) return html`<${Note} tone="bad">${bad}</${Note}>`; if (!list) return html`<p class="vc-wait"><${Spinner} /></p>`;
  if (!list.length) return html`<p class="vc-none">沒有聽出要做的事。說「明天下午三點開會」這樣，就能直接加進日程。</p>`; const on = list.filter((x) => x.on), set = (i, p) => setList(list.map((x) => (x.key === i ? { ...x, ...p } : x)));
  const answer = async (x, v) => { const { applyAnswer, questionsFor } = await import('../../nl/index.mjs'), got = applyAnswer(x.d, x.q.field, v, x.ctx), d = got?.draft || got; set(x.key, { d, q: questionsFor(d, x.ctx)[0] || null }); };
  const add = async () => { const { fromDraft } = await import('../../core/agenda.mjs'); store.tx(`加入 ${on.length} 件事`, () => on.forEach((x) => { const { kind, data } = fromDraft(kept(x)); store.create(kind, data); })); toast(`加進去 ${on.length} 件`, { undo: true }); done?.(); };
  return html`<div class="vc-plans"><ul>${list.map((x) => html`<li key=${x.key} class=${cx(!x.on && 'is-off')}><${Check} on=${x.on} label=${`加入「${x.d.title}」`} onChange=${(on) => set(x.key, { on })} /><div><${EditText} value=${x.d.title} onSave=${(title) => title && set(x.key, { d: { ...x.d, title } })} /><small><${Icon} n=${ICON[x.d.kind] || 'square-check-big'} />${[NAME[x.d.kind] || '待辦', when(x.d)].filter(Boolean).join('，')}</small>${x.on && x.q && html`<p class="vc-q"><span>${x.q.text}</span>${(x.q.options || []).slice(0, 4).map((o) => html`<${Chip} key=${o.label} onClick=${() => answer(x, o.value)}>${o.label}</${Chip}>`)}</p>`}</div></li>${steps(x).map((c) => html`<li key=${x.key + '.' + c.j} class=${cx('vc-step', !(x.on && c.on) && 'is-off')}><${Check} on=${x.on && c.on} disabled=${!x.on} label=${`連「${c.title}」一起加`} onChange=${(v) => set(x.key, { drop: v ? x.drop.filter((j) => j !== c.j) : [...x.drop, c.j] })} /><div><span>${c.title}</span><small><${Icon} n="corner-down-right" />${x.d.kind === 'event' ? '準備事項' : '小步驟'}，跟著「${x.d.title}」</small></div></li>`)}`)}</ul><${Btn} kind="primary" size="l" block disabled=${!on.length} onClick=${add}>加入 ${on.length} 件</${Btn}></div>`;
}
export function Points({ text, value, onChange }) {
  const [busy, setBusy] = useState(false), [bad, setBad] = useState(''), [m] = useAsync(() => import('./digest-view.mjs'), []), stop = useRef();
  const run = async () => { stop.current?.abort(); const c = (stop.current = new AbortController()); setBusy(true); setBad(''); try { const { digest } = await import('./digest.mjs'); onChange(await digest({ text }, { signal: c.signal })); } catch (e) { if (e.name !== 'AbortError') setBad(e.message); } if (stop.current === c) setBusy(false); };
  useEffect(() => { if (!value) run(); return () => stop.current?.abort(); }, []); if (bad) return html`<${Note} tone="warn" action=${html`<${Btn} size="s" onClick=${run}>再試一次</${Btn}>`}>${bad}</${Note}>`; if (!value || !m) return html`<p class="vc-wait"><${Spinner} /><span>正在整理</span></p>`; return html`<div class="vc-points"><${m.Digest} value=${value} busy=${busy} again=${run} onChange=${onChange} /></div>`;
}
export function Mind({ text, done }) {
  const [got, bad, again] = useAsync(async () => { const { mindOutline } = await import('./outline.mjs'), r = await mindOutline(text), { MindMap } = await import('../../graph/mind.mjs'); return { ...r, MindMap }; }, [text]), [mine, setMine] = useState(null), api = useRef(), options = useMemo(() => ({ structure: 'right', look: 'soft', tools: false }), []);
  if (bad) return html`<${Note} tone="warn" action=${html`<${Btn} size="s" onClick=${again}>再試一次</${Btn}>`}>${bad.message}</${Note}>`; if (!got) return html`<p class="vc-wait"><${Spinner} /><span>正在分支</span></p>`; const value = mine ?? got.outline;
  const save = async () => { api.current?.commit?.(); const [{ createNote }, { newBlock }] = await Promise.all([import('../notes/data.mjs'), import('../../fmt/blocks.mjs')]), n = await createNote({ title: got.title, type: 'mindmap', blocks: [newBlock('mindmap', { content: mine ?? value })] }, { label: '存成心智圖' }); done?.(); go('#/notes/' + n.id); };
  return html`<div class="vc-mind"><div class="vc-map"><${got.MindMap} value=${value} onChange=${setMine} options=${options} handle=${api} title=${got.title} label="心智圖" /></div><p class="vc-by">${got.by === 'ai' ? '由模型分的，點兩下可以改。' : '照說話的順序分的，點兩下可以改。'}</p><${Btn} kind="primary" size="l" block onClick=${save}>存成心智圖</${Btn}></div>`;
}
export const PANELS = { plans: { title: '待辦和日程', icon: 'calendar-check', V: Plans }, points: { title: '重點', icon: 'sparkles', V: Points }, mind: { title: '心智圖', icon: 'network', V: Mind } };
