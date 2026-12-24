// 快速記錄（＋）：先把想到的寫下來，分類晚一點再說。寫的時候離線規則會猜這是日程、待辦還是筆記，猜錯點一下就能換。
import { html, useState, useEffect, useRef, useLayoutEffect } from '../core/lib.mjs';
import { store } from '../core/store.mjs';
import { settings } from '../core/settings.mjs';
import { blobs } from '../core/blobs.mjs';
import { tools, toolIcon, isOn, captureList, runTool, routeOf } from '../core/registry.mjs';
import { go } from '../core/router.mjs';
import { Icon, IconBtn, Btn, Chip, Img, Kbd, Input, DateField, TimeField, sheet, toast, pickFiles, useTalk, useDebounced, useFileDrop, cx, isPhone, isMac } from '../core/ui.mjs';
import { tidyPreview } from '../core/preview.mjs';
import { ask } from './ai.mjs';

let open = null;
// as：'auto' | 'inbox' | 'note' | 'task' | 'event'　date：從某一天的頁面打開時帶進來，句子裡沒說日期就用這天
export function openCapture({ text = '', as = 'auto', files = [], date } = {}) { if (open) return open; open = sheet(({ close }) => html`<${Capture} close=${close} text0=${text} as0=${as} files0=${files} date=${date} />`, { bare: true, cls: 'is-cap', title: '記下新的東西', size: 'm', keepFocus: true }); open.done.then(() => { open = null; }); return open; }
const AS = [['auto', '自動', 'magic-wand'], ['inbox', '收件箱', 'tray'], ['task', '待辦', 'check-circle'], ['event', '日程', 'calendar-plus'], ['note', '筆記', 'note']];
const TOOL = { inbox: 'add_inbox', task: 'create_task', event: 'create_event', note: 'create_note' };

// 一個問題：先給選項，選項裡沒有的，自己選日期、時刻或填上去
function Question({ q, value, onPick, onDone }) {
  const vals = (q.options || []).map((o) => o.value ?? o), own = value !== undefined && !vals.includes(value) ? value : null, more = vals.length > 0;
  return html`<div class="sh-plan-q" role="group" aria-label=${q.text}><span>${q.text}</span><div class="cz-chips">${(q.options || []).map((o) => { const v = o.value ?? o; return html`<${Chip} key=${o.label ?? o} on=${value === v} onClick=${() => onPick(v)}>${o.label ?? o}</${Chip}>`; })}
    ${q.type === 'date' ? html`<${DateField} size="s" value=${own} placeholder=${more ? '別天' : '選日期'} label=${q.text} clear=${false} onChange=${onPick} />` : q.type === 'time' ? html`<${TimeField} size="s" value=${own === null || /^\d/.test(own) ? own : null} placeholder=${more ? '別的時間' : '選時間'} label=${q.text} clear=${false} onChange=${onPick} />`
      : q.type === 'number' ? html`<${Input} class="sh-plan-in is-n" type="number" inputmode="decimal" value=${own ?? ''} placeholder=${more ? '其他' : ''} aria-label=${q.text} onInput=${(v) => onPick(v === '' ? undefined : +v)} onEnter=${onDone} />` : q.type === 'text' ? html`<${Input} class="sh-plan-in" value=${own ?? ''} placeholder=${more ? '其他' : '寫在這裡'} aria-label=${q.text} onInput=${(v) => onPick(v.trim() ? v : undefined)} onEnter=${onDone} />` : null}</div></div>`;
}

// 選好的答案填進參數：先看的方案和存下去的要一模一樣
function filled(p, i, picks) {
  const a = structuredClone(p.args);
  for (const q of p.ask || []) { const v = picks[i + q.field]; if (v === undefined) continue; const path = String(q.field).split('.'); let o = a; while (path.length > 1) o = o[path.shift()] ||= {}; o[path[0]] = v; q.apply?.(a, v); }
  return a;
}
// 日程這種有方案的：存之前就看得到排在什麼時候、哪一次會撞到、改到哪裡
let Preview = null;
const hasPlan = (t) => !!(t.look && t.preview);
async function planOf(p, args) { if (!hasPlan(p.tool)) return null; try { const [v, ui] = await Promise.all([p.tool.preview(args, { card: true }), import('../core/ui/preview.mjs')]); Preview = ui.ToolPreview; return tidyPreview(v); } catch { return null; } }
const Told = ({ p, view }) => (view ? html`<${Preview} value=${view} max=${8} />` : view === undefined && hasPlan(p.tool) ? null : html`<small>${p.tool.brief?.(p.args) || p.tool.title}</small>`);

// 「不想活了」這種話：先把關心的卡片放出來，沒有就是 null
async function careFor(t) { if (!t.trim()) return null; const kind = (await import('../text/care.mjs')).needsCare(t); return kind && { kind, Card: (await import('../modules/mood/reach.mjs')).CareCard }; }

function Capture({ close, text0, as0, files0, date }) {
  const [text, set] = useState(text0 || settings.peek('cap.draft', '')), [as, setAs] = useState(as0), [plans, setPlans] = useState([]), [picks, setPicks] = useState({}), [views, setViews] = useState({ of: null, list: [] }), [files, setFiles] = useState([]), [busy, setBusy] = useState(false), ta = useRef(), box = useRef(), n = useRef(0), talk = useTalk({ value: text, set, who: 'capture' }), mic = talk.on;
  useEffect(() => { const t = setTimeout(() => { const el = ta.current; el?.focus(); el?.setSelectionRange(el.value.length, el.value.length); }, 60); if (files0.length) add(files0); return () => clearTimeout(t); }, []);
  useLayoutEffect(() => { const el = ta.current; if (el) { el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, innerHeight * 0.4) + 'px'; } }, [text]);
  const plansOf = async (t) => { if (!t.trim()) return []; const { plan } = await import('../ai/rules.mjs'); return (await plan(t, date ? { date } : {})).filter((p) => p.tool.perm === 'create' && p.score >= 0.6); };
  const [care, setCare] = useState(null), think = useDebounced(async (t) => { const me = ++n.current, [r, c] = await Promise.all([plansOf(t), careFor(t)]); if (me === n.current) { setPlans(r); setPicks({}); setCare(c); } }, 160);
  useEffect(() => { settings.set('cap.draft', text || undefined); think(text); }, [text]);
  useEffect(() => { let on = true; Promise.all(plans.map((p, i) => planOf(p, filled(p, i, picks)))).then((list) => on && setViews({ of: plans, list })); return () => { on = false; }; }, [plans, picks]);
  const add = async (list) => { for (const f of list) { const id = await blobs.put(f, { name: f.name }); setFiles((l) => [...l, { id, name: f.name, mime: f.type, size: f.size }]); } };
  useFileDrop(box, (d) => { if (d.files.length) add(d.files); else if (d.text || d.url) set((t) => (t ? t + '\n' : '') + (d.text || d.url)); });
  const auto = as === 'auto' && plans.length > 0 && !files.length, missing = auto && plans.some((p, i) => (p.ask || []).some((q) => picks[i + q.field] === undefined));
  const left = auto ? plans.flatMap((p, i) => (p.ask || []).filter((q) => picks[i + q.field] === undefined)) : [], need = { date: '先選日期', time: '先選時間', pick: '先選一個' }[left[0]?.type] || '先回答';
  const finish = (msg, r) => { set(''); setFiles([]); settings.set('cap.draft', undefined); close(); const o = r?.ids?.length === 1 && store.peek(r.ids[0]); if (msg) toast(msg, { undo: r?.undoId, action: undefined, icon: 'check-circle' }); return o; };
  const save = async () => {
    if (busy || (!text.trim() && !files.length)) return; setBusy(true);
    try {
      const t = (await talk.done()).trim(); let list = plans;
      if (t !== text.trim()) { list = await plansOf(t); if (as === 'auto' && !files.length && list.some((p) => p.ask?.length)) { setPlans(list); setPicks({}); return; } }   // 最後一句讓內容變了：重新判斷，要問的先問
      if (as === 'auto' && list.length > 0 && !files.length) { let last; for (const [i, p] of list.entries()) last = await runTool(p.tool.name, filled(p, i, picks), { source: 'user' }); finish(list.length > 1 ? `已建立 ${list.length} 項` : last.message, last); }
      else { const kind = as === 'auto' ? 'inbox' : as, name = tools.has(TOOL[kind]) ? TOOL[kind] : TOOL.inbox; const args = name === 'add_inbox' ? { text: t, files } : name === 'create_note' ? { title: t.split('\n')[0].slice(0, 60), markdown: t.split('\n').slice(1).join('\n').trim(), files } : { ...(date && !['inbox', 'note'].includes(kind) && { date }), ...(list.find((p) => p.tool.name === name)?.args || { title: t.split('\n')[0] }) }; const r = await runTool(name, args, { source: 'user' }); finish(kind === 'inbox' ? '已放進收件箱' : r.message, r); }
    } catch (e) { toast(e.message, { tone: 'bad' }); } finally { setBusy(false); }
  };
  const key = (e) => { if (e.isComposing || e.keyCode === 229) return; if (e.key === 'Enter' && (isMac ? e.metaKey : e.ctrlKey)) { e.preventDefault(); save(); } };
  return html`<div class="sh-cap" ref=${box} onKeyDown=${key}><textarea ref=${ta} rows="2" value=${text} placeholder="告訴芝芝你想記下什麼……" aria-label="想記下的內容" onInput=${(e) => set(e.target.value)} onPaste=${(e) => { const f = [...(e.clipboardData?.files || [])]; if (f.length) { e.preventDefault(); add(f); } }} />
    ${care && html`<${care.Card} kind=${care.kind} class="sh-cap-care" />`}
    ${files.length > 0 && html`<div class="sh-cap-fs">${files.map((f) => html`<span key=${f.id}>${f.mime?.startsWith('image/') ? html`<${Img} id=${f.id} />` : html`<${Icon} n="file" />`}<small>${f.name}</small><${IconBtn} n="x" size="s" label="移除" onClick=${() => { setFiles((l) => l.filter((x) => x.id !== f.id)); blobs.remove(f.id); }} /></span>`)}</div>`}
    ${auto && html`<div class="sh-cap-p">${plans.map((p, i) => html`<div key=${i} class="sh-plan"><span class="cz-row-ic t-cheese"><${Icon} n=${toolIcon(p.tool)} /></span><div><b>${p.args.title || p.text}</b><${Told} p=${p} view=${views.of === plans ? views.list[i] : undefined} />${(p.ask || []).map((q) => html`<${Question} key=${q.field} q=${q} value=${picks[i + q.field]} onPick=${(v) => setPicks((m) => ({ ...m, [i + q.field]: v }))} onDone=${() => !missing && save()} />`)}</div></div>`)}</div>`}
    <div class="sh-cap-as" role="radiogroup" aria-label="存成">${AS.filter(([k]) => k === 'auto' || (tools.has(TOOL[k]) && isOn(tools.get(TOOL[k]).module))).map(([k, l, ic]) => html`<button type="button" role="radio" key=${k} aria-checked=${as === k} class=${cx(as === k && 'is-on')} onClick=${() => { setAs(k); ta.current?.focus(); }}><${Icon} n=${ic} />${l}</button>`)}</div>
    <footer><${IconBtn} n="image" label="圖片" onClick=${async () => add(await pickFiles({ accept: 'image/*', multiple: true }))} />${isPhone.value && html`<${IconBtn} n="camera" label="拍照" onClick=${async () => add(await pickFiles({ accept: 'image/*', capture: 'environment' }))} />`}<${IconBtn} n="paperclip" label="檔案" onClick=${async () => add(await pickFiles({ multiple: true }))} />${talk.can && html`<${IconBtn} n="microphone" label=${mic ? '停止聽寫' : '用說的'} on=${mic} class=${mic ? 'is-live' : ''} onClick=${talk.toggle} />`}${captureList().map((c) => html`<${IconBtn} key=${c.id} n=${c.icon} label=${c.title} onClick=${async () => { const r = await c.run({ text, set, addFiles: add, close }); if (r?.close !== false && r) close(); }} />`)}<span class="sp" />${text.trim() && html`<${IconBtn} n="cat" label="交給芝芝處理" onClick=${() => { const t = text.trim(); set(''); settings.set('cap.draft', undefined); close(); ask(t, { images: files.filter((f) => f.mime?.startsWith('image/')).map((f) => f.id) }); }} />`}<${Btn} kind="primary" busy=${busy} disabled=${(!text.trim() && !files.length) || missing} onClick=${save} title=${isMac ? '⌘ Enter' : 'Ctrl + Enter'}>${missing ? need : '存下'}</${Btn}></footer></div>`;
}
