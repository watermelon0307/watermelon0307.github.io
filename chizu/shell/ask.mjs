// 「告訴芝芝」先核對收支和變更，一般待辦可直接記下並復原。
import { html, signal, useState, useEffect, useLayoutEffect, useRef } from '../core/lib.mjs';
import { runTool, tools } from '../core/registry.mjs';
import { go, usePane } from '../core/router.mjs';
import { useDictation, canListen } from '../core/speech.mjs';
import { IconBtn, Icon } from '../core/ui/base.mjs';
import { Face } from '../core/ui/face.mjs';
import { toast } from '../core/ui/overlay.mjs';
import { cx } from '../core/ui/hooks.mjs';
import { pickProvider } from '../ai/providers.mjs';
import { me } from '../core/account.mjs';
import { booting, waitForTools, callAI, helper, helperText } from './state.mjs';
import { deliver } from './ai.mjs';
import { openCapture, reviewTarget } from './capture.mjs';

export async function hear(text, signal = new AbortController().signal, onDraft) {
  const t = text.trim(); if (!t) return;
  const owner = me.peek().id;
  const valid = () => !signal.aborted && me.peek().id === owner;
  const rules = await import('../ai/rules.mjs');
  if (!valid()) return false;
  // 交給同一個對話處理權限與等候，不必為唯讀問題下載收支辨識工具。
  if (rules.listRequest(t)) return deliver(t, [], valid);
  const ready = await waitForTools(signal);
  if (!valid()) return false;
  if (!ready) throw Error('工具還在載入，原句已保留，請稍後再送出。');
  const blocked = rules.blockedWriting?.(t);
  if (blocked) throw Error(blocked === '備忘錄' ? '請從餘溫開啟備忘錄，或選擇筆記保存全文。' : '請先在應用中心開啟' + blocked);
  const entry = await rules.walletRequest(t) || await rules.checkEntry(t);
  if (!valid()) return false;
  if (entry?.action) return deliver(t, [], valid);
  if (entry?.reason) throw Error(entry.reason);
  if (entry?.review) return !!(await entry.review.open(t, { owner, signal }));
  const ps = await rules.plan(t);
  if (!valid()) return false;
  const lines = rules.commandLines(t).length;
  const all = new Set(ps.map(p => p.line)).size === lines;
  const review = reviewTarget(ps)?.review;
  if (review) {
    // 直接開啟核對，避免取代「＋」中尚未送出的另一份草稿。取消時由原輸入列保留原句。
    if (!all || ps.some(p => !review.tools.includes(p.tool.name))) throw Error('請把收支和其他事項分開送出。');
    return !!(await review.open(t, { owner, signal }));
  }
  const adds = all && ps.every(p => p.tool.perm === 'create' && p.tool.module !== 'ledger');
  if (adds && (ps.length > 1 || ps.some(p => p.ask?.length))) {
    openCapture({ text: t, onDraft });
    return false;
  }
  if (adds && ps[0]?.score >= 0.7) {
    const r = await runTool(ps[0].tool.name, ps[0].args, { source: 'user', signal });
    if (valid()) toast(r.message, { undo: r.undoId, icon: 'check-circle' });
    return;
  }
  if (all && ps.length && ps.every((p) => p.tool.perm !== 'read' && p.score >= 0.7)) { helperText.value = t; helper.value = 'cmd'; return; }
  if (ps.length || pickProvider('chat') || !tools.has('add_inbox')) return deliver(t, [], valid);
  const r = await runTool('add_inbox', { text: t }, { source: 'user' }); toast('先放進收件箱', { action: { label: '看看', run: () => go('#/inbox') }, icon: 'tray' }); return r;
}
export const asking = signal('');                                                   // 輸入列現在的樣子（在聽、在做），旁邊的芝芝跟著變表情
// 首頁、分割欄和底欄各保留自己的草稿。只在這一頁的記憶體裡，換身分時清空。
const drafts = new Map();
if (typeof document !== 'undefined') document.addEventListener('yw:owner-leaving', () => {
  for (const field of drafts.values()) field.value = '';
  drafts.clear();
});

export function AskLine({ float, bare }) {
  const owner = me.value.id;
  const key = JSON.stringify([owner, usePane().id, bare ? 'card' : float ? 'float' : 'bar']);
  if (!drafts.has(key)) drafts.set(key, signal(''));
  const field = drafts.get(key), v = field.value;
  const set = text => { if (me.peek().id === owner && drafts.get(key) === field) field.value = text; };
  const [busy, setBusy] = useState(false);
  const { mic, talk, cancelDictation } = useDictation('ask', set, e => toast(e.message, { tone: 'bad' }));
  const active = useRef(null);
  useLayoutEffect(() => () => { active.current?.abort(); active.current = null; }, [key]);

  const expand = (text = field.peek()) => {
    if (active.current) return;
    cancelDictation();
    set(text);
    openCapture({ text, list: true, onDraft: set });
  };
  const send = async e => {
    e?.preventDefault();
    if (active.current || !v.trim()) return;
    if (v.includes('\n')) return expand();
    const job = new AbortController();
    active.current = job;
    cancelDictation();
    setBusy(true);
    try {
      const result = await hear(v, job.signal, set);
      if (!job.signal.aborted && result !== false && field.peek() === v) set('');
    } catch (err) {
      if (!job.signal.aborted) toast(err.message, { tone: 'bad' });
    } finally {
      if (active.current === job) { active.current = null; setBusy(false); }
    }
  };
  const paste = e => {
    if (active.current) return;
    const text = e.clipboardData?.getData('text/plain')?.replace(/\r\n?|[\u2028\u2029]/g, '\n');
    // 單行 input 會把貼上的換行變成空格。先照游標與反白範圍接好，再交給多行輸入框。
    if (!text?.includes('\n')) return;
    e.preventDefault();
    const { value, selectionStart: start, selectionEnd: end } = e.currentTarget;
    expand(value.slice(0, start) + text + value.slice(end));
  };
  const keys = e => {
    if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
    e.preventDefault();
    if (e.shiftKey) expand(v ? v + '\n' : '');
    else send();
  };
  useEffect(() => {
    if (!bare) return;
    asking.value = mic ? 'listen' : busy ? 'work' : '';
    return () => { asking.value = ''; };
  }, [mic, busy, bare]);
  const waiting = busy && booting.value;
  const resume = v.includes('\n');
  return html`<form class=${cx('sh-ask', float && 'is-float cz-glass', bare && 'is-bare')} autocomplete="off" onSubmit=${send}>
    ${!bare && html`<button type="button" class="sh-peek" aria-label="打開芝芝" onClick=${() => callAI()}>
      <${Face} size=${30} mood=${mic ? 'listen' : busy ? 'work' : 'idle'} /></button>`}
    ${resume ? html`<button type="button" class="sh-resume" onClick=${() => expand()}>
      <${Icon} n="list-checks"/>繼續整理<span>${v.split('\n').filter(s => s.trim()).length} 行草稿</span>
      <${Icon} n="caret-right"/></button>` : html`
      <input value=${v} readOnly=${busy} aria-busy=${busy} onPaste=${paste} onKeyDown=${keys}
        onInput=${e => { cancelDictation(); set(e.target.value); }} enterkeyhint="send"
        placeholder=${mic === 'waiting' ? '準備聽寫…' : mic ? '我在聽…' : bare ? '說件事，或貼上清單' : '告訴芝芝你想記下什麼……'}
        aria-label="告訴芝芝你想記下什麼" />
      ${bare && !busy && !mic && html`<${IconBtn} n="list-plus" label="分行整理" title="分行整理（Shift + Enter）" onClick=${() => expand()} />`}
      ${(!v || mic) && canListen() && html`<${IconBtn} n="microphone" label=${mic === 'waiting' ? '取消聽寫' : mic ? '停止聽寫' : '用說的'} on=${mic ? true : undefined} class=${mic ? 'is-live' : ''} onClick=${talk} />`}
      ${waiting ? html`<${IconBtn} n="x" label="取消等待" onClick=${() => active.current?.abort()} />`
        : v && !mic && html`<${IconBtn} n="arrow-up" kind="primary" label="送出" disabled=${busy} onClick=${send} />`}
    `}
  </form>`;
}
