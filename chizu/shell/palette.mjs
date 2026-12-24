// 搜尋列（⌘K）：想得起一點點就找得到。也開功能、跑指令、算數字、用一句話建立東西、問芝芝。全部在這台裝置上完成。
import { html, useState, useEffect, useRef, useMemo } from '../core/lib.mjs';
import { isOn, kinds, finders, regSig, moreReady } from '../core/registry.mjs';
import { find, searchSig, openSearch } from '../core/search.mjs';
import { dropSearch, forgetQueries, isSaved, rememberQuery, saveSearch } from '../core/search/saved.mjs';
import { foldText, foldReady, warmFind } from '../core/find.mjs';
import { go, openSplit } from '../core/router.mjs';
import { Icon, IconBtn, Kbd, Spinner } from '../core/ui/base.mjs';
import { sheet, toast } from '../core/ui/overlay.mjs';
import { cx, isMac, isPhone, loadCSS, useDebounced } from '../core/ui/hooks.mjs';
import { commandGroups, hitGroups, idleGroups, planGroup } from './palette-groups.mjs';
import { Chips, Preview, ResultRow } from './palette-parts.mjs';
import { ask } from './ai.mjs';
export { keysOf, match } from './palette-groups.mjs';

const KINDS = [['', '全部'], ['note', '筆記'], ['task', '待辦'], ['event', '日程'], ['media', '檔案']], NOTHING = { sense: { words: '', chips: [], order: null }, best: [], near: [], fixed: '', relaxed: '' };
let open = null;
/** off：不要套用的條件 id（core/search/sense.mjs） */
export function openPalette(text = '', { kind = '', off = [] } = {}) {
  warmFind(); loadCSS(new URL('./palette.css', import.meta.url).href); if (open) { open.close(); return; }
  open = sheet(({ close }) => html`<${Palette} close=${close} start=${text} kind0=${kind} off0=${off} />`, { bare: true, cls: 'is-find', title: '搜尋', size: 'l', keepFocus: true }); open.done.then(() => { open = null; });
}

// 標亮、找位置、讀音：打開搜尋列才載入
function useTools(words) {
  const [m, setM] = useState(null); useEffect(() => { let on = true; Promise.all([import('../core/search/gather.mjs'), import('../core/search/sound.mjs')]).then(([a, b]) => on && setM({ ...a, ...b }), () => {}); return () => { on = false; }; }, []);
  return useMemo(() => m && { ...m, terms: m.termsOf(words) }, [m, words]);
}
// 打字時分兩批：內容馬上找，指令規則和各功能自己的來源慢一點
function useLook(q, kind, off) {
  const [res, setRes] = useState(NOTHING), [more, setMore] = useState({ extra: [], plans: [] }), [busy, setBusy] = useState(false), run = useRef(0), ctl = useRef(null), ids = off.map((c) => c.id), text = q.trim(), idle = !text || text.startsWith('>');
  const near = useDebounced(async (me) => { try { const r = await find(text, { off: ids, kinds: kind ? [kind] : undefined, limit: 60 }); if (me === run.current) { setRes(r); setBusy(false); } } catch (e) { console.warn('[搜尋]', e); if (me === run.current) setBusy(false); } }, 50);
  const far = useDebounced(async (me) => {
    const { signal } = (ctl.current = new AbortController()), put = (p) => me === run.current && setMore((m) => ({ ...m, ...p }));
    import('../ai/rules.mjs').then((m) => m.plan(text)).then((r) => put({ plans: r.filter((p) => p.score >= 0.55 && p.tool.perm !== 'read').slice(0, 2) }), () => {});
    await moreReady(); const list = await Promise.all([...finders.values()].filter((f) => !f.module || isOn(f.module)).map(async (f) => { try { return { f, r: ((await f.run(text, { signal })) || []).slice(0, 5) }; } catch { return null; } })); put({ extra: list.filter((x) => x?.r.length) });
  }, 140);
  useEffect(() => { const me = ++run.current; ctl.current?.abort(); if (idle) { setRes(NOTHING); setMore({ extra: [], plans: [] }); setBusy(false); return; } setBusy(true); near(me); if (kind) setMore({ extra: [], plans: [] }); else far(me); }, [text, kind, ids.join()]);
  // 剛打開時內容還沒整理完，先列出找得到的；整理好了再找一次，後來才進來的也要看得到
  const whole = searchSig.value.ready; useEffect(() => { if (whole && !idle) near(run.current); }, [whole]);
  return { res, busy, ...more };
}

function Palette({ close, start, kind0, off0 }) {
  regSig.value; const [q, setQ] = useState(start), [kind, setKind] = useState(kind0), [off, setOff] = useState(() => off0.map((id) => ({ id, label: '' }))), [pick, setPick] = useState({ sig: '', i: 0, key: '' }), [wide, setWide] = useState(''), inp = useRef(), list = useRef();
  const text = q.trim(), s = foldText(text), onlyCmd = s.startsWith('>'), term = onlyCmd ? s.slice(1).trim() : s, { res, busy, extra, plans } = useLook(q, kind, off), words = res.fixed || res.sense.words || text, tools = useTools(term ? words : '');
  useEffect(() => { const t = setTimeout(() => { inp.current?.focus(); inp.current?.select(); }, 60); openSearch().catch(() => {}); return () => clearTimeout(t); }, []);
  useEffect(() => { setWide(''); }, [q, kind, off]);
  const type = (v) => { setQ(v); if (!v.trim()) setOff([]); else if (off.length) setOff(off.filter((c) => c.word && v.includes(c.word))); };
  const again = (v, saved = {}) => { setQ(v); setKind(saved.kind || ''); setOff((saved.off || []).map((id) => ({ id, label: '' }))); inp.current?.focus(); };
  const toggle = (c) => { setOff(off.some((x) => x.id === c.id) ? off.filter((x) => x.id !== c.id) : [...off, c]); inp.current?.focus(); };
  const spots = useMemo(() => (tools && res.sense.words ? new Map([...res.best, ...res.near].slice(0, 24).map((x) => [x.id, tools.locate(x.object, words)])) : null), [tools?.locate, res]);
  const heard = useMemo(() => { const t = tools?.typedSound(term); return t && tools.canHear() ? (name) => tools.heardIn(tools.spell(name), t) * 0.8 : undefined; }, [tools, term]);
  const groups = useMemo(() => {
    if (!term && !onlyCmd) return idleGroups({ kind, search: again }); if (onlyCmd) return commandGroups(term, { only: true, heard });
    // 「阿明上禮拜的待辦」是在找，不是要新增；打的字就在某一則的標題裡，也多半是在找那一則：這兩種都把「照這句話做」排到後面
    const doing = plans.length ? [planGroup(plans, text)] : [], hits = hitGroups(res, { spots, wide, onWiden: setWide }), named = term.length > 1 && res.best.slice(0, 5).some((x) => foldText(String(x.object.title || '')).includes(term)), seeking = hits.length && (named || res.sense.chips.length > 1 || res.sense.chips.some((c) => c.type === 'kind'));
    const out = seeking ? [] : doing; if (!kind) out.push(...commandGroups(term, { heard })); out.push(...hits, ...(seeking ? doing : []));
    // 自己寫的內容排在各功能另外找到的（助手、提示詞…）前面；同一份檔案已經列出來就不再列一次
    const had = new Set(res.best.map((x) => x.object.title)); for (const { f, r } of extra) { const l = f.id === 'files' ? r.filter((x) => !had.has(x.title) && !had.has(String(x.title).replace(/\.\w+$/, ''))) : r; if (l.length) out.push({ title: f.title, items: l.map((x, i) => ({ key: f.id + i, ...x })) }); }
    if (!kind) out.push({ title: '', items: [...(isOn('brain') && [...text].length > 3 ? [{ key: 'know', icon: 'brain', title: '問我的筆記', about: '從你寫過的東西裡找答案，附上出處', sub: `「${text}」`, run: () => go('#/brain/ask?q=' + encodeURIComponent(text)) }] : []), { key: 'ask', icon: 'cat', tone: 'cheese', title: '問芝芝', about: '交給芝芝回答或動手做', sub: `「${text}」`, keys: 'mod+enter', run: () => ask(text) }] });
    return out;
  }, [q, term, kind, res, spots, wide, extra, plans, heard, regSig.value, foldReady()]);
  // 記的是「選了哪一個」不是「第幾個」：後面的結果陸續進來把它往下擠，Enter 打開的還是眼睛看著的那一個；換了要找的字就回到第一個
  const flat = groups.flatMap((g) => g.items), sig = [q, kind, ...off.map((c) => c.id)].join('\n'), setAt = (i) => setPick({ sig, i, key: flat[i]?.key });
  const cur = pick.sig !== sig ? 0 : flat[pick.i]?.key === pick.key ? pick.i : Math.max(0, flat.findIndex((x) => x.key === pick.key));
  const fire = (it, e) => { if (!it) return; if (it.stay) return it.run(); if (it.object || it.key === 'know') rememberQuery(q); close(); if (e?.altKey && it.hash) return openSplit(it.hash); setTimeout(() => it.run(), 0); };
  const move = (n) => { const to = (n + flat.length) % Math.max(1, flat.length); setAt(to); list.current?.querySelectorAll('[role=option]')[to]?.scrollIntoView({ block: 'nearest' }); };
  const key = (e) => {
    if (e.isComposing) return; const page = { PageDown: 6, PageUp: -6 }[e.key];
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); move(cur + (e.key === 'ArrowDown' ? 1 : -1)); } else if (page) { e.preventDefault(); move(Math.min(flat.length - 1, Math.max(0, cur + page))); }
    else if (e.key === 'Enter' && e.target === inp.current) { e.preventDefault(); if ((isMac ? e.metaKey : e.ctrlKey) && text) { close(); ask(text); } else fire(flat[cur], e); }
    else if (e.key === 'Tab' && !q) { e.preventDefault(); e.stopPropagation(); setKind(KINDS[(KINDS.findIndex((k) => k[0] === kind) + 1) % KINDS.length][0]); }
  };
  const saved = text && isSaved(text), keep = () => { if (saved) { dropSearch(saved.id); toast('不留了'); } else { const x = saveSearch({ text, off: off.map((c) => c.id), kind }); toast('存起來了，下次打開搜尋就看得到', { action: { label: '復原', run: () => dropSearch(x.id) } }); } inp.current?.focus(); };
  const chips = onlyCmd ? [] : res.sense.chips, none = term && !busy && !onlyCmd && !res.best.length && !res.near.length; let n = -1;
  return html`<div class="sh-find-p" onKeyDown=${key}><div class="sh-find-in"><${Icon} n="magnifying-glass" /><input ref=${inp} value=${q} onInput=${(e) => type(e.target.value)} placeholder="找東西、開功能，或直接說要做什麼" aria-label="搜尋" role="combobox" aria-expanded="true" aria-controls="sh-find-l" aria-activedescendant=${flat[cur] ? 'sf-' + cur : undefined} autocomplete="off" autocapitalize="off" spellcheck=${false} enterkeyhint="go" />${busy && html`<${Spinner} size=${16} />`}${term && !onlyCmd && html`<${IconBtn} n="bookmark" on=${!!saved} label=${saved ? '不留這個搜尋' : '把這個搜尋存起來'} size="s" onClick=${keep} />`}${q && html`<${IconBtn} n="x" label="清除" size="s" onClick=${() => { type(''); inp.current.focus(); }} />`}</div>
    <div class="sh-find-k"><${Chips} chips=${chips} off=${off.filter((c) => c.label)} onToggle=${toggle} />${(chips.length > 0 || off.some((c) => c.label)) && html`<i class="sf-sep" />`}<div role="tablist" aria-label="種類">${KINDS.filter(([k]) => !k || kinds.has(k)).map(([k, l]) => html`<button type="button" role="tab" key=${k} aria-selected=${k === kind} class=${cx(k === kind && 'is-on')} onClick=${() => { setKind(k); inp.current.focus(); }}>${l}</button>`)}</div></div>
    <div class="sf-both"><div class="sh-find-l cz-scroll" id="sh-find-l" role="listbox" aria-label="結果" ref=${list}>${res.fixed && html`<p class="sf-fixed">也找了「${res.fixed}」</p>`}${groups.map((g) => html`<section key=${g.title}>${g.title && html`<h4>${g.title}${g.clear && html`<button type="button" class="sf-clear" onClick=${() => forgetQueries()}>清掉</button>`}</h4>`}${g.items.map((it) => { n++; const i = n; return html`<${ResultRow} key=${it.key} it=${it} i=${i} on=${i === cur} tools=${term ? tools : null} onHover=${() => cur !== i && setAt(i)} onFire=${(e) => fire(it, e)} />`; })}</section>`)}${none && html`<p class="sh-find-0">${searchSig.value.ready ? '內容裡沒有找到。換個說法，或拿掉一個字試試。' : `第一次用，正在整理你的內容（${searchSig.value.done}/${searchSig.value.total}）`}</p>`}</div>
      <aside class="cz-scroll" aria-label="預覽"><${Preview} it=${flat[cur]} tools=${tools} words=${term ? words : ''} onOpen=${(h) => { rememberQuery(q); close(); if (h) setTimeout(() => go(h), 0); }} /></aside></div>
    ${!isPhone.value && html`<footer class="sh-find-f"><span><${Kbd}>↑↓</${Kbd}>選擇</span><span><${Kbd}>${isMac ? '↵' : 'Enter'}</${Kbd}>打開</span><span><${Kbd}>${isMac ? '⌥↵' : 'Alt+Enter'}</${Kbd}>並排打開</span><span><${Kbd}>></${Kbd}>只找指令</span></footer>`}</div>`;
}
// 找到的字標出來；打簡體也標得到繁體（折過之後長度不同的就照原字比）
export function Mark({ text, q }) { const t = String(text ?? ''), s0 = q?.trim(); if (!s0) return t; const f = foldText(t), same = f.length === t.length, s = same ? foldText(s0) : s0.toLowerCase(), i = (same ? f : t.toLowerCase()).indexOf(s); return i < 0 ? t : html`${t.slice(0, i)}<mark>${t.slice(i, i + s.length)}</mark>${t.slice(i + s.length)}`; }
