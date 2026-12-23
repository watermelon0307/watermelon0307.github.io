// 助手的新增、複製、匯出、匯入。匯出檔不含連線與金鑰，也不含只在這台裝置有意義的資料夾、檔案編號與照片。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { PERMS } from '../../core/registry.mjs';
import { sheet, toast, pickFiles, download, Btn, Row, List, Area, Toggle, Field, Clamp, Note } from '../../core/ui.mjs';
import { personaList, personaRaw, copyData, PERSONAS } from '../../ai/personas.mjs';
import { allSkills, saveSkill } from '../../ai/skills.mjs';
import { complete } from '../../ai/agent.mjs';
import { aiReady } from '../../ai/providers.mjs';
import { Portrait, fail } from './kit.mjs';

const FORMAT = 'chizu.persona', open = (pane, id) => pane.go('#/agents/persona/' + id);
const freeTitle = (t) => { const used = new Set(personaList({ all: true }).map((p) => p.title)); if (!used.has(t)) return t; for (let i = 2; ; i++) if (!used.has(`${t} ${i}`)) return `${t} ${i}`; };
const make = (data, label = '新增助手') => store.create('persona', { icon: 'smile', color: '#FFD66B', ...data, title: freeTitle(String(data.title || '新的助手').slice(0, 24)) }, { label });

export function duplicate(id) {
  const p = personaRaw(id), o = make(copyData(p), `複製「${p.title}」`);
  allSkills().filter((s) => s.who?.includes(id)).forEach((s) => saveSkill(s.id, { who: [...s.who, o.id] }));
  return o;
}
// ---------- 匯出 ----------
export function toFile(p) {
  const d = copyData(p), skills = allSkills().filter((s) => !s.builtin && s.who?.includes(p.id)).map(({ title, desc, body }) => ({ title, desc, body }));
  ['provider', 'refs', 'avatar', 'spaceId', 'folderId', 'props', 'pinned', 'archived', 'locked', 'visibility', 'source', 'cover', 'tags'].forEach((k) => delete d[k]);
  if (d.tools) d.tools = { mode: d.tools.mode, modules: d.tools.modules, names: d.tools.names, perms: d.tools.perms };
  if (d.scope) d.scope = d.scope.tags?.length ? { mode: 'pick', tags: d.scope.tags } : undefined;
  return JSON.stringify({ format: FORMAT, v: 1, persona: d, skills }, null, 2);
}
export function exportPersona(id) { const p = personaRaw(id); download(toFile(p), `${p.title}.persona.json`, 'application/json'); toast('已匯出。裡面沒有金鑰和連線設定'); }
// ---------- 匯入 ----------
const str = (v, n) => (typeof v === 'string' ? v.slice(0, n) : ''), list = (v, n = 40) => (Array.isArray(v) ? v.filter((x) => typeof x === 'string').slice(0, n) : []);
export function fromFile(text) {
  let j; try { j = JSON.parse(text); } catch { throw new Error('這不是芝芝匯出的助手檔（讀不出 JSON）'); }
  const p = j?.persona; if (j?.format !== FORMAT || !p || typeof p !== 'object') throw new Error('這不是芝芝匯出的助手檔');
  const perms = list(p.tools?.perms).filter((k) => PERMS[k]);
  return {
    data: { title: str(p.title, 24) || '匯入的助手', icon: /^[a-z0-9-]{2,40}$/.test(p.icon || '') ? p.icon : 'smile', color: /^#[0-9a-f]{6}$/i.test(p.color || '') ? p.color : '#FFD66B', role: str(p.role, 24), desc: str(p.desc, 80), nature: str(p.nature, 600), prompt: str(p.prompt, 12000), greeting: str(p.greeting, 200), tips: list(p.tips, 8).map((t) => t.slice(0, 80)),
      voice: { tone: str(p.voice?.tone, 12), length: str(p.voice?.length, 12), lead: str(p.voice?.lead, 12) }, vars: (Array.isArray(p.vars) ? p.vars : []).slice(0, 30).map((v) => ({ name: str(v?.name, 40), value: str(v?.value, 2000) })).filter((v) => v.name),
      tools: { mode: ['all', 'pick', 'none'].includes(p.tools?.mode) ? p.tools.mode : 'none', modules: list(p.tools?.modules, 120), names: list(p.tools?.names, 200), perms: perms.length ? perms : Object.keys(PERMS) }, scope: list(p.scope?.tags).length ? { mode: 'pick', tags: list(p.scope.tags) } : undefined },
    skills: (Array.isArray(j.skills) ? j.skills : []).slice(0, 20).map((s) => ({ title: str(s?.title, 80), desc: str(s?.desc, 400), body: str(s?.body, 60000) })).filter((s) => s.title && s.body)
  };
}
function Preview({ got, close, pane }) {
  const { data, skills } = got, [all, setAll] = useState(false), more = data.tools.perms.filter((k) => k !== 'read');
  const save = () => {
    const o = store.tx('匯入助手', () => { const a = make({ ...data, tools: { ...data.tools, perms: all ? data.tools.perms : ['read'] } }); skills.forEach((s) => store.create('skill', { ...s, on: true, from: '跟著助手匯入', who: [a.id] })); return a; });
    close(); open(pane, o.id); toast(`已加入「${o.title}」`, { undo: true });
  };
  return html`<div class="ag-imp"><header><${Portrait} p=${data} size=${56} /><div><b>${data.title}</b><small>${[data.role, data.desc].filter(Boolean).join('・')}</small></div></header>
    ${data.prompt && html`<${Clamp} lines=${8}><p class="ag-pre">${data.prompt}</p></${Clamp}>`}${skills.length > 0 && html`<p class="cz-dim">附帶 ${skills.length} 個技能：${skills.map((s) => s.title).join('、')}</p>`}
    ${more.length > 0 && html`<${Field} row label=${`也給他${more.map((k) => PERMS[k]).join('、')}的權限`} hint="先不給也可以，之後在助手頁隨時能開"><${Toggle} on=${all} onChange=${setAll} label="給他檔案裡寫的權限" /></${Field}>`}
    <${Note} tone="info">提示詞是別人寫的，加入前先看過一遍。匯入的助手預設只能讀取。</${Note}><footer class="ag-foot"><${Btn} onClick=${() => close()}>不要</${Btn}><${Btn} kind="primary" onClick=${save}>加入名單</${Btn}></footer></div>`;
}
export async function importPersona(pane) {
  const [f] = await pickFiles({ accept: '.json,application/json' }) || []; if (!f) return;
  try { if (f.size > 2e6) throw new Error('檔案太大，助手檔通常只有幾十 KB'); const got = fromFile(await f.text()); sheet(({ close }) => html`<${Preview} got=${got} close=${close} pane=${pane} />`, { title: '匯入助手', size: 'm' }); } catch (e) { fail(e); }
}
// ---------- 新增 ----------
const DRAFT = `使用者想要一位新的助手。依他的描述寫出設定，用繁體中文、台灣用語。輸出 JSON：
{"title":"六個字以內的名字","role":"四到八個字的職稱","desc":"一句話介紹，二十字以內","nature":"個性，兩句以內","prompt":"給這位助手的提示詞：負責什麼、怎麼做事、交出什麼、不能做什麼；用條列，三百字以內；需要使用者填的資料寫成 {{變數名稱}}","greeting":"開場白，一句","tips":["使用者可能會說的三句話"],"icon":"從這些選一個：smile book-open music heart plane utensils palette code scale dumbbell leaf camera pen-tool briefcase"}`;
function Add({ close, pane }) {
  const [text, set] = useState(''), [busy, setBusy] = useState(false), ai = aiReady('write'), done = (o) => { close(); open(pane, o.id); };
  const draft = async () => {
    setBusy(true);
    try { const j = await complete({ system: DRAFT, prompt: text.trim(), json: true, use: 'write' }); done(make({ ...fromFile(JSON.stringify({ format: FORMAT, persona: { ...j, tools: { mode: 'all' }, color: '#FFD66B' } })).data, tools: { mode: 'all', perms: ['read', 'create'] } })); toast('草稿寫好了，看過再改', { undo: true }); } catch (e) { fail(e); setBusy(false); }
  };
  return html`<div class="ag-new">${ai && html`<div class="ag-new-ai"><${Area} rows=${3} value=${text} onInput=${set} placeholder="描述你想要的助手，例如：陪我準備日文檢定，會糾正我的句子，講話溫柔一點" aria-label="描述你想要的助手" /><${Btn} kind="primary" icon="sparkles" busy=${busy} disabled=${!text.trim()} onClick=${draft}>請芝芝寫一份草稿</${Btn}></div>`}
    <${List}><${Row} icon="pencil-line" title="從空白開始" sub="自己寫名字、個性和提示詞" onClick=${() => done(make({ title: '新的助手', role: '', desc: '', prompt: '', tools: { mode: 'all', perms: ['read', 'create'] }, tips: [] }))} />
      ${PERSONAS.filter((p) => p.id !== 'chizu').map((b) => { const p = personaRaw(b.id); return html`<${Row} key=${p.id} lead=${html`<${Portrait} p=${p} size=${32} />`} title=${`從${p.title}複製`} sub=${p.desc} onClick=${() => done(duplicate(p.id))} />`; })}</${List}></div>`;
}
export const addPersona = (pane) => sheet(({ close }) => html`<${Add} close=${close} pane=${pane} />`, { title: '新增助手', size: 'm' });
