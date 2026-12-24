// 自然語言引擎的出入口（離線規則，中文為主，也認英文與簡體）。介面說明見 DEV.md 第 4 節。
//
// parseSchedule(text, ctx)  一段話 → { items: Draft[], questions: [{ item, field, text, options }], rest }
//   「明天三點開會，記得跟老闆說會晚到」是兩件：開會，加一件待辦「跟老闆說會晚到」（帶 told: true，代表它是從前一件拆出來的交代）
// parseEdit(text, ctx)      「改到後天三點」→ { op, scope, target, changes, confidence }；不是修改回 null
// parseQuery(text, ctx)     「這週哪天有空」→ { type, range, filters, durationMin? }；不是在問行程回 null
// parseWhen(text, ctx)      只讀時間 → { date?, time?, end?, range?, recurrence?, fuzzy?, span }；沒有時間回 null
// applyAnswer(draft, field, value, ctx)  把一題的答案填進草稿；questionsFor(draft, ctx) 是還沒回答的題目
// applyEdit(item, edit, ctx)             把修改套到草稿、日程或待辦上，回同樣形狀的新物件
// skipsHolidays(text)       「國定假日不用」→ true
// parseBirthday(text, ctx)  「外婆農曆八月初三生日」→ { title, who, date, year, md, lunar, remind }；不是單純在說生日回 null
// chineseNumber(s)          '兩百五' → 250
//
// ctx = { now: ISO 字串（必填）, tz, prefs: { defaultDuration, morning, noon, afternoon, evening }, last? }
export { chineseNumber } from './number.mjs';
export { parseSchedule } from './schedule.mjs';
export { parseEdit } from './edit.mjs';
export { parseQuery, parseWhen } from './query.mjs';
export { applyAnswer, applyEdit, questionsFor } from './apply.mjs';
export { skipsHolidays } from './mods.mjs';
export { parseBirthday } from './birthday.mjs';
