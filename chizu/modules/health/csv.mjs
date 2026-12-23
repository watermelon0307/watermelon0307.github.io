// 匯入 CSV：猜哪一欄是日期、哪一欄是數字，使用者可以改。民國年、斜線、月日年都認。
import { csvToJson } from '../../calc/data.mjs';
import { atISO, today } from '../../core/time.mjs';
import { MEASURES, TYPES, read } from './measures.mjs';

const HINT = { weight: /體重|weight|公斤|\bkg\b/i, temp: /體溫|temp|°c/i, bp: /血壓|收縮|systolic|\bsys\b|blood.?pressure/i, pulse: /心率|心跳|脈搏|pulse|heart|bpm/i, steps: /步|step/i, mood: /心情|mood/i, sport: /運動|workout|exercise|duration/i, water: /喝水|飲水|水量|water|\bml\b/i }, DIA = /舒張|diastolic|\bdia\b/i, two = (n) => String(n).padStart(2, '0');
export function parseDay(v) {
  const s = String(v ?? '').trim(); let m, y, mo, d; if ((m = /^(\d{2,4})\s*[-/.年]\s*(\d{1,2})\s*[-/.月]\s*(\d{1,2})(?!\d)/.exec(s))) { [y, mo, d] = [+m[1], +m[2], +m[3]]; if (y <= 60) y += 2000; else if (y < 200) y += 1911; } else if ((m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/.exec(s))) [mo, d, y] = [+m[1], +m[2], +m[3]]; else if ((m = /^(\d{4})(\d{2})(\d{2})(?!\d)/.exec(s))) [y, mo, d] = [+m[1], +m[2], +m[3]]; else return null;
  const t = new Date(y, mo - 1, d); if (y < 1900 || t.getMonth() !== mo - 1 || t.getDate() !== d) return null; const h = /(上午|下午|am|pm)?\s*(\d{1,2}):(\d{2})(?::\d{2})?\s*(am|pm)?/i.exec(s.slice(m[0].length)), half = (h?.[1] || h?.[4] || '').toLowerCase(); let hh = h ? +h[2] : null; if (h && /下午|pm/.test(half) && hh < 12) hh += 12; if (h && /上午|am/.test(half) && hh === 12) hh = 0; return { date: `${y}-${two(mo)}-${two(d)}`, time: h && hh < 24 ? `${two(hh)}:${h[3]}` : null };
}
export const number = (v) => { const m = /-?\d[\d,]*(?:\.\d+)?/.exec(String(v ?? '').replace(/[，\s]/g, '')); return m ? +m[0].replace(/,/g, '') : NaN; };
export async function openCSV(file) {
  if (file.size > 60 * 1048576) throw new Error('這份 CSV 超過 60 MB，先分成幾份再匯入'); const rows = csvToJson(new Uint8Array(await file.arrayBuffer()), { header: false, typed: false }).filter((r) => r.some((c) => String(c ?? '').trim())); if (rows.length < 2) throw new Error('這份檔案沒有紀錄，至少要有一列標題和一列內容');
  const head = rows[0].map((c, i) => String(c ?? '').trim() || `第 ${i + 1} 欄`), body = rows.slice(1), some = body.slice(0, 40), rate = (i, f) => some.filter((r) => f(r[i])).length / some.length, cols = head.map((_, i) => i), date = cols.find((i) => rate(i, (v) => parseDay(v)) > 0.6) ?? -1, nums = cols.filter((i) => i !== date && rate(i, (v) => Number.isFinite(number(v)) && !parseDay(v)) > 0.5);
  if (date < 0) throw new Error('找不到日期那一欄。日期要寫成 2026/12/23 或 2026-12-23 這樣。'); if (!nums.length) throw new Error('找不到數字那一欄，看一下檔案內容對不對'); const text = head.join(' ') + ' ' + file.name, type = Object.keys(HINT).find((t) => nums.some((i) => HINT[t].test(head[i]))) || Object.keys(HINT).find((t) => HINT[t].test(text)) || 'weight', value = nums.find((i) => HINT[type]?.test(head[i])) ?? nums[0], value2 = nums.find((i) => DIA.test(head[i])) ?? nums.find((i) => i !== value) ?? -1;
  return { head, body, nums, map: { type, date, value, value2 } };
}
export function csvPlan({ head, body }, { type, date, value, value2 }, name = 'CSV') {
  const list = [], bad = [], m = MEASURES[type]; body.forEach((r, i) => { const d = parseDay(r[date]); try { if (!d) throw new Error('日期看不懂'); if (d.date > today()) throw new Error('日期在未來'); const pair = /(\d{2,3})\s*\/\s*(\d{2,3})/.exec(r[value] ?? ''), a = type === 'bp' && pair ? +pair[1] : number(r[value]), b = type === 'bp' ? (pair ? +pair[2] : number(r[value2])) : undefined; if (type === 'water') { if (!(a >= 10 && a <= 10000)) throw new Error('水量要在 10 到 10,000 ml 之間'); list.push({ type, date: d.date, at: atISO(d.date, d.time || '12:00'), value: Math.round(a) }); } else list.push({ type, date: d.date, at: m.daily ? null : atISO(d.date, d.time || '12:00'), note: '', ...read(type, a, b) }); } catch (e) { bad.push(`第 ${i + 2} 列：${e.message}`); } });
  return { source: 'csv', title: name, bad, head, groups: list.length ? [{ id: type, label: m?.name || '喝水', icon: m?.icon || 'glass-water', unit: '筆', list: list.sort((x, y) => (x.date < y.date ? -1 : 1)) }] : [] };
}
export const CSV_TYPES = ['water', ...TYPES];
