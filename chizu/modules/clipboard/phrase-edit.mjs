// 片語：編輯、使用前把要填的欄位問完。
import { html, useState, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { nowISO } from '../../core/time.mjs';
import { Btn, Field, Input, Area, Chip, sheet, prompt, toast, loadCSS, isPhone } from '../../core/ui.mjs';
import { VARS, asks, uses, fillIn } from './phrases.mjs';
import { clips } from './data.mjs';

const css = () => loadCSS(new URL('./style.css', import.meta.url).href);
const myName = () => settings.peek('me.name') || settings.peek('clip.values', {})['姓名'] || '';
const lastClip = () => clips().find((c) => !c.blobId)?.text || '';
/** 看得到變數的預覽：填好的字用淡底標出來 */
const example = (text, values = {}) => fillIn(text, { name: myName(), clip: lastClip().slice(0, 40), values: { ...Object.fromEntries(asks(text, { name: myName() }).map((k) => [k, `（${k}）`])), ...values } }).text;

function Edit({ p, close }) {
  const [title, setTitle] = useState(p?.title || ''), [text, setText] = useState(p?.text || ''), box = useRef();
  // 插在游標的位置，插完還能接著打
  const insert = (name) => { const el = box.current, bit = `{${name}}`, a = el?.selectionStart ?? text.length, b = el?.selectionEnd ?? a; setText(text.slice(0, a) + bit + text.slice(b)); requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(a + bit.length, a + bit.length); }); };
  const own = async () => { const t = await prompt({ title: '每次要填的欄位', text: '貼上前會先問你要填什麼。', placeholder: '例如：對方稱呼', ok: '放進去', validate: (v) => (!v.trim() ? '取個名字' : /[{}\n]/.test(v) || v.trim().length > 16 ? '十六個字以內，不能有大括號' : '') }); if (t?.trim()) insert(t.trim()); };
  const save = () => {
    const data = { title: title.trim() || text.trim().split('\n')[0].slice(0, 24), text };
    if (p?.id) { store.update(p.id, data, { label: '改片語' }); toast('改好了', { undo: true }); } else { store.create('phrase', data, { label: '新的片語' }); toast('片語存好了', { undo: true, icon: 'check' }); } close(true);
  };
  return html`<div class="cz-form"><${Field} label="內容"><${Area} areaRef=${box} value=${text} rows=${5} auto onInput=${setText} placeholder=${'例如：\n{對方稱呼} 您好，\n附上這次的稿件，{日期} 前給我回覆就可以。'} aria-label="片語內容" /></${Field}>
    <${Field} label="會自己換的字" hint="貼上時換成當下的內容"><div class="cz-chips">${VARS.map((v) => html`<${Chip} key=${v.id} title=${v.hint} onClick=${() => insert(v.id)}>${v.id}</${Chip}>`)}<button type="button" class="cz-chip is-ghost" onClick=${own}><span>自己取一個</span></button></div></${Field}>
    ${/\{[^{}\n]+\}/.test(text) && html`<${Field} label="貼出來會是"><p class="cb-ex">${example(text)}</p></${Field}>`}
    <${Field} label="名稱"><${Input} value=${title} onInput=${setTitle} placeholder=${text.trim().split('\n')[0].slice(0, 24) || '自己認得就好'} /></${Field}>
    <${Btn} kind="primary" size="l" block disabled=${!text.trim()} onClick=${save}>存起來</${Btn}></div>`;
}
/** p 沒有 id 就是新的（可以先帶 text） */
export async function openPhrase(p) { await css(); return sheet(({ close }) => html`<${Edit} p=${p} close=${close} />`, { title: p?.id ? '改片語' : '新的片語', size: 'm', center: true }).done; }

function Fill({ p, need, close }) {
  const [v, setV] = useState(() => { const old = settings.peek('clip.values', {}); return Object.fromEntries(need.map((k) => [k, old[k] || ''])); }), ready = need.every((k) => v[k].trim());
  const done = (e) => { e.preventDefault(); if (!ready) return; settings.set('clip.values', { ...settings.peek('clip.values', {}), ...v }); close(v); };
  // 第一格用 data-auto：面板一出現就由面板自己把游標放進來。Input 的 auto 是晚 60 毫秒才放，機器忙的時候會拖到填完、面板正在收的那一刻才發生，
  // 把游標從剛貼好的地方搶回這張快消失的面板，接著打的字就不見了。手機上面板不會自己放游標，才留著 auto
  return html`<form class="cz-form" onSubmit=${done}>${need.map((k, i) => html`<${Field} key=${k} label=${k}><${Input} value=${v[k]} onInput=${(t) => setV({ ...v, [k]: t })} data-auto=${i === 0 ? '' : undefined} auto=${i === 0 && isPhone.value} aria-label=${k} /></${Field}>`)}<p class="cb-ex">${example(p.text, Object.fromEntries(Object.entries(v).filter(([, t]) => t.trim())))}</p><${Btn} kind="primary" size="l" block type="submit" disabled=${!ready}>填好了</${Btn}></form>`;
}
/** 要用一個片語：有沒填的欄位先問 → { text, cursor }，按取消回 null */
export async function fillPhrase(p) {
  const name = myName(), need = asks(p.text, { name }); let values = {};
  if (need.length) { await css(); values = await sheet(({ close }) => html`<${Fill} p=${p} need=${need} close=${close} />`, { title: p.title || '片語', size: 's', center: true }).done; if (!values) return null; }
  store.update(p.id, { usedAt: nowISO() }, { undo: false }); return fillIn(p.text, { name, clip: uses(p.text, '剪貼簿') ? lastClip() : '', values });
}
