// 改自己的模板：名稱、標題的樣子、內容；會變的地方寫 {{名稱}}，點一下就放進正在寫的那一行。
import { html, useRef } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { BlockEditor } from '../../../editor/index.mjs';
import { Page, Btn, Chip, Field, Input, Select, IconField, TagField, Empty, prompt, Seg } from '../../../core/ui.mjs';
import { usePane } from '../../../core/router.mjs';
import { TYPES } from '../data.mjs';
import { varsFor, varsText, parseVars } from './fill.mjs';

const QUICK = [['{{date}}', '日期'], ['{{date|weekday}}', '星期'], ['{{date|week}}', '第幾週'], ['{{project}}', '專案'], ['{{people}}', '有誰'], ['{{place}}', '地點']];
const KINDS = [['text', '文字'], ['date', '日期'], ['number', '數字'], ['list', '好幾項'], ['select', '選項']];
export function Edit({ id, done }) {
  const pane = usePane(), t = store.get(id), api = useRef();
  if (!t || t.deletedAt) return html`<${Page} back title="改模板"><${Empty} icon="stamp" title="這份模板不在了" action=${html`<${Btn} onClick=${() => pane.go('#/notes/templates')}>看其他模板</${Btn}>`} /></${Page}>`;
  const save = (patch, info = {}) => store.update(id, patch, { label: '修改模板', ...info });
  const vars = varsFor([t.name, ...(t.tags || []), JSON.stringify(t.blocks)].join('\n'), t.vars).filter((v) => !['date'].includes(v.id));
  const put = (text) => { const sel = api.current?.getSelection?.(), at = sel?.ids?.at(-1) || t.blocks.at(-1)?.id, b = t.blocks.find((x) => x.id === at); if (b && typeof b.content === 'string') { api.current.update?.(at, { content: b.content + text }) ?? save({ blocks: t.blocks.map((x) => (x.id === at ? { ...x, content: x.content + text } : x)) }); api.current.focus?.(at, 'end'); } };
  const own = async () => { const n = await prompt({ title: '要填的是什麼', placeholder: '例如：客戶', ok: '放進去', validate: (v) => (/^[\w\u4e00-\u9fff]{1,12}$/.test(v.trim()) ? '' : '只能用中文字、英文和數字，不要空格') }); if (n) put(`{{${n.trim()}}}`); };
  const setVar = (v, patch) => save({ vars: varsText(vars.map((x) => (x.id === v.id ? { ...x, ...patch } : x))) });
  const options = async (v) => { const s = await prompt({ title: `「${v.label}」有哪些選項`, value: (v.options || []).join('、'), placeholder: '用頓號分開', ok: '好' }); const list = String(s || '').split(/[、,，/]/).map((x) => x.trim().replace(/[\s=:]/g, '')).filter(Boolean); if (list.length > 1) setVar(v, { type: 'select', options: list, default: list[0] }); };
  return html`<${Page} back=${done} title="改模板" actions=${html`<${Btn} kind="primary" size="s" onClick=${done}>完成</${Btn}>`}>
    <div class="nttp-edit"><div class="nttp-save-n"><${IconField} value=${t.icon} onChange=${(icon) => save({ icon })} size=${46} /><${Input} value=${t.title} onInput=${(title) => save({ title }, { merge: 'title' })} placeholder="模板名稱" aria-label="模板名稱" /></div>
      <div class="nttp-two"><${Field} label="新筆記的標題"><${Input} value=${t.name} onInput=${(name) => save({ name }, { merge: 'name' })} placeholder="例如：{{date|short}} 客戶拜訪" /></${Field}>
        <${Field} label="種類"><${Select} value=${t.type} onChange=${(type) => save({ type })} options=${TYPES.map((x) => ({ v: x.id, label: x.full || x.name, icon: x.icon }))} /></${Field}>
        <${Field} label="說明"><${Input} value=${t.desc} onInput=${(desc) => save({ desc }, { merge: 'desc' })} placeholder="什麼時候用這一份" /></${Field}>
        <${Field} label="標籤"><${TagField} value=${t.tags} onChange=${(tags) => save({ tags })} /></${Field}></div>
      <section class="nttp-write"><div class="nttp-vars" role="toolbar" aria-label="放進會變的地方"><span>會變的地方</span>${QUICK.map(([v, n]) => html`<${Chip} key=${v} onMouseDown=${(e) => e.preventDefault()} onClick=${() => put(v)}>${n}</${Chip}>`)}<${Chip} icon="plus" onMouseDown=${(e) => e.preventDefault()} onClick=${own}>自己取名</${Chip}></div>
        <${BlockEditor} key=${id} blocks=${t.blocks} apiRef=${api} placeholder="寫下每次都一樣的部分" label="模板內容" onChange=${(blocks, info) => save({ blocks }, info)} /></section>
      ${vars.length > 0 && html`<section class="nttp-varset"><h3>套用前要先填的</h3>${vars.map((v) => html`<${Field} key=${v.id} row label=${v.label}><${Seg} size="s" value=${v.type === 'area' ? 'text' : v.type} onChange=${(type) => (type === 'select' ? options(v) : setVar(v, { type, options: undefined, default: undefined }))} options=${KINDS.map(([k, label]) => ({ v: k, label }))} /></${Field}>`)}</section>`}
    </div></${Page}>`;
}
