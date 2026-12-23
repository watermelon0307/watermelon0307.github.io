// 做一份模板：先選要存什麼、再選哪一個，然後在同一頁調整：包含哪些、個人的字怎麼換、要填的空。右邊一直看得到成品。
import { html, useEffect, useMemo, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { has } from '../../core/find.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Btn, Icon, List, Row, Options, Select, Field, Input, Area, TagField, Search, Empty, Note, Skeleton, Tile, toast, pickIcon, useMore } from '../../core/ui.mjs';
import { TYPES, typeOf, holesIn } from './format.mjs';
import { KINDS, ownFiles } from './kinds.mjs';
import { findPersonal, applyPersonal, cleanName, countWord, actsFor, ACTS, SORTS } from './personal.mjs';
import { findItem } from './all.mjs';
import { names } from './tools.mjs';
import { Big } from './look.mjs';
import { trouble } from './share.mjs';

function PickType({ onPick }) { return html`<div class="tp-ask"><h2>要把什麼存起來？</h2><${Options} label="種類" cols=${3} value="" onChange=${onPick} options=${TYPES.map((t) => ({ v: t.id, label: t.name, icon: t.icon, sub: t.hint }))} /></div>`; }
function PickOne({ type, onPick, onBack }) {
  const T = typeOf(type), [list, set] = useState(null), [q, setQ] = useState(''), pane = usePane(); useEffect(() => { let on = true; set(null); Promise.resolve(KINDS[type].list()).then((l) => on && set(l), (e) => { trouble(e); if (on) set([]); }); return () => { on = false; }; }, [type]);
  const found = (list || []).filter((x) => !q || has(`${x.title} ${x.sub}`, q)), [n, tail] = useMore(found.length, 60), home = { page: '#/notes', database: '#/database', agent: '#/agents', flow: '#/flow', journal: '#/journal', form: '#/forms', app: '#/genesis', home: '#/today', widget: '#/today', space: '#/spaces' }[type];
  return html`<div class="tp-ask"><header><h2>哪一個${T.name}？</h2><${Btn} size="s" kind="plain" onClick=${onBack}>換一種</${Btn}></header>${!list ? html`<${Skeleton} lines=${5} />` : !list.length ? html`<${Empty} small icon=${T.icon} title=${`還沒有${T.name}可以存`} text="先做一個，用得順手再回來存成模板。" action=${html`<${Btn} onClick=${() => pane.go(home)}>去看看</${Btn}>`} />` : html`${list.length > 8 && html`<${Search} value=${q} onInput=${setQ} placeholder=${`找${T.name}`} />`}${found.length ? html`<${List}>${found.slice(0, n).map((x) => html`<${Row} key=${x.id} icon=${x.icon || T.icon} title=${x.title} sub=${x.sub} onClick=${() => onPick(x.id)} />`)}</${List}>${tail}` : html`<${Empty} small icon="search" title=${`沒有「${q}」`} />`}`}</div>`;
}
/** 一個找到的字怎麼處理 */
const Found = ({ f, act, onAct }) => html`<li><${Icon} n=${SORTS[f.sort].icon} size=${18} title=${SORTS[f.sort].name} /><span><b>${f.text}</b>${f.count > 1 && html`<small>出現 ${f.count} 次</small>`}</span><${Select} size="s" label=${`「${f.text}」怎麼處理`} value=${act} options=${actsFor(f.sort).map((a) => ({ v: a, label: ACTS[a] }))} onChange=${onAct} /></li>`;

function Editor({ type, got, old, onBack }) {
  const pane = usePane(), T = typeOf(type), [meta, setMeta] = useState(() => ({ title: old?.title || cleanName(got.title, findPersonal(got.body(new Set(got.parts.filter((p) => p.on).map((p) => p.id))), names())) || got.title || '', desc: old?.desc || got.desc || '', icon: old?.icon || got.icon || T.icon, tags: old?.tags || got.tags || [] })), set = (p) => setMeta((m) => ({ ...m, ...p }));
  const [on, setOn] = useState(() => new Set(got.parts.filter((p) => p.on).map((p) => p.id))), [acts, setActs] = useState({}), [words, setWords] = useState([]), [word, setWord] = useState(''), [edits, setEdits] = useState({}), [busy, setBusy] = useState(false), [bad, setBad] = useState('');
  const raw = useMemo(() => { try { return got.body(on); } catch (e) { return { bad: e.message }; } }, [got, on]), who = useMemo(names, []), found = useMemo(() => [...words.map((w) => ({ id: 'word|' + w, sort: 'word', text: w, count: countWord(raw, w), act: 'var' })), ...findPersonal(raw, who).filter((f) => !words.includes(f.text))], [raw, words]);
  const made = useMemo(() => applyPersonal(raw, found, acts, old?.vars || []), [raw, found, acts]), used = useMemo(() => holesIn(made.body), [made]), vars = made.vars.filter((v) => used.has(v.id)).map((v) => ({ ...v, ...edits[v.id] })), t = useMemo(() => ({ type, body: made.body }), [made]);
  const leak = found.find((f) => (acts[f.id] || f.act) !== 'keep' && `${meta.title}\n${meta.desc}\n${meta.tags.join('\n')}`.includes(f.text));
  const flip = (id) => setOn((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; }), addWord = () => { const w = word.trim(); if (!w) return; if (!countWord(raw, w)) return toast(`內容裡沒有「${w}」`, { tone: 'warn' }); setWords((l) => [...new Set([...l, w])]); setWord(''); };
  const save = async () => { if (!meta.title.trim()) return setBad('幫模板取個名字'); if (type === 'home' && !made.body.items?.length) return setBad('至少留一個小工具'); setBusy(true); try { const data = { ...meta, title: meta.title.trim(), desc: meta.desc.trim(), type, vars, body: await ownFiles(made.body) }, o = old ? store.update(old.id, data, { label: `修改模板「${data.title}」` }) : store.create('template', { ...data, files: {}, from: null }, { label: `存成模板「${data.title}」` }); toast(old ? '改好了' : '存好了，下次直接拿來用', { tone: 'ok' }); pane.go('#/templates/' + (old?.id || o.id), { replace: true }); } catch (e) { trouble(e); setBusy(false); } };
  return html`<div class="tp-make"><div class="tp-form2">
    <div class="tp-name"><button type="button" aria-label="換圖示" title="換圖示" onClick=${async (e) => { const n = await pickIcon(e.currentTarget, meta.icon); if (n) set({ icon: n }); }}><${Tile} n=${meta.icon} tone=${T.tone} size=${52} /></button><${Field} label="名稱" error=${bad} hint=${leak ? `名稱、說明或標籤裡還有「${leak.text}」` : undefined}><${Input} value=${meta.title} onInput=${(v) => { set({ title: v }); setBad(''); }} maxlength="80" placeholder=${`例如：我的${T.name}`} /></${Field}></div>
    ${got.parts.length > 0 && html`<${Field} label="要包含什麼"><div class="tp-parts">${got.parts.map((p) => html`<button type="button" key=${p.id} role="checkbox" aria-checked=${on.has(p.id)} class=${on.has(p.id) ? 'is-on' : ''} onClick=${() => flip(p.id)}><${Icon} n=${on.has(p.id) ? 'check' : 'plus'} size=${16} />${p.label}</button>`)}</div></${Field}>`}
    <${Field} label="只跟你有關的字" hint=${found.length ? '換掉之後，給別人用也不會看到你的資料。' : '沒有找到電話、信箱、人名這類的字。'}>${found.length > 0 && html`<ul class="tp-found">${found.map((f) => html`<${Found} key=${f.id} f=${f} act=${acts[f.id] || f.act} onAct=${(a) => setActs((o) => ({ ...o, [f.id]: a }))} />`)}</ul>`}<div class="tp-word"><${Input} value=${word} onInput=${setWord} onEnter=${addWord} placeholder="還有別的字要換？打在這裡" /><${Btn} onClick=${addWord} disabled=${!word.trim()}>加入</${Btn}></div></${Field}>
    ${vars.length > 0 && html`<${Field} label="用的時候要填的"><ul class="tp-vars">${vars.map((v) => html`<li key=${v.id}><${Input} value=${v.label} onInput=${(x) => setEdits((o) => ({ ...o, [v.id]: { ...o[v.id], label: x } }))} label="這一格叫什麼" /><${Input} value=${v.default} onInput=${(x) => setEdits((o) => ({ ...o, [v.id]: { ...o[v.id], default: x } }))} placeholder="沒填就用這個" label="預設的字" /></li>`)}</ul></${Field}>`}
    <${Field} label="說明"><${Area} value=${meta.desc} onInput=${(v) => set({ desc: v })} rows=${2} maxlength="500" placeholder="什麼時候會用到、怎麼用" /></${Field}><${Field} label="標籤"><${TagField} value=${meta.tags} onChange=${(tags) => set({ tags })} /></${Field}>
    <div class="tp-save"><${Btn} kind="primary" block busy=${busy} disabled=${!!raw.bad} onClick=${save}>${old ? '存好' : '存成模板'}</${Btn}></div></div>
    <aside class="tp-see" aria-label="預覽">${raw.bad ? html`<${Note} tone="bad">${raw.bad}</${Note}>` : html`<${Big} t=${t} vars=${vars} values=${{}} />`}</aside></div>`;
}
export function Make({ edit, query = {} }) {
  const pane = usePane(), old = edit ? store.get(edit) : null, [type, setType] = useState(old?.type || (KINDS[query.type] ? query.type : '')), [src, setSrc] = useState(query.id || ''), [got, setGot] = useState(null), [bad, setBad] = useState('');
  useEffect(() => { let live = true; setBad(''); setGot(null); if (old) { setGot({ title: old.title, desc: old.desc, icon: old.icon, tags: old.tags, parts: [], body: () => old.body }); return; }
    if (query.from) { findItem(query.from).then(async (x) => { const t = x && (await x.get()); if (!live) return; if (!t || !KINDS[t.type] || t.body.source || t.body.made) return setBad('這一份沒辦法直接改，先用它做一個，再存成模板。'); setType(t.type); setSrc(query.from); setGot({ title: `${x.title}（我的）`, desc: x.desc, icon: x.icon, tags: x.tags, parts: [], body: () => structuredClone(t.body) }); }).catch((e) => live && setBad(e.message)); return () => { live = false; }; }
    if (type && src) Promise.resolve().then(() => KINDS[type].read(src)).then((g) => live && setGot(g), (e) => { console.warn(e); if (live) setBad(e.message); }); return () => { live = false; }; }, [type, src, edit]);
  const back = () => { if (old || query.id || query.from) return pane.back('#/templates'); if (src) { setSrc(''); return; } if (type) { setType(''); return; } pane.back('#/templates'); };
  return html`<${Page} class="tp tp-page" title=${old ? '修改模板' : '做一份模板'} back=${back} wide=${!!got}>${bad ? html`<${Empty} icon="triangle-alert" title="讀不到這個東西" text=${bad} action=${html`<${Btn} onClick=${() => { setBad(''); setSrc(''); if (query.from) pane.go('#/templates'); }}>選別的</${Btn}>`} />` : !type && !query.from ? html`<${PickType} onPick=${setType} />` : !src && !old && !query.from ? html`<${PickOne} type=${type} onPick=${setSrc} onBack=${() => setType('')} />` : got ? html`<${Editor} key=${src + type} type=${type} got=${got} old=${old} />` : html`<${Skeleton} lines=${8} />`}</${Page}>`;
}
