// 「告訴芝芝你想記下什麼……」：一句話進來，規則很有把握就直接做（可以復原），少了時間就先問，要改要刪的先給看，其他交給芝芝。
import { html, signal, useState, useEffect } from '../core/lib.mjs';
import { runTool, tools } from '../core/registry.mjs';
import { go } from '../core/router.mjs';
import { listen, canListen } from '../core/speech.mjs';
import { IconBtn } from '../core/ui/base.mjs';
import { Face } from '../core/ui/face.mjs';
import { toast } from '../core/ui/overlay.mjs';
import { cx } from '../core/ui/hooks.mjs';
import { pickProvider } from '../ai/providers.mjs';
import { callAI, helper, helperText } from './state.mjs';
import { ask } from './ai.mjs';
import { openCapture } from './capture.mjs';

export async function hear(text) {
  const t = text.trim(); if (!t) return;
  const { plan } = await import('../ai/rules.mjs'), ps = await plan(t), lines = t.split(/\n+/).filter((s) => s.trim()).length, all = new Set(ps.map((p) => p.line)).size === lines, adds = all && ps.every((p) => p.tool.perm === 'create');
  if (adds && ps.every((p) => p.score >= 0.7 && !p.ask?.length)) { let r; for (const p of ps) r = await runTool(p.tool.name, p.args, { source: 'user' }); toast(ps.length > 1 ? `已建立 ${ps.length} 項` : r.message, ps.length > 1 || !r.open ? { undo: r.undoId, icon: 'check-circle' } : { undo: r.undoId, icon: 'check-circle' }); return; }
  if (adds && ps.some((p) => p.ask?.length)) return void openCapture({ text: t });
  if (all && ps.length && ps.every((p) => p.tool.perm !== 'read' && p.score >= 0.7)) { helperText.value = t; helper.value = 'cmd'; return; }
  if (ps.length || pickProvider('chat') || !tools.has('add_inbox')) return void ask(t);
  const r = await runTool('add_inbox', { text: t }, { source: 'user' }); toast('先放進收件箱', { action: { label: '看看', run: () => go('#/inbox') }, icon: 'tray' }); return r;
}
export const asking = signal('');                                                   // 輸入列現在的樣子（在聽、在做），旁邊的芝芝跟著變表情
export function AskLine({ float, bare }) {
  const [v, set] = useState(''), [busy, setBusy] = useState(false), [mic, setMic] = useState(null);
  const send = async (e) => { e?.preventDefault(); if (busy || !v.trim()) return; mic?.stop(); setBusy(true); try { await hear(v); set(''); } catch (err) { toast(err.message, { tone: 'bad' }); } finally { setBusy(false); } };
  const talk = async () => { if (mic) return mic.stop(); try { const m = await listen({ who: 'ask', onText: set }); setMic(m); await m.done; } catch (e) { toast(e.message, { tone: 'bad' }); } setMic(null); };
  useEffect(() => { if (!bare) return; asking.value = mic ? 'listen' : busy ? 'work' : ''; return () => { asking.value = ''; }; }, [mic, busy]);
  return html`<form class=${cx('sh-ask', float && 'is-float cz-glass', bare && 'is-bare')} autocomplete="off" onSubmit=${send}>${!bare && html`<button type="button" class="sh-peek" aria-label="打開芝芝" onClick=${() => callAI()}><${Face} size=${30} mood=${mic ? 'listen' : busy ? 'work' : 'idle'} /></button>`}<input value=${v} onInput=${(e) => set(e.target.value)} enterkeyhint="send" placeholder=${mic ? '我在聽…' : '告訴芝芝你想記下什麼……'} aria-label="告訴芝芝你想記下什麼" />${(!v || mic) && canListen() && html`<${IconBtn} n="microphone" label=${mic ? '停止聽寫' : '用說的'} on=${mic ? true : undefined} class=${mic ? 'is-live' : ''} onClick=${talk} />`}${v && !mic && html`<${IconBtn} n="arrow-up" kind="primary" label="送出" disabled=${busy} onClick=${send} />`}</form>`;
}
