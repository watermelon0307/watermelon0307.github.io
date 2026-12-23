// 詳細頁的「真的預覽」：每一種外掛長什麼樣就給看什麼。還沒安裝的用範例資料在沙盒裡跑，不碰真的內容。
import { html, useEffect, useMemo, useRef, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { today, addDays, fmtRelDay } from '../../core/time.mjs';
import { go } from '../../core/router.mjs';
import { cx, Btn, Icon, List, Row, Seg, Note, Skeleton, Md, toast, loadCSS } from '../../core/ui.mjs';
import { Mini } from '../../core/ui/look.mjs';
import { draft, runExt } from '../../ext/run.mjs';
import { ExtPart, runnerOf } from '../../ext/parts.mjs';
import { sampleNote } from '../../ext/sample.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const SIZE = { s: '小', m: '中', l: '大' };
/** 還沒裝的開一份試跑的；裝好的用真的那一份 */
export function useRunner(pack, rec) {
  const live = !!rec?.on, d = useMemo(() => (pack?.code && !live ? draft({ manifest: pack.manifest, code: pack.code, config: rec?.config, say: (t) => toast(String(t)) }) : null), [pack, live]); useEffect(() => () => d?.close(), [d]);
  return live ? runnerOf(rec.extId) : d?.run;
}
/** 問外掛要一份資料來顯示 */
function useAsk(run, kind, part, args, key) { const [s, set] = useState({}); useEffect(() => { if (!run) return; let live = true; set({}); run().then((x) => x.call(kind, part, args)).then((v) => live && set({ v }), (e) => live && set({ bad: e.message })); return () => { live = false; }; }, [run, key]); return s; }
const Wait = ({ s, children }) => (s.bad ? html`<${Note} tone="bad">${s.bad}</${Note}>` : s.v === undefined ? html`<${Skeleton} lines=${3} />` : children(s.v));

function WidgetLook({ w, run, rec, size, onSize }) {
  const sizes = w.sizes?.length ? w.sizes : ['m'], [cfg, setCfg] = useState({}); return html`<div class="xs-stage"><div class=${`xs-w is-${size}`}><h3>${w.name}</h3><${ExtPart} key=${size} id=${rec?.extId} run=${run} part=${w.id} props=${{ size, cfg }} setCfg=${(p) => setCfg((c) => ({ ...c, ...p }))} /></div></div>${sizes.length > 1 && html`<div class="xs-pick"><${Seg} size="s" label="大小" value=${size} onChange=${onSize} options=${sizes.map((s) => ({ v: s, label: SIZE[s] }))} /></div>`}`;
}
function BlockLook({ b, run, rec }) { const [data, set] = useState(() => structuredClone(b.data || {})); return html`<div class="xs-stage is-paper"><p>寫到一半，插一塊進來：</p><${ExtPart} id=${rec?.extId} kind="block" run=${run} part=${b.id} props=${{ block: data, readOnly: false }} update=${(p) => set((d) => ({ ...d, ...p }))} /></div>`; }
const Tiles = ({ list, value, onPick, draw, label }) => html`<div class="xs-tiles" role="radiogroup" aria-label=${label}>${list.map((p) => html`<button type="button" role="radio" aria-checked=${value === p.id} key=${p.id} class=${value === p.id ? 'is-on' : ''} onClick=${() => onPick(p.id)}>${draw(p)}<b>${p.name}</b>${p.desc && html`<small>${p.desc}</small>`}</button>`)}</div>`;
const ThemeLook = ({ m, pick, onPick }) => html`<${Tiles} label="主題" list=${m.themes} value=${pick} onPick=${onPick} draw=${(p) => html`<${Mini} id=${'try-' + p.id} t=${{ id: 'try-' + p.id, k: p.k || p.data?.k, vars: p.vars || p.data?.vars }} />`} />`;
function HatLook({ m, pick, onPick }) {
  const [ready, set] = useState(null), [M, setM] = useState(null);
  useEffect(() => { let ids = [], gone = false; Promise.all([import('../../mascot/index.mjs'), import('../../mascot/hats.mjs'), import('../../mascot/parts.mjs'), import('../../ext/wire.mjs')]).then(([cz, { HATS }, H, { drawHat }]) => { if (gone) return; for (const p of m.hats) { const id = 'try-' + p.id; ids.push(id); HATS[id] = { name: p.name, tilt: +p.tilt || 0, draw: () => drawHat(p.shapes || p.data?.shapes, H) }; } setM({ C: cz.Chizu }); set(() => () => ids.forEach((i) => delete HATS[i])); }); return () => { gone = true; import('../../mascot/hats.mjs').then(({ HATS }) => ids.forEach((i) => delete HATS[i])); }; }, []);
  return html`<${Tiles} label="造型" list=${m.hats} value=${pick} onPick=${onPick} draw=${(p) => (ready && M ? html`<span class="xs-hat"><${M.C} size=${112} hat=${'try-' + p.id} animated=${false} label=${p.name} /></span>` : html`<span class="xs-hat" />`)} />`;
}
const SkillLook = ({ m }) => html`<div class="xs-reads">${m.skills.map((s) => { const body = String(s.text || s.body || '').replace(/^---[\s\S]*?\n---\s*/, ''), desc = s.desc || /description:\s*(.+)/.exec(s.text || '')?.[1]; return html`<details key=${s.id}><summary><${Icon} n="graduation-cap" size=${20} /><span><b>${s.name}</b><small>${desc}</small></span><${Icon} n="chevron-down" size=${18} /></summary><div><${Md} text=${body} /></div></details>`; })}</div>`;
function FlowLook({ m }) {
  const [F, set] = useState(null); useEffect(() => { import('../../flow/index.mjs').then(set, () => {}); }, []); const icon = (t) => F?.nodeType(t)?.icon || 'circle';
  return html`${(m.flows || []).map((f) => { const j = f.data || f.flow || f; return html`<ol key=${f.id} class="xs-steps"><li><${Icon} n="calendar-clock" size=${18} />${f.desc || '照設定的時間開始'}</li>${(j.nodes || []).map((n) => html`<li key=${n.id}><${Icon} n=${icon(n.type)} size=${18} />${n.name || n.type}</li>`)}</ol>`; })}${m.nodes && html`<${List}>${m.nodes.map((n) => html`<${Row} key=${n.id} icon=${n.icon || 'workflow'} title=${n.name} sub=${n.desc} />`)}</${List}>`}`;
}
function LangLook({ m }) { const w = m.languages[0].words || m.languages[0].data?.words || m.languages[0].data || {}, show = ['今日', '待辦', '日程', '新增待辦', '開始專注', '{n} 分鐘前', '問芝芝', '搜尋'].filter((k) => w[k]); return html`<table class="xs-words"><tbody>${(show.length ? show : Object.keys(w).slice(0, 8)).map((k) => html`<tr key=${k} data-no-hans><th>${k.replace('{n}', '5')}</th><td>${w[k].replace('{n}', '5')}</td></tr>`)}</tbody></table>`; }
export function TableLook({ columns, rows, max = 8 }) { return html`<div class="xv-tb xs-table" tabindex="0"><table><thead><tr>${columns.map((c) => html`<th key=${c.id}>${c.name}</th>`)}</tr></thead><tbody>${rows.slice(0, max).map((r, i) => html`<tr key=${i}>${columns.map((c) => html`<td key=${c.id}>${r[c.id] === true ? '是' : r[c.id] === false ? '' : Array.isArray(r[c.id]) ? r[c.id].join('、') : String(r[c.id] ?? '').slice(0, 80)}</td>`)}</tr>`)}</tbody></table></div>`; }
const NAMES = { title: '標題', due: '期限', tags: '標籤', priority: '重要', markdown: '內容', url: '網址', note: '備註' };
function ImportLook({ p, run }) {
  const s = useAsk(p.sample && run, 'importer', p.id, [{ name: p.sample?.name || 'sample.txt', text: p.sample?.text || '', options: {} }], p.id); if (!p.sample) return html`<p class="xs-none"><${Icon} n="file-up" size=${20} /><span>可以讀 ${(p.accept || []).filter((a) => a[0] === '.').join('、') || '文字檔'}。會先給你看內容，按下匯入才放進來。</span></p>`;
  return html`<div class="xs-turn"><pre class="xs-pre">${p.sample.text}</pre><${Icon} n="arrow-down" size=${20} title="變成" /><${Wait} s=${s}>${(v) => { const items = v?.items || [], ids = [...new Set(items.flatMap((x) => Object.keys(x)))].filter((k) => NAMES[k]).slice(0, 5); return html`<${TableLook} columns=${ids.map((id) => ({ id, name: NAMES[id] }))} rows=${items} />`; }}</${Wait}></div>`;
}
function ExportLook({ p, run }) { const s = useAsk(run, 'exporter', p.id, [{ object: sampleNote() }], p.id); return html`<${Wait} s=${s}>${(v) => html`<pre class="xs-pre">${typeof v?.data === 'string' ? v.data.slice(0, 1200) : '（這種格式不是文字，裝好後匯出看看）'}</pre>`}</${Wait}>`; }
function CalendarLook({ p, run }) { const s = useAsk(run, 'calendar', p.id, [{ from: today(), to: addDays(today(), 60) }], p.id); return html`<div><h3>${p.name}</h3><${Wait} s=${s}>${(v) => html`<ul class="xs-days" style=${{ '--c': /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : 'var(--accent)' }}>${(v || []).slice(0, 5).map((x, i) => html`<li key=${i}><i /><b>${x.title}</b><span>${fmtRelDay(x.date)}</span></li>`)}</ul>`}</${Wait}></div>`; }
function CanvasLook({ p, run }) {
  const s = useAsk(run, 'canvas', p.id, [{}], p.id), [T, set] = useState(null); useEffect(() => { Promise.all([import('../canvas/thumb.mjs'), import('../../ext/files.mjs')]).then(([a, b]) => set({ Thumb: a.Thumb, clean: b.cleanDoc })); }, []);
  return html`<div class="xs-stage"><${Wait} s=${T ? s : {}}>${(v) => html`<div class="xs-canvas"><${T.Thumb} doc=${T.clean(v)} px=${420} ratio=${1} whole label=${p.name} /></div>`}</${Wait}></div>`;
}
/** 讀進來、存成資料庫、之後更新：同一個名稱的那一筆會換新，自己加的欄位不動 */
function SourceLook({ p, rec }) {
  const [s, set] = useState(null), [busy, setBusy] = useState(''), [bad, setBad] = useState(''), dbId = rec?.links?.[p.id], had = dbId && store.get(dbId) && !store.get(dbId).deletedAt; if (!rec?.on) return html`<p class="xs-none"><${Icon} n="table-properties" size=${20} /><span>裝好後填上網址，就看得到內容。讀進來的東西會變成一個資料庫。</span></p>`;
  const load = async () => { setBusy('load'); setBad(''); try { const { readSource } = await import('../../ext/files.mjs'), v = await readSource(rec.extId, p); if (!v.rows.length) throw new Error('讀到了，但裡面沒有資料'); set(v); return v; } catch (e) { setBad(e.message); return null; } finally { setBusy(''); } };
  const save = async () => { const v = s || (await load()); if (!v) return; setBusy('save'); try { const { toDatabase } = await import('./source.mjs'), { extOf } = await import('../../ext/run.mjs'), r = await toDatabase(extOf(rec.extId), p, v); toast(r.text, { undo: true, tone: 'ok' }); go('#/database/' + r.id); } catch (e) { setBad(e.message); } finally { setBusy(''); } };
  return html`<div class="xs-src">${bad && html`<${Note} tone="bad">${bad}</${Note}>`}${s ? html`<${TableLook} columns=${s.columns} rows=${s.rows} /><p class="xs-small">共 ${s.rows.length} 列，${s.columns.length} 欄</p>` : html`<p class="xs-none"><${Icon} n="table-properties" size=${20} /><span>${had ? '按「更新資料庫」會重新讀一次，同名的那一筆換成新的。' : '先在下面填好設定，再讀一次看看對不對。'}</span></p>`}<div class="cz-btns"><${Btn} icon="eye" busy=${busy === 'load'} onClick=${load}>讀讀看</${Btn}><${Btn} kind=${s || had ? 'primary' : undefined} icon="database" busy=${busy === 'save'} disabled=${!s && !had} onClick=${save}>${had ? '更新資料庫' : '存成資料庫'}</${Btn}></div></div>`;
}
function TemplateLook({ m }) { const [L, set] = useState(null); useEffect(() => { import('../templates/look.mjs').then((x) => set({ Look: x.Look }), () => {}); }, []); return html`<div class="xs-tpls">${m.templates.map((t) => html`<figure key=${t.id}><div>${L ? html`<${L.Look} t=${t} />` : html`<${Skeleton} lines=${4} />`}</div><figcaption><b>${t.name}</b><small>${t.desc}</small></figcaption></figure>`)}</div>`; }

/** run：自己開好的試跑（開發者中心用，才接得到它印的字）*/
export function Looks({ pack, rec, pick, onPick, size, onSize, run: given }) {
  const m = (rec || pack).manifest, own = useRunner(given ? null : pack, rec), run = given || own, wait = pack ? null : html`<${Skeleton} lines=${4} />`; if (wait && !rec) return wait; const el = useRef(), go2 = run || (() => runExt(m.id));
  return html`<div class="xs-looks" ref=${el}>${m.widgets?.map((w) => run && html`<${WidgetLook} key=${w.id} w=${w} run=${go2} rec=${rec?.on ? rec : null} size=${size} onSize=${onSize} />`)}${m.blocks?.map((b) => run && html`<${BlockLook} key=${b.id} b=${b} run=${go2} rec=${rec?.on ? rec : null} />`)}${m.themes && html`<${ThemeLook} m=${m} pick=${pick} onPick=${onPick} />`}${m.hats && html`<${HatLook} m=${m} pick=${pick} onPick=${onPick} />`}${m.templates && html`<${TemplateLook} m=${m} />`}${m.skills && html`<${SkillLook} m=${m} />`}${(m.flows || m.nodes) && html`<${FlowLook} m=${m} />`}
    ${m.importers?.map((p) => html`<${ImportLook} key=${p.id} p=${p} run=${run} />`)}${m.exporters?.map((p) => html`<${ExportLook} key=${p.id} p=${p} run=${run} />`)}${m.canvas?.map((p) => html`<${CanvasLook} key=${p.id} p=${p} run=${run} />`)}${m.calendars?.map((p) => html`<${CalendarLook} key=${p.id} p=${p} run=${run} />`)}${m.sources?.map((p) => html`<${SourceLook} key=${p.id} p=${p} rec=${rec} />`)}${m.languages && html`<${LangLook} m=${m} />`}${m.mcp?.map((p) => html`<${List} key=${p.id}><${Row} icon="plug" title=${p.name} sub=${p.desc} /><${Row} icon="globe" title=${p.url} sub="連接後，芝芝用它的工具前會先問你" /></${List}>`)}${m.commands && html`<${List}>${m.commands.map((c) => html`<${Row} key=${c.id} icon=${c.icon || 'zap'} title=${c.name} sub=${c.desc || '從指令面板執行'} />`)}</${List}>`}</div>`;
}

