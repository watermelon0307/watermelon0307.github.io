// 我與帳號：芝芝怎麼稱呼你、頭像，還有餘溫帳號現在的狀態。沒登入也什麼都能用。
import { html, useAsync } from './use.mjs';
import { settings } from '../../core/settings.mjs';
import { me, quota, readCoins, openWarmth } from '../../core/account.mjs';
import { blobs } from '../../core/blobs.mjs';
import { usedIn } from '../../ai/limits.mjs';
import { online } from '../../shell/state.mjs';
import { Avatar, Input, Area, Field, Btn, Icon, menu, pickFiles, toast, loadCSS } from '../../core/ui.mjs';
import { Group, Line, Jump } from './parts.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
// 頭像裁成正方形再存：原圖可能十幾 MB，側欄每次都要畫它
async function square(file, side = 320) {
  const bmp = await createImageBitmap(file), n = Math.min(bmp.width, bmp.height), c = document.createElement('canvas'); c.width = c.height = side;
  c.getContext('2d').drawImage(bmp, (bmp.width - n) / 2, (bmp.height - n) / 2, n, n, 0, 0, side, side); bmp.close?.();
  return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('轉檔失敗'))), 'image/jpeg', 0.9));
}
const setAvatar = async (id) => { const old = settings.peek('me.avatar'); settings.set('me.avatar', id); if (old) await blobs.remove(old); };
async function choose() {
  const [file] = await pickFiles({ accept: 'image/*' }); if (!file) return;
  try { await setAvatar(await blobs.put(await square(file), { name: '頭像.jpg' })); } catch { toast('這張圖片打不開，換一張 JPG 或 PNG 試試。', { tone: 'warn' }); }
}
function Me() {
  const pic = settings.get('me.avatar'), u = me.value, name = settings.get('me.name', '');
  return html`<div class="st-me"><button type="button" data-set="avatar" aria-label="換頭像" onClick=${(e) => (pic ? menu(e.currentTarget, [{ label: '換一張', icon: 'image', run: choose }, { label: '拿掉頭像', icon: 'x', run: () => setAvatar(undefined) }], { title: '頭像' }) : choose())}><${Avatar} name=${name || u.name || '我'} src=${pic} size=${72} /><i><${Icon} n="camera" /></i></button>
      <div data-set="name"><${Field} label="芝芝怎麼叫你"><${Input} value=${name} maxlength=${20} placeholder=${u.name || '你的名字或暱稱'} onInput=${(v) => settings.set('me.name', v.trim() ? v : undefined)} autocomplete="nickname" aria-label="稱呼" /></${Field}></div></div>
    <div data-set="about"><${Field} label="讓芝芝認識你" hint="和芝芝說話時，會跟問題一起給 AI 看。"><${Area} rows=${3} maxlength=${1500} value=${settings.get('ai.about', '')} onInput=${(v) => settings.set('ai.about', v.trim() ? v : undefined)} placeholder="例如：我在做一款獨立遊戲，平日晚上才有空，喜歡簡短的回答。" aria-label="讓芝芝認識你" /></${Field}></div>`;
}

const num = (n) => Number(n || 0).toLocaleString('en-US');
function SignedIn() {
  const u = me.value, net = online.value, [d, , again, busy] = useAsync(async () => { if (!net) return null; const [q, c] = await Promise.allSettled([quota(), readCoins()]); const v = { q: q.value || null, c: c.value ?? null }; return { ...v, bad: (!v.q ? 1 : 0) + (v.c == null ? 1 : 0) }; }, [u.id, net]);
  const q = d?.q, used = (q?.used?.chat || 0) + (q?.used?.adv || 0), max = q?.limits?.chat || 0, wait = busy && !d ? '讀取中' : !net ? '離線' : '讀不到';
  return html`<${Line} id="warmth" title=${u.name || '餘溫帳號'} sub=${q?.name ? `已登入・${q.name}` : '已登入'}><${Btn} size="s" onClick=${() => openWarmth('Account.dc.html')}>帳號</${Btn}></${Line}>
    <${Line} id="coins" title="虹幣">${d?.c != null ? html`<b>${num(d.c)}</b>` : html`<em>${wait}</em>`}</${Line}>
    <div class="st-line" data-set="usage"><div class="st-t"><b>今天的對話</b>${max ? html`<div class="st-meter" role="img" aria-label=${`用了 ${used} 次，共 ${max} 次`}><i style=${{ width: Math.min(100, (used / max) * 100) + '%' }} /></div>` : ''}</div><div class="st-c">${q ? html`<b>${num(used)}</b><i>/ ${num(max)} 次</i>` : html`<em>${wait}</em>`}</div></div>
    ${!!d?.bad && net && html`<${Line} title=${d.bad > 1 ? '現在讀不到餘溫的資料' : '有一部分現在讀不到'} sub="可能是服務在忙，本機的東西都不受影響。" bad><${Btn} size="s" busy=${busy} onClick=${again}>再試一次</${Btn}></${Line}>`}`;
}
// 登入前寫的東西放在另一份資料裡。還有沒搬的才出現這一行
function Before() {
  const u = me.value, [l, , again] = useAsync(() => import('../../core/owner.mjs').then(async (m) => { const v = await m.leftBehind(); return v && { ...v, text: m.wordsOf(v) }; }).catch(() => null), [u.id]); if (!l) return null;
  const go = async () => { const m = await import('../../core/owner.mjs'); if (await m.askOwner({ force: true })) again(); };
  return html`<${Line} id="before" title="登入前寫的東西" sub=${`${l.text}，還沒搬到這個帳號`}><${Btn} size="s" onClick=${go}>搬過來</${Btn}></${Line}>`;
}
export default function Account() {
  const day = usedIn('day'), signed = me.value.signedIn;
  return html`<${Me} />
    <${Group} title="餘溫帳號">${signed ? html`<${SignedIn} /><${Before} />` : html`<${Line} id="warmth" title="還沒登入" sub="筆記、待辦、日曆都不用登入。登入後可以用官方 AI，和芝芝關著時的提醒。"><${Btn} onClick=${() => openWarmth()}>去登入</${Btn}></${Line}>`}</${Group}>
    <${Group} title="這台裝置"><${Jump} title="今天用了幾次 AI" sub="包含你自己接的模型" meta=${day.calls ? `${num(day.calls)} 次` : '還沒用過'} href="#/agents/models" /></${Group}>`;
}
