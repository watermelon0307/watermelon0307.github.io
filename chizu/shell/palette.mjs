// 搜尋列（⌘K）：找內容、開功能、跑指令、算數字、用一句話建立東西、問芝芝。全部在這台裝置上完成。
import { html, useState, useEffect, useLayoutEffect, useRef, useMemo } from '../core/lib.mjs';
import { booting } from './state.mjs';
import { me } from '../core/account.mjs';
import { store } from '../core/store.mjs';
import { settings } from '../core/settings.mjs';
import { tr } from '../core/lang.mjs';
import { moduleList, commandList, isOn, kinds, canSearchLocally, kindInfo, titleOf, iconOf, routeOf, finders, runTool, regSig, quickList } from '../core/registry.mjs';
import { entries } from '../core/entries.mjs';
import { search, searchSig, openSearch } from '../core/search.mjs';
import { go, link, openSplit } from '../core/router.mjs';
import { fmtAgo } from '../core/time.mjs';
import { Icon, IconBtn, Kbd, Spinner } from '../core/ui/base.mjs';
import { sheet, toast, dismissPrivate } from '../core/ui/overlay.mjs';
import { cx, isMac, isPhone, showKey } from '../core/ui/hooks.mjs';
import { ask } from './ai.mjs';

export const keysOf = (c) => { const own = settings.get('keys.custom', {})[c.id]; return own === '' ? [] : own ? [own] : [].concat(c.keys || []); };
// 比對：開頭 > 中間 > 依序出現的字
export function match(q, ...texts) {
  let best = 0; for (const t0 of texts) { const t = String(t0 || '').toLowerCase(); if (!t) continue; if (t === q) return 1; const i = t.indexOf(q); let s = i === 0 ? 0.92 : i > 0 ? 0.74 : 0; if (!s && q.length > 1) { let k = 0; for (const c of t) if (c === q[k]) k++; if (k === q.length) s = 0.34 * (q.length / t.length) + 0.2; } best = Math.max(best, s); } return best;
}
const KINDS = [['', '全部'], ['note', '筆記'], ['task', '待辦'], ['event', '日程'], ['file', '檔案']];
let open = null;
export function openPalette(text = '', { kind = '' } = {}) { if (open) { open.close(); return; } open = sheet(({ close }) => html`<${Palette} close=${close} start=${text} kind0=${kind} />`, { bare: true, cls: 'is-find', title: '搜尋', size: 'l', keepFocus: true }); open.done.then(() => { open = null; }); }

const recentCmds = () => settings.peek('find.recent', []);
const remember = (id) => settings.set('find.recent', (v = []) => [id, ...v.filter((x) => x !== id)].slice(0, 8));

// 搜尋與快捷指令共用收支核對流程。保留原句的幣別、退款與合計，不能直接執行新增工具。
export async function commandPlans(text) {
  const { checkEntry, plan } = await import('../ai/rules.mjs');
  const entry = await checkEntry(text);
  if (entry?.reason || entry?.review) return [{ entry }];
  const plans = await plan(text);
  const target = quickList().find(q => q.review && plans.some(p => q.review.tools.includes(p.tool.name)));
  if (target) {
    const { review } = target;
    if (plans.some(p => !review.tools.includes(p.tool.name))) return [{ entry: { reason: '請把收支和其他事項分開輸入。' } }];
    return [{ entry: { review } }];
  }
  if (plans.some(p => ['create_expense', 'create_expenses'].includes(p.tool.name))) {
    return [{ entry: { reason: '請到起司錢包核對這筆操作。' } }];
  }
  return plans;
}
async function suggestions(text) {
  const plans = await commandPlans(text);
  if (plans[0]?.entry) return plans;
  // 同一句的日程和待辦共用一次核對，不能只留下前兩件或單獨執行依賴日期的後半句。
  if ((plans.length > 1 || plans[0]?.ask?.length) && plans[0].score >= 0.55 &&
      plans.every(p => p.line === plans[0].line && ['create_task','create_event'].includes(p.tool.name))) {
    return [{ schedule:plans }];
  }
  return plans.filter(p => p.score >= 0.55 && p.tool.perm !== 'read').slice(0, 2);
}

const EMPTY = [];
function useMatches(q, kind, enabled) {
  const [version, refresh] = useState(0), [state, setState] = useState(null);
  const disabled = settings.get('modules.off');
  const request = useMemo(() => ({ text: q.trim(), kind }), [q, kind, version, regSig.value, disabled]);
  useEffect(() => store.on(() => refresh(v => v + 1)), []);
  useEffect(() => {
    if (!enabled) { setState(null); return; }
    const { text } = request, ctl = new AbortController();
    const update = patch => {
      if (!ctl.signal.aborted) setState(s => ({ ...(s?.request === request ? s : { request }), ...patch }));
    };
    const timer = setTimeout(async () => {
      const jobs = [search(text, { kinds: kind ? [kind] : undefined, limit: 24 }).then(hits => update({ hits }))];
      if (!kind) {
        jobs.push(suggestions(text).then(plans => update({ plans })));
        const more = [...finders.values()].filter(f => !f.module || isOn(f.module));
        jobs.push(Promise.all(more.map(async f => {
          try { return { f, r: (await f.run(text, { signal: ctl.signal }) || []).slice(0, 5) }; }
          catch { return null; }
        })).then(items => update({ extra: items.filter(x => x?.r.length) })));
      }
      await Promise.allSettled(jobs);
      update({ ready: true });
    }, 110);
    return () => { clearTimeout(timer); ctl.abort(); };
  }, [request, enabled]);
  // 輸入或身分改變時，同一幀就撤下舊操作與摘要，不等下一次查詢結束。
  const current = state?.request === request ? state : null;
  return {
    hits: current?.hits || EMPTY, extra: current?.extra || EMPTY, plans: current?.plans || EMPTY,
    busy: enabled && !current?.ready, request
  };
}

function Palette({ close, start, kind0 }) {
  const [q, setQ] = useState(start), [kind, setKind] = useState(kind0), [at, setAt] = useState(0);
  const inp = useRef(), list = useRef(), reviewing = useRef(null), confirmPlan = useRef(null), enter = useRef(null);
  const s = q.trim().toLowerCase(), onlyCmd = s.startsWith('>'), term = onlyCmd ? s.slice(1).trim() : s;
  const owner = me.value.id, openedBy = useRef(owner), walletOn = isOn('ledger');
  useLayoutEffect(() => { if (!walletOn) reviewing.current?.abort(); }, [walletOn]);
  useLayoutEffect(() => { if (openedBy.current !== owner) close(); }, [owner]);
  const loading = booting.value, active = !!term && !onlyCmd;
  const { hits, extra, plans, busy: finding, request } = useMatches(q, kind, active && !loading);
  const busy = finding || (active && loading);
  const masked = settings.get('ledger.veil', false), lastMask = useRef(masked);
  useLayoutEffect(() => {
    const conceal = masked && !lastMask.current;
    lastMask.current = masked;
    if (conceal && (reviewing.current || plans[0]?.entry || (busy && !kind))) {
      // 關閉明細後，底下的搜尋詞也不能再露出原金額。
      reviewing.current?.abort();
      enter.current = null;
      dismissPrivate();
    }
  }, [masked, plans, busy, kind]);
  useEffect(() => { const t = setTimeout(() => { inp.current?.focus(); inp.current?.select(); }, 60); return () => clearTimeout(t); }, []);
  useEffect(() => { if (!loading) openSearch().catch(() => {}); }, [loading]);
  useEffect(() => { setAt(0); }, [q, kind]);
  useLayoutEffect(() => () => {
    reviewing.current?.abort();
    reviewing.current = null;
    confirmPlan.current?.abort();
    confirmPlan.current = null;
    enter.current = null;
  }, [q, kind, owner]);

  const schedule = async items => {
    if (confirmPlan.current || reviewing.current || me.peek().id !== owner) return;
    const ctl = confirmPlan.current = new AbortController();
    try {
      const { reviewSchedule } = await import('./schedule-review.mjs');
      const saved = await reviewSchedule({ items, active:{ owner, signal:ctl.signal } });
      if (!saved || ctl.signal.aborted || me.peek().id !== owner) return;
      close();
      toast(saved.message, { undo:saved.undo, icon:'check-circle' });
    } catch (error) {
      if (!ctl.signal.aborted) toast(error.message, { tone:'bad' });
    } finally {
      if (confirmPlan.current === ctl) confirmPlan.current = null;
    }
  };
  const review = async entry => {
    if (reviewing.current || me.peek().id !== owner) return;
    if (entry.reason) return toast(entry.reason, { tone: 'bad' });
    if (!isOn('ledger')) return toast('請先在應用中心開啟起司錢包。');
    const ctl = reviewing.current = new AbortController();
    try {
      const saved = await entry.review.open(q.trim(), { owner, signal: ctl.signal });
      if (saved && !ctl.signal.aborted) close();
    } catch (error) {
      if (!ctl.signal.aborted) toast(error.message, { tone: 'bad' });
    } finally {
      if (reviewing.current === ctl) reviewing.current = null;
    }
  };
  // 連打後馬上按 Enter，只允許自動開啟核對，不送出資料或執行其他建議。
  useEffect(() => {
    if (busy || !enter.current) return;
    const waiting = enter.current;
    enter.current = null;
    if (waiting.text !== q) return;
    if (plans[0]?.entry) review(plans[0].entry);
    else if (!waiting.shortcut && plans[0]?.schedule) schedule(plans[0].schedule);
  }, [busy, plans, q]);

  const groups = useMemo(() => {
    const out = [], act = (title, items) => { if (items.length) out.push({ title, items }); };
    const mods = [...entries(), ...moduleList().filter((m) => !isOn(m.id)).map((m) => ({ ...m, href: link(m.id), desc: '目前收起來了' }))], cmds = commandList();
    const cmdItem = (c) => ({ key: 'c' + c.id, icon: c.icon || 'terminal-window', title: c.title, keys: keysOf(c)[0], sub: c.sub, run: () => { remember('c' + c.id); c.run(); } });
    const modItem = (m) => ({ key: 'm' + m.id, icon: m.icon, title: m.name, sub: m.desc, hash: m.href, run: () => { remember('m' + m.id); go(m.href); } });
    const objItem = (o, snippet) => ({ key: o.id, icon: iconOf(o), title: titleOf(o), sub: snippet || kindInfo(o.kind).sub?.(o) || `${kindInfo(o.kind).name}・${fmtAgo(o.updatedAt)}`, hash: routeOf(o), run: () => go(routeOf(o) || '#/apps') });
    if (!term) {
      if (onlyCmd) { act('指令', cmds.map(cmdItem)); return out; }
      if (!kind) { const rec = recentCmds().map((k) => (k[0] === 'c' ? cmds.find((c) => c.id === k.slice(1)) : mods.find((m) => m.id === k.slice(1)))).filter(Boolean).slice(0, 5); act('最近用過', rec.map((x) => (x.run ? cmdItem(x) : modItem(x)))); }
      act('最近改過', store.everything().filter((o) => canSearchLocally(o) && (kind ? o.kind === kind : o.kind !== 'chat' && routeOf(o))).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)).slice(0, kind ? 30 : 8).map((o) => objItem(o)));
      if (!kind) act('可以試試', cmds.filter((c) => c.tip).slice(0, 6).map(cmdItem)); return out;
    }
    if (plans[0]?.entry) {
      const entry = plans[0].entry;
      act('起司錢包', [{ key: 'ledger-review', icon: 'wallet', tone: 'cheese', title: '核對收支',
        sub: entry.reason || (entry.stated ? '先比對合計，確認後入帳' : '確認後入帳，返回可修改'), entry }]);
    } else if (plans[0]?.schedule) {
      const group = plans[0].schedule;
      act('照這句話做', [{ key:'schedule-review', icon:'calendar-plus', tone:'cheese', schedule:group,
        title:group.length > 1 ? '預覽 ' + group.length + ' 項安排' : group[0].tool.title,
        sub:(group.length === 1 ? '先核對 · ' : '') + group.slice(0,3).map(p => p.args.title || '未命名').join('、') + (group.length > 3 ? '…' : '') }]);
    } else if (!onlyCmd && plans.length) act('照這句話做', plans.map((p, i) => ({ key: 'p' + i, icon: 'magic-wand', tone: 'cheese', title: p.tool.title, sub: p.tool.brief?.(p.args) || p.text, run: async () => { if (p.ask?.length || p.follow) return ask(q.trim()); try { const r = await runTool(p.tool.name, p.args, { source: 'user' }); toast(r.message || '好了', { undo: r.undoId }); if (r.open) go(r.open); } catch (e) { toast(e.message, { tone: 'bad' }); } } })));
    const pick = (l, f, n) => l.map((x) => [f(x), x]).filter((x) => x[0] > 0.3).sort((a, b) => b[0] - a[0]).slice(0, n).map((x) => x[1]);
    const m1 = kind ? [] : pick(onlyCmd ? [] : mods, (m) => Math.max(match(term, m.name, tr(m.name), m.short, m.en, m.id), match(term, m.words, m.keywords, m.desc) * 0.6), 5), c1 = kind ? [] : pick(cmds, (c) => Math.max(match(term, c.title, tr(c.title)), match(term, c.keywords) * 0.8), onlyCmd ? 40 : 5);
    act('功能', m1.map(modItem)); extra.forEach(({ f, r }) => act(f.title, r.map((x, i) => ({ key: f.id + i, ...x })))); act('指令', c1.map(cmdItem));
    act('內容', hits.map((h) => objItem(h.object, h.hits?.find((x) => x.field !== 'title')?.snippet)));
    if (!onlyCmd && !kind && !plans[0]?.entry && !busy) act('', [{ key: 'ask', icon: 'cat', tone: 'cheese', title: '問芝芝', sub: `「${q.trim()}」`, keys: 'mod+enter', run: () => ask(q.trim()) }]);
    return out;
  }, [q, kind, hits, extra, plans, busy, request]);
  const flat = groups.flatMap((g) => g.items), cur = Math.min(at, Math.max(0, flat.length - 1));
  const fire = (it, e) => { if (!it) return; enter.current = null; if (it.entry) return review(it.entry); if (it.schedule) return schedule(it.schedule); close(); if (e?.altKey && it.hash) return openSplit(it.hash); setTimeout(() => it.run(), 0); };
  const key = (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    enter.current = null;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const n = (cur + (e.key === 'ArrowDown' ? 1 : -1) + flat.length) % Math.max(1, flat.length);
      setAt(n);
      list.current?.querySelectorAll('[role=option]')[n]?.scrollIntoView({ block: 'nearest' });
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const shortcut = (isMac ? e.metaKey : e.ctrlKey) && q.trim();
      if (busy && !kind && (shortcut || cur === 0)) {
        enter.current = { text:q, shortcut:!!shortcut };
      } else if (shortcut) {
        // 快捷鍵和畫面上的選項一致，收支不能繞過核對直接送往聊天。
        if (plans[0]?.entry) review(plans[0].entry);
        else if (flat.some(it => it.key === 'ask')) { close(); ask(q.trim()); }
      } else fire(flat[cur], e);
    } else if (e.key === 'Tab' && !q) {
      e.preventDefault();
      e.stopPropagation();
      setKind(KINDS[(KINDS.findIndex(k => k[0] === kind) + 1) % KINDS.length][0]);
    }
  };
  let n = -1;
  return html`<div class="sh-find-p" onKeyDown=${key}><div class="sh-find-in"><${Icon} n="magnifying-glass" /><input ref=${inp} value=${q} onInput=${(e) => setQ(e.target.value)} placeholder="搜尋任何內容，或直接說要做什麼" aria-label="搜尋" role="combobox" aria-expanded="true" aria-controls="sh-find-l" aria-activedescendant=${flat[cur] ? 'sf-' + cur : undefined} autocomplete="off" autocapitalize="off" spellcheck=${false} enterkeyhint="go" />${busy && html`<${Spinner} size=${16} />`}${q && html`<${IconBtn} n="x" label="清除" size="s" onClick=${() => { setQ(''); inp.current.focus(); }} />`}</div>
    <div class="sh-find-k" role="tablist">${KINDS.filter(([k]) => !k || kinds.has(k)).map(([k, l]) => html`<button type="button" role="tab" key=${k} aria-selected=${k === kind} class=${cx(k === kind && 'is-on')} onClick=${() => { setKind(k); inp.current.focus(); }}>${l}</button>`)}</div>
    <div class="sh-find-l cz-scroll" id="sh-find-l" role="listbox" ref=${list}>${groups.map((g) => html`<section key=${g.title}>${g.title && html`<h4>${g.title}</h4>`}${g.items.map((it) => { n++; const i = n; return html`<button type="button" role="option" id=${'sf-' + i} key=${it.key} aria-selected=${i === cur} class=${cx(i === cur && 'is-on', it.entry && 'sf-wallet')} onMouseMove=${() => cur !== i && setAt(i)} onClick=${(e) => fire(it, e)}><span class=${cx('sf-ic', it.tone && 't-' + it.tone)}>${it.entry ? html`<img alt="" src=${new URL('../icons/money.svg', import.meta.url).href} />` : html`<${Icon} n=${it.icon} />`}</span><span class="sf-tx"><b><${Mark} text=${it.title} q=${term} /></b>${it.sub && html`<small><${Mark} text=${it.sub} q=${term} /></small>`}</span>${it.entry && html`<${Icon} n="caret-right" />`}${it.keys && !isPhone.value && html`<${Kbd}>${showKey(it.keys)}</${Kbd}>`}</button>`; })}</section>`)}${term && !busy && !hits.length && !plans.length && !extra.length && !onlyCmd && html`<p class="sh-find-0">${searchSig.value.ready ? '內容裡沒有找到。可以換個說法，或直接問芝芝。' : `正在整理搜尋索引（${searchSig.value.done}/${searchSig.value.total}）`}</p>`}</div>
    ${!isPhone.value && html`<footer class="sh-find-f"><span><${Kbd}>↑↓</${Kbd}>選擇</span><span><${Kbd}>${isMac ? '↵' : 'Enter'}</${Kbd}>打開</span><span><${Kbd}>${isMac ? '⌥↵' : 'Alt+Enter'}</${Kbd}>並排打開</span><span><${Kbd}>></${Kbd}>只找指令</span></footer>`}</div>`;
}
export function Mark({ text, q }) { const t = String(text ?? ''), s = q?.trim().toLowerCase(); if (!s) return t; const i = t.toLowerCase().indexOf(s); return i < 0 ? t : html`${t.slice(0, i)}<mark>${t.slice(i, i + s.length)}</mark>${t.slice(i + s.length)}`; }
