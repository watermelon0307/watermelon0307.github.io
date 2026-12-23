// 右邊沒有選東西時的總覽、密碼檢查、最近刪除。
import { html, useMemo } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { dateOf, fmtDate } from '../../core/time.mjs';
import { Page, Btn, IconBtn, Icon, Empty, Ring, Note, confirm, toast } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import * as safe from './safe.mjs';
import { checkup, passAge } from './health.mjs';
import { strength } from './gen.mjs';
import { titleOf, subOf } from './kinds.mjs';
import { Avatar } from './parts.mjs';
import { openGenerator } from './gen-sheet.mjs';
import { openImport } from './io-sheet.mjs';

export const useCheck = () => { const items = safe.live.value, oldDays = settings.get('vault.old', 365); return useMemo(() => checkup(items, { oldDays }), [items, oldDays]); };
export const ageText = (days) => (days < 1 ? '今天才設的' : days < 60 ? `用了 ${days} 天` : days < 730 ? `用了 ${Math.floor(days / 30.4)} 個月` : `用了 ${Math.floor(days / 365)} 年`);

export function Welcome() {
  const pane = usePane();
  return html`<${Empty} art=${html`<${Chizu} state="read" size=${128} label="" />`} title="先放一個常用的帳號" text="也可以從瀏覽器或別的密碼工具整批搬過來。" action=${html`<${Btn} kind="primary" icon="plus" onClick=${() => pane.go('#/vault/new')}>新增</${Btn}><${Btn} icon="download" onClick=${openImport}>匯入</${Btn}>`} />`;
}
const parts = (c) => [['copy', '重複使用', c.reused.length, `${c.reused.length} 組`], ['shield-alert', '太好猜', c.weak.length, `${c.weak.length} 個`], ['history', '太久沒換', c.old.length, `${c.old.length} 個`]];
function Score({ c, size = 132 }) { return html`<${Ring} value=${c.total - c.bad} max=${c.total} size=${size} width=${8} tone=${c.bad ? 'caramel' : 'matcha'}><span class="vt-score"><b class="num">${c.total - c.bad}/${c.total}</b><small>沒問題</small></span></${Ring}>`; }

export function Overview() {
  const c = useCheck(), n = safe.live.value.length;
  if (!n) return html`<div class="vt-over"><${Welcome} /></div>`;
  return html`<div class="vt-over"><div class="vt-sum">${c.total > 0 && html`<${Score} c=${c} />`}<h2>${!c.total ? `${n} 筆都鎖好了` : c.bad ? `${c.bad} 組密碼要注意` : '密碼都沒問題'}</h2>
    ${c.bad > 0 && html`<ul class="vt-why">${parts(c).filter((p) => p[2]).map(([icon, label, , text]) => html`<li key=${label}><a href="#/vault/check"><${Icon} n=${icon} /><span>${label}</span><small>${text}</small><${Icon} n="chevron-right" /></a></li>`)}</ul>`}
    <${Btn} icon="dices" onClick=${() => openGenerator()}>產生密碼</${Btn}></div></div>`;
}

function Group({ title, note, list, say }) {
  if (!list.length) return null;
  return html`<section class="vt-g"><h2>${title}</h2>${note && html`<p>${note}</p>`}<ul class="vt-l">${list.map((it) => html`<li class="vt-i" key=${it.id}><a href=${`#/vault/${it.id}`}><${Avatar} it=${it} /><span><b>${titleOf(it)}</b><small>${say(it)}</small></span><${Icon} n="chevron-right" /></a></li>`)}</ul></section>`;
}
export function Check() {
  const pane = usePane(), c = useCheck(), bad = safe.damaged.value, now = Date.now();
  const drop = async () => { if (await confirm({ title: `刪掉讀不出來的 ${bad} 筆？`, text: '它們的內容已經沒有辦法還原。如果有匯出過加密檔，可以先從那裡匯回來。', ok: '刪掉', danger: true })) { await safe.dropDamaged(); toast('刪掉了'); } };
  return html`<${Page} title="檢查密碼" back=${pane.size === 'narrow' && (() => pane.go('#/vault'))}>
    ${bad > 0 && html`<${Note} tone="bad" action=${html`<${Btn} size="s" onClick=${drop}>刪掉它們</${Btn}>`}>有 ${bad} 筆讀不出來，可能是儲存時壞掉，或被別的程式改過。其他的沒有受影響。</${Note}>`}
    ${!c.total ? html`<${Empty} icon="shield-check" title="還沒有密碼可以檢查" text="放進登入帳號之後，這裡會告訴你哪些重複用、太好猜。" />` : html`<div class="vt-head"><${Score} c=${c} size=${104} /><div><h2>${c.bad ? `${c.bad} 組要注意` : '都沒問題'}</h2><p>${c.bad ? '先換重要的：信箱、銀行、社群。' : '沒有重複、沒有太好猜的。'}</p></div></div>
      ${c.reused.length > 0 && html`<section class="vt-g"><h2>重複使用</h2><p>其中一個外流，其他的也會跟著被打開。</p>${c.reused.map((g, i) => html`<ul class="vt-l vt-same" key=${g[0].id} aria-label=${`第 ${i + 1} 組`}>${g.map((it) => html`<li class="vt-i" key=${it.id}><a href=${`#/vault/${it.id}`}><${Avatar} it=${it} /><span><b>${titleOf(it)}</b><small>${subOf(it)}</small></span><${Icon} n="chevron-right" /></a></li>`)}</ul>`)}</section>`}
      <${Group} title="太好猜" list=${c.weak} say=${(it) => strength(it.f.pass).label} /><${Group} title="太久沒換" list=${c.old} say=${(it) => ageText(passAge(it, now))} />`}</${Page}>`;
}

export function Trash() {
  const pane = usePane(), list = safe.bin.value, left = (it) => Math.max(1, 30 - Math.floor((Date.now() - Date.parse(it.deletedAt)) / 86400000));
  const wipe = async (ids, title) => { if (await confirm({ title, text: '刪掉就救不回來了。', ok: '永久刪除', danger: true })) { await safe.purge(ids); toast('刪掉了'); } };
  return html`<${Page} title="最近刪除" back=${pane.size === 'narrow' && (() => pane.go('#/vault'))} sub=${list.length ? '滿 30 天會自動永久刪除' : ''} actions=${list.length > 0 && html`<${Btn} size="s" kind="plain" onClick=${() => wipe(list.map((it) => it.id), `永久刪除 ${list.length} 筆？`)}>全部刪掉</${Btn}>`}>
    ${!list.length ? html`<${Empty} icon="trash-2" title="這裡是空的" />` : html`<ul class="vt-l">${list.map((it) => html`<li class="vt-i" key=${it.id}><div class="vt-i-m"><${Avatar} it=${it} /><span><b>${titleOf(it)}</b><small>${fmtDate(dateOf(it.deletedAt))}刪除，剩 ${left(it)} 天</small></span></div><${Btn} size="s" onClick=${async () => { await safe.restore(it.id); toast('放回去了'); }}>放回去</${Btn}><${IconBtn} n="x" label=${`永久刪除${titleOf(it)}`} onClick=${() => wipe([it.id], `永久刪除「${titleOf(it)}」？`)} /></li>`)}</ul>`}</${Page}>`;
}
