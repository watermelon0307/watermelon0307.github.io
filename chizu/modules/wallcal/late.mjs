// 工具的登記：第一個畫面出來之後才載入（DEV.md「開機要輕」）。

import { fmtShort, isDate } from '../../core/time.mjs';

const s = (description, more) => ({ type: 'string', description, ...more });
const run = (name) => (args, ctx) => import('./tools.mjs').then((m) => m[name](args, ctx)), hear = (name) => (text) => import('./tools.mjs').then((m) => m[name](text));

// 圖層在畫面上的名字（tools.mjs 的開關用同一份）。一行說明給人看的是這個，不是 habits 這種代號
export const LAYER_NAMES = { lunar: '農曆', festivals: '節日', tasks: '待辦', habits: '習慣', birthdays: '生日與紀念日', works: '交稿、發布與直播' };
const layerBrief = (a) => { const n = LAYER_NAMES[a.layer]; return `日曆${a.on ? '顯示' : '不顯示'}${n || `「${a.layer}」`}`; };
// 「我 12/28 到 1/3 排晚班（7 天）」：誰、哪幾天、排什麼、一共幾天，按下去之前就看得到
const dayCount = (a) => (isDate(a.from) && isDate(a.to) && a.to > a.from ? Math.round((Date.parse(a.to) - Date.parse(a.from)) / 864e5) + 1 : 1);
function shiftBrief(a) {
  const day = (d) => (isDate(d) ? fmtShort(d) : String(d || '')), n = dayCount(a), span = n > 1 ? `${day(a.from)} 到 ${day(a.to)}` : day(a.from), who = a.person || '我';
  const seq = (a.pattern || []).filter(Boolean), wipe = !seq.length && /^(清除|清掉|無)$/.test(String(a.shift ?? '').trim());
  const what = seq.length ? `照「${seq.join('')}」輪` : wipe ? '的班清掉' : a.shift ? `排${a.shift}` : '排班';
  return `${who} ${span} ${what}${n > 1 ? `（${n} 天）` : ''}`;
}

export const tools = [
  { name: 'show_calendar', title: '打開日曆', icon: 'calendar-days', perm: 'read', keywords: '看日曆 換檢視 週檢視 月檢視 年檢視 甘特 課程表 輪班表', desc: '把畫面換到日曆的某一天、某一種檢視。',
    params: { type: 'object', properties: { date: s('看哪一天（YYYY-MM-DD），不寫就是今天'), view: s('檢視', { enum: ['day', 'three', 'week', 'month', 'year', 'timeline', 'list', 'gantt', 'heat', 'classes', 'shifts', 'wall'] }) } }, run: run('show'), match: hear('matchShow') },
  { name: 'set_calendar_layer', title: '開關日曆圖層', icon: 'layers-2', perm: 'update', keywords: '顯示 隱藏 農曆 節日 待辦 習慣 生日 紀念日 交稿 直播', desc: '日曆上要不要顯示農曆、節日、待辦、習慣、生日與紀念日、作品和委託的交稿日與直播，或某一個行事曆。',
    params: { type: 'object', required: ['layer', 'on'], properties: { layer: s('lunar 農曆、festivals 節日、tasks 待辦、habits 習慣、birthdays 生日與紀念日、works 作品和委託的交稿、影片發布、直播，或行事曆的名稱'), on: { type: 'boolean', description: '要不要顯示' } } }, brief: layerBrief, match: hear('matchLayer'), preview: run('lookLayer'), run: run('layer') },
  { name: 'set_shift', title: '排班', icon: 'users', perm: 'update', keywords: '輪班 早班 晚班 夜班 休假 排班', desc: '在輪班表上排班。給 pattern 就照順序一直輪下去，例如早早晚晚休休。',
    params: { type: 'object', required: ['from'], properties: { from: s('從哪天（YYYY-MM-DD）'), to: s('到哪天（YYYY-MM-DD），不寫就是一天'), shift: s('班別的名稱，例如「早班」「休」；寫「清除」就拿掉'), pattern: { type: 'array', items: { type: 'string' }, description: '輪替的順序，例如 ["早","早","晚","晚","休","休"]' }, person: s('誰的班，不寫就是使用者自己') } }, brief: shiftBrief, bulk: dayCount, match: (t) => (/班|排|休/.test(t) ? hear('matchShift')(t) : null), preview: run('lookShift'), run: run('shift') }
];
