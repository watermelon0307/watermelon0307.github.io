// 自己匯出的檔案會多帶一行 X-CHIZU-DATA，放標準格式寫不下的欄位（清單、顏色、連結、農曆規則…），再匯入時資料才不會少。
// 檔案也可能是別人給的，所以只收認得的欄位、型別要對；id 一律不收，免得蓋掉現有的資料。
import { normalizeRule } from './rule.mjs';
import { unescapeText } from './ics-text.mjs';

const isMap = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v) => v === null || typeof v === 'string', flag = (v) => typeof v === 'boolean', number = (v) => v === null || Number.isFinite(v), map = (v) => v === null || isMap(v);
const texts = (v) => Array.isArray(v) && v.every((x) => typeof x === 'string'), maps = (v) => Array.isArray(v) && v.every(isMap), rule = (v) => v === null || normalizeRule(v) !== null;
const loose = (v) => Array.isArray(v) && v.every((x) => typeof x === 'string' || isMap(x));

// 標準屬性已經寫得出來的欄位；檔案在別的行事曆改過以後，這些要以改過的為準
const STANDARD = {
  title: text, description: text, startAt: text, endAt: text, timezone: text, allDay: flag, recurrence: rule, exceptionDates: texts, overrides: map, extraDates: texts, location: text, url: text, status: text, flexibility: text, busy: text,
  priority: text, category: text, tags: texts, participants: loose, reminders: maps, note: text, attachments: loose, createdAt: text, updatedAt: text, start: text, due: text, dueTime: text, repeat: rule, doneAt: text
};
const OWN = {
  followUp: map, checklist: maps, links: maps, linkedNotes: loose, linkedTasks: loose, linkedProjects: loose, props: map, icon: text, color: text, cover: text, pinned: flag, locked: flag, calendarId: text, spaceId: text, folderId: text, constraints: map, dependsOn: loose, startedAt: text,
  visibility: (v) => ['private', 'people', 'shared'].includes(v), travelMinutes: number, flows: maps,
  important: flag, urgent: flag, matrix: map, estimate: number, estimateMinutes: number, spentMinutes: number, plannedAt: text, firstStep: text, blockedBy: loose, projectId: text, parentId: text, columnId: text, order: number, energy: text, assignee: (v) => text(v) || isMap(v), doneLog: maps
};

/** 兩份資料內容一樣嗎；沒有這個欄位（undefined）和不寫一樣。 */
export function same(a, b) {
  if (a === b) return true;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (!isMap(a) || !isMap(b)) return false;
  return [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => same(a[k], b[k]));
}

// 標準欄位的指紋：再匯入時對得上，表示中間沒有被別的行事曆改過
function fingerprint(item) {
  let h = 0x811c9dc5;
  for (const ch of JSON.stringify(Object.keys(STANDARD).sort().map((k) => (k === 'createdAt' || k === 'updatedAt' ? 0 : item[k] ?? 0)))) h = Math.imul(h ^ ch.codePointAt(0), 0x01000193) >>> 0;
  return h.toString(36);
}

// 原本沒有這些欄位時等於空的；讀回來卻有東西（農曆改成逐次列出的日期）就要記下「其實是空的」
const EMPTY = { exceptionDates: [], overrides: {}, extraDates: [], reminders: [], participants: [], tags: [], attachments: [] };

// 沒填（null、空字串）不用特別記；沒存時區的日程，檔案裡已經寫明是哪個時區，記成「沒有」反而會在別的時區走樣
const BLANK = new Set(['timezone', 'location', 'url', 'description', 'note', 'category', 'recurrence', 'repeat', 'due', 'dueTime', 'start', 'doneAt', 'endAt']), blank = (v) => v === null || v === undefined || v === '';
const sameField = (k, a, b) => same(a, b) || (BLANK.has(k) && blank(a) && (k === 'timezone' || blank(b)));

/** 匯出前先照匯入的方式讀一遍（back），原本有、讀回來卻不一樣的欄位就是要另外帶著的。全部都寫得下時回 null。 */
export function extrasFor(item, back) {
  const value = (k) => item[k] ?? (back[k] === undefined ? undefined : EMPTY[k]) ?? item[k];
  const data = Object.fromEntries(Object.entries({ ...STANDARD, ...OWN }).filter(([k, ok]) => value(k) !== undefined && ok(value(k)) && !sameField(k, value(k), back[k])).map(([k]) => [k, value(k)]));
  return Object.keys(data).length ? { sum: fingerprint(back), json: JSON.stringify(data) } : null;
}

/** 把 X-CHIZU-DATA 併回讀出來的日程或待辦。 */
export function mergeExtras(item, prop) {
  let data = null;
  try { data = prop && JSON.parse(unescapeText(prop.value)); } catch { /* 檔案被截斷：標準欄位還在，照樣能用 */ }
  if (!isMap(data)) return item;
  const rules = prop.params['X-SUM'] === fingerprint(item) ? { ...STANDARD, ...OWN } : OWN;
  for (const [k, ok] of Object.entries(rules)) if (Object.hasOwn(data, k) && ok(data[k])) item[k] = data[k];
  return item;
}
