// 問我的筆記。一個問題、一段回答，每句後面的小數字點了就到原文那一段；沒有模型時列出最接近的段落。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { db } from '../../core/db.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { iconOf } from '../../core/registry.mjs';
import { slices, clip, termsOf } from '../../core/search/gather.mjs';
import { fmtAgo, nowISO } from '../../core/time.mjs';
import { usePane } from '../../core/router.mjs';
import { Btn, Icon, Spinner, copyText, cx, isTouch, menu, toast } from '../../core/ui.mjs';
import { folders, paragraph } from '../notes/data.mjs';
import { answer } from './rag.mjs';
import { coreOf, isFar } from './rag-logic.mjs';
import { loadTopics, topicName, topicSig, writeNew } from './data.mjs';
import { PARA } from './think.mjs';

const KEEP = 'brain.asks', ALL = { type: 'all', id: '', name: '全部' };
const readAsks = async () => (await db.kvGet(KEEP).catch(() => null)) || [];
async function keepAsk(x) { const l = (await readAsks()).filter((y) => y.q !== x.q); await db.kvSet(KEEP, [x, ...l].slice(0, 20)).catch(() => {}); }
const nameOfScope = (type, id) => (type === 'topic' ? topicName(topicSig.peek().topics.find((t) => t.id === id) || { name: '這個主題' }) : type === 'tag' ? '#' + id : type === 'para' ? PARA.find((p) => p.id === id)?.name : store.peek(id)?.title || '');
function scopeFrom(v) { const m = /^(topic|tag|para|folder|space):(.+)$/.exec(v || ''); return m ? { type: m[1], id: m[2], name: nameOfScope(m[1], m[2]) } : ALL; }

export default function Ask({ route }) {
  const pane = usePane(), [q, setQ] = useState(''), [now, setNow] = useState(''), [scope, setScope] = useState(() => scopeFrom(route.query.in)), [res, setRes] = useState(null), [live, setLive] = useState(''), [busy, setBusy] = useState(false), [asks, setAsks] = useState([]), ctl = useRef(null), box = useRef(null), t = topicSig.value;
  useEffect(() => { readAsks().then(setAsks); loadTopics().catch(() => {}); return () => ctl.current?.abort(); }, []);
  useEffect(() => { if (route.query.q) go(route.query.q, scopeFrom(route.query.in)); else if (!isTouch.peek()) box.current?.focus({ preventScroll: true }); }, [route.query.q, route.query.in]);
  const go = async (text, where = scope) => {
    const s = String(text).trim(); if (!s) return box.current?.focus(); ctl.current?.abort(); const c = (ctl.current = new AbortController()); setQ(''); setNow(s); setScope(where); setBusy(true); setRes(null); setLive('');
    try { if (where.type === 'topic') await loadTopics(); const r = await answer(s, { scope: where, signal: c.signal, onText: (x) => !c.signal.aborted && setLive(typeof x === 'string' ? x : '') }); if (c.signal.aborted || !r) return; const x = { q: s, at: nowISO(), scope: where, ...r }; setRes(x); await keepAsk({ ...x, list: r.list.map(({ n, id, title, text: body, hash, place, kind }) => ({ n, id, title, text: body, hash, place, kind })) }); readAsks().then(setAsks); }
    catch (e) { if (!c.signal.aborted) toast(e.message, { tone: 'bad' }); } finally { if (!c.signal.aborted) setBusy(false); }
  };
  const pick = (e) => { const F = folders(), spaces = store.all('space').filter((s) => !s.archived), tags = new Map(); for (const n of store.all('note')) for (const x of n.tags || []) tags.set(x, (tags.get(x) || 0) + 1); const to = (type, id) => () => setScope(type === 'all' ? ALL : { type, id, name: nameOfScope(type, id) }), group = (label, icon, sub) => sub.length > 0 && { label, icon, sub };
    menu(e.currentTarget, [{ label: '全部', icon: 'layers', checked: scope.type === 'all', run: to('all') }, group('主題', 'network', t.topics.slice(0, 12).map((x) => ({ label: topicName(x), run: to('topic', x.id) }))), group('資料夾', 'folder', F.slice(0, 30).map((f) => ({ label: f.title, run: to('folder', f.id) }))), group('標籤', 'hash', [...tags].sort((a, b) => b[1] - a[1]).slice(0, 20).map(([x]) => ({ label: x, run: to('tag', x) }))), group('空間', 'squares-four', spaces.map((s) => ({ label: s.title, run: to('space', s.id) }))), group('PARA', 'archive', PARA.map((p) => ({ label: p.name, run: to('para', p.id) })))].filter(Boolean)); };
  const tips = t.topics.slice(0, 3).map((x) => `關於${topicName(x)}，我記過哪些重點？`);
  return html`<div class="br-qa"><form class="br-qbox" onSubmit=${(e) => { e.preventDefault(); go(q); }}><textarea ref=${box} rows="2" value=${q} placeholder=${res || busy ? '再問別的' : '想問什麼？例如：上次旅行住在哪裡'} aria-label="問題" onInput=${(e) => setQ(e.target.value)} onKeyDown=${(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); go(q); } }} /><footer><button type="button" class="br-scope" onClick=${pick}><${Icon} n="layers" size=${16} />${scope.type === 'all' ? '全部的筆記' : scope.name}<${Icon} n="caret-down" size=${14} /></button><${Btn} kind="primary" type="submit" disabled=${!q.trim()} busy=${busy}>問</${Btn}></footer></form>
    ${busy && html`<div class="br-ans" role="status"><h2>${now}</h2><div class="br-thinking">${live ? html`<p>${live}</p>` : html`<p><${Spinner} size=${16} />正在翻你的筆記</p>`}</div></div>`}
    ${res && html`<${Answer} res=${res} onRetry=${() => go(res.q, res.scope)} />`}
    ${!res && !busy && html`${tips.length > 0 && html`<section class="br-tips"><h2>可以這樣問</h2>${tips.map((x) => html`<button type="button" key=${x} onClick=${() => go(x)}>${x}</button>`)}</section>`}${asks.length > 0 && html`<section class="br-asks"><header><h2>問過的</h2><${Btn} size="s" kind="plain" onClick=${async () => { await db.kvSet(KEEP, []); setAsks([]); toast('清掉了'); }}>清掉</${Btn}></header><ul>${asks.slice(0, 8).map((x) => html`<li key=${x.q}><button type="button" onClick=${() => { setScope(x.scope || ALL); setRes(x); }}><span>${x.q}</span><small>${fmtAgo(x.at)}</small></button></li>`)}</ul></section>`}`}</div>`;
}

/** 句子後面的出處：點了到原文 */
const Ref = ({ n, list }) => { const x = list.find((y) => y.n === n); return x ? html`<a class="br-ref" href=${x.hash} title=${`《${x.title}》${x.place || ''}`} aria-label=${`出處 ${n}：${x.title}`}>${n}</a>` : null; };
function Answer({ res, onRetry }) {
  const pane = usePane(), used = new Set(res.parts.flatMap((p) => p.refs)), first = res.by === 'model' ? res.list.filter((x) => used.has(x.n)) : res.list, rest = res.by === 'model' ? res.list.filter((x) => !used.has(x.n)) : [], [all, setAll] = useState(false), terms = termsOf(coreOf(res.q)), loose = res.parts.filter((p) => !p.ok).length;
  const text = res.parts.map((p) => p.text + p.refs.map((n) => `[${n}]`).join('')).join('');
  const save = async () => { const cited = (p) => p.text + p.refs.map((n) => res.list.find((x) => x.n === n)).filter(Boolean).map((x) => `（[[${x.title}]]）`).join(''); await writeNew({ title: res.q.replace(/[?？]$/, ''), tags: ['問答'], blocks: res.by === 'model' ? [paragraph(res.parts.map(cited).join(''))] : first.slice(0, 8).flatMap((x) => [{ ...paragraph(x.text.slice(0, 600)), type: 'quote' }, paragraph(`出自 [[${x.title}]]`)]) }, '把問答存成筆記'); };
  return html`<article class="br-ans"><h2>${res.q}</h2>
    ${res.by === 'none' ? html`<p class="br-no">筆記裡沒有寫到。</p><p class="br-dim">${res.list.length ? '下面是最接近的幾段，也許有幫助。' : res.scope?.type && res.scope.type !== 'all' ? '範圍是「' + res.scope.name + '」，換成全部再問一次看看。' : '換個說法，或先把它記下來。'}</p>`
    : res.by === 'model' ? html`<p class="br-text">${res.parts.map((p, i) => html`<span key=${i} class=${cx(!p.ok && 'is-loose')} title=${p.ok ? undefined : '在筆記裡找不到這句話的根據'}>${p.text}${p.refs.map((n) => html`<${Ref} key=${n} n=${n} list=${res.list} />`)}</span>`)}</p>${loose > 0 && html`<p class="br-dim">畫底線的 ${loose} 句對不到原文，要自己再確認。</p>`}`
    : html`<p class="br-dim">${isFar(res.list) ? '筆記裡沒有直接寫到，最接近的是這些。' : `在 ${new Set(res.list.map((x) => x.id)).size} 則裡找到最接近的段落。`}${res.why?.go === '去接上' ? '接上模型，就能整理成一段話。' : res.why?.text || ''}${res.why?.to ? html` <a href=${res.why.to}>${res.why.go}</a>` : ''}</p>`}
    ${first.length > 0 && html`<ol class="br-src">${(all ? [...first, ...rest] : first).slice(0, 14).map((x) => { const c = clip(x.text, terms, 220); return html`<li key=${x.n}><a href=${x.hash}><i>${x.n}</i><span><b><${Icon} n=${iconOf(store.peek(x.id) || { kind: x.kind })} size=${15} />${x.title}${x.place && html`<small>${x.place}</small>`}</b><q>${slices(c.snippet, c.marks).map((s, i) => (s.on ? html`<mark key=${i}>${s.t}</mark>` : s.t))}</q></span></a></li>`; })}</ol>`}
    <footer>${(res.parts.length > 0 || first.length > 0) && html`<${Btn} size="s" icon="note" onClick=${save}>存成筆記</${Btn}>`}${text && html`<${Btn} size="s" kind="plain" icon="copy" onClick=${async () => { if (await copyText(text)) toast('複製了'); }}>複製</${Btn}>`}<${Btn} size="s" kind="plain" icon="rotate-ccw" onClick=${onRetry}>再問一次</${Btn}>${rest.length > 0 && html`<${Btn} size="s" kind="plain" onClick=${() => setAll(!all)}>${all ? '只看用到的' : `其他找到的 ${rest.length} 段`}</${Btn}>`}</footer></article>`;
}
