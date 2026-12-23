// 模型：上面像比較規格（每個連線一張卡，同一列可以橫著比），中間決定哪件事交給誰，下面是用量與上限。
// 模型清單、回應時間、會不會用工具都是向服務問來的；沒問過就寫「還沒測」，不寫死也不用猜的。
import { html, useState, useEffect, useMemo } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { me, coins } from '../../core/account.mjs';
import { shortId } from '../../core/id.mjs';
import { fmtAgo, toDate } from '../../core/time.mjs';
import { Icon, Btn, IconBtn, Chip, Input, Select, Seg, Toggle, Section, Row, List, Spinner, menu, confirm, toast, cx } from '../../core/ui.mjs';
import { secrets } from '../../core/secrets.mjs';
import { providers, saveProvider, dropProvider, localOnly, isLocal, usable, PRESETS } from '../../ai/providers.mjs';
import { USES, WHENS, rules, routeFor } from '../../ai/route.mjs';
import { UNITS, SPANS, usedIn, byDay } from '../../ai/limits.mjs';
import { embedder, embedSig, vectorCount, clearVectors } from '../../ai/embed.mjs';
import { personaList } from '../../ai/personas.mjs';
import { Frame, Lazy, short, num } from './kit.mjs';
import { hostName, EFFORTS, testAll, saveTest, pickModel, setModel, addProvider, editProvider, Trouble, signIn } from './model-edit.mjs';

const OFFICIAL = { id: 'warmth', preset: 'warmth', type: 'warmth', name: '官方芝芝 AI', model: 'warmth-basic', vision: true, tools: true };
// 官方的一定排第一個，就算設定檔裡沒有它
const connections = () => { const l = providers(), own = l.filter((p) => p.type !== 'warmth'); return [l.find((p) => p.type === 'warmth') || OFFICIAL, ...own]; };
const modelName = (p) => (p.type === 'warmth' ? PRESETS[0].models.find((m) => m.id === p.model)?.name || '基本' : p.model);
const canSay = (v) => (v === undefined ? html`<i class="is-dim">還沒測</i>` : v ? html`<${Icon} n="check" />可以` : html`<i class="is-dim">不行</i>`);
// 現在能不能用；不能用時說是哪個原因
function stateOf(p) {
  if (localOnly() && !isLocal(p)) return ['gray', '純本機模式停用中'];
  if (p.type === 'warmth') return me.value.signedIn ? ['ok', '可以用'] : ['warn', '要先登入餘溫'];
  return p.model ? ['ok', p.tested ? '可以用' : '接好了，還沒測'] : ['warn', '還沒選模型'];
}

// ---------- 內容會去哪裡 ----------
function Where() {
  const on = localOnly(), { provider: p } = routeFor({ use: 'chat' }), local = connections().filter((x) => isLocal(x) && x.model);
  const say = !p ? (on ? '還沒有接本機模型，芝芝改用離線規則' : '現在沒有接模型，芝芝用離線規則') : isLocal(p) ? `對話留在你的裝置，由「${p.name}」回答` : `對話內容會送到「${p.name}」`;
  // 預設的那個暫時不能用時，內容其實送到別的地方，要說清楚
  const def = connections().find((x) => x.id === settings.get('ai.default', 'warmth')), swap = p && def && def.id !== p.id && !usable(def) ? `預設的「${def.name}」${def.type === 'warmth' && !on ? '要先登入餘溫才能用' : '現在不能用'}，先由它代替。` : '';
  const sub = on ? `停用中：雲端模型、外面的 MCP 服務、需要連網的語音。${local.length ? '' : '接上本機模型就能照常聊天；'}新增、查詢、提醒、搜尋都不受影響，同步與備份照你自己的設定。` : '打開純本機模式後，AI 只用這台電腦或家裡網路的模型，內容不會送到外面。';
  return html`<section class=${cx('ag-where', on && 'is-on')}><${Icon} n=${on || (p && isLocal(p)) ? 'hard-drive' : p ? 'cloud' : 'cloud-off'} /><div><b>${say}</b><p>${swap}${sub}</p></div><label><span>純本機模式</span><${Toggle} on=${on} label="純本機模式" onChange=${(v) => settings.set('ai.localOnly', v)} /></label></section>`;
}

// ---------- 規格卡 ----------
function Spec({ p, def }) {
  const official = p.type === 'warmth', local = isLocal(p), [tone, state] = stateOf(p), use = usedIn('month', { only: p.id }), [busy, setBusy] = useState(''), [err, setErr] = useState(null), okNow = usable(p);
  const test = async () => { setBusy('準備中'); setErr(null); try { const r = await testAll(p, { onStep: setBusy }); saveTest(p, r); } catch (e) { setErr(e); } finally { setBusy(''); } };
  const pick = (e) => (official ? menu(e, PRESETS[0].models.map((m) => ({ label: m.name, hint: m.id === 'warmth-advanced' ? '比較會想，虹幣用得比較多' : '日常夠用，比較省', checked: m.id === p.model, run: () => saveProvider({ ...OFFICIAL, ...p, model: m.id }) }))) : pickModel(p, (m) => setModel(p, m)));
  const makeDefault = () => { settings.set('ai.default', p.id); toast(`預設改成「${p.name}」`, { icon: 'check' }); };
  const drop = async () => {
    const who = personaList({ all: true }).filter((x) => x.provider === p.id).map((x) => x.title), uses = USES.filter((u) => settings.peek('ai.route', {})[u.id] === p.id).map((u) => u.name), alone = p.secret && !providers().some((x) => x.id !== p.id && x.secret === p.secret);
    if (!(await confirm({ title: `移除「${p.name}」？`, text: [who.length && `${who.join('、')}會改用預設的模型。`, uses.length && `${uses.join('、')}也會改回預設。`, alone && '它的金鑰會一起刪掉，之後要用得重新貼一次。'].filter(Boolean).join('') || '之後可以再接回來。', ok: '移除', danger: true }))) return;
    if (alone) await secrets.remove(p.secret); dropProvider(p.id); if (settings.peek('ai.default') === p.id) settings.set('ai.default', 'warmth'); toast(`「${p.name}」已移除`);
  };
  const rows = [
    ['模型', html`<button type="button" class="ag-spec-m" onClick=${pick}><span>${modelName(p) || '選一個'}</span><${Icon} n="caret-down" /></button>`],
    ['一次能讀', p.reads ? `約 ${short(p.reads)} token` : official ? '由官方調整' : html`<i class="is-dim">服務沒有說</i>`],
    ['看圖', canSay(p.vision)], ['用工具', canSay(p.tools)],
    ['思考深度', official ? '由官方調整' : EFFORTS.find((x) => x.v === (p.effort || '')).label],
    ['回應時間', p.tested ? html`<b class="num">${(p.tested.ms / 1000).toFixed(1)}</b> 秒<i class="is-dim" title=${toDate(p.tested.at)?.toLocaleString('zh-TW')}>${fmtAgo(p.tested.at)}</i>` : html`<i class="is-dim">還沒測</i>`],
    ['費用', official ? '免費額度與虹幣（500 虹幣＝¥1）' : local ? '不用錢' : '由那個服務收'],
    ['這個月', use.calls ? html`<b class="num">${num(use.calls)}</b> 次${use.coins ? `、${num(use.coins)} 虹幣` : `、${short(use.chars)} 字`}` : html`<i class="is-dim">還沒用過</i>`]
  ];
  return html`<article class=${cx('ag-spec', def && 'is-def', !okNow && 'is-off')}><header><${Icon} n=${official ? 'cat' : local ? 'hard-drive' : 'plug'} /><div><h3>${p.name}</h3><small>${official ? '免自行配置 API Key' : hostName(p.base)}</small></div>${def ? html`<${Chip} on icon="check">預設</${Chip}>` : html`<${Btn} size="s" onClick=${makeDefault} disabled=${!okNow}>設為預設</${Btn}>`}</header>
    <dl>${rows.map(([k, v]) => html`<div key=${k}><dt>${k}</dt><dd>${v}</dd></div>`)}</dl>
    ${err && html`<${Trouble} e=${err} p=${p} />`}
    <footer><span class=${'ag-dot t-' + tone}>${busy ? html`<${Spinner} />${busy}` : state}</span>${official ? !me.value.signedIn && html`<${Btn} size="s" onClick=${signIn}>登入</${Btn}>` : null}${okNow && html`<${Btn} size="s" icon="gauge" disabled=${!!busy} title="送出三則很短的訊息，看回應時間、會不會用工具、看不看得懂圖" onClick=${test}>測試</${Btn}>`}
      ${!official && html`<${IconBtn} n="settings" size="s" label=${`「${p.name}」的設定`} onClick=${() => editProvider(p)} /><${IconBtn} n="dots-three" size="s" label="更多" onClick=${(e) => menu(e, [{ label: '移除', icon: 'trash', danger: true, run: drop }])} />`}</footer></article>`;
}
function Compare() {
  const list = connections(), def = settings.get('ai.default', 'warmth'), has = new Set(list.map((p) => p.preset)), ideas = PRESETS.filter((x) => x.id !== 'warmth' && !has.has(x.id)).slice(0, 5);
  return html`<div class="ag-specs">${list.map((p) => html`<${Spec} key=${p.id} p=${p} def=${p.id === def} />`)}
    ${list.length < 3 && html`<aside class="ag-add"><h3>接上自己的模型</h3><p>用你自己的金鑰，或電腦上的本機模型。</p><${List}>${ideas.map((x) => html`<${Row} key=${x.id} icon=${x.keyless ? 'hard-drive' : 'plug'} title=${x.name} sub=${x.keyless ? '內容不離開這台電腦' : x.note} onClick=${() => editProvider({ preset: x.id })} />`)}</${List}></aside>`}</div>`;
}

// ---------- 分工 ----------
function Uses() {
  const list = connections(), route = settings.get('ai.route', {}), set = (use, id) => settings.set('ai.route', { ...route, [use]: id || undefined }), n = embedSig.value, [count, setCount] = useState(0), eyes = list.filter((p) => p.embedModel);
  useEffect(() => { vectorCount().then(setCount, () => {}); }, [n.count]);
  const opts = (u) => [{ v: '', label: '跟著預設' }, ...list.map((p) => ({ v: p.id, label: p.name, sub: !usable(p) ? '現在不能用' : u === 'vision' && p.vision === false ? '看不懂圖' : modelName(p) }))];
  return html`<${Section} title="分工" note="沒有指定的就用預設"><div class="ag-uses">${USES.map((u) => html`<div key=${u.id}><${Icon} n=${u.icon} /><div><b>${u.name}</b><small>${u.sub}</small></div><${Select} size="s" label=${u.name + '用哪個模型'} value=${route[u.id] && list.some((p) => p.id === route[u.id]) ? route[u.id] : ''} options=${opts(u.id)} onChange=${(v) => set(u.id, v)} /></div>`)}
      <div><${Icon} n="waypoints" /><div><b>語意搜尋</b><small>${embedder() ? (n.error ? `上次沒有成功：${n.error}` : `已經讀懂 ${num(count)} 份內容`) : '用意思找，不只比對字'}</small></div>${eyes.length ? html`<${Select} size="s" label="語意搜尋用哪個模型" value=${route.embed || ''} options=${[{ v: '', label: '不用' }, ...eyes.map((p) => ({ v: p.id, label: p.embedModel, sub: p.name }))]} onChange=${async (v) => { set('embed', v); if (v !== route.embed && count) await clearVectors(); }} />` : html`<span class="cz-dim">先在連線設定填向量模型</span>`}</div></div>
    <label class="ag-line"><span>選到的連不上時，換下一個能用的<small>關掉的話會直接告訴你沒有成功，不會換到別的服務</small></span><${Toggle} on=${settings.get('ai.fallback', true)} label="自動換備用的模型" onChange=${(v) => settings.set('ai.fallback', v)} /></label>
    <label class="ag-line"><span>簡單的句子直接用規則做<small>像「明天三點開會」這種，不用等模型，也不花用量</small></span><${Toggle} on=${settings.get('ai.fast', true)} label="簡單的句子直接做" onChange=${(v) => settings.set('ai.fast', v)} /></label></${Section}>`;
}

// ---------- 規則：寫成一句看得懂的話 ----------
function Rule({ r, i, all, list, put }) {
  const w = WHENS.find((x) => x.v === r.when) || WHENS[0], edit = (patch) => put(all.map((x) => (x.id === r.id ? { ...x, ...patch } : x))), move = (d) => { const l = [...all]; l.splice(i, 1); l.splice(i + d, 0, r); put(l); }, gone = !list.some((p) => p.id === r.to);
  return html`<li class=${cx(r.on === false && 'is-off')}><${Toggle} size="s" on=${r.on !== false} label="使用這條規則" onChange=${(on) => edit({ on })} /><div class="ag-rule-s"><span>如果</span><${Select} size="s" label="條件" value=${r.when} options=${WHENS} onChange=${(when) => edit({ when, value: WHENS.find((x) => x.v === when).value })} />
      ${w.value !== undefined && html`<span class="ag-rule-n"><${Input} class="ag-rule-v" type=${w.unit ? 'number' : 'text'} value=${r.value} onInput=${(value) => edit({ value: w.unit ? +value || 0 : value })} placeholder=${w.placeholder} aria-label="條件內容" />${w.unit && html`<span>${w.unit}</span>`}</span>`}
      <span>就交給</span><${Select} size="s" label="交給哪個模型" value=${gone ? '' : r.to} placeholder="選一個" options=${list.map((p) => ({ v: p.id, label: p.name, sub: usable(p) ? modelName(p) : '現在不能用' }))} onChange=${(to) => edit({ to })} /></div>
    <${IconBtn} n="dots-three" size="s" label="這條規則" onClick=${(e) => menu(e, [i > 0 && { label: '往前移', icon: 'arrow-up', run: () => move(-1) }, i < all.length - 1 && { label: '往後移', icon: 'arrow-down', run: () => move(1) }, { label: '刪除', icon: 'trash', danger: true, run: () => { put(all.filter((x) => x.id !== r.id)); toast('已刪除規則', { action: { label: '復原', run: () => put(all) } }); } }])} /></li>`;
}
function Rules() {
  const all = rules(), list = connections(), put = (l) => settings.set('ai.rules', l), [text, setText] = useState(''), hit = useMemo(() => (text.trim() ? routeFor({ use: 'chat', text }) : null), [text, all, settings.get('ai.route', {}), settings.get('ai.default', 'warmth'), localOnly()]);
  const add = () => put([...all, { id: shortId(6), on: true, when: 'long', value: 6000, to: list.find((p) => p.id !== settings.peek('ai.default', 'warmth'))?.id || list[0].id }]);
  return html`<${Section} title="什麼時候換人" note="由上往下看，第一條符合的就用" action=${html`<${Btn} size="s" icon="plus" onClick=${add}>加規則</${Btn}>`}>
    ${all.length ? html`<ol class="ag-rules">${all.map((r, i) => html`<${Rule} key=${r.id} r=${r} i=${i} all=${all} list=${list} put=${put} />`)}</ol>` : html`<p class="ag-quiet">還沒有規則。例如「內容超過 6,000 字就交給能讀比較多的」、「附上的內容有 #私密 就交給本機模型」。</p>`}
    <div class="ag-guess"><${Input} icon="message-circle" value=${text} onInput=${setText} clear placeholder="打一句話，看會交給誰" aria-label="試算" />${hit && html`<p>${hit.provider ? html`交給 <b>${hit.provider.name}</b><span>${hit.why}</span>` : html`<b>沒有可以用的模型</b><span>芝芝會用離線規則處理</span>`}</p>`}</div></${Section}>`;
}

// ---------- 用量與上限 ----------
function Limit({ span }) {
  const L = settings.get('ai.limits', {}), mine = L[span.id] || {}, local = (id) => isLocal(providers().find((p) => p.id === id) || {}), used = usedIn(span.id, { skip: local }), set = (u, v) => settings.set('ai.limits', { ...L, [span.id]: { ...mine, [u]: Math.max(0, Math.round(+v || 0)) || undefined } });
  return html`<div class="ag-limit"><h4>${span.name}最多</h4>${UNITS.map((u) => { const max = mine[u.id], k = max ? Math.min(1, used[u.id] / max) : 0; return html`<label key=${u.id}><span>${u.name}</span><${Input} type="number" min="0" inputmode="numeric" value=${max || ''} placeholder="不限" onInput=${(v) => set(u.id, v)} /><small class=${cx(k >= 1 && 'is-full')}>用了 ${short(used[u.id])}${max ? html`<i style=${{ '--k': k }} />` : ''}</small></label>`; })}</div>`;
}
const chart = () => import('../../charts/bar.mjs').then((m) => m.BarChart);
function Usage() {
  const [unit, setUnit] = useState('calls'), [days, setDays] = useState(14), rows = byDay(days, unit), names = new Map(connections().map((p) => [p.id, p.name])), ids = [...new Set(rows.flatMap((r) => Object.keys(r).filter((k) => k !== 'day')))], total = rows.reduce((n, r) => n + ids.reduce((s, k) => s + (r[k] || 0), 0), 0), u = UNITS.find((x) => x.id === unit);
  const data = rows.map((r) => ({ day: r.day, ...Object.fromEntries(ids.map((k) => [k, r[k] || 0])) }));
  return html`<${Section} title="用量與上限" note="記在這台裝置"><div class="ag-use-h"><p>${total ? html`最近 ${days} 天 <b class="num">${short(total)}</b> ${u.unit}` : `最近 ${days} 天還沒用過`}${coins.value != null ? html`<span>虹幣剩 ${num(coins.value)}</span>` : ''}</p><${Seg} size="s" label="看什麼" value=${unit} onChange=${setUnit} options=${UNITS.map((x) => ({ v: x.id, label: x.name }))} /><${Seg} size="s" label="看多久" value=${days} onChange=${setDays} options=${[{ v: 14, label: '14 天' }, { v: 30, label: '30 天' }]} /></div>
    ${total > 0 && html`<div class="ag-card ag-use-c"><${Lazy} load=${chart} h=${200} data=${data} x="day" series=${ids.map((k) => ({ key: k, name: names.get(k) || '已移除的連線' }))} stacked unit=${u.unit} height=${200} legend=${ids.length > 1} table=${false} /></div>`}
    <div class="ag-limits">${SPANS.map((s) => html`<${Limit} key=${s.id} span=${s} />`)}</div><p class="cz-dim">到了上限就先停下來，不會繼續花。本機模型不算在裡面。</p></${Section}>`;
}

export default function Models({ base = '#/agents' }) {
  return html`<${Frame} base=${base} title="模型" wide actions=${html`<${Btn} kind="primary" icon="plus" onClick=${(e) => addProvider(e.currentTarget)}>接上模型</${Btn}>`}><div class="ag-stack ag-models"><${Where} /><${Compare} /><${Uses} /><${Rules} /><${Usage} /></div></${Frame}>`;
}
