// 清單卡：一張印好格線的索引卡，上面一條紅線。看完一樣就在旁邊蓋一個日期章，寫的人那邊會看到章落下來。
import { h, icon, btn, area, field } from '../../social/kit.mjs';
import { snap } from '../../social/snap.mjs';
import { outSheet } from '../collage/out.mjs';
import { marks } from '../store.mjs';
import { FEEL, called, frozen, host, kindOf, reader, room, say, short, signed, stamps, theme } from './deal.mjs';
import { dated } from './bag.mjs';

const inked = new Map();   // 哪個章已經看過了：新的才有落下來的動作
const pressed = (id, at) => { const was = inked.get(id); inked.set(id, was === undefined ? { at, t: 0 } : was.at !== at ? { at, t: at ? Date.now() : 0 } : was); return Date.now() - inked.get(id).t < 520; };
const feel = (k) => FEEL.find(([x]) => x === k)?.[1] || '';
/** 第二行：動畫，山田鐘人 */
export const sub = (it) => [it.s, it.by].filter(Boolean).join('，') || (it.k === 'other' ? '' : kindOf(it.k)[1]);

/** 一份清單。who：誰在看（收到的人）；大家都看得到的那種，章是大家的 */
export function card(app, p, l) {
  const items = p.data.items || [], me = app.me, one = l.pair ? app.room.people.find((x) => x.id !== p.author)?.id : reader(app, p), can = p.author !== me && (l.all || l.pair || one === me) && !frozen(app), all = marks(p, 'done');
  return h('article.swap-card', { key: 'c' + p.id, 'data-no-hans': '' },
    h('header', h('b', say`${called(app, p.author)}給${one ? called(app, one) : '大家'}`), h('time', short(p.made))),
    h('h2', theme(app, l.r)),
    h('ol', items.map((it, i) => {
      const [, , glyph, verb] = kindOf(it.k), mine = can ? stamps(p)[i] : one && stamps(p, one)[i], others = all.filter((m) => m.v?.[i] && (l.all ? m.p !== me : false)), tell = (who, x) => (x.r || x.t) && h('p.an', { key: who }, h('span', called(app, who) + '：'), [feel(x.r), x.t].filter(Boolean).join('，')), site = host(it.u);
      return h('li', { key: i, class: mine && 'got' },
        h('span.no', String(i + 1)),
        h('div.tx', h('b', it.t), sub(it) && h('small', icon(glyph), sub(it)), it.n && h('p', it.n), site && h('a.lk', { href: it.u, target: '_blank', rel: 'noopener noreferrer' }, icon('link'), site), mine && tell(can ? me : one, mine), others.map((m) => tell(m.p, m.v[i]))),
        can ? h('button.sp', { key: 'sp', 'aria-label': (mine ? '改這個章：' : verb + '了，蓋章：') + it.t, onclick: () => press(app, p, i) }, mine ? dated(verb, mine.d, signed(app, me), { seed: i + p.made % 7, fresh: pressed(p.id + me + i, mine.d) }) : h('span.dash', h('i', verb), h('i', '蓋這裡')))
          : one ? h('span.sp', { key: 'sp' }, mine ? dated(verb, mine.d, signed(app, one), { seed: i + p.made % 7, fresh: pressed(p.id + one + i, mine.d) }) : (pressed(p.id + one + i, null), h('span.wait', '還沒動'))) : null);
    })),
    p.body && h('p.ps', p.body));
}

/** 蓋章：選一個感想，想寫就留一句 */
export function press(app, p, i) {
  const it = p.data.items[i], verb = kindOf(it.k)[3], old = stamps(p)[i], n = p.data.items.length, d = { r: old?.r || '', t: old?.t || '' };
  const put = (x) => { const v = { ...stamps(p) }; if (x) v[i] = x; else delete v[i]; return app.store.mark(p.id, 'done', Object.keys(v).length ? v : null); };
  const sh = app.stage.sheet({ title: verb + '了', body: () => h('div.swap-press', h('p.q', { 'data-no-hans': '' }, it.t),
    h('div.fe', { key: 'fe', role: 'radiogroup', 'aria-label': '感想' }, FEEL.map(([k, label]) => h('button', { key: k, role: 'radio', 'aria-checked': d.r === k, onclick: () => { d.r = d.r === k ? '' : k; sh.redraw.now(); } }, label))),
    field(say`留一句給${called(app, p.author)}`, area({ key: 't', value: d.t, max: room(n), rows: 2, label: '留一句', oninput: (x) => { d.t = x; } }), { hint: '可以不寫。他那邊會看到章。' })),
  foot: (c) => [old && btn('拿掉這個章', app.run(async () => { c.close(); await put(null); }), { kind: 'bad' }), btn('蓋章', app.run(async () => { c.close(); await put({ ...(d.r ? { r: d.r } : {}), ...(d.t.trim() ? { t: d.t.replace(/\s+/g, ' ').trim() } : {}), d: old?.d || Date.now() }); }), { kind: 'main' })] });
}

/** 收到的作品記進自己的坑單：開它的表單，先填好 */
export async function keepWork(app, it) {
  const [w, store, form] = await Promise.all([import('../../den/lib/works.mjs'), import('../../den/lib/store.mjs'), import('../../den/lib/form.mjs')]);   // 坑單是另一個功能，用到才載
  await w.looks(); await store.boot(); const kinds = { 動畫: 'anime', 漫畫: 'manga', 小說: 'novel', 影集: 'series', 電影: 'film', 遊戲: 'game', 廣播劇: 'drama' };
  form.openForm(app.stage, { seed: { title: it.t, kind: kinds[it.s] || { song: 'music', book: 'novel' }[it.k] || 'other', state: 'want', creator: it.by || '', link: it.u || '' } });
}
/** 卡片右上角的「⋯」裡跟清單有關的幾項 */
export function cardMenu(app, p, node) {
  const works = (p.data.items || []).filter((it) => ['work', 'song', 'book'].includes(it.k)), mine = p.author === app.me;
  return [!mine && works.length ? { icon: 'library', label: '記進我的坑單', run: app.run(async () => { const it = works.length === 1 ? works[0] : works[+(await app.stage.choose({ title: '要記哪一部', items: works.map((x, i) => ({ id: String(i), title: x.t, sub: sub(x) })) }) ?? -1)]; if (it) await keepWork(app, it); }) } : null,
    { icon: 'image', label: '把這張存成圖片', run: () => { const el = node(); if (el) outSheet(app, { title: '傳出去', name: theme(app, app.store.get(p.parent)) + '的片單', make: () => snap(el, { scale: 3, pad: 24, bg: true, canvas: true }) }); } }].filter(Boolean);
}
