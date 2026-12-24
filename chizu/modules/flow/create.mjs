// UI-003 AI 自動化生成器：說一句話 → 芝芝排好 → 看得懂、改得動 → 存成草稿／啟用／進編輯器。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Btn, IconBtn, Icon, Area, Input, Note, Options, TimeField, Spinner, popover, prompt, toast, useTalk, isPhone, reduced, cx } from '../../core/ui.mjs';
import { MODES, normalize, followSteps } from '../../flow/index.mjs';
import { generateFlow, answerFlow, editFlow, modelReady } from '../../flow/generate.mjs';
import { usePlace } from '../../ai/context.mjs';
import { ChizuFace } from '../../mascot/index.mjs';
import { Mini } from './mini.mjs';
import { newBlank } from './first.mjs';
import { triggerText } from './parts.mjs';
import { Steps, Perms, Cost, Mode, Gaps, useGaps, keep, firstRun, manual } from './sketch.mjs';

export const IDEAS = ['每天早上生成晨間簡報', '每天晚上備份所有筆記', '匯入影片後自動生成逐字稿', '每週整理專案開發報告'];
const EDITS = [['改時間', '改成八點'], ['加上天氣', '加上天氣'], ['先給我看', '先給我看再存'], ['不要通知', '不要通知我'], ['失敗重試', '失敗的話重試三次']];
// 排到一半去連應用、看別頁再回來，內容還在；存起來或重新開始才清掉
const memo = { text: '', mode: null, out: null };
// 沒在設定裡挑過預設就是「看步驟決定」（空字串），和設定頁、空白流程同一個意思（flow/mode.mjs 的 startMode）
const defaultMode = () => settings.get('flow.defaults', {})?.executionMode || '';
const BY_STEPS = { v: '', label: '看步驟決定', icon: 'route', sub: '看這條會做什麼，再決定要不要先問你' };
// 跟著步驟走的：照現在的步驟決定執行方式，畫面上看到的就是存起來的
const byMode = (flow) => (flow.modeSet === false ? followSteps(flow) : flow);

// ---------- 說一句話 ----------
function Ask({ text, set, mode, setMode, start, busy, note }) {
  const pane = usePane(), talk = useTalk({ value: text, set, who: 'flow', sep: '，' }), on = talk.on, cols = pane.size === 'narrow' ? 2 : pane.size === 'mid' ? 3 : 5, go = async () => start(await talk.done());
  return html`<form class="fm-ask" onSubmit=${(e) => { e.preventDefault(); go(); }}>
    <div class=${cx('fs-say', on && 'is-hearing')}><${Area} rows=${3} max=${260} value=${text} onInput=${set} onEnter=${go} auto=${!isPhone.peek()} aria-label="想讓什麼自動完成" placeholder="例如：每天早上七點幫我整理今天的行程、天氣和待辦。如果有快到期的任務，就放在最上面。" />
      <footer>${talk.can && html`<${Btn} kind=${on ? 'soft' : 'plain'} icon=${on ? 'square' : 'mic'} onClick=${talk.toggle}>${on ? '說完了' : '用說的'}</${Btn}>`}<span class="sp" /><${Btn} kind="primary" type="submit" icon="sparkles" busy=${busy} disabled=${!text.trim()}>生成工作流</${Btn}></footer></div>
    ${note}
    <section><h2>試試這些靈感</h2><div class="fs-ideas">${IDEAS.map((t) => html`<button type="button" key=${t} onClick=${() => { set(t); start(t); }}>${t}<${Icon} n="arrow-right" /></button>`)}</div></section>
    <section><h2>執行方式</h2><${Options} label="執行方式" cols=${cols} value=${mode} onChange=${setMode} options=${[BY_STEPS, ...MODES.map((m) => ({ v: m.id, label: m.name.replace('手動觸發', '手動'), icon: m.icon, sub: m.desc }))]} /></section>
    <p class="fm-else">想自己來？<button type="button" class="cz-link" onClick=${() => newBlank(pane)}>從空白開始</button>，或到<button type="button" class="cz-link" onClick=${() => pane.go('#/flow/market')}>模板市場</button>挑一個現成的。</p></form>`;
}
const Lost = ({ said, pane }) => html`<${Note} tone="warn"><b>還看不出「${said}」要做什麼。</b><p>說的時候帶上三件事會比較準：什麼時候、要做什麼、結果放哪裡。像「每週五下午五點，把這週做完的待辦寫成週報，存成筆記」。</p><footer><${Btn} size="s" onClick=${() => newBlank(pane)}>自己從空白開始</${Btn}></footer></${Note}>`;

// ---------- 芝芝要問的 ----------
function Own({ q, value, answer }) {
  const [v, set] = useState(q.options.some((o) => String(o.value) === String(value)) ? '' : value || ''), [busy, setBusy] = useState(false), done = () => v.trim() && answer(v.trim());
  const here = () => { if (!navigator.geolocation) return toast('這個瀏覽器沒有定位功能', { tone: 'warn' }); setBusy(true); navigator.geolocation.getCurrentPosition((p) => { setBusy(false); answer(`${p.coords.latitude.toFixed(5)},${p.coords.longitude.toFixed(5)}`); }, () => { setBusy(false); toast('沒有拿到位置。請允許瀏覽器使用定位再試一次。', { tone: 'bad' }); }, { timeout: 12000 }); };
  if (q.input === 'time') return html`<${TimeField} value=${v || null} placeholder="其他時間" label="其他時間" clear=${false} onChange=${(t) => { if (t) { set(t); answer(t); } }} />`;
  if (q.input === 'spot') return html`<${Btn} size="s" icon="map-pin" busy=${busy} onClick=${here}>用現在的位置</${Btn}>`;
  const type = { email: 'email', url: 'url' }[q.input] || 'text', hint = { email: 'name@example.com', url: 'https://…', place: '其他地方' }[q.input] || (q.options.length ? '其他' : q.hint || '');
  return html`<${Input} type=${type} value=${v} placeholder=${hint} aria-label=${q.text} onInput=${set} onEnter=${done} onChange=${done} end=${v.trim() && v !== value && html`<${IconBtn} n="check" size="s" label="確定" onClick=${done} />`} />`;
}
/** 不急著回答：先照建議的排好了，選別的就馬上改 */
function Questions({ asked, answers, answer }) {
  if (!asked.length) return null; const now = (q) => answers[q.id] ?? q.options.find((o) => o.best)?.value;
  return html`<section class="fm-q" aria-label="芝芝想問你"><h2>${asked.length > 1 ? '有兩件事想問你' : '有件事想問你'}</h2>${asked.map((q) => html`<div key=${q.id} role="group" aria-label=${q.text}><p>${q.text}</p>
    <div class="fm-chips">${q.options.map((o) => html`<button type="button" key=${o.value} aria-pressed=${String(now(q)) === String(o.value)} class=${cx(String(now(q)) === String(o.value) && 'is-on')} onClick=${() => answer(q, o.value)}>${o.label}</button>`)}${q.input && html`<${Own} q=${q} value=${answers[q.id]} answer=${(v) => answer(q, v)} />`}</div>${q.hint && q.options.length > 0 && html`<small>${q.hint}</small>`}</div>`)}</section>`;
}

// ---------- 用一句話改 ----------
function Refine({ change, busy, log, undo, flow }) {
  const [text, set] = useState(''), send = async (t) => { const s = t.trim(); if (!s) return; if (await change(s)) set(''); };
  const has = (t) => flow.nodes.some((n) => n.type === t), tips = EDITS.filter(([, s]) => !(s === '加上天氣' && has('weather.forecast')) && !(/先給我看/.test(s) && has('user.approval')) && !(/通知我/.test(s) && !has('notification.send')) && !(/八點/.test(s) && !flow.trigger.time));
  return html`<section class="fm-refine"><h2>想改哪裡，直接說</h2><form onSubmit=${(e) => { e.preventDefault(); send(text); }}><${Input} value=${text} onInput=${set} placeholder="例如：改成八點、存到「日記」資料夾" aria-label="用一句話改這條流程" enterkeyhint="send" end=${html`<${IconBtn} n="arrow-up" size="s" label="送出" type="submit" disabled=${!text.trim() || busy} onClick=${() => send(text)} />`} /></form>
    <div class="fm-chips">${tips.slice(0, 5).map(([l, s]) => html`<button type="button" key=${s} disabled=${busy} onClick=${() => (l === '改時間' ? set('改成') : send(s))}>${l}</button>`)}</div>
    ${log.length > 0 && html`<ul class="fm-log" aria-live="polite">${log.slice(-3).map((x) => html`<li key=${x.id} class=${cx(!x.changes.length && 'is-none')}><${Icon} n=${x.changes.length ? 'check' : 'circle-help'} /><span>${x.changes.join('、')}${x.notes.length > 0 && html`<small>${x.notes.join(' ')}</small>`}</span></li>`)}</ul>${log.some((x) => x.before) && html`<${Btn} size="s" kind="plain" icon="undo-2" onClick=${undo}>復原上一個修改</${Btn}>`}`}</section>`;
}

// ---------- 排好之後 ----------
const ByWhy = ({ by, pane, close }) => html`<div class="fs-why"><b>${by === 'ai' ? '這是模型排的' : '這是內建規則排的'}</b><p>${by === 'ai' ? '芝芝把你的話和做得到的步驟交給你設定的模型，排好之後再檢查一次：沒有的步驟、你沒有要求的對外動作都拿掉了。' : '不必連網，也不花錢。常見的說法都認得，太特別的要求可能會漏掉，啟用前看一下步驟。'}</p>${by !== 'ai' && !modelReady() && html`<${Btn} size="s" onClick=${() => { close(); pane.go('#/flow/models'); }}>設定模型</${Btn}>`}</div>`;
const By = ({ by }) => { const pane = usePane(); return html`<button type="button" class=${cx('fm-by', by === 'ai' && 't-ai')} onClick=${(e) => popover(e.currentTarget, ({ close }) => html`<${ByWhy} by=${by} pane=${pane} close=${close} />`)}><${Icon} n=${by === 'ai' ? 'sparkles' : 'list-checks'} />${by === 'ai' ? '模型排的' : '內建規則排的'}</button>`; };
function Plan({ flow, by, busy }) {
  return html`<section class="fm-plan"><header><h2>${busy ? '芝芝正在安排' : '芝芝打算怎麼做'}</h2>${busy ? html`<${Spinner} size=${16} />` : html`<${By} by=${by} />`}</header><${Steps} flow=${flow} fresh=${busy} /></section>`;
}
const Block = ({ title, children, tone }) => html`<section class=${cx('fm-block', tone && 'is-' + tone)}><h2>${title}</h2>${children}</section>`;

export default function Create({ route }) {
  const pane = usePane(), given = String(route.query?.text || '').trim(), fits = memo.out && (!given || memo.out.said === given || memo.text === given);
  const [text, setText] = useState(fits ? memo.text : given), [mode, setModeRaw] = useState(memo.mode ?? defaultMode()), [out, setOutRaw] = useState(fits ? memo.out : null), [grow, setGrow] = useState(null), [error, setError] = useState(null), [busy, setBusy] = useState(false), stop = useRef(null), alive = useRef(true), top = useRef(null);
  const setOut = (v) => setOutRaw((o) => (memo.out = typeof v === 'function' ? v(o) : v)), setMode = (m) => { memo.mode = m; setModeRaw(m); }; memo.text = text;
  usePlace({ title: out ? `正在建立「${out.flow.title}」` : '建立自動化', ids: [] });

  const start = async (said) => {
    const t = said.trim(); if (!t || busy) return; stop.current?.abort(); const ctl = (stop.current = new AbortController()); setBusy(true); setError(null); setOut(null); setGrow(null);
    try {
      const r = await generateFlow(t, { mode: mode || undefined, signal: ctl.signal, pace: reduced.peek() ? 0 : 190, onStep: (f) => alive.current && setGrow(f) }); if (!alive.current) return;
      // 選「看步驟決定」、句子裡也沒有自己說怎麼執行：記成沒有人挑過，之後換了步驟會跟著重新決定
      if (!mode && !r.modeSaid) r.flow = byMode({ ...r.flow, modeSet: false });
      if (r.known) { setOut({ ...r, said: t, answers: {}, asked: r.questions, log: [], past: [], edits: [] }); if (top.current) top.current.scrollTop = 0; } else setError({ said: t });
    } catch (e) { if (e?.name !== 'AbortError' && alive.current) { console.error(e); setError({ message: e instanceof TypeError || e instanceof ReferenceError ? '出了點問題，這次沒有排好。再按一次「生成工作流」試試。' : e.message }); } }
    if (alive.current) { setBusy(false); setGrow(null); }
  };
  useEffect(() => { alive.current = true; if (given && !fits) start(given); return () => { alive.current = false; stop.current?.abort(); }; }, []);
  // 在這一頁又從別處帶著新的一句話過來（首頁、芝芝的對話）
  const first = useRef(true); useEffect(() => { if (first.current) { first.current = false; return; } if (given && given !== out?.said) { setText(given); start(given); } }, [given]);

  const push = (o, flow, more) => ({ ...o, flow, past: [...o.past.slice(-19), { flow: o.flow, edits: o.edits, log: o.log }], ...more });
  // 回答問題會重新排一次，之後把使用者改過的再套回去，不會白改
  const answer = async (q, value) => {
    const answers = { ...out.answers, [q.id]: value }; setBusy(true);
    try {
      const r = await answerFlow(out, out.said, answers, { before: out.answers, mode: out.flow.executionMode }); let flow = r.flow; for (const t of out.edits) flow = (await editFlow(flow, t, { ai: false })).flow;
      if (out.named) flow = { ...flow, title: out.flow.title }; flow = byMode({ ...flow, executionMode: out.flow.executionMode, ...(out.flow.modeSet === undefined ? {} : { modeSet: out.flow.modeSet }) });
      if (alive.current) setOut((o) => ({ ...o, flow, notes: r.notes, answers, asked: [...o.asked, ...r.questions.filter((x) => !o.asked.some((y) => y.id === x.id))] }));
    } catch (e) { toast(e.message, { tone: 'bad' }); }
    if (alive.current) setBusy(false);
  };
  const change = async (said) => {
    setBusy(true); let ok = false;
    try {
      const r = await editFlow(out.flow, said); ok = r.changes.length > 0; const line = { id: Date.now(), changes: r.changes, notes: r.notes, before: ok };
      // 跟著步驟走的流程改了之後重新看一次；這句話自己把執行方式改成步驟不會選的那一種（「先給我看」「不用問我」），就是使用者挑的
      if (ok && r.flow.modeSet === false) { const mine = r.flow.executionMode !== out.flow.executionMode && followSteps(r.flow).executionMode !== r.flow.executionMode; r.flow = mine ? { ...r.flow, modeSet: true } : followSteps(r.flow); }
      if (alive.current) setOut((o) => (ok ? push(o, r.flow, { edits: [...o.edits, said], log: [...o.log, line] }) : { ...o, log: [...o.log.filter((x) => x.before), line] }));
    } catch (e) { toast(e.message, { tone: 'bad' }); }
    if (alive.current) setBusy(false); return ok;
  };
  const undo = () => setOut((o) => { const p = o.past.at(-1); return p ? { ...o, ...p, past: o.past.slice(0, -1) } : o; });
  const put = (flow) => setOut((o) => ({ ...o, flow })), rename = async () => { const n = await prompt({ title: '這條流程叫什麼', value: out.flow.title }); if (n?.trim()) setOut((o) => ({ ...o, flow: { ...o.flow, title: n.trim().slice(0, 60) }, named: true })); };
  const again = () => { stop.current?.abort(); setOut(null); setGrow(null); setError(null); setBusy(false); }, save = async (then) => { const f = await keep(normalize(out.flow), pane, then); if (f) { memo.out = null; memo.text = ''; memo.mode = null; } };

  if (busy && !out) return html`<${Making} flow=${grow} said=${text} stop=${again} pane=${pane} />`;
  if (!out) return html`<${Page} class="fm fm-new" title="想讓什麼自動完成？" sub="描述你的需求，芝芝會協助設計工作流。" back=${() => pane.go('#/flow')} scrollRef=${top}>
    <${Ask} text=${text} set=${setText} mode=${mode} setMode=${setMode} start=${start} busy=${busy} note=${error && (error.said ? html`<${Lost} said=${error.said} pane=${pane} />` : html`<${Note} tone="bad">${error.message}</${Note}>`)} /></${Page}>`;
  return html`<${Done} out=${out} busy=${busy} pane=${pane} top=${top} answer=${answer} change=${change} undo=${undo} put=${put} rename=${rename} again=${again} save=${save} setMode=${(m) => { setMode(m); put(m ? { ...out.flow, executionMode: m, modeSet: true } : byMode({ ...out.flow, modeSet: false })); }} />`;
}

// 正在排：節點一個一個長出來。版面和排好之後一樣，長完不會跳位
function Making({ flow, said, stop, pane }) {
  const n = flow?.nodes.length || 0, small = pane.size === 'narrow', stack = pane.size !== 'wide', head = small ? html`<${IconBtn} n="square" label="停止" onClick=${stop} />` : html`<${Btn} size="s" kind="plain" icon="square" onClick=${stop}>停止</${Btn}>`;
  const chart = html`<div class=${cx('fm-stage', stack && 'is-thumb')} aria-live="polite">${n ? html`<${Mini} flow=${flow} reveal height=${small ? 132 : stack ? 190 : undefined} />` : html`<div class="fm-wait"><${ChizuFace} size=${64} mood="think" animated /><p>在想要用哪些步驟</p></div>`}</div>`, plan = n > 0 && html`<${Plan} flow=${flow} busy />`;
  return html`<${Page} class="fm fm-done" title="芝芝正在安排" sub="排好之後可以再改" back=${stop} actions=${head}><blockquote class="fm-said">${said}</blockquote>${stack ? html`<div class="fm-stack">${chart}${plan}</div>` : html`<div class="fm-cols"><div>${chart}</div><div>${plan}</div></div>`}</${Page}>`;
}

// 有些缺的設定就是正在問的那一題，不重複出現在「還差」裡
const COVERS = { place: (f) => f.type === 'place', repo: (f) => f.id === 'repo', url: (f) => f.id === 'url', project: (f) => f.type === 'project', collection: (f) => f.type === 'collection', mail: (f) => f.id === 'to', backup: (f) => f.id === 'target', mailbox: (f) => f.type === 'connection', spot: (f) => ['lat', 'lng', 'place'].includes(f.id) };
function Done({ out, busy, pane, top, answer, change, undo, put, rename, again, save, setMode }) {
  const { flow } = out, gaps = useGaps(flow), small = pane.size === 'narrow', stack = pane.size !== 'wide', next = firstRun(flow), missing = useRef(null), hand = manual(flow) || flow.executionMode === 'manual';
  const asking = out.asked.filter((q) => out.answers[q.id] === undefined && !q.options.some((o) => o.best)), rest = gaps.list.filter((g) => !out.asked.some((q) => g.field && COVERS[q.id]?.(g.field))), more = rest.filter((g) => !g.done).length;
  const go = (then) => { if (gaps.left && then && then !== 'edit') { missing.current?.scrollIntoView({ block: 'center', behavior: reduced.peek() ? 'auto' : 'smooth' }); toast(asking.length && !more ? '先回答上面的問題，就能啟用' : `還差 ${gaps.left} 項，填好就能啟用`, { tone: 'warn' }); return; } save(then); };
  const chart = html`<div class=${cx('fm-stage', stack && 'is-thumb')}><${Mini} flow=${flow} reveal height=${small ? 132 : stack ? 190 : undefined} /></div>`, refine = html`<${Refine} flow=${flow} change=${change} busy=${busy} log=${out.log} undo=${undo} />`;
  const need = (out.asked.length > 0 || rest.length > 0) && html`<div ref=${missing} class="fm-need"><${Questions} asked=${out.asked} answers=${out.answers} answer=${answer} />${rest.length > 0 && html`<${Block} title=${more ? `還差 ${more} 項` : '都填好了'} tone="gap"><${Gaps} flow=${flow} list=${rest} onChange=${put} /></${Block}>`}</div>`;
  const told = gaps.left ? out.notes : out.notes.filter((t) => !/^還沒連上/.test(t)), notes = told.length > 0 && html`<ul class="fm-notes">${told.map((t) => html`<li key=${t}><${Icon} n="info" />${t}</li>`)}</ul>`;
  const side = html`${need}<${Plan} flow=${flow} by=${out.by} />${notes}${stack && refine}<${Block} title="執行方式"><${Mode} value=${flow.executionMode} suggest=${out.suggest} onChange=${setMode} steps=${flow} /></${Block}><${Block} title="會請你允許"><${Perms} flow=${flow} /></${Block}><${Block} title="大約花費"><${Cost} flow=${flow} /></${Block}>`;
  return html`<${Page} class="fm fm-done" scrollRef=${top} title=${html`<h1 title=${flow.title}><span>${flow.title}</span><${IconBtn} n="pencil" size="s" label="改名" onClick=${rename} /></h1>`} sub=${hand ? '需要的時候按一下' : `${triggerText(flow)}${next ? `，第一次 ${next}` : ''}`} back=${again} actions=${small ? html`<${IconBtn} n="rotate-cw" label="換個說法" onClick=${again} />` : html`<${Btn} size="s" kind="plain" icon="rotate-cw" onClick=${again}>換個說法</${Btn}>`}
    foot=${html`<div class="fm-foot"><${Btn} kind="plain" icon="workflow" onClick=${() => go('edit')}>${small ? '編輯器' : '進編輯器'}</${Btn}><span class="sp" /><${Btn} onClick=${() => go('')}>存成草稿</${Btn}><${Btn} kind="primary" icon=${hand ? 'play' : 'zap'} busy=${busy} onClick=${() => go(hand ? 'run' : 'on')}>${hand ? '存好並執行' : '啟用'}</${Btn}></div>`}>
    <blockquote class="fm-said">${out.said}</blockquote>${stack ? html`<div class="fm-stack">${chart}${side}</div>` : html`<div class="fm-cols"><div>${chart}${refine}</div><div>${side}</div></div>`}</${Page}>`;
}
