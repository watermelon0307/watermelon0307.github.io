// 特殊日程的模板：每一種有自己的欄位、預設時長、提醒和準備事項。欄位的值存在日程的 props，詳細卡會照順序列出來。
//
// TEMPLATES[{ id, name, icon, category, length|allDay, fields:[{ id, label, type:'text'|'area'|'number'|'date'|'time'|'select'|'tz', options, hint }], checklist, reminders, repeat, form, after }]
// applyTemplate(form, id) → 套上預設值的 form（使用者已經填的不蓋掉）　fieldsOf(日程或 form) → 這筆有哪些欄位　factsOf(日程) → [{ label, value }]
import { settings } from '../../../core/settings.mjs';
import { weekday, today, diffDays, addDays } from '../../../core/time.mjs';
import { toLunar } from '../../../cal/lunar.mjs';
import { put, remindAt } from './draft.mjs';
import { sayDay } from './words.mjs';

const T = (id, label, hint, type = 'text') => ({ id, label, type, hint });
const S = (id, label, options) => ({ id, label, type: 'select', options });
const every = (n, freq = 'daily') => ({ freq, interval: n });
const weekly = (date) => ({ freq: 'weekly', interval: 1, byWeekday: [weekday(date)] });

export const TEMPLATES = [
  { id: 'lesson', name: '課程', icon: 'graduation-cap', category: 'study', length: 50, repeat: weekly, reminders: [15], checklist: ['課本', '筆記本'], fields: [T('room', '教室', 'A203'), T('teacher', '老師'), T('material', '教材', '課本第幾章、講義'), T('homework', '作業', '下次要交什麼', 'area')] },
  { id: 'exam', name: '考試', icon: 'file-check', category: 'study', length: 90, reminders: [10080, 1440, 60], priority: 'high', checklist: ['准考證', '文具', '證件'], fields: [T('subject', '科目'), T('place', '考場'), T('seat', '座號'), T('scope', '範圍', '第 1–5 章', 'area')], after: { label: '從考試那天往回排複習', icon: 'calendar-arrow-up', plan: 'backward' } },
  { id: 'meeting', name: '會議', icon: 'users', category: 'work', length: 60, reminders: [10], fields: [T('agenda', '議程', '一行一項', 'area'), T('host', '主持人'), T('decision', '決議', '開完再填', 'area')], people: true, url: true },
  { id: 'birthday', name: '生日', icon: 'cake', category: 'life', allDay: true, repeat: () => every(1, 'yearly'), reminders: [10080, 0], fields: [T('who', '誰的生日'), T('year', '哪一年出生', '不知道可以不填', 'number'), S('lunar', '過哪一種', [['solar', '國曆'], ['lunar', '農曆']]), T('gift', '禮物想法', '', 'area')], form: birthday },
  { id: 'clinic', name: '就診', icon: 'stethoscope', category: 'life', length: 60, reminders: [1440, 60], checklist: ['健保卡'], fields: [T('hospital', '醫院或診所'), T('dept', '科別'), T('doctor', '醫師'), T('number', '看診號碼'), T('ask', '想問醫師的事', '一行一個', 'area')] },
  { id: 'trip', name: '旅行', icon: 'luggage', category: 'fun', allDay: true, days: 3, busy: 'busy', reminders: [4320, 1440], checklist: ['證件', '充電器', '換洗衣物', '常備藥'], fields: [T('go', '去程', '高鐵 0833，09:12 台北'), T('back', '回程'), T('stay', '住宿', '名稱、地址、訂房編號', 'area'), T('budget', '預算', '', 'number'), { id: 'tz', label: '當地時區', type: 'tz' }] },
  { id: 'work', name: '工作', icon: 'briefcase', category: 'work', length: 120, reminders: [15], fields: [T('deliver', '要交出什麼'), T('contact', '找誰'), T('progress', '做到哪裡', '', 'area')] },
  { id: 'create', name: '創作', icon: 'palette', category: 'create', length: 90, flexibility: 'flexible', reminders: [15], fields: [T('work', '作品'), T('form', '類型', '插畫、影片、文章'), T('platform', '要發在哪'), T('due', '交稿日', '', 'date'), T('source', '素材和參考', '', 'area')] },
  { id: 'event', name: '活動', icon: 'ticket', category: 'fun', length: 120, reminders: [1440, 120], checklist: ['票券'], fields: [T('host', '主辦'), T('ticket', '票券、座位'), T('entry', '入場時間', '', 'time'), T('meet', '集合地點'), T('fee', '費用', '', 'number')] },
  { id: 'shopping', name: '購物', icon: 'shopping-cart', category: 'life', length: 60, reminders: [30], flexibility: 'flexible', listLabel: '要買的', fields: [T('shop', '哪一家'), T('budget', '預算', '', 'number')] },
  { id: 'pet', name: '寵物', icon: 'paw-print', category: 'life', length: 30, reminders: [60], fields: [T('pet', '哪一隻'), S('what', '做什麼', [['vaccine', '疫苗'], ['bath', '洗澡、美容'], ['worm', '驅蟲'], ['medicine', '餵藥'], ['check', '健康檢查'], ['other', '其他']]), T('hospital', '動物醫院'), T('weight', '體重（公斤）', '', 'number')] },
  { id: 'plant', name: '植物', icon: 'sprout', category: 'life', length: 15, flexibility: 'flexible', repeat: () => every(7), reminders: [0], fields: [T('plant', '哪一盆'), S('what', '做什麼', [['water', '澆水'], ['feed', '施肥'], ['repot', '換盆'], ['trim', '修剪']]), T('amount', '水量或用量'), T('spot', '放在哪裡')] },
  { id: 'countdown', name: '倒數', icon: 'hourglass', category: 'other', allDay: true, busy: 'free', reminders: [43200, 10080, 1440, 0], fields: [T('why', '為什麼期待它', '', 'area')] },
  { id: 'habit', name: '習慣', icon: 'repeat', category: 'life', length: 20, flexibility: 'flexible', repeat: () => every(1), reminders: [0], follow: true, fields: [T('amount', '一次做多少', '20 頁、3 公里'), T('cue', '接在什麼事後面', '刷完牙之後')] },
  { id: 'custom', name: '自訂', icon: 'sliders-horizontal', category: 'other', length: 60, fields: [], own: true }
];
const mine = () => settings.get('cal.templates', []);
export const allTemplates = () => [...TEMPLATES, ...mine()];
export const templateOf = (id) => TEMPLATES.find((t) => t.id === id) || settings.peek('cal.templates', []).find((t) => t.id === id) || null;

// 農曆生日：把選的那一天換成農曆幾月幾日，每年都算對
function birthday(f) {
  const title = f.title || (f.props.who ? `${f.props.who}生日` : ''), l = f.props.lunar === 'lunar' && f.date && toLunar(f.date);
  return { ...f, title, recurrence: l ? { freq: 'lunar-yearly', interval: 1, lunar: { month: l.month, day: l.day, leap: false } } : every(1, 'yearly') };
}

export function applyTemplate(f, id) {
  const t = templateOf(id); if (!t) return { ...f, template: null }; const date = f.date || today(); let n = { ...f, template: id, props: { ...f.props } };
  if (t.allDay && !n.allDay) n = put(n, { allDay: true }); else if (!t.allDay && n.allDay) n = put(n, { allDay: false }); if (t.days) n = { ...n, endDate: addDays(date, t.days - 1) }; if (t.length && n.start) n = put(n, { length: t.length });
  n = { ...n, category: t.category || n.category, icon: t.icon || null, color: t.color || n.color, reminders: t.reminders ? t.reminders.map((m) => remindAt(m)) : n.reminders, flexibility: t.flexibility || 'fixed', priority: t.priority || n.priority, busy: t.busy || n.busy };
  if (t.repeat && !n.recurrence) n.recurrence = typeof t.repeat === 'function' ? t.repeat(date) : t.repeat; if (t.follow) n.followUp = { ...n.followUp, enabled: true };
  if (t.checklist && !n.checklist.length) n.checklist = t.checklist.map((title) => ({ title, completed: false })); if (t.values) n = { ...n, ...t.values, props: { ...t.values.props, ...n.props } }; return finish(n);
}
// 有些欄位會牽動日程本身（誰的生日 → 名稱、農曆 → 重複規則）
export const finish = (f) => { const t = templateOf(f.template); return t?.form ? t.form(f) : f; };
export function fieldsOf(x) { const t = templateOf(x.template); return [...(t?.fields || []), ...(x.props?.fields || [])]; }
export function factsOf(ev) {
  const out = fieldsOf(ev).map((f) => { let v = ev.props?.[f.id]; if (v === undefined || v === null || v === '') return null; if (f.type === 'select') v = f.options.find((o) => o[0] === v)?.[1] || v; if (f.type === 'date') v = sayDay(v); return { id: f.id, label: f.label, value: String(v) }; }).filter(Boolean);
  if (ev.template === 'countdown') { const n = diffDays(today(), String(ev.startAt).slice(0, 10)); out.unshift({ id: 'left', label: n < 0 ? '已經過了' : '還有', value: n === 0 ? '就是今天' : `${Math.abs(n)} 天` }); }
  if (ev.template === 'birthday' && +ev.props?.year > 1900) out.unshift({ id: 'age', label: '今年', value: `${+today().slice(0, 4) - +ev.props.year} 歲` }); return out;
}
// 用現在這一筆做成自己的模板：留下設定，不留日期
export function saveTemplate(f, name) {
  const t = { id: 'my_' + Date.now().toString(36), name, icon: f.icon || 'layout-template', category: f.category, color: f.color, allDay: f.allDay, length: f.allDay ? undefined : f.length || undefined, repeat: f.recurrence, reminders: f.reminders.map((r) => r.offsetMinutes), flexibility: f.flexibility, priority: f.priority, checklist: f.checklist.map((c) => c.title), fields: fieldsOf(f), mine: true,
    values: { title: f.title, description: f.description, location: f.location, url: f.url, participants: f.participants, props: Object.fromEntries(Object.entries(f.props || {}).filter(([k]) => k !== 'fields')) } };
  settings.set('cal.templates', (l = []) => [...l, t]); return t;
}
export const dropTemplate = (id) => settings.set('cal.templates', (l = []) => l.filter((t) => t.id !== id));
