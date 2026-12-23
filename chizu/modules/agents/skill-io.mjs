// 技能的匯入與匯出：SKILL.md、整包 zip（多個技能、帶附檔）、貼上、網址。匯入前一定先給人看過內容。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { today } from '../../core/time.mjs';
import { sheet, toast, pickFiles, download, prompt, Btn, Row, List, Area, Check, Clamp, Note, Icon } from '../../core/ui.mjs';
import { parseSkill, skillToText, allSkills } from '../../ai/skills.mjs';
import { complete } from '../../ai/agent.mjs';
import { aiReady } from '../../ai/providers.mjs';
import { fail } from './kit.mjs';

const TEXT = /\.(md|markdown|txt|json|ya?ml|csv|tsv|py|js|mjs|ts|sh|html|css|xml|toml|ini)$/i, MAX = 300 * 1024, dec = new TextDecoder();
const base = (path) => path.split('/').pop(), clean = (n) => String(n).replace(/[\\/:*?"<>|\n]+/g, ' ').trim().slice(0, 60) || '技能';
/** 一包 zip → [{ title, desc, body, files }]；每一份 SKILL.md 是一個技能，同一層以下的文字檔是附檔 */
export async function fromZip(bytes) {
  const { unzip } = await import('../../fmt/zip.mjs'), all = unzip(bytes, { filter: (e) => !e.dir && e.size <= MAX && !/(^|\/)(__MACOSX|\.git|node_modules)\//.test(e.name) && TEXT.test(e.name), maxBytes: 20 * 1024 * 1024 }), names = Object.keys(all);
  const heads = names.filter((n) => /^skill\.md$/i.test(base(n))); if (!heads.length) throw new Error('這個壓縮檔裡沒有 SKILL.md');
  return heads.slice(0, 50).map((h) => { const dir = h.slice(0, -base(h).length), other = heads.filter((x) => x !== h && x.startsWith(dir)).map((x) => x.slice(0, -base(x).length)); return { ...parseSkill(dec.decode(all[h]), dir.split('/').filter(Boolean).pop() || ''), files: names.filter((n) => n !== h && n.startsWith(dir) && !other.some((d) => n.startsWith(d))).slice(0, 30).map((n) => ({ name: n.slice(dir.length), text: dec.decode(all[n]) })) }; });
}
export async function fromFiles(list) {
  const out = []; for (const f of list) { if (/\.(zip|skill)$/i.test(f.name)) out.push(...await fromZip(new Uint8Array(await f.arrayBuffer()))); else { if (f.size > MAX) throw new Error(`「${f.name}」太大了，技能通常只有幾 KB`); out.push({ ...parseSkill(await f.text(), f.name.replace(/\.[^.]+$/, '')), files: [] }); } } return out;
}
// GitHub 的檔案頁換成原始檔的網址，貼哪一種都能用
const rawOf = (u) => u.replace(/^https:\/\/github\.com\/([^/]+\/[^/]+)\/blob\//, 'https://raw.githubusercontent.com/$1/').replace(/^https:\/\/github\.com\/([^/]+\/[^/]+)\/tree\/([^?#]+?)\/?$/, 'https://raw.githubusercontent.com/$1/$2/SKILL.md');
export async function fromUrl(text) {
  let u; try { u = new URL(rawOf(text.trim())); } catch { throw new Error('網址不完整，要從 https 開始'); } if (u.protocol !== 'https:') throw new Error('只能從 https 網址匯入');
  const r = await fetch(u, { credentials: 'omit' }).catch(() => { throw new Error('讀不到那個網址。可能不允許別的網站讀取，下載成檔案再匯入就可以'); }); if (!r.ok) throw new Error(`那個網址回了 ${r.status}，確認它是公開的`);
  const bytes = new Uint8Array(await r.arrayBuffer()); if (bytes[0] === 0x50 && bytes[1] === 0x4b) return fromZip(bytes);
  const t = dec.decode(bytes.slice(0, MAX)); if (/^\s*<(!doctype|html)/i.test(t)) throw new Error('那是一個網頁，不是技能檔。找「原始檔」（Raw）的網址再貼一次'); return [{ ...parseSkill(t, base(u.pathname).replace(/\.[^.]+$/, '')), files: [] }];
}
const freeName = (t, used) => { if (!used.has(t)) return t; for (let i = 2; ; i++) if (!used.has(`${t} ${i}`)) return `${t} ${i}`; };
export function addSkills(list, from) {
  const used = new Set(allSkills().map((s) => s.title));
  return store.tx(list.length === 1 ? `加入技能「${list[0].title}」` : `加入 ${list.length} 個技能`, () => list.map((s) => { const title = freeName(s.title, used); used.add(title); return store.create('skill', { title, desc: s.desc, body: s.body, files: s.files || [], on: true, who: null, from }); }));
}
function Review({ found, from, close, done }) {
  const [off, setOff] = useState([]), take = found.filter((_, i) => !off.includes(i)), used = new Set(allSkills().map((s) => s.title));
  return html`<div class="ag-gap">${found.map((s, i) => html`<section class="ag-rev" key=${i}><header>${found.length > 1 && html`<${Check} on=${!off.includes(i)} label=${`加入「${s.title}」`} onChange=${(v) => setOff(v ? off.filter((x) => x !== i) : [...off, i])} />`}<div><b>${s.title}</b><small>${s.desc || '沒有寫什麼時候用，加入後記得補上'}</small></div></header>
      <${Clamp} lines=${found.length > 1 ? 4 : 14}><pre class="ag-pre">${s.body}</pre></${Clamp}>${s.files?.length > 0 && html`<p class="cz-dim">附檔 ${s.files.length} 個：${s.files.slice(0, 6).map((f) => f.name).join('、')}${s.files.length > 6 ? ' 等' : ''}。程式檔只會當成參考文字，不會執行。</p>`}${used.has(s.title) && html`<p class="cz-dim">已經有同名的技能，會另外存一份。</p>`}</section>`)}
    <${Note} tone="info">技能是寫給芝芝看的指示。別人寫的先看過一遍，有奇怪的要求就不要加。</${Note}><footer class="ag-foot"><${Btn} onClick=${() => close()}>不要</${Btn}><${Btn} kind="primary" disabled=${!take.length} onClick=${() => { const l = addSkills(take, from); close(); toast(l.length === 1 ? `「${l[0].title}」加進來了` : `加了 ${l.length} 個技能`, { undo: true }); done?.(l[0].id); }}>加入${found.length > 1 ? ` ${take.length} 個` : ''}</${Btn}></footer></div>`;
}
const review = (found, from, done) => sheet(({ close }) => html`<${Review} found=${found} from=${from} close=${close} done=${done} />`, { title: found.length > 1 ? `找到 ${found.length} 個技能` : '加入這個技能', size: 'm' });
export async function importFiles(done, files) { try { const l = files || await pickFiles({ accept: '.md,.markdown,.txt,.zip,.skill', multiple: true }); if (l?.length) review(await fromFiles(l), '匯入的檔案', done); } catch (e) { fail(e); } }
export async function importUrl(done) { const u = await prompt({ title: '從網址匯入技能', placeholder: 'https://…/SKILL.md', ok: '讀取' }); if (!u) return; try { review(await fromUrl(u), new URL(rawOf(u.trim())).host, done); } catch (e) { fail(e); } }
function Paste({ close, done }) { const [t, set] = useState(''); return html`<div class="ag-gap"><${Area} rows=${10} max=${420} value=${t} onInput=${set} placeholder="把 SKILL.md 的內容整段貼上" aria-label="技能內容" /><footer class="ag-foot"><${Btn} kind="primary" disabled=${!t.trim()} onClick=${() => { try { const s = parseSkill(t); close(); review([{ ...s, files: [] }], '貼上的', done); } catch (e) { fail(e); } }}>下一步</${Btn}></footer></div>`; }
export const importText = (done) => sheet(({ close }) => html`<${Paste} close=${close} done=${done} />`, { title: '貼上技能', size: 'm' });

// ---------- 匯出 ----------
const packOne = (s) => ({ [`${clean(s.title)}/SKILL.md`]: skillToText(s), ...Object.fromEntries((s.files || []).map((f) => [`${clean(s.title)}/${f.name}`, f.text])) });
export async function exportSkill(s) {
  if (!s.files?.length) download(skillToText(s), 'SKILL.md', 'text/markdown'); else { const { zip } = await import('../../fmt/zip.mjs'); download(zip(packOne(s), { now: Date.now() }), `${clean(s.title)}.zip`, 'application/zip'); } toast('已匯出');
}
export async function exportAll(list) { const { zip } = await import('../../fmt/zip.mjs'); download(zip(Object.assign({}, ...list.map(packOne)), { now: Date.now() }), `芝芝技能 ${today()}.zip`, 'application/zip'); toast(`匯出 ${list.length} 個技能`); }

// ---------- 新增 ----------
const DRAFT = `使用者想教助手一套可以重複用的做法。依描述寫成技能，用繁體中文、台灣用語。輸出 JSON：
{"title":"八個字以內的名稱","desc":"什麼時候該用它、它做什麼，一到兩句。這是助手決定要不要用的唯一線索，要具體","body":"Markdown，依序有：## 什麼時候用、## 怎麼做（編號步驟，具體到可以照做）、## 交出什麼、## 不要（常見的錯誤）。四百字以內"}`;
const BLANK = '# 新的技能\n\n## 什麼時候用\n\n\n## 怎麼做\n1. \n\n## 交出什麼\n\n\n## 不要\n- ';
function New({ close, done }) {
  const [t, set] = useState(''), [busy, setBusy] = useState(false), make = (s, from) => { const [o] = addSkills([s], from); close(); done(o.id); };
  const draft = async () => { setBusy(true); try { const j = await complete({ system: DRAFT, prompt: t.trim(), json: true, use: 'write' }); if (!j?.body) throw new Error('這次沒有寫出來，換個說法再試'); make({ title: String(j.title || '新的技能').slice(0, 80), desc: String(j.desc || '').slice(0, 400), body: String(j.body) }, '芝芝寫的草稿'); toast('草稿寫好了，看過再改', { undo: true }); } catch (e) { fail(e); setBusy(false); } };
  return html`<div class="ag-new">${aiReady('write') && html`<div class="ag-new-ai"><${Area} rows=${3} value=${t} onInput=${set} placeholder="描述你想教芝芝的做法，例如：每次拍照的食譜都整理成材料表和步驟，份量換成兩人份" aria-label="描述做法" /><${Btn} kind="primary" icon="sparkles" busy=${busy} disabled=${!t.trim()} onClick=${draft}>請芝芝寫一份草稿</${Btn}></div>`}
    <${List}><${Row} icon="pencil-line" title="從空白開始" sub="有基本的段落，填進去就好" onClick=${() => make({ title: '新的技能', desc: '', body: BLANK }, '自己寫的')} /><${Row} icon="upload" title="匯入檔案" sub="SKILL.md，或整包 zip" onClick=${() => { close(); importFiles(done); }} /><${Row} icon="text" title="貼上內容" onClick=${() => { close(); importText(done); }} /><${Row} icon="link" title="從網址" sub="GitHub 上的檔案頁也可以" onClick=${() => { close(); importUrl(done); }} /></${List}></div>`;
}
export const newSkill = (done) => sheet(({ close }) => html`<${New} close=${close} done=${done} />`, { title: '加一個技能', size: 'm' });
export { Icon };
