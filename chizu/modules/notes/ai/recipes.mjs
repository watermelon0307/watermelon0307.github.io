// 我的指令與筆記配方：一步是指令，好幾步排成一串就是配方。照順序做完，最後一次給人看差異。
import { html, useState, useRef } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { settings } from '../../../core/settings.mjs';
import { shortId } from '../../../core/id.mjs';
import { providers, usable } from '../../../ai/providers.mjs';
import { go } from '../../../core/router.mjs';
import { sheet, Field, Input, Area, Btn, IconBtn, IconField, Icon, menu, toast, confirm, useSort, moveIn, loadCSS } from '../../../core/ui.mjs';
import { newBlock } from '../../../fmt/blocks.mjs';
import { EDITS } from './jobs.mjs';
import { ready, askLong, MODELS } from './engine.mjs';
import { findTasks } from './extract.mjs';
import { joined } from './logic.mjs';
import { review, scopeOf } from './parts.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const LANG = [['英文'], ['日文'], ['韓文'], ['簡體中文']];
// need：一定要模型才做得到的
export const STEPS = {
  prompt: { name: '自己說', icon: 'message-square', need: true }, tidy: { name: '整理排版', icon: 'wand-sparkles' }, proof: { name: '校對', icon: 'spell-check' },
  rewrite: { name: '改寫', icon: 'pen-line', need: true, opts: [['natural', '更自然'], ['formal', '更正式'], ['lively', '更活潑'], ['plain', '更白話']] }, translate: { name: '翻譯', icon: 'languages', need: true, opts: LANG.map(([x]) => [x, x]) },
  summary: { name: '摘要放最前面', icon: 'list-collapse' }, tasks: { name: '把要做的列在最後', icon: 'list-checks' }, title: { name: '取標題', icon: 'heading' }, tags: { name: '加標籤', icon: 'tags' }
};
const STARTER = [{ id: 'after-meeting', name: '開完會', icon: 'users', steps: [{ do: 'tidy' }, { do: 'summary' }, { do: 'tasks' }, { do: 'tags' }] }, { id: 'clean', name: '寫完收尾', icon: 'sparkles', steps: [{ do: 'proof' }, { do: 'title' }, { do: 'tags' }] }];
export const recipes = () => settings.get('notes.ai.recipes', STARTER);
const save = (r) => settings.set('notes.ai.recipes', (l = STARTER) => (l.some((x) => x.id === r.id) ? l.map((x) => (x.id === r.id ? r : x)) : [...l, r]));
const drop = (id) => settings.set('notes.ai.recipes', (l = STARTER) => l.filter((x) => x.id !== id));

/** 跑一份配方。內容改在副本上，最後一次看差異；標題與標籤另外一起存 */
export async function runRecipe(id, r, { api, signal, onStep } = {}) {
  const note = store.peek(id), { ids, blocks: before } = scopeOf(id, r.steps.length === 1 ? api : null), skipped = [], extra = {}; let blocks = before;
  const { suggestTitle, suggestTags, summarize } = await import('../../../text/index.mjs');
  // 這條指令指定了模型就用它；那個模型不在了或現在不能用，先照平常的設定做，並說一聲
  const own = r.provider && providers().find((p) => p.id === r.provider), provider = own && usable(own) ? own : undefined; if (r.provider && !provider && r.steps.some((s) => STEPS[s.do]?.need)) toast(own ? `「${own.name}」現在不能用，先用平常的模型。` : '指定的模型已經拿掉了，先用平常的模型。', { tone: 'warn', ms: 5000 });
  for (const [i, s] of r.steps.entries()) {
    onStep?.(i + 1, r.steps.length); const step = STEPS[s.do]; if (!step) continue; if (step.need && !ready(note)) { skipped.push(step.name); continue; }
    const opts = { signal, provider }, text = joined(blocks).text;
    if (s.do === 'prompt') blocks = await EDITS.own.run(note, blocks, { prompt: s.text, add: false }, opts);
    else if (s.do === 'rewrite') blocks = await EDITS.rewrite.run(note, blocks, { tone: s.opt || 'natural', size: 'same' }, opts);
    else if (s.do === 'translate') blocks = await EDITS.translate.run(note, blocks, { to: s.opt || '英文' }, opts);
    else if (s.do === 'summary') { const sum = ready(note) ? await askLong(note, '用兩三句話摘要這則筆記。', { ...opts, blocks }) : summarize(text, { mode: 'short' }).text; if (sum) blocks = [newBlock('callout', { content: `**摘要**\n${sum.replace(/\n+/g, ' ')}`, tone: 'info' }), ...blocks]; }
    else if (s.do === 'tasks') { const list = (await findTasks(note, blocks)).filter((t) => !blocks.some((b) => b.id === t.blockId && b.type === 'checkbox')); if (list.length) blocks = [...blocks, newBlock('heading', { level: 2, content: '要做的' }), ...list.map((t) => newBlock('checkbox', { content: t.title, ...(t.due && { due: t.due }) }))]; }
    else if (s.do === 'title') { if (!note.title?.trim()) extra.title = suggestTitle(text) || ''; }
    else if (s.do === 'tags') extra.tags = [...new Set([...(note.tags || []), ...suggestTags(text, { existing: [...new Set(store.all('note').flatMap((n) => n.tags || []))] }).slice(0, 3).map((t) => t.tag)])];
    else blocks = await EDITS[s.do].run(note, blocks, {}, opts);
  }
  if (extra.title || (extra.tags && extra.tags.length !== (note.tags || []).length)) store.update(id, Object.fromEntries(Object.entries(extra).filter(([, v]) => v?.length)), { label: r.name });
  else if (blocks === before && !skipped.length) toast('都看過了，沒有需要改的。', { icon: 'circle-check-big' });
  if (skipped.length) toast(`${skipped.join('、')}要接上模型才能做，先跳過了。`, { tone: 'warn', ms: 5000 });
  if (blocks !== before) await review(id, { label: r.name, ids, before, after: blocks });
}
function StepRow({ s, i, set, del, up, down }) {
  const def = STEPS[s.do];
  return html`<div class="ntai-step" data-id=${s.key}><button type="button" class="ntai-grip" aria-label=${`移動第 ${i + 1} 步`} data-grip onKeyDown=${(e) => { if (e.key === 'ArrowUp') up(); if (e.key === 'ArrowDown') down(); }}><${Icon} n="grip-vertical" /></button><div><b><${Icon} n=${def.icon} />${def.name}${def.opts && html`<button type="button" class="ntai-opt" onClick=${(e) => menu(e.currentTarget, def.opts.map(([v, label]) => ({ label, checked: (s.opt || def.opts[0][0]) === v, run: () => set({ opt: v }) })))}>${def.opts.find(([v]) => v === (s.opt || def.opts[0][0]))[1]}<${Icon} n="chevron-down" /></button>`}</b>
    ${s.do === 'prompt' && html`<${Area} rows=${2} value=${s.text || ''} onInput=${(text) => set({ text })} placeholder="例如：改成給國小生看的說明，加兩個比喻" aria-label="要芝芝做什麼" />`}</div><${IconBtn} n="x" size="s" label="拿掉這一步" onClick=${del} /></div>`;
}
function Edit({ r, close }) {
  const [v, set] = useState(() => ({ ...r, steps: r.steps.map((s) => ({ ...s, key: shortId(6) })) })), list = useRef(), put = (steps) => set((o) => ({ ...o, steps })), mv = (k, i) => put(moveIn(v.steps.map((s) => ({ ...s, id: s.key })), k, i).map(({ id, ...s }) => s));
  useSort(list, { handle: '[data-grip]', onSort: ({ id, index }) => mv(id, index) });
  const models = providers().filter((p) => p.type === 'warmth' || p.model), mine = models.find((p) => p.id === v.provider), needs = v.steps.some((s) => STEPS[s.do]?.need || ['tidy', 'proof', 'summary'].includes(s.do));
  const choose = (e) => menu(e.currentTarget, [{ label: '跟平常一樣', icon: 'sparkles', checked: !mine, run: () => set((o) => ({ ...o, provider: null })) }, ...models.map((p) => ({ label: p.name, hint: p.type === 'warmth' ? '' : p.model, icon: 'cpu', checked: p.id === v.provider, run: () => set((o) => ({ ...o, provider: p.id })) })), '-', { label: '管理模型', icon: 'settings-2', run: () => { close(); go(MODELS); } }], { title: '用哪個模型' });
  const ok = v.name.trim() && v.steps.length && v.steps.every((s) => s.do !== 'prompt' || s.text?.trim());
  const add = (e) => menu(e.currentTarget, Object.entries(STEPS).map(([k, d]) => ({ label: d.name, icon: d.icon, run: () => put([...v.steps, { do: k, key: shortId(6) }]) })), { title: '加一步' });
  return html`<div class="ntai-plan"><div class="ntai-name"><${IconField} value=${v.icon} onChange=${(icon) => set({ ...v, icon })} size=${46} /><${Input} value=${v.name} onInput=${(name) => set({ ...v, name })} placeholder="名稱，例如：開完會" aria-label="名稱" /></div>
    <${Field} label="照這個順序做"><div class="ntai-steps" ref=${list} data-list="steps">${v.steps.map((s, i) => html`<${StepRow} key=${s.key} s=${s} i=${i} set=${(p) => put(v.steps.map((x) => (x.key === s.key ? { ...x, ...p } : x)))} del=${() => put(v.steps.filter((x) => x.key !== s.key))} up=${() => i && mv(s.key, i - 1)} down=${() => mv(s.key, i + 1)} />`)}</div><${Btn} icon="plus" size="s" onClick=${add}>加一步</${Btn}></${Field}>${needs && html`<${Field} row label="用哪個模型"><${Btn} size="s" iconEnd="chevron-down" onClick=${choose}>${mine?.name || '跟平常一樣'}</${Btn}></${Field}>`}
    <footer class="ntai-ft">${r.id && html`<${Btn} kind="plain" onClick=${async () => { if (await confirm({ title: `刪除「${r.name}」？`, ok: '刪除', danger: true })) { drop(r.id); close(); } }}>刪除</${Btn}>`}<${Btn} kind="primary" disabled=${!ok} onClick=${() => { save({ ...v, id: r.id || 'r_' + shortId(8), name: v.name.trim(), steps: v.steps.map(({ key, ...s }) => s) }); close(); }}>存起來</${Btn}></footer></div>`;
}
export const editRecipe = (r) => sheet(({ close }) => html`<${Edit} r=${r || { name: '', icon: 'wand-sparkles', steps: [{ do: 'prompt', text: '' }] }} close=${close} />`, { title: r ? '改指令' : '新的指令', size: 's' }).done;
