// 一場活動：左邊（手機是第一頁）是總覽，每一列點進去做那件事。最上面的大按鈕隨著進度換。
import { html } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { Page, Btn, Icon, Img, Empty, List, Row, Duo, objectMenu, confirm, toast, loadCSS } from '../../core/ui.mjs';
import { dateOf, timeOf } from '../../core/time.mjs';
import { usePlace } from '../../ai/context.mjs';
import { typeOf, titleFor, whenOf, whenText, placeOf, stageOf, countdown, peopleOf, countText, votesOf, claims, moneyOf, money } from './model.mjs';
import { rank, slotLabel } from './poll.mjs';
import { coverOf } from './view.mjs';
import { openInfo } from './new.mjs';
import { openShare } from './share.mjs';
import { openCard } from './card.mjs';
import { Time } from './time.mjs';
import { People, Bring, Cost, Plan, Photos } from './parts.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export const PARTS = [
  { id: 'time', name: '時間', icon: 'calendar-clock', View: Time, sub: (g, w) => { if (w) return whenText(w); const n = votesOf(g).length, best = g.slots?.length && rank(g.slots, votesOf(g))[0]; return !g.slots?.length ? '挑幾個時間問大家' : n > 1 ? `${n} 人投了，${slotLabel(best.slot)} 最多人可以` : `${g.slots.length} 個時間，等大家回`; } },
  { id: 'people', name: '名單', icon: 'users', View: People, sub: (g) => countText(g) }, { id: 'bring', name: '帶什麼', icon: 'backpack', View: Bring, sub: (g) => { const l = claims(g), n = l.filter((b) => !b.who.length).length; return !l.length ? '列出來讓大家認領' : n ? `${n} 樣還沒有人帶` : `${l.length} 樣都有人帶了`; } },
  { id: 'cost', name: '花費', icon: 'wallet', View: Cost, sub: (g) => { const m = moneyOf(g), me = m.net.get('me') || 0; return !m.total ? '誰付了什麼、怎麼分' : `共 ${money(m.total)}${me > 0 ? `，還要收 ${money(me)}` : me < 0 ? `，還要付 ${money(-me)}` : '，你的付清了'}`; } },
  { id: 'plan', name: '流程', icon: 'list-ordered', View: Plan, sub: (g) => (g.agenda?.length ? `${g.agenda.length} 項，${g.agenda.map((a) => a.time).filter(Boolean).sort()[0] || ''} 開始` : '幾點做什麼') }, { id: 'photos', name: '照片與回顧', icon: 'images', View: Photos, sub: (g) => (g.photos?.length ? `${g.photos.length} 張` : g.recap ? g.recap.slice(0, 24) : '結束後放這裡') }
];
// [字, 圖示, 做什麼, 那件事在哪一頁]。右邊已經開著那一頁，左邊就不再放一個一樣的按鈕
function mainAction(g, stage, go) {
  if (stage === 'plan') return g.slots?.length ? ['傳投票給大家', 'send', () => openShare(g.id, 'poll'), 'time'] : ['挑時間', 'calendar-plus', () => go('time'), 'time']; if (stage === 'soon') return ['傳邀請卡', 'mail-open', () => openCard(g.id)];
  if (stage === 'now') return ['點名', 'user-check', () => go('people'), 'people']; if (stage === 'after') return g.photos?.length ? ['做回顧卡', 'image', () => openCard(g.id, 'photo')] : ['放照片', 'image-plus', () => go('photos'), 'photos']; return null;
}
function Overview({ g, go, part, narrow }) {
  const w = whenOf(g), stage = stageOf(g, w), place = placeOf(g), todo = mainAction(g, stage, go), act = !narrow && todo?.[3] === part ? null : todo, photo = stage === 'after' && g.photos?.[0], list = stage === 'after' ? [PARTS[5], PARTS[3], PARTS[1], PARTS[0], PARTS[2], PARTS[4]] : PARTS;
  return html`<div class="ev-over"><div class="ev-cover" style=${photo ? undefined : coverOf(g)}>${photo && html`<${Img} id=${photo} alt="" />`}</div><p class="ev-count">${countdown(g, w)}</p><h2>${w ? whenText(w) : titleFor(g)}</h2>
    ${place && html`<a class="ev-place" href=${`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`} target="_blank" rel="noopener"><${Icon} n="map-pin" size=${16} />${place}</a>`}${g.desc && html`<p class="ev-desc">${g.desc}</p>`}${act && html`<${Btn} kind="primary" block icon=${act[1]} onClick=${act[2]}>${act[0]}</${Btn}>`}
    <${List}>${list.map((p) => html`<${Row} key=${p.id} icon=${p.icon} title=${p.name} sub=${p.sub(g, w)} on=${!narrow && part === p.id} onClick=${() => go(p.id)} end=${narrow && html`<${Icon} n="caret-right" size=${16} />`} />`)}</${List}></div>`;
}
export function One({ id, part, pane }) {
  const g = store.get(id), narrow = pane.size === 'narrow'; usePlace(g && !g.deletedAt ? { title: `活動《${titleFor(g)}》`, ids: [id]} : null);
  if (!g || g.deletedAt || g.kind !== 'gathering') return html`<${Page} title="活動簿" back=${() => pane.go('#/events')}><${Empty} icon="ticket" title="找不到這場活動" text="可能已經刪掉了，垃圾桶裡會留 30 天。" action=${html`<${Btn} onClick=${() => pane.go('#/events')}>回到活動簿</${Btn}>`} /></${Page}>`;
  const go = (p) => pane.go(`#/events/${id}${p ? '/' + p : ''}`, { replace: !narrow }), stage = stageOf(g), cur = PARTS.find((p) => p.id === part) || (narrow ? null : PARTS.find((p) => p.id === { plan: 'time', soon: 'people', now: 'people', after: 'photos' }[stage]) || PARTS[0]);
  const more = () => objectMenu(g, { extra: [{ label: '改名稱、地點', icon: 'pencil', run: () => openInfo(id) }, { label: '做邀請卡', icon: 'mail-open', run: () => openCard(id) }, { label: '收下回覆', icon: 'inbox', run: () => import('./share.mjs').then((m) => m.openTake(id)) }, stage === 'cancelled' ? { label: '恢復舉辦', icon: 'rotate-ccw', run: () => turn(g, 'open') } : stage !== 'after' && { label: '取消這場', icon: 'calendar-x', run: async () => { if (await confirm({ title: `取消《${titleFor(g)}》？`, text: '日曆上會標成取消，名單和資料都會留著。', ok: '取消這場', cancel: '不要' })) turn(g, 'cancelled'); } }].filter(Boolean) });
  const body = cur && html`<div class=${'ev-part is-' + cur.id}><${cur.View} key=${cur.id} g=${g} pane=${pane} go=${go} /></div>`;
  if (narrow) return html`<${Page} class="ev-page" title=${cur ? cur.name : titleFor(g)} sub=${cur ? titleFor(g) : undefined} back=${() => pane.go(cur ? '#/events/' + id : '#/events')} more=${more}>${body || html`<${Overview} g=${g} go=${go} narrow />`}</${Page}>`;
  return html`<${Page} title=${titleFor(g)} back=${() => pane.go('#/events')} more=${more} wide flush><${Duo} id="events" width=${340} open list=${html`<${Overview} g=${g} go=${go} part=${cur.id} />`} detail=${html`<div class="ev-pane"><h2 class="ev-ph">${cur.name}</h2>${body}</div>`} /></${Page}>`;
}
function turn(g, state) { store.tx(state === 'open' ? '恢復活動' : '取消活動', () => { const e = g.eventId && store.peek(g.eventId); if (e && !e.deletedAt) store.update(e.id, { status: state === 'open' ? 'confirmed' : 'cancelled' }); store.update(g.id, { state }); }); toast(state === 'open' ? '恢復了' : '取消了，記得跟大家說一聲', { undo: true }); }
export function describe(g) { const w = whenOf(g), l = peopleOf(g), m = moneyOf(g); return [`活動編號：${g.id}`, `類型：${typeOf(g.type).name}`, `時間：${w ? `${dateOf(w.startAt)} ${w.allDay ? '整天' : `${timeOf(w.startAt)}–${timeOf(w.endAt)}`}` : '還沒定'}`, `地點：${placeOf(g) || '還沒定'}`, `名單：${l.map((p) => `${p.name}（${{ yes: '會來', no: '不能來', maybe: '不確定' }[p.reply] || '還沒回'}${p.plus ? `，多帶 ${p.plus} 位` : ''}）`).join('、')}`, !w && g.slots?.length && `投票：${rank(g.slots, votesOf(g)).map((r) => `${slotLabel(r.slot)} 可以 ${r.y.length}、勉強 ${r.m.length}、不行 ${r.n.length}`).join('；')}`, g.bring?.length && `帶什麼：${claims(g, l).map((b) => `${b.title}（${b.who.map((p) => p.name).join('、') || '還沒有人'}）`).join('、')}`, m.total && `花費：共 ${money(m.total)}；${m.moves.map((x) => `${l.find((p) => p.id === x.from)?.name}要給${l.find((p) => p.id === x.to)?.name} ${money(x.amount)}`).join('、')}`, g.agenda?.length && `流程：${g.agenda.map((a) => `${a.time || ''} ${a.title}`).join('、')}`].filter(Boolean).join('\n'); }
