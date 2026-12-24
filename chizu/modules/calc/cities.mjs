// 世界時區：城市清單、用名字找城市、兩地時間互換。純函式，畫面與工具共用。
import { diffDays } from '../../core/time.mjs';
import { zonedToISO, isoToZoned } from '../../cal/tz.mjs';
import { has } from '../../core/find.mjs';

export const CITIES = [
  ['Asia/Taipei', '台北', '台灣'], ['Asia/Tokyo', '東京', '日本'], ['Asia/Seoul', '首爾', '韓國'], ['Asia/Shanghai', '上海', '北京 深圳 中國'], ['Asia/Hong_Kong', '香港', '澳門'], ['Asia/Singapore', '新加坡', ''], ['Asia/Kuala_Lumpur', '吉隆坡', '馬來西亞'], ['Asia/Bangkok', '曼谷', '泰國'], ['Asia/Ho_Chi_Minh', '胡志明市', '河內 越南'], ['Asia/Manila', '馬尼拉', '菲律賓'], ['Asia/Jakarta', '雅加達', '印尼'], ['Asia/Kolkata', '孟買', '新德里 印度'], ['Asia/Dubai', '杜拜', '阿聯'], ['Asia/Jerusalem', '耶路撒冷', '以色列'], ['Europe/Istanbul', '伊斯坦堡', '土耳其'], ['Europe/Moscow', '莫斯科', '俄羅斯'],
  ['Europe/London', '倫敦', '英國'], ['Europe/Paris', '巴黎', '法國'], ['Europe/Berlin', '柏林', '慕尼黑 德國'], ['Europe/Madrid', '馬德里', '巴塞隆納 西班牙'], ['Europe/Rome', '羅馬', '米蘭 義大利'], ['Europe/Amsterdam', '阿姆斯特丹', '荷蘭'], ['Europe/Zurich', '蘇黎世', '瑞士'], ['Europe/Stockholm', '斯德哥爾摩', '瑞典'], ['Europe/Athens', '雅典', '希臘'], ['Africa/Cairo', '開羅', '埃及'], ['Africa/Johannesburg', '約翰尼斯堡', '南非'],
  ['America/New_York', '紐約', '波士頓 華盛頓 美東'], ['America/Chicago', '芝加哥', '美中'], ['America/Denver', '丹佛', '美山區'], ['America/Los_Angeles', '洛杉磯', '舊金山 西雅圖 美西'], ['America/Toronto', '多倫多', '加拿大'], ['America/Vancouver', '溫哥華', '加拿大'], ['Pacific/Honolulu', '檀香山', '夏威夷'], ['America/Mexico_City', '墨西哥城', '墨西哥'], ['America/Sao_Paulo', '聖保羅', '巴西'], ['America/Argentina/Buenos_Aires', '布宜諾斯艾利斯', '阿根廷'],
  ['Australia/Sydney', '雪梨', '墨爾本 澳洲'], ['Australia/Perth', '伯斯', '澳洲'], ['Pacific/Auckland', '奧克蘭', '紐西蘭'], ['UTC', '世界標準時間', 'UTC GMT']
].map(([tz, name, also]) => ({ tz, name, also }));
export const cityOf = (tz) => CITIES.find((c) => c.tz === tz) || { tz, name: tz.split('/').pop().replace(/_/g, ' '), also: '' };
/** 用名字找城市或時區：「紐約」「日本」「Asia/Tokyo」 */
export const findCity = (word) => { const w = String(word || '').trim().toLowerCase(); return w ? CITIES.find((c) => c.name === word.trim()) || CITIES.find((c) => has([c.name, c.also, c.tz], w)) || null : null; };
export const offsetText = (min) => { if (!min) return '時間一樣'; const h = Math.trunc(Math.abs(min) / 60), m = Math.abs(min) % 60; return `${min < 0 ? '慢' : '快'} ${h ? h + ' 小時' : ''}${m ? (h ? ' ' : '') + m + ' 分' : ''}`; };
const minutesOf = (iso) => { const m = /([+-])(\d\d):(\d\d)$/.exec(iso); return m ? (m[1] === '-' ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3])) : 0; };
/** 某個時區的某一刻，換到另一個時區：{ date, time, days, diff（分鐘） } */
export function shiftZone(date, time, from, to) {
  const iso = zonedToISO(date, time, from), there = isoToZoned(iso, to), here = isoToZoned(iso, from), raw = (z) => (typeof z.offset === 'number' ? z.offset : minutesOf(z.offset || '+00:00'));
  return { date: there.date, time: there.time.slice(0, 5), days: diffDays(date, there.date), diff: raw(there) - raw(here), iso };
}
