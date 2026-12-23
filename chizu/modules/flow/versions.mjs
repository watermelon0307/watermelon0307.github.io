// UI-020 版本歷史：左邊一條時間線，右邊看這一版和現在差在哪、兩張流程圖並排，隨時可以回去。
import { html, useState, useEffect, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { db } from '../../core/db.mjs';
import { usePane } from '../../core/router.mjs';
import { dateOf, timeOf } from '../../core/time.mjs';
import { Page, Duo, Btn, IconBtn, Icon, Seg, Empty, Skeleton, prompt, confirm, toast, cx } from '../../core/ui.mjs';
import { versionsOfFlow, saveVersion, restoreFlowVersion, diffFlows, nodeType, triggerType } from '../../flow/index.mjs';
import { usePlace } from '../../ai/context.mjs';
import { diffWords } from '../../text/diff.mjs';
import { flows, FlowIcon, saveFile, whole, dayAt, dayTitle, triggerText } from './parts.mjs';
import { Mini } from './mini.mjs';

const LOOK = { add: ['plus', 'ok', '新增'], remove: ['minus', 'bad', '拿掉'], edit: ['pencil', 'caramel', '改了'], trigger: ['zap', 'caramel', '改了'], title: ['pencil', 'gray', ''], mode: ['shield-check', 'gray', ''], limits: ['gauge', 'gray', ''], variables: ['braces', 'gray', ''] };

// ---------- 讀版本 ----------
// 現在的內容也算一份；和最後一版一樣就不另外列
function useVersions(flow) {
  const [list, set] = useState(null), [n, again] = useState(0);
  useEffect(() => { let on = true; if (!flow) return; const t = setTimeout(() => versionsOfFlow(flow.id).then((v) => on && set(v.map((x) => ({ ...x, flow: whole(x.flow) }))), (e) => { console.warn('版本讀不到', e); if (on) set([]); }), list ? 500 : 0); return () => { on = false; clearTimeout(t); }; }, [flow?.id, flow?.updatedAt, n]);
  return [list, () => again((k) => k + 1)];
}

// ---------- 差異 ----------
const show = (v) => (v == null || v === '' ? '（空的）' : typeof v === 'boolean' ? (v ? '開' : '關') : typeof v === 'object' ? JSON.stringify(v, null, 1) : String(v));
const said = (flow) => { try { return triggerText(flow); } catch { return ''; } };
// 引擎會把「改了什麼」也放進說明；只有自己取的名字才當成名字
const named = (v) => (v.note && v.note !== (v.changes || []).map((c) => c.text).join('；') && v.note !== '第一個版本' ? v.note : '');
// 一個步驟改了哪些欄位：前後各是什麼
function fieldsOf(a, b, id) {
  const [x, y, def] = id === 'trigger' ? [a.trigger, b.trigger, triggerType(b.trigger.type)] : [a.nodes.find((n) => n.id === id), b.nodes.find((n) => n.id === id), nodeType(b.nodes.find((n) => n.id === id)?.type)];
  if (!x || !y) return [];
  const pa = id === 'trigger' ? x : x.params, pb = id === 'trigger' ? y : y.params, label = (k) => def?.fields?.find?.((f) => f.id === k)?.label || { type: '觸發方式', cron: '時間', name: '名稱', guard: '限制' }[k] || k, out = [];
  if (id !== 'trigger' && x.name !== y.name) out.push({ label: '名稱', a: x.name, b: y.name });
  if (id === 'trigger' && said(a) !== said(b)) return [{ label: '什麼時候', a: said(a), b: said(b) }];
  for (const k of new Set([...Object.keys(pa || {}), ...Object.keys(pb || {})])) if (k !== 'x' && k !== 'y' && JSON.stringify(pa?.[k]) !== JSON.stringify(pb?.[k])) out.push({ label: label(k), a: pa?.[k], b: pb?.[k] });
  if (id !== 'trigger' && !!x.off !== !!y.off) out.push({ label: '這一步', a: x.off ? '停用' : '啟用', b: y.off ? '停用' : '啟用' });
  return out;
}
function Words({ a, b }) {
  const long = typeof a === 'string' && typeof b === 'string' && a && b && a.length + b.length > 24;
  if (!long) return html`<div class="fs-was"><s>${show(a)}</s><${Icon} n="arrow-right" /><b>${show(b)}</b></div>`;
  return html`<p class="fs-words">${diffWords(a, b).map((p, i) => (p.op === 'add' ? html`<ins key=${i}>${p.text}</ins>` : p.op === 'del' ? html`<del key=${i}>${p.text}</del>` : p.text))}</p>`;
}
function Changes({ list, a, b, at, setAt }) {
  return html`<ul class="fs-chg">${list.map((c, i) => { const [icon, tone] = LOOK[c.what] || LOOK.edit, on = c.node && at === c.node, body = on && (c.what === 'edit' || c.what === 'trigger') ? fieldsOf(a, b, c.node) : []; return html`<li key=${i} class=${cx('t-' + tone, on && 'is-on')}><button type="button" disabled=${!c.node} aria-expanded=${body.length ? true : undefined} onClick=${() => setAt(on ? null : c.node)}><i><${Icon} n=${icon} /></i><span>${c.text}</span>${c.node && (c.what === 'edit' || c.what === 'trigger') && html`<${Icon} n=${on ? 'caret-up' : 'caret-down'} />`}</button>${body.length > 0 && html`<dl>${body.map((f) => html`<div key=${f.label}><dt>${f.label}</dt><dd><${Words} a=${f.a} b=${f.b} /></dd></div>`)}</dl>`}</li>`; })}</ul>`;
}

// ---------- 右邊：一個版本 ----------
function Detail({ flow, v, i, list, pane, reload }) {
  const prev = list[i + 1], [vs, setVs] = useState('now'), [at, setAt] = useState(null), [side, setSide] = useState('b'), narrow = pane.size === 'narrow', now = useMemo(() => whole(flow), [flow]);
  const old = vs === 'prev' && prev ? [prev, v] : [v, null], a = old[0].flow, b = old[1]?.flow || now, list2 = useMemo(() => diffFlows(a, b), [a, b]), same = useMemo(() => diffFlows(v.flow, now).length === 0, [v, now]);
  const names = vs === 'prev' && prev ? [prev.version, v.version] : [v.version, '現在'];
  const restore = async () => {
    if (!(await confirm({ title: `回到 ${v.version}？`, text: `流程會變回${dayAt(v.at)}的樣子。現在的內容會先留一份，隨時可以再換回來。${flow.enabled ? '它正在自動執行，還原之後會照舊的內容繼續跑。' : ''}`, ok: '還原', icon: 'history' }))) return;
    try { await restoreFlowVersion(flow.id, v.key); toast(`已回到 ${v.version}`, { tone: 'ok', undo: true }); reload(); } catch (e) { toast(e.message, { tone: 'bad' }); }
  };
  const map = (which) => html`<figure key=${which}><figcaption>${which === 'a' ? names[0] : names[1]}</figcaption><div class="fs-map"><${Mini} flow=${which === 'a' ? a : b} selected=${at} onPick=${(id) => setAt(at === id ? null : id)} dir="y" /></div></figure>`;
  return html`<div class="fs-ver"><header><div><h2>${v.version}${named(v) && html`<small>${named(v)}</small>`}</h2><p>${dayAt(v.at)}${i === 0 ? '・最後一次存的版本' : ''}</p></div>
      <${IconBtn} n="pencil" label=${named(v) ? '改版本名稱' : '替這一版取名字'} onClick=${() => rename(v, reload)} /><${IconBtn} n="download" label="下載這一版" onClick=${() => saveFile({ ...v.flow, title: `${flow.title} ${v.version}` })} /><${Btn} kind="primary" icon="undo-2" disabled=${same} onClick=${restore}>還原</${Btn}></header>
    ${prev && html`<${Seg} size="s" label="和哪一版比" value=${vs} options=${[{ v: 'now', label: '和現在比' }, { v: 'prev', label: `和前一版 ${prev.version} 比` }]} onChange=${(x) => { setVs(x); setAt(null); }} />`}
    ${list2.length ? html`<h3>${vs === 'prev' ? '這一版改了什麼' : '之後改了什麼'}<small>${list2.length} 處</small></h3><${Changes} list=${list2} a=${a} b=${b} at=${at} setAt=${setAt} />` : html`<p class="fs-hint fs-same"><${Icon} n="circle-check" />${vs === 'now' ? '和現在一模一樣。' : '和前一版的步驟一樣，只是另外留了一份。'}</p>`}
    ${narrow ? html`<${Seg} size="s" block label="看哪一張流程圖" value=${side} options=${[{ v: 'a', label: names[0] }, { v: 'b', label: names[1] }]} onChange=${setSide} /><div class="fs-maps is-one">${map(side)}</div>` : html`<div class="fs-maps">${map('a')}${map('b')}</div>`}</div>`;
}
async function rename(v, reload) {
  const name = await prompt({ title: '替這一版取名字', value: named(v), placeholder: '例如：改成只看今天之前', text: '有名字的版本不會被自動清掉。' }); if (name == null) return;
  const raw = (await db.versionsOf(v.obj || v.flow.id)).find((x) => x.key === v.key); if (!raw) return void toast('找不到這個版本，可能已經清掉了。', { tone: 'warn' });
  // 版本庫只能新增：換上同一份內容、補上名字，再拿掉原本那份
  const { key, ...rest } = raw; await db.addVersion({ ...rest, label: name.trim() }); await db.delVersions([key]); toast(name.trim() ? '已命名' : '已拿掉名稱', { tone: 'ok' }); reload();
}

// ---------- 左邊：時間線 ----------
function Line({ list, at, open, flow, changed }) {
  let day = '';
  return html`<ol class="fs-vline">${changed.length > 0 && html`<li class="is-now"><i /><div><b>現在</b><small>和 ${list[0]?.version || '上一版'} 比，改了 ${changed.length} 處，還沒存成版本</small></div></li>`}
    ${list.map((v, i) => { const d = dateOf(v.at), head = d !== day; day = d; return html`${head && html`<li class="is-day" key=${'d' + d}>${dayTitle(d)[0]}</li>`}<li key=${v.key} class=${cx(at === v.key && 'is-on', named(v) && 'is-named')}><i /><button type="button" aria-current=${at === v.key ? 'true' : undefined} onClick=${() => open(v.key)}><span><b>${v.version}</b>${i === 0 && !changed.length && html`<em>現在用的</em>`}<time>${timeOf(v.at)}</time></span><small>${v.note || (v.changes?.length ? v.changes.map((c) => c.text).join('；') : i === list.length - 1 ? '第一個版本' : '沒有寫說明')}</small></button></li>`; })}</ol>`;
}
function Pick({ pane }) {
  const list = flows();
  return html`<${Page} title="版本歷史" back=${() => pane.go('#/flow/list')}>${list.length ? html`<p class="fs-hint">挑一條流程，看它改過什麼。</p><div class="fs-going">${list.map((f) => html`<button type="button" key=${f.id} onClick=${() => pane.go('#/flow/versions/' + f.id)}><${FlowIcon} flow=${f} size=${36} /><span><b>${f.title}</b><small>${triggerText(f)}</small></span><span class="fs-run1-ms">${f.version}</span><${Icon} n="caret-right" /></button>`)}</div>` : html`<${Empty} icon="git-branch" title="還沒有流程" text="建立流程之後，每次改動都會留一份在這裡。" action=${html`<${Btn} onClick=${() => pane.go('#/flow/new')}>建立自動化</${Btn}>`} />`}</${Page}>`;
}
export default function VersionsPage({ route }) {
  const pane = usePane(), id = route.path[1], flow = store.get(id), [list, reload] = useVersions(flow), narrow = pane.size === 'narrow';
  const changed = useMemo(() => (flow && list?.length ? diffFlows(list[0].flow, whole(flow)) : []), [flow, list]), at = +route.query.v || (narrow ? null : list?.[0]?.key), i = (list || []).findIndex((v) => v.key === at), open = (key) => pane.go(`#/flow/versions/${id}${key ? '?v=' + key : ''}`, { replace: !narrow });
  usePlace({ title: flow ? `「${flow.title}」的版本` : '版本歷史', ids: flow ? [flow.id] : [], text: () => (list || []).slice(0, 20).map((v) => `${v.version} ${dayAt(v.at)} ${v.note || v.changes.map((c) => c.text).join('；')}`).join('\n') });
  if (!id) return html`<${Pick} pane=${pane} />`;
  if (!flow) return html`<${Page} title="版本歷史" back=${() => pane.go('#/flow/list')}><${Empty} icon="git-branch" title="找不到這條流程" text="它可能已經刪掉了，可以到垃圾桶放回來。" action=${html`<${Btn} onClick=${() => pane.go('#/trash')}>打開垃圾桶</${Btn}>`} /></${Page}>`;
  const keep = async () => { const name = await prompt({ title: '存成一個版本', placeholder: '這一版改了什麼（可以不寫）', ok: '存起來' }); if (name == null) return; try { await saveVersion(flow.id, name.trim()); toast('存好了', { tone: 'ok' }); reload(); } catch (e) { toast(e.message, { tone: 'bad' }); } };
  const deep = narrow && i >= 0, page = (body) => html`<${Page} wide class="fs-vers" flush=${!!body.duo} title="版本歷史" sub=${flow.title} back=${() => (deep ? open(null) : pane.go('#/flow/edit/' + flow.id))} actions=${!deep && html`<${Btn} size="s" icon="save" onClick=${keep}>存一版</${Btn}>`}>${body.duo || body}</${Page}>`;
  if (list === null) return page(html`<${Skeleton} lines=${6} />`);
  if (!list.length) return page(html`<${Empty} icon="git-branch" title="還沒有版本" text="在編輯器裡改完、關掉或執行時，會自動留一份。想先記下現在的樣子，也可以自己存。" action=${html`<${Btn} kind="primary" onClick=${keep}>把現在的樣子存成一版</${Btn}>`} />`);
  const v = list[i], detail = v ? html`<${Detail} key=${v.key} flow=${flow} v=${v} i=${i} list=${list} pane=${pane} reload=${reload} />` : html`<${Empty} small icon="git-branch" title="從左邊挑一個版本" />`;
  return page({ duo: html`<${Duo} id="flow-versions" width=${300} open=${narrow && !!v} list=${html`<${Line} list=${list} at=${v?.key} open=${open} flow=${flow} changed=${changed} />`} detail=${detail} />` });
}
