// 今日頁的相框：每天換一張，優先放往年今天的、最愛的
import { html } from '../../core/lib.mjs';
import { link } from '../../core/router.mjs';
import { addDays, today } from '../../core/time.mjs';
import { useBlobUrl } from '../../core/blobs.mjs';
import { Icon, loadCSS } from '../../core/ui.mjs';
import { dayOf, photos, shownOf } from './data.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export function pickOf(list, date = today()) {
  const past = list.filter((o) => dayOf(o).slice(5) === date.slice(5) && dayOf(o) < date); if (past.length) return { o: past.find((o) => o.pinned) || past[0], why: `${+date.slice(0, 4) - +dayOf(past[0]).slice(0, 4)} 年前的今天` };
  const love = list.filter((o) => o.pinned), pool = love.length ? love : list; if (!pool.length) return null; const n = [...date].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 99991, 7), o = pool[n % pool.length], d = dayOf(o); return { o, why: d >= addDays(date, -1) ? '最近' : `${d.slice(0, 4)} 年 ${+d.slice(5, 7)} 月` };
}
export function Frame() {
  const got = pickOf(photos()), u = useBlobUrl(got ? shownOf(got.o) : null); if (!got) return html`<a class="al-wid is-none" href="#/album"><${Icon} n="image-plus" size=${26} /><span>放幾張照片進來，這裡每天換一張</span></a>`;
  return html`<a class="al-wid" href=${link('album', ['p', got.o.id])} style=${{ background: got.o.pal?.[0] }}>${u && html`<img src=${u} alt=${got.o.note || ''} />`}<span><b>${got.o.note || got.o.spot?.name || ''}</b><small>${got.why}</small></span></a>`;
}
