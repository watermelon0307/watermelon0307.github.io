// 找出文章裡的人名：抽待辦要知道「交給誰」，關鍵詞要把人名往後排（標籤不需要「佩君」）。
// 沒有人名辭典，靠寫法判斷：@某人、「出席：甲、乙」、小某／阿某／老某、姓＋稱謂、分工清單的「某某：做什麼」。
import { fold } from './hans.mjs';
import { tokens } from './seg.mjs';
import { isSurname, wordClass, isStop } from './lexicon.mjs';
import { parseLines, isListKind } from './lines.mjs';

export const ROLE_LABEL = /^\s*(?:出席者?|与会者?|与会人员|参加者?|参与者?|参加人员?|成员|组员|列席|主席|主持人?|记录人?|纪录人?|负责人?|联络人|同行|同行者|旅伴|嘉宾|来宾|讲者|讲师|attendees|participants|present|members|cc)\s*[:：]\s*/i;
const DUTY_LABEL = /^(?:分工|工作分配|任务分配|待办|待办事项|行动项目|行动|负责人?|action items?|to-?dos?|tasks?|next steps?|assignments?)[：:\s]*$/i;
const TITLE = '先生|小姐|女士|老师|医师|医生|教授|经理|主任|师傅|同学|律师|老板|组长|店长|学长|学姐|哥|姐|总|董|叔|姨|伯|桑';
const NICK = /^[小阿老][\p{Script=Han}]$/u;
const NOT_NICK = new Set('小心 小时 小型 小组 小孩 小说 小学 小费 小计 小型 小区 小菜 小吃 小雨 小火 小匙 小鸡 小狗 小猫 小鸟 小鱼 小物 小事 小路 小岛 小镇 小村 小巷 小屋 小步 小腿 小腹 小便 小考 小抄 小结 小节 小写 小数 小于 小麦 小米 小包 小卡 小图 小字 小标 小时 小组 阿姨 阿公 阿嬷 阿伯 阿婆 老师 老板 老家 老公 老婆 老人 老旧 老虎 老鼠 老鹰 老街 老屋 老店 老话 老爸 老妈 老实 老是 老了 小的 小了 小到 小于 老的 小声 小睡 小段 小块 小片 小瓶 小杯 小碗 小样 小众 小天 小弟 小妹 小姐 小姑 小叔 小暑 小雪 小寒 小满 小年 小熊 小红 小黄 小绿 小蓝 小白 小黑'.split(' '));
const COLOR_NICK = new Set(['小红', '小黄', '小绿', '小蓝', '小白', '小黑']); // 可能是人名、寵物名，也可能是「小黃瓜」的一半：要有其他證據
const ENGLISH_NAME = /^[A-Z][a-z]{1,14}$/;

// 沒看過的 2–4 字中文詞，或開頭大寫的英文單字，才可能是名字。
export function looksLikeName(raw) {
  const s = raw.trim(), f = fold(s);
  if (ENGLISH_NAME.test(s)) return !isStop(s);
  if (/^[\p{Script=Han}]{1,4}$/u.test(s)) {
    if (f.length === 1) return false;
    if (NOT_NICK.has(f) && !COLOR_NICK.has(f)) return false;
    if (NICK.test(f)) return true;
    const cls = wordClass(s);
    return cls === 'person' || (cls === null && !/[的了着过在是到得地不没有和就都也很要会能把被给跟与及或并而但因所这那我你他她它们个么什怎]/.test(f));
  }
  return /^[\p{Script=Han}]{1,4}[·・.][\p{Script=Han}]{1,6}$/u.test(s) || /^[A-Z][a-z]+(?: [A-Z][a-z]+){1,2}$/.test(s);
}

// → Map(名字 → 證據種類)。只收有把握的，寧可漏掉。
export function findPeople(text, lines = parseLines(text)) {
  const src = String(text ?? ''), out = new Map();
  const add = (name, why) => { const n = name.trim(); if (n && !out.has(n)) out.set(n, why); };
  for (const m of src.matchAll(/(^|[^\w@.])@([\p{L}\p{N}_]{1,20})/gu)) add(trimName(m[2]), 'mention');
  let duty = false;
  for (const l of lines) {
    const f = fold(l.content), role = ROLE_LABEL.exec(f);
    if (role) for (const n of l.content.slice(role[0].length).split(/[、,，;；/&]|\s+和\s*|\s+and\s+|\s{2,}/)) { const name = n.replace(/[（(].*?[)）]/g, '').trim(); if (looksLikeName(name)) add(name, 'role'); }
    if (l.kind === 'heading' || l.kind === 'text') duty = DUTY_LABEL.test(f.trim()) || (duty && l.kind !== 'heading' && !!l.content.trim());
    const own = isListKind(l.kind) && duty && /^([^\s：:，,、]{1,12})\s*[：:]\s*\S/.exec(l.content);
    if (own && looksLikeName(own[1])) add(own[1], 'duty');
  }
  const f = fold(src);
  for (const t of tokens(src)) {
    const key = fold(t.text);
    if (t.type !== 'word') continue;
    if (NICK.test(key) && !NOT_NICK.has(key) && !t.cls) add(t.text, 'nick');
  }
  for (const m of f.matchAll(new RegExp(`(\\p{Script=Han})(${TITLE})(?![\\p{Script=Han}]?节)`, 'gu'))) {
    if (!isSurname(m[1]) || (m[2].length === 1 && !/[\s，、。：@]|^$/.test(f[m.index - 1] || ''))) continue;
    add(src.slice(m.index, m.index + m[0].length), 'title');
  }
  return out;
}

// 「@阿哲週五前把…」後面黏著內文時，只取像名字的那一段。
function trimName(raw) {
  if (/^[A-Za-z0-9_]+/.test(raw)) return /^[A-Za-z0-9_]+/.exec(raw)[0];
  const list = tokens(raw);
  if (NICK.test(fold(raw).slice(0, 2)) && !NOT_NICK.has(fold(raw).slice(0, 2))) return raw.slice(0, 2);
  return list[0] && list[0].text.length > 1 ? list[0].text : raw.slice(0, Math.min(raw.length, 3));
}
