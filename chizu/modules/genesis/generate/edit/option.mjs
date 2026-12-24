// 選項：多一個、拿掉、改名。「把狀態多一個選項叫棄追」「拿掉擱置」「把想看改成待看」
import { list } from '../../../../genesis/spec.mjs';
import { guessField, same } from '../words.mjs';
import { quote, bare, esc, CUT, fieldIn, choosable, optionOf, nounsOf, find } from './spot.mjs';
import { ownTables } from '../pages.mjs';

const PUT = '(?:多|加|新增|增加|添加|補|放)(?:加|了|出|上|入|個)?', ONE = '(?:一|兩|幾|三)?(?:個|種|項)?(?:新的?)?';
const AFTER = new RegExp(`^(?:這一?欄|這個欄位|欄位)?的?(?:選項|選單|選擇)?(?:裡面?|裡頭|中|上|那邊)?的?((?:也|再|還|可以|可|要|能|想|應該)*)(?:${PUT}|有|能?選得?到?)${ONE}(?:選項|選擇)?(?:叫做?|名叫|是|為|：|:)?\\s*(.+)$`), BEFORE = /^(?:把|將|在|幫|給|讓|的|我的|這個)*$/;
const ok = (n) => [...n].length <= 10 && !/^到|第一|最前|最後|前面|後面|問題|錯|怪|不對|欄位|圖$|頁$|提醒|按鈕|可以|平均|顏色/.test(n);
const add = (t, f, names, sure = true) => { const had = names.filter((n) => f.options.some((o) => same(o.name, n))), fresh = names.filter((n) => !had.includes(n)); if (!fresh.length) return [{ have: `${quote(f.name)}已經有${had.map(quote).join('')}了` }]; return [{ icon: 'list-plus', title: `${quote(f.name)}多一個選項${fresh.map(quote).join('')}`, sub: '選的時候就看得到，已經記的不動', ops: [{ op: 'option', table: t.id, field: f.id, add: fresh }], sure }]; };

function adding(s, spec) {
  if (CUT.test(s) || /改成|改為|改名|欄位|提醒|通知|按鈕|圖表|[餅條線]圖/.test(s)) return null; const hit = fieldIn(spec, s, choosable); if (!hit) return null;
  const { t, f, at, name } = hit, before = bare(s.slice(0, at)).replace(new RegExp(`${esc(t.name)}(?:的|裡的?)?`), ''), after = s.slice(at + name.length).replace(/^[」』]/, '');
  if (BEFORE.test(before)) { const m = after.match(AFTER), names = m && nounsOf(m[2]).filter(ok); if (names?.length) return add(t, f, names, !(/^有/.test(after) && !m[1])); }
  const front = new RegExp(`^(?:在)?(?:再|也)?${PUT}${ONE}$`), told = after.match(/^(?:的?選項)?(?:叫做?|名叫|是|為|：|:|「|『)\s*(.+)$/); if (front.test(before) && told) { const names = nounsOf(told[1]).filter(ok); if (names.length) return add(t, f, names); }
  // 「新增「棄追」狀態」「加棄追這個狀態」
  const mid = before.match(new RegExp(`^(?:在)?(?:再|也)?${PUT}${ONE}(叫做?)?(.+?)(的|這個|這種|這一個)?$`)); if (!mid || !/^(?:的?選項)?$/.test(after)) return null; const names = nounsOf(mid[2]).filter(ok); if (!names.length) return null;
  const clear = !!(mid[1] || (mid[3] && mid[3] !== '的') || /[「『]/.test(s)); return clear || !guessField(names[0] + f.name, { strict: true }) || guessField(names[0] + f.name)?.type !== 'number' ? add(t, f, names, clear) : null;
}
function cutting(s, spec) {
  if (!CUT.test(s) || /頁|欄/.test(s)) return null; let best = null;
  for (const t of ownTables(spec)) for (const f of t.fields) if (choosable(f)) for (const o of f.options) if (s.includes(o.name) && (!best || o.name.length > best.o.name.length)) best = { t, f, o }; if (!best) return null; const { t, f, o } = best;
  const rest = bare(s).replace(CUT, '').replace(o.name, '').replace(f.name, '').replace(t.name, '').replace(/把|將|的|了|掉|裡面?|這一?個|選項|選擇|狀態|有|再|出現|就好|個|一/g, '').trim(); if (rest) return null;
  const other = find(spec, o.name); if (other && other.kind !== 'option' && !s.includes(f.name) && !/選項|選擇/.test(s)) return null; if (f.options.length < 2) return null;
  return [{ icon: 'list-minus', title: `${quote(f.name)}拿掉選項${quote(o.name)}`, sub: '選著它的會變成沒選，加回來就看得到', risky: true, ops: [{ op: 'option', table: t.id, field: f.id, remove: o.name }] }];
}
function renaming(s, spec) {
  const m = s.match(/^(?:把|將)?(.+?)(?:改名(?:為|成|叫)?|改叫做?|改成|改為|換成|叫做|改作)(?:叫)?(.+)$/); if (!m || /頁/.test(m[1])) return null;
  const f0 = fieldIn(spec, m[1], choosable), left = bare(f0 && f0.name !== bare(m[1]) ? m[1].replace(f0.name, '') : m[1]).replace(/^(?:裡面?|中)?的?/, '').replace(/這?個?(?:的)?(?:選項|狀態)$/, '').trim(), hit = optionOf(spec, left, f0 && f0.name !== bare(m[1]) ? f0.f.id : undefined), to = bare(m[2]).replace(/(?:了|吧|喔|啦)$/, ''); if (!hit || !to || [...to].length > 10) return null; const x = find(spec, left); if (x && !['option', 'page'].includes(x.kind)) return null; if (x?.kind === 'page' && same(x.name, left)) return null;
  if (list(hit.field.options).some((o) => same(o.name, to))) return [{ have: `${quote(hit.field.name)}已經有${quote(to)}了` }];
  return [{ icon: 'pencil', title: `選項${quote(hit.name)}改成${quote(to)}`, sub: `在${quote(hit.field.name)}，選著它的一起換過去`, ops: [{ op: 'option', table: hit.table.id, field: hit.field.id, rename: { from: hit.name, to } }] }];
}
/** 「加一個下拉選單欄位叫分級，選項有 A、B」：後半句接著剛加的那一欄 */
function follow(s, spec, { last } = {}) {
  const m = last && s.match(/^(?:裡面?)?(?:的)?(?:選項|選擇|可以選|能選|分成|有)(?:有|是|為|放|：|:|包括|包含)?\s*(.+)$/), t = m && spec.tables.find((x) => x.id === last.table), f = t?.fields?.find((x) => x.id === last.field.id); if (!f || !choosable(f)) return null;
  const names = nounsOf(m[1]).filter(ok); return names.length ? add(t, f, names) : null;
}
export default [follow, adding, cutting, renaming];
