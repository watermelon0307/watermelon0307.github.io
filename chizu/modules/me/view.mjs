import { html } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { me, coins, openWarmth } from '../../core/account.mjs';
import { entry } from '../../core/entries.mjs';
import { regSig } from '../../core/registry.mjs';
import { Page, List, Row, Icon, IconBtn, Avatar, leave } from '../../core/ui.mjs';
import { lookName } from '../../core/ui/look.mjs';
import { SaveLine } from '../../shell/nav.mjs';
import { thisWeek } from './data.mjs';

const num = (n) => Math.round(n || 0).toLocaleString('en-US');
export default function Me() {
  regSig.value; const pane = usePane(), u = me.value, call = settings.get('ai.call', ''), name = call || (u.signedIn && u.name) || '我的帳號', week = thisWeek(), any = week.some((x) => x.n > 0);
  const nav = (href) => (e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); pane.go(href); }, go = html`<${Icon} n="caret-right" />`;
  const row = (id, sub) => { const e = entry(id); return e && html`<${Row} key=${id} icon=${e.icon} title=${e.name} sub=${sub ?? e.desc} href=${e.href} onClick=${nav(e.href)} end=${go} />`; };
  return html`<${Page} title="我的" hub=${false} class="me" actions=${html`<${IconBtn} n="settings" label="設定" onClick=${() => pane.go('#/settings')} />`}>
    <div class="me-in">
      <button type="button" class="me-card" onClick=${() => pane.go('#/settings/jar')}><${Avatar} name=${name} size=${52} /><span><b>${name}</b><${SaveLine} /></span>${go}</button>
      ${any && html`<section class="me-wk"><h2>這一週</h2><nav aria-label="這一週">${week.map((x) => html`<a key=${x.id} href=${x.href} onClick=${nav(x.href)}><b>${x.n}<small>${x.unit}</small></b><span>${x.name}</span></a>`)}</nav></section>`}
      <${List}>${u.signedIn ? html`<${Row} icon="coins" title=${coins.value == null ? '虹幣與方案' : `${num(coins.value)} 虹幣`} sub="儲值、方案、額度" onClick=${() => pane.go('#/settings/account')} end=${go} />` : html`<${Row} icon="sign-in" title="登入餘溫帳號" sub="使用官方 AI 與虹幣" onClick=${() => openWarmth()} end=${go} />`}${row('h:look', lookName())}${row('spaces')}${row('mascot')}</${List}>
      <${List}>${row('h:data')}${row('h:shop')}<${Row} icon="bell" title="通知與提醒" sub="日程、待辦、健康" href="#/settings/alerts" onClick=${nav('#/settings/alerts')} end=${go} /><${Row} icon="shield-check" title="隱私與安全" sub="資料權限、金鑰、本機模式" href="#/settings/privacy" onClick=${nav('#/settings/privacy')} end=${go} /><${Row} icon="settings" title="全部設定" href="#/settings" onClick=${nav('#/settings')} end=${go} /></${List}>
      ${leave.value && html`<${List}><${Row} icon="caret-left" title="回餘溫" onClick=${() => leave.value()} /></${List}>`}
    </div></${Page}>`;
}
