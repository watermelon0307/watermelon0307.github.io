// 技能：左邊挑、中間寫、右邊看成品或真的試一次。一份技能就是一張寫給芝芝看的做法說明（SKILL.md）。
import { html, useState, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { Icon, Btn, IconBtn, Chip, Area, Seg, Toggle, Duo, EditText, Empty, Md, Section, pickIcon, pickFiles, confirm, toast, useFileDrop, cx } from '../../core/ui.mjs';
import { personaList, personaRaw } from '../../ai/personas.mjs';
import { allSkills, skillOf, skillFits, saveSkill, giveSkill, resetSkill } from '../../ai/skills.mjs';
import { Frame, fail, num } from './kit.mjs';
import { TryOut } from './try.mjs';
import { newSkill, importFiles, exportSkill, exportAll, addSkills } from './skill-io.mjs';

const kb = (t) => (t.length < 1000 ? `${t.length} 字` : `${(t.length / 1000).toFixed(1)} 千字`);
function Item({ s, on, go }) {
  return html`<li class=${cx('ag-sk', on && 'is-on', s.on === false && 'is-off')}><button type="button" aria-current=${on ? 'true' : undefined} onClick=${() => go(s.id)}><${Icon} n=${s.icon || 'graduation-cap'} /><span><b>${s.title}</b><small>${s.desc || '還沒寫什麼時候用'}</small></span>${s.on === false && html`<em>關著</em>`}</button></li>`;
}
function Listing({ list, cur, go, base }) {
  const mine = list.filter((s) => !s.builtin), built = list.filter((s) => s.builtin), drop = useRef(); useFileDrop(drop, ({ files }) => { if (files.length) importFiles(go, files); });
  return html`<${Frame} base=${base} title="技能" actions=${html`<${IconBtn} n="plus" label="加一個技能" onClick=${() => newSkill(go)} />`} more=${() => [{ label: '匯入檔案', icon: 'upload', run: () => importFiles(go) }, { label: '匯出自己加的', icon: 'download', disabled: !mine.length, run: () => exportAll(mine).catch(fail) }]}><div class="ag-gap" ref=${drop}>
    ${mine.length > 0 && html`<${Section} title="自己加的"><ul class="ag-sks">${mine.map((s) => html`<${Item} key=${s.id} s=${s} on=${s.id === cur} go=${go} />`)}</ul></${Section}>`}
    <${Section} title="內建" note="也可以改成你習慣的做法"><ul class="ag-sks">${built.map((s) => html`<${Item} key=${s.id} s=${s} on=${s.id === cur} go=${go} />`)}</ul></${Section}></div></${Frame}>`;
}

// ---------- 編輯 ----------
function Who({ s }) {
  const all = personaList(), on = all.filter((p) => skillFits(s, p.id)), every = on.length === all.length;
  return html`<section class="ag-sec"><h2>哪些助手能用</h2><div class="cz-chips"><${Chip} on=${every} icon="users-three" onClick=${() => saveSkill(s.id, every ? { who: [] , not: [] } : { who: null, not: [] })}>每一位</${Chip}>${all.map((p) => { const yes = skillFits(s, p.id); return html`<${Chip} key=${p.id} icon=${p.icon} on=${yes && !every} onClick=${() => (every ? saveSkill(s.id, { who: [p.id], not: [] }) : giveSkill(s.id, p.id, !yes))}>${p.title}</${Chip}>`; })}</div>${!on.length && html`<p class="cz-dim">現在沒有助手會用到它。點一位，或選「每一位」。</p>`}</section>`;
}
function Files({ s }) {
  const files = s.files || [], add = async () => { try { const l = await pickFiles({ multiple: true, accept: '.md,.txt,.json,.csv,.yaml,.yml,.js,.py,.html' }); if (!l?.length) return; const big = l.find((f) => f.size > 300 * 1024); if (big) throw new Error(`「${big.name}」太大了，一個附檔最多 300 KB`); const more = await Promise.all(l.map(async (f) => ({ name: f.name, text: await f.text() }))); saveSkill(s.id, { files: [...files.filter((f) => !more.some((m) => m.name === f.name)), ...more].slice(0, 30) }); } catch (e) { fail(e); } };
  return html`<section class="ag-sec"><h2>附檔<${Btn} size="s" icon="plus" onClick=${add}>加檔案</${Btn}></h2>${files.length ? html`<ul class="ag-files">${files.map((f) => html`<li key=${f.name}><${Icon} n="file-text" /><b>${f.name}</b><small>${kb(f.text)}</small><${IconBtn} n="x" size="s" label=${`拿掉「${f.name}」`} onClick=${() => { saveSkill(s.id, { files: files.filter((x) => x !== f) }); toast(`拿掉了「${f.name}」`, { undo: true }); }} /></li>`)}</ul>` : html`<p class="ag-quiet">範本、對照表、比較長的參考資料放這裡，芝芝需要時才會打開。</p>`}</section>`;
}
function Write({ s }) {
  const save = (patch, key) => saveSkill(s.id, patch, { merge: `skill:${s.id}:${key}` });
  return html`<div class="ag-write"><section class="ag-sec"><h2>什麼時候用</h2><${Area} rows=${2} value=${s.desc || ''} onInput=${(desc) => save({ desc: desc.slice(0, 400) }, 'desc')} placeholder="例如：使用者貼上會議逐字稿，想要一份可以發出去的紀錄時" aria-label="什麼時候用" />${!(s.desc || '').trim() && html`<p class="ag-need"><${Icon} n="info" />芝芝平常只看得到這一句，沒寫就不知道該不該用它。</p>`}</section>
    <section class="ag-sec"><h2>怎麼做<small>${num((s.body || '').length)} 字</small></h2><${Area} class="ag-body" rows=${14} max=${900} value=${s.body || ''} onInput=${(body) => save({ body }, 'body')} placeholder="用 Markdown 寫：步驟、交出什麼、不要做什麼" aria-label="做法" /></section><${Files} s=${s} /><${Who} s=${s} /></div>`;
}
const Look = ({ s }) => html`<div class="ag-look"><${Md} text=${s.body || '還沒有內容'} /></div>`;
function Detail({ s, base, single, go }) {
  const pane = usePane(), split = pane.size === 'wide', [tab, setTab] = useState(split ? 'look' : 'write'), at = split && tab === 'write' ? 'look' : tab, tester = personaRaw(personaList().find((p) => skillFits(s, p.id))?.id || 'chizu');
  const drop = () => { store.remove(s.id, { label: `刪除技能「${s.title}」` }); pane.go(base + '/skills'); toast(`「${s.title}」已移到垃圾桶`, { undo: true }); };
  const reset = async () => { if (await confirm({ title: `把「${s.title}」還原成內建的內容？`, text: '你改過的做法、圖示和誰能用都會變回原本的。', ok: '還原' })) { resetSkill(s.id); toast('已還原', { undo: true }); } };
  const more = () => [{ label: '換圖示', icon: 'smile', run: async () => { const v = await pickIcon(document.querySelector('.ag-sk-t'), s.icon); if (v) saveSkill(s.id, { icon: v }); } }, { label: '複製一份', icon: 'copy', run: () => { const [o] = addSkills([{ ...s, files: structuredClone(s.files || []) }], `從「${s.title}」複製`); go(o.id); toast('已複製', { undo: true }); } }, { label: '匯出', icon: 'download', hint: s.files?.length ? '連同附檔包成 zip' : 'SKILL.md', run: () => exportSkill(s).catch(fail) }, '-', s.builtin ? { label: '還原成內建的內容', icon: 'undo-2', disabled: !s.changed, run: reset } : { label: '刪除', icon: 'trash', danger: true, run: drop }];
  const tryIt = html`<${TryOut} key=${s.id + s.updatedAt} p=${tester} base=${base} title="試一次" before=${`請用「${s.title}」這個技能處理：\n\n`} tips=${[]} placeholder="貼上內容，看它照著做的結果" />`, view = at === 'try' ? tryIt : html`<${Look} s=${s} />`;
  const seg = html`<${Seg} block=${!split} value=${at} onChange=${setTab} label="技能" options=${[!split && { v: 'write', label: '寫' }, { v: 'look', label: '看成品' }, { v: 'try', label: '試一次' }].filter(Boolean)} />`;
  return html`<${Frame} base=${base} up=${single ? base + '/skills' : null} wide class="ag-skill" title=${html`<h1 class="ag-sk-t"><${Icon} n=${s.icon || 'graduation-cap'} /><${EditText} value=${s.title} onSave=${(title) => title && saveSkill(s.id, { title: title.slice(0, 80) })} /></h1>`} more=${more} actions=${html`<${Toggle} on=${s.on !== false} label="使用這個技能" onChange=${(on) => saveSkill(s.id, { on })} />`} tabs=${!split && seg}>
    ${(s.on === false || s.changed) && html`<p class="ag-changed">${s.on === false ? '現在關著，助手不會用到它。' : ''}${s.changed ? html`你改過內建的內容。<button type="button" class="cz-link" onClick=${reset}>還原</button>` : ''}</p>`}
    ${split ? html`<div class="ag-sk-g"><${Write} s=${s} /><div class="ag-sk-r">${seg}${view}</div></div>` : at === 'write' ? html`<${Write} s=${s} />` : view}</${Frame}>`;
}
export default function Skills({ route, base = '#/agents' }) {
  const pane = usePane(), list = allSkills(), id = route?.path[1], narrow = pane.size === 'narrow', cur = id ? skillOf(id) : narrow ? null : list.find((s) => !s.builtin) || list[0], go = (x) => pane.go(`${base}/skills/${x}`);
  const lost = html`<${Frame} base=${base} up=${base + '/skills'} title="技能"><${Empty} icon="graduation-cap" title="找不到這個技能" text="可能已經刪掉了，垃圾桶裡 30 天內找得到。" action=${html`<${Btn} onClick=${() => pane.go(base + '/skills')}>看所有技能</${Btn}>`} /></${Frame}>`;
  return html`<${Duo} id="skills" width=${312} open=${!!id} list=${html`<${Listing} list=${list} cur=${cur?.id} go=${go} base=${base} />`} detail=${cur ? html`<${Detail} key=${cur.id} s=${cur} base=${base} single=${narrow} go=${go} />` : lost} />`;
}
