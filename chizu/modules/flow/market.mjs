// UI-013 模板市場：先看流程長什麼樣、要準備什麼，填幾格就能用。
import { html, useState, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Btn, Icon, Search, Empty, Note, Chip, Tile, toast, loadCSS, cx } from '../../core/ui.mjs';
import { TEMPLATES, SHELVES, templateOf, estimate, explainFlow, neededPermissions, validate, describeTrigger } from '../../flow/index.mjs';
import { permInfo } from '../../flow/nodes/perms.mjs';
import { connectionsFor } from '../../connect/index.mjs';
import { aiReady } from '../../ai/providers.mjs';
import { Title, Up } from './studio.mjs';
import { FlowForm, unfilled } from './fields.mjs';
import { Mini } from './mini.mjs';
import { turn, launch, coinText, flows } from './parts.mjs';

loadCSS(new URL('./market.css', import.meta.url).href);
const TONE = { day: 'cheese', notes: 'matcha', study: 'taro', work: 'sea', create: 'strawberry', life: 'caramel', money:'matcha',homecare:'sea',journey:'taro', safe: 'cocoa', net: 'gray' };
const made = new Map(), flowFor = (t) => { if (!made.has(t.id)) { try { made.set(t.id, t.make({})); } catch (e) { console.warn('模板畫不出來', t.id, e); made.set(t.id, null); } } return made.get(t.id); };
const shelf = (t) => SHELVES.find((s) => s.id === t.group);

function Card({ t, pane, used }) {
  const f = flowFor(t); return html`<a class=${cx('mk-card', 't-' + TONE[t.group])} href=${'#/flow/market/' + t.id} onClick=${(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); pane.go('#/flow/market/' + t.id); }}>${pane.size === 'narrow' ? html`<${Tile} n=${t.icon} tone=${TONE[t.group]} size=${44} />` : html`<span class="mk-pic"><${Mini} flow=${f} height=${92} /></span>`}<b>${t.title}</b><small>${t.desc}</small><span class="mk-foot">${f && describeTrigger(f.trigger)}${used && html`<em><${Icon} n="check" />用過</em>`}</span></a>`;
}
// 還缺什麼：連線沒加、模型沒設定才說
function needs(t) {
  return t.needs.map((n) => { let ok = true, to = null; if (n.kind === 'conn') { ok = n.id === 'files' ? connectionsFor({ can: 'files' }).length > 0 : connectionsFor({ service: n.id }).length > 0 || connectionsFor({ can: n.id }).length > 0; to = '#/agents/connect'; } else if (n.kind === 'ai') { ok = !!aiReady(n.id); to = '#/agents/models'; } else if (n.kind === 'data') { ok = null; } else ok = null; return { ...n, ok, to }; });
}
function Detail({ t }) {
  const pane = usePane(), [vars, setVars] = useState(() => Object.fromEntries(t.vars.map((v) => [v.id, v.default]))), [tried, setTried] = useState(false), def = useMemo(() => ({ fields: t.vars.map((v) => (v.options === null ? { ...v, options: () => connectionsFor({ can: 'files' }).map((c) => ({ v: c.id, label: c.name })) } : v)) }), [t]);
  const flow = useMemo(() => { try { return t.make(vars); } catch { return flowFor(t); } }, [t, vars]), miss = unfilled(def, vars), need = needs(t), lack = need.filter((n) => n.ok === false), cost = estimate(flow).perRun[1], perms = neededPermissions(flow).map(permInfo), near = TEMPLATES.filter((x) => x.group === t.group && x.id !== t.id).slice(0, 3);
  const keep = () => { const { id, ...x } = flow; return store.create('flow', { ...x, tags: [({ day: '生活管理', notes: '知識管理', study: '學習計畫', work: '工作', create: '影音創作', life: '生活', money:'記帳',homecare:'花園與物品',journey:'旅行',safe: '資料', net: '資料同步' })[t.group]] }, { label: `加入「${t.title}」` }); };
  const ready = () => { if (!miss.length) return true; setTried(true); toast(`先填「${miss[0].label}」`, { tone: 'warn' }); return false; };
  const use = async () => { if (!ready()) return; const f = keep(), bad = validate(f).find((x) => x.level === 'error'); if (bad) { toast(`還差一點：${bad.text}`, { tone: 'warn' }); return pane.go(`#/flow/edit/${f.id}${bad.node ? '?node=' + bad.node : ''}`); } pane.go((await turn(f, true, pane)) ? '#/flow' : '#/flow/edit/' + f.id); };
  return html`<${Page} wide class="mk-one" title=${html`<${Up} to="#/flow/market" label="返回模板市場" /><h1>${t.title}</h1>`} sub=${t.desc}>
    <div class="mk-g"><div class="mk-l"><div class="mk-flow fs-stage"><${Mini} flow=${flow} /></div><p>${explainFlow(flow)}</p>
        <dl><div><dt>費用</dt><dd>${cost ? `每次最多 ${coinText(cost)}` : '不用虹幣'}</dd></div><div><dt>權限</dt><dd>${perms.map((p) => p.name).join('、')}</dd></div><div><dt>編號</dt><dd>No. ${String(t.no).padStart(3, '0')}・${shelf(t)?.name}</dd></div></dl></div>
      <div class="mk-r">${need.length > 0 && html`<section><h2>先準備</h2><ul class="mk-need">${need.map((n) => html`<li key=${n.id} class=${n.ok === false ? 't-warn' : n.ok ? 't-ok' : 't-gray'}><${Icon} n=${n.ok ? 'circle-check' : n.ok === false ? 'circle-dashed' : 'info'} /><span>${n.label}</span>${n.ok === false && n.to && html`<${Btn} size="s" onClick=${() => pane.go(n.to)}>去設定</${Btn}>`}</li>`)}</ul></section>`}
        ${t.vars.length > 0 && html`<section><h2>自訂設定</h2><${FlowForm} def=${def} value=${vars} basic onChange=${(k, v) => setVars({ ...vars, [k]: v })} errors=${tried ? Object.fromEntries(miss.map((f) => [f.id, '這格要填'])) : {}} /></section>`}
        ${lack.length > 0 && html`<${Note} tone="warn">可先加入，稍後啟用</${Note}>`}
        <footer><${Btn} kind="primary" size="l" onClick=${use}>使用模板</${Btn}><${Btn} size="l" onClick=${() => { if (ready()) launch(keep(), pane, { mode: 'draft' }); }}>先試跑</${Btn}><${Btn} size="l" kind="plain" onClick=${() => pane.go('#/flow/edit/' + keep().id)}>打開來改</${Btn}></footer></div></div>
    ${near.length > 0 && html`<section class="mk-near"><h2>同一類的</h2><div class="mk-cards">${near.map((x) => html`<${Card} key=${x.id} t=${x} pane=${pane} />`)}</div></section>`}</${Page}>`;
}
export default function Market({ route }) {
  const [expanded,setExpanded]=useState([]);
  const pane = usePane(), one = route.path[1] && templateOf(route.path[1]), [q, setQ] = useState(''), [group, setGroup] = useState(''), used = new Set(flows().map((f) => f.templateId).filter(Boolean)), s = q.trim().toLowerCase();
  if (one) return html`<${Detail} key=${one.id} t=${one} />`;
  if (route.path[1]) return html`<${Page} title=${html`<${Up} to="#/flow/market" /><h1>模板市場</h1>`}><${Empty} icon="layout-template" title="找不到模板" text="可能已更名或移除" action=${html`<${Btn} onClick=${() => pane.go('#/flow/market')}>全部模板</${Btn}>`} /></${Page}>`;
  const fit = (t) => !s || `${t.title} ${t.desc} ${shelf(t)?.name} ${flowFor(t)?.nodes.map((n) => n.name).join(' ')}`.toLowerCase().includes(s), list = TEMPLATES.filter((t) => fit(t) && (!group || t.group === group));
  return html`<${Page} wide class="mk" title=${html`<${Title}>模板市場</${Title}>`} sub=${`${TEMPLATES.length} 個自動化模板`}>
    <div class="mk-find"><${Search} value=${q} onInput=${setQ} placeholder="搜尋模板" /></div>
    <div class="mk-tabs" role="group" aria-label="分類"><${Chip} on=${!group} onClick=${() => setGroup('')}>全部</${Chip}>${SHELVES.map((x) => html`<${Chip} key=${x.id} on=${group === x.id} onClick=${() => setGroup(group === x.id ? '' : x.id)}>${x.name}</${Chip}>`)}</div>
    ${!list.length ? html`<${Empty} small icon="search" title="找不到模板" text="可改用智慧生成" action=${html`<${Btn} onClick=${() => pane.go('#/flow/new?text=' + encodeURIComponent(q.trim()))}>用「${q.trim()}」建立</${Btn}>`} />` : SHELVES.filter((g) => list.some((t) => t.group === g.id)).map((g) => html`<section key=${g.id} class="mk-shelf"><h2><${Tile} n=${g.icon} tone=${TONE[g.id]} size=${32} />${g.name}</h2><div class="mk-cards">${list.filter(t=>t.group===g.id).slice(0,group||s||expanded.includes(g.id)?list.length:4).map((t) => html`<${Card} key=${t.id} t=${t} pane=${pane} used=${used.has(t.id)} />`)}</div>
        ${!s&&!group&&list.filter(t=>t.group===g.id).length>4&&html`<${Btn} size="s" onClick=${()=>setExpanded(xs=>xs.includes(g.id)?xs.filter(x=>x!==g.id):[...xs,g.id])}>
          ${expanded.includes(g.id)?'收起':'查看全部 '+list.filter(t=>t.group===g.id).length+' 份'+g.name+'模板'}
        </${Btn}>`}
      </section>`)}</${Page}>`;
}
