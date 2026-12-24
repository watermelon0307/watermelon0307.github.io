// 芝芝用的工具：加倒數、問還有幾天
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today, fmtDate, diffDays, addDays, isDate } from '../../core/time.mjs';
import { snapshot } from '../../core/versions.mjs';
import { parseWhen, parseBirthday } from '../../nl/index.mjs';
import { festivalName, nextFestival, lunarMonthName, lunarDayName } from '../../cal/lunar.mjs';
import { look, sayOf } from './days.mjs';

const nextOf = (name) => nextFestival(name, today());
const line = (c, l = look(c, today())) => (l.dir === 'today' ? `今天就是「${titleOf(c)}」` : `「${titleOf(c)}」${sayOf(c, l)} ${l.days.toLocaleString('en-US')} 天（${fmtDate(l.target)}）`);

// 每年過的同一天只記一份：名稱一樣就是同一個
const yearlyOf = (title) => store.all('countdown', { archived: false }).find((c) => c.mode === 'yearly' && titleOf(c).trim() === title.trim());
const dayText = (c) => (c.festival || (c.lunar ? `農曆${lunarMonthName(c.lunar.month, c.lunar.leap)}${lunarDayName(c.lunar.day)}` : ` ${+c.date.slice(5, 7)} 月 ${+c.date.slice(8, 10)} 日`));
export async function add({ title, date, mode, lunar, festival, remind, replace }) {
  const fest = festival && festivalName(festival); if (festival && !fest) throw new Error(`不認得「${festival}」這個節日，直接給日期也可以`);
  if (lunar && !(lunar.month >= 1 && lunar.month <= 12 && lunar.day >= 1 && lunar.day <= 30)) throw new Error('農曆的月份是 1 到 12，日子是 1 到 30');
  if (date && !isDate(date)) throw new Error('日期要像 2027-01-20 這樣'); if (!date && !fest && !lunar) throw new Error('還不知道是哪一天，給我一個日期');
  const how = mode || (fest || lunar ? 'yearly' : date < today() ? 'since' : 'until');
  const had = how === 'yearly' && replace !== false && yearlyOf(title), next = { date: date || today(), festival: fest || null, lunar: lunar ? { ...lunar, leap: !!lunar.leap } : null };
  if (had && dayText(had) === dayText(next)) return { message: `「${titleOf(had)}」本來就記著了，每年${dayText(had)}。`, ids: [had.id], open: '#/countdown/' + had.id };
  if (had && !replace) throw new Error(`「${titleOf(had)}」已經記成${dayText(had)}了。要改成${dayText(next)}，還是另外加一個？`);
  if (had) { await snapshot(had.id, '改日子之前'); store.update(had.id, { ...next, ...(remind && { remind }) }, { label: `修改「${titleOf(had)}」` }); return { message: `改好了，「${titleOf(had)}」是每年${dayText(next)}。`, ids: [had.id], open: '#/countdown/' + had.id }; }
  const o = store.create('countdown', { title: title.trim(), mode: how, date: date || today(), festival: fest || null, lunar: lunar ? { ...lunar, leap: !!lunar.leap } : null, ...(remind && { remind }) }, { label: '加倒數' });
  return { message: how === 'yearly' && !fest ? `記好了，每年${dayText(o)}。${line(o)}` : '加好了，' + line(o), ids: [o.id], open: '#/countdown/' + o.id };
}
export function days({ what }) {
  if (!what) { const list = store.all('countdown', { archived: false }); return { message: list.length ? list.map((c) => line(c)).join('\n') : '還沒有倒數。', data: list.map((c) => ({ id: c.id, title: c.title, ...look(c, today()) })) }; }
  const own = store.all('countdown').find((c) => titleOf(c).includes(what) || what.includes(titleOf(c))); if (own) return { message: line(own), data: look(own, today()), ids: [own.id], open: '#/countdown/' + own.id };
  const date = isDate(what) ? what : nextOf(what) || parseWhen(what, { now: today() + 'T00:00:00', tz: 'Asia/Taipei' })?.date; if (!date) throw new Error(`沒有「${what}」這個倒數，也看不出是哪一天`);
  const n = diffDays(today(), date), name = isDate(what) ? fmtDate(date) : `${what}（${fmtDate(date)}）`;
  return { message: n > 0 ? `離${name}還有 ${n} 天` : n ? `${name}已經過了 ${-n} 天` : `今天就是${name}`, data: { date, days: n } };
}

// ── 沒有模型時 ──
const ASK = /(還有|還剩|剩下|過了|已經)(幾天|多少天|多久)/;
// 「媽媽生日是什麼時候」：記過的才接，沒記過的交給日曆去找
const WHICH_DAY = /^(?:請問)?(.{1,12}?(?:生日|紀念日))(?:是|在|到底)*(?:什麼時候|哪一?天|幾月幾[號日]?|幾號|何時)[？?]?$/;
export function matchDays(text) {
  const which = WHICH_DAY.exec(text.trim())?.[1]; if (which && store.all('countdown').some((c) => titleOf(c).includes(which))) return { args: { what: which }, score: 0.93 };
  if (!ASK.test(text) || /提醒|新增|建立|加/.test(text)) return null;
  const what = text.replace(ASK, '').replace(/^(請問|現在)?(距離|離|到)?/, '').replace(/[？?。！!嗎呢啊]|(才)?(會)?到$/g, '').trim();
  if (!what || what.length > 24) return null;
  const known = nextOf(what) || parseWhen(what, { now: today() + 'T00:00:00', tz: 'Asia/Taipei' })?.date || store.all('countdown').some((c) => titleOf(c).includes(what)); return known ? { args: { what }, score: 0.92 } : null;
}
// 「媽媽生日是 9 月 15 日」：每年都過。已經記過、日子又不一樣，先問要不要改
function addBirthday(b) {
  const args = { title: b.title, mode: 'yearly', ...(b.lunar ? { lunar: { month: b.lunar.month, day: b.lunar.day } } : { date: b.date }), ...(b.remind.length && { remind: b.remind }) }, had = yearlyOf(b.title), now = dayText(args);
  if (!had || dayText(had) === now) return { args, score: 0.95 };
  return { args, score: 0.95, ask: [{ field: 'replace', type: 'pick', text: `「${b.title}」已經記成${dayText(had)}了，要改嗎？`, options: [{ label: `改成${now}`, value: true }, { label: '另外加一個', value: false }] }] };
}
export function matchAdd(text, ctx) {
  const born = parseBirthday(text, ctx); if (born) return addBirthday(born);
  const far = /^(?:請|幫我|麻煩)*倒數\s*(\d{1,4})\s*天(?:後)?(?:的|到|是)?[：:，,\s]*(.{0,40})$/.exec(text.trim());   // 倒數 100 天考試
  if (far && +far[1]) { const title = far[2].trim(), date = addDays(today(), +far[1]); return { args: { title: title || '重要的日子', date }, score: 0.93, ...(!title && { ask: [{ field: 'title', text: '這是什麼日子？', options: ['生日', '考試', '旅行', '截止日'].map((v) => ({ label: v, value: v })) }] }) }; }
  const m = /^(?:請|幫我|麻煩)*(?:加|新增|建立|設)?(?:一個|個)?倒數(?:日)?(?:到)?[：:，,\s]*(.*)$/.exec(text.trim()) || (/(加|新增|建立).{0,4}(紀念日|倒數)/.test(text) ? [0, text.replace(/^.*?(紀念日|倒數日?)[：:，,\s]*/, '')] : null); if (!m) return null;
  const rest = m[1].trim(), when = rest && parseWhen(rest, ctx), title = (when?.date ? rest.slice(0, when.span[0]) + rest.slice(when.span[1]) : rest).replace(/^(的|是|在|到)+|(還有幾天|的)$/g, '').trim();
  const fest = festivalName(title) || (when?.date && festivalName(rest.slice(...when.span)));
  if (fest) return { args: { title: title || fest, festival: fest }, score: 0.9 };
  if (when?.date) return { args: { title: title || '重要的日子', date: when.date }, score: 0.9, ...(!title && { ask: [{ field: 'title', text: '這是什麼日子？', options: ['生日', '考試', '旅行', '截止日'].map((v) => ({ label: v, value: v })) }] }) };
  return { args: { title }, score: 0.75, ask: [{ field: 'date', text: '是哪一天？', options: [] }] };
}
