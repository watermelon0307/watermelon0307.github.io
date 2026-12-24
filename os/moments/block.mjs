// 個人主頁上的動態：最近的幾則排成一條，上面是日期，底下是照片或一小段字，像從日記撕下來的一角。
import { h, css, icon, pic } from '../social/kit.mjs';
import { mediaURL } from '../social/media.mjs';
import { MOODS } from '../social/person.mjs';
import { moodIcon } from '../social/mood.mjs';
import { go } from '../social/go.mjs';
import { mark, fit, shape } from './entry.mjs';
import * as S from './store.mjs';

const plain = (t) => String(t || '').replace(/\s+/g, ' ').trim();
/** 沒有照片的那幾則：字最多，其次是它放了什麼 */
const said = (p) => (p.anon ? [plain(p.anon.ask)] : p.text ? [plain(p.text)] : p.mood ? [p.mood.text || MOODS[p.mood.key]?.[1], p.mood.emoji ? '' : moodIcon(p.mood)] : p.voice ? [p.voice.secs + ' 秒的語音'] : p.card ? [p.card.title, 'id-card'] : p.video ? ['影片', 'video'] : ['動態']);
/** 語音沒有字：把聲音的高低畫出來。wave 是 0–1，沒有就畫成平平的一條 */
const wave = (w) => h('i.wv', { 'aria-hidden': 'true' }, Array.from({ length: 22 }, (_, i) => h('i', { key: i, style: { height: Math.round(6 + (w?.length ? w[Math.floor(i * w.length / 22)] : .3) * 34) + 'px' } })));
function slice(p, open) {
  const x = p.photos?.[0], still = x ? x.t || x.id : p.video?.poster, s = fit(shape(x || p.video || {}), .74, 1.5), [text, glyph] = said(p), more = (p.photos?.length || 0) - 1;
  return h('button.mo-cutout', { key: p.id, class: still && 'pic', style: still ? { '--s': s } : null, onclick: () => open(p.id) }, mark(p.at),
    still ? h('span.ph', pic(() => mediaURL(still), { key: still, alt: x?.alt || '' }), p.video && h('i.play', icon('play', 'fill')), more > 0 && h('i.n', '還有 ' + more + ' 張')) : glyph ? icon(glyph) : p.voice && !p.text && wave(p.voice.wave),
    (still ? plain(p.text) : text) && h('span.w', { 'data-no-hans': '' }, still ? plain(p.text) : text));
}
export default {
  async load({ user }) {
    await css(import.meta.url, './moments.css');
    const r = await S.page({ user, limit: 8 }), list = r.posts.filter((p) => !p.state); return list.length ? { list } : null;
  },
  draw: (d, { stage }) => h('div.mo-strip', { class: 'n' + d.list.length, tabindex: d.list.length > 2 ? '0' : undefined, role: 'group', 'aria-label': '最近的動態' }, d.list.map((p) => slice(p, (id) => go(stage, 'moment', { id })))),
  more: (stage, { user }) => go(stage, 'feed', { user })
};
