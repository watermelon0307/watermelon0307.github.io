// 我的：島主等級、居民打扮、休息、一起養、參觀、自動記錄、自動化和島嶼設定。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { diffDays, today } from '../../core/time.mjs';
import { Btn, Icon, Progress, Select, Toggle, sheet, toast, cx } from '../../core/ui.mjs';
import { FOLK, HATS } from '../../pixel/folk.mjs';
import { alive, awayOn, comeBack, firstDay } from './data.mjs';
import * as W from './world.mjs';
import { linksOn, sync } from './link-options.mjs';
import { Frame, Box, Leaf } from './ui.mjs';
import { FolkPic, MiniPic } from './scene.mjs';
import { shots } from './album.mjs';
import { openBook } from './shop.mjs';
import { create } from './edit.mjs';

const Row = ({ icon, name, say, run, end }) => html`<li><button type="button" onClick=${run}><span class="hi-ic"><${Icon} n=${icon} /></span><span><b>${name}</b>${say && html`<small>${say}</small>`}</span>${end ?? html`<${Icon} n="caret-right" />`}</button></li>`;
const since = () => { const l = store.all('habit').map(firstDay).sort(); return l.length ? diffDays(l[0], today()) + 1 : 0; };
export function Me() {
  const pane = usePane(), lv = W.levelOf(), fs = W.folk(), away = awayOn(), seeds = W.seedsLeft().length, go = pane.go, linked = alive().filter((h) => h.link).length, pair = alive().filter((h) => h.mates?.length).length;
  return html`<${Frame} top wide title="我的" actions=${html`<${Leaf} onClick=${openBook} />`}><div class=${cx('hi-duo', pane.width >= 860 && 'is-wide is-even')}><div class="hi-col">
      <section class="hi-box hi-card"><${FolkPic} who="sprout" hat=${fs.find((f) => f.who === 'sprout')?.hat} scale=${3} /><div><small>Lv.${lv.lv}</small><h2>${lv.title}</h2><${Progress} value=${lv.at} max=${lv.max} label="離下一級" /><p>再做到 ${lv.left} 次升級</p></div></section>
      <dl class="hi-nums hi-box"><div><dt>登島</dt><dd><b>${since()}</b>天</dd></div><div><dt>完成次數</dt><dd><b>${lv.n}</b>次</dd></div><div><dt>居民</dt><dd><b>${fs.length}</b></dd></div></dl>
      <${Box} title="居民" action=${html`<${Btn} size="s" kind="plain" onClick=${() => go('#/habits/folk')}>全部</${Btn}>`}>${fs.length ? html`<div class="hi-folks">${fs.slice(0, 8).map((f) => html`<button type="button" key=${f.id} onClick=${() => openFolk(f.id)}><${FolkPic} who=${f.who} hat=${f.hat} size=${60} still /><b>${f.title}</b></button>`)}</div>` : html`<p class="hi-quiet">做到第一個習慣，小芽就會來。</p>`}</${Box}></div>
    <div class="hi-col"><section class="hi-box"><ul class="hi-list"><${Row} icon="moon" name="休息模式" say=${away ? `${away.why || '休息中'}` : '生病、旅行、考試時先放著'} run=${() => (away ? (comeBack(), toast('歡迎回來')) : import('./rest.mjs').then((m) => m.openRest()))} end=${away && html`<em>結束</em>`} /><${Row} icon="sprout" name="習慣種子" say=${seeds ? `${seeds} 顆還沒種` : '開始新習慣會得到一顆'} run=${() => go('#/habits?build=1')} /><${Row} icon="layers" name="養成方式" say="十種，挑適合的" run=${() => import('./modes.mjs').then((m) => m.openModes())} /><${Row} icon="sparkle" name="芝芝管家" say="計畫、調整、回顧" run=${() => import('./coach.mjs').then((m) => m.openCoach())} /></ul></section>
      <section class="hi-box"><ul class="hi-list"><${Row} icon="users" name="一起養" say=${pair ? `${pair} 個習慣有伴` : '用代碼和朋友交換進度'} run=${() => import('./together.mjs').then((m) => m.openTogether())} /><${Row} icon="map" name="島嶼參觀" say="分享我的島、看朋友的島" run=${() => go('#/habits/visit')} /><${Row} icon="image" name="相簿" say=${shots().length ? `${shots().length} 張` : '還沒有照片'} run=${() => go('#/habits/album')} /></ul></section>
      <section class="hi-box"><ul class="hi-list"><${Row} icon="link" name="自動記錄" say=${linked ? `${linked} 個習慣` : '健康、專注、寵物照護'} run=${() => go('#/habits/links')} /><${Row} icon="workflow" name="自動化" say="時間到或符合條件就執行" run=${openAuto(go)} /><${Row} icon="layout-grid" name="首頁小工具" say="今日習慣、島嶼狀態、快捷打卡" run=${() => go('#/today?edit=1')} /></ul></section>
      <${Box} title="島嶼"><div class="hi-form-r"><span>主題</span><${Btn} size="s" onClick=${() => go('#/habits/shop?tab=land')}>${W.LAND[W.land()].name}</${Btn}></div><div class="hi-form-r"><span>季節</span><${Select} label="季節" value=${settings.get('isle.season', 'auto')} options=${[{ v: 'auto', label: '跟著日期' }, { v: 'spring', label: '春天' }, { v: 'summer', label: '夏天' }, { v: 'autumn', label: '秋天' }, { v: 'winter', label: '冬天' }]} onChange=${(v) => settings.set('isle.season', v === 'auto' ? undefined : v)} /></div><div class="hi-form-r"><span>島上的天氣<small>和外面的天氣無關</small></span><${Toggle} on=${settings.get('isle.weather', true)} label="島上的天氣" onChange=${(v) => settings.set('isle.weather', v)} /></div></${Box}></div></div><p class="hi-motto">慢慢生活，慢慢成島。</p></${Frame}>`;
}
const openAuto = (go) => () => sheet(({ close }) => html`<ul class="hi-list">${[['habit-left', 'sprout', '習慣提醒', '晚上還沒打卡才提醒'], ['habit-week', 'calendar-days', '習慣週報', '每週日存成一篇筆記'], ['habit-focus', 'timer', '專注後打卡', '專注夠久就記一次'], ['evening', 'moon', '睡前回顧', '習慣、專注、待辦放一起']].map(([id, icon, name, say]) => html`<${Row} key=${id} icon=${icon} name=${name} say=${say} run=${() => { close(); go('#/flow/market/' + id); }} />`)}<${Row} icon="plus" name="自己做一個" say="選條件，再選要做的事" run=${() => { close(); go('#/flow/new'); }} /></ul>`, { title: '自動化', size: 's', center: true });

// ── 居民 ──
export function Folk() {
  const fs = W.folk(), pane = usePane();
  return html`<${Frame} title="居民" wide sub=${`${fs.length}／${Object.keys(FOLK).length} 位`} actions=${html`<${Btn} size="s" icon="store" onClick=${() => pane.go('#/habits/shop?tab=wear')}>打扮</${Btn}>`}>${W.ISLES.map((x) => { const l = W.folkOn(x.id), next = W.nextFolk(x.id); return html`<section class="hi-box hi-home-of" key=${x.id}><header><${MiniPic} isle=${x.id} size=${36} /><h3>${x.name}</h3></header><div class="hi-folks">${l.map((f) => html`<button type="button" key=${f.id} onClick=${() => openFolk(f.id)}><${FolkPic} who=${f.who} hat=${f.hat} size=${76} /><b>${f.title}</b></button>`)}${next && html`<div class="hi-soon"><span><${Icon} n="sprout" /></span><small>再做到 ${next.left} 次</small></div>`}</div></section>`; })}<p class="hi-quiet hi-foot-n">居民搬來就會一直住著，不會因為漏掉習慣離開。</p></${Frame}>`;
}
export const openFolk = (id) => sheet(({ close }) => {
  const f = store.get(id), pane = usePane(), [say, setSay] = useState(() => FOLK[f.who].line), [pose, setPose] = useState('idle'), mine = Object.keys(HATS).filter(W.hatOwned);
  return html`<div class="hi-form hi-folk"><button type="button" class="hi-folk-p" aria-label=${`和${f.title}打招呼`} onClick=${() => { W.petFolk(f); setSay(W.sayOf(f)); setPose('happy'); setTimeout(() => setPose('idle'), 1400); }}><${FolkPic} who=${f.who} hat=${f.hat} pose=${pose} scale=${4} /></button><p class="hi-folk-s">${say}</p><p class="hi-quiet">${W.ISLE[f.isle].name}・${f.since} 搬來${f.bond ? `・打過 ${f.bond} 天招呼` : ''}</p>
    ${mine.length ? html`<div class="hi-hats" role="group" aria-label="打扮">${mine.map((k) => html`<button type="button" key=${k} aria-pressed=${f.hat === k} class=${cx(f.hat === k && 'is-on')} onClick=${() => W.wear(f, k)}><${FolkPic} who=${f.who} hat=${k} size=${56} still /><b>${HATS[k].name}</b></button>`)}</div>` : html`<${Btn} icon="store" onClick=${() => { close(); pane.go('#/habits/shop?tab=wear'); }}>去換打扮</${Btn}>`}</div>`;
}, { title: titleOf(store.peek(id)), size: 's', center: true });

// ── 自動記錄 ──
export function Links() {
  const all = alive(), l = linksOn();
  return html`<${Frame} title="自動記錄" sub="別處記過的，這裡不用再記一次" class="hi-lk"><section class="hi-box"><ul class="hi-list">${l.map((x) => { const hs = all.filter((h) => h.link === x.id); return html`<li key=${x.id}><div class="hi-row"><span class="hi-ic"><${Icon} n=${x.icon} /></span><span><b>${x.name}</b><small>${hs.length ? hs.map(titleOf).join('、') : x.app}</small></span>${hs.length ? html`<${Btn} size="s" onClick=${() => { store.tx('改成自己記', () => hs.forEach((h) => store.update(h.id, { link: '' }))); toast('改成自己記', { undo: true }); }}>關閉</${Btn}>` : html`<${Btn} size="s" onClick=${async () => { await create({ title: x.id === 'pet' ? '照顧毛孩' : x.name, link: x.id, how: x.target === 1 ? 'once' : 'value', target: x.target, unit: x.unit }); sync().catch(() => toast('已儲存習慣，進度暫時無法更新，請稍後再試')); }}>連結</${Btn}>`}</div></li>`; })}</ul></section><p class="hi-quiet hi-foot-n">只讀取你在芝芝裡記的數字，不會連到其他 App。已經有的習慣可以在「改設定」裡連結。</p></${Frame}>`;
}
