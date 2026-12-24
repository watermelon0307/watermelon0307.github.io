// 日程準備包：把這件事用得到的筆記、檔案、待辦、地點、要帶的收在一起，開始前一次看完。
import { html, useState } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { titleOf, iconOf, kindInfo, routeOf } from '../../../core/registry.mjs';
import { has, foldText, warmFind } from '../../../core/find.mjs';
import { occurrenceByKey, editEvent } from '../../../core/agenda.mjs';
import { findable } from '../../../core/search.mjs';
import { sheet, Btn, IconBtn, Row, List, Field, toast, openObject, copyText } from '../../../core/ui.mjs';
import { sayWhen } from '../create/words.mjs';
import { Checklist } from '../create/form.mjs';
import { keyOf } from '../open.mjs';
import { isHidden } from '../../../cal/share.mjs';

const USEFUL = new Set(['note', 'project', 'collection', 'canvas', 'deck', 'record', 'media', 'database', 'card']);
// 說的是「做什麼」，不是「哪一門、哪一件」：只對上這些字不算相關，不然「微積分複習」會推薦日文的複習筆記
const DOING = '複習 溫習 預習 自習 練習 上課 補課 考試 期中 期末 測驗 小考 開會 會議 週會 例會 晨會 聚會 討論 檢討 整理 準備 活動 工作 讀書 作業 報告 筆記 重點 紀錄 記錄 進度 見面 吃飯 午餐 晚餐 聚餐 拜訪 時間 計畫 安排 確認 開始 結束 今天 明天 下午 上午 晚上'.split(' ');
/** 從名稱找可能用得到的：中文照詞切開，標題或標籤有同一個主題的才算；到處都有的字（很多篇都叫「專案」）分不出來，也不算 */
export async function related(ev, limit = 5) {
  const [{ termsOf }] = await Promise.all([import('../../../core/search/gather.mjs'), warmFind()]), doing = new Set(DOING.map(foldText)), words = termsOf(ev.title || '').map(([w]) => w).filter((w) => [...w].length > 1); if (!words.length) return [];
  const linked = new Set(store.linksOf(ev.id).map((l) => l.id)), pool = store.everything().filter((o) => USEFUL.has(o.kind) && o.id !== ev.id && !linked.has(o.id) && !o.secret && findable(o) && routeOf(o)).map((o) => [o, [titleOf(o), ...(o.tags || [])].join('\n')]);
  const many = Math.max(8, pool.length * 0.3), score = new Map();
  for (const w of words) {
    const hits = pool.filter(([, text]) => has(text, w)), topic = !doing.has(w) && hits.length <= many, worth = topic ? 2 + Math.log(pool.length / Math.max(1, hits.length)) : 0.5;
    for (const [o] of hits) { const s = score.get(o) || { n: 0, topic: false }; score.set(o, { n: s.n + worth, topic: s.topic || topic }); }
  }
  return [...score].filter(([, s]) => s.topic).sort((a, b) => b[1].n - a[1].n || (a[0].updatedAt < b[0].updatedAt ? 1 : -1)).slice(0, limit).map(([o]) => o);
}
export function pack({ event }) { return sheet(({ close }) => html`<${Pack} k=${keyOf(event)} close=${close} />`, { title: '準備包', sub: titleOf(event.event), size: 'm' }).done; }
function Pack({ k, close }) {
  store.get(k.split('@')[0]); const o = occurrenceByKey(k), [more, setMore] = useState(null), ev = o?.event; if (more === null && ev) { setMore([]); related(ev, 6).then(setMore); } if (!ev) return null;
  const links = store.linksOf(ev.id).map((l) => store.get(l.id)).filter((x) => x && !x.deletedAt), link = (x) => { store.link(ev.id, x.id, '相關'); setMore((l) => l.filter((y) => y.id !== x.id)); };
  const text = () => [titleOf(ev), sayWhen(o), ev.location && `地點：${ev.location}`, ev.url, ev.checklist?.length && `要帶：${ev.checklist.map((c) => c.title).join('、')}`, links.length && `資料：${links.map(titleOf).join('、')}`, ev.description].filter(Boolean).join('\n');
  const openAll = () => { close(); const l = links.filter(routeOf); if (l[0]) openObject(l[0]); if (l[1]) openObject(l[1], 'split'); };
  return html`<div class="cm-panel"><${Field} label="要帶、要準備的"><${Checklist} value=${ev.checklist || []} onChange=${(checklist) => editEvent(o, { checklist }, { scope: 'one', label: '改準備事項', merge: 'pack' + k })} /></${Field}>
    <${Field} label="用得到的資料">${links.length ? html`<${List}>${links.map((x) => html`<${Row} key=${x.id} icon=${iconOf(x)} title=${titleOf(x)} meta=${kindInfo(x.kind).name} onClick=${() => { close(); openObject(x); }} end=${html`<${IconBtn} n="x" size="s" label=${`拿掉 ${titleOf(x)}`} onClick=${() => { store.unlink(ev.id, x.id); toast('拿掉了，原本的資料還在', { undo: true }); }} />`} />`)}</${List}>` : html`<p class="cm-tip">還沒有放資料。</p>`}</${Field}>
    ${more?.length > 0 && html`<${Field} label="可能用得到"><${List}>${more.map((x) => html`<${Row} key=${x.id} icon=${iconOf(x)} title=${titleOf(x)} meta=${kindInfo(x.kind).name} onClick=${() => link(x)} end=${html`<${IconBtn} n="plus" size="s" label=${`放進準備包：${titleOf(x)}`} onClick=${() => link(x)} />`} />`)}</${List}></${Field}>`}
    <footer class="cm-foot"><${Btn} icon="clipboard" onClick=${async () => { if (await copyText(text())) toast(isHidden(o) ? '已複製。這件設成「只有我」，要貼給別人前先看一下' : '已複製，貼給一起去的人就好'); }}>複製清單</${Btn}><${Btn} kind="primary" size="l" block disabled=${!links.length} onClick=${openAll}>${links.length > 1 ? '一次打開' : '打開資料'}</${Btn}></footer></div>`;
}
