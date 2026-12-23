// 上鎖與打開。密碼只留雜湊在這台裝置；忘記時用當初給的救援碼。
import { html, useState } from '../../core/lib.mjs';
import { sheet, Btn, Input, Field, toast, copyText, useAsync } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { setPin, checkPin, dropPin, hasPin, openBook, shutBook, markBook } from './shut.mjs';

const Code = (p) => html`<${Input} type="password" inputmode="numeric" autocomplete="off" maxlength="24" ...${p} />`;
function SetUp({ id, close, reopen }) {
  const [a, setA] = useState(''), [b, setB] = useState(''), [rescue, setRescue] = useState(''), [bad, setBad] = useState(''), [busy, setBusy] = useState(false);
  const go = async (e) => { e.preventDefault(); if (a.length < 4) return setBad('至少四個字'); if (a !== b) return setBad('兩次打的不一樣'); setBusy(true); try { setRescue(await setPin(id, a)); if (reopen) openBook(id); else { markBook(id, true); shutBook(id); } } catch (x) { setBad(x.message); } setBusy(false); };
  if (rescue) return html`<div class="jn-tray"><p>鎖好了。忘記密碼的時候，用這組救援碼打開：</p><p class="jn-code">${rescue}</p><p class="jn-say">只會出現這一次，抄下來或存到別的地方。</p><div class="jn-two"><${Btn} icon="copy" onClick=${async () => { if (await copyText(rescue)) toast('拷貝了'); }}>拷貝</${Btn}><${Btn} kind="primary" onClick=${() => close(true)}>記好了</${Btn}></div></div>`;
  return html`<form class="jn-tray" onSubmit=${go}><p class="jn-say">${reopen ? '這台裝置還沒有這一本的密碼，先設一組。' : '鎖上之後，內容不會出現在搜尋、今日和月曆，芝芝也看不到。這是擋住順手翻看，不是加密。'}</p><${Field} label="密碼" error=${bad}><${Code} value=${a} auto onInput=${(v) => { setA(v); setBad(''); }} /></${Field}><${Field} label="再打一次"><${Code} value=${b} onInput=${(v) => { setB(v); setBad(''); }} /></${Field}><${Btn} kind="primary" type="submit" block busy=${busy}>${reopen ? '設好並打開' : '鎖上'}</${Btn}></form>`;
}
function Open({ id, close, ok }) {
  const [a, setA] = useState(''), [bad, setBad] = useState(''), [rescue, setRescue] = useState(false), has = useAsync(() => hasPin(id), [id]); if (has.data === false) return html`<${SetUp} id=${id} close=${close} reopen />`;
  const go = async (e) => { e.preventDefault(); try { if (await checkPin(id, a.trim(), { rescue })) { await ok?.(); openBook(id); close(true); } else { setBad(rescue ? '救援碼不對' : '密碼不對'); setA(''); } } catch (x) { setBad(x.message); } };
  return html`<form class="jn-tray" onSubmit=${go}><${Field} label=${rescue ? '救援碼' : '密碼'} error=${bad}><${rescue ? Input : Code} key=${rescue} value=${a} auto onInput=${(v) => { setA(v); setBad(''); }} /></${Field}><${Btn} kind="primary" type="submit" block>打開</${Btn}><${Btn} kind="plain" onClick=${() => { setRescue(!rescue); setA(''); setBad(''); }}>${rescue ? '用密碼' : '忘記密碼'}</${Btn}></form>`;
}
const title = (id) => store.peek(id)?.title || '手帳';
export const askLock = (id) => sheet(({ close }) => html`<${SetUp} id=${id} close=${close} />`, { title: `鎖上「${title(id)}」`, size: 's', center: true }).done;
export const askOpen = (id) => sheet(({ close }) => html`<${Open} id=${id} close=${close} />`, { title: `打開「${title(id)}」`, size: 's', center: true }).done;
/** 不再上鎖：先確認是本人 */
export const askUnlock = (id) => sheet(({ close }) => html`<${Open} id=${id} close=${close} ok=${async () => { await dropPin(id); markBook(id, false); toast('不再上鎖了'); }} />`, { title: '不再上鎖', size: 's', center: true }).done;
