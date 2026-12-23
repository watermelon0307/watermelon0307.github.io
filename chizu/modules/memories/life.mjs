// 人生地圖：一條時間線、一張地圖。往下滑，地圖跟著飛到那件事發生的地方。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { diffDays, fmtDate } from '../../core/time.mjs';
import { Btn, Empty, Icon, Page, cx } from '../../core/ui.mjs';
import { hasSpot } from '../../views/more-geo.mjs';
import { mine as me } from '../contacts/data.mjs';
import { photoOf } from '../album/data.mjs';
import { Thumb } from '../album/thumb.mjs';
import { catOf, lifeEvents } from './data.mjs';
import { editMemory } from './edit.mjs';
import { lifeTrips } from './gather.mjs';
import { FlyMap } from './map.mjs';

/** 那時候幾歲；自己的聯絡人有填生日才算得出來 */
export const ageAt = (born, date) => (/^\d{4}-\d\d-\d\d$/.test(born || '') && +born.slice(0, 4) > 1900 && date >= born ? +date.slice(0, 4) - +born.slice(0, 4) - (date.slice(5) < born.slice(5) ? 1 : 0) : null);
export default function Life({ tabs }) {
  const pane = usePane(), withTrips = settings.get('memories.trips', true), own = lifeEvents(), trips = withTrips ? lifeTrips().filter((t) => !own.some((m) => m.date && Math.abs(diffDays(m.date, t.start)) < 4)) : [], born = me()?.birthday, box = useRef(), list = useRef(), [at, setAt] = useState(0), lock = useRef(0);
  const all = [...own.map((m) => ({ id: m.id, date: m.date, title: m.title, note: m.note, name: m.place?.name || '', lat: m.place?.lat, lng: m.place?.lng, m, photo: photoOf(m.photos?.[0]), icon: catOf(m).icon })), ...trips.map((t) => ({ id: t.id, date: t.start, title: t.title, note: '', name: t.spots?.find(hasSpot)?.name || t.place || '', lat: t.spots?.find(hasSpot)?.lat, lng: t.spots?.find(hasSpot)?.lng, trip: t, icon: 'luggage' }))].sort((a, b) => (a.date < b.date ? -1 : 1));
  // 畫面三分之一高度的那一件，就是現在看的
  const find = () => { if (Date.now() < lock.current) return; const root = box.current, els = [...(list.current?.children || [])]; if (!root || !els.length) return; const wide = pane.size !== 'narrow', r = root.getBoundingClientRect(), line = r.top + (wide ? r.height * 0.3 : r.height * 0.42 + 90); let k = 0; els.forEach((el, i) => { if (el.getBoundingClientRect().top <= line) k = i; }); if (root.scrollTop + root.clientHeight >= root.scrollHeight - 6) k = Math.max(k, els.length - 1); if (k !== at) setAt(k); };
  const jump = (i) => { lock.current = Date.now() + 900; setAt(i); const root = box.current, el = list.current?.children[i]; if (el) root.scrollTo({ top: el.offsetTop - (pane.size === 'narrow' ? root.clientHeight * 0.42 + 24 : 60), behavior: 'smooth' }); }; useEffect(() => { if (at >= all.length) setAt(0); }, [all.length]);
  const add = async () => { const m = await editMemory(null, { life: true, category: 'star' }); if (m?.id) lock.current = 0; };
  return html`<${Page} wide flush title="回憶館" tabs=${tabs('map')} scrollRef=${box} onScroll=${find} actions=${html`<${Btn} kind="primary" icon="plus" onClick=${add}>加一件大事</${Btn}>`} more=${() => [{ label: '也放上旅行', icon: 'luggage', checked: withTrips, run: () => settings.set('memories.trips', !withTrips) }]}>${!all.length ? html`<${Empty} icon="map" title="放上第一件大事" text="出生、搬家、畢業、認識一個人。有地點的會畫在地圖上。" action=${html`<${Btn} kind="primary" size="l" icon="plus" onClick=${add}>加一件大事</${Btn}>`} />` : html`<div class="mem-life"><div class="mem-life-m"><${FlyMap} list=${all} at=${Math.min(at, all.length - 1)} onPick=${jump} /></div><ol class="mem-line" ref=${list}>${all.map((x, i) => { const age = ageAt(born, x.date), first = i === 0 || all[i - 1].date.slice(0, 4) !== x.date.slice(0, 4); return html`<li key=${x.id} class=${cx(i === at && 'is-on', i < at && 'is-past')}>${first && html`<h2>${x.date.slice(0, 4)}${age !== null && html`<small>${age} 歲</small>`}</h2>`}<button type="button" class="mem-dot" aria-label=${`看「${x.title}」在哪裡`} onClick=${() => jump(i)}><${Icon} n=${x.icon} /></button><a href=${x.trip ? `#/travel/${x.id}` : `#/memories/m/${x.id}`}><b>${x.title}</b><small>${[fmtDate(x.date, { year: false, week: false }), x.name].filter(Boolean).join('・')}</small>${x.note && html`<p>${x.note}</p>`}${x.photo && html`<span><${Thumb} o=${x.photo} /></span>`}</a></li>`; })}</ol></div>`}</${Page}>`;
}
