// 一位助手的頁面：像認識一個人。上面是樣子、名字和他會說的第一句話，中間是個性與提示詞，下面是他看得到什麼、能做什麼；旁邊可以直接試聊。
import { html, useState, useRef } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { settings } from '../../core/settings.mjs';
import { blobs } from '../../core/blobs.mjs';
import { store } from '../../core/store.mjs';
import { Icon, Btn, Chip, Area, Input, Seg, EditText, Empty, ColorDots, popover, pickIcon, pickFiles, sheet, confirm, toast, copyText, cx } from '../../core/ui.mjs';
import { personaRaw, savePersona, resetPersona, AUTO_VARS, TONES, LENGTHS, LEADS, needVars, promptOf } from '../../ai/personas.mjs';
import { Frame, Portrait, Lines, talkTo, fail } from './kit.mjs';
import { duplicate, exportPersona } from './persona-file.mjs';
import { Fact, scopeText, ScopeEdit, toolsText, ToolsEdit, skillsText, SkillsEdit, modelText, ModelEdit } from './persona-parts.mjs';
import { TryOut } from './try.mjs';

// ---------- 樣子 ----------
function Looks({ p, save }) {
  const edit = (e) => { const at = e.currentTarget; popover(at, ({ close }) => html`<div class="ag-looks"><h4>底色</h4><${ColorDots} value=${p.color} onChange=${(color) => { save({ color }, 'color'); }} />
    <div class="ag-adds"><${Btn} size="s" icon="smile" onClick=${async () => { close(); const v = await pickIcon(at, p.icon); if (v) save({ icon: v, avatar: null }, 'icon'); }}>換圖示</${Btn}><${Btn} size="s" icon="image" onClick=${async () => { close(); try { const [f] = await pickFiles({ accept: 'image/*' }) || []; if (f) save({ avatar: await blobs.put(f, { name: f.name }) }, 'avatar'); } catch (x) { fail(x); } }}>用照片</${Btn}>${p.avatar && html`<${Btn} size="s" kind="plain" onClick=${() => { save({ avatar: null }, 'avatar'); close(); }}>拿掉照片</${Btn}>`}</div></div>`, { width: 300 }); };
  return html`<button type="button" class="ag-face-b" aria-label="換頭像" onClick=${edit}><${Portrait} p=${p} size=${96} mood="happy" /><i><${Icon} n="pencil" /></i></button>`;
}
function Hello({ p, save }) {
  return html`<header class="ag-hi"><${Looks} p=${p} save=${save} /><div class="ag-hi-n"><${EditText} tag="h2" value=${p.title} placeholder="取個名字" onSave=${(title) => title && save({ title: title.slice(0, 24) }, 'title')} /><p><${EditText} value=${p.role} placeholder="他是做什麼的" onSave=${(role) => save({ role: role.slice(0, 24) }, 'role')} /></p><p class="ag-hi-d"><${EditText} value=${p.desc} placeholder="一句話介紹他" onSave=${(desc) => save({ desc: desc.slice(0, 80) }, 'desc')} /></p></div>
    <div class="ag-say"><${Area} rows=${1} value=${p.greeting || ''} onInput=${(greeting) => save({ greeting }, 'greeting')} placeholder="打開對話時他會先說什麼" aria-label="開場白" /></div></header>`;
}
// ---------- 個性 ----------
const SAY = { '': '有，明天 14:00 在三樓會議室開會。', warm: '有喔，明天下午兩點，在三樓會議室。記得先吃點東西再去。', plain: '有。14:00，三樓。', play: '有，14:00 在三樓。先把咖啡準備好。', formal: '明日 14:00 於三樓會議室有一場會議。' };
const more = { long: ' 是和設計組的週會，預計一小時；開完到 16:00 之前沒有別的安排，可以留來整理紀錄。', tip: ' 對了，議程還沒附上，要我提醒主辦的人嗎？' };
function Nature({ p, save }) {
  const v = p.voice || {}, put = (patch) => save({ voice: { ...v, ...patch } }, 'voice'), opt = (list) => [{ v: '', label: '不指定' }, ...list.filter((x) => x.v !== 'mid')];
  return html`<section class="ag-sec"><h2>個性</h2><div class="ag-chat" aria-hidden="true"><q>明天有會嗎？</q><q>${SAY[v.tone || '']}${v.length === 'long' ? more.long : ''}${v.lead === 'tip' ? more.tip : ''}</q><small>大概會像這樣</small></div>
    <div class="ag-voice"><span>說話</span><${Seg} label="說話方式" value=${v.tone || ''} options=${opt(TONES)} onChange=${(tone) => put({ tone })} /><span>長短</span><${Seg} label="回答長短" value=${v.length === 'mid' ? '' : v.length || ''} options=${opt(LENGTHS)} onChange=${(length) => put({ length })} /><span>主動</span><${Seg} label="主動程度" value=${v.lead || ''} options=${opt(LEADS)} onChange=${(lead) => put({ lead })} /></div>
    <${Area} rows=${2} value=${p.nature || ''} onInput=${(nature) => save({ nature }, 'nature')} placeholder="想再多說一點他的個性：喜歡用比喻、講到興奮會離題、從不說「加油」……" aria-label="個性補充" /></section>`;
}
// ---------- 提示詞 ----------
function Prompt({ p, save }) {
  const ta = useRef(), need = needVars(p), val = (n) => (p.vars || []).find((v) => v.name === n)?.value || '';
  const insert = (name) => { const el = ta.current, a = el?.selectionStart ?? (p.prompt || '').length, b = el?.selectionEnd ?? a, t = `{{${name}}}`, s = p.prompt || ''; save({ prompt: s.slice(0, a) + t + s.slice(b) }, 'prompt'); setTimeout(() => { el?.focus(); el?.setSelectionRange(a + t.length, a + t.length); }); };
  const setVar = (name, value) => save({ vars: [...(p.vars || []).filter((v) => v.name !== name), { name, value }] }, 'var' + name);
  const show = () => { const t = promptOf(p) || '（沒有另外交代，照芝芝平常的方式）'; sheet(() => html`<div class="ag-full"><pre>${t}</pre><footer class="ag-foot"><span class="cz-dim">${t.length} 字</span><span class="sp" /><${Btn} icon="copy" onClick=${async () => (await copyText(t)) && toast('已複製')}>複製</${Btn}></footer></div>`, { title: '實際交給模型的內容', sub: '變數已經換好；App 另外會附上現在時間、可以用的功能與安全守則', size: 'm' }); };
  return html`<section class="ag-sec"><h2>怎麼做事<${Btn} size="s" kind="plain" onClick=${show}>看完整內容</${Btn}></h2>
    <${Area} rows=${5} max=${460} areaRef=${ta} value=${p.prompt || ''} onInput=${(prompt) => save({ prompt }, 'prompt')} placeholder="他負責什麼、先做什麼再做什麼、交出什麼樣子、什麼不能做" aria-label="提示詞" />
    <div class="cz-chips ag-vars"><small>放進變數</small>${AUTO_VARS.map((v) => html`<${Chip} key=${v.name} title=${v.sub} onClick=${() => insert(v.name)}>${v.name}</${Chip}>`)}<small>也可以自己寫 {{考試日期}}</small></div>
    ${need.length > 0 && html`<div class="ag-fill">${need.map((n) => html`<label key=${n}><span>${n}</span><${Input} value=${val(n)} onInput=${(v) => setVar(n, v)} placeholder="填在這裡" /></label>`)}</div>`}</section>`;
}
// ---------- 整頁 ----------
export default function PersonaPage({ route, base = '#/agents' }) {
  const id = route.path[1], pane = usePane(), p = personaRaw(id), [tab, setTab] = useState('about'), [open, setOpen] = useState(''), wide = pane.size === 'wide';
  if (!p) return html`<${Frame} title="助手" base=${base}><${Empty} icon="users-three" title="找不到這位助手" text="可能已經刪掉了。到垃圾桶找找看，30 天內都能放回來。" action=${html`<${Btn} onClick=${() => pane.go('#/agents')}>看所有助手</${Btn}>`} /></${Frame}>`;
  const save = (patch, key) => savePersona(id, patch, { merge: `persona:${id}:${key}` }), off = settings.get('ai.personas.off', []), hidden = off.includes(id);
  const fact = (k, icon, label, text, body) => html`<${Fact} icon=${icon} label=${label} text=${text} open=${open === k} onToggle=${() => setOpen(open === k ? '' : k)}>${body}</${Fact}>`;
  const more = () => [
    { label: '複製一位', icon: 'copy', run: () => { const o = duplicate(id); pane.go('#/agents/persona/' + o.id); toast(`已複製成「${o.title}」`, { undo: true }); } },
    { label: '匯出', icon: 'download', hint: '不含金鑰與連線', run: () => exportPersona(id) },
    id !== 'chizu' && { label: hidden ? '放回名單' : '從名單收起來', icon: hidden ? 'eye' : 'eye-closed', run: () => { settings.set('ai.personas.off', hidden ? off.filter((x) => x !== id) : [...off, id]); toast(hidden ? '已放回名單' : '收起來了，聊天時不會列出來。這一頁隨時可以放回', { icon: 'check' }); } }, '-',
    p.custom ? { label: '刪除', icon: 'trash', danger: true, run: () => { store.remove(id, { label: `刪除「${p.title}」` }); pane.go('#/agents'); toast(`「${p.title}」已移到垃圾桶`, { undo: true }); } }
      : { label: '還原成原本的樣子', icon: 'undo', disabled: !p.changed, run: reset }
  ];
  const reset = async () => { if (await confirm({ title: `把「${p.title}」還原成原本的樣子？`, text: '你改過的名字、個性、提示詞和工具範圍都會變回內建的設定。', ok: '還原' })) { resetPersona(id); toast('已還原', { undo: true }); } };
  const about = html`<div class="ag-about"><${Hello} p=${p} save=${save} />
    ${p.changed && html`<p class="ag-changed">你改過這位助手。<button type="button" class="cz-link" onClick=${reset}>還原成原本的樣子</button></p>`}
    <${Nature} p=${p} save=${save} /><${Prompt} p=${p} save=${save} />
    <div class="ag-facts">${fact('scope', 'library', '看得到', scopeText(p), html`<${ScopeEdit} p=${p} save=${save} />`)}${fact('tools', 'wrench', '能做到', toolsText(p), html`<${ToolsEdit} p=${p} save=${save} />`)}${fact('skills', 'graduation-cap', '會的技能', skillsText(p), html`<${SkillsEdit} p=${p} base=${base} />`)}${fact('model', 'brain', '用的模型', modelText(p), html`<${ModelEdit} p=${p} save=${save} base=${base} />`)}</div>
    <section class="ag-sec"><h2>可以這樣跟他說</h2><${Lines} label="範例句子" value=${p.tips || []} onChange=${(tips) => save({ tips }, 'tips')} placeholder="例如：把這份會議紀錄變成待辦" /></section></div>`;
  const chat = html`<${TryOut} key=${id} p=${p} tips=${(p.tips || []).filter((t) => t.trim())} base=${base} />`;
  return html`<${Frame} base=${base} title=${p.title} wide class="ag-per" more=${more} actions=${html`<${Btn} kind="primary" icon="message-circle" onClick=${() => talkTo(id)}>${pane.size === 'narrow' ? '聊聊' : '跟他說'}</${Btn}>`}
    tabs=${!wide && html`<${Seg} block value=${tab} onChange=${setTab} label="助手" options=${[{ v: 'about', label: '認識他' }, { v: 'try', label: '試聊' }]} />`}>
    <div class=${cx('ag-per-g', pane.size)}>${wide ? html`${about}${chat}` : tab === 'about' ? about : chat}</div></${Frame}>`;
}
