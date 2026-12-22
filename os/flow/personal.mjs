// Device-only adapters. Return the selected fields, never a complete profile,
// an Academy lesson, writing exercise, quiz answer, wallet or other role data.
import { check } from './graph.mjs'
import { calendarRange } from './calendar-access.mjs'

export const languages = {
  ja: '日文',
  ko: '韓文',
  en: '英文',
  zh: '國文',
  fr: '法文',
  de: '德文',
  es: '西班牙文',
  it: '義大利文',
  pt: '葡萄牙文',
  ru: '俄文',
  th: '泰文',
  vi: '越南文',
  id: '印尼語',
  yue: '廣東話',
}
const count = (n) => (Number.isSafeInteger(n) && n > 0 ? n : 0)
const object = (value) => (value && typeof value === 'object' && !Array.isArray(value) ? value : {})
export function studyProgress(language, storage = localStorage, now = new Date()) {
  check(Object.hasOwn(languages, language), '請選擇語言')
  const raw = storage.getItem('warmth.academy.v1')
  check(raw && raw.length <= 8388608, '找不到可用的語伴學院進度')
  const p = JSON.parse(raw)?.L?.[language]
  check(p && typeof p === 'object' && !Array.isArray(p), '此語言尚無本機進度')
  const words = Object.values(object(p.v)),
    answers = Object.values(object(p.q))
  const activity = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(now)
    d.setDate(d.getDate() - 6 + i)
    const day = [d.getFullYear(), d.getMonth() + 1, d.getDate()].join('-')
    return { day, activities: count(p.days?.[day]) }
  })
  const attempts = answers.reduce((a, b) => a + count(b?.n), 0)
  const correct = answers.reduce((a, b) => a + Math.min(count(b?.ok), count(b?.n)), 0)
  return {
    source: '語伴學院',
    language,
    words: words.length,
    mastered: words.filter((w) => count(w?.b) >= 2).length,
    due: words.filter((w) => Number.isFinite(w?.due) && w.due <= now.getTime()).length,
    mistakes: Object.keys(object(p.mis)).length,
    attempts,
    correct,
    activity,
  }
}
export function readTheme(storage = localStorage) {
  const selection = storage.getItem('warmth.ui.tone')
  const tone = /^(mist|night|deep|graphite|violet|sakura|amber|mint|ocean|aero|lagoon|auto)$/.test(selection)
    ? selection
    : 'mist'
  return { source: 'WARMTH OS', tone }
}
export function vocabulary(rows, limit) {
  check(
    Array.isArray(rows) && Number.isSafeInteger(limit) && limit >= 1 && limit <= 100,
    '單字筆數需為 1–100',
  )
  const entries = []
  for (const v of rows) {
    if (!v || v.characterId || typeof v.word !== 'string' || typeof v.meaning !== 'string') continue
    entries.push({ word: v.word.slice(0, 100), meaning: v.meaning.slice(0, 200) })
    if (entries.length === limit) break
  }
  return entries
}
export function agenda(plans, character, days, date = new Date()) {
  check(Array.isArray(plans) && Number.isInteger(days) && days >= 1 && days <= 14, '搜尋範圍需為 1–14 天')
  const events = []
  for (let i = 0; i < days; i++) {
    const d = new Date(date)
    d.setDate(d.getDate() + i)
    const weekday = d.getDay()
    const day = [d.getFullYear(), d.getMonth() + 1, d.getDate()]
      .map((v) => String(v).padStart(2, '0'))
      .join('-')
    for (const p of plans) {
      if (
        !p?.active ||
        !character ||
        p.characterId !== character ||
        typeof p.title !== 'string' ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(p.time) ||
        p.doneDates?.includes?.(day)
      )
        continue
      if (
        p.repeat === 'daily' ||
        (p.repeat === 'once' && p.date === day) ||
        (p.repeat === 'weekly' && p.weekday === weekday) ||
        (p.repeat === 'weekdays' && weekday > 0 && weekday < 6)
      ) {
        check(events.length < 200, '超過 200 筆，請縮短搜尋範圍')
        events.push({ date: day, time: p.time, title: p.title.slice(0, 80) })
      }
    }
  }
  return events.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))
}
export const personal = new Set(['academy', 'vocabulary', 'theme', 'plans', 'calendar'])
export function scopePolicy(type, cfg, graph) {
  if (type === 'plans') {
    check(graph.character, '請先在工作流設定指定行程角色')
    check(Number.isInteger(cfg.days) && cfg.days >= 1 && cfg.days <= 14, '行程限 1–14 天')
    return '只讀取已選角色的有效行程，含標題、日期與時間'
  }
  check(!graph.character, '帳號層級資料僅供「本人」工作流使用')
  if (type === 'academy') {
    check(Object.hasOwn(languages, cfg.language), '請選擇一種語言')
    return '讀取語伴學院的' + languages[cfg.language] + '進度與近七日活動次數，不讀取教材或對話'
  }
  if (type === 'vocabulary') {
    check(Number.isSafeInteger(cfg.limit) && cfg.limit >= 1 && cfg.limit <= 100, '單字筆數需為 1–100')
    return '讀取個人單字本最近 ' + cfg.limit + ' 筆單字與解釋'
  }
  if (type === 'calendar') {
    calendarRange(cfg)
    return '只把這次勾選的標題和時間寫入工作流與本機執行紀錄。不附備註、提醒或角色私人日程。'
  }
  check(type === 'theme', '不支援的資料來源')
  return '讀取 WARMTH OS 目前的系統配色名稱'
}
