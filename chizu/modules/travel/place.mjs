// 選位置：打地名上網找（按了才送出）、貼 Google 地圖連結或座標、或直接點地圖。
import { html, useEffect, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { Btn, Icon, IconBtn, Input, List, Row, sheet, loadCSS } from '../../core/ui.mjs';
import { hasSpot } from '../../views/more-geo.mjs';
import { Foot } from '../home/life/kit.mjs';
import { MapView, cities } from './map.mjs';
import { readPlace } from './facts.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
/** 只送出你打的那個名字和大概在哪一帶，不帶其他資料 */
export async function searchPlaces(q, near) {
  if (settings.peek('ai.localOnly', false)) throw new Error('純本機模式開著，不會連出去找。可以直接在地圖上點位置。');
  const { request } = await import('../../connect/http.mjs'), box = hasSpot(near) ? [near.lng - 1.2, near.lat + 1, near.lng + 1.2, near.lat - 1].map((n) => n.toFixed(1)).join(',') : null;
  const list = (await request('https://nominatim.openstreetmap.org/search', { query: { q: q.trim(), format: 'jsonv2', limit: 6, 'accept-language': 'zh-TW,zh', viewbox: box }, as: 'json', timeout: 15, name: '地點搜尋（OpenStreetMap）' })).data;
  return (Array.isArray(list) ? list : []).map((r) => ({ name: r.name || String(r.display_name || '').split(/[,，]/)[0], area: String(r.display_name || '').split(/[,，]\s*/).slice(1, 4).join('、'), lat: +(+r.lat).toFixed(5), lng: +(+r.lon).toFixed(5) })).filter(hasSpot);
}
/** 回傳 { name, lat, lng }；清掉回 null；沒選回 undefined */
export const pickSpot = (o = {}) => sheet(({ close }) => html`<${Picker} ...${o} close=${close} />`, { title: '在哪裡', size: 'm' }).done;
function Picker({ value, near, name = '', close }) {
  const [q, setQ] = useState(value?.name || name), [at, setAt] = useState(hasSpot(value) ? value : null), [list, setList] = useState(null), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const go = async () => {
    const t = q.trim(), p = readPlace(t); setErr(''); setList(null); if (!t) return;
    if (p?.short) { setErr('這種短網址讀不到位置。用瀏覽器打開它，再把上面的長網址貼過來；或直接在下面的地圖點一下。'); return; } if (p) { setAt({ ...p, name: p.name || name || '地圖上的位置' }); if (p.name) setQ(p.name); return; }
    setBusy(true); try { const r = await searchPlaces(t, near); if (r.length === 1) setAt(r[0]); setList(r); } catch (e) { setErr(e.message); } setBusy(false);
  };
  return html`<div class="tv-pick"><${Input} value=${q} auto=${!at} icon="map-pin" placeholder="清水寺，或貼上地圖連結" aria-label="地名或地圖連結" onInput=${setQ} onEnter=${go} end=${html`<${Btn} size="s" busy=${busy} onClick=${go}>找</${Btn}>`} />${err && html`<p class="cz-err" role="alert">${err}</p>`}
    ${list && !at && (list.length ? html`<${List}>${list.map((s) => html`<${Row} key=${s.lat + ',' + s.lng} icon="map-pin" title=${s.name} sub=${s.area} onClick=${() => { setAt(s); setList(null); }} />`)}</${List}>` : html`<p class="lf-note">找不到。換個寫法，或直接在地圖上點。</p>`)}
    <${MapView} live center=${near} alone=${at && !hasSpot(value) ? 60000 : 24000} spots=${at ? [{ ...at, n: '' }] : []} onPick=${(p) => { setAt({ ...p, name: at?.name || q.trim() || name || '地圖上的位置' }); setList(null); }} label="點一下選位置" />
    <p class="lf-hint"><${Icon} n="info" /><span>${at ? `${at.name}（${at.lat.toFixed(4)}, ${at.lng.toFixed(4)}）` : '按「找」才會把地名送到 OpenStreetMap。地圖是離線的，點一下就能選。'}</span></p><${Foot} ok="就是這裡" disabled=${!at} onOk=${() => close(at)} left=${value && html`<${Btn} size="l" onClick=${() => close(null)}>不放位置</${Btn}>`} /></div>`;
}
/** 表單裡的「在哪裡」 */
export function SpotField({ value, onChange, near, name }) {
  const pick = async () => { const r = await pickSpot({ value, near, name }); if (r !== undefined) onChange(r); };
  return value ? html`<button type="button" class="tv-spot" onClick=${pick}><${MapView} plain spots=${[{ ...value, n: '' }]} alone=${24000} label=${value.name} /><span><b>${value.name}</b><small>換一個位置</small></span></button>` : html`<${Btn} icon="map-pin" onClick=${pick}>放到地圖上</${Btn}>`;
}
/** 去哪個城市：離線的城市表先找，沒有再上網 */
export function CitiesField({ value = [], onChange }) {
  const [q, setQ] = useState(''), [all, setAll] = useState(null), [list, setList] = useState([]), [far, setFar] = useState(null), [err, setErr] = useState('');
  useEffect(() => { cities().then(setAll, () => setAll([])); }, []);
  useEffect(() => { if (!all || !q.trim()) { setList([]); return; } import('../../views/more-geo.mjs').then((m) => setList(m.findCities(all, q.trim(), 5))); setFar(null); setErr(''); }, [q, all]);
  const add = (s) => { if (!value.some((x) => x.name === s.name)) onChange([...value, s]); setQ(''); setFar(null); }, look = async () => { setErr(''); try { const { findSpots } = await import('../home/life/weather.mjs'); setFar((await findSpots(q)).map((s) => ({ name: s.name, lat: s.lat, lng: s.lng, iso: s.iso, tz: s.tz, area: s.area }))); } catch (e) { setErr(e.message); } };
  const here = (c) => ({ name: c.zh || c.en, lat: c.lat, lng: c.lng, iso: c.iso }), rows = far || list.map((c) => ({ ...here(c), area: region(c.iso) }));
  return html`<div class="tv-cities">${value.length > 0 && html`<div class="cz-chips">${value.map((s, i) => html`<span class="cz-chip is-on" key=${s.name}><span>${i + 1}. ${s.name}</span><${IconBtn} n="x" size="s" label=${`拿掉${s.name}`} onClick=${() => onChange(value.filter((x) => x !== s))} /></span>`)}</div>`}
    <${Input} value=${q} icon="map-pin" placeholder=${value.length ? '再加一個地方' : '京都、台南、巴黎'} aria-label="去哪裡" onInput=${setQ} onEnter=${() => rows[0] && add(rows[0])} />
    ${q.trim() && html`<ul class="tv-found">${rows.map((s) => html`<li key=${s.name + s.lat}><button type="button" onClick=${() => add(s)}><${Icon} n="map-pin" /><b>${s.name}</b><small>${s.area}</small></button></li>`)}${!far && all && html`<li><button type="button" onClick=${look}><${Icon} n="globe" /><b>${rows.length ? '都不是，上網找' : `上網找「${q.trim()}」`}</b><small>送到 open-meteo.com</small></button></li>`}${far && !far.length && html`<li class="lf-note">找不到這個地名，換個寫法試試。</li>`}</ul>`}${err && html`<p class="cz-err" role="alert">${err}</p>`}</div>`;
}
const names = new Intl.DisplayNames(['zh-Hant'], { type: 'region' }), region = (iso) => { try { return iso ? names.of(iso) : ''; } catch { return iso || ''; } };
