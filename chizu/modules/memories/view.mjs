// 回憶館：往年的今天放最大，下面是一段一段的旅程、和誰、第一次。點進去都是同一本會翻頁的回憶錄。
import { html, useEffect } from '../../core/lib.mjs';
import { link, usePane } from '../../core/router.mjs';
import { fmtDate } from '../../core/time.mjs';
import { Btn, Empty, Icon, Page, cx, loadCSS } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Lazy, Tabs } from '../home/life/kit.mjs';
import { dayOf, photoOf } from '../album/data.mjs';
import { Thumb } from '../album/thumb.mjs';
import { capsules, memories, stateOf } from './data.mjs';
import { agoText, best, byMonth, company, firstTimes, pics, thisDay, travels } from './gather.mjs';

loadCSS(new URL('../album/style.css', import.meta.url).href); loadCSS(new URL('../home/life/life.css', import.meta.url).href);
const book = () => import('./book.mjs').then((m) => m.default), life = () => import('./life.mjs').then((m) => m.default), capsule = () => import('./capsule.mjs').then((m) => m.default), report = () => import('./report.mjs').then((m) => m.default);
export const tabsOf = (value) => { const n = capsules().filter((c) => stateOf(c) === 'ready').length; return html`<${Tabs} base="memories" value=${value} label="回憶館" list=${[['', '回憶'], ['map', '人生地圖'], ['capsule', '時光膠囊', n], ['report', '一年']]} />`; };
export default function Memories({ path = [], query = {} }) {
  const [a = '', b = ''] = path; if (b && ['day', 'trip', 'with', 'month', 'm'].includes(a)) return html`<${Lazy} key=${a + b} load=${book} type=${a} id=${b} />`;
  if (a === 'map') return html`<${Lazy} load=${life} tabs=${tabsOf} />`; if (a === 'capsule') return html`<${Lazy} key=${b} load=${capsule} id=${b} note=${query.note} tabs=${tabsOf} />`; if (a === 'report') return html`<${Lazy} load=${report} year=${b} tabs=${tabsOf} />`; return html`<${Home} add=${a === 'new'} photo=${query.photo} />`;
}
export async function write(more) { return (await import('./edit.mjs')).editMemory(null, more); }

function Home({ add, photo }) {
  const pane = usePane(), all = pics(), past = thisDay(), trips = travels(), who = company(), mine = memories(), first = firstTimes(), mon = byMonth(); usePlace({ title: '回憶館', text: `有 ${trips.length} 段旅程：${trips.slice(0, 5).map((t) => t.title).join('、')}` });
  const open = async (more, replace) => { const m = await write(more); if (m?.id) pane.go('#/memories/m/' + m.id, { replace }); return m; };
  // 從別的頁帶著照片過來寫：寫好或取消都換掉這一頁，按返回才不會又跳出表單
  useEffect(() => { if (!add) return undefined; let on = true; const o = photo && photoOf(photo); open(o ? { photos: [o.id], date: dayOf(o), place: o.spot?.name ? { name: o.spot.name, lat: o.spot.lat, lng: o.spot.lng } : null, people: (o.people || []).map(({ id, name }) => ({ ...(id && { id }), name })) } : {}, true).then((m) => { if (on && !m?.id) pane.go('#/memories', { replace: true }); }); return () => { on = false; }; }, [add, photo]);
  const hero = past[0], pic = hero && best(hero.photos);
  return html`<${Page} wide title="回憶館" tabs=${tabsOf('')} actions=${html`<${Btn} kind="primary" icon="plus" onClick=${() => open()}>寫一段</${Btn}>`}>${!all.length && !mine.length && !past.length ? html`<${Empty} art=${html`<${Chizu} state="photo" size=${116} label="" />`} title="照片放進相冊，這裡會自己編好" text="往年的今天、一段旅程、和某個人的照片，都會變成一本可以慢慢翻的小書。" action=${html`<${Btn} size="l" icon="image-plus" href="#/album?add=1">放照片</${Btn}>`} />` : html`<div class="mem-home">
    ${hero && html`<section class=${cx('mem-top', past.length > 1 && 'has-more')}><a class="mem-hero" href=${link('memories', ['day', hero.date])}>${pic ? html`<${Thumb} o=${pic.o} />` : ''}<div><b>${agoText(hero)}</b><span>${[pic?.place, hero.photos.length && `${hero.photos.length} 張照片`, hero.pages.length && '那天寫了日記'].filter(Boolean).join('・')}</span></div></a>${past.length > 1 && html`<div class="mem-older">${past.slice(1, 4).map((x) => html`<a key=${x.date} href=${link('memories', ['day', x.date])}><span>${best(x.photos) ? html`<${Thumb} o=${best(x.photos).o} />` : html`<p>${x.pages[0]?.text}</p>`}</span><b>${x.year}</b><small>${best(x.photos)?.place || fmtDate(x.date, { year: false, week: false })}</small></a>`)}</div>`}</section>`}
    ${trips.length > 0 && html`<section><h2>一段旅程</h2><div class="mem-trips">${trips.slice(0, 24).map((t) => html`<a key=${t.id} href=${link('memories', ['trip', t.id])}><span><${Thumb} o=${best(t.list).o} /></span><b>${t.title}</b><small>${fmtDate(t.start, { week: false })}・${t.list.length} 張</small></a>`)}</div></section>`}
    ${mine.length > 0 && html`<section><h2>自己寫的</h2><div class="mem-mine">${mine.slice(0, 30).map((m) => { const o = photoOf(m.photos?.[0]); return html`<a key=${m.id} href=${'#/memories/m/' + m.id}><span>${o ? html`<${Thumb} o=${o} />` : html`<${Icon} n="quote" />`}</span><div><b>${m.title}</b><small>${[m.date && fmtDate(m.date, { week: false }), m.place?.name].filter(Boolean).join('・')}</small></div></a>`; })}</div></section>`}
    ${who.length > 0 && html`<section><h2>和誰</h2><div class="mem-who">${who.slice(0, 16).map((p) => html`<a key=${p.key} href=${link('memories', ['with', p.key])}><span><${Thumb} o=${p.face?.photo || p.list[0]} style=${p.face?.x ? { transform: `scale(2.6)`, transformOrigin: `${p.face.x * 100}% ${p.face.y * 100}%` } : null} /></span><b>${p.name}</b><small>${p.list.length} 張</small></a>`)}</div></section>`}
    ${first.length > 0 && html`<section><h2>第一次去</h2><div class="mem-first">${first.slice(0, 16).map((f) => html`<a key=${f.place} href=${link('memories', ['day', f.date])}><span><${Thumb} o=${f.photo.o} /></span><b>${f.place}</b><small>${fmtDate(f.date, { week: false })}</small></a>`)}</div></section>`}
    ${mon.length > 1 && html`<section><h2>一個月一個月看</h2><div class="mem-months">${mon.slice(0, 36).map((x) => html`<a key=${x.key} href=${link('memories', ['month', x.key])}><span><${Thumb} o=${x.photo.o} /></span><b>${+x.key.slice(5)} 月</b><small>${x.key.slice(0, 4)}</small></a>`)}</div></section>`}</div>`}</${Page}>`;
}
