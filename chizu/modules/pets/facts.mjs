// 寵物的常識與計算：幾歲、下次什麼時候、體重變化。純函式，Node 也能跑。
// 間隔只是常見的起點，表單上都能改；畫面上一律請使用者照獸醫說的填。
import { addDays, diffDays, toDate } from '../../core/time.mjs';

export const KINDS = [['cat', '貓', 'cat'], ['dog', '狗', 'dog'], ['rabbit', '兔子', 'rabbit'], ['bird', '鳥', 'bird'], ['mouse', '鼠', 'squirrel'], ['fish', '魚', 'fish'], ['turtle', '龜', 'turtle'], ['other', '其他', 'paw-print']].map(([v, label, icon]) => ({ v, label, icon }));
export const kindOf = (v) => KINDS.find((k) => k.v === v) || KINDS.at(-1);
export const SEX = [{ v: 'f', label: '女生' }, { v: 'm', label: '男生' }, { v: '', label: '不知道' }];
/** 照顧紀錄的種類：名稱、圖示、名稱的建議、[名稱裡有這個字, 幾天後再一次] */
export const RECORDS = {
  vaccine: { label: '疫苗', icon: 'syringe', names: { cat: ['三合一', '五合一', '狂犬病'], dog: ['八合一', '十合一', '狂犬病', '萊姆病'], rabbit: ['兔瘟'] }, next: [['', 365]] },
  deworm: { label: '驅蟲', icon: 'bug-off', names: { '*': ['體外驅蟲', '體內驅蟲', '心絲蟲預防'] }, next: [['體內', 90], ['', 30]] },
  visit: { label: '看診', icon: 'stethoscope', names: { '*': ['健康檢查', '皮膚', '拉肚子', '牙齒', '回診'] }, next: [] },
  med: { label: '用藥', icon: 'pill', names: { '*': [] }, next: [] },
  weight: { label: '體重', icon: 'weight', names: {}, next: [] },
  groom: { label: '美容', icon: 'scissors', names: { '*': ['洗澡', '剪指甲', '剪毛', '清耳朵'] }, next: [['指甲', 21], ['洗澡', 30]] },
  note: { label: '隨手記', icon: 'pencil', names: {}, next: [] }
};
/** 用品的種類：by 是怎麼算（見 home/life/stock.mjs），後面兩個數字只是起點，開過一包就會自己修準 */
export const SUPPLIES = [
  { v: 'food', label: '飼料', icon: 'soup', by: 'pack', lasts: 30, unit: '包', word: /飼料|乾糧|乾乾|狗糧|貓糧/ }, { v: 'can', label: '罐頭', icon: 'package', by: 'count', perDay: 2, unit: '罐', word: /罐頭|罐罐|主食罐|餐包|鮮食/ },
  { v: 'litter', label: '貓砂', icon: 'shovel', by: 'pack', lasts: 14, unit: '包', word: /貓砂|豆腐砂|礦砂|木屑砂|墊料/ }, { v: 'pad', label: '尿墊', icon: 'layers', by: 'count', perDay: 2, unit: '片', word: /尿墊|尿布|便袋|撿便/ },
  { v: 'treat', label: '零食', icon: 'cookie', by: 'pack', lasts: 20, unit: '包', word: /零食|肉泥|肉乾|潔牙|點心/ }, { v: 'health', label: '保健', icon: 'pill', by: 'count', perDay: 1, unit: '顆', word: /保健|魚油|益生菌|化毛|關節|維他命/ },
  { v: 'clean', label: '清潔', icon: 'spray-can', by: 'pack', lasts: 60, unit: '瓶', word: /洗毛|除臭|濕紙巾|清潔/ }, { v: 'other', label: '其他', icon: 'package', by: 'pack', lasts: 30, unit: '包', word: /(?!)/ }
];
export const supplyKind = (v) => SUPPLIES.find((k) => k.v === v) || SUPPLIES.at(-1);
export const namesFor = (kind, pet) => RECORDS[kind]?.names[pet] || RECORDS[kind]?.names['*'] || [];
export const nextDays = (kind, title = '') => RECORDS[kind]?.next.find(([k]) => title.includes(k))?.[1] ?? null;

export function ageOf(born, day) { const a = toDate(born), b = toDate(day); if (!a || !b || a > b) return null; let m = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth(); if (b.getDate() < a.getDate()) m--; return { years: Math.floor(m / 12), months: m % 12, days: diffDays(born, day) }; }
export function ageText(born, day) { const a = ageOf(born, day); return !a ? '' : a.years >= 1 ? `${a.years} 歲${a.months && a.years < 10 ? ` ${a.months} 個月` : ''}` : a.months ? `${a.months} 個月` : `${a.days} 天`; }
/** 貓狗換算成人大約幾歲：第一年 15、第二年 24，之後貓每年 4、狗每年 5（中型犬） */
export function humanAge(kind, born, day) { const a = ageOf(born, day), y = a && a.years + a.months / 12, step = { cat: 4, dog: 5 }[kind]; return !step || !a || a.days < 60 ? null : Math.round(y < 1 ? y * 15 : y < 2 ? 15 + (y - 1) * 9 : 24 + (y - 2) * step); }
export const birthdayIn = (born, day) => { if (!born) return null; const md = born.slice(5) === '02-29' ? '02-28' : born.slice(5), y = +day.slice(0, 4); return diffDays(day, `${day <= `${y}-${md}` ? y : y + 1}-${md}`); };

const same = (r) => `${r.kind}:${(r.title || '').replace(/\s/g, '')}`;
/** 接下來要做的：同一件事只看最新那一次寫的「下次」 */
export function dueOf(records) { const last = new Map(); for (const r of [...records].sort((a, b) => (a.date < b.date ? -1 : 1))) if (r.kind !== 'med' && r.kind !== 'weight') last.set(same(r), r); return [...last.values()].filter((r) => r.next).sort((a, b) => (a.next < b.next ? -1 : 1)); }
export const activeMeds = (records, day) => records.filter((r) => r.kind === 'med' && (r.date || '') <= day && (!r.until || r.until >= day));
/** 今天的小事：每天固定的，加上正在吃的藥 */
export function todayList(pet, records, day) {
  const done = pet.ticks?.[day] || [], plan = [...(pet.daily || []).map((x) => ({ key: x.id, name: x.name, at: x.at || '', icon: /散步|遛/.test(x.name) ? 'footprints' : /砂|便/.test(x.name) ? 'shovel' : 'soup' })), ...activeMeds(records, day).flatMap((r) => (r.times?.length ? r.times : ['']).map((t) => ({ key: `${r.id}@${t}`, name: r.title, at: t, note: r.dose || '', icon: 'pill', med: r.id })))];
  return plan.map((x) => ({ ...x, done: done.includes(x.key) })).sort((a, b) => ((a.at || '99') < (b.at || '99') ? -1 : a.at === b.at ? 0 : 1));
}
export const weightsOf = (records) => { const m = new Map(); for (const r of [...records].sort((a, b) => ((a.date || '') < (b.date || '') ? -1 : 1))) if (r.weight > 0) m.set(r.date, { date: r.date, value: r.weight, id: r.id }); return [...m.values()]; };
/** 跟大約三個月前比。變化超過一成時，輕輕提一句 */
export function weightNote(list) {
  if (list.length < 2) return null; const last = list.at(-1), from = addDays(last.date, -90), base = list.filter((x) => x.date <= from).at(-1) || list[0], d = Math.round((last.value - base.value) * 100) / 100, days = diffDays(base.date, last.date); if (!days) return null;
  const ago = days < 14 ? `${days} 天前` : days < 60 ? `${Math.round(days / 7)} 週前` : `${Math.round(days / 30.4)} 個月前`, big = Math.abs(d) / base.value > 0.1;
  return { text: Math.abs(d) < 0.05 ? `跟 ${ago}差不多` : `比 ${ago}${d > 0 ? '重' : '輕'} ${Math.abs(d)} 公斤`, big };
}
/** 護照最下面那兩行機器讀的字，用牠自己的資料排出來 */
export function mrz(p) { const pad = (s) => (s + '<'.repeat(40)).slice(0, 30), d = (x) => (x ? x.slice(2).replace(/-/g, '') : '<<<<<<'), chip = String(p.chip || '').replace(/\W/g, '').toUpperCase(); return [pad(`P<CHZ${(p.kind || 'pet').toUpperCase()}<<${chip ? chip.slice(-9) : 'HOME'}`), pad(`${d(p.born)}${(p.sex || '<').toUpperCase()}${d(p.home)}CHZ`)]; }
