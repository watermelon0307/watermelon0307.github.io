// 隱私與上鎖：什麼會離開這台裝置、芝芝看得到什麼，以及把畫面鎖起來。
import { html, useAsync } from './use.mjs';
import { settings } from '../../core/settings.mjs';
import { kinds, PERMS, PERM_DEFAULT } from '../../core/registry.mjs';
import { store } from '../../core/store.mjs';
import { Toggle, Select, Btn, toast } from '../../core/ui.mjs';
import { Group, Line, Jump, Switch, State } from './parts.mjs';
import { lockCfg, setCfg, lockNow, canBio, addBio, AFTER, idleMinutes, tellTabs } from './lock.mjs';

const put = (p) => { setCfg(p); tellTabs('cfg'); };
function LockGroup() {
  const c = lockCfg.value, [bio] = useAsync(canBio, []), set = () => import('./lock-set.mjs');
  const flip = async (on) => { const m = await set(); if (on) await m.openLockSetup(); else await m.turnOffLock(); };
  const finger = async (on) => { if (!on) return put({ bio: null }); try { await addBio(); tellTabs('cfg'); toast('下次可以用指紋或臉部打開', { tone: 'ok' }); } catch (e) { toast(e.name === 'NotAllowedError' ? '沒有完成，先不使用指紋或臉部。' : '這台裝置現在不能用指紋或臉部。', { tone: 'warn' }); } };
  return html`<${Group} title="上鎖" action=${c.on && html`<${Btn} size="s" icon="lock" onClick=${() => lockNow(true)}>現在就鎖</${Btn}>`}>
    <${Line} id="lock" title="打開時要輸入密碼" sub="只擋畫面，資料沒有另外加密。要加密的放進密碼箱。"><${Toggle} on=${!!c.on} label="上鎖" onChange=${flip} /></${Line}>
    ${c.on && html`<${Line} id="after" title="離開多久後上鎖"><${Select} label="離開多久後上鎖" value=${c.after ?? 5} options=${AFTER.map(([v, label]) => ({ v, label }))} onChange=${(after) => put({ after })} /></${Line}>
      <${Line} title="開著沒動作也算離開" sub=${`芝芝開著，但 ${idleMinutes()} 分鐘沒有碰`}><${Toggle} on=${!!c.idle} label="開著沒動作也算離開" onChange=${(idle) => put({ idle })} /></${Line}>
      <${Line} id="bio" title="用指紋或臉部打開" sub=${bio === false ? '這台裝置或這個瀏覽器沒有支援，用密碼就好。' : '由裝置自己驗證，芝芝拿不到你的指紋和臉。'}><${Toggle} on=${!!c.bio} disabled=${!bio && !c.bio} label="用指紋或臉部打開" onChange=${finger} /></${Line}>
      <${Jump} title="換密碼" sub="也會換一組新的救援碼" onClick=${async () => (await set()).openLockSetup({ change: true })} />`}
  </${Group}>`;
}

const DEVICES = [['camera', '相機', '掃描、拍照', () => !!navigator.mediaDevices?.getUserMedia], ['microphone', '麥克風', '聽寫、錄音', () => !!navigator.mediaDevices?.getUserMedia], ['geolocation', '位置', '到了某個地方就提醒', () => 'geolocation' in navigator], ['clipboard-read', '剪貼簿', '把複製的東西收進來', () => !!navigator.clipboard?.readText]];
async function permsNow() { const out = {}; for (const [name, , , has] of DEVICES) { if (!has()) { out[name] = 'none'; continue; } try { out[name] = (await navigator.permissions.query({ name })).state; } catch { out[name] = 'ask'; } } return out; }
const SAY = { granted: ['ok', '可以用'], denied: ['bad', '被關掉了'], prompt: ['off', '用到時才問'], ask: ['off', '用到時才問'], none: ['off', '這個瀏覽器沒有'] };
function Devices() {
  const [now] = useAsync(permsNow, []);
  return html`<${Group} title="裝置的權限">${DEVICES.map(([name, title, sub], i) => { const s = SAY[now?.[name]] || ['off', '…']; return html`<${Line} key=${name} id=${i ? undefined : 'device'} title=${title} sub=${now?.[name] === 'denied' ? `${sub}。要打開，到瀏覽器網址列旁邊的網站設定` : sub}><${State} tone=${s[0]}>${s[1]}</${State}></${Line}>`; })}</${Group}>`;
}

export default function Privacy() {
  const own = settings.get('ai.kinds', {}), have = new Set(store.everything().map((o) => o.kind)), seen = [...kinds.values()].filter((k) => have.has(k.kind) && !k.noSearch), can = seen.filter((k) => (own[k.kind] === undefined ? !k.private : own[k.kind])), hid = seen.length - can.length;
  const rule = { ...PERM_DEFAULT, ...settings.get('perm.class', {}) }, by = (v) => Object.keys(PERMS).filter((p) => rule[p] === v).map((p) => PERMS[p]).join('、');
  return html`<${LockGroup} />
    <${Group} title="芝芝"><${Switch} id="local" k="ai.localOnly" title="純本機模式" sub="任何內容都不送出去。雲端模型、官方語音和推播會停用。" />
      <${Switch} id="weather" k="weather.on" title="查天氣" sub="衣櫃和旅行會用到。打開後，會把地名和大概的位置送到 open-meteo.com" />
      <${Jump} id="kinds" title="芝芝能看哪些資料" sub="健康紀錄、證件和設了密碼的內容，預設就不給看" meta=${hid ? `${hid} 種不給看` : '一般資料'} href="#/agents/perms" />
      <${Jump} id="perms" title="芝芝能做哪些事" sub=${by('ask') ? `每次會先問：${by('ask')}` : '都不會先問'} href="#/agents/perms" />
      <${Jump} id="secrets" title="金鑰與密碼" sub="加密存在這台裝置，不會出現在匯出檔裡" href="#/agents/keys" /></${Group}>
    <${Devices} />`;
}
