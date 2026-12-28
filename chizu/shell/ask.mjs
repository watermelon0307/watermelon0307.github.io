// 「告訴芝芝」先核對收支和變更，一般待辦可直接記下並復原。
import { html, signal, effect, useState, useEffect, useLayoutEffect, useRef } from '../core/lib.mjs';
import { runTool, tools } from '../core/registry.mjs';
import { go } from '../core/router.mjs';
import { useDictation, canListen } from '../core/speech.mjs';
import { IconBtn } from '../core/ui/base.mjs';
import { Face } from '../core/ui/face.mjs';
import { toast } from '../core/ui/overlay.mjs';
import { cx } from '../core/ui/hooks.mjs';
import { pickProvider } from '../ai/providers.mjs';
import { me } from '../core/account.mjs';
import { booting, callAI, helper, helperText } from './state.mjs';
import { ask } from './ai.mjs';
import { openCapture, reviewTarget } from './capture.mjs';

// 一開始部分工具還沒註冊，同一句話可能會被判成待辦。離開輸入列就取消等待。
function waitForTools(signal) {
  if (!booting.peek() || signal.aborted) return;
  return new Promise(resolve => {
    const done = () => {
      stop();
      clearTimeout(timer);
      signal.removeEventListener('abort', done);
      resolve();
    };
    const timer = setTimeout(done, 12000);
    signal.addEventListener('abort', done, { once: true });
    const stop = effect(() => { if (!booting.value) done(); });
  });
}

export async function hear(text, signal = new AbortController().signal) {
  const t = text.trim(); if (!t) return;
  const owner = me.peek().id;
  const valid = () => !signal.aborted && me.peek().id === owner;
  const [rules] = await Promise.all([import('../ai/rules.mjs'), waitForTools(signal)]);
  if (!valid()) return false;
  if (booting.peek()) throw Error('工具還在載入，原句已保留，請稍後再送出。');
  const blocked = rules.blockedWriting?.(t);
  if (blocked) throw Error('請先在應用中心開啟' + blocked);
  const entry = await rules.checkEntry(t);
  if (!valid()) return false;
  if (entry?.reason) throw Error(entry.reason);
  if (entry?.review) return !!(await entry.review.open(t, { owner, signal }));
  const ps = await rules.plan(t);
  if (!valid()) return false;
  const lines = t.split(/\n+/).filter(s => s.trim()).length;
  const all = new Set(ps.map(p => p.line)).size === lines;
  const review = reviewTarget(ps)?.review;
  if (review) {
    // 直接開啟核對，避免取代「＋」中尚未送出的另一份草稿。取消時由原輸入列保留原句。
    if (!all || ps.some(p => !review.tools.includes(p.tool.name))) throw Error('請把收支和其他事項分開送出。');
    return !!(await review.open(t, { owner, signal }));
  }
  const adds = all && ps.every(p => p.tool.perm === 'create' && p.tool.module !== 'ledger');
  if (adds && ps.every((p) => p.score >= 0.7 && !p.ask?.length)) { let r; for (const p of ps) r = await runTool(p.tool.name, p.args, { source: 'user' }); toast(ps.length > 1 ? `已建立 ${ps.length} 項` : r.message, ps.length > 1 || !r.open ? { undo: r.undoId, icon: 'check-circle' } : { undo: r.undoId, icon: 'check-circle' }); return; }
  if (adds && ps.some((p) => p.ask?.length)) return void openCapture({ text: t });
  if (all && ps.length && ps.every((p) => p.tool.perm !== 'read' && p.score >= 0.7)) { helperText.value = t; helper.value = 'cmd'; return; }
  if (ps.length || pickProvider('chat') || !tools.has('add_inbox')) return void ask(t);
  const r = await runTool('add_inbox', { text: t }, { source: 'user' }); toast('先放進收件箱', { action: { label: '看看', run: () => go('#/inbox') }, icon: 'tray' }); return r;
}
export const asking = signal('');                                                   // 輸入列現在的樣子（在聽、在做），旁邊的芝芝跟著變表情
export function AskLine({ float, bare }) {
  const [v, set] = useState(''), [busy, setBusy] = useState(false);
  const { mic, talk, cancelDictation } = useDictation('ask', set, e => toast(e.message, { tone: 'bad' }));
  const active = useRef(null);
  useLayoutEffect(() => () => { active.current?.abort(); active.current = null; }, []);
  const send = async e => {
    e?.preventDefault();
    if (active.current || !v.trim()) return;
    const job = new AbortController();
    active.current = job;
    cancelDictation();
    setBusy(true);
    try {
      const result = await hear(v, job.signal);
      if (!job.signal.aborted && result !== false) set('');
    } catch (err) {
      if (!job.signal.aborted) toast(err.message, { tone: 'bad' });
    } finally {
      if (active.current === job) { active.current = null; setBusy(false); }
    }
  };
  useEffect(() => { if (!bare) return; asking.value = mic ? 'listen' : busy ? 'work' : ''; return () => { asking.value = ''; }; }, [mic, busy]);
  const waiting = busy && booting.value;
  return html`<form class=${cx('sh-ask', float && 'is-float cz-glass', bare && 'is-bare')} autocomplete="off" onSubmit=${send}>${!bare && html`<button type="button" class="sh-peek" aria-label="打開芝芝" onClick=${() => callAI()}><${Face} size=${30} mood=${mic ? 'listen' : busy ? 'work' : 'idle'} /></button>`}<input value=${v} readOnly=${busy} aria-busy=${busy} onInput=${(e) => { cancelDictation(); set(e.target.value); }} enterkeyhint="send" placeholder=${mic === 'waiting' ? '準備聽寫…' : mic ? '我在聽…' : '告訴芝芝你想記下什麼……'} aria-label="告訴芝芝你想記下什麼" />${(!v || mic) && canListen() && html`<${IconBtn} n="microphone" label=${mic === 'waiting' ? '取消聽寫' : mic ? '停止聽寫' : '用說的'} on=${mic ? true : undefined} class=${mic ? 'is-live' : ''} onClick=${talk} />`}${waiting ? html`<${IconBtn} n="x" label="取消等待" onClick=${() => active.current?.abort()} />` : v && !mic && html`<${IconBtn} n="arrow-up" kind="primary" label="送出" disabled=${busy} onClick=${send} />`}</form>`;
}
