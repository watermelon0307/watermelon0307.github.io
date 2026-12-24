// 日程 ⇄ Obsidian 的 Markdown：一件一檔，收在「日程」資料夾，檔名是「日期＋名稱」。
//   eventFiles(events, { dir, tz, taken, nameOf }) → [{ id, path, text }]　同一件每次寫出來都一字不差，才看得出誰改過
//   isEventHead(屬性) → 這個檔是不是日程；readEvent({ title, data, body }, { tz }) → 日程的欄位（id 沒寫就是 null）；時間看不懂回 null，當成一般筆記
//   EVENT_FIELDS　兩邊都看得懂、可以在 Obsidian 改的欄位；其他的（提醒、自動化…）只留在芝芝
//   asWritten(日程) → 寫成檔案再讀回來會是什麼樣子：拿來和改過的檔案比，才不會把寫法不同當成改過
// 再讀回來靠最後一行的「編號」對得上，不會多一份。看不懂的屬性放在 vault.extra，寫出去時照樣放回去。
import { describe, toRRule, parseRRule } from '../cal/rule.mjs';
import { DEFAULT_TZ, isTz, isoToZoned, zonedToISO, toISO, toMs } from '../cal/tz.mjs';
import { toYaml } from './yaml.mjs';
import { fileTitle, uniquePath } from './vault-paths.mjs';

export const EVENT_DIR = '日程', EVENT_FIELDS = ['title', 'startAt', 'endAt', 'allDay', 'location', 'url', 'category', 'recurrence', 'exceptionDates', 'status', 'participants', 'tags', 'description', 'checklist'];
const STATUS = { scheduled: '還沒開始', started: '進行中', done: '完成', cancelled: '取消' }, CATEGORY = { study: '學習', work: '工作', life: '生活', create: '創作', fun: '娛樂', other: '其他' };
const KNOWN = new Set(['類型', '開始', '結束', '時區', '地點', '網址', '分類', '重複', '重複規則', '跳過的日期', '完成的日期', '狀態', '參加的人', 'tags', '相關', '編號']);
const LIST = '## 要準備的', isDay = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || ''), keyOf = (table, label) => Object.keys(table).find((k) => table[k] === String(label ?? '').trim()), wordsOf = (v) => (Array.isArray(v) ? v : v == null ? [] : String(v).split(/[、,，]/)).map((x) => String(x).trim()).filter(Boolean);

// ── 寫出去 ──
const wall = (iso, tz) => { if (isDay(iso)) return iso; const z = isoToZoned(iso, tz); return `${z.date}T${z.time}:00`; };
function headOf(e, tz, nameOf) {
  const doneOn = Object.entries(e.overrides || {}).filter(([, x]) => x?.status === 'done').map(([d]) => d).sort(), linked = [...new Set([...(e.linkedNotes || []), ...(e.links || []).map((l) => l.to)])].map(nameOf).filter(Boolean), zone = e.timezone || tz;
  return {
    類型: '日程', 開始: wall(e.startAt, zone), 結束: wall(e.endAt || e.startAt, zone), 時區: e.allDay ? undefined : zone, 地點: e.location || undefined, 網址: e.url || undefined, 分類: CATEGORY[e.category] || undefined,
    重複: e.recurrence ? describe(e.recurrence) : undefined, 重複規則: e.recurrence ? toRRule(e.recurrence, e) || undefined : undefined, 跳過的日期: e.exceptionDates?.length ? e.exceptionDates : undefined, 完成的日期: doneOn.length ? doneOn : undefined,
    狀態: e.recurrence && e.status !== 'cancelled' ? '持續中' : STATUS[e.status] || STATUS.scheduled, 參加的人: e.participants?.length ? e.participants.map((p) => p.name || p) : undefined, tags: e.tags?.length ? e.tags : undefined, 相關: linked.length ? linked.map((n) => `[[${n}]]`) : undefined, ...e.vault?.extra, 編號: e.id
  };
}
const bodyText = (e) => {
  const list = (e.checklist || []).filter((c) => c.title).map((c) => `- [${c.completed ? 'x' : ' '}] ${c.title}`); return [String(e.description || '').trim(), list.length && `${LIST}\n${list.join('\n')}`].filter(Boolean).join('\n\n');
};
const eventText = (e, tz, nameOf) => {
  const body = bodyText(e);
  return `---\n${toYaml(headOf(e, tz, nameOf))}\n---\n${body ? `\n${body}\n` : ''}`;
};
const nameFor = (e) => fileTitle(e.title, '未命名的日程');
export function eventFiles(events, { dir = EVENT_DIR, tz = DEFAULT_TZ, taken = new Set(), nameOf = () => null } = {}) {
  // 先排好順序：同一天同名的，加的數字才不會每次都不一樣
  return [...events].filter((e) => e.startAt).sort((a, b) => (a.startAt < b.startAt ? -1 : a.startAt > b.startAt ? 1 : a.id < b.id ? -1 : 1)).map((e) => ({ id: e.id, path: uniquePath(`${dir}/${wall(e.startAt, e.timezone || tz).slice(0, 10)} ${nameFor(e)}.md`, taken), text: eventText(e, tz, nameOf) }));
}

// ── 讀回來 ──
export const isEventHead = (d) => !!d && String(d['類型'] ?? '').trim() === '日程' && !!d['開始'];
/** 2026-12-24、2026-12-24T15:00、2026/12/24 15:00 → { date, time } */
function moment(v) { const m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2}))?/.exec(String(v ?? '').trim()); return m ? { date: `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`, time: m[4] ? `${m[4].padStart(2, '0')}:${m[5]}` : null } : null; }
function spanOf(d, tz) {
  const a = moment(d['開始']); if (!a) return null; const b = moment(d['結束']); if (!a.time) return { startAt: a.date, endAt: b && b.date >= a.date ? b.date : a.date, allDay: true };
  const startAt = zonedToISO(a.date, a.time, tz), end = b?.time ? zonedToISO(b.date, b.time, tz) : null; return { startAt, endAt: end && Date.parse(end) >= Date.parse(startAt) ? end : toISO(toMs(startAt, tz) + 3600000, tz), allDay: false };
}
function bodyOf(body) {
  const lines = String(body || '').replace(/\r\n?/g, '\n').split('\n'), at = lines.lastIndexOf(LIST), list = at < 0 ? [] : lines.slice(at + 1).filter((l) => l.trim()).map((l) => /^[-*] \[([ xX])\] (.+)$/.exec(l)); if (at < 0 || list.includes(null)) return { description: lines.join('\n').trim(), checklist: [] };
  return { description: lines.slice(0, at).join('\n').trim(), checklist: list.map((m) => ({ title: m[2].trim(), completed: m[1] !== ' ' })) };
}
export function readEvent({ title, data, body }, { tz = DEFAULT_TZ } = {}) {
  const zone = isTz(data['時區']) ? data['時區'] : tz, span = spanOf(data, zone); if (!span) return null; const id = String(data['編號'] ?? '').trim(), rule = data['重複規則'] ? parseRRule(data['重複規則'], { ...span, timezone: zone }).rule : null, extra = Object.fromEntries(Object.entries(data).filter(([k]) => !KNOWN.has(k)));
  return {
    id: /^event_[0-9A-Z]{26}$/.test(id) ? id : null, kind: 'event', title: title.replace(/^\d{4}-\d{2}-\d{2}[ _-]+/, '').trim() || '未命名的日程', ...span, timezone: zone, location: data['地點'] ? String(data['地點']) : null, url: data['網址'] ? String(data['網址']) : null, category: keyOf(CATEGORY, data['分類']) || 'other',
    recurrence: rule, exceptionDates: wordsOf(data['跳過的日期']).filter(isDay), status: keyOf(STATUS, data['狀態']) || 'scheduled', participants: wordsOf(data['參加的人']).map((name) => ({ name: name.replace(/^\[\[|\]\]$/g, '') })), tags: wordsOf(data.tags).map((t) => t.replace(/^#/, '')), ...bodyOf(body), ...(Object.keys(extra).length ? { vault: { extra } } : {})
  };
}
export const asWritten = (e, { tz = DEFAULT_TZ } = {}) => readEvent({ title: nameFor(e), data: headOf(e, tz, () => null), body: bodyText(e) }, { tz });
