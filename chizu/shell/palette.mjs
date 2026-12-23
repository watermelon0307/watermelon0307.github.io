// 搜尋列（⌘K）：找內容、開功能、跑指令、算數字、用一句話建立東西、問芝芝。全部在這台裝置上完成。
import { html, useState, useEffect, useRef, useMemo } from '../core/lib.mjs';
import { store } from '../core/store.mjs';
import { settings } from '../core/settings.mjs';
import { moduleList, commandList, isOn, kinds, kindInfo, titleOf, iconOf, routeOf, finders, runTool, regSig, moreReady } from '../core/registry.mjs';
import { search, searchSig, openSearch } from '../core/search.mjs';
import { foldText, foldReady, warmFind } from '../core/find.mjs';
import { go, link, openSplit } from '../core/router.mjs';
import { fmtAgo } from '../core/time.mjs';
import { Icon, IconBtn, Kbd, Spinner } from '../core/ui/base.mjs';
import { sheet, toast } from '../core/ui/overlay.mjs';
import { cx, isMac, isPhone, showKey, useDebounced } from '../core/ui/hooks.mjs';
import { ask } from './ai.mjs';

export const keysOf = (c) => { const own = settings.get('space.keys', {})[c.id] ?? settings.get('keys.custom', {})[c.id]; return own === '' ? [] : own ? [own] : [].concat(c.keys || []); };
// 比對：開頭 > 中間 > 依序出現的字；q 要先用 foldText 折過
export function match(q, ...texts) {
  let best = 0; for (const t0 of texts) { const t = foldText(t0); if (!t) continue; if (t === q) return 1; const i = t.indexOf(q); let s = i === 0 ? 0.92 : i > 0 ? 0.74 : 0; if (!s && q.length > 1) { let k = 0; for (const c of t) if (c === q[k]) k++; if (k === q.length) s = 0.34 * (q.length / t.length) + 0.2; } best = Math.max(best, s); } return best;
}
const KINDS = [['', '全部'], ['note', '筆記'], ['task', '待辦'], ['event', '日程'], ['file', '檔案']];
let open = null;
export function openPalette(text = '', { kind = '' } = {}) { warmFind(); if (open) { open.close(); return; } open = sheet(({ close }) => html`<${Palette} close=${close} start=${text} kind0=${kind} />`, { bare: true, cls: 'is-find', title: '搜尋', size: 'l', keepFocus: true }); open.done.then(() => { open = null; }); }

// 「最近改過」只放自己寫的東西；AI 人格、技能、資料夾這些設定類的不佔位置（找得到，只是不列）
const QUIET = new Set(['chat', 'persona', 'skill', 'team', 'prompt', 'flownode', 'flowtpl', 'folder', 'calendar', 'habitlog']);
const bare = (t) => String(t).replace(/[\s…，。、,.]/g, '').slice(0, 24), same = (a, b) => { const x = bare(a), y = bare(b); return !!y && (x.startsWith(y) || y.startsWith(x)); };
const recentCmds = () => settings.peek('find.recent', []);
const remember = (id) => settings.set('find.recent', (v = []) => [id, ...v.filter((x) => x !== id)].slice(0, 8));

function Palette({ close, start, kind0 }) {
  regSig.value; const [q, setQ] = useState(start), [kind, setKind] = useState(kind0), [hits, setHits] = useState([]), [extra, setExtra] = useState([]), [plans, setPlans] = useState([]), [busy, setBusy] = useState(false), [at, setAt] = useState(0), inp = useRef(), list = useRef(), run = useRef(0);
  const s = foldText(q.trim()), onlyCmd = s.startsWith('>'), term = onlyCmd ? s.slice(1).trim() : s;
  useEffect(() => { const t = setTimeout(() => { inp.current?.focus(); inp.current?.select(); }, 60); openSearch().catch(() => {}); return () => clearTimeout(t); }, []);
  const look = useDebounced(async (text, k) => {
    const me = ++run.current; if (!text || text.startsWith('>')) { setHits([]); setExtra([]); setPlans([]); setBusy(false); return; }
    const ctl = new AbortController(), jobs = [
      search(text, { kinds: k ? [k] : undefined, limit: 24 }).then((r) => me === run.current && setHits(r)),
      k ? null : import('../ai/rules.mjs').then((m) => m.plan(text)).then((r) => me === run.current && setPlans(r.filter((p) => p.score >= 0.55 && p.tool.perm !== 'read').slice(0, 2))),
      k ? null : moreReady().then(() => Promise.all([...finders.values()].filter((f) => !f.module || isOn(f.module)).map(async (f) => { try { return { f, r: ((await f.run(text, { signal: ctl.signal })) || []).slice(0, 5) }; } catch { return null; } }))).then((r) => me === run.current && setExtra(r.filter((x) => x?.r.length)))
    ]; await Promise.allSettled(jobs); if (me === run.current) setBusy(false);
  }, 110);
  useEffect(() => { setAt(0); setBusy(!!term && !onlyCmd); look(q.trim(), kind); }, [q, kind]);

  const groups = useMemo(() => {
    const out = [], act = (title, items) => { if (items.length) out.push({ title, items }); };
    const mods = moduleList(), cmds = commandList();
    const cmdItem = (c) => ({ key: 'c' + c.id, icon: c.icon || 'terminal-window', title: c.title, keys: keysOf(c)[0], sub: c.sub, run: () => { remember('c' + c.id); c.run(); } });
    const modItem = (m) => ({ key: 'm' + m.id, icon: m.icon, title: m.name, sub: isOn(m.id) ? m.desc : '目前收起來了', hash: link(m.id), run: () => { remember('m' + m.id); go(link(m.id)); } });
    // 副標和標題講同一句話時，換成「種類・多久以前」
    const objItem = (o, snippet) => ({ key: o.id, icon: iconOf(o), title: titleOf(o), sub: [snippet, kindInfo(o.kind).sub?.(o)].find((x) => x && !same(x, titleOf(o))) || `${kindInfo(o.kind).name}・${fmtAgo(o.updatedAt)}`, hash: routeOf(o), run: () => go(routeOf(o) || '#/apps') });
    if (!term) {
      if (onlyCmd) { act('指令', cmds.map(cmdItem)); return out; }
      if (!kind) { const rec = recentCmds().map((k) => (k[0] === 'c' ? cmds.find((c) => c.id === k.slice(1)) : mods.find((m) => m.id === k.slice(1)))).filter(Boolean).slice(0, 5); act('最近用過', rec.map((x) => (x.run ? cmdItem(x) : modItem(x)))); }
      act('最近改過', store.everything().filter((o) => !o.deletedAt && !o.secret && !store.veiled(o) && (kind ? o.kind === kind : kinds.has(o.kind) && !QUIET.has(o.kind) && kindInfo(o.kind).recent !== false && kindInfo(o.kind).route(o))).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)).slice(0, kind ? 30 : 8).map((o) => objItem(o)));
      if (!kind) act('可以試試', cmds.filter((c) => c.tip).slice(0, 6).map(cmdItem)); return out;
    }
    if (!onlyCmd && plans.length) act('照這句話做', plans.map((p, i) => ({ key: 'p' + i, icon: 'magic-wand', tone: 'cheese', title: p.tool.title, sub: p.tool.brief?.(p.args) || p.text, run: async () => { if (p.ask?.length) return ask(q.trim()); try { const r = await runTool(p.tool.name, p.args, { source: 'user' }); toast(r.message || '好了', { undo: r.undoId }); if (r.open) go(r.open); } catch (e) { toast(e.message, { tone: 'bad' }); } } })));
    const pick = (l, f, n) => l.map((x) => [f(x), x]).filter((x) => x[0] > 0.3).sort((a, b) => b[0] - a[0]).slice(0, n).map((x) => x[1]);
    const m1 = kind ? [] : pick(onlyCmd ? [] : mods, (m) => match(term, m.name, m.en, m.id, ...(m.alias || [])), 5), c1 = kind ? [] : pick(cmds, (c) => Math.max(match(term, c.title), match(term, c.keywords) * 0.8), onlyCmd ? 40 : 5);
    act('功能', m1.map(modItem)); act('指令', c1.map(cmdItem));
    // 自己寫的內容排在各功能另外找到的（助手、提示詞…）前面
    act('內容', hits.map((h) => objItem(h.object, h.hits?.find((x) => x.field !== 'title')?.snippet))); extra.forEach(({ f, r }) => act(f.title, r.map((x, i) => ({ key: f.id + i, ...x }))));
    if (!onlyCmd && !kind) act('', [{ key: 'ask', icon: 'cat', tone: 'cheese', title: '問芝芝', sub: `「${q.trim()}」`, keys: 'mod+enter', run: () => ask(q.trim()) }]);
    return out;
  }, [q, term, kind, hits, extra, plans, regSig.value, foldReady()]);
  const flat = groups.flatMap((g) => g.items), cur = Math.min(at, Math.max(0, flat.length - 1));
  const fire = (it, e) => { if (!it) return; close(); if (e?.altKey && it.hash) return openSplit(it.hash); setTimeout(() => it.run(), 0); };
  const key = (e) => { if (e.isComposing) return; if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const n = (cur + (e.key === 'ArrowDown' ? 1 : -1) + flat.length) % Math.max(1, flat.length); setAt(n); list.current?.querySelectorAll('[role=option]')[n]?.scrollIntoView({ block: 'nearest' }); } else if (e.key === 'Enter') { e.preventDefault(); if ((isMac ? e.metaKey : e.ctrlKey) && q.trim()) { close(); ask(q.trim()); } else fire(flat[cur], e); } else if (e.key === 'Tab' && !q) { e.preventDefault(); e.stopPropagation(); setKind(KINDS[(KINDS.findIndex((k) => k[0] === kind) + 1) % KINDS.length][0]); } };
  let n = -1;
  return html`<div class="sh-find-p" onKeyDown=${key}><div class="sh-find-in"><${Icon} n="magnifying-glass" /><input ref=${inp} value=${q} onInput=${(e) => setQ(e.target.value)} placeholder="找東西、開功能，或直接說要做什麼" aria-label="搜尋" role="combobox" aria-expanded="true" aria-controls="sh-find-l" aria-activedescendant=${flat[cur] ? 'sf-' + cur : undefined} autocomplete="off" autocapitalize="off" spellcheck=${false} enterkeyhint="go" />${busy && html`<${Spinner} size=${16} />`}${q && html`<${IconBtn} n="x" label="清除" size="s" onClick=${() => { setQ(''); inp.current.focus(); }} />`}</div>
    <div class="sh-find-k" role="tablist">${KINDS.filter(([k]) => !k || kinds.has(k)).map(([k, l]) => html`<button type="button" role="tab" key=${k} aria-selected=${k === kind} class=${cx(k === kind && 'is-on')} onClick=${() => { setKind(k); inp.current.focus(); }}>${l}</button>`)}</div>
    <div class="sh-find-l cz-scroll" id="sh-find-l" role="listbox" ref=${list}>${groups.map((g) => html`<section key=${g.title}>${g.title && html`<h4>${g.title}</h4>`}${g.items.map((it) => { n++; const i = n; return html`<button type="button" role="option" id=${'sf-' + i} key=${it.key} aria-selected=${i === cur} class=${cx(i === cur && 'is-on')} onMouseMove=${() => cur !== i && setAt(i)} onClick=${(e) => fire(it, e)}><span class=${cx('sf-ic', it.tone && 't-' + it.tone)}><${Icon} n=${it.icon} /></span><span class="sf-tx"><b><${Mark} text=${it.title} q=${term} /></b>${it.sub && html`<small><${Mark} text=${it.sub} q=${term} /></small>`}</span>${it.keys && !isPhone.value && html`<${Kbd}>${showKey(it.keys)}</${Kbd}>`}</button>`; })}</section>`)}${term && !busy && !hits.length && !onlyCmd && html`<p class="sh-find-0">${searchSig.value.ready ? '內容裡沒有找到。可以換個說法，或直接問芝芝。' : `正在整理搜尋索引（${searchSig.value.done}/${searchSig.value.total}）`}</p>`}</div>
    ${!isPhone.value && html`<footer class="sh-find-f"><span><${Kbd}>↑↓</${Kbd}>選擇</span><span><${Kbd}>${isMac ? '↵' : 'Enter'}</${Kbd}>打開</span><span><${Kbd}>${isMac ? '⌥↵' : 'Alt+Enter'}</${Kbd}>並排打開</span><span><${Kbd}>></${Kbd}>只找指令</span></footer>`}</div>`;
}
// 找到的字標出來；打簡體也標得到繁體（折過之後長度不同的就照原字比）
export function Mark({ text, q }) { const t = String(text ?? ''), s0 = q?.trim(); if (!s0) return t; const f = foldText(t), same = f.length === t.length, s = same ? foldText(s0) : s0.toLowerCase(), i = (same ? f : t.toLowerCase()).indexOf(s); return i < 0 ? t : html`${t.slice(0, i)}<mark>${t.slice(i, i + s.length)}</mark>${t.slice(i + s.length)}`; }
