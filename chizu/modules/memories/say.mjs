import { dateIn } from '../keepsake/say.mjs';

export function addMemory(text) {
  const t = text.trim(); let m = /^(?:請|幫我|把)*(?:記下(?:一段)?(?:回憶|人生大事)|新增(?:一段)?回憶|存成回憶|寫一段回憶)[：:，,\s]*(.{2,200})$/s.exec(t) || /^(?:請|幫我|把)*(.{2,120}?)(?:存成|記成|放進|加到|放到)(?:我的)?(?:回憶館?|人生地圖)(?:裡|上)?$/s.exec(t); if (!m || /照片|膠囊/.test(m[1])) return null; const body = m[1].replace(/^(?:這件事|這個)$/, '').trim(); if (!body) return null; const date = dateIn(body); return { args: { title: body.split(/[，。,\n]/)[0].slice(0, 60), ...(body.length > 24 && { note: body }), ...(date && { date }), ...(/人生地圖|人生大事/.test(t) && { life: true }) }, score: 0.92 };
}
export function capsule(text) {
  const t = text.trim(); if (!/時光膠囊|時間膠囊/.test(t)) return null; const m = /[：:]\s*([\s\S]{2,})$/.exec(t), n = /(\d+|[一兩二三四五六七八九十]+)\s*(年|個月|天)後/.exec(t), at = dateIn(t); if (!m) return null; const num = n && (/^\d+$/.test(n[1]) ? +n[1] : { 一: 1, 兩: 2, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 }[n[1]]); let when = at; if (num) { const d = new Date(); if (n[2] === '年') d.setFullYear(d.getFullYear() + num); else if (n[2] === '個月') d.setMonth(d.getMonth() + num); else d.setDate(d.getDate() + num); when = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  return { args: { text: m[1].trim(), ...(when && { open_date: when }) }, score: 0.96, ...(!when && { ask: [{ field: 'open_date', text: '哪天可以打開？' }] }) };
}
export function lookBack(text) { const t = text.trim(); if (t.length > 40) return null; if (/^(?:去年|前年|往年|那年)的?今天(?:在做什麼|的回憶|呢|？|\?|做了什麼|$)/.test(t)) return { args: { text: t }, score: 0.92 }; const m = /^(?:翻|看|回顧|回想)(?:一下|看)?(.{1,24}?)(?:的)?(?:回憶|回憶錄)$/.exec(t) || /^(?:回憶一下|回顧一下)(.{1,24})$/.exec(t); return m ? { args: { text: m[1].trim() }, score: 0.9 } : null; }
