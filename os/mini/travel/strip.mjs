// 行程單：把整趟的行程、訂位備忘排成一長條紙，存進手機相簿。山裡沒訊號、換了手機、給沒有 WARMTH 的家人，都看得到。
// 固定畫在 360 寬的紙上，跟現在是哪個色調無關；太長就照天數分成幾張。
import { h, icon, time } from '../../social/kit.mjs';
import { blobURL } from '../../social/media.mjs';
import { snap } from '../../social/snap.mjs';
import { colors, scene } from './art.mjs';
import { timeline } from './plan.mjs';
import { dated, dayCount, dayMs, datesText, onDay, dayOf, ideasOf, stopsOf, goers, clockOf, lasts, wayOf, cn, hand } from './common.mjs';

const W = 360, TALL = 4600;
const names = (app, t) => goers(app, t).map((p) => app.room.nameOf(p)).join('、');
function head(app, t) {
  const pic = t.data.photo ? h('img', { alt: '', ref: (el) => { el.ready ||= blobURL(t.data.photo).then((u) => { el.src = u; return el.decode?.().catch(() => {}); }, () => {}); } }) : scene(t.data.art, t.data.hue, { wide: true });
  return h('header', { class: 'hd' }, h('div.im', pic), h('h1', { 'data-no-hans': '' }, t.title), h('p', [dated(t) ? datesText(t) : dayCount(t) + ' 天', names(app, t)].join('，')));
}
/** 一天：左邊幾點，中間一條線，右邊去哪裡、怎麼過去 */
function day(s, t, d) {
  const list = timeline(onDay(s, t, d)), at = dayMs(t, d), page = dayOf(s, t, d); if (!list.length && !page?.title) return null;
  return h('section', { class: 'dy' }, h('h2', h('b', at ? String(new Date(at).getDate()) : String(d)), h('span', at ? time.weekday(at) : '第 ' + d + ' 天', page?.title && h('em', { 'data-no-hans': '' }, page.title)), at && h('i', new Date(at).getMonth() + 1 + ' 月')),
    list.map((o) => [
      o.go && o.prev ? h('p', { class: 'go' }, icon(wayOf(o.go.by)[2], 14), h('span', o.stale ? '上一站換過，交通要再查' : [wayOf(o.go.by)[1], o.go.no, o.go.at && o.go.at + ' 開', o.go.min && lasts(o.go.min), o.go.seat && '座位 ' + o.go.seat].filter(Boolean).join('，'))) : null,
      h('div', { class: 'st' }, h('time', o.at == null ? '' : [clockOf(o.at), o.guess && h('small', '大約')]), h('div', h('h3', { 'data-no-hans': '' }, o.x.title), o.x.data.addr && h('p', { 'data-no-hans': '' }, o.x.data.addr), o.x.data.dur && h('p', '待 ' + lasts(o.x.data.dur)), o.x.body && h('p', { class: 'nt', 'data-no-hans': '' }, o.x.body)))]));
}
/** 排成幾張紙。每張不超過 TALL，太長的畫布手機畫不出來，字也會糊掉 */
function pages(app, t) {
  const s = app.store, c = colors(t.data.hue), ideas = ideasOf(s, t), left = stopsOf(s, t).filter((x) => x.data.d > dayCount(t)), paper = (kids) => h('article', { class: 'trip-strip', style: { '--near': c.near, '--pop': c.pop } }, kids);
  const blocks = [head(app, t), ...Array.from({ length: dayCount(t) }, (_, i) => day(s, t, i + 1)), left.length ? h('section', { class: 'mo' }, h('h2', '還沒排回日子裡'), h('p', { 'data-no-hans': '' }, left.map((x) => x.title).join('、'))) : null, ideas.length ? h('section', { class: 'mo' }, h('h2', '有空再去'), h('p', { 'data-no-hans': '' }, ideas.map((x) => x.title).join('、'))) : null, t.body ? h('section', { class: 'mo' }, h('h2', '備忘'), h('p', { 'data-no-hans': '' }, t.body)) : null, h('footer', time.date(s.now()) + ' ' + clockOf(new Date(s.now()).getHours() * 60 + new Date(s.now()).getMinutes()) + ' 存的，之後改的不在這張上')].filter(Boolean);
  return { blocks, paper };
}
export async function saveStrip(app, t, host) {
  const { blocks, paper } = pages(app, t), box = h('div.trip-offpage', { 'aria-hidden': 'true' }), all = paper(blocks); box.append(all); host.append(box);
  try {
    await Promise.all([...box.querySelectorAll('img')].map((i) => i.ready)); await new Promise((r) => setTimeout(r, 60)); const high = blocks.map((b) => b.offsetHeight), sets = [[]]; let sum = 0;
    for (const [i, b] of blocks.entries()) { if (sum && sum + high[i] > TALL && i < blocks.length - 1) { sets.push([]); sum = 0; } sets.at(-1).push(b); sum += high[i]; }
    const files = []; for (const [i, set] of sets.entries()) {
      if (sets.length > 1) app.toast('正在畫第 ' + (i + 1) + ' 張，共 ' + sets.length + ' 張', { ms: 20000 }); const one = sets.length === 1 ? all : paper([i ? h('p', { class: 'ct', 'data-no-hans': '' }, t.title + '（' + cn(i + 1) + '）') : null, set]); if (one !== all) box.replaceChildren(one);
      const b = await snap(one, { scale: Math.min(3, 16000 / one.offsetHeight), width: W, height: one.offsetHeight }); files.push(new File([b], (t.title.replace(/[\\/:*?"<>|]/g, ' ').trim().slice(0, 40) || '旅行') + '的行程' + (sets.length > 1 ? ' ' + (i + 1) : '') + '.png', { type: 'image/png' }));
    }
    await hand(app, files, files.length === 1 ? '畫好了' : '畫好 ' + files.length + ' 張了');
  } finally { box.remove(); }
}
