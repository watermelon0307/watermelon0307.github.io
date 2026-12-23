// UI-013 模板市場：看得到流程長什麼樣子 → 點開是完整說明 → 填幾個空 → 直接啟用或進編輯器。
import { html, useState, useEffect, useMemo, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Btn, Icon, Tile, Search, Seg, Empty, confirm, prompt, pickFiles, toast, reduced, cx, copyText } from '../../core/ui.mjs';
import { fromJSON, toJSON, isEmpty } from '../../flow/index.mjs';
import { TEMPLATES, SHELVES, ownTemplates, findTemplate, filled } from '../../flow/templates/index.mjs';
import { connectionsFor, connections } from '../../connect/index.mjs';
import { pickProvider } from '../../ai/providers.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Mini } from './mini.mjs';
import { Title } from './studio.mjs';
import { triggerText, saveFile } from './parts.mjs';
import { Steps, Perms, Cost, Mode, Blank, Gaps, useGaps, keep, firstRun, manual } from './sketch.mjs';

const shelfOf = (id) => SHELVES.find((s) => s.id === id) || SHELVES[0];
const make = (t, v) => { try { return t.make(v); } catch (e) { console.warn('模板做不出來', t.id, e); return null; } };
const drawn = new Map();                                                             // 縮圖用的流程只做一次
const thumb = (t) => { if (t.own) return make(t); if (!drawn.has(t.id)) drawn.set(t.id, make(t)); return drawn.get(t.id); };
const has = (t, kind) => t.needs.some((x) => x.kind === kind);
const NEED = [{ v: 'all', label: '全部' }, { v: 'free', label: '不用連線' }, { v: 'conn', label: '需要連線' }, { v: 'ai', label: '用到 AI' }];
const fits = { all: () => true, free: (t) => !has(t, 'conn'), conn: (t) => has(t, 'conn'), ai: (t) => has(t, 'ai') };
const words = (t) => `${t.title} ${t.sub} ${t.desc} ${t.about} ${shelfOf(t.group).name} ${t.needs.map((x) => x.label).join(' ')}`.toLowerCase();

// ---------- 清單 ----------
/** 快捲到才畫流程圖：六十幾張一起畫會頓 */
function Late({ children, height }) {
  const r = useRef(), [on, set] = useState(false);
  useEffect(() => { if (on || !r.current) return; const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) set(true); }, { rootMargin: '500px' }); io.observe(r.current); return () => io.disconnect(); }, [on]);
  return html`<div ref=${r} class="fm-late" style=${{ height: height + 'px' }}>${on && children()}</div>`;
}
const tagsOf = (t) => [...t.needs.filter((x) => x.kind === 'conn').map((x) => ({ text: x.label, icon: 'plug' })), ...(t.needs.some((x) => x.kind === 'ai') ? [{ text: 'AI', ai: true }] : [])];
function Card({ t, big }) {
  const pane = usePane(), tags = tagsOf(t);
  return html`<a href=${'#/flow/market/' + t.id} class=${cx('fm-card', big && 'is-big')} onClick=${(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); pane.go('#/flow/market/' + t.id); }}>
    <${Late} height=${big ? 124 : 96}>${() => html`<${Mini} flow=${thumb(t)} height=${big ? 124 : 96} />`}</${Late}>
    <span class="fm-card-b"><b>${t.title}</b><small>${t.own ? t.desc || '自己存的模板' : t.sub}</small>${tags.length > 0 && html`<span class="fm-tags">${tags.map((x) => html`<i key=${x.text} class=${cx(x.ai && 't-ai')}>${x.icon && html`<${Icon} n=${x.icon} />`}${x.text}</i>`)}</span>`}</span></a>`;
}
const Shelf = ({ id, title, note, list, big, act }) => html`<section class="fm-shelf" id=${'shelf-' + id}><header><h2>${title}</h2>${note && html`<span>${note}</span>`}${act}</header><div class=${cx('fm-cards', big && 'is-big')}>${list.map((t) => html`<${Card} key=${t.id} t=${t} big=${big} />`)}</div></section>`;

async function importTemplate(pane) {
  const [file] = await pickFiles({ accept: '.json,application/json' }); if (!file) return;
  try {
    let j; try { j = JSON.parse(await file.text()); } catch { throw new Error('這個檔案讀不懂。模板是 .flow.json 檔，從「分享」匯出的就可以。'); }
    const { flow, warnings } = fromJSON(j); if (!flow.nodes.length) throw new Error('這個檔案裡沒有步驟。');
    const o = store.create('flowtpl', { title: flow.title || '匯入的模板', desc: flow.desc || '', icon: flow.icon || '', tags: flow.tags || [], flow: toJSON(flow), from: file.name }, { label: '匯入模板' });
    toast(warnings?.length ? `已匯入，有 ${warnings.length} 個地方要留意` : `已匯入「${o.title}」`, { tone: warnings?.length ? 'warn' : 'ok' }); pane.go('#/flow/market/' + o.id);
  } catch (e) { toast(e.message, { tone: 'bad' }); }
}
const memo = { q: '', need: 'all', shelf: 'all', values: new Map(), top: 0 };             // 看完一個再回來，篩選和填到一半的都還在
function List() {
  const pane = usePane(), [q, setQ] = useState(memo.q), [need, setNeed] = useState(memo.need), [shelf, setShelf] = useState(memo.shelf), box = useRef(null); Object.assign(memo, { q, need, shelf });
  usePlace({ title: '模板市場', ids: [] }); const mine = ownTemplates(), w = q.trim().toLowerCase(), look = (list) => list.filter((t) => fits[need](t) && (!w || w.split(/\s+/).every((k) => words(t).includes(k))));
  useEffect(() => { if (box.current) box.current.scrollTop = memo.top; }, []);
  const plain = !w && shelf === 'all', front = plain ? look(TEMPLATES.filter((t) => t.official)) : [], groups = SHELVES.map((s) => ({ ...s, list: look(TEMPLATES.filter((t) => t.group === s.id && !(plain && t.official))) })), own = look(mine);
  const shown = shelf === 'all' ? groups : groups.filter((g) => g.id === shelf), showOwn = (shelf === 'all' || shelf === 'own') && own.length > 0, none = !front.length && !showOwn && !shown.some((g) => g.list.length);
  const chips = [{ id: 'all', name: '全部' }, ...(mine.length ? [{ id: 'own', name: '我的模板' }] : []), ...SHELVES], bring = () => importTemplate(pane);
  return html`<${Page} class="fm fm-market" title=${html`<${Title}>模板市場</${Title}>`} sub="挑一個現成的，填幾個空就能用。" scrollRef=${box} onScroll=${(e) => { memo.top = e.currentTarget.scrollTop; }} more=${[{ label: '匯入模板', icon: 'import', run: bring }, { label: '自己說一句話生成', icon: 'sparkles', run: () => pane.go('#/flow/new') }]}>
    <div class="fm-bar"><${Search} placeholder="找模板，例如 備份、週報、單字" value=${q} onInput=${setQ} /><${Seg} size="s" label="需要什麼" value=${need} onChange=${setNeed} options=${NEED} /></div>
    <nav class="fm-kinds" aria-label="分類">${chips.map((c) => html`<button type="button" key=${c.id} class=${cx(shelf === c.id && 'is-on')} aria-pressed=${shelf === c.id} onClick=${() => { setShelf(c.id); if (box.current) box.current.scrollTo({ top: 0, behavior: reduced.peek() ? 'auto' : 'smooth' }); }}>${c.name}</button>`)}</nav>
    ${showOwn && html`<${Shelf} id="own" title="我的模板" list=${own} />`}
    ${front.length > 0 && html`<${Shelf} id="front" title="官方精選" note="從這裡開始最快" list=${front} big />`}
    ${shown.map((g) => g.list.length > 0 && html`<${Shelf} key=${g.id} id=${g.id} title=${g.name} note=${`${g.list.length} 個`} list=${g.list} />`)}
    ${none && html`<${Empty} icon="search" title=${w ? `找不到「${q.trim()}」` : '這裡沒有符合的模板'} text="換個關鍵字，或直接用一句話告訴芝芝你想自動完成什麼。" action=${html`<${Btn} icon="sparkles" onClick=${() => pane.go('#/flow/new' + (w ? '?text=' + encodeURIComponent(q.trim()) : ''))}>用一句話生成</${Btn}><${Btn} kind="plain" onClick=${() => { setQ(''); setNeed('all'); setShelf('all'); }}>清除篩選</${Btn}>`} />`}
    ${!none && html`<footer class="fm-end"><p>沒有剛好的？直接說給芝芝聽，或把別人分享的流程檔匯入。</p><${Btn} icon="sparkles" onClick=${() => pane.go('#/flow/new')}>用一句話生成</${Btn}><${Btn} icon="import" onClick=${bring}>匯入模板</${Btn}></footer>`}</${Page}>`;
}

// ---------- 一個模板 ----------
const home = () => String(settings.peek('weather.place', '') || settings.peek('places.home', '') || '').trim();
/** 猜得到的先幫忙填：住的地方、只有一個的連線。猜的都看得到，也改得掉 */
function guess(t) {
  const v = filled(t.vars); for (const f of t.vars) { if (f.type === 'place' && !v[f.id]) v[f.id] = home(); if (f.type === 'connection' && f.required && !v[f.id]) { const l = connectionsFor({ service: f.service }); if (l.length === 1) v[f.id] = l[0].id; } } return v;
}
/** 需要先準備的：連線有沒有連好、有沒有合用的模型 */
function Needs({ t, pane }) {
  connections.value; const list = t.needs.filter((x) => x.kind !== 'data'); if (!list.length) return html`<p class="fm-calm">不用連線，也不用另外設定。</p>`;
  const state = (x) => { if (x.kind === 'conn') { const l = connectionsFor({ service: x.id }); return l.length ? { ok: true, text: l.map((c) => c.name).join('、') } : { text: '還沒連接', go: `#/flow/connect/${x.id}?back=${encodeURIComponent('#/flow/market/' + t.id)}`, act: '去連接' }; } if (x.id === 'text') return { ok: true, text: '沒有設定模型時，用內建規則整理' }; const p = x.id === 'vision' && pickProvider('vision'); return p ? { ok: true, text: `會用 ${p.name}` } : { text: x.id === 'speech' ? '要在 AI 中心設定能聽錄音的模型' : '還沒有設定', go: '#/flow/models', act: '去設定' }; };
  return html`<ul class="fm-perms">${list.map((x) => { const s = state(x); return html`<li key=${x.kind + x.id}><${Icon} n=${x.kind === 'conn' ? 'plug' : 'sparkles'} /><span><b>${x.kind === 'conn' ? x.label : x.id === 'text' ? 'AI 整理文字' : x.label}</b><small>${s.text}</small></span>${s.ok ? html`<em class="is-ok"><${Icon} n="check" /></em>` : html`<${Btn} size="s" onClick=${() => pane.go(s.go)}>${s.act}</${Btn}>`}</li>`; })}</ul>`;
}
const Block = ({ title, children, tone }) => html`<section class=${cx('fm-block', tone && 'is-' + tone)}><h2>${title}</h2>${children}</section>`;
const ownMenu = (t, pane) => [
  { label: '改名', icon: 'pencil', run: async () => { const n = await prompt({ title: '模板名稱', value: t.title }); if (n?.trim()) store.update(t.id, { title: n.trim() }, { label: '改模板名稱' }); } },
  { label: '改說明', icon: 'file-pen', run: async () => { const n = await prompt({ title: '這個模板做什麼', value: t.desc }); if (n !== null && n !== undefined) store.update(t.id, { desc: n.trim() }, { label: '改模板說明' }); } },
  { label: '匯出成檔案', icon: 'download', run: () => saveFile(t.make()) }, '-',
  { label: '刪除', icon: 'trash-2', danger: true, run: async () => { if (!(await confirm({ title: `刪除模板「${t.title}」？`, text: '會移到垃圾桶，30 天內可以放回來。已經用它建立的自動化不受影響。', ok: '刪除', danger: true, icon: 'trash-2' }))) return; store.remove(t.id, { label: '刪除模板' }); toast('模板已移到垃圾桶', { undo: true }); pane.go('#/flow/market', { replace: true }); } }
];
function Detail({ t }) {
  const pane = usePane(), small = pane.size === 'narrow', stack = pane.size !== 'wide', [v, setV] = useState(() => memo.values.get(t.id) || guess(t)), [over, setOver] = useState(null), ask = useRef(null); memo.values.set(t.id, v);
  usePlace({ title: `模板：${t.title}`, ids: t.own ? [t.id] : [] });
  const base = useMemo(() => make(t, v), [t.id, t.title, v]), flow = useMemo(() => base && { ...(over?.flow || base), executionMode: over?.mode || base.executionMode }, [base, over]), set = (id, x) => { setV((o) => ({ ...o, [id]: x })); setOver((o) => (o?.mode ? { mode: o.mode } : null)); };
  const gaps = useGaps(flow || EMPTY); if (!flow) return html`<${Page} class="fm" title=${t.title} back=${() => pane.go('#/flow/market')} more=${t.own ? ownMenu(t, pane) : undefined}><${Empty} icon="triangle-alert" title="這個模板打不開" text="檔案可能不完整。可以刪掉後重新匯入一次。" /></${Page}>`;
  // 模板的空格就是缺的那幾項；自己存的、匯入的沒有空格，直接列出缺的設定
  const empty = t.vars.filter((f) => f.required && (isEmpty(v[f.id]) || v[f.id] === false)), others = t.vars.length ? [] : gaps.list, left = empty.length || gaps.left, hand = manual(flow) || flow.executionMode === 'manual', next = firstRun(flow), [tried, setTried] = useState(false);
  const go = (then) => { if (left && then && then !== 'edit') { setTried(true); ask.current?.scrollIntoView({ block: 'center', behavior: reduced.peek() ? 'auto' : 'smooth' }); toast(empty.length ? `還差「${empty[0].label}」，填好就能啟用` : gaps.list.find((g) => !g.done)?.text || '還有設定沒填完', { tone: 'warn' }); return; } keep(flow, pane, then).then((f) => f && memo.values.delete(t.id)); };
  const badge = t.official ? '官方模板' : t.own ? '我的模板' : shelfOf(t.group).name, chart = html`<div class=${cx('fm-stage', stack && 'is-thumb')}><${Mini} flow=${flow} height=${small ? 132 : stack ? 190 : undefined} /></div>`, how = html`<${Block} title="一步一步"><${Steps} flow=${flow} /></${Block}>`;
  const about = html`<div class="fm-about"><p>${t.desc || t.sub}</p>${t.about && html`<p class="fm-more">${t.about}</p>`}</div>`;
  const form = (t.vars.length > 0 || others.length > 0) && html`<div ref=${ask}><${Block} tone="gap" title=${t.vars.length ? '填好就能用' : gaps.left ? `還差 ${gaps.left} 項` : '都填好了'}>${t.vars.length ? html`<div class="fm-gaps">${t.vars.map((f) => html`<${Blank} key=${f.id} f=${f} flow=${flow} value=${v[f.id]} error=${tried && empty.includes(f) ? '這一格要填' : ''} onChange=${(x) => set(f.id, x)} />`)}</div>` : html`<${Gaps} flow=${flow} list=${others} onChange=${(f) => setOver((o) => ({ ...o, flow: f }))} />`}</${Block}></div>`;
  const facts = html`<${Block} title="需要準備"><${Needs} t=${t} pane=${pane} /></${Block}><${Block} title="執行方式"><${Mode} value=${flow.executionMode} onChange=${(mode) => setOver((o) => ({ ...o, mode }))} /></${Block}><${Block} title="會請你允許"><${Perms} flow=${flow} /></${Block}><${Block} title="大約花費"><${Cost} flow=${flow} /></${Block}>`;
  return html`<${Page} class="fm fm-done fm-one" back=${() => pane.go('#/flow/market')} title=${html`<h1 title=${t.title}><${Tile} n=${t.icon} tone=${shelfOf(t.group).tone} size=${36} /><span>${t.title}</span></h1>`} note=${!small && html`<span class="fm-badge">${badge}</span>`} sub=${`${small ? badge + '・' : ''}${hand ? '需要的時候按一下' : triggerText(flow)}${next && !left && !small ? `，第一次 ${next}` : ''}`} more=${t.own ? ownMenu(t, pane) : [{ label: '複製連結', icon: 'link', run: () => copyText(location.href.split('#')[0] + '#/flow/market/' + t.id).then(() => toast('已複製連結')) }]}
    foot=${html`<div class="fm-foot"><${Btn} kind="plain" icon="workflow" onClick=${() => go('edit')}>${small ? '編輯器' : '進編輯器修改'}</${Btn}><span class="sp" /><${Btn} onClick=${() => go('')}>存成草稿</${Btn}><${Btn} kind="primary" icon=${hand ? 'play' : 'zap'} onClick=${() => go(hand ? 'run' : 'on')}>${hand ? '存好並執行' : '啟用'}</${Btn}></div>`}>
    ${stack ? html`<div class="fm-stack">${about}${chart}${form}${how}${facts}</div>` : html`<div class="fm-cols"><div>${about}${chart}${how}</div><div>${form}${facts}</div></div>`}</${Page}>`;
}
const EMPTY = { trigger: { type: 'manual' }, nodes: [] };

export default function Market({ route }) {
  const id = route.path[1], pane = usePane(), t = id ? findTemplate(id) : null; if (id && store.peek(id)) store.get(id);
  if (!id) return html`<${List} />`;
  if (!t) return html`<${Page} class="fm" title="模板" back=${() => pane.go('#/flow/market')}><${Empty} icon="layout-template" title="找不到這個模板" text="它可能已經刪掉了，或網址打錯。" action=${html`<${Btn} onClick=${() => pane.go('#/flow/market')}>看全部模板</${Btn}>`} /></${Page}>`;
  return html`<${Detail} key=${id} t=${t} />`;
}
