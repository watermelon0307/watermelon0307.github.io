// 一次一題，大字，其他都收起來
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { canShareWithAI } from '../../core/registry.mjs';
import { usePane, useBare } from '../../core/router.mjs';
import { aiReady, complete } from '../../ai/agent.mjs';
import { usePlace, wrapData } from '../../ai/context.mjs';
import { play } from '../../core/sound.mjs';
import { Btn, IconBtn, Input, toast, objectMenu, menu, isTouch, cx } from '../../core/ui.mjs';
import { answered, digPrompt, digQuestion, HATS, questionAt, toNote, wayOf } from './ways.mjs';
import { Hat } from './hat.mjs';
import { Related } from './radar.mjs';

const grow = (el) => { if (el) { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; } };
export function Answer({ value, onSave, onNext, placeholder, auto, label }) {
  const [text, setText] = useState(value || ''), ref = useRef(null), last = useRef({ text, t: 0, dirty: false }), flush = () => { clearTimeout(last.current.t); if (last.current.dirty) { last.current.dirty = false; onSave(last.current.text); } };
  useEffect(() => { grow(ref.current); }, [text]); useEffect(() => { if (auto) ref.current?.focus({ preventScroll: true }); return flush; }, []);
  return html`<textarea ref=${ref} rows="2" aria-label=${label} placeholder=${placeholder} value=${text} onInput=${(e) => { setText(e.target.value); last.current.text = e.target.value; last.current.dirty = true; clearTimeout(last.current.t); last.current.t = setTimeout(flush, 350); }} onBlur=${flush} onKeyDown=${(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); flush(); onNext?.(); } }} />`;
}
/** 安靜的外框：左上離開，右上選單，下面只有進度和前後 */
export function Quiet({ t, children, foot, right }) {
  useBare(true); const pane = usePane(); usePlace({ title: '正在想：' + t.title, ids: [t.id] });
  useEffect(() => { const k = (e) => { if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('.cz-sheet-w, .cz-pop')) pane.go('#/thinking'); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []);
  return html`<div class="th-q"><header><${IconBtn} n="x" label="先放著，離開" onClick=${() => pane.go('#/thinking')} /><p>${t.title}</p>${right}<${IconBtn} n="ellipsis" label="更多" onClick=${(e) => menu(e.currentTarget, objectMenu(t, { hide: ['open', 'tab', 'split', 'copy', 'dup', 'tags'] }))} /></header><main>${children}</main><footer>${foot}</footer></div>`;
}
function Step({ t, i, next }) {
  const s = t.steps[i], [busy, setBusy] = useState(false), ai = aiReady() && canShareWithAI(t), put = (x) => { const now = store.peek(t.id); store.update(t.id, { steps: now.steps.map((o, k) => (k === i ? { ...o, ...x } : o)) }, { undo: false }); }, a = s.a?.trim();
  const ask = async (mode) => {
    const now = store.peek(t.id).steps[i], used = (now.more || []).map((m) => m.q); setBusy(true); let q = null;
    if (ai) { const p = digPrompt(store.peek(t.id), mode === 'foe' ? i - 1 : i, mode); try { const r = await complete({ use: 'write', system: p.system, prompt: wrapData('他目前想的', p.text) }); q = String(r.text ?? r).trim(); } catch (e) { if (e.code !== 'none') toast(e.message + '。先換成內建的問題。', { tone: 'warn' }); } }
    put({ more: [...(store.peek(t.id).steps[i].more || []), { q: q || digQuestion(now.a || '', used), a: '' }] }); setBusy(false);
  };
  return html`<div class="th-step" key=${i}>
    ${s.hat && html`<div class="th-hatline"><${Hat} hat=${s.hat} /><b>${HATS[s.hat]}</b></div>`}
    <h1>${questionAt(t, i)}</h1>
    <${Answer} value=${s.a} auto=${!isTouch.value || !!i} label=${questionAt(t, i)} placeholder=${s.hint || '想到什麼就寫'} onSave=${(v) => put({ a: v })} onNext=${next} />
    ${s.foe && ai && !s.more?.length && html`<${Btn} icon="messages-square" busy=${busy} onClick=${() => ask('foe')}>請芝芝當反方</${Btn}>`}
    ${(s.more || []).map((m, k) => html`<div class="th-more" key=${k}><h2>${m.q}</h2><${Answer} value=${m.a} auto=${k === s.more.length - 1 && !m.a} label=${m.q} placeholder="回答看看" onSave=${(v) => put({ more: store.peek(t.id).steps[i].more.map((o, j) => (j === k ? { ...o, a: v } : o)) })} onNext=${next} /></div>`)}
    ${a && (s.more?.length || 0) < 4 && (!s.more?.length || s.more.at(-1).a?.trim()) && html`<${Btn} kind="plain" icon="corner-down-right" busy=${busy} class="th-dig" onClick=${() => ask()}>追問我</${Btn}>`}
  </div>`;
}
export function Session({ t }) {
  const pane = usePane(), n = t.steps.length, i = Math.min(t.at || 0, n), set = (at) => store.update(t.id, { at }, { undo: false }), next = () => { play('tap'); set(i + 1); }, s = t.steps[i], empty = s && !s.a?.trim();
  if (i >= n) return html`<${Finish} t=${t} onBack=${() => set(n - 1)} />`;
  return html`<${Quiet} t=${t} foot=${html`<div class="th-nav"><${IconBtn} n="arrow-left" label="上一題" disabled=${!i} onClick=${() => set(i - 1)} /><div class="th-dots" role="img" aria-label=${`第 ${i + 1} 題，共 ${n} 題`}>${t.steps.map((x, k) => html`<i key=${k} class=${cx(k === i && 'is-on', x.a?.trim() && 'is-full')} />`)}</div><${Btn} kind=${empty ? 'plain' : 'primary'} iconEnd="arrow-right" onClick=${next}>${i === n - 1 ? '想完了' : empty ? '跳過' : '下一題'}</${Btn}></div>`}><${Step} key=${t.id + i} t=${t} i=${i} next=${next} /></${Quiet}>`;
}
export function Finish({ t, onBack }) {
  const pane = usePane(), list = answered(t), save = () => { const n = toNote(store.peek(t.id)); play('done'); toast('收成一則筆記了', { undo: true, tone: 'ok' }); pane.go('#/notes/' + n.id); }, some = t.way === 'free' ? t.tree.trim() : list.length;
  return html`<${Quiet} t=${t} foot=${html`<div class="th-nav"><${IconBtn} n="arrow-left" label="回去再想" onClick=${onBack} /><span class="sp" /><${Btn} kind="primary" size="l" icon="notebook-text" disabled=${!some} onClick=${save}>收成筆記</${Btn}></div>`}>
    <div class="th-end"><h1>${some ? '用一句話收尾' : '還沒寫下任何東西'}</h1>${some ? html`<${Input} value=${t.gist} onInput=${(gist) => store.update(t.id, { gist }, { undo: false })} placeholder="所以，我現在的想法是……" maxlength="300" onEnter=${save} />` : html`<p class="cz-dim">回去挑一題寫寫看，一句也可以。</p>`}
      ${list.length > 0 && html`<dl>${list.map((s, k) => html`<div key=${k}><dt>${s.q}</dt><dd>${s.a}${s.more.map((m) => html`<span><em>${m.q}</em>${m.a}</span>`)}</dd></div>`)}</dl>`}<${Related} text=${[t.title, ...list.map((s) => s.a), t.tree].join('\n')} not=${[t.id]} /></div></${Quiet}>`;
}
