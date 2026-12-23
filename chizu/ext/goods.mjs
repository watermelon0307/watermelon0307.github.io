// 外掛帶來的內容：主題、技能、流程、模板、日曆，裝好就放進各自的地方，用起來和自己做的一樣。
// 停用時先藏起來，移除時收回；使用者改過的那幾份是他的了，留著不動。
import { store } from '../core/store.mjs';
import { settings } from '../core/settings.mjs';
import { today, addDays } from '../core/time.mjs';

const Q = { undo: false, source: 'plugin', keepTime: true }, tag = (r) => 'ext:' + r.extId, KINDS = ['skill', 'flowtpl', 'template'];
const madeBy = (r) => KINDS.flatMap((k) => store.all(k).filter((o) => o.from === tag(r))), 
  // 有沒有被使用者改過：比內容，不比時間（時間只記到秒）
  sumOf = (o) => { let h = 5381; for (const c of JSON.stringify([o.title, o.desc, o.body, o.flow, o.vars])) h = ((h * 33) ^ c.codePointAt(0)) >>> 0; return h.toString(36); }, touched = (o) => !!o.extSum && o.extSum !== sumOf(o);
const themeId = (r, p) => `x-${r.extId}-${p.id}`;

const READ = {
  async skills(p) { const { parseSkill } = await import('../ai/skills.mjs'), s = p.text ? parseSkill(p.text, p.name) : { title: p.title || p.name, desc: p.desc, body: String(p.body || ''), files: [] }; return ['skill', { title: s.title, desc: s.desc, body: s.body, files: s.files || [], on: true, who: null }]; },
  async flows(p) { const { fromJSON, toJSON } = await import('../flow/index.mjs'), { flow } = fromJSON(p.data || p.flow || p); return ['flowtpl', { title: p.title || p.name || flow.title, desc: p.desc || flow.desc || '', icon: p.icon || flow.icon || '', tags: flow.tags || [], flow: toJSON(flow) }]; },
  async templates(p) { const { fromOutside } = await import('../modules/templates/format.mjs'); return ['template', await fromOutside({ title: p.name, desc: p.desc, icon: p.icon, ...(p.data || p) })]; }
};
/** 把該有的都放好；已經有而且使用者沒改過的換成新版 */
export async function put(r) {
  const old = madeBy(r), keep = new Set();
  for (const [key, read] of Object.entries(READ)) for (const p of r.manifest[key] || []) {
    let kind, data; try { [kind, data] = await read(p); } catch (e) { console.warn(`外掛「${r.title}」的 ${key}/${p.id} 放不進去`, e); continue; }
    const have = old.find((o) => o.kind === kind && o.extPart === p.id), show = kind === 'skill' ? { on: true } : { archived: false }; if (have) keep.add(have.id); if (!have) store.create(kind, { ...data, from: tag(r), extPart: p.id, extSum: sumOf(data) }, Q); else store.update(have.id, touched(have) ? show : { ...data, ...show, extSum: sumOf(data) }, Q);
  }
  for (const o of old) if (!keep.has(o.id) && !touched(o)) store.remove(o.id, Q);
  if (r.manifest.themes) { const [{ readPack, saveTheme }, { mend }] = await Promise.all([import('../modules/themes/tools.mjs'), import('../modules/themes/check.mjs')]), ids = new Set();   // 顏色先補到看得清楚再收進來
    for (const p of r.manifest.themes) { const t = readPack({ chizu: 'look', theme: { name: p.name, desc: p.desc, ...(p.data || {}), k: p.k || p.data?.k, vars: p.vars || p.data?.vars } }).theme; if (t) { ids.add(themeId(r, p)); saveTheme({ ...mend({ ...t, id: themeId(r, p) }), from: tag(r) }, { use: false }); } } await dropThemes((t) => t.from === tag(r) && !ids.has(t.id)); }
  if (r.manifest.calendars) { for (const p of r.manifest.calendars) { const id = calId(r, p); if (store.peek(id)) store.update(id, { deletedAt: null, hidden: false, title: p.name }, Q); else store.create('calendar', { id, title: p.name, color: /^#[0-9a-f]{6}$/i.test(p.color) ? p.color : '#C9A227', readonly: true, hidden: false, from: tag(r) }, Q); } refresh(r).catch((e) => console.warn('外掛的日曆沒有更新', e)); }
}
async function dropThemes(which) { const gone = (settings.peek('theme.mine') || []).filter(which); if (!gone.length) return; const { dropTheme } = await import('../core/theme.mjs'); settings.set('theme.mine', (l = []) => l.filter((t) => !which(t))); for (const t of gone) { dropTheme(t.id); if (settings.peek('theme.night') === t.id) settings.set('theme.night', undefined); } }
/** 停用：東西先藏起來 */
export function hide(r) { for (const o of madeBy(r)) store.update(o.id, o.kind === 'skill' ? { on: false } : { archived: true }, Q); for (const c of store.all('calendar').filter((x) => x.from === tag(r))) store.update(c.id, { hidden: true }, Q); if (r.manifest.themes) dropThemes((t) => t.from === tag(r)); leaveLanguage(r); }
/** 移除：沒改過的收回，改過的留下 */
export function drop(r) {
  const mine = madeBy(r); store.remove(mine.filter((o) => !touched(o)).map((o) => o.id), Q); for (const o of mine.filter(touched)) store.update(o.id, { from: null, extSum: null, ...(o.kind === 'skill' ? {} : { archived: false }) }, Q);
  const cals = store.all('calendar').filter((x) => x.from === tag(r)).map((c) => c.id); if (cals.length) store.remove([...store.all('event').filter((e) => cals.includes(e.calendarId)).map((e) => e.id), ...cals], Q); if (r.manifest.themes) dropThemes((t) => t.from === tag(r)); leaveLanguage(r);
}
export const keptBy = (r) => madeBy(r).filter(touched).length;                       // 移除時會留下幾份（給確認視窗說）
const leaveLanguage = (r) => { if (String(settings.peek('lang.pack') || '').startsWith(r.extId + '/')) settings.set('lang.pack', undefined); };

// ---------- 日曆 ----------
const calId = (r, p) => `calendar_x_${r.extId}_${p.id}`, REFRESH = 7 * 86400000, BACK = 45, AHEAD = 400;
export const calendarOf = (r, p) => store.get(calId(r, p));
/** 向外掛要這一段時間的項目，和現在的比對後補上、拿掉。每七天做一次 */
export async function refresh(r, { force = true } = {}) {
  if (!force && Date.now() - (r.calAt || 0) < REFRESH) return; const { runExt } = await import('./run.mjs'), { isDate } = await import('../core/time.mjs'), from = addDays(today(), -BACK), to = addDays(today(), AHEAD), s = await runExt(r.extId);
  for (const p of r.manifest.calendars) {
    const cid = calId(r, p), list = (await s.call('calendar', p.id, [{ from, to }])) || [], want = new Map(); if (!store.peek(cid)) continue;
    for (const x of (Array.isArray(list) ? list : []).slice(0, 800)) { if (!isDate(String(x?.date)) || !x.title) continue; const end = isDate(String(x.end)) && x.end >= x.date ? x.end : x.date; want.set(`${x.date}|${String(x.title).slice(0, 80)}`, { title: String(x.title).slice(0, 80), startAt: x.date, endAt: end, description: String(x.note || '').slice(0, 1000), icon: /^[a-z][a-z0-9-]{0,40}$/.test(x.icon || '') ? x.icon : null }); }
    const have = new Map(store.all('event', { veiled: true }).filter((e) => e.calendarId === cid).map((e) => [`${e.startAt}|${e.title}`, e]));
    store.tx(`更新「${p.name}」`, () => { for (const [k, e] of have) if (!want.has(k)) store.update(e.id, { deletedAt: new Date().toISOString() }, Q); for (const [k, x] of want) if (!have.has(k)) store.create('event', { ...x, allDay: true, busy: 'free', category: 'other', calendarId: cid, reminders: [], readonly: true, source: tag(r) }, Q); }, Q);
  }
  store.update(r.id, { calAt: Date.now() }, { undo: false, keepTime: true });
}
