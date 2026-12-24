// 圖上的字（公告、通知、講義、對話截圖）→ 裡面要做的事和約好的時間。
// 兩種讀法各有擅長：text/ 讀整篇文章，知道「時間」「地點」寫在不同行是同一件事；nl/ 讀一句話，名稱和日期抓得完整。兩邊都讀，同一件事留寫得清楚的那個。
import { fmtRelDay, fmtRange, dateOf, timeOf, hasTime } from '../../core/time.mjs';
import { unwrap } from './unwrap.mjs';

// 公告最後的「有問題請寄信到…」是聯絡方式，不是要做的事
const CONTACT = /^\s*(?:[如若]果?)?(?:您|你|大家)?有(?:任何|其他)?(?:問題|疑問|疑慮|问题|疑问)/;
// 通知的截圖每一則上面都有 App 的名字，留著會被當成日程的標題
const APPS =
  /^\s*(?:行事曆|日曆|訊息|提醒事項|郵件|信箱|備忘錄|時鐘|LINE|Messenger|Instagram|Gmail|WhatsApp|Telegram|Discord|Calendar|Messages|Reminders|Mail)\s*$/i;
// 一、（二）3. 這種編號，還有「請記得」「麻煩」，都不是事情的一部分
const MARK = /^\s*(?:[（(]?[一二三四五六七八九十]{1,3}[)）、.．]|[（(]?\d{1,2}(?:[)）、]|[.．](?!\d))|[-•‧·▪●○◦□☐✓✔*★◆■])\s*/;
const POLITE = /^(?:(?:還|也)?請(?:各位|大家|同學們?|家長們?|務必|記得|協助|準時|於|在)*|麻煩(?:各位|大家)?|敬請|務必|記得)(?=\S)/;
// 只有這幾個字的，不是一件事
const GREET = /(?:您好|你好|大家好|各位|親愛的)/;
const EMPTY = /^(?:公告|通知|說明|注意|事項|注意事項|時間|日期|地點|內容|備註|截止|截止日|期限|以前|之前|前)$/;
const hasWords = (s) => /[\p{L}\p{N}]/u.test(s);
const onlyAddress = (s) => /^[\w.@:/+-]+\.[a-z]{2,}\S*$/i.test(s.trim());
const key = (s) => String(s).replace(/[\s，。、：:]/g, '');
const dayOf = ({ kind, data: d }) => (kind === 'event' ? dateOf(d.startAt) : d.due || d.start || null);
const inside = (a, b) => a.includes(b) || b.includes(a);

/** 一行一行讀：有日期、名稱像樣的才算 */
function spoken(lines, { parseSchedule, fromDraft, ctx }) {
  return lines.flatMap((line, at) => {
    const s = line.replace(MARK, '').trim();
    if (!s || s.length > 120) return [];
    return parseSchedule(s, ctx)
      .items.filter((d) => d.confidence >= 0.6 && (d.due || d.date))
      .map((d) => fromDraft({ ...d, title: String(d.title || '').replace(POLITE, '').replace(/^起(?=\S)/, '').trim() }))
      .filter((x) => [...x.data.title].length > 1 && !EMPTY.test(x.data.title))
      .map((x) => ({ kind: x.kind, data: x.data, at }));
  });
}
const clockOf = ({ kind, data: d }) => (kind === 'event' ? hasTime(d.startAt) && timeOf(d.startAt) : d.dueTime) || '';
const sameTime = (a, b) => dayOf(a) === dayOf(b) && clockOf(a) === clockOf(b);
/** 同一件事兩邊都讀到：名稱補成完整的那個，沒有日期的補上日期。at 是 -1 的，名稱是從標題湊出來的 */
function merge(found, line) {
  const k = key(line.data.title),
    twin = found.find((x) => (x.at === line.at && dayOf(x) === dayOf(line)) || inside(key(x.data.title), k) || (x.at < 0 && sameTime(x, line)));
  if (!twin) return found.push(line);
  if (!dayOf(twin)) return Object.assign(twin, { ...line, data: { ...line.data, title: twin.data.title } });
  const mine = key(twin.data.title),
    fuller = twin.at === line.at && k.length > mine.length && k.length <= 24 && k.includes(mine);
  if (fuller || (twin.at < 0 && GREET.test(twin.data.title))) Object.assign(twin, { at: line.at, data: { ...twin.data, title: line.data.title } });
}
/** 「繳費」「報名」只有兩個字，看不出是哪一件：補上這張公告的標題 */
function nameWhole(title, heading) {
  if ([...title].length > 2 || !heading || heading.length > 20 || GREET.test(heading) || /[\d：:，,。]/.test(heading)) return title;
  const topic = heading.replace(/(?:通知|公告|提醒)單?$/, '').trim();
  return !topic || topic === title ? title : topic.includes(title) ? topic : `${title}（${topic}）`;
}

/** 文字裡的待辦與日程 → [{ kind, data, when }]，照原文的順序，可以直接 store.create(kind, data)。lines：readText 給的每一行，有位置才知道哪裡是折行 */
export async function findTodos(raw, lines) {
  if (!raw?.trim()) return [];
  const rows = unwrap(raw, lines)
      .split('\n')
      .filter((l) => !CONTACT.test(l) && !APPS.test(l))
      .map((l) => l.replace(/[請请][於于](?=\s*[\d今明後下本週周星禮])/g, '請在')),
    text = rows.join('\n'),
    heading = rows.find(hasWords)?.trim().slice(0, 40) || '';
  const [{ extractTasks, extractEvents }, { parseSchedule }, { nlContext }, { fromDraft }] = await Promise.all([
      import('../../text/index.mjs'),
      import('../../nl/index.mjs'),
      import('../../ai/rules.mjs'),
      import('../../core/agenda.mjs'),
    ]),
    ctx = nlContext(),
    lineOf = (title) => rows.findIndex((l) => key(l).includes(key(title)));
  const events = (await extractEvents(text, ctx))
      .map((d) => fromDraft(hasWords(d.title || '') ? d : { ...d, title: heading }))
      .filter((x) => x.data.title),
    tasks = extractTasks(text, ctx)
      .filter((t) => t.confidence >= 0.6 && t.title.length > 1 && !onlyAddress(t.title))
      .map((t) => ({
        kind: 'task',
        data: { title: t.title, due: t.due || null, dueTime: t.dueTime || null, priority: t.priority || 'normal' },
      })),
    found = [];
  for (const x of [...events, ...tasks])
    if (!found.some((y) => inside(key(y.data.title), key(x.data.title)) || (clockOf(x) && sameTime(x, y)))) found.push({ ...x, at: lineOf(x.data.title) });
  for (const x of spoken(rows, { parseSchedule, fromDraft, ctx })) merge(found, x);
  return found
    .sort((a, b) => a.at - b.at)
    .slice(0, 12)
    .map(({ at, ...x }) => ({ ...x, data: { ...x.data, title: nameWhole(x.data.title, heading) }, when: whenOf(x) }));
}
export const whenOf = ({ kind, data: d }) =>
  kind === 'event'
    ? `${fmtRelDay(dateOf(d.startAt))} ${d.allDay ? '整天' : fmtRange(d.startAt, d.endAt)}`
    : d.due
      ? `${fmtRelDay(d.due)}${d.dueTime ? ` ${d.dueTime} ` : ''}以前`
      : d.start
        ? fmtRelDay(d.start)
        : '';
