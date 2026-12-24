// 日程準備包：把這件事用得到的筆記、檔案、待辦、地點、要帶的收在一起，開始前一次看完。
import { html, useState } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { titleOf, iconOf, kindInfo, routeOf } from '../../../core/registry.mjs';
import { has } from '../../../core/find.mjs';
import { occurrenceByKey, editEvent } from '../../../core/agenda.mjs';
import { search } from '../../../core/search.mjs';
import { sheet, Btn, IconBtn, Row, List, Field, toast, openObject, copyText } from '../../../core/ui.mjs';
import { sayWhen } from '../create/words.mjs';
import { Checklist } from '../create/form.mjs';
import { keyOf } from '../open.mjs';
import { isHidden } from '../../../cal/share.mjs';

const USEFUL = new Set(['note', 'project', 'collection', 'canvas', 'deck', 'record', 'media', 'database', 'card']);
// 從名稱找可能用得到的：標題對得上的才算，不拿內文裡碰巧出現的字來湊
export async function related(ev, limit = 5) {
  const linked = new Set(store.linksOf(ev.id).map((l) => l.id)), words = String(ev.title || '').split(/[\s、，,・:：()（）/]+/).filter((w) => [...w].length > 1); if (!words.length) return [];
  const hits = (await Promise.all([ev.title, ...words].slice(0, 4).map((q) => search(q, { limit: 12 }).catch(() => [])))).flat().map((h) => h.object || store.peek(h.id)).filter(Boolean);
  const good = (o) => USEFUL.has(o.kind) && !o.deletedAt && !o.secret && o.id !== ev.id && !linked.has(o.id) && routeOf(o) && words.some((w) => has(titleOf(o), w) || (o.tags || []).includes(w) || [...titleOf(o)].length > 1 && w.includes(titleOf(o)));
  return [...new Map(hits.filter(good).map((o) => [o.id, o])).values()].slice(0, limit);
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
