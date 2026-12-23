// 設定密碼、換密碼、關掉鎖。先講清楚它擋得住什麼、忘記了怎麼辦，再讓人設。
import { html, useState } from '../../core/lib.mjs';
import { sheet, Options, Field, Input, Btn, Check, toast, copyText, download, loadCSS } from '../../core/ui.mjs';
import { today } from '../../core/time.mjs';
import { lockCfg, setLock, dropLock, check, tellTabs } from './lock.mjs';
import { Dots } from './lock-view.mjs';

loadCSS(new URL('./lock.css', import.meta.url).href);
const EASY = /^(\d)\1+$|^(?:0123|1234|2345|3456|4567|5678|6789|01234|12345|23456|34567|45678|56789|012345|123456|234567|345678|456789|1212|0000|9876|4321|654321)$/;
function Pin({ onDone }) {
  const [a, setA] = useState(''), [b, setB] = useState(''), only = (f) => (v) => f(v.replace(/\D/g, '').slice(0, 6)), bad = b && a.length === b.length && a !== b ? '兩次不一樣' : b.length > a.length ? '兩次不一樣' : '', ok = /^\d{4,6}$/.test(a) && a === b;
  const box = { type: 'password', inputmode: 'numeric', autocomplete: 'off', maxlength: 6 };
  return html`<${Field} label="密碼（4 到 6 位數字）" hint=${EASY.test(a) ? '這組很好猜，換一組會比較安全。' : ''}><${Input} ...${box} value=${a} onInput=${only(setA)} auto aria-label="密碼" /></${Field}><${Field} label="再輸入一次" error=${bad}><${Input} ...${box} value=${b} onInput=${only(setB)} onEnter=${() => ok && onDone(a)} aria-label="再輸入一次密碼" /></${Field}><${Btn} kind="primary" size="l" block disabled=${!ok} onClick=${() => onDone(a)}>下一步</${Btn}>`;
}
function Draw({ onDone }) {
  const [first, set] = useState(''), [say, setSay] = useState('');
  const done = (c) => { if (c.length < 4) return setSay('至少連四個點。'); if (!first) { set(c); setSay(''); } else if (c === first) onDone(c); else { set(''); setSay('兩次不一樣，重新畫一次。'); } };
  return html`<h4>${say || (first ? '再畫一次，確認記得' : '畫出你的圖形，至少四個點')}</h4><${Dots} key=${first ? 2 : 1} onDone=${done} bad=${!!say && !first} />`;
}
function Setup({ close, change }) {
  const [kind, setKind] = useState(lockCfg.peek().kind || 'pin'), [rescue, setRescue] = useState(''), [kept, setKept] = useState(false), [busy, setBusy] = useState(false);
  const make = async (code) => { setBusy(true); try { setRescue(await setLock({ kind, code })); tellTabs('cfg'); } catch (e) { console.error(e); toast('沒有設好，再試一次。', { tone: 'bad' }); } setBusy(false); };
  if (rescue) return html`<div class="lk-set"><p>忘記密碼時，只有這組<b>救援碼</b>能打開。它只出現這一次，抄下來或存在別的地方，不要只放在芝芝裡。</p><div class="lk-code" data-rescue>${rescue}</div><div class="cz-form-2"><${Btn} block icon="copy" onClick=${async () => { if (await copyText(rescue)) toast('已複製'); }}>複製</${Btn}><${Btn} block icon="download" onClick=${() => download(`芝芝的救援碼（${today()}）\n${rescue}\n\n忘記上鎖密碼時，在鎖的畫面按「忘記密碼」輸入。\n`, '芝芝救援碼.txt', 'text/plain;charset=utf-8')}>存成檔案</${Btn}></div><label class="cz-line"><${Check} on=${kept} onChange=${setKept} label="我存好了" /><span>我存好了</span></label><${Btn} kind="primary" size="l" block disabled=${!kept} onClick=${() => { close(true); toast(change ? '密碼換好了' : '上鎖設好了', { tone: 'ok' }); }}>完成</${Btn}></div>`;
  return html`<div class="lk-set"><p>鎖住時要輸入密碼才看得到內容。它只擋畫面，資料沒有另外加密；要加密的放進密碼箱。</p><${Options} label="用什麼打開" cols=${2} value=${kind} onChange=${setKind} options=${[{ v: 'pin', label: '數字密碼', icon: 'hash' }, { v: 'draw', label: '圖形密碼', icon: 'route' }]} />${busy ? html`<p>處理中…</p>` : kind === 'pin' ? html`<${Pin} onDone=${make} />` : html`<${Draw} onDone=${make} />`}</div>`;
}
// 改密碼或關掉之前先確認是本人：手機借人時才不會被順手關掉
function Ask({ close }) {
  const cfg = lockCfg.value, [v, set] = useState(''), [say, setSay] = useState(''), go = async (c) => { const r = await check(c); if (r.ok) close(true); else { set(''); setSay(r.wait ? '錯太多次了，等一下再試。' : '不對，再試一次。'); } };
  return html`<div class="lk-set">${cfg.kind === 'draw' ? html`<h4>${say || '畫出現在的圖形'}</h4><${Dots} onDone=${go} bad=${!!say} />` : html`<${Field} label="現在的密碼" error=${say}><${Input} type="password" inputmode="numeric" autocomplete="off" maxlength=${6} value=${v} onInput=${(x) => { set(x.replace(/\D/g, '')); setSay(''); }} onEnter=${() => go(v)} auto aria-label="現在的密碼" /></${Field}><${Btn} kind="primary" block disabled=${v.length < 4} onClick=${() => go(v)}>確認</${Btn}>`}</div>`;
}
export const askCode = (title = '先確認是你') => (lockCfg.peek().on ? sheet(({ close }) => html`<${Ask} close=${close} />`, { title, size: 's', center: true }).done : Promise.resolve(true));
export async function openLockSetup({ change = false } = {}) { if (change && !(await askCode())) return false; return !!(await sheet(({ close }) => html`<${Setup} close=${close} change=${change} />`, { title: change ? '換密碼' : '上鎖', size: 's' }).done); }
export async function turnOffLock() { if (!(await askCode('關掉上鎖'))) return false; await dropLock(); tellTabs('cfg'); toast('上鎖關掉了'); return true; }
