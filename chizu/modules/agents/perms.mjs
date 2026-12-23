// 權限審核中心：一張看得懂的授權表。上面是六類動作的預設，中間是例外與資料範圍，下面是已經允許出去的，都可以收回。
import { html, useState, useEffect, useMemo } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { PERMS, PERM_DEFAULT, kinds, kindInfo, tools, toolList, toolLog, titleOf, modules } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { Icon, Btn, IconBtn, Chip, Select, Section, Row, List, Search, Toggle, Empty, sheet, menu, confirm, toast, useAsync, cx } from '../../core/ui.mjs';
import { permInfo } from '../../flow/nodes/perms.mjs';
import { mcp, mcpSig, syncTools } from '../../ai/mcp.mjs';
import { Frame, fail } from './kit.mjs';
import { Entry } from './ledger.mjs';

const WHAT = {
  read: ['eye', '看你的內容、搜尋、統計'], create: ['plus', '新增筆記、待辦、日程，都能復原'], update: ['pencil', '改已經有的內容或設定'],
  delete: ['trash', '移到垃圾桶，30 天內救得回來'], share: ['share', '產生連結、給別人看'], external: ['globe', '寄信、發訊息、連到其他服務，送出後收不回來']
};
const LEVELS = [{ v: 'allow', label: '直接做' }, { v: 'ask', label: '先問我' }, { v: 'deny', label: '不允許' }], levelName = (v) => LEVELS.find((x) => x.v === v)?.label || v;
const classOf = () => ({ ...PERM_DEFAULT, ...settings.get('perm.class', {}) });
const drop = (key, name) => { const { [name]: _, ...rest } = settings.peek(key, {}); settings.set(key, rest); };

// ---------- 六類的預設 ----------
function Matrix() {
  const now = classOf(), set = (k, v) => { const old = settings.peek('perm.class', {}); settings.set('perm.class', { ...old, [k]: v }); if (v === 'allow' && ['delete', 'share', 'external'].includes(k)) toast(`以後「${PERMS[k]}」不會先問你`, { action: { label: '復原', run: () => settings.set('perm.class', old) } }); };
  const move = (e, k) => { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault(); const i = LEVELS.findIndex((x) => x.v === now[k]), n = LEVELS[(i + d + 3) % 3]; set(k, n.v); e.currentTarget.children[(i + d + 3) % 3 + 1]?.focus(); };
  return html`<div class="ag-mx"><div class="ag-mx-h" aria-hidden="true"><span>芝芝想要</span>${LEVELS.map((l) => html`<span key=${l.v}>${l.label}</span>`)}</div>
    ${Object.entries(PERMS).map(([k, name]) => html`<div key=${k} class="ag-mx-r" role="radiogroup" aria-label=${name} onKeyDown=${(e) => move(e, k)}><div class="ag-mx-n"><${Icon} n=${WHAT[k][0]} /><div><b>${name}</b><small>${WHAT[k][1]}</small></div></div>${LEVELS.map((l) => html`<button type="button" key=${l.v} role="radio" aria-checked=${now[k] === l.v} aria-label=${`${name}：${l.label}`} tabindex=${now[k] === l.v ? 0 : -1} class=${cx(now[k] === l.v && 'is-on')} onClick=${() => set(k, l.v)}><i>${now[k] === l.v && html`<${Icon} n=${l.v === 'deny' ? 'x' : 'check'} />`}</i></button>`)}</div>`)}</div>
    <p class="cz-dim">你自己按的按鈕不受這張表限制。付款、寄信、下單，和一次動超過 5 筆的事，就算選了「直接做」也會先問你。</p>`;
}

// ---------- 例外 ----------
function pickTool(done) {
  sheet(({ close }) => {
    const [q, setQ] = useState(''), t = q.trim().toLowerCase(), own = settings.peek('perm.tool', {}), list = useMemo(() => toolList().filter((x) => !own[x.name] && !x.quiet), []);
    const hit = list.filter((x) => !t || [x.title, x.desc, x.keywords, modules.get(x.module)?.name].join(' ').toLowerCase().includes(t));
    return html`<div class="ag-gap"><${Search} value=${q} onInput=${setQ} placeholder="想單獨設定哪個動作" auto /><${List}>${hit.slice(0, 80).map((x) => html`<${Row} key=${x.name} title=${x.title} sub=${[modules.get(x.module)?.name || (x.mcp ? 'MCP' : ''), PERMS[x.perm]].filter(Boolean).join('・')} onClick=${() => { close(); done(x); }} />`)}</${List}>${!hit.length && html`<p class="ag-quiet">沒有這個動作，換個說法找找看。</p>`}${hit.length > 80 && html`<p class="cz-dim">還有 ${hit.length - 80} 個，用搜尋縮小範圍。</p>`}</div>`;
  }, { title: '哪個動作要單獨設定', size: 'm' });
}
function Exceptions() {
  const now = classOf(), one = settings.get('perm.tool', {}), space = settings.get('perm.space', {}), spaces = store.all('space');
  const setTool = (n, v) => settings.set('perm.tool', { ...one, [n]: v }), setSpace = (id, k, v) => { const mine = { ...space[id] }; if (v) mine[k] = v; else delete mine[k]; const next = { ...space, [id]: mine }; if (!Object.keys(mine).length) delete next[id]; settings.set('perm.space', next); };
  const rows = [...Object.entries(one).map(([n, v]) => ({ id: 't' + n, icon: 'wrench', what: tools.get(n)?.title || n, where: tools.has(n) ? `平常照「${PERMS[tools.get(n).perm]}」：${levelName(now[tools.get(n).perm])}` : '這個功能現在關著', v, set: (x) => setTool(n, x), drop: () => drop('perm.tool', n) })),
    ...Object.entries(space).flatMap(([id, m]) => Object.entries(m).map(([k, v]) => ({ id: id + k, icon: 'squares-four', what: PERMS[k], where: `在「${titleOf(store.peek(id)) || '已刪除的空間'}」裡`, v, set: (x) => setSpace(id, k, x), drop: () => setSpace(id, k, null) })))];
  const add = (e) => { const el = e.currentTarget; menu(el, [{ label: '某個動作', icon: 'wrench', hint: '例如只有「寄信」每次問', run: () => pickTool((t) => setTool(t.name, now[t.perm] === 'ask' ? 'deny' : 'ask')) }, { label: '某個空間', icon: 'squares-four', hint: spaces.length ? '例如「工作」裡不能刪除' : '還沒有建立空間', disabled: !spaces.length, sub: spaces.map((s) => ({ label: titleOf(s), icon: s.icon || 'squares-four', sub: Object.entries(PERMS).filter(([k]) => !space[s.id]?.[k]).map(([k, label]) => ({ label, icon: WHAT[k][0], run: () => setSpace(s.id, k, now[k] === 'deny' ? 'ask' : 'deny') })) })) }]); };
  return html`<${Section} title="例外" note="比上面的表優先" action=${html`<${Btn} size="s" icon="plus" onClick=${add}>加例外</${Btn}>`}>${rows.length ? html`<ul class="ag-exc">${rows.map((r) => html`<li key=${r.id}><${Icon} n=${r.icon} /><div><b>${r.what}</b><small>${r.where}</small></div><${Select} size="s" label=${r.what} value=${r.v} options=${LEVELS} onChange=${r.set} /><${IconBtn} n="x" size="s" label="拿掉這個例外" onClick=${r.drop} /></li>`)}</ul>` : html`<p class="ag-quiet">目前沒有。可以只讓某個動作、或某個空間用不一樣的規則。</p>`}</${Section}>`;
}

// ---------- 哪些資料給 AI 看 ----------
const HIDDEN = ['persona', 'skill', 'team', 'flownode', 'chat', 'space', 'calendar', 'version'];
function Kinds() {
  const own = settings.get('ai.kinds', {}), all = store.everything(), counts = useMemo(() => { const m = {}; for (const o of all) if (!o.base) m[o.kind] = (m[o.kind] || 0) + 1; return m; }, [all]);
  const list = [...kinds.values()].filter((k) => !HIDDEN.includes(k.kind) && !k.noSearch && (counts[k.kind] || k.private)).sort((a, b) => (counts[b.kind] || 0) - (counts[a.kind] || 0)), can = (k) => (own[k.kind] === undefined ? !k.private : !!own[k.kind]);
  const flip = async (k) => { const on = !can(k); if (on && k.private && !(await confirm({ title: `讓 AI 看「${k.name}」？`, text: '這類資料預設不給。打開後，芝芝找資料時會讀到它，用雲端模型時內容也會跟著送出去。', ok: '讓它看' }))) return; settings.set('ai.kinds', { ...own, [k.kind]: on }); };
  const box = (title, items, icon, empty) => html`<div><h4>${title}</h4><div class="cz-chips">${items.map((k) => html`<${Chip} key=${k.kind} icon=${icon} title=${can(k) ? '點一下改成不給看' : '點一下讓 AI 看'} onClick=${() => flip(k)}>${k.name}${counts[k.kind] ? html`<small class="ag-n">${counts[k.kind]}</small>` : ''}</${Chip}>`)}${!items.length && html`<span class="ag-quiet">${empty}</span>`}</div></div>`;
  return html`<${Section} title="哪些資料給 AI 看" note="點一下就換邊"><div class="ag-kinds">${box('看得到', list.filter(can), 'eye', '全部都不給看')}${box('不給看', list.filter((k) => !can(k)), 'eye-closed', '沒有')}</div><p class="cz-dim">設了密碼的內容永遠不給。健康紀錄與證件預設就是不給看，要給得另外打開。</p></${Section}>`;
}

// ---------- 已經允許出去的 ----------
function Grant({ icon, title, sub, items, onDrop, onAll, open, onToggle, to }) {
  const pane = usePane();
  return html`<li class=${cx('ag-gr', open && 'is-open')}><button type="button" class="ag-gr-h" aria-expanded=${open} onClick=${onToggle}><${Icon} n=${icon} /><span><b>${title}</b><small>${sub}</small></span><em>${items.length} 項</em><${Icon} n="caret-down" class="ag-caret" /></button>
    ${open && html`<div class="ag-gr-b"><ul>${items.map((p) => html`<li key=${p.id}><${Icon} n=${p.icon || 'check'} /><div><b>${p.name}</b>${p.desc && html`<small>${p.desc}</small>`}</div><${Btn} size="s" onClick=${() => onDrop(p)}>收回</${Btn}></li>`)}</ul><footer class="ag-foot"><${Btn} size="s" kind="plain" onClick=${() => pane.go(to)}>打開它</${Btn}><${Btn} size="s" kind="danger" onClick=${onAll}>全部收回</${Btn}></footer></div>`}</li>`;
}
const loadConnect = async () => { await import('../../connect/index.mjs'); const [r, c] = await Promise.all([import('../../connect/registry.mjs'), import('../../connect/connections.mjs')]); return { ...r, ...c }; };
export function flowGrants() { return store.all('flow').filter((f) => f.granted?.length); }
export function revokeFlow(f, ids = f.granted) { store.update(f.id, { granted: f.granted.filter((p) => !ids.includes(p)), enabled: false }, { label: `收回「${titleOf(f)}」的權限` }); }
function Grants() {
  const [open, setOpen] = useState(''), [C] = useAsync(loadConnect, []), M = mcpSig.value, [, tick] = useState(0), flows = flowGrants(), list = C?.connections.value || [], w = window.WMCP, mine = M.state === 'ready' && w ? w.perms() : {};
  useEffect(() => { mcp().catch(() => {}); }, []);
  const conns = list.map((c) => { const s = C.serviceOf(c.service), does = s ? C.levelsOf(s) : []; return { c, items: (c.allow || []).map((id) => { const l = does.find((x) => x.id === id); return { id, name: l?.name || C.LEVEL_NAMES[id], desc: l?.does.slice(0, 4).join('、'), icon: WHAT[id]?.[0] || 'globe' }; }) }; }).filter((x) => x.items.length);
  const open2 = (id) => () => setOpen(open === id ? '' : id), mcpOn = w && M.servers.length ? w.PERMS.filter((p) => mine[p.k]) : [];
  const setConn = (c, allow) => C.updateConnection(c.id, { allow }).then(() => toast(`「${c.name}」的權限收回了`), fail);
  const setMcp = (k) => { w.setPerm(k, false); syncTools(); tick((n) => n + 1); };
  if (!flows.length && !conns.length && !mcpOn.length) return html`<${Section} title="已經允許出去的"><p class="ag-quiet">還沒有。自動化、第三方連接和 MCP 服務拿到的權限會列在這裡，隨時可以收回。</p></${Section}>`;
  return html`<${Section} title="已經允許出去的" note="點開看細節，一項一項收回"><ul class="ag-grs">
    ${flows.map((f) => html`<${Grant} key=${f.id} icon=${f.icon || 'workflow'} title=${titleOf(f)} sub=${`自動化${f.enabled ? '，啟用中' : '，暫停中'}`} items=${f.granted.map(permInfo)} open=${open === f.id} onToggle=${open2(f.id)} to=${'#/flow/edit/' + f.id} onDrop=${(p) => { revokeFlow(f, [p.id]); toast(`「${titleOf(f)}」少了「${p.name}」，已先暫停`, { undo: true }); }} onAll=${() => { revokeFlow(f); toast(`「${titleOf(f)}」的權限全部收回，已暫停`, { undo: true }); }} />`)}
    ${conns.map(({ c, items }) => html`<${Grant} key=${c.id} icon="plug" title=${c.name} sub=${`第三方連接・${C.serviceOf(c.service)?.name || c.service}`} items=${items} open=${open === c.id} onToggle=${open2(c.id)} to=${'#/agents/connect/' + c.id} onDrop=${(p) => setConn(c, c.allow.filter((x) => x !== p.id))} onAll=${() => setConn(c, [])} />`)}
    ${mcpOn.length > 0 && html`<${Grant} icon="blocks" title="MCP 服務" sub=${`${M.servers.length} 台共用這組權限`} items=${mcpOn.map((p) => ({ id: p.k, name: p.n, desc: p.d, icon: p.risk ? 'shield-alert' : 'check' }))} open=${open === 'mcp'} onToggle=${open2('mcp')} to="#/agents/mcp" onDrop=${(p) => setMcp(p.id)} onAll=${() => mcpOn.forEach((p) => setMcp(p.k))} />`}</ul></${Section}>`;
}
// 一鍵收回：先列出會發生什麼，再一次做完
async function revokeAll() {
  const flows = flowGrants(), C = await loadConnect().catch(() => null), list = C?.connections.peek() || [], w = window.WMCP;
  if (!(await confirm({ title: '收回所有權限？', text: [`六類動作改回一開始的樣子，修改、刪除、分享、外部連線都先問你`, '拿掉所有例外', flows.length && `${flows.length} 條自動化暫停，要重新允許才能跑`, list.length && `${list.length} 個第三方連接什麼都不能做，直到你重新打開`, w && '所有 MCP 工具停下來'].filter(Boolean).join('；') + '。內容和連線設定都會留著。', ok: '全部收回', danger: true }))) return;
  store.tx('收回所有自動化的權限', () => flows.forEach((f) => revokeFlow(f))); settings.set('perm.class', {}); settings.set('perm.tool', {}); settings.set('perm.space', {});
  for (const c of list) await C.updateConnection(c.id, { allow: [] }).catch(fail);
  if (w) { w.PERMS.forEach((p) => w.setPerm(p.k, false)); w.stop(true); syncTools(); }
  toast('權限都收回來了', { icon: 'shield-check' });
}
export default function Perms({ base = '#/agents' }) {
  const pane = usePane(), log = toolLog.value.filter((e) => e.source !== 'user' && e.perm !== 'read').slice(0, 5);
  return html`<${Frame} base=${base} title="權限" class="ag-perms" actions=${html`<${Btn} icon="shield-alert" kind="danger" onClick=${revokeAll}>全部收回</${Btn}>`}><div class="ag-stack">
    <div class="ag-gap"><${Matrix} /></div><${Exceptions} /><${Kinds} /><${Grants} />
    <${Section} title="最近做過的事" action=${html`<${Btn} size="s" kind="plain" iconEnd="arrow-right" onClick=${() => pane.go('#/agents/log')}>全部紀錄</${Btn}>`}>${log.length ? html`<ol class="ag-card ag-led">${log.map((e) => html`<${Entry} key=${e.id} e=${e} compact />`)}</ol>` : html`<p class="ag-quiet">還沒有動過你的資料。</p>`}</${Section}></div></${Frame}>`;
}
export { Toggle, Empty, kindInfo };
