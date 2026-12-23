// 重點：這支影片在講什麼、可以帶走什麼、還想問什麼。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { Btn, Check, Icon, IconBtn, Input, List, Note, Row, Spinner, sheet, toast } from '../../core/ui.mjs';
import { aiReady } from '../../ai/providers.mjs';
import { go } from '../../core/router.mjs';
import { patch } from './data.mjs';
import { clock } from './logic.mjs';
import * as T from './think.mjs';

const BY = (by) => (by === 'ai' ? '由模型整理，重要的地方點時間回去確認' : '照離線規則挑出原句，沒有用到模型');
export default function Digest({ o, deck, onText }) {
  const d = o.digest,
    can = T.linesOf(o).length > 0,
    [busy, setBusy] = useState(''),
    [bad, setBad] = useState(''),
    stop = useRef();
  useEffect(() => () => stop.current?.abort(), []);
  const run = async (name, fn) => {
    setBusy(name);
    setBad('');
    stop.current = new AbortController();
    try {
      await fn(stop.current.signal);
    } catch (e) {
      if (e.name !== 'AbortError') setBad(e.message);
    }
    setBusy('');
  };
  const make = () =>
      run('digest', async (signal) => {
        patch(o.id, { digest: T.stamp(await T.digest(o, { signal })) }, '整理重點');
      }),
    jump = (t) => deck.seek(t, { play: true });
  if (!can)
    return html`<div class="mda-panel mda-get"><h2>整理重點</h2><p class="mda-lead">有逐字稿之後，就能整理摘要、找出待辦，也能問它問題。</p><${Btn} kind="primary" size="l" block icon="audio-lines" onClick=${onText}>先變成文字</${Btn}></div>`;
  if (!d)
    return html`<div class="mda-panel mda-get"><h2>整理重點</h2><p class="mda-lead">摘要一段、重點幾條，每一條都有時間可以點回去。</p>${bad && html`<${Note} tone="warn">${bad}</${Note}>`}<${Btn} kind="primary" size="l" block icon="sparkles" busy=${busy === 'digest'} onClick=${make}>整理重點</${Btn}>${!aiReady('extract') && html`<p class="mda-hint">現在沒有接模型，會用離線規則挑出最重要的幾句。</p>`}<${Asking} o=${o} jump=${jump} /></div>`;
  const plans = () =>
    run('plans', async (signal) => {
      const r = await T.plans(o, { signal });
      if (!r.tasks.length && !r.events.length) return toast('沒有找到交代的事或約好的時間');
      sheet(({ close }) => html`<${Plans} o=${o} r=${r} close=${close} jump=${jump} />`, { title: '影片裡交代的事', sub: BY(r.by), size: 'm' });
    });
  const cards = () =>
    run('cards', async (signal) => {
      const r = await T.toCards(o, { signal });
      sheet(({ close }) => html`<${Cards} r=${r} close=${close} />`, {
        title: `${r.specs.length} 張知識卡片`,
        sub: r.by === 'local' ? '用離線規則做的，先看一下再加' : '由模型做的，先看一下再加',
        size: 'm'
      });
    });
  const note = () =>
    run('note', async () => {
      const n = await T.toNote(o);
      toast('存成筆記了', { icon: 'check', action: { label: '打開', run: () => go('#/notes/' + n.id) } });
    });
  return html`<div class="mda-panel mda-digest">${d.summary && html`<p class="mda-sum">${d.summary}</p>`}<ol class="mda-pts">${(d.points || []).map((p, i) => html`<li key=${i}><button type="button" onClick=${() => jump(p.t)}><span>${p.text}</span><time>${clock(p.t)}</time></button></li>`)}</ol>
    <div class="mda-byline"><small>${BY(d.by)}</small><${Btn} size="s" kind="plain" icon="refresh-cw" busy=${busy === 'digest'} onClick=${make}>重新整理</${Btn}></div>${bad && html`<${Note} tone="warn">${bad}</${Note}>`}
    <${List} class="mda-to"><${Row} icon="list-checks" title="找待辦和日程" end=${busy === 'plans' ? html`<${Spinner} />` : html`<${Icon} n="chevron-right" />`} onClick=${plans} /><${Row} icon="layers" title="做成知識卡片" end=${busy === 'cards' ? html`<${Spinner} />` : html`<${Icon} n="chevron-right" />`} onClick=${cards} /><${Row} icon="notebook-pen" title=${o.noteId ? '再存一篇筆記' : '存成筆記'} sub="摘要、重點、章節和你記的都放進去" end=${busy === 'note' ? html`<${Spinner} />` : html`<${Icon} n="chevron-right" />`} onClick=${note} /></${List}>
    <${Asking} o=${o} jump=${jump} /></div>`;
}
/** 問這支影片：回答裡的 [12:30] 可以點 */
function Asking({ o, jump }) {
  const [q, set] = useState(''),
    [log, setLog] = useState([]),
    [busy, setBusy] = useState(false),
    stop = useRef();
  useEffect(() => () => stop.current?.abort(), []);
  const send = async () => {
    const ask = q.trim();
    if (!ask || busy) return;
    set('');
    setBusy(true);
    stop.current = new AbortController();
    const put = (p) => setLog((l) => [...l.slice(0, -1), { ...l.at(-1), ...p }]);
    setLog((l) => [...l.slice(-7), { q: ask, text: '', refs: [] }]);
    try {
      put({ ...(await T.ask(o, ask, { signal: stop.current.signal, onText: (text) => put({ text }) })), done: true });
    } catch (e) {
      put({ text: e.message, bad: true, done: true });
    }
    setBusy(false);
  };
  return html`<section class="mda-ask"><h3>問這段內容</h3><div aria-live="polite">${log.map((x, i) => html`<div key=${i} class="mda-qa"><b>${x.q}</b>${!x.done && !x.text ? html`<${Spinner} />` : html`${x.text && html`<p class=${x.bad ? 'mda-bad' : ''}>${withTimes(x.text, jump)}</p>`}${x.by === 'rules' && x.refs.length > 0 && html`<small>找到相關的幾段原文：</small>${x.refs.map((r) => html`<button key=${r.t} type="button" class="mda-ref" onClick=${() => jump(r.t)}><time>${clock(r.t)}</time><span>${r.text}</span></button>`)}`}`}</div>`)}</div>
    <div class="mda-askbox"><${Input} value=${q} onInput=${set} onEnter=${send} placeholder="例：作業什麼時候要交？" aria-label="想問什麼" /><${IconBtn} n="arrow-up" label="問" kind=${q.trim() ? 'primary' : undefined} disabled=${!q.trim() || busy} onClick=${send} /></div></section>`;
}
const withTimes = (text, jump) =>
  text.split(/(\[\d+(?::\d+){1,2}\])/).map((s, i) => {
    const m = /^\[((?:\d+:)?\d+:\d+)\]$/.exec(s);
    if (!m) return s;
    const t = m[1]
      .split(':')
      .map(Number)
      .reduce((a, b) => a * 60 + b, 0);
    return html`<button key=${i} type="button" class="mda-t" onClick=${() => jump(t)}>${m[1]}</button>`;
  });

function Plans({ o, r, close, jump }) {
  const all = [...r.tasks.map((x) => ({ x, kind: 'task' })), ...r.events.map((x) => ({ x, kind: 'event' }))].sort((a, b) => a.x.t - b.x.t),
    [on, set] = useState(() => new Set(all.map((_, i) => i))),
    flip = (i) =>
      set((s) => {
        const n = new Set(s);
        if (!n.delete(i)) n.add(i);
        return n;
      });
  const save = async () => {
      const pick = all.filter((_, i) => on.has(i));
      await T.savePlans(o, {
        tasks: pick.filter((p) => p.kind === 'task').map((p) => p.x),
        events: pick.filter((p) => p.kind === 'event').map((p) => p.x)
      });
      toast(`加了 ${pick.length} 件`, { undo: true, icon: 'check' });
      close();
    },
    when = ({ x, kind }) =>
      kind === 'task'
        ? x.due
          ? `${x.due.slice(5).replace('-', '/')} 前`
          : '沒有期限'
        : `${x.date.slice(5).replace('-', '/')}${x.start ? ' ' + x.start : ' 整天'}`;
  return html`<div class="mda-form"><ul class="mda-plan">${all.map(
    (p, i) =>
      html`<li key=${i}><${Check} on=${on.has(i)} onChange=${() => flip(i)} label=${p.x.title} /><button type="button" onClick=${() => flip(i)}><b>${p.x.title}</b><small><${Icon} n=${p.kind === 'task' ? 'circle-check' : 'calendar'} />${p.kind === 'task' ? '待辦' : '日程'}，${when(p)}</small></button><button type="button" class="mda-t" onClick=${() => {
        close();
        jump(p.x.t);
      }}>${clock(p.x.t)}</button></li>`
  )}</ul><${Btn} kind="primary" block disabled=${!on.size} onClick=${save}>加入 ${on.size} 件</${Btn}></div>`;
}
function Cards({ r, close }) {
  const [on, set] = useState(() => new Set(r.specs.map((_, i) => i))),
    flip = (i) =>
      set((s) => {
        const n = new Set(s);
        if (!n.delete(i)) n.add(i);
        return n;
      });
  const save = () => {
    const keep = r.specs.filter((_, i) => on.has(i));
    r.specs.splice(0, r.specs.length, ...keep);
    const x = r.save();
    toast(`加了 ${x.added} 張${x.skipped ? `，${x.skipped} 張本來就有` : ''}`, { undo: true, action: { label: '去複習', run: () => go('#/cards') } });
    close();
  };
  return html`<div class="mda-form"><ul class="mda-plan">${r.specs.map((c, i) => html`<li key=${i}><${Check} on=${on.has(i)} onChange=${() => flip(i)} label=${c.front || c.text} /><button type="button" onClick=${() => flip(i)}><b>${c.type === 'cloze' ? c.text.replace(/\{\{c\d+::(.*?)(?:::.*?)?\}\}/g, '〔$1〕') : c.front}</b>${c.back && html`<small>${c.back}</small>`}</button></li>`)}</ul><${Btn} kind="primary" block disabled=${!on.size} onClick=${save}>加入 ${on.size} 張</${Btn}></div>`;
}
