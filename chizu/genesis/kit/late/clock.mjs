// 時間：番茄鐘、倒數牌、世界時鐘
import { html, useEffect, useRef, useState } from '../../../core/lib.mjs';
import { Icon, Btn, IconBtn, Slider, cx, loadCSS, useNow } from '../../../core/ui.mjs';
import { play } from '../../../core/sound.mjs';
import { fmtClock, fmtDate, dateOf } from '../../../core/time.mjs';
import { Nothing, splitList, tap, words } from '../parts.mjs';
import { lim } from './chance.mjs';

export const css = loadCSS(new URL('./clock.css', import.meta.url).href);

// ---------- 番茄鐘 ----------
/** 第 n 段是什麼：專注、休息輪流，每專注完 every 次休息久一點 */
export const roundAt = (n, every) => (n % 2 === 0 ? 'work' : ((n + 1) / 2) % every === 0 ? 'long' : 'rest');
const ROUND = { work: '專注', rest: '休息一下', long: '休息久一點' }, RUNS = new Map();   // 換頁再回來，時間還在走
function Pomodoro(v) {
  const { p, rt, n, fire, design, set } = v, key = `${rt.app?.id}|${n.id}`, every = lim(Math.round(+p.every || 4), 2, 8), long = (at) => Math.max(1, Math.round({ work: +p.work || 25, rest: +p.rest || 5, long: +p.long || 15 }[roundAt(at, every)] * 60));
  const [s, put] = useState(() => RUNS.get(key) || { at: 0, end: 0, left: null }), [, tick] = useState(0), total = long(s.at), kind = roundAt(s.at, every), sec = s.end ? Math.max(0, Math.ceil((s.end - Date.now()) / 1000)) : s.left ?? total, did = Math.ceil(s.at / 2), lit = kind === 'work' ? did % every : ((did - 1) % every) + 1, save = (x) => { RUNS.set(key, x); put(x); };
  const next = (finished) => { const at = s.at + 1; if (finished) { if (p.sound !== false) play('done', { force: true }); if (kind === 'work') { set(did + 1); fire('done', { value: did + 1 }); } } save({ at, end: finished && p.auto !== false ? Date.now() + long(at) * 1000 : 0, left: null }); };
  useEffect(() => { if (!s.end) return; const t = setInterval(() => tick((x) => x + 1), 250); return () => clearInterval(t); }, [s.end]); useEffect(() => { if (s.end && sec <= 0) next(true); }, [sec, s.end]);
  const go = () => { if (!design) save(s.end ? { ...s, end: 0, left: sec } : { ...s, end: Date.now() + sec * 1000, left: null }); }, moved = s.at > 0 || s.end || s.left !== null;
  return html`<div class=${cx('gk-timer gk-pom', s.end && 'is-on', kind !== 'work' && 'is-rest')}><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="54" /><circle cx="60" cy="60" r="54" class="k" stroke-dasharray="339.3" stroke-dashoffset=${339.3 * (sec / total)} /></svg><div><small>${ROUND[kind]}</small><b class="num" role="timer" aria-label=${`${ROUND[kind]}，剩下`}>${fmtClock(sec)}</b><span role="img" aria-label=${`這一輪做完 ${lit} 個，一輪 ${every} 個`}>${Array.from({ length: every }, (_, i) => html`<i key=${i} class=${i < lit ? 'is-on' : ''} />`)}</span></div><footer><${Btn} kind="primary" icon=${s.end ? 'pause' : 'play'} onClick=${go}>${s.end ? '暫停' : s.left !== null && s.left !== total ? '繼續' : '開始'}</${Btn}>${moved && html`<${IconBtn} n="skip-forward" label="跳過這一段" onClick=${() => !design && next(false)} /><${IconBtn} n="rotate-ccw" label="從頭來" onClick=${() => !design && save({ at: 0, end: 0, left: null })} />`}</footer></div>`;
}

// ---------- 倒數牌 ----------
/** 還有多久 → [天, 時, 分, 秒] */
export const partsOf = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return [Math.floor(s / 86400), Math.floor(s / 3600) % 24, Math.floor(s / 60) % 60, s % 60]; };
function FlipClock(v) {
  const { p, fire, design } = v, now = useNow(1000), raw = words(p.date).replace(' ', 'T'), end = /^\d{4}-\d{2}-\d{2}/.test(raw) ? new Date(raw.length > 10 ? raw : raw + 'T00:00').getTime() : NaN, left = end - now.getTime(), was = useRef(null);
  useEffect(() => { if (was.current > 0 && left <= 0 && !design) { play('done', { force: true }); fire('done', { value: raw }); } was.current = left; }, [left <= 0]);
  if (!Number.isFinite(end)) return html`<${Nothing} text="還沒選倒數到什麼時候" icon="hourglass" design=${design} />`;
  const l = partsOf(left), shown = [[l[0], '天'], [l[1], '時'], [l[2], '分'], ...(p.secs !== false ? [[l[3], '秒']] : [])].filter(([n, u]) => u !== '天' || n > 0 || left <= 0);
  return html`<div class=${cx('gk-fc', p.tone && 't-' + p.tone + ' is-tone')}>${words(p.title) && html`<h3>${words(p.title)}</h3>`}${left <= 0 ? html`<p class="is-end">${words(p.after) || '時間到了'}</p>` : html`<div role="timer" aria-label=${`${l[0]} 天 ${l[1]} 時 ${l[2]} 分`}>${shown.map(([n, u]) => html`<span key=${u}><b class="num" key=${n}>${u === '天' ? n : String(n).padStart(2, '0')}</b><small>${u}</small></span>`)}</div>`}<small>${fmtDate(dateOf(raw))}${raw.length > 10 ? ' ' + raw.slice(11, 16) : ''}</small></div>`;
}

// ---------- 世界時鐘 ----------
const CITY = { 台北: 'Asia/Taipei', 高雄: 'Asia/Taipei', 台灣: 'Asia/Taipei', 東京: 'Asia/Tokyo', 大阪: 'Asia/Tokyo', 首爾: 'Asia/Seoul', 北京: 'Asia/Shanghai', 上海: 'Asia/Shanghai', 香港: 'Asia/Hong_Kong', 澳門: 'Asia/Macau', 新加坡: 'Asia/Singapore', 吉隆坡: 'Asia/Kuala_Lumpur', 曼谷: 'Asia/Bangkok', 河內: 'Asia/Bangkok', 胡志明市: 'Asia/Ho_Chi_Minh', 雅加達: 'Asia/Jakarta', 馬尼拉: 'Asia/Manila', 德里: 'Asia/Kolkata', 孟買: 'Asia/Kolkata', 杜拜: 'Asia/Dubai', 伊斯坦堡: 'Europe/Istanbul', 莫斯科: 'Europe/Moscow', 倫敦: 'Europe/London', 巴黎: 'Europe/Paris', 柏林: 'Europe/Berlin', 慕尼黑: 'Europe/Berlin', 阿姆斯特丹: 'Europe/Amsterdam', 馬德里: 'Europe/Madrid', 巴塞隆納: 'Europe/Madrid', 羅馬: 'Europe/Rome', 米蘭: 'Europe/Rome', 維也納: 'Europe/Vienna', 蘇黎世: 'Europe/Zurich', 布拉格: 'Europe/Prague', 斯德哥爾摩: 'Europe/Stockholm', 哥本哈根: 'Europe/Copenhagen', 雅典: 'Europe/Athens', 里斯本: 'Europe/Lisbon', 紐約: 'America/New_York', 波士頓: 'America/New_York', 多倫多: 'America/Toronto', 芝加哥: 'America/Chicago', 丹佛: 'America/Denver', 洛杉磯: 'America/Los_Angeles', 舊金山: 'America/Los_Angeles', 西雅圖: 'America/Los_Angeles', 溫哥華: 'America/Vancouver', 夏威夷: 'Pacific/Honolulu', 墨西哥城: 'America/Mexico_City', 聖保羅: 'America/Sao_Paulo', 布宜諾斯艾利斯: 'America/Argentina/Buenos_Aires', 雪梨: 'Australia/Sydney', 墨爾本: 'Australia/Melbourne', 布里斯本: 'Australia/Brisbane', 伯斯: 'Australia/Perth', 奧克蘭: 'Pacific/Auckland', 開羅: 'Africa/Cairo', 約翰尼斯堡: 'Africa/Johannesburg', 奈洛比: 'Africa/Nairobi' };
/** 那個地方現在幾點、哪一天；不認得回 null */
export function clockIn(name, when) { const zone = CITY[name.replace(/臺/g, '台').replace(/市$/, '')] || CITY[name.replace(/臺/g, '台')] || (/^[A-Z][A-Za-z_]+\/[A-Za-z_/]+$/.test(name) ? name : null); if (!zone) return null; try { const q = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(when).map((x) => [x.type, x.value])); return { zone, day: `${q.year}-${q.month}-${q.day}`, time: `${q.hour}:${q.minute}`, hour: +q.hour }; } catch { return null; } }
function WorldClock(v) {
  const { p, on, fire, design } = v, now = useNow(15000), [move, setMove] = useState(0), when = new Date(now.getTime() + move * 36e5), here = dateOf(when), l = splitList(p.cities).map((name) => ({ name, at: clockIn(name, when) })); if (!l.length) return html`<${Nothing} text="寫下想看的城市" icon="globe" design=${design} hint="例如：台北、東京、倫敦、紐約" />`;
  return html`<div class="gk-wc"><ul>${l.map((x) => html`<li key=${x.name} ...${tap(on('click') && x.at && !design ? () => fire('click', { value: x.name, time: x.at.time, date: x.at.day }) : null, x.name)}>${x.at ? html`<${Icon} n=${x.at.hour >= 7 && x.at.hour < 21 ? 'sun' : 'moon'} /><span><b>${x.name}</b><small>${x.at.day === here ? '今天' : x.at.day > here ? '明天' : '昨天'}</small></span><em class="num">${x.at.time}</em>` : html`<${Icon} n="circle-help" /><span><b>${x.name}</b><small>不認得這個城市，換大一點的城市試試看</small></span>`}</li>`)}</ul>${p.move !== false && html`<div class="gk-wc-m"><${Slider} value=${move} min=${-12} max=${12} step=${0.5} label="換個時間看" format=${(x) => (x ? `${x > 0 ? '再過' : '回到'} ${Math.abs(x)} 小時${x > 0 ? '' : '前'}` : '現在')} onChange=${setMove} />${move !== 0 && html`<button type="button" class="gk-quiet" onClick=${() => setMove(0)}>回到現在</button>`}</div>`}</div>`;
}
export default { pomodoro: Pomodoro, flipclock: FlipClock, worldclock: WorldClock };
