// 廚房聽得懂的話：一句話 → 用哪個工具、帶什麼參數。規則用繁體寫，簡體會先換好。
import { today } from '../../core/time.mjs';
import { foodInfo, isKnown, numberOf, parseFoods } from './foods.mjs';
import { recipes, shelf, wants, wantsNamed } from './data.mjs';
import { supplyNamed } from '../pets/data.mjs';
import { readRecipe, sameFood } from './recipe-text.mjs';

const eats = (t) => parseFoods(t, today()).some((x) => foodInfo(x.name).aisle !== 'home');             // 衛生紙、貓砂不進冰箱
const known = (t) => { const l = parseFoods(t, today()); return l.length ? l.filter((x) => isKnown(x.name)).length / l.length : 0; };
const tidy = (s) => s.replace(/^[：:，,\s]+|[。．！!？?\s]+$/g, '').replace(/(?:了|吧|喔|哦|啦)$/, '').trim();

export function addFood(t) {
  let m = /^(?:請|幫我)?(?:把)?(.+?)(?:都)?(?:放|加|丟|收|存)(?:進|到|在|入)?(?:了)?(?:冰箱|冷凍庫?|冷藏)(?:裡|去)?(?:了)?$/.exec(t.trim()); if (m) return { args: { text: tidy(m[1]) + (/冷凍/.test(t) ? ' 冷凍' : '') }, score: 0.92 };
  m = /^(?:冰箱|冷凍庫?)(?:裡)?(?:新增|加|放|多了|記)(?:了|入|進)?[:：\s]*(.+)$/.exec(t.trim()); if (m) return { args: { text: tidy(m[1]) }, score: 0.92 };
  m = /^(?:我)?(?:剛剛?|今天)?買了(.+)$/.exec(t.trim()); if (m && known(m[1]) >= 0.6 && eats(m[1]) && !/元|塊|\$|花了/.test(t)) return { args: { text: tidy(m[1]) }, score: 0.78 };
  return /到期|過期|保存期限/.test(t) && known(t) >= 0.6 && !/[嗎？?]|什麼|哪些/.test(t) ? { args: { text: tidy(t) }, score: 0.8 } : null;
}
export function useFood(t) {
  if (/(?:快|差不多|要)(?:用|喝|吃|沒)/.test(t)) return null;                                     // 「牛奶快沒了」還沒用完，是要補貨
  const m = /^(?:我)?(?:把)?(?:剛剛?)?(?:用掉|用完|喝掉|吃掉|喝完|吃完|煮掉)(?:了)?\s*(?:(\d+|[一二兩三四五六七八九十])\s*[^\s\d]?\s*)?(.+?)(?:了)?$/.exec(t.trim()) || (() => { const x = /^(.+?)(?:用完|喝完|吃完|沒有?)了$/.exec(t.trim()); if (x) return [x[0], null, x[1]]; const y = /^(.+?)(?:用掉|喝掉|吃掉|煮掉|少了?)(?:了)?\s*(\d+|[一二兩三四五六七八九十])\s*[^\s\d]?(?:了)?$/.exec(t.trim()); return y && [y[0], y[2], y[1]]; })(); if (!m) return null;
  const x = parseFoods(m[2], today())[0], name = x?.name, own = name && shelf().find((f) => f.title.includes(name) || sameFood(name, f.title)); if (!own) return null;
  return { args: { name: own.title, qty: /用完|喝完|吃完|沒有?了/.test(t) ? own.qty || 1 : m[1] ? numberOf(m[1]) || 1 : x.qty || 1 }, score: 0.88 };
}
export function look(t) {
  if (/(?:快|要|哪些|什麼).{0,4}(?:過期|到期)|先吃/.test(t) && /冰箱|食物|食材|東西|過期/.test(t)) return { args: {}, score: 0.84 };
  if (/冰箱.{0,3}(?:有|剩)(?:什麼|哪些|啥)|(?:看|打開)(?:一下)?冰箱/.test(t)) return { args: {}, score: 0.9 };
  const m = /(?:冰箱|家裡)?(?:裡)?還?有(?:沒有)?(.+?)嗎|還剩(?:多少|幾\S?)(.+)/.exec(t), n = m && tidy(m[1] || m[2]); return n && n.length < 9 && (isKnown(n) || /冰箱/.test(t)) ? { args: { name: n }, score: 0.82 } : null;
}
export const cook = (t) => (/(?:能|可以|要|該)?煮(?:什麼|甚麼|啥)|(?:今天|今晚|晚餐|午餐|中午|晚上).{0,3}(?:吃|煮)(?:什麼|啥)|用冰箱.{0,6}煮/.test(t) ? { args: {}, score: 0.9 } : null);
export function list(t) { return /照?菜單.{0,6}(?:購物清單|要買)/.test(t) ? { args: { from_menu: true }, score: 0.92 } : /^(?:看|打開|列出|給我)?(?:一下)?(?:我的)?(?:購物清單|要買的?東西|要買什麼)(?:有(?:什麼|哪些))?[？?]?$|(?:要|該)買(?:什麼|哪些)/.test(t.trim()) ? { args: {}, score: 0.9 } : null; }
const using = () => wants.all().some((w) => !w.done && !w.sample);
export function addWant(t) {
  const s = t.trim(), m = /^(?:把)?(.+?)(?:加|放|寫|記)(?:到|進|在|入)?(?:了)?(?:購物清單|要買的?|採買清單)(?:裡|上)?$/.exec(s) || /^(?:購物清單|採買清單)(?:加|新增|寫|放)?(?:上|入)?[:：\s]*(?!(?:的|都|全部)*買(?:好|完|到|齊))(.+)$/.exec(s); if (m && tidy(m[1])) return { args: { text: tidy(m[1]) }, score: 0.94 };
  // 「衛生紙快沒了」「咪咪的飼料吃完了」：要補貨。冰箱裡有的由 useFood 先扣掉
  const low = /^(?:家裡(?:的)?|我(?:們)?家(?:的)?)?(?:(?:都|已經|好像)*(?:快)?沒(?:有)?(.{1,8}?)|(.{1,12}?)(?:都|已經|好像)*(?:(?:快|要|差不多)+(?:用|吃|喝|沒)?(?:完|沒有?|光|不夠)|(?:用|吃|喝)(?:完|光)|見底|不夠|沒))了?[。！!]?$/.exec(s), said = low && (low[1] || low[2]);
  if (said && /了|見底|不夠/.test(s)) { const pet = supplyNamed(said), what = pet ? pet.title : tidy(said.replace(/^.{1,6}的/, '')); if (pet || (what.length < 9 && known(what) >= 0.5)) return { args: { text: what }, score: 0.87 }; }
  // 只說「買牛奶」：清單正在用的人才放進清單，其他人照平常記成待辦，免得在待辦裡找不到
  const b = using() && /^(?:記得|要|需要|幫我|該|等等|順便)?(?:去)?買(?!了)(.+)$/.exec(s); return b && s.length < 40 && known(tidy(b[1])) >= 0.5 && !/[點:：]\d|明天|後天|下午|早上|晚上|禮物|股票|機票/.test(s) ? { args: { text: tidy(b[1]) }, score: 0.86 } : null;
}
/** 「買了衛生紙」「牛奶買到了」「清單上的都買好了」：清單上真的有才算 */
export function bought(t) {
  const s = tidy(t.trim()); if (!wants.all().some((w) => !w.done || /清單/.test(s)) || /[嗎？?]|\d+\s*(?:元|塊)|\$/.test(t)) return null;
  if (/^(?:我)?(?:把)?(?:購物|採買)?清單(?:上|裡)?(?:的)?(?:東西)?(?:都|全部?)?買(?:好|完|到|齊)?(?:了)?$|^(?:東西|要買的)(?:都|全部?)買(?:好|完|到|齊)$/.test(s)) return { args: {}, score: 0.93 };
  const m = /^(?:我)?(?:今天|剛剛?|剛才|已經)*(?:[在去]\S{1,8}?)?買(?:好|到|完)?了?(?!菜單)(.{1,40})$/.exec(s), n = /^(.{1,40}?)(?:都|已經)*買(?:好|到|完|齊)?(?:了)?$/.exec(s), what = (/了/.test(t) && ((m && m[1]) || (n && n[1]))) || ''; if (!what) return null;
  return wantsNamed(what).some((w) => !w.done) ? { args: { items: what }, score: 0.93 } : null;
}
export function recipe(t) { if (t.length < 24 || !/材料|食材|作法|做法|步驟/.test(t)) return null; const r = readRecipe(t); return r.items.length > 1 && r.steps.length ? { args: { text: t }, score: r.found ? 0.93 : 0.7 } : null; }
export function meal(t, ctx) {
  const m = /(早餐|午餐|中午|晚餐|晚上|今晚).{0,2}(?:要)?(?:吃|煮|做|改成)(?!什麼|啥|掉|完)(.+)$/.exec(t.trim()); if (!m) return null; const title = tidy(m[2]), own = recipes.all().find((r) => r.title === title || (title.length > 1 && r.title.includes(title)));
  if (!title || title.length > 16) return null; const date = ctx?.date || whenIn(t);
  return { args: { title: own?.title || title, date, meal: /早/.test(m[1]) ? 'breakfast' : /午/.test(m[1]) ? 'lunch' : 'dinner' }, score: own ? 0.9 : 0.66 };
}
function whenIn(t) {
  const now = new Date(), d = new Date(now), w = /(?:下?下?(?:週|禮拜|星期))([一二三四五六日天])/.exec(t); if (/後天/.test(t)) d.setDate(d.getDate() + 2); else if (/明天|明晚/.test(t)) d.setDate(d.getDate() + 1);
  else if (w) { const to = '一二三四五六日'.indexOf(w[1] === '天' ? '日' : w[1]), cur = (now.getDay() + 6) % 7; d.setDate(d.getDate() + to - cur + (/下/.test(w[0]) ? 7 : to < cur ? 7 : 0)); }
  return d.toLocaleDateString('sv');
}
