// 技能（SKILL.md）：寫給助手看的做事方法。可以自己寫、匯入，也能改內建的。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { allSkills, skillOf, saveSkill, resetSkill, parseSkill, skillToText } from '../../ai/skills.mjs';
import { personaList } from '../../ai/personas.mjs';
import { Section, List, Row, Field, Input, Area, Toggle, Btn, IconBtn, Chip, Empty, sheet, toast, confirm, pickFiles, download, cx } from '../../core/ui.mjs';

const own = (s) => s.kind === 'skill' && !s.base, safe = (n) => n.replace(/[\\/:*?"<>|]+/g, '-');
export function Skills() {
  const all = allSkills(), mine = all.filter(own), base = all.filter((s) => !own(s));
  const line = (s) => html`<${Row} key=${s.id} class=${cx(s.on === false && 'is-dim')} icon=${s.icon || 'sparkle'} title=${s.title} sub=${s.desc} onClick=${() => edit(s.id)} end=${html`<${Toggle} on=${s.on !== false} label=${`打開「${s.title}」`} onChange=${(on) => saveSkill(s.id, { on })} />`} />`;
  return html`<${Section} title="我的技能" action=${html`<${Btn} size="s" kind="plain" icon="upload" onClick=${load}>匯入</${Btn}><${Btn} size="s" icon="plus" onClick=${() => edit(null)}>新增</${Btn}>`}>${mine.length ? html`<${List}>${mine.map(line)}</${List}>` : html`<${Empty} small icon="sparkle" title="還沒有自己的技能" text="把常用的做法寫下來，助手會照著做。" />`}</${Section}><${Section} title="內建技能"><${List}>${base.map(line)}</${List}></${Section}>`;
}
async function load() {
  const files = await pickFiles({ accept: '.md,.txt,text/markdown,text/plain', multiple: true }); let n = 0;
  for (const f of files || []) try { if (f.size > 400000) throw new Error('檔案太大'); store.create('skill', { ...parseSkill(await f.text(), f.name.replace(/\.\w+$/, '').replace(/^SKILL$/i, '')), on: true, from: f.name }); n++; } catch (e) { toast(`「${f.name}」沒有匯入：${e.message}`, { tone: 'bad' }); }
  if (n) toast(`匯入了 ${n} 個技能`, { tone: 'ok' });
}
const edit = (id) => sheet(({ close }) => html`<${Form} id=${id} close=${close} />`, { title: id ? '技能' : '新的技能', size: 'l' });
function Form({ id, close }) {
  const src = id ? skillOf(id) : null, [s, set] = useState(() => ({ title: src?.title || '', desc: src?.desc || '', body: (src?.body || '').trim(), who: src?.who || null, files: src?.files || [] })), up = (x) => set((o) => ({ ...o, ...x })), built = src && !own(src);
  const save = () => { const d = { ...s, title: s.title.trim(), desc: s.desc.trim(), body: s.body.trim() }; if (id) saveSkill(id, d); else store.create('skill', { ...d, on: true }, { label: `新增技能「${d.title}」` }); toast('存好了', { tone: 'ok' }); close(); };
  const drop = async () => { if (built) { resetSkill(id); toast('還原了', { undo: true }); return close(); } if (await confirm({ title: `刪掉「${src.title}」？`, ok: '刪掉', danger: true })) { store.remove(id, { label: `刪掉技能「${src.title}」` }); close(); } };
  const add = async () => { const l = []; for (const f of (await pickFiles({ accept: '.md,.txt,.csv,.json,text/*', multiple: true })) || []) if (f.size <= 400000) l.push({ name: f.name, text: await f.text() }); else toast(`「${f.name}」太大，附檔上限 400 KB`, { tone: 'bad' }); if (l.length) up({ files: [...s.files.filter((x) => !l.some((y) => y.name === x.name)), ...l] }); };
  return html`<div class="cz-form ag-form"><${Field} label="名稱"><${Input} value=${s.title} aria-label="名稱" onInput=${(title) => up({ title })} /></${Field}><${Field} label="什麼時候用" hint="助手靠這一句判斷要不要用"><${Area} rows=${2} value=${s.desc} aria-label="什麼時候用" onInput=${(desc) => up({ desc })} /></${Field}><${Field} label="做法"><${Area} rows=${10} max=${420} class="ag-body" value=${s.body} aria-label="做法" onInput=${(body) => up({ body })} /></${Field}>
    <${Field} label="給誰用" hint="都不選就是每位助手"><div class="ag-chips">${personaList().map((p) => html`<${Chip} key=${p.id} on=${s.who?.includes(p.id)} onClick=${() => { const w = s.who || [], n = w.includes(p.id) ? w.filter((x) => x !== p.id) : [...w, p.id]; up({ who: n.length ? n : null }); }}>${p.title}</${Chip}>`)}</div></${Field}>
    <${Field} label="附檔" end=${html`<${Btn} size="s" kind="plain" icon="plus" onClick=${add}>加檔案</${Btn}>`}>${s.files.length ? html`<div class="ag-chips">${s.files.map((f) => html`<${Chip} key=${f.name} icon="file-text" onRemove=${() => up({ files: s.files.filter((x) => x !== f) })}>${f.name}</${Chip}>`)}</div>` : html`<p class="cz-dim">範本、清單、格式說明都可以放。</p>`}</${Field}>
    <footer class="cz-out-f">${id && (!built || src.changed) && html`<${Btn} kind="plain" onClick=${drop}>${built ? '還原' : '刪掉'}</${Btn}>`}${id && html`<${IconBtn} n="download" label="匯出 SKILL.md" onClick=${() => download(skillToText(s), `${safe(s.title)}.md`, 'text/markdown')} />`}<span class="sp" /><${Btn} kind="primary" disabled=${!s.title.trim() || !s.body.trim()} onClick=${save}>儲存</${Btn}></footer></div>`;
}
