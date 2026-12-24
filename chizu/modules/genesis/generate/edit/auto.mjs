// 自動化：資料一變就通知、快到期前幾天提醒、每週幾整理。都做成 Flow，先關著，使用者自己打開。
import { rolesOf } from '../pages.mjs';
import { finishOf } from '../../../../genesis/stamp.mjs';
import { CUT, quote, fieldIn, tableIn } from './spot.mjs';
import { autoChange, remindChange, notify, hourIn, numberOf } from './changes.mjs';

const TELL = /提醒|通知|告訴我|跟我說|叫我(?!的)|通報|推播/, NEWS = [['create', /(?:新增|加入|加了|多了|有(?:人)?(?:新增|加|新的?)|記了).{0,8}?(?:時候?|就|之後|後|的話|$|通知|提醒|告訴|跟我|叫我)|有新的/, '新增'], ['delete', /(?:刪掉|刪除|移除)了?.{0,8}?(?:時候?|就|之後|後|的話|通知|提醒|告訴)/, '刪掉'], ['update', /(?:變動|改動|改了|修改|更新|有變|被改).{0,8}?(?:時候?|就|之後|後|的話|通知|提醒|告訴|$)/, '改了']];
function news(s, spec) {
  if (!TELL.test(s) || /每(?:個)?(?:天|日|週|周|星期|禮拜|月)|到期|期限|[點號]/.test(s)) return null; const hit = NEWS.find(([, re]) => re.test(s)), t = hit && tableIn(spec, s); if (!t) return null; const [on, , word] = hit, tell = word === '新增' ? '新增了' : word;
  return [{ ...autoChange(spec, { id: 'news', title: `${word}${t.name}時通知我`, name: `${word}${t.name}時通知`, body: `${tell}「{{trigger.title}}」`, trigger: { type: 'record.changed', collectionId: `table:${t.id}`, on }, nodes: [notify(spec, `${tell}「{{trigger.title}}」`)] }), sure: true }];
}
const DUE = /到期|過期|截止|期限|交件|生日|紀念日|週年|那天|日期|之前|前/, SPAN = /([一二兩三四五六七八九十]{1,3}|\d{1,2})\s*(天|日|個?(?:週|周|星期|禮拜)|個?月)/, YEARLY = /生日|週年|紀念|忌日/;
/** 到期前幾天：每天早上看一次，這幾天內要到的就說 */
function due(s, spec) {
  if (!TELL.test(s) || !DUE.test(s) || /每(?:個)?(?:天|日|週|周|星期|禮拜|月)/.test(s)) return null; const t = tableIn(spec, s); if (!t) return null; const dates = t.fields.filter((f) => f.type === 'date'), pair = finishOf(t), named = fieldIn(spec, s, (f) => f.type === 'date')?.f, f = named || dates.find((x) => /期限|到期|截止|過期|保存|有效|交|最晚/.test(x.name)) || (/生日/.test(s) && dates.find((x) => YEARLY.test(x.name))) || (dates.filter((x) => x !== pair?.date).length === 1 ? dates.find((x) => x !== pair?.date) : null);
  const m = s.match(SPAN), n = /當天|那天$|當日/.test(s) && !m ? 0 : m ? numberOf(m[1]) * (/月/.test(m[2]) ? 30 : /週|周|星期|禮拜/.test(m[2]) ? 7 : 1) : 3; if (n > 366) return null; const called = s.match(/^(?:在|快到|到)?([^，\d一二兩三四五六七八九十]{1,5}(?:日|日期|期限|生日))(?:的)?(?:之)?前/)?.[1], need = f ? [] : [{ op: 'field', table: t.id, field: { id: 'due', name: called || '期限', type: 'date' } }], field = f || need[0].field, yearly = YEARLY.test(field.name), day = `{{dateadd(today, ${n}, "天")}}`, left = `{{item.${field.id}}}`;
  const rules = yearly ? [{ left: `{{item.${field.id} | date:"MM-DD"}}`, op: 'eq', right: `{{dateadd(today, ${n}, "天") | date:"MM-DD"}}` }] : n ? [{ left, op: 'filled' }, { left, op: 'lte', right: day }, { left, op: 'gte', right: '{{today}}' }] : [{ left, op: 'eq', right: '{{today}}' }], state = !yearly && t.fields.find((x) => ['select', 'status'].includes(x.type) && x.options?.some((o) => o.done)), done = state ? state.options.filter((o) => o.done).map((o) => ({ left: `{{item.${state.id}}}`, op: 'ne', right: o.name })) : [], time = hourIn(s, '09:00'), what = n ? (yearly ? `再 ${n} 天就是${field.name}` : `${n} 天內要到${field.name}`) : `今天是${field.name}`;
  const c = autoChange(spec, { id: 'due', title: `${quote(field.name)}${n ? `前 ${n} 天` : '當天'}提醒我`, name: `${field.name}提醒`, body: `每天 ${time} 看一次，${what}的就提醒`, sub: `每天 ${time} 看一次${f ? '' : `，會多一欄${quote(field.name)}`}`, trigger: { type: 'repeat', every: 'day', time }, nodes: [{ id: 'look', type: 'data.query', name: '看快到的', params: { collectionId: `table:${t.id}`, conditions: { op: 'and', rules: [...rules, ...done] }, limit: 50 }, dependsOn: [] }, { id: 'any', type: 'logic.if', name: '有沒有', params: { conditions: { op: 'and', rules: [{ left: '{{look.count}}', op: 'gt', right: 0 }] } }, dependsOn: ['look'] }, notify(spec, `${what}：{{look.rows | join}}`, ['any:true'])] }); return [{ ...c, ops: [...need, ...c.ops], sure: true }];
}
const EVERY = /每(?:一)?個?(?:天|日|週|周|星期|禮拜|月)|平日|上班日/, CHORE = /整理|回顧|檢查|備份|記得|打掃|看一下|複習|結算|清點|盤點|更新一次/, WHEN = /[點時:：]\s*(?:半|\d)?|早上|中午|下午|傍晚|晚上|睡前/;
function repeat(s, spec) {
  if (CUT.test(s) || /圖|統計|幾|多少|數字/.test(s)) return null; const every = EVERY.test(s); if (every && (TELL.test(s) || CHORE.test(s))) return [{ ...remindChange(spec, s), sure: true }];
  // 只說「晚上九點提醒我」：沒說是哪一天，就當每天；連時間都沒有的，沒把握
  return TELL.test(s) && !/明天|後天|今天|下週|下個月|月\d+|\d+\s*[月/]\s*\d+/.test(s) ? [{ ...remindChange(spec, s), sure: WHEN.test(s) }] : null;
}
const STOP = /(?:提醒|通知|自動[^，]{0,3})[^，]{0,6}?(?:拿掉|刪掉|刪除|移除|關掉|取消|不要了?)|^(?:不要|不用|取消|關掉|拿掉|刪掉|移除)(?!.*(?:時|就|之後)).*(?:提醒|通知|自動)/;
const drop = (s, spec) => { const l = spec.automations || [], named = CUT.test(s) && l.filter((a) => s.includes(a.name)); if (!named?.length && !STOP.test(s)) return null; const hit = named?.length ? named : l.length === 1 ? l : []; return hit.length ? hit.map((a) => ({ icon: 'bell-off', title: `拿掉${quote(a.name)}`, sub: '流程會停用，之後可以再加', ops: [{ op: 'dropAutomation', id: a.id }], sure: true })) : null; };
export default [drop, due, news, repeat];
