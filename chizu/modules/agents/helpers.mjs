// 助手：內建的和自己做的。改內建的會另存一份蓋上去，隨時可以還原。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import {specialistIds} from '../../ai/specialists.mjs';
import { moduleList, isOn, regSig, tools as registry, titleOf } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { TONES, LENGTHS, LEADS, personaList, hiddenPersonas,showPersona, personaRaw, savePersona, resetPersona, copyData, builtinOf, needVars, scoped, scopeNames } from '../../ai/personas.mjs';
import { providers } from '../../ai/providers.mjs';
import { allSkills, skillFits } from '../../ai/skills.mjs';
import { Section, List, Row, Field, Input, Search, Area, Select, Seg, Toggle, Btn, IconBtn, Chip, sheet, toast, confirm } from '../../core/ui.mjs';
import { Face } from '../../core/ui/face.mjs';
import { setPersona } from '../chat/session.mjs';

const COLORS = ['#FFD66B', '#E9AF63', '#B8B0DF', '#9EC7D8', '#F3B8B0', '#A9CDB0', '#D9C7A3', '#8FB8DE'];
const talk = (id) => { setPersona(id); go('#/chat'); };
export function Helpers() {
  store.all('persona');
  const off=hiddenPersonas(),all=personaList({all:true}),[term,find]=useState(''),[group,choose]=useState('');
  const topic=p=>p.custom?'我的助手':specialistIds.has(p.id)?p.topic:'內建助手';
  const groups=['我的助手','內建助手',...new Set(all.filter(p=>specialistIds.has(p.id)).map(topic))];
  const words=term.toLowerCase().trim().split(/\s+/);
  const hits=all.filter(p=>(!group||topic(p)===group)&&words.every(w=>[p.title,p.desc,p.role,topic(p),...p.tips||[]].join(' ').toLowerCase().includes(w)));
  const line=p=>{
    const shown=!off.includes(p.id);
    return html`<${Row} key=${p.id} lead=${html`<${Face} persona=${p} size=${38} />`} title=${p.title}
      sub=${p.desc||p.role} onClick=${()=>edit(p.id)} end=${html`
        ${shown&&html`<${IconBtn} n="chat-circle-dots" label=${`和${p.title}說話`} onClick=${()=>talk(p.id)} />`}
        ${!p.custom&&p.id!=='chizu'&&html`<${Toggle} on=${shown} label=${`顯示${p.title}`} onChange=${on=>showPersona(p.id,on)} />`}`} />`;
  };
  return html`<${Section} title="助手" action=${html`<${Btn} size="s" icon="plus" onClick=${()=>edit(null)}>新增</${Btn}>`}>
    <div class="ag-workshop ag-helpers">
      <small>聊天選單顯示 ${all.filter(p=>!off.includes(p.id)).length} 位，共 ${all.length} 位。點名稱調整個性與工具。專項助手只查詢指定資料。</small>
      <${Search} value=${term} onInput=${find} placeholder="搜尋助手或用途"/>
      <div><${Select} label="助手分類" value=${group} onChange=${choose} options=${[{v:'',label:'全部分類'},...groups.map(v=>({v,label:v}))]}/>
        <small>${hits.length} 位助手</small></div>
      ${!hits.length&&html`<p class="cz-dim">這裡沒有符合的助手。可以換個關鍵字，或新增自己的助手。</p>`}
      ${groups.map(name=>{
        const list=hits.filter(p=>topic(p)===name);
        return list.length?html`<section key=${name}><h3>${name}</h3><${List}>${list.map(line)}</${List}></section>`:null;
      })}
    </div>
  </${Section}>`;
}
export const edit = (id, from) => sheet(({ close }) => html`<${Form} id=${id} from=${from} close=${close} />`, { title: id ? personaRaw(id)?.title : '新的助手', size: 'm' });

const flip = (l = [], v) => (l.includes(v) ? l.filter((x) => x !== v) : [...l, v]);
function Form({ id, from, close }) {
  regSig.value;
  const src = id ? personaRaw(id) : { title: '', icon: 'cat', color: COLORS[2], role: '', desc: '', nature: '', prompt: '', greeting: '', tools: { mode: 'all' }, ...from }, [p, set] = useState(() => copyData(src)), up = (x) => set((o) => ({ ...o, ...x })), built = builtinOf(id), voice = p.voice || {}, t = p.tools || { mode: 'all' };
  const mods = moduleList().filter((m) => isOn(m.id) && m.id !== 'chat' && [...registry.values()].some((x) => x.module === m.id)), vars = needVars(p), skills = allSkills().filter((s) => s.on !== false && skillFits(s, id || '')), places = [...store.all('space', { archived: false }).map((o) => ['spaces', o]), ...store.all('project', { archived: false }).map((o) => ['projects', o])], tags = [...new Set(store.everything().flatMap((o) => o.tags || []))].slice(0, 40), sc = p.scope || { mode: 'all' };
  const save = () => { const d = { ...p, title: p.title.trim(), desc: (p.desc || '').trim() || p.role || '' }; if (id) savePersona(id, d); else store.create('persona', d, { label: `新增助手「${d.title}」` }); toast('存好了', { tone: 'ok' }); close(); };
  const drop = async () => { if (built) { resetPersona(id); toast('還原了', { undo: true }); return close(); } if (await confirm({ title: `刪掉「${src.title}」？`, text: '對話紀錄會留著。', ok: '刪掉', danger: true })) { store.remove(id, { label: `刪掉助手「${src.title}」` }); close(); } };
  return html`<div class="cz-form ag-form"><div class="ag-who"><${Face} persona=${{ id: id || 'new', icon: p.icon, color: p.color }} size=${56} /><${Input} value=${p.title} placeholder="名字" aria-label="名字" onInput=${(title) => up({ title })} /></div>
    ${!built && html`<div class="ag-colors" role="radiogroup" aria-label="顏色">${COLORS.map((c) => html`<button type="button" key=${c} role="radio" aria-checked=${p.color === c} aria-label=${c} style=${{ background: c }} onClick=${() => up({ color: c })} />`)}</div>`}
    <${Field} label="負責什麼"><${Input} value=${p.role} placeholder="例如：旅行規劃" aria-label="負責什麼" onInput=${(role) => up({ role })} /></${Field}><${Field} label="做法" hint=${id === 'chizu' ? '芝芝會用全部功能，這裡可以再補充' : '寫給助手看，愈具體愈好'}><${Area} rows=${4} value=${p.prompt} aria-label="做法" onInput=${(prompt) => up({ prompt })} /></${Field}><${Field} label="個性"><${Area} rows=${2} value=${p.nature || ''} aria-label="個性" onInput=${(nature) => up({ nature })} /></${Field}>
    ${vars.length > 0 && html`<${Section} title="要填的">${vars.map((n) => html`<${Field} key=${n} label=${n}><${Input} value=${(p.vars || []).find((v) => v.name === n)?.value || ''} aria-label=${n} onInput=${(value) => up({ vars: [...(p.vars || []).filter((v) => v.name !== n), { name: n, value }] })} /></${Field}>`)}</${Section}>`}
    <${List}>${[['語氣', 'tone', TONES, 'warm'], ['長短', 'length', LENGTHS, 'mid'], ['主動', 'lead', LEADS, 'wait']].map(([label, k, list, d]) => html`<${Field} key=${k} row label=${label}><${Select} size="s" label=${label} value=${voice[k] || d} options=${list.map(({ v, label: l }) => ({ v, label: l }))} onChange=${(v) => up({ voice: { ...voice, [k]: v } })} /></${Field}>`)}<${Field} row label="模型"><${Select} size="s" label="模型" value=${p.provider || ''} options=${[{ v: '', label: '自動' }, ...providers().filter(x=>x.model||x.type==='warmth').map((x) => ({ v: x.id, label: x.name }))]} onChange=${(v) => up({ provider: v || null })} /></${Field}></${List}>
    ${t.limited?html`<${Field} label="只讀查詢" hint="另可查詢工具和技能，不能修改紀錄、轉交任務或讀取其他應用的畫面。">
      <div class="ag-chips">${(builtinOf(id)?.tools.names||t.names||[]).map(n=>html`<${Chip} key=${n} on=${t.names.includes(n)} onClick=${()=>up({tools:{...t,names:flip(t.names,n)}})}>${registry.get(n)?.title||n}</${Chip}>`)}</div>
    </${Field}>`:html`
    <${Field} label="能用的功能"><${Seg} label="能用的功能" value=${t.mode || 'all'} onChange=${(mode) => up({ tools: { ...t, mode, modules: t.modules || [] } })} options=${[{ v: 'all', label: '全部' }, { v: 'pick', label: '指定' }, { v: 'none', label: '只聊天' }]} />${t.mode === 'pick' && html`<div class="ag-chips">${mods.map((m) => html`<${Chip} key=${m.id} on=${t.modules?.includes(m.id)} icon=${m.icon} onClick=${() => up({ tools: { ...t, modules: flip(t.modules, m.id) } })}>${m.name}</${Chip}>`)}</div>`}</${Field}>`}
    <${Field} label="能讀的內容" hint=${scoped(p) && !scopeNames(p).length ? '還沒選，目前什麼都讀不到' : ''}><${Seg} label="能讀的內容" value=${sc.mode || 'all'} onChange=${(mode) => up({ scope: { ...sc, mode } })} options=${[{ v: 'all', label: '全部' }, { v: 'pick', label: '指定' }]} />${sc.mode === 'pick' && html`<div class="ag-chips">${places.map(([k, o]) => html`<${Chip} key=${o.id} on=${sc[k]?.includes(o.id)} onClick=${() => up({ scope: { ...sc, [k]: flip(sc[k], o.id) } })}>${titleOf(o)}</${Chip}>`)}${tags.map((x) => html`<${Chip} key=${'#' + x} on=${sc.tags?.includes(x)} onClick=${() => up({ scope: { ...sc, tags: flip(sc.tags, x) } })}>#${x}</${Chip}>`)}${!places.length && !tags.length && html`<p class="cz-dim">還沒有空間、專案或標籤。</p>`}</div>`}</${Field}>
    ${skills.length > 0 && html`<${Field} label="技能" hint="都不選就是全部"><div class="ag-chips">${skills.map((s) => html`<${Chip} key=${s.id} on=${p.skills?.includes(s.id)} onClick=${() => up({ skills: flip(p.skills, s.id) })}>${s.title}</${Chip}>`)}</div></${Field}>`}
    <footer class="cz-out-f">${id && (!built || src.changed) && html`<${Btn} kind="plain" onClick=${drop}>${built ? '還原' : '刪掉'}</${Btn}>`}${id && html`<${Btn} kind="plain" onClick=${() => { close(); edit(null, { ...copyData(p), title: p.title + ' 2' }); }}>複製</${Btn}>`}<span class="sp" /><${Btn} kind="primary" disabled=${!p.title?.trim()} onClick=${save}>儲存</${Btn}></footer></div>`;
}
