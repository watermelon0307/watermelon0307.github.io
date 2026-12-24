// 「告訴芝芝你想記下什麼……」：一句話進來，規則很有把握就直接做（可以復原），少了時間就先問，其他交給芝芝。
import { html, useState } from '../core/lib.mjs';
import { runTool, tools, isTick, permFor } from '../core/registry.mjs';
import { tidyPreview } from '../core/preview.mjs';
import { go } from '../core/router.mjs';
import { IconBtn } from '../core/ui/base.mjs';
import { Face } from '../core/ui/face.mjs';
import { toast } from '../core/ui/overlay.mjs';
import { useTalk } from '../core/ui/talk.mjs';
import { cx } from '../core/ui/hooks.mjs';
import { pickProvider } from '../ai/providers.mjs';
import { showAI } from './state.mjs';
import { ask } from './ai.mjs';
import { openCapture } from './capture.mjs';

// 要先看過再存的：這類動作設成「先問我」、一次會多出好幾筆，或方案裡有撞到、要挪開的
async function needLook(p) {
  if (!p.tool.dry?.(p.args) && (permFor(p.tool, { source: 'ai' }) !== 'allow' || (p.tool.bulk?.(p.args) || 1) > 5)) return true;
  if (!p.tool.look || !p.tool.preview) return false;
  try { return !!tidyPreview(await p.tool.preview(p.args, { card: true }))?.changes.length; } catch { return false; }
}
export async function hear(text) {
  const t = text.trim(); if (!t) return;
  const [{ plan, aim }, { plainTodo }] = await Promise.all([import('../ai/rules.mjs'), import('../ai/aim.mjs')]), ps = await plan(t), lines = t.split(/\n+/).filter((s) => s.trim()).length, all = ps.length === lines, tick = (p) => isTick(p.tool, p.args) && p.score >= 0.9 && !p.ask?.length, adds = all && ps.every((p) => (p.tool.perm === 'create' && !p.tool.always) || tick(p));   // tick：「寫完週報了」打勾就好；always：每次都要先看過再做的（剪影片這類），交給芝芝去問
  const model = !!pickProvider('chat'), sure = model && !plainTodo(t) ? 0.75 : 0.6;                    // 接了模型：看不太出來的句子交給它，不要急著當成待辦
  if (adds && ps.every((p) => p.score >= sure && !p.ask?.length)) {
    const made = ps.filter((p) => !tick(p)); if ((await Promise.all(made.map(needLook))).some(Boolean)) return void (made.length === ps.length ? openCapture({ text: t }) : ask(t));
    let r; for (const p of ps) r = await runTool(p.tool.name, p.args, { source: 'user' });
    const done = ps.length > 1 ? `已建立 ${ps.length} 項` : r.message; if (done) toast(done, { undo: r.undoId, icon: 'check-circle' }); return;
  }
  if (adds && ps.some((p) => p.ask?.length) && ps.every((p) => p.score >= sure)) return void openCapture({ text: t });
  if (ps.length || model || !tools.has('add_inbox') || (await aim(t))) return void ask(t);
  if (permFor('add_inbox', { source: 'ai' }) !== 'allow') return void openCapture({ text: t });
  const r = await runTool('add_inbox', { text: t }, { source: 'user' }); toast('先放進收件箱', { action: { label: '看看', run: () => go('#/inbox') }, icon: 'tray' }); return r;
}
export function AskLine({ float }) {
  const [v, set] = useState(''), [busy, setBusy] = useState(false), talk = useTalk({ value: v, set, who: 'ask', sep: ' ' }), mic = talk.on;
  const send = async (e) => { e?.preventDefault(); if (busy || !v.trim()) return; setBusy(true); try { await hear(await talk.done()); set(''); } catch (err) { toast(err.message, { tone: 'bad' }); } finally { setBusy(false); } };
  return html`<form class=${cx('sh-ask', float && 'is-float cz-glass')} autocomplete="off" onSubmit=${send}><button type="button" class="sh-peek" aria-label="打開芝芝" onClick=${() => showAI(true)}><${Face} size=${30} mood=${mic ? 'listen' : busy ? 'work' : 'idle'} /></button><input value=${v} onInput=${(e) => set(e.target.value)} enterkeyhint="send" placeholder=${mic ? '我在聽…' : '告訴芝芝你想記下什麼……'} aria-label="告訴芝芝你想記下什麼" />${(!v || mic) && talk.can && html`<${IconBtn} n="microphone" label=${mic ? '停止聽寫' : '用說的'} on=${mic ? true : undefined} class=${mic ? 'is-live' : ''} onClick=${talk.toggle} />`}${v && !mic && html`<${IconBtn} n="arrow-up" kind="primary" label="送出" disabled=${busy} onClick=${send} />`}</form>`;
}
