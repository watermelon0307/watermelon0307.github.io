// 上鎖空間的密碼面板：打開、第一次設定、忘記時用備用碼、關掉鎖。
import { html, useState } from '../../core/lib.mjs';
import { sheet, Btn, Input, Field, Icon, toast, copyText, loadCSS } from '../../core/ui.mjs';
import { setPin, checkPin, dropPin, hasPin, open } from './guard.mjs';
import { setSpace } from './space.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const ask = (View, s, title) => sheet(({ close }) => html`<${View} s=${s} close=${close} />`, { title, size: 's', center: true, cls: 'sp-pin' }).done;
/** 問密碼，對了就打開。這台裝置還沒設過密碼（從別台同步來的）就先設一組 */
export async function askCode(s) { const ok = (await hasPin(s.id)) ? await ask(Enter, s, `打開「${s.title}」`) : await ask(Make, s, '設定這台裝置的密碼'); if (ok) open(s.id); return !!ok; }
/** 替空間上鎖。設好之後先維持打開，離開才會鎖上 */
export async function lockSpace(s) { if (!(await ask(Make, s, `替「${s.title}」上鎖`))) return false; open(s.id); setSpace(s.id, { lock: true }, `「${s.title}」上鎖`, { undo: false }); toast('鎖好了，離開這個空間就會鎖上', { icon: 'lock-keyhole' }); return true; }
export async function unlockForGood(s) { if ((await hasPin(s.id)) && !(await ask(Enter, s, '先確認是你'))) return false; await dropPin(s.id); setSpace(s.id, { lock: false }, `「${s.title}」不再上鎖`, { undo: false }); toast('不再上鎖了', { icon: 'lock-keyhole-open' }); return true; }

function Enter({ s, close }) {
  const [v, set] = useState(''), [lost, setLost] = useState(false), [bad, setBad] = useState(''), [busy, setBusy] = useState(false);
  const go = async () => { if (!v || busy) return; setBusy(true); try { if (await checkPin(s.id, v, { rescue: lost })) return close(true); setBad(lost ? '備用碼不對，看看有沒有打錯。' : '密碼不對，再試一次。'); set(''); } catch (e) { setBad(e.message); } setBusy(false); };
  return html`<div class="sp-form"><${Field} label=${lost ? '備用碼' : '密碼'} error=${bad}><${Input} key=${lost} auto type=${lost ? 'text' : 'password'} value=${v} autocomplete="off" aria-label=${lost ? '備用碼' : '密碼'} placeholder=${lost ? '設定密碼時給你的那一組' : ''} onInput=${(x) => { set(x); setBad(''); }} onEnter=${go} /></${Field}><${Btn} kind="primary" size="l" block busy=${busy} disabled=${!v} onClick=${go}>打開</${Btn}><${Btn} kind="plain" size="s" onClick=${() => { setLost(!lost); set(''); setBad(''); }}>${lost ? '用密碼打開' : '忘記密碼'}</${Btn}></div>`;
}
function Make({ s, close }) {
  const [a, setA] = useState(''), [b, setB] = useState(''), [code, setCode] = useState(''), [busy, setBusy] = useState(false), bad = b && a !== b ? '兩次打的不一樣' : a && a.length < 4 ? '至少四個字' : '';
  const go = async () => { if (bad || !a || a !== b) return; setBusy(true); try { setCode(await setPin(s.id, a)); } catch (e) { toast(e.message, { tone: 'bad' }); } setBusy(false); };
  if (code) return html`<div class="sp-form"><p>忘記密碼時，用這組備用碼打開。只會出現這一次，先記在安全的地方。</p><button type="button" class="sp-code" onClick=${() => copyText(code)}><b>${code}</b><${Icon} n="copy" /></button><${Btn} kind="primary" size="l" block onClick=${() => close(true)}>記好了</${Btn}></div>`;
  return html`<div class="sp-form"><${Field} label="密碼"><${Input} auto type="password" value=${a} autocomplete="new-password" aria-label="密碼" onInput=${setA} /></${Field}><${Field} label="再打一次" error=${bad}><${Input} type="password" value=${b} autocomplete="new-password" aria-label="再打一次" onInput=${setB} onEnter=${go} /></${Field}><p class="cz-dim">鎖著的時候，裡面的東西不會出現在清單、搜尋和今日。這是把內容遮起來，不是加密；密碼只存在這台裝置。</p><${Btn} kind="primary" size="l" block busy=${busy} disabled=${!a || a !== b || !!bad} onClick=${go}>設定</${Btn}></div>`;
}
