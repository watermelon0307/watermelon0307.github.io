// 快捷指令：打一句話，先看會做什麼，按了才執行。用裝置上的規則判斷，不花虹幣；看不懂的才交給芝芝。
import { html, useState, useEffect, useLayoutEffect, useRef, useMemo } from '../core/lib.mjs';
import { store } from '../core/store.mjs';
import { settings } from '../core/settings.mjs';
import { tr } from '../core/lang.mjs';
import { tools, modules, commandList, runTool, isOn } from '../core/registry.mjs';
import { areaOfTool, setRead } from '../core/privacy.mjs';
import { entries } from '../core/entries.mjs';
import { go } from '../core/router.mjs';
import { PlanQuestion, questionHint, previewPlans, Overlap } from './plan-question.mjs';
import { Icon, Btn, Tile, Md, toast, useDebounced, cx, isMac, hasLayer } from '../core/ui.mjs';
import { booting } from './state.mjs';
import { me } from '../core/account.mjs';
import { resolvePlans } from '../ai/rules.mjs';
import { Preview } from '../modules/chat/preview.mjs';
import { useActs } from '../modules/chat/acts.mjs';
import { match, commandPlans } from './palette.mjs';
import { ask } from './ai.mjs';

const VERB = { read: '查看', create: '新增', update: '套用', delete: '刪除', share: '分享', external: '送出' }, EDITS = ['update', 'delete', 'share', 'external'];
const recent = () => settings.peek('cmd.recent', []), secret = (p) => !!areaOfTool(p.tool, modules.get(p.tool.module))?.secret;
// 健康和收支的句子不留在「最近用過」
const keep = (text, plans) => { if (text && !plans.some(secret)) settings.set('cmd.recent', (v = []) => [text, ...v.filter((x) => x !== text)].slice(0, 6)); };
// 預覽要讀到真的內容才算得出來；還缺答案的先不算
async function draw(p) { if (p.ask?.length || p.follow || p.tool.perm === 'read') return p; try { return { ...p, view: await p.tool.preview?.(p.args) }; } catch (e) { return { ...p, bad: e.message }; } }

export function Cmd({ q, set, inp, controls, close, busy, setBusy, cancelDictation, hasPlan }) {
  const [got, setGot] = useState(null), [picks, setPicks] = useState({}), [done, setDone] = useState(null), [at, setAt] = useState(0), list = useRef(), n = useRef(0), acts = useActs(), s = q.trim();
  const plans = (s || got?.act) && got?.text === s ? got.plans : [], hint = questionHint(plans, picks), lacks = !!hint, dead = plans.length > 0 && plans.every((p) => p.bad);
  const owner = me.value.id, loading = booting.value, walletOn = isOn('ledger');
  const mask = settings.get('ledger.veil', false), prior = useRef({ walletOn, mask }), reviewing = useRef(null), saving = useRef(null);
  useLayoutEffect(() => {
    const last = prior.current;
    prior.current = { walletOn, mask };
    if ((mask && !last.mask || !walletOn && last.walletOn) &&
        (reviewing.current || got?.entry || s && got?.text !== s)) close();
  }, [walletOn, mask]);
  useLayoutEffect(() => () => {
    n.current++;
    saving.current?.abort();
    reviewing.current?.abort();
    reviewing.current = null;
  }, [s, owner]);

  const look = async text => {
    if (booting.peek() || inp.current?.value.trim() !== text) return;
    const id = ++n.current;
    try {
      const all = text ? await commandPlans(text) : [];
      if (id !== n.current) return;
      const entry = all[0]?.entry;
      const selected = entry ? [] : all.filter(p => p.score >= 0.55);
      const out = await Promise.all(selected.map(draw));
      if (id !== n.current) return;
      setGot({ text, entry, plans: out, maybe: selected.length || entry ? [] : all.slice(0, 2) });
      setPicks({});
      setAt(0);
    } catch (e) { if (id === n.current) toast(e.message, { tone: 'bad' }); }
  };
  const think = useDebounced(look, 150);
  useEffect(() => {
    if (got?.act && !s) return;
    setDone(null);
    if (s) { if (!loading) think(s); }
    else { n.current++; setGot(null); }
  }, [s, loading]);

  const review = async entry => {
    if (reviewing.current || me.peek().id !== owner) return;
    if (entry.reason) return toast(entry.reason, { tone: 'bad' });
    if (!isOn('ledger')) return toast('請先在應用中心開啟起司錢包。');
    cancelDictation();
    const ctl = reviewing.current = new AbortController();
    try {
      const saved = await entry.review.open(s, { owner, signal: ctl.signal });
      if (saved && !ctl.signal.aborted) close();
    } catch (e) {
      if (!ctl.signal.aborted) toast(e.message, { tone: 'bad' });
    } finally {
      if (reviewing.current === ctl) reviewing.current = null;
    }
  };

  // 按下去才做；好幾件事併成一步，復原一次就全部回去
  const exec = async (l = plans) => {
    if (busy || saving.current || !l.length) return;
    if (l.some((p, i) => (p.ask || []).some(k => picks[i + k.field] === undefined))) return;
    cancelDictation();
    const ctl = saving.current = new AbortController();
    setBusy(true);
    try {
      let last, step;
      // 逐項建立的日程與待辦要能安全重試。只撤回這一句已完成的項目，不併入同時在別處的編輯。
      if (l.length > 1 && l.every(p => p.line === l[0].line && ['create_event','create_task'].includes(p.tool.name))) {
        const { savePlans } = await import('./capture-save.mjs');
        last = await savePlans({ plans: l }, picks, [], { owner, signal: ctl.signal });
        if (last.error) throw last.error;
        step = last.undo;
      } else {
        const all = async () => {
          for (const p of resolvePlans(l, picks)) last = await runTool(p.tool.name, p.args, { source: 'user', signal: ctl.signal });
          return last;
        };
        if (l.length > 1) step = (await store.gather(`快捷指令：${l.length} 項`, all)).undoId;
        else { await all(); step = last.undoId; }
      }
      if (ctl.signal.aborted || me.peek().id !== owner) return;
      keep(s, l); const reads = l.every((p) => p.tool.perm === 'read');
      if (reads) { setDone({ text: last.message || '沒有找到', open: last.open }); inp.current?.select(); } else { close(); toast(l.length > 1 ? `${l.length} 項都好了` : last.message || '好了', { undo: step, icon: 'check-circle' }); if (last.open && l[0].tool.perm === 'create' && l[0].tool.opens) go(last.open); }
    } catch (e) {
      if (!ctl.signal.aborted) setDone({ bad: true, text: e.message });
    } finally {
      if (saving.current === ctl) { saving.current = null; setBusy(false); }
    }
  };
  // 頁面建議的操作：讀的直接給答案，會改內容的先看預覽
  const act = async (a, el) => { if (a.run) { close(); return a.run(el); } if (!a.tool) { close(); return ask(a.say); } const p = await draw({ tool: tools.get(a.tool), args: a.args || {}, score: 1, text: a.label }); setGot({ text: '', act: true, plans: [p] }); setAt(0); if (p.tool.perm === 'read' || p.tool.perm === 'create') exec([p]); };

  const rows = useMemo(() => {
    if (done || got?.act) return []; const out = [], t = s.toLowerCase();
    if (!s) { for (const a of acts?.list || []) out.push({ key: 'a' + a.label, icon: a.icon, title: a.label, group: acts.name, run: (el) => act(a, el) }); for (const x of recent()) out.push({ key: 'r' + x, icon: 'history', title: x, group: '最近用過', run: () => set(x) }); return out; }
    if (got?.text !== s || loading) return out;
    if (got.entry) return [{
      key: 'review', title: '核對收支', icon: 'wallet',
      sub: got.entry.reason || (got.entry.stated ? '先比對合計，確認後入帳' : '確認後入帳，返回可修改'),
      run: () => review(got.entry)
    }];
    const best = (l, f) => l.map((x) => [f(x), x]).filter((x) => x[0] >= 0.7).sort((a, b) => b[0] - a[0]).slice(0, 2).map((x) => x[1]);
    for (const e of best(entries(), (e) => Math.max(match(t, e.name, tr(e.name), e.short, e.en), match(t, e.words) * 0.95))) out.push({ key: 'm' + e.id, icon: e.icon, title: `打開${e.name}`, run: () => { close(); go(e.href); } });
    for (const c of best(commandList(), (c) => Math.max(match(t, c.title, tr(c.title)), match(t, c.keywords) * 0.95))) out.push({ key: 'c' + c.id, icon: c.icon || 'terminal', title: c.title, run: () => { close(); c.run(); } });
    if (!plans.length) out.push({ key: 'ask', icon: 'cat', title: '問芝芝', sub: `「${s}」`, run: () => { close(); ask(s); } });
    // 不太有把握的：列成選項，按了才照那個意思看預覽
    for (const p of got.maybe || []) out.push({ key: 'w' + p.tool.name, icon: p.tool.icon || modules.get(p.tool.module)?.icon || 'magic-wand', title: p.tool.title, sub: p.args.title || '', run: async () => { const x = await draw(p); setGot({ text: s, plans: [x], maybe: [] }); setAt(0); inp.current?.focus(); } });
    if (!plans.length && tools.has('add_inbox')) out.push({ key: 'in', icon: 'tray', title: '放進收件箱', sub: '晚一點再整理', run: () => { close(); runTool('add_inbox', { text: s }, { source: 'user' }).then((r) => toast('放進收件箱了', { undo: r.undoId, icon: 'tray' }), (e) => toast(e.message, { tone: 'bad' })); } });
    return out;
  }, [s, got, done, acts, loading]);
  // 有預覽時，第一個就是「執行」，往下才是其他選項
  const lead = plans.length > 0 && !done ? 1 : 0, total = rows.length + lead, cur = Math.min(at, Math.max(0, total - 1));
  const key = (e) => {
    if (e.isComposing || e.keyCode === 229) return;
    if (e.key === 'Escape') { if (hasLayer()) return; e.preventDefault(); e.stopPropagation(); if (done || got?.act) { setDone(null); setGot(null); } else close(); } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && total) { e.preventDefault(); const i = (cur + (e.key === 'ArrowDown' ? 1 : -1) + total) % total; setAt(i); list.current?.querySelector(`[data-i="${i}"]`)?.scrollIntoView({ block: 'nearest' }); }
    else if (e.key === 'Enter' && e.target === inp.current) { e.preventDefault(); if (s && (loading || got?.text !== s)) look(s); else if (got?.entry) review(got.entry); else if ((isMac ? e.metaKey : e.ctrlKey) && s) { close(); ask(s); } else if (lead && cur === 0) { if (!lacks && !dead) exec(); } else rows[cur - lead]?.run(inp.current); }
  };
  const ways = new Set(plans.map((p) => p.tool.perm)), verb = lacks ? hint : plans.length > 1 ? `執行 ${plans.length} 項` : VERB[plans[0]?.tool.perm] || '執行', kind = ways.has('delete') ? 'danger' : 'primary'; let group = null;
  const shut = !s && !done && acts?.shut, open = plans.length > 0 || rows.length > 0 || done || shut;
  useLayoutEffect(() => {
    hasPlan.value = !!lead;
    controls.current = {
      key, private: !!(got?.entry || plans.some(secret)),
      change: () => { n.current++; if (got?.act) setGot(null); setDone(null); }
    };
  });
  return html`
    ${open && html`<div class="sh-cmd-l cz-scroll" ref=${list}>
      ${done && html`<div class=${cx('sh-cmd-r', done.bad && 'is-bad')} role="status"><${Md} text=${done.text} /><footer>${s && html`<${Btn} size="s" kind="plain" onClick=${() => { close(); ask(s); }}>問芝芝</${Btn}>`}${done.bad && html`<${Btn} size="s" icon="refresh-cw" onClick=${() => { setDone(null); exec(); }}>再試一次</${Btn}>`}${done.open && html`<${Btn} size="s" onClick=${() => { close(); go(done.open); }}>打開</${Btn}>`}</footer></div>`}
      ${lead > 0 && html`<div class=${cx('sh-cmd-p', cur === 0 && 'is-on')} data-i="0">${previewPlans(plans,picks).map((p, i) => html`<${Plan} key=${p.tool.name + i} p=${p} i=${i} picks=${picks} pick=${(k, v) => setPicks((m) => ({ ...m, [k]: v }))} />`)}<footer>${plans.some((p) => EDITS.includes(p.tool.perm)) && html`<small>執行後可以復原</small>`}<span class="sp" />${s && html`<${Btn} size="s" kind="plain" onClick=${() => { close(); ask(s); }}>交給芝芝</${Btn}>`}<${Btn} size="s" kind=${kind} busy=${busy} disabled=${lacks || dead} onClick=${() => exec()}>${verb}</${Btn}></footer></div>`}
      ${shut && html`<div class="sh-cmd-s"><${Icon} n="shield-check" /><span><b>${shut.name}沒有開放給芝芝</b><small>要你同意才會讀，隨時可以收回</small></span><${Btn} size="s" onClick=${() => { setRead(shut, 'ask'); toast('開放了，每段對話會先問你', { icon: 'shield-check' }); }}>允許</${Btn}></div>`}
      ${rows.length > 0 && html`<div role="listbox" aria-label="可以做的事">${rows.map((r, j) => { const i = j + lead, head = r.group && r.group !== group ? r.group : null; group = r.group; return html`${head && html`<h4 key=${'g' + head}>${head}</h4>`}<button type="button" role="option" key=${r.key} data-i=${i} aria-selected=${i === cur} class=${cx(i === cur && 'is-on')} onMouseMove=${() => cur !== i && setAt(i)} onClick=${(e) => r.run(e.currentTarget)}><${Icon} n=${r.icon} /><b>${r.title}</b>${r.sub && html`<small>${r.sub}</small>`}</button>`; })}</div>`}</div>`}
  `;
}
function Plan({ p, i, picks, pick }) {
  const { tool: t, args } = p;
  const brief = t.brief?.(args) || '', name = args.title || (typeof args.text === 'string' && args.text.slice(0, 80)) || '';
  return html`<section><header><${Tile} n=${t.icon || modules.get(t.module)?.icon || 'magic-wand'} tone=${modules.get(t.module)?.tint || 'cheese'} size=${34} /><span><b>${t.title}</b>${(name || brief) && html`<small>${[...new Set([name, ...brief.split('・')])].filter(Boolean).join('・')}</small>`}</span></header>
    <${Overlap} text=${p.overlap}/>
    ${p.bad && html`<p class="is-bad">${p.bad}</p>`}${p.view && html`<${Preview} value=${p.view} />`}
    ${(p.ask || []).map(k => html`<${PlanQuestion} key=${k.field} q=${k} value=${picks[i + k.field]}
      pick=${v => pick(i + k.field, v)} />`)}</section>`;
}
