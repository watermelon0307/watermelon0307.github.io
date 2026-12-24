// 找人說話、把心情寫下來，還有「先關心你」那張卡片。心情盒、和芝芝說話、快速記錄共用。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { today } from '../../core/time.mjs';
import { isOn } from '../../core/registry.mjs';
import { Btn, IconBtn, Input, Area, Field, Row, List, sheet, toast, pickObject, cx, loadCSS } from '../../core/ui.mjs';
import { helpHere, OTHER_PLACES } from '../../text/care.mjs';
import { addMood, allMoods, contacts, hotline } from './data.mjs';
import { Faces } from './faces.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);

// 寫在心情紀錄裡，不寫進筆記，這樣芝芝和搜尋一樣看不到
export function openWrite() {
  sheet(({ close }) => {
    const now = allMoods().filter((o) => o.date === today()).at(-1), [v, setV] = useState(now?.value || null), [text, setText] = useState(now?.note || '');
    const save = () => { if (now) store.update(now.id, { value: v, note: text }, { label: '寫下來' }); else addMood(v, { note: text }); toast('收在盒子裡了', { undo: true }); close(); };
    return html`<div class="cz-form"><${Area} value=${text} onInput=${setText} rows=${8} placeholder="想寫什麼都可以" auto /><${Faces} small value=${v} onPick=${setV} /><${Btn} kind="primary" size="l" block disabled=${!v} onClick=${save}>${v ? '收起來' : '選一個最像現在的'}</${Btn}></div>`;
  }, { title: '寫下來', icon: 'pen-line' });
}
const digits = (s) => String(s || '').replace(/[^\d+#*,]/g, '');
const Reach = ({ tel }) => html`<a class="cz-btn is-soft is-s" href=${'tel:' + digits(tel)}><span>打電話</span></a>${/^09\d{8}$|^\+/.test(digits(tel)) && html`<a class="cz-btn is-soft is-s" href=${'sms:' + digits(tel)}><span>傳訊息</span></a>`}`;
export function openContacts() { sheet(() => html`<${Contacts} />`, { title: '可以找的人', icon: 'phone', size: 's' }); }
function Contacts() {
  const list = contacts(), line = hotline(), [add, setAdd] = useState(null), save = (x) => settings.set('mood.contacts', x);
  const fromPeople = async (e) => { const p = await pickObject(e.currentTarget, { kinds: ['person'], title: '從人物裡挑' }); if (p) setAdd({ name: p.title || p.name || '', tel: p.phones?.[0]?.value || p.phones?.[0]?.number || (typeof p.phones?.[0] === 'string' ? p.phones[0] : '') }); };
  return html`<div class="mo-who">${list.length > 0 && html`<${List}>${list.map((c) => html`<${Row} key=${c.id} icon="phone" title=${c.name} sub=${[c.tel, c.note].filter(Boolean).join('・')} end=${html`<${Reach} tel=${c.tel} /><${IconBtn} n="x" size="s" label=${'拿掉' + c.name} onClick=${() => save(list.filter((x) => x !== c))} />`} />`)}</${List}>`}
    ${add ? html`<form class="cz-form" onSubmit=${(e) => { e.preventDefault(); if (!add.name.trim() || !digits(add.tel)) return toast('寫上名字和電話', { tone: 'warn' }); save([{ id: 'c' + Date.now().toString(36), name: add.name.trim(), tel: add.tel.trim(), note: '' }, ...list]); setAdd(null); }}><div class="cz-form-2"><${Field} label="名字"><${Input} value=${add.name} onInput=${(name) => setAdd({ ...add, name })} auto /></${Field}><${Field} label="電話"><${Input} type="tel" value=${add.tel} onInput=${(tel) => setAdd({ ...add, tel })} /></${Field}></div><${Btn} kind="primary" block type="submit">加進來</${Btn}></form>`
    : html`<div class="cz-line"><${Btn} icon="user-plus" onClick=${() => setAdd({ name: '', tel: '' })}>加一個信任的人</${Btn}><${Btn} kind="plain" onClick=${fromPeople}>從人物裡挑</${Btn}>${line && !list.some((c) => c.id === line.id) && html`<${Btn} kind="plain" onClick=${() => save([...list, line])}>放回${line.name}</${Btn}>`}</div>`}</div>`;
}

const SAY = { life: '聽你這樣說，我有點擔心你。', hurt: '這不是你的錯，也不用一個人處理。' };
/**
 * 有人說不想活了、被傷害了：先關心人，給這個地方打得通的電話和他自己放的人。
 * kind：needsCare() 的結果　write：要不要「寫下來」　onPlain：給了就有「不是在說這個」，按了照平常處理
 */
export function CareCard({ kind = 'life', write = true, onPlain, class: c }) {
  const here = helpHere(), hurt = kind === 'hurt', lines = here?.[hurt ? 'hurt' : 'life'] || [], same = (p) => (x) => digits(x.tel) === digits(p.tel), mine = contacts().filter((p) => !lines.some(same(p))), list = [...mine.filter((p) => p.id !== hotline()?.id), ...lines, ...mine.filter((p) => p.id === hotline()?.id)], now = here?.now || [];   // 自己放的人排最前面，再來是管這件事的專線；專線就算以前拿掉了，這時候也要看得到
  return html`<section class=${cx('mo-care', c)} role="note" aria-label="先關心你"><b>${SAY[kind] || SAY.life}</b>
    <p>${hurt ? '現在有危險的話，先離開那裡' : '你現在安全嗎？有立刻的危險'}，${now.length ? html`請打 ${now.map((n, i) => html`${i > 0 && ' 或 '}<a class="cz-link" key=${n} href=${'tel:' + n}>${n}</a>`)}` : '請打當地的緊急電話'}，或找身邊的人陪著你。</p>
    ${list.length > 0 && html`<${List}>${list.map((x) => html`<${Row} key=${x.id} icon="phone" title=${x.name} sub=${[x.tel, x.note].filter(Boolean).join('・')} end=${html`<${Reach} tel=${x.tel} />`} />`)}</${List}>`}
    ${!here && html`<p><a class="cz-link" href=${OTHER_PLACES} target="_blank" rel="noopener noreferrer">各國的求助專線</a></p>`}
    <div class="cz-line">${write && isOn('mood') && html`<${Btn} size="s" icon="pen-line" onClick=${openWrite}>寫下來</${Btn}>`}<${Btn} size="s" kind="plain" icon="user-plus" onClick=${openContacts}>放一個信任的人</${Btn}></div>
    ${onPlain && html`<button type="button" class="mo-care-no" onClick=${onPlain}>不是在說這個，照平常處理</button>`}</section>`;
}
