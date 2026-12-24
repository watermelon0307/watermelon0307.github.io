// 「問與圖」：用一句話問。先用離線規則聽，聽不懂又有模型時，只把問題、欄名和三列樣本交出去換成步驟，答案一律在這台裝置算。
import { html, useState, useRef, useEffect } from '../../core/lib.mjs';
import { Btn, IconBtn, Icon, Input, menu, toast, confirm, Spinner, useAsync, useTalk } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { canShareWithAI } from '../../core/registry.mjs';
import { shortId } from '../../core/id.mjs';
import { sayStep } from './engine/steps.mjs';
import { show, TYPES } from './engine/frame.mjs';
import { doubt } from './engine/say.mjs';
import { MiniTable } from './form.mjs';

export const KINDS = [['bar', '長條圖', 'chart-column'], ['hbar', '橫條圖', 'chart-bar'], ['line', '折線圖', 'chart-line'], ['donut', '圓環圖', 'chart-pie'], ['table', '表格', 'table']];
const label = (v, c) => (v === null ? '沒有填' : /^\d 週/.test(v) ? String(v).slice(2) : c.type === 'date' ? show(v, c) : show(v, c));
/** 答案的小表 → 圖表吃的東西。兩層分組時，第二層各自一組顏色 */
export function chartProps(a, type) {
  const { table: t, look } = a, cols = t.cols, V = cols.at(-1), k = cols.length - 1, unit = V.fmt === 'money:元' ? '元' : V.fmt?.startsWith('money:') ? V.fmt.slice(6) : undefined, format = V.fmt === 'percent' ? 'percent' : undefined;
  if (look.type === 'scatter') return { type: 'scatter', data: t.rows.map((r) => ({ [look.x]: r[0], [look.y]: r[1] })), x: look.x, y: look.y, xName: look.x, yName: look.y, trend: true };
  if (k === 2 && type !== 'donut') {
    const total = new Map(); for (const r of t.rows) total.set(r[1], (total.get(r[1]) || 0) + (r[2] || 0)); const keep = [...total].sort((x, y) => y[1] - x[1]).slice(0, 8).map((x) => x[0]), by = new Map(); for (const r of t.rows) { const x = label(r[0], cols[0]); if (!by.has(x)) by.set(x, { x }); if (keep.includes(r[1])) by.get(x)['g' + keep.indexOf(r[1])] = r[2]; }
    return { type: type === 'line' ? 'line' : 'bar', data: [...by.values()], x: 'x', series: keep.map((g, i) => ({ key: 'g' + i, name: label(g, cols[1]) })), unit, format, ...(type === 'hbar' ? { direction: 'horizontal' } : {}), ...(type !== 'line' ? { stacked: true } : {}) };
  }
  const rows = t.rows.slice(0, 60).map((r) => ({ name: cols.slice(0, k).map((c, i) => label(r[i], c)).join('・'), value: r[k] })); if (type === 'donut') return { type: 'donut', data: rows.filter((r) => r.value > 0), unit, format };
  return { type: type === 'line' ? 'line' : 'bar', data: rows, x: 'name', series: [{ key: 'value', name: V.name }], unit, format, ...(type === 'hbar' ? { direction: 'horizontal' } : type === 'bar' && rows.length <= 12 ? { direction: 'vertical' } : {}) };
}
export function Picture({ a, type, title }) {
  const [m, error] = useAsync(() => import('../../charts/index.mjs'), []), t = a.table; if (type === 'number' || t.cols.length === 1) return t.cols.length === 1 ? html`<p class="dl-big">${show(t.rows[0]?.[0] ?? null, t.cols[0]) || '—'}</p>` : null; if (type === 'table' || !t.rows.length) return t.rows.length ? html`<${MiniTable} table=${t} max=${12} more />` : null;
  if (error) return html`<${MiniTable} table=${t} max=${12} more />`; return m ? html`<${m.Chart} ...${chartProps(a, type)} title=${title} height=${240} table=${false} />` : html`<div class="dl-busy"><${Spinner} /></div>`;
}

// ---------- 問 ----------
const SHAPE = '{"steps":[…],"look":{"type":"bar|line|donut|number|table|scatter","x":"散布圖才要","y":"散布圖才要"}}';
export async function askModel(q, lab) {
  const { complete } = await import('../../ai/agent.mjs'), { wrapData } = await import('../../ai/context.mjs'), out = lab.out.peek(), { rows } = await lab.call('page', { from: 0, to: 3 }), cols = out.cols.map((c) => `- ${c.name}（${TYPES[c.type]}）`).join('\n'), sample = rows.map((r) => r.map((v, i) => `${out.cols[i].name}=${show(v, out.cols[i]) || '空白'}`).join('，')).join('\n'), { STEP_HELP } = await import('./toollist.mjs');
  const got = await complete({ use: 'extract', json: true, maxTokens: 900, system: `你把使用者對一份表格的問題改寫成計算步驟。${STEP_HELP}\n分組之後算出來的欄名是「欄名（總和）」「欄名（平均）」「筆數」，日期分組是「欄名（月）」。只用下面列出的欄，不要自己算答案。輸出：${SHAPE}`, prompt: `今天是 ${new Date().toISOString().slice(0, 10)}。共 ${out.n} 列。\n欄位：\n${cols}\n${wrapData('樣本三列', sample)}\n問題：${q}` });
  return { steps: got?.steps || [], look: got?.look || { type: 'bar' } };
}
async function mayUseModel(o) {
  if (!canShareWithAI(o)) return false; const { aiReady } = await import('../../ai/agent.mjs'); if (!aiReady('extract')) return false; const was = settings.peek('datalab.model', null); if (was !== null) return was;
  const ok = await confirm({ title: '請模型幫忙聽懂這一句？', text: '會送出你的問題、欄名和三列樣本。整份資料留在這台裝置，答案也在這裡算。', ok: '可以', cancel: '不用' }); settings.set('datalab.model', !!ok); return !!ok;
}
const noteOf = (spec) => `${doubt(spec)}，先照其他的字算`;
/** 一句話 → { spec, by, note }；完全聽不懂回 null */
export async function understand(q, lab) {
  const rule = await lab.call('ask', { steps: lab.steps, q }); if (rule && !rule.spec.left) return { spec: rule.spec, by: 'rule', ...(rule.spec.lack && { note: noteOf(rule.spec) }) };
  if (await mayUseModel(lab.o)) try { const spec = await askModel(q, lab); await lab.call('ask', { steps: lab.steps, spec }); return { spec, by: 'model' }; } catch (e) { if (e.code !== 'none') console.warn(e); }
  return rule ? { spec: rule.spec, by: 'rule', note: noteOf(rule.spec) } : null;
}

export function Answers({ lab }) {
  const o = store.get(lab.id), out = lab.out.value, [q, setQ] = useState(''), [busy, setBusy] = useState(false), [miss, setMiss] = useState(''), asks = o?.asks || [], talk = useTalk({ value: q, set: setQ, who: 'datalab' });
  const run = async (text = q) => { const t = text.trim(); if (!t || busy) return; setBusy(true); setMiss(''); try { const r = await understand(t, lab); if (!r) setMiss(t); else { store.update(lab.id, { asks: [{ id: shortId(6), q: t, spec: { steps: r.spec.steps, look: r.spec.look }, by: r.by, ...(r.note ? { note: r.note } : {}) }, ...(store.peek(lab.id).asks || [])] }, { label: '問一個問題' }); setQ(''); } } catch (e) { toast(e.message, { tone: 'bad' }); } setBusy(false); };
  return html`<div class="dl-ask"><form onSubmit=${async (e) => { e.preventDefault(); run(await talk.done()); }}><${Input} value=${q} onInput=${setQ} size="l" icon="search" placeholder=${out.ideas[0] ? `例如：${out.ideas[0]}` : '用一句話問'} aria-label="問這份資料" end=${talk.can && html`<${IconBtn} n="mic" size="s" label=${talk.on ? '停止聽寫' : '用說的'} on=${talk.on || undefined} onClick=${talk.toggle} />`} /><${Btn} kind="primary" type="submit" busy=${busy} disabled=${!q.trim()}>問</${Btn}></form>
    ${miss && html`<p class="dl-miss" role="status">「${miss}」還聽不懂。說出欄名會比較準，例如「${out.ideas[0] || `每個${out.cols[0].name}有幾筆`}」。</p>`}
    ${out.ideas.length > 0 && html`<div class="dl-pills">${out.ideas.map((t) => html`<button type="button" key=${t} class="dl-pill" onClick=${() => run(t)}>${t}</button>`)}</div>`}
    ${asks.map((a) => html`<${Answer} key=${a.id} a=${a} lab=${lab} />`)}</div>`;
}
/** 一個問題一張卡：先說答案，再看圖；資料整理過就自己重算 */
function Answer({ a, lab }) {
  const box = useRef(), [r, setR] = useState(null), [how, setHow] = useState(false), ver = lab.ver.value, key = JSON.stringify(a.spec); useEffect(() => { let on = true; lab.call('ask', { steps: lab.steps, spec: a.spec }).then((x) => on && setR(x), (e) => on && setR({ error: e.message })); return () => { on = false; }; }, [ver, key]);
  const patch = (p, label) => store.update(lab.id, { asks: lab.o.asks.map((x) => (x.id === a.id ? { ...x, ...p } : x)) }, { label }), type = a.type || r?.look?.type, can = r?.table && r.look.type !== 'scatter' && r.table.cols.length > 1;
  const more = (el) => menu(el, [...(can ? KINDS.filter(([k]) => k !== 'donut' || r.table.cols.length === 2).map(([k, name, icon]) => ({ label: name, icon, checked: k === type, run: () => patch({ type: k }, '換圖') })) : []), can && '-', { label: '存成圖片', icon: 'image-down', disabled: !box.current?.querySelector('svg, canvas'), run: async () => { try { const m = await import('../../charts/index.mjs'); await m.downloadChart(box.current, { name: a.q }); } catch (e) { console.warn(e); toast('圖片沒有存成功，再試一次。', { tone: 'bad' }); } } }, { label: '放進筆記', icon: 'file-text', run: () => import('./save.mjs').then((m) => m.answerToNote(lab, a, r, type)) }, r?.spec?.steps.length > 0 && { label: '套用成整理步驟', icon: 'list-plus', run: () => { lab.add(...r.spec.steps); toast('加進整理步驟了', { undo: true }); } }, '-', { label: '刪掉', icon: 'trash-2', danger: true, run: () => { store.update(lab.id, { asks: lab.o.asks.filter((x) => x.id !== a.id) }, { label: '刪掉一個答案' }); toast('刪掉了', { undo: true }); } }]);
  return html`<article class="dl-ans" ref=${box}><header><h3>${a.q}</h3><${IconBtn} n="ellipsis" size="s" label="這個答案的更多動作" onClick=${(e) => more(e.currentTarget)} /></header>
    ${!r ? html`<div class="dl-busy"><${Spinner} /></div>` : r.error ? html`<p class="dl-miss">${r.error} 可能是整理時改了欄名，重新問一次就好。</p>` : html`<p class="dl-say">${r.text}</p>${a.note && html`<p class="dl-hint">${a.note}</p>`}<${Picture} a=${r} type=${type} />
    <button type="button" class="dl-how" aria-expanded=${how} onClick=${() => setHow(!how)}><${Icon} n=${how ? 'chevron-down' : 'chevron-right'} size=${15} />怎麼算的</button>${how && html`<ol class="dl-how-l">${r.spec.steps.length ? r.spec.steps.map((s, i) => html`<li key=${i}>${sayStep(s)}</li>`) : html`<li>用「${r.look.x}」和「${r.look.y}」兩欄的每一筆</li>`}${a.by === 'model' && html`<li>問題由模型改寫成這些步驟，數字是在這台裝置算的</li>`}</ol>`}`}</article>`;
}

