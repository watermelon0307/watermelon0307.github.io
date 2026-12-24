// 第三批元件：畫面分成好幾個檔放在 late/，畫面上真的出現那一種才下載，沒用到的不會讓應用變慢。
// 名字先登記好（目錄、檢查、編輯器馬上認得）。載入前先放一塊差不多高的淡色，版面才不會跳。
import { html, useEffect, useState } from '../../core/lib.mjs';
import { Icon } from '../../core/ui.mjs';
import { view } from '../node.mjs';

const ready = new Map(), asked = new Map();                                        // 元件 → 畫法；檔案 → 正在下載的那一次
function bring(load) {
  if (!asked.has(load)) asked.set(load, load().then(async (m) => {
    await Promise.race([m.css, new Promise((ok) => setTimeout(ok, 3000))]);          // 樣式先到才畫；太久就先畫出來
    for (const [type, fn] of Object.entries(m.default)) ready.set(type, fn);
  }).catch((e) => { asked.delete(load); throw e; }));
  return asked.get(load);
}
function Later({ load, tall, v }) {
  const [, redraw] = useState(0), [lost, setLost] = useState(0), Part = ready.get(v.n.type);
  useEffect(() => {
    if (Part) return; let here = true;
    bring(load).then(() => here && redraw((n) => n + 1), () => here && setLost((n) => n + 1));
    return () => { here = false; };
  }, [!Part, lost && `again${lost}`]);
  if (Part) return html`<${Part} ...${v} />`;
  if (lost > 2) return html`<p class="gk-none" role="alert"><${Icon} n="wifi-off" /><span>「${v.d.name}」沒有載入成功</span><button type="button" class="gk-quiet" onClick=${() => setLost(1)}>再試一次</button></p>`;
  return html`<div class="gk-chart-wait" style=${{ height: tall + 'px' }} aria-hidden="true" />`;
}
const FILES = new Map();                                                           // 檔名 → 裡面有哪些元件
/** file：late/ 裡的檔名。types：這個檔裡有哪些元件，後面的數字是等的時候先留多高 */
const later = (file, load, types) => { FILES.set(file, Object.keys(types)); Object.entries(types).forEach(([type, tall]) => view(type, (v) => html`<${Later} load=${load} tall=${tall} v=${v} />`, { named: true })); };
/** late/ 裡的某個檔畫的是哪幾種元件；不是這裡登記的檔回 null。匯出成網頁時照這個決定要不要帶 */
export const lateTypes = (path) => FILES.get(/(?:^|\/)late\/(\w+)\.mjs$/.exec(path)?.[1]) || null;

later('login', () => import('./late/login.mjs'), { login: 320 });
later('dashboard', () => import('./late/dashboard.mjs'), { dashboard: 260 });
later('puzzle', () => import('./late/puzzle.mjs'), { puzzle: 420 });
later('shader', () => import('./late/shader.mjs'), { shader: 260 });
later('pages', () => import('./late/pages.mjs'), { wizard: 220, printsheet: 420, toc: 120, finder: 48, avatars: 44, spoiler: 32, math: 72, daycard: 240 });
later('fields', () => import('./late/fields.mjs'), { cascade: 76, timerange: 140, rankorder: 170, rubric: 300, allocate: 220, xypad: 380, rowsinput: 260 });
later('days', () => import('./late/days.mjs'), { habitgrid: 240, roster: 260, dayplan: 420, weekstrip: 112 });
later('money', () => import('./late/money.mjs'), { budget: 260, splitbill: 300 });
later('lists', () => import('./late/lists.mjs'), { filterbar: 100, picklist: 240, orgchart: 200, tier: 260, decision: 320, badges: 140 });
later('sheets', () => import('./late/sheets.mjs'), { importer: 140, textdiff: 220 });
later('graphs', () => import('./late/graphs.mjs'), { sankey: 240, bullet: 160, waterfall: 240, histogram: 220 });
later('clock', () => import('./late/clock.mjs'), { pomodoro: 300, flipclock: 150, worldclock: 260 });
later('learn', () => import('./late/learn.mjs'), { cloze: 160, typing: 200, matching: 300, review: 280, daily: 140 });
later('play', () => import('./late/play.mjs'), { duel: 260, bracket: 300, stampcard: 240, piano: 190 });
