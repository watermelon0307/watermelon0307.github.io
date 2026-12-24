// 提醒：先看得到「現在收不收得到」，再調聲音、安靜時段，和芝芝關著時怎麼辦。
import { html, useState, useEffect } from './use.mjs';
import { settings } from '../../core/settings.mjs';
import { permission, whyNot, askPermission, show, push, enablePush, disablePush } from '../../core/notify.mjs';
import { alerts, upcoming, chime, dismiss } from '../../core/remind.mjs';
import { me, openWarmth } from '../../core/account.mjs';
import { isOn as petIsOn, tells, tellOn } from '../mascot/pet.mjs';
import { today, ymd, hm, fmtRelDay } from '../../core/time.mjs';
import { go } from '../../core/router.mjs';
import { isOn } from '../../core/registry.mjs';
import { Toggle, TimeField, Btn, Icon, toast, loadCSS } from '../../core/ui.mjs';
import { Group, Line, Jump, Switch } from './parts.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const UA = navigator.userAgent;
const REOPEN = /iPhone|iPad/.test(UA) ? '到 iPhone 的「設定」，找到「通知」裡的芝芝，打開允許通知。' : /Android/.test(UA) ? '按網址列左邊的圖示，進「權限」，把通知改成允許。' : /Firefox/.test(UA) ? '按網址列左邊的鎖頭，把「傳送通知」的封鎖拿掉。' : /Safari/.test(UA) && !/Chrome/.test(UA) ? '到 Safari 的「設定」→「網站」→「通知」，把這個網站改成允許。' : '按網址列左邊的圖示，把通知改成允許。';
// 在瀏覽器或手機的設定裡打開通知，芝芝不會收到消息；回到這一頁時自己再看一次
const look = () => { if (typeof Notification !== 'undefined' && permission.peek() !== Notification.permission) permission.value = Notification.permission; };
function Now() {
  useEffect(() => { look(); addEventListener('focus', look); document.addEventListener('visibilitychange', look); return () => { removeEventListener('focus', look); document.removeEventListener('visibilitychange', look); }; }, []);
  const p = permission.value, ask = async () => { const r = await askPermission(); toast(r === 'granted' ? '可以收到通知了' : '沒有打開。之後要用再按一次就好。', { tone: r === 'granted' ? 'ok' : undefined }); };
  const say = { granted: ['bell-ring', '通知開著', '時間到了會跳系統通知。'], default: ['bell', '還沒打開系統通知', '沒打開的話，只有看著芝芝時才會知道時間到了。'], denied: ['bell-off', '通知被瀏覽器關掉了', REOPEN], unsupported: ['bell-off', '這裡沒辦法跳系統通知', whyNot()] }[p] || [];
  return html`<div class=${'st-top' + (p === 'granted' ? '' : ' is-bad')} data-set="allow"><${Icon} n=${say[0]} /><div><b>${say[1]}</b><small>${say[2]}</small></div>${p === 'default' ? html`<${Btn} kind="primary" onClick=${ask}>打開通知</${Btn}>` : ''}</div>`;
}
// 三種各自開關。同一則在畫面裡只說一次：桌寵在就由牠說，不會再跳一張卡
const ways = () => ({ pet: tells(), card: settings.get('remind.card', true), system: settings.get('remind.system', true) });
function Ways() {
  const w = ways(), pet = w.pet ? '走過來用泡泡說，就不再跳提醒卡' : petIsOn() ? '牠在桌面上，但不說提醒' : '打開的話，芝芝會到桌面上來說';
  return html`<${Group} title="時間到了，用什麼告訴你"><${Line} id="pet" title="芝芝桌寵" sub=${pet}><${Toggle} on=${w.pet} label="芝芝桌寵" onChange=${tellOn} /></${Line}>
    <${Switch} id="card" k="remind.card" def=${true} title="提醒卡" sub="從畫面上方滑出來" /><${Switch} id="system" k="remind.system" def=${true} title="系統通知" sub="沒在看芝芝的時候跳出來" />
    ${!w.pet && !w.card && !w.system && html`<p class="st-say">三種都關著，時間到了不會告訴你。</p>`}</${Group}>`;
}
async function tryOne() {
  if (!Object.values(ways()).some(Boolean)) return toast('三種都關著，先打開一種再試。', { tone: 'warn' });
  const key = 'try' + Date.now(), body = '看得到這一則，就表示提醒是通的。'; alerts.value = [...alerts.peek(), { key, t: Date.now(), channel: 'pet', title: '芝芝試一則提醒', body, icon: 'bell-ring', tone: 'cheese' }].slice(-6);
  setTimeout(dismiss, 6000, key);                                                    // 試的這一則會蓋住右邊的開關，看到了就自己收掉
  if (settings.peek('remind.sound', true)) chime(); const sent = settings.peek('remind.system', true) && (await show({ title: '芝芝試一則提醒', body, tag: 'cz-try', url: '#/settings/remind' }));
  if (!sent) toast(permission.peek() === 'granted' ? '只跳在芝芝裡：系統通知在這一頁關著。' : '只跳在芝芝裡：系統通知還沒打開。', { tone: 'warn' });
}
function Away() {
  const p = push.value, [busy, set] = useState(false), why = whyNot(), signed = me.value.signedIn;
  const login = () => toast('要先登入餘溫帳號，才有人能在芝芝關著時送通知。', { tone: 'warn', action: { label: '去登入', run: () => openWarmth() }, ms: 8000 });
  const flip = async (on) => { if (on && !signed) return login(); set(true); try { if (on) await enablePush(); else await disablePush(); toast(on ? '芝芝關著也會提醒你' : '關著的時候不再提醒'); } catch (e) { if (e.code === 'login') login(); else toast(e.message, { tone: 'warn', ms: 8000 }); } set(false); };
  const cal = () => import('../calendar/open.mjs').then((m) => m.openExtra('sync', { date: today() }), () => go('#/calendar'));
  return html`<${Group} title="芝芝沒開著的時候">
      <${Line} id="push" title="關著也提醒我" sub=${why || p.state || (signed ? '把時間交給餘溫的推播服務，到了送一則通知。' : '要登入餘溫帳號，而且裝置連得上網。')} bad=${!!p.state}><${Toggle} on=${p.on} disabled=${busy || (!!why && !p.on)} label="關著也提醒我" onChange=${flip} /></${Line}>
      ${p.on && html`<${Switch} id="detail" k="push.detail" title="推播上寫出是什麼事" sub="關著時只寫「芝芝提醒你」，標題不會離開這台裝置" />`}
      <${Jump} title="把日程加進手機的行事曆" sub="很重要的事，用手機內建的鬧鐘最保險" onClick=${cal} /></${Group}>
    <p class="st-say">網頁關掉以後不會自己醒來。芝芝開著時（放在背景的分頁也算）會準時提醒；關掉以後，要靠上面這兩個方法。</p>`;
}
// 網頁碰不到的三個地方：照實說怎麼做得到，附上現成的入口
const MAIL = '每件日程開始前 30 分鐘寄信給我';
function Elsewhere() {
  const save = () => import('../calendar/open.mjs').then((m) => m.openExtra('export', { full: true }), () => go('#/calendar')), mail = () => go('#/flow/new?text=' + encodeURIComponent(MAIL));
  return html`<${Group} title="手錶、信箱和鎖定畫面">
    <${Jump} id="watch" title="手錶" sub="手錶跟著手機響。把日程存成檔案，用手機的行事曆打開，時間到了兩邊都會提醒。" onClick=${save} />
    ${isOn('flow') && html`<${Jump} id="mail" title="電子郵件" sub="做一條自動化，日程開始前寄信給你。要先接上信箱，芝芝也要開著。" onClick=${mail} />`}
    <${Line} id="lock" title="鎖定畫面" sub="網頁放不上鎖定畫面。日程加進手機的行事曆以後，用它的小工具就看得到。" /></${Group}>`;
}
function Next() {
  const list = upcoming.value.slice(0, 4);
  return html`<${Group} title="接下來會提醒">${list.map((r) => html`<${Line} key=${r.key} title=${r.title}><em>${ymd(new Date(r.t)) === today() ? '' : fmtRelDay(ymd(new Date(r.t))) + ' '}${hm(new Date(r.t))}</em></${Line}>`)}
    <${Jump} title="提醒中心" sub="鬧鐘，還有這七天的每一個提醒" onClick=${() => go('#/remind')} /></${Group}>`;
}
export default function Remind() {
  const q = settings.get('remind.quiet', { on: true, from: '23:00', to: '07:30' }), put = (p) => settings.set('remind.quiet', { ...q, ...p });
  return html`<${Now} />
    <${Ways} />
    <${Group}><${Switch} id="sound" k="remind.sound" def=${true} title="提醒時有聲音" />
      <${Line} id="try" title="試一則"><${Btn} size="s" onClick=${tryOne}>試試看</${Btn}></${Line}></${Group}>
    <${Group} title="安靜時段"><${Line} id="quiet" title="晚上不要吵我" sub="這段時間的提醒先收著，結束時一次告訴你。急的還是會響。"><${Toggle} on=${q.on} label="安靜時段" onChange=${(on) => put({ on })} /></${Line}>
      ${q.on && html`<${Line} title="從幾點到幾點" wide><span class="st-span"><${TimeField} size="s" label="安靜時段開始" clear=${false} value=${q.from} onChange=${(from) => from && put({ from })} /><i>到</i><${TimeField} size="s" label="安靜時段結束" clear=${false} value=${q.to} onChange=${(to) => to && put({ to })} /></span></${Line}>`}</${Group}>
    <${Away} /><${Elsewhere} /><${Next} />`;
}
