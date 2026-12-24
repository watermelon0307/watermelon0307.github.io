// 一件一件的改動長什麼樣子：加欄位、加頁、加搜尋、定時提醒。規則、靈感和建議都從這裡拿。
import { list, uniqueId } from '../../../../genesis/spec.mjs';
import { el, bind } from '../../templates/kit.mjs';
import { timeIn } from '../words.mjs';
import { pageOps, hasComp, previewOf, fieldFor, PAGE_SAYS } from '../pages.mjs';
import { quote, homeList, beforeForm } from './spot.mjs';

/** 加一個欄位的那一件事。聲音、影片、3D 模型連同能聽能看的那一塊一起放進單筆頁 */
export function fieldChange(spec, t, f) {
  const { hint, ...rest } = f, id = f.id && !t.fields.some((x) => x.id === f.id) ? f.id : uniqueId('f1', t.fields.map((x) => x.id)), field = { ...fieldFor(rest, t.id), id }, seen = previewOf(field), page = seen && spec.pages.find((p) => p.of === t.id);
  return { icon: f.type === 'image' ? 'image-plus' : 'list-plus', title: `${quote(t.name)}多一欄${quote(f.name)}`, sub: hint || (f.type === 'image' && homeList(spec, t)?.n.type === 'cards' ? '卡片會用它當封面' : '新增和修改時都能填'), ops: [{ op: 'field', table: t.id, field }, ...(page ? [{ op: 'insert', into: page.id, index: beforeForm(page), nodes: [seen] }] : [])] };
}
export function pageChange(spec, kind, opts) { const { ops, page, need } = pageOps(kind, spec, opts); return { icon: page.icon, title: `多一頁${quote(page.title)}`, sub: (PAGE_SAYS[kind] || PAGE_SAYS.note) + (need.length ? `。會多一欄${quote(need[0].name)}` : ''), ops }; }
export function searchChange(spec, t) { const at = homeList(spec, t); if (!at || hasComp(spec, 'search')) return null; const v = uniqueId('q', spec.vars.map((x) => x.id)); return { icon: 'search', title: '加上搜尋', sub: `在${quote(at.screen.title)}`, ops: [{ op: 'var', value: { id: v, name: '搜尋', type: 'text', value: '' } }, { op: 'insert', into: at.parent?.id || at.screen.id, index: at.index, nodes: [el('search', { placeholder: '找名稱或內容' }, bind('vars.' + v))] }, { op: 'node', id: at.n.id, patch: { data: { search: `{{vars.${v}}}` } } }] }; }

const DAYS = '一二三四五六日', LATER = '先關著，到應用的「流程」打開就會開始';
/** 自動化的一件事 */
export const autoChange = (spec, { id, title, name, body, sub, trigger, nodes }) => ({ icon: 'bell', title, sub: [sub, LATER].filter(Boolean).join('。'), ops: [{ op: 'automation', value: { id: uniqueId(id, list(spec.automations).map((a) => a.id)), name, desc: body, flow: { trigger, nodes } } }] });
export const notify = (spec, body, dependsOn = []) => ({ id: 'tell', type: 'notification.send', name: '提醒我', params: { title: spec.name, body }, dependsOn });
const HOURS = [[/早上|早晨|上午/, '09:00'], [/中午/, '12:00'], [/下午/, '15:00'], [/傍晚/, '18:00'], [/晚上|睡前/, '21:00']];
export const hourIn = (said, def = '21:00') => timeIn(said) || HOURS.find(([re]) => re.test(said))?.[1] || def;
/** 定時提醒：每天、平日、每週幾、每月幾號 */
export function remindChange(spec, said) {
  const time = hourIn(said), day = said.match(/(?:每個?)?(?:週|周|星期|禮拜)([一二三四五六日天])/)?.[1], month = said.match(/每(?:一)?個?月(?:的)?(?:([一二三四五六七八九十]{1,3}|\d{1,2})[號日])?/), nth = day ? DAYS.indexOf(day === '天' ? '日' : day) + 1 : 1;
  const last = /月底|最後一天/.test(said), when = month || last ? { every: 'month', monthDay: last ? -1 : month[1] ? numberOf(month[1]) : 1 } : /平日|上班日|週一到週五/.test(said) ? { every: 'week', days: [1, 2, 3, 4, 5] } : day || /每週|每周|每(?:個)?(?:星期|禮拜)/.test(said) ? { every: 'week', days: [nth] } : { every: 'day' };
  const word = when.every === 'month' ? (last ? '每個月底' : `每月 ${when.monthDay} 日`) : when.every === 'day' ? '每天' : when.days.length > 1 ? '平日' : '每週' + DAYS[nth - 1], what = said.replace(/^.*?(?:提醒我?|通知我?|叫我|告訴我)/, '').replace(/[，。].*$/, '').trim(), deed = what === said.trim() ? said.replace(/^.*?(?:[上午晚]|點半?|分|[一二三四五六日天號])(?=[^上午晚點分號]{2,}$)/, '').trim() : what, body = deed.length > 1 && deed !== said.trim() ? deed : `打開「${spec.name}」看一下`;
  return autoChange(spec, { id: 'remind', title: `${word} ${time} 提醒`, name: `${word}提醒`, body, sub: body.startsWith('打開') ? '' : body, trigger: { type: 'repeat', ...when, time }, nodes: [notify(spec, body)] });
}
const DIGIT = { 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
/** 「三」「十五」「二十」「10」→ 數字；認不得是 0 */
export function numberOf(s) { const t = String(s || '').trim(); if (/^\d+$/.test(t)) return +t; const m = /^([一二兩三四五六七八九])?(十)?([一二三四五六七八九])?$/.exec(t); if (!m || !t) return 0; return m[2] ? (m[1] ? DIGIT[m[1]] : 1) * 10 + (m[3] ? DIGIT[m[3]] : 0) : DIGIT[m[1] || m[3]] || 0; }
