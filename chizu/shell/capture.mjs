// 快速記錄（＋）：先把想到的寫下來，分類晚一點再說。寫的時候離線規則會猜這是日程、待辦還是筆記，猜錯點一下就能換。
import { html, useState, useEffect, useRef, useLayoutEffect } from '../core/lib.mjs';
import { store } from '../core/store.mjs';
import { settings } from '../core/settings.mjs';
import { blobs } from '../core/blobs.mjs';
import { tools, isOn, captureList, runTool, routeOf } from '../core/registry.mjs';
import { go } from '../core/router.mjs';
import { listen, canListen } from '../core/speech.mjs';
import { Icon, IconBtn, Btn, Chip, Img, Kbd, sheet, toast, pickFiles, useDebounced, useFileDrop, cx, isPhone, isMac } from '../core/ui.mjs';
import { ask } from './ai.mjs';

let open = null;
// as：'auto' | 'inbox' | 'note' | 'task' | 'event'　date：從某一天的頁面打開時帶進來，句子裡沒說日期就用這天
export function openCapture({ text = '', as = 'auto', files = [], date } = {}) { if (open) return open; open = sheet(({ close }) => html`<${Capture} close=${close} text0=${text} as0=${as} files0=${files} date=${date} />`, { bare: true, cls: 'is-cap', title: '記下新的東西', size: 'm', keepFocus: true }); open.done.then(() => { open = null; }); return open; }
const AS = [['auto', '自動', 'magic-wand'], ['inbox', '收件箱', 'tray'], ['task', '待辦', 'check-circle'], ['event', '日程', 'calendar-plus'], ['note', '筆記', 'note']];
const TOOL = { inbox: 'add_inbox', task: 'create_task', event: 'create_event', note: 'create_note' };

function Capture({ close, text0, as0, files0, date }) {
  const [text, set] = useState(text0 || settings.peek('cap.draft', '')), [as, setAs] = useState(as0), [plans, setPlans] = useState([]), [picks, setPicks] = useState({}), [files, setFiles] = useState([]), [mic, setMic] = useState(null), [busy, setBusy] = useState(false), ta = useRef(), box = useRef(), n = useRef(0), base = useRef('');
  useEffect(() => { const t = setTimeout(() => { const el = ta.current; el?.focus(); el?.setSelectionRange(el.value.length, el.value.length); }, 60); if (files0.length) add(files0); return () => clearTimeout(t); }, []);
  useEffect(() => () => mic?.stop(), [mic]);
  useLayoutEffect(() => { const el = ta.current; if (el) { el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, innerHeight * 0.4) + 'px'; } }, [text]);
  const think = useDebounced(async (t) => { const me = ++n.current; if (!t.trim()) { setPlans([]); return; } const { plan } = await import('../ai/rules.mjs'), r = await plan(t, date ? { date } : {}); if (me === n.current) { setPlans(r.filter((p) => p.tool.perm === 'create' && p.score >= 0.6)); setPicks({}); } }, 160);
  useEffect(() => { settings.set('cap.draft', text || undefined); think(text); }, [text]);
  const add = async (list) => { for (const f of list) { const id = await blobs.put(f, { name: f.name }); setFiles((l) => [...l, { id, name: f.name, mime: f.type, size: f.size }]); } };
  useFileDrop(box, (d) => { if (d.files.length) add(d.files); else if (d.text || d.url) set((t) => (t ? t + '\n' : '') + (d.text || d.url)); });
  const auto = as === 'auto' && plans.length > 0 && !files.length, missing = auto && plans.some((p, i) => (p.ask || []).some((q) => picks[i + q.field] === undefined));
  const finish = (msg, r) => { set(''); setFiles([]); settings.set('cap.draft', undefined); close(); const o = r?.ids?.length === 1 && store.peek(r.ids[0]); toast(msg, { undo: r?.undoId, action: undefined, icon: 'check-circle' }); return o; };
  const save = async () => {
    const t = text.trim(); if (busy || (!t && !files.length)) return; mic?.stop(); setBusy(true);
    try {
      if (auto) { let last; for (const [i, p] of plans.entries()) { const a = structuredClone(p.args); for (const q of p.ask || []) { const v = picks[i + q.field]; if (v === undefined) continue; const path = String(q.field).split('.'); let o = a; while (path.length > 1) o = o[path.shift()] ||= {}; o[path[0]] = v; q.apply?.(a, v); } last = await runTool(p.tool.name, a, { source: 'user' }); } finish(plans.length > 1 ? `已建立 ${plans.length} 項` : last.message, last); }
      else { const kind = as === 'auto' ? 'inbox' : as, name = tools.has(TOOL[kind]) ? TOOL[kind] : TOOL.inbox; const args = name === 'add_inbox' ? { text: t, files } : name === 'create_note' ? { title: t.split('\n')[0].slice(0, 60), markdown: t.split('\n').slice(1).join('\n').trim(), files } : { ...(date && !['inbox', 'note'].includes(kind) && { date }), ...(plans.find((p) => p.tool.name === name)?.args || { title: t.split('\n')[0] }) }; const r = await runTool(name, args, { source: 'user' }); finish(kind === 'inbox' ? '已放進收件箱' : r.message, r); }
    } catch (e) { toast(e.message, { tone: 'bad' }); } finally { setBusy(false); }
  };
  const talk = async () => { if (mic) return mic.stop(); base.current = text ? text + '\n' : ''; try { const m = await listen({ who: 'capture', onText: (t) => set(base.current + t) }); setMic(m); await m.done; } catch (e) { toast(e.message, { tone: 'bad' }); } setMic(null); };
  const key = (e) => { if (e.isComposing || e.keyCode === 229) return; if (e.key === 'Enter' && (isMac ? e.metaKey : e.ctrlKey)) { e.preventDefault(); save(); } };
  return html`<div class="sh-cap" ref=${box} onKeyDown=${key}><textarea ref=${ta} rows="2" value=${text} placeholder="告訴芝芝你想記下什麼……" aria-label="想記下的內容" onInput=${(e) => set(e.target.value)} onPaste=${(e) => { const f = [...(e.clipboardData?.files || [])]; if (f.length) { e.preventDefault(); add(f); } }} />
    ${files.length > 0 && html`<div class="sh-cap-fs">${files.map((f) => html`<span key=${f.id}>${f.mime?.startsWith('image/') ? html`<${Img} id=${f.id} />` : html`<${Icon} n="file" />`}<small>${f.name}</small><${IconBtn} n="x" size="s" label="移除" onClick=${() => { setFiles((l) => l.filter((x) => x.id !== f.id)); blobs.remove(f.id); }} /></span>`)}</div>`}
    ${auto && html`<div class="sh-cap-p">${plans.map((p, i) => html`<div key=${i} class="sh-plan"><span class="cz-row-ic t-cheese"><${Icon} n=${p.tool.icon || 'magic-wand'} /></span><div><b>${p.args.title || p.text}</b><small>${p.tool.brief?.(p.args) || p.tool.title}</small>${(p.ask || []).map((q) => html`<div class="sh-plan-q" key=${q.field}><span>${q.text}</span><div class="cz-chips">${(q.options || []).map((o) => { const v = o.value ?? o; return html`<${Chip} key=${o.label ?? o} on=${picks[i + q.field] === v} onClick=${() => setPicks((m) => ({ ...m, [i + q.field]: v }))}>${o.label ?? o}</${Chip}>`; })}</div></div>`)}</div></div>`)}</div>`}
    <div class="sh-cap-as" role="radiogroup" aria-label="存成">${AS.filter(([k]) => k === 'auto' || (tools.has(TOOL[k]) && isOn(tools.get(TOOL[k]).module))).map(([k, l, ic]) => html`<button type="button" role="radio" key=${k} aria-checked=${as === k} class=${cx(as === k && 'is-on')} onClick=${() => { setAs(k); ta.current?.focus(); }}><${Icon} n=${ic} />${l}</button>`)}</div>
    <footer><${IconBtn} n="image" label="圖片" onClick=${async () => add(await pickFiles({ accept: 'image/*', multiple: true }))} />${isPhone.value && html`<${IconBtn} n="camera" label="拍照" onClick=${async () => add(await pickFiles({ accept: 'image/*', capture: 'environment' }))} />`}<${IconBtn} n="paperclip" label="檔案" onClick=${async () => add(await pickFiles({ multiple: true }))} />${canListen() && html`<${IconBtn} n="microphone" label=${mic ? '停止聽寫' : '用說的'} on=${!!mic} class=${mic ? 'is-live' : ''} onClick=${talk} />`}${captureList().map((c) => html`<${IconBtn} key=${c.id} n=${c.icon} label=${c.title} onClick=${async () => { const r = await c.run({ text, set, addFiles: add, close }); if (r?.close !== false && r) close(); }} />`)}<span class="sp" />${text.trim() && html`<${IconBtn} n="cat" label="交給芝芝處理" onClick=${() => { const t = text.trim(); set(''); settings.set('cap.draft', undefined); close(); ask(t, { images: files.filter((f) => f.mime?.startsWith('image/')).map((f) => f.id) }); }} />`}<${Btn} kind="primary" busy=${busy} disabled=${(!text.trim() && !files.length) || missing} onClick=${save} title=${isMac ? '⌘ Enter' : 'Ctrl + Enter'}>${missing ? '先選時間' : '存下'}</${Btn}></footer></div>`;
}
