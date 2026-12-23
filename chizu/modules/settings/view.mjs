// 設定：像手機的系統設定。電腦左邊分組清單、右邊內容；手機一層一層進去。
// 各節的內容由登錄它的模組自己畫；這裡負責排好、搜尋，跳過去時把那一行閃一下。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { me } from '../../core/account.mjs';
import { permission } from '../../core/notify.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Duo, Search, Row, List, Avatar, Empty, Skeleton, Btn } from '../../core/ui.mjs';
import { lookName } from '../../core/ui/look.mjs';
import { sections, findSettings, bandOf, hashOf } from './sections.mjs';
import { lockCfg } from './lock.mjs';

// 手機清單右邊的一句話：不用點進去就知道現在是什麼
const NOW = {
  look: () => lookName(), remind: () => ({ granted: '通知開著', denied: '通知被關掉', default: '還沒打開通知' })[permission.value] || '',
  privacy: () => (lockCfg.value.on ? '有上鎖' : ''), inbox: () => (settings.get('inbox.remind')?.on ? '每天提醒' : '')
};
let fromList = false;                                                              // 是從清單點進來的：返回就退一頁，不多疊一層
function Listing({ cur, phone, go }) {
  const [q, setQ] = useState(''), all = sections(), hits = findSettings(q);
  const open = (id, item) => { fromList = true; go(id, item); };
  const row = (s, i, list) => {
    const head = bandOf(s) && bandOf(s) !== (list[i - 1] && bandOf(list[i - 1])) ? bandOf(s) : '', u = me.value, name = settings.get('me.name', '') || u.name;
    const mine = s.id === 'account' ? { lead: html`<${Avatar} name=${name || '我'} src=${settings.get('me.avatar')} size=${phone ? 44 : 32} />`, title: name || s.title, sub: phone ? (u.signedIn ? '餘溫帳號已登入' : '這台裝置上的芝芝') : undefined } : { icon: s.icon, title: s.title };
    return html`${head && html`<h2 key=${'h' + head}>${head}</h2>`}<${Row} key=${s.id} ...${mine} on=${!phone && s.id === cur} meta=${phone ? NOW[s.id]?.() : undefined} onClick=${() => open(s.id)} />`;
  };
  return html`<${Page} title="設定" class="st-side"><${Search} value=${q} onInput=${setQ} placeholder="找一項設定" onEnter=${() => hits[0] && open(hits[0].s.id, hits[0].item?.id)} />
    ${q.trim() ? (hits.length ? html`<${List} class="st-nav">${hits.map((h) => html`<${Row} key=${h.s.id + (h.item?.title || '')} icon=${h.s.icon} title=${h.title} sub=${h.item ? h.s.title : undefined} onClick=${() => open(h.s.id, h.item && (h.item.id === 'x' ? h.item.title : h.item.id))} />`)}</${List}>` : html`<${Empty} small icon="magnifying-glass" title=${`沒有「${q.trim()}」這項設定`} text="換個說法，或到各個功能自己的頁面找。" />`) : html`<nav class="cz-list st-nav" aria-label="設定的分類">${all.map(row)}</nav>`}
  </${Page}>`;
}

// 跳到那一項：內容可能還在讀，等它出現；沒有 data-set 的（別的模組畫的）用字找
function flash(box, at) {
  let n = 0; const find = () => box.querySelector(`[data-set="${CSS.escape(at)}"]`) || [...box.querySelectorAll('.cz-field-l, b, h2, h3')].find((e) => e.textContent.trim().startsWith(at))?.closest('.cz-field, .fs-set, section, .cz-row');
  const t = setInterval(() => {
    const el = find(); if (!el && ++n < 20) return; clearInterval(t); if (!el) return;
    el.scrollIntoView({ block: 'center' }); el.classList.remove('st-hit'); void el.offsetWidth; el.classList.add('st-hit'); setTimeout(() => el.classList.remove('st-hit'), 1900);
  }, 80);
  return () => clearInterval(t);
}
const got = new Map();
function Body({ s, at, hit }) {
  const box = useRef(), [V, set] = useState(() => got.get(s.id) || null), [bad, setBad] = useState(0);
  useEffect(() => { if (V) return; let live = true; s.load().then((m) => { got.set(s.id, m.default); if (live) set(() => m.default); }, (e) => { console.error(e); if (live) setBad((n) => n + 1); }); return () => { live = false; }; }, []);
  useEffect(() => (V && at ? flash(box.current, at) : undefined), [V, at, hit]);
  return html`<div class="st-body" ref=${box}>${V ? html`<${V} />` : bad ? html`<${Empty} icon="triangle-alert" title="這一節沒有載入" text="可能是網路斷了。連上網後重新整理一次。" action=${html`<${Btn} onClick=${() => location.reload()}>重新整理</${Btn}>`} />` : html`<${Skeleton} lines=${5} />`}</div>`;
}

export default function Settings({ path = [], query, hash }) {
  const pane = usePane(), narrow = pane.size === 'narrow', all = sections(), id = path[0] || '', cur = id ? all.find((s) => s.id === id) : narrow ? null : all[0], [hit, bump] = useState(0);
  const at = query?.at || (typeof query?.get === 'function' ? query.get('at') : '') || '';
  const go = (sid, item) => { bump((n) => n + 1); pane.go(hashOf(sid, item), narrow ? undefined : { replace: true }); };
  const up = () => { if (fromList) { fromList = false; pane.back(); } else pane.go('#/settings', { replace: true }); };
  const detail = cur ? html`<${Page} key=${cur.id} title=${cur.title} back=${narrow ? up : undefined} class="st-page"><${Body} key=${cur.id} s=${cur} at=${at} hit=${hit} /></${Page}>` : id ? html`<${Page} title="設定" back=${narrow ? up : undefined}><${Empty} icon="settings" title="沒有這一節" text="它可能屬於一個關掉的功能，到應用中心打開就會出現。" action=${html`<${Btn} onClick=${() => pane.go('#/settings', { replace: true })}>看全部設定</${Btn}>`} /></${Page}>` : null;
  return html`<${Duo} id="settings" width=${292} min=${240} max=${400} open=${!!id} list=${html`<${Listing} cur=${cur?.id} phone=${narrow} go=${go} />`} detail=${detail} />`;
}
