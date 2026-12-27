// 帳號與會員：帳號、虹幣、方案、裝置、關於。數字都是官方服務回的，讀不到就說讀不到。
import { html } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { db } from '../../core/db.mjs';
import { usePane } from '../../core/router.mjs';
import { me, coins, quota, api, openWarmth } from '../../core/account.mjs';
import { fmtAgo, fmtDate } from '../../core/time.mjs';
import { update, online } from '../../shell/state.mjs';
import { device, dropDevice, target, here } from '../sync/run.mjs';
import { Section, List, Row, Btn, IconBtn, Icon, Note, Progress, cx, menu, sheet, toast, confirm, prompt, useAsync, isPhone } from '../../core/ui.mjs';

const num = (n) => Math.round(n || 0).toLocaleString('en-US');
async function wallet() { const owner=me.peek().id; const r = await api('/wallet'); if (!r.ok) throw new Error('目前讀不到虹幣'); const w = await r.json(); if(!owner||owner!==me.peek().id)throw Error('帳號已切換'); coins.value = w.coins; return w; }
export function Account() {
  const u = me.value, on = online.value, [q, bad, again] = useAsync(() => (u.signedIn && on ? quota() : null), [u.id,u.signedIn, on]), [w, wbad, againW] = useAsync(() => (u.signedIn && on ? wallet() : null), [u.id,u.signedIn, on]);
  if (!u.signedIn) return html`<${Section} title="帳號"><${List}><${Row} icon="user" title="尚未登入" sub="登入後可使用官方 AI 與虹幣，本機功能不受影響" end=${html`<${Btn} size="s" kind="primary" onClick=${() => openWarmth()}>登入</${Btn}>`} /></${List}></${Section}>`;
  const till = q && (q.via === 'pass' ? q.passUntil : q.tierUntil), used = q?.used?.chat || 0, lim = q?.limits?.chat || 0;
  return html`<${Section} title="帳號"><${List}><${Row} icon="user" title=${u.name || '餘溫帳號'} sub="與餘溫共用帳號" end=${html`<${Btn} size="s" onClick=${() => openWarmth('Settings.dc.html')}>管理</${Btn}>`} /></${List}></${Section}>
  <${Section} title="虹幣與訂閱"><${List}><${Row} icon="coins" title=${coins.value != null ? `${num(coins.value)} 虹幣` : wbad ? '讀不到虹幣' : on ? '讀取中' : '離線中'} sub=${w ? `充值 ${num(w.paid)}・贈送 ${num(w.bonus)}` : ''} end=${html`<${Btn} size="s" onClick=${() => openWarmth('Store.html', '#topup')}>查看</${Btn}>`} /><${Row} icon="medal" title=${q ? `${q.name}${q.via === 'pass' ? '・日卡' : ''}` : bad ? '讀不到方案' : on ? '讀取中' : '離線中'} sub=${till ? `到 ${fmtDate(till)}` : ''} end=${html`<${Btn} size="s" onClick=${() => openWarmth('Store.html')}>查看</${Btn}>`} /></${List}>
    ${q && lim > 0 && html`<div class="se-quota"><span>今天的官方對話</span><b>${num(used)} / ${num(lim)}</b><${Progress} value=${used} max=${lim} label="今天的官方對話" /></div>`}${(bad || wbad) && on && html`<${Note} tone="warn" action=${html`<${Btn} size="s" onClick=${() => { again(); againW(); }}>重試</${Btn}>`}>連不上官方服務，稍後再試。</${Note}>`}</${Section}>`;
}

const icon = (n = '') => (/iPhone|手機/.test(n) ? 'device-mobile' : /iPad|平板/.test(n) ? 'tablet' : 'laptop');
export function Devices() {
  const pane = usePane(), [, , again] = useAsync(() => device(), []), mine = here.value, l = settings.get('sync.last', null), on = target();
  const rename = async () => { const n = await prompt({ title: '裝置名稱', value: mine?.name || '' }); if (n?.trim()) { settings.set('sync.name', n.trim()); again(); } };
  const drop = async (d) => { if (await confirm({ title: `移除「${d.name}」？`, text: '只從清單移除，它再次同步時會重新出現。', ok: '移除' })) { try { await dropDevice(d.id); } catch (e) { toast(e.message, { tone: 'bad' }); } } };
  return html`<${Section} title="裝置管理"><${List}><${Row} icon=${icon(mine?.name)} title=${mine?.name || '這台裝置'} sub="這台裝置" end=${html`<${IconBtn} n="pencil-simple" size="s" label="修改裝置名稱" onClick=${rename} />`} />${(on && l?.devices ? l.devices : []).map((d) => html`<${Row} key=${d.id} icon=${icon(d.name)} title=${d.name} sub=${d.at ? `上次同步：${fmtAgo(d.at)}` : ''} end=${html`<${IconBtn} n="x" size="s" label=${`移除 ${d.name}`} onClick=${() => drop(d)} />`} />`)}<${Row} icon="cloud-arrow-up" title=${on ? '同步設定' : '新增裝置'} sub=${on ? (l ? `上次同步：${fmtAgo(l.at)}` : '還沒同步過') : '設定同步後，其他裝置會列在這裡'} onClick=${() => pane.go('#/sync')} /></${List}></${Section}>`;
}

const LIC = [['Preact、Signals、htm', 'MIT／Apache 2.0', ['preact-LICENSE', 'preact-signals-LICENSE', 'htm-LICENSE']], ['Lucide 圖示', 'ISC', ['lucide-LICENSE']], ['Simple Icons 品牌圖示', 'CC0', ['simple-icons-CC0']], ['芫荽、粉圓、思源黑體、Inter、Nunito、JetBrains Mono', 'OFL 1.1', ['iansui-OFL', 'huninn-OFL', 'noto-sans-tc-OFL', 'inter-OFL', 'nunito-OFL', 'jetbrains-mono-OFL']], ['世界與台灣地圖輪廓', '見授權檔', ['world-atlas', 'taiwan-atlas']]];
export function About() {
  const pane = usePane(), [v] = useAsync(async () => { const k = (await caches.keys()).find((x) => /^chizu-[0-9a-f]+$/.test(x)); return k?.slice(6, 14) || ''; }, []), up = update.value;
  const check = async () => { const r = await navigator.serviceWorker?.getRegistration(); if (!r) { toast('重新整理就是最新版本'); return; } try { await r.update(); toast(r.installing || r.waiting ? '有新版本，正在下載' : '已經是最新版本'); } catch { toast('目前無法連線，稍後再試', { tone: 'warn' }); } };
  return html`<${Section} title="關於芝芝"><${List}><${Row} lead=${html`<img class="se-logo" src=${new URL('../../icons/icon-192.png', import.meta.url).href} alt="" width="40" height="40" />`} title="芝芝 CHIZU" sub=${up ? '有新版本' : v ? `版本 ${v}，可離線使用` : '第一次連網開啟後可離線使用'} end=${up ? html`<${Btn} size="s" kind="primary" onClick=${() => up()}>更新</${Btn}>` : html`<${Btn} size="s" onClick=${check}>檢查更新</${Btn}>`} /><${Row} icon=${online.value ? 'wifi' : 'wifi-off'} title=${online.value ? '已連線' : '離線中'} sub=${online.value ? '' : '雲端 AI 與同步暫停，其他功能照常'} /><${Row} icon="scroll-text" title="開源授權" sub=${`${LIC.length} 組`} onClick=${() => sheet(() => html`<${Licenses} />`, { title: '開源授權', size: 's', center: true })} /></${List}>${pane.size === 'narrow' && !matchMedia('(display-mode: standalone)').matches && isPhone.value && html`<p class="cz-dim">瀏覽器「分享」裡的「加入主畫面」，可以像一般 App 全螢幕開啟。</p>`}</${Section}>`;
}
const Licenses = () => html`<${List}>${LIC.map(([t, k, f]) => html`<${Row} key=${t} title=${t} sub=${k} onClick=${(e) => (f.length > 1 ? menu(e.currentTarget, f.map((x) => ({ label: x.replace(/-(LICENSE|OFL|CC0)$/, ''), run: () => lic(x) })), { title: '看哪一份' }) : lic(f[0]))} />`)}</${List}>`;
const lic = (f) => sheet(() => html`<${License} f=${f} />`, { title: '授權', size: 'm', center: true });
function License({ f }) { const [t, e] = useAsync(() => fetch(new URL(`../../vendor/licenses/${f}.txt`, import.meta.url)).then((r) => r.text()), [f]); return html`<pre class=${cx('se-lic')}>${e ? '讀不出來' : t || ''}</pre>`; }
