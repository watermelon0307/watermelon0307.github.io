// 快速建立（＋）：整個芝芝的入口。上面一句話，下面是各功能登錄的格子（registry 的 quick）。
// 打了字：離線規則判斷這是待辦、日程還是別的，猜錯點一下就換。沒打字：點一格就開始。
import { html, useState, useEffect, useRef, useLayoutEffect } from '../core/lib.mjs';
import { settings } from '../core/settings.mjs';
import { blobs } from '../core/blobs.mjs';
import { tools, quicks, quickList, defineQuick, captureList, runTool } from '../core/registry.mjs';
import { go } from '../core/router.mjs';
import { listen, canListen } from '../core/speech.mjs';
import { Icon, IconBtn, Btn, Chip, Img, Kbd, Tile, sheet, toast, pickFiles, useDebounced, useFileDrop, cx, isPhone, isTouch, isMac, inApp, showKey } from '../core/ui.mjs';
import { Face } from '../core/ui/face.mjs';
import { aiReady } from '../ai/providers.mjs';
import { ask } from './ai.mjs';

// 瀏覽器分頁裡 ⌘N 是開新視窗，網頁攔不到；加到主畫面或安裝之後才收得到
export const quickKeys = inApp ? ['mod+n', 'alt+n', 'mod+shift+n'] : ['alt+n', 'mod+n', 'mod+shift+n'];
let open = null;
// as：'auto' 或某一格的 id　date：從某一天的頁面打開時帶進來，句子裡沒說日期就用這天
export function openCapture({ text = '', as = 'auto', files = [], date } = {}) { if (open) return open; open = sheet(({ close }) => html`<${Capture} close=${close} text0=${text} as0=${quicks.has(as) ? as : 'auto'} files0=${files} date=${date} />`, { bare: true, cls: 'is-cap', title: '快速建立', size: 'm', keepFocus: true }); open.done.then(() => { open = null; }); return open; }
// 直接開始某一種，不先看面板（今日的快速鍵）
export const startQuick = (id, o = {}) => { const q = quicks.get(id); return q?.run ? q.run({ text: '', ...o }) : openCapture({ ...o, as: id }); };
defineQuick({ id: 'ai', title: '芝芝', icon: 'cat', order: -2, typed: true, files: true, verb: '交給芝芝', run: ({ text, files = [] }) => ask(text, { images: files.filter((f) => f.mime?.startsWith('image/')).map((f) => f.id) }) });

// 像在問問題、請芝芝做事，不是要記下什麼
const ASKS = /[？?]\s*$|^(請|幫我|幫忙|麻煩|可以|能不能|怎麼|如何|為什麼|告訴我|說明|解釋|翻譯|整理|總結|摘要|推薦|建議|陪我)|^寫一(封|篇|段|首|份)/;
const first = (t) => t.split('\n')[0].trim().slice(0, 80), quickOf = (tool) => quickList().find((q) => q.tool === tool);
// → { at：會放到哪一格（好幾種時是 null）, plans：[{ tool, args, ask }] }
async function read(text, as, { date, files = [] } = {}) {
  const ctx = date ? { date } : {}, q = quicks.get(as), args = async (q) => (await q.args?.(text, { ...ctx, files })) || tools.get(q.tool).take?.({ content: text }) || { title: first(text) };
  if (files.length || q?.plain || q && !q.tool) { const w = !files.length || q?.files ? q : quicks.get('inbox'); return { at: w.id, plans: w.tool ? [{ tool: tools.get(w.tool), args: await args(w) }] : [] }; }
  const { plan } = await import('../ai/rules.mjs'), all = await plan(text, ctx), make = all.filter((p) => p.tool.perm === 'create' && p.score >= 0.6);
  if (q) { const hit = make.length && make.every((p) => p.tool.name === q.tool) ? make : [{ tool: tools.get(q.tool), args: await args(q) }]; return { at: q.id, plans: hit }; }
  if (make.length) { const ids = new Set(make.map((p) => quickOf(p.tool.name)?.id)); return { at: ids.size === 1 ? [...ids][0] || null : null, plans: make }; }
  return all.some((p) => p.score >= 0.7) || !quicks.has('inbox') || (ASKS.test(text) && aiReady('chat')) ? { at: 'ai', plans: [] } : read(text, 'inbox', { date, files });
}

function Capture({ close, text0, as0, files0, date }) {
  const [text, set] = useState(text0 || settings.peek('cap.draft', '')), [as, setAs] = useState(as0), [got, setGot] = useState({ at: as0, plans: [] }), [picks, setPicks] = useState({}), [files, setFiles] = useState([]), [mic, setMic] = useState(null), [busy, setBusy] = useState(false), ta = useRef(), box = useRef(), n = useRef(0), base = useRef('');
  const typed = !!text.trim() || files.length > 0, list = quickList(), sure = as !== 'auto' && (!files.length || quicks.get(as)?.files) ? as : null, at = sure || (typed ? got.at : null), q = quicks.get(at), plans = typed && got.at === at && !q?.plain ? got.plans : [], lacks = (l, p = picks) => l.some((x, i) => (x.ask || []).some((k) => p[i + k.field] === undefined));
  const focus = () => { const el = ta.current; el?.focus({ preventScroll: true }); el?.setSelectionRange(el.value.length, el.value.length); };
  // 手機先讓人看得到有哪些可以選，點了輸入列或選了一種才叫出鍵盤
  useEffect(() => { const t = isTouch.peek() && !text && as === 'auto' ? 0 : setTimeout(focus, 60); if (files0.length) add(files0); return () => clearTimeout(t); }, []);
  useEffect(() => () => mic?.stop(), [mic]);
  useLayoutEffect(() => { const el = ta.current; if (el) { el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, innerHeight * 0.36) + 'px'; } }, [text, as]);
  const look = async (t, as, files) => { const me = ++n.current; if (!t.trim() && !files.length) return; const r = await read(t.trim(), as, { date, files }); if (me === n.current) { setGot(r); setPicks({}); } }, think = useDebounced(look, 140);
  useEffect(() => { settings.set('cap.draft', text || undefined); think(text, as, files); }, [text]); useEffect(() => { look(text, as, files); }, [as, files]);
  const add = async (list) => { for (const f of list) { const id = await blobs.put(f, { name: f.name }); setFiles((l) => [...l, { id, name: f.name, mime: f.type, size: f.size }]); } };
  useFileDrop(box, (d) => { if (d.files.length) add(d.files); else if (d.text || d.url) set((t) => (t ? t + '\n' : '') + (d.text || d.url)); });
  const leave = (then) => { settings.set('cap.draft', undefined); close(); then?.(); };
  const save = async () => {
    const t = text.trim(); if (busy || !typed) return; mic?.stop(); setBusy(true);
    try {
      const r = await read(t, as, { date, files }), w = quicks.get(r.at); if (lacks(r.plans)) { n.current++; setGot(r); return; }
      if (!r.plans.length) return void leave(() => w.run({ text: t, files, date }));
      let last; for (const [i, p] of r.plans.entries()) { const a = structuredClone(p.args); for (const k of p.ask || []) { const v = picks[i + k.field], path = String(k.field).split('.'); let o = a; while (path.length > 1) o = o[path.shift()] ||= {}; o[path[0]] = v; k.apply?.(a, v); } last = await runTool(p.tool.name, a, { source: 'user' }); }
      leave(() => { toast(r.plans.length > 1 ? `已建立 ${r.plans.length} 項` : last.message, { undo: last.undoId, icon: 'check-circle' }); if (w?.open && last.open) go(last.open); });
    } catch (e) { toast(e.message, { tone: 'bad' }); } finally { setBusy(false); }
  };
  const pick = (x) => { if (!typed && x.run) return leave(() => x.run({ text: '', date })); if (typed && !x.tool && x.id !== 'ai') return leave(() => x.run({ text: text.trim(), date })); setAs(as === x.id ? 'auto' : x.id); focus(); };
  const talk = async () => { if (mic) return mic.stop(); base.current = text ? text + '\n' : ''; try { const m = await listen({ who: 'capture', onText: (t) => set(base.current + t) }); setMic(m); await m.done; } catch (e) { toast(e.message, { tone: 'bad' }); } setMic(null); };
  const key = (e) => { if (e.isComposing || e.keyCode === 229) return; if (e.key === 'Enter' && ((isMac ? e.metaKey : e.ctrlKey) || (!isTouch.peek() && !e.shiftKey && !quicks.get(sure)?.plain))) { e.preventDefault(); save(); } else if (e.key === 'ArrowDown' && !typed) { e.preventDefault(); box.current.querySelector('.sh-q')?.focus(); } };
  // 格子之間用方向鍵走，第一排往上回到輸入列
  const walk = (e) => { const d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 2, ArrowUp: -2 }[e.key]; if (!d) return; e.preventDefault(); const l = [...e.currentTarget.children], i = l.indexOf(document.activeElement), top = l[0].offsetTop, row = l.filter((x) => x.offsetTop === top).length, j = i + (Math.abs(d) === 2 ? (d / 2) * row : d); if (j < 0 && d === -2) focus(); else l[Math.max(0, Math.min(l.length - 1, j))].focus(); };
  const missing = lacks(plans), label = missing ? '先選時間' : plans.length > 1 ? `建立 ${plans.length} 項` : q?.verb || '建立';
  return html`<div class="sh-cap" ref=${box}><header class="sh-cap-h"><h2>快速建立</h2>${!isTouch.value && html`<${Kbd}>${showKey(quickKeys[0])}</${Kbd}>`}<span class="sp" />${!isPhone.value && html`<${IconBtn} n="x" label="關閉" size="s" onClick=${() => close()} />`}</header>
    <label class="sh-cap-in"><${Face} size=${30} mood=${mic ? 'listen' : busy ? 'work' : 'idle'} /><textarea ref=${ta} rows="1" value=${text} placeholder=${mic ? '我在聽…' : (as !== 'auto' && quicks.get(as)?.hint) || '直接告訴芝芝你想做什麼……'} aria-label="想做什麼" onKeyDown=${key} onInput=${(e) => set(e.target.value)} onPaste=${(e) => { const f = [...(e.clipboardData?.files || [])]; if (f.length) { e.preventDefault(); add(f); } }} />${canListen() && (!text || mic) && html`<${IconBtn} n="microphone" label=${mic ? '停止聽寫' : '用說的'} on=${mic ? true : undefined} class=${mic ? 'is-live' : ''} onClick=${(e) => { e.preventDefault(); talk(); }} />`}</label>
    ${files.length > 0 && html`<div class="sh-cap-fs">${files.map((f) => html`<span key=${f.id}>${f.mime?.startsWith('image/') ? html`<${Img} id=${f.id} />` : html`<${Icon} n="file" />`}<small>${f.name}</small><${IconBtn} n="x" size="s" label="移除" onClick=${() => { setFiles((l) => l.filter((x) => x.id !== f.id)); blobs.remove(f.id); }} /></span>`)}</div>`}
    ${plans.length > 0 && html`<div class="sh-cap-p">${plans.map((p, i) => { const x = quickOf(p.tool.name) || p.tool; return html`<div key=${i} class="sh-plan"><${Tile} n=${x.icon || 'magic-wand'} tone=${x.tint || 'cheese'} size=${36} /><div><b>${p.args.title || p.text || first(text)}</b><small>${[...new Set([x.title, ...(p.tool.brief?.(p.args) || '').split('・')])].filter(Boolean).join('・')}</small>${(p.ask || []).map((k) => html`<div class="sh-plan-q" key=${k.field}><span>${k.text}</span><div class="cz-chips">${(k.options || []).map((o) => { const v = o.value ?? o; return html`<${Chip} key=${o.label ?? o} on=${picks[i + k.field] === v} onClick=${() => setPicks((m) => ({ ...m, [i + k.field]: v }))}>${o.label ?? o}</${Chip}>`; })}</div></div>`)}</div></div>`; })}</div>`}
    ${typed ? html`<div class="sh-to" role="radiogroup" aria-label="放到哪裡">${list.filter((x) => !files.length || x.files).map((x) => html`<button type="button" role="radio" key=${x.id} aria-checked=${at === x.id} class=${cx(at === x.id && 'is-on')} onClick=${() => pick(x)}><${Icon} n=${x.icon} />${x.title}</button>`)}</div>`
      : html`<div class="sh-q-g" onKeyDown=${walk}>${list.filter((x) => !x.typed).map((x) => html`<button type="button" key=${x.id} class=${cx('sh-q', as === x.id && 'is-on')} aria-pressed=${x.run ? undefined : as === x.id} onClick=${() => pick(x)}><${Tile} n=${x.icon} tone=${x.tint} size=${50} /><span>${x.title}</span></button>`)}</div>`}
    <footer><${IconBtn} n="image" label="圖片" onClick=${async () => add(await pickFiles({ accept: 'image/*', multiple: true }))} />${isPhone.value && html`<${IconBtn} n="camera" label="拍照" onClick=${async () => add(await pickFiles({ accept: 'image/*', capture: 'environment' }))} />`}<${IconBtn} n="paperclip" label="檔案" onClick=${async () => add(await pickFiles({ multiple: true }))} />${captureList().map((c) => html`<${IconBtn} key=${c.id} n=${c.icon} label=${c.title} onClick=${async () => { const r = await c.run({ text, set, addFiles: add, close }); if (r?.close !== false && r) close(); }} />`)}<span class="sp" />${typed && html`<${Btn} kind="primary" busy=${busy} disabled=${missing} onClick=${save} title=${isMac ? '⌘ Enter' : 'Ctrl + Enter'}>${label}</${Btn}>`}</footer></div>`;
}
