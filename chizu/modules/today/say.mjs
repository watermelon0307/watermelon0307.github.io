// 聽懂跟首頁有關的句子。一定要提到首頁、版面或小工具才接；「首頁設計稿週三交」這種是待辦，不是要改首頁。
import { findLayout, findWidgets } from './words.mjs';
import { onBoard } from './home.mjs';

const HOME = '(?:(?:我的)?(?:首頁|主頁|今日頁面?|今天頁面?)(?:上面|裡面|上|裡)?的?)', OFF = '(?:拿掉|拿走|拿下來|移除|移掉|刪掉|刪除|去掉|撤掉|收起來|收掉|關掉|隱藏|不要了?)', W = '(?:的?小工具|的?卡片|的?區塊)?', END = '(?:好了|就好|一下)?';
const SPOT = '最[上下前後](?:面|方|頭)?|最?底下|最?底部|開頭|頂端|結尾|第.{1,2}(?:個|格|位)|.{1,10}?的?(?:前面|後面|上面|下面|旁邊)', TO = '(?:移到|移動到|放到|放在|搬到|挪到|排到|排在|擺到|擺在|換到)', PUT = '(?:加上|加入|加|放上|放|擺上|擺|新增|增加|多加|多放|多|顯示)', ONE = '(?:一?[個塊張]|幾個)?(?:新的)?', NAME = '[「『]?(?<name>[^「」『』，,。：:]{1,12}?)[」』]?', LAY = '[「『]?(?<lay>[^「」『』，,。：:]{1,12}?)[」』]?', SET = '(?:(?:的)?(?:版面|模式|那一?套|排法|配置|首頁))';
const re = (s) => new RegExp(`^${s}$`);
const tidy = (s) => String(s || '').trim().replace(/[。.!！?？~～\s]+$/, '').replace(/^(?:芝芝[，,\s]*)?(?:可不可以|可以|能不能|請|麻煩|拜託)?你?(?:幫我|幫忙|替我)?(?:我(?:想要?|要))?\s*(?:幫我)?/, '').replace(/(?:嗎|吧|好嗎|謝謝|喔|啊)$/, '').trim();
const first = (t, list) => { for (const r of list) { const m = r.exec(t); if (m) return m.groups || {}; } return null; };
const short = (s, n = 6) => [...String(s || '')].length <= n;

// ---------- 版面 ----------
const NO = '(?<no>不要|不用|別|停止|關掉|關閉|取消)', TIME = '(?:(?:依|依照|照|跟著|隨著?|看)?(?:時間|時段)(?:來)?)?', TURN = '自動(?:切換|更換|換|變)(?:版面)?';
const AUTO = [re(`(?:把)?(?:${HOME}|${HOME}?版面)(?:要|幫我|改成)?${NO}?(?:再)?${TIME}${TURN}`), re(`(?:${NO}|打開|開啟)${HOME}版?面?的?${TIME}${TURN}`), re(`(?:把)?${HOME}版?面?的?${TIME}${TURN}(?:打開|開啟|${NO})`), re(`${HOME}版?面?(?:依照?|照|跟著|隨著?)(?:時間|時段)(?:變|換|切換|走)`)];
const RESET = [re(`(?:把|將)?${HOME}(?:版面)?(?:恢復|還原|回復|重設|重置|變回|改回)(?:成|到|為)?(?:原本|預設|原來|一開始|原始)?(?:的)?(?:排法|樣子|版面|設定|配置)?`)];
const RENAME = [re(`(?:把|將)?${HOME}(?:版面)?的?${LAY}(?:的)?(?:這個)?(?:版面|模式)?(?:改名|改叫|重新命名|更名)(?:叫做?|成|為)?${NAME}`), re(`(?:把|將)?${LAY}(?:的)?(?:這個)?(?:首頁)?版面(?:改名|改叫|重新命名|更名)(?:叫做?|成|為)?${NAME}`)];
const DROP = [re(`(?:把|將)?${HOME}?${LAY}(?:的)?(?:這個)?(?:首頁)?(?:版面|模式)(?:刪掉|刪除|移除|拿掉|不要了)`), re(`(?:刪掉|刪除|移除|拿掉)${HOME}?${LAY}(?:的)?(?:這個)?(?:首頁)?版面`)];
const WITH = '(?:[，,]?\\s*(?:裡面)?(?:要|只)?(?:放|有|包含)(?<list>.+))?';
const MAKE = [re(`(?:在)?${HOME}(?:新增|建立|加|多|做|弄|存)(?:一?[個套])?新?的?版面(?:叫做?|名叫|名字[叫是]|[：:])?${NAME}${WITH}`), re(`(?:新增|建立|加|做|弄|多|另存|存)(?:成)?(?:一?[個套])?新?的?(?:叫做?|名叫)?${NAME}(?:的)?首頁(?:的)?版面${WITH}`), re(`(?:新增|建立|加|做|弄|多|另存|存)(?:成)?(?:一?[個套])?新?的?首頁(?:的)?版面(?:叫做?|名叫|名字[叫是]|[：:])${NAME}${WITH}`)], MAKE_ANY = re(`(?:在)?${HOME}?(?:新增|建立|加|多|做|弄)(?:一?[個套])?新?的?(?:首頁)?(?:的)?版面`);
const GO = '(?:換成|換到|換回到?|切換到|切換成|切換回|切到|切成|切回|切換|改成|改用|改回|變成|變回|回到|用)', SWITCH = [re(`(?:把|將)?${HOME}(?:版面)?${GO}${LAY}${SET}?${END}`), re(`${GO}${LAY}(?:的)?(?:首頁版面|首頁|版面)${END}`), re(`${LAY}(?:的)?(?:首頁版面|版面)`)];

// ---------- 小工具 ----------
const X = '(?<x>[^，,。：:？?]{1,24}?)', AT = `(?<to>${SPOT})?`;
const ADD = [re(`(?:在|往)?${HOME}${AT}(?:再|多|幫我)?${PUT}${ONE}(?<size>[大中小])?(?:的|型的?|號的?)?${X}${W}(?:上去|進去|進來)?`), re(`(?:把|將)?${ONE}${X}${W}(?:加到|放到|放在|加進|加在|加|放進|釘到|釘在|擺到|擺在|顯示在|移到)${HOME}${AT}`), re(`(?:在)?${HOME}(?:可以)?看到${X}${W}`), re(`${PUT}${ONE}${X}(?:的)?小工具(?:到|在)?${HOME}?`)];
const TAKE = [re(`(?:把|將)?${X}${W}從${HOME}${OFF}`), re(`(?:把|將)?${HOME}${X}${W}(?:給我)?${OFF}`), re(`(?:拿掉|移除|去掉|刪掉|收起|隱藏|不要(?:顯示|放)?)${HOME}${X}${W}`), re(`${HOME}(?:不要|不用|別)(?:再)?(?:顯示|放|有|出現|看到)?${X}${W}了?`), re(`(?:把|將)?${X}(?:的)?小工具${OFF}`)];
const UP = '(?<up>放大|變大|加大|弄大|調大|改大|拉大)', DOWN = '(?<down>縮小|變小|改小|弄小|調小)', BIT = '(?:到最大|到最小)?(?:一?點點?|一些|一號|一級)?', EXACT = '(?:改成|變成|換成|調成|設成|設為|改用|用|要)(?<size>[大中小])(?:的|號的?|型的?|尺寸|等)*';
const SIZE = [UP, DOWN].flatMap((g) => [re(`(?:把|將)?${HOME}(?:把|將)?${X}${W}${g}${BIT}`), re(`${g}${HOME}${X}${W}`), re(`(?:把|將)?${X}(?:的)?小工具${g}${BIT}`)]).concat(re(`(?:把|將)?${HOME}(?:把|將)?${X}${W}${EXACT}`), re(`(?:把|將)?${X}(?:的)?小工具${EXACT}`));
const WAY = '(?<to>(?:往|向)[上下前後](?:移|挪|搬)?(?:一?[格個位點])?)', MOVE = [re(`(?:把|將)?${X}${W}${TO}${HOME}(?<to>${SPOT})`), re(`(?:把|將)?${HOME}(?:把|將)?${X}${W}${TO}(?<to>${SPOT})`), re(`(?:把|將)?${HOME}(?:把|將)?${X}${W}${WAY}`), re(`(?:把|將)?${X}(?:的)?小工具(?:${TO}(?<to>${SPOT}))`)];

// ---------- 看 ----------
const ASK_LAYOUT = [re(`${HOME}(?:有|可以換|能換)(?:成)?(?:哪些|什麼|幾[種個套])${SET}?`)], ASK_MORE = [re(`${HOME}(?:還|另外)?(?:可以|能)(?:再)?(?:放|加|擺)(?:上去)?(?:哪些|什麼|啥)(?:小工具|東西)?`), re('(?:有|還有)(?:哪些|什麼)小工具(?:可以|能)?(?:放|加|擺|選|挑)?(?:在|到)?(?:首頁)?(?:上)?'), re('(?:還)?(?:可以|能)(?:放|加)(?:哪些|什麼)小工具(?:在|到)?(?:首頁)?')], ASK_NOW = [re(`(?:看|看看|看一下|列出)?${HOME}(?:現在|目前)?(?:有|放了|擺了|顯示)(?:哪些|什麼|幾個)(?:小工具|東西|卡片)?`), re(`${HOME}(?:現在|目前)?長(?:什麼|怎)樣子?`), re(`(?:看|看看|看一下|列出)${HOME}小工具`)];
const ASK_FOR = [re(`(?:有沒有|有)(?<x>[^，,。]{1,8}?)(?:的)?小工具`), re(`${HOME}(?:可以|能|有沒有辦法)(?:放|加|顯示|看到?)(?<x>(?!哪些|什麼|啥)[^，,。]{1,8}?)`)];

const names = (x) => String(x).split(/[、，,]|跟|和|還有|以及/).filter(Boolean), known = (x, pool) => names(x).every((w) => findWidgets(w, pool).length);
const split = (x) => String(x).split(/[、，,]|(?:跟|和|還有|以及)(?=.)/).map((s) => s.trim()).filter(Boolean);
const hit = (args, score = 0.96, ask) => ({ args, score, ...(ask && { ask }) });
const on = (t) => /首頁|主頁|今[日天]頁/.test(t);

/** 句子 → { 工具名稱: 結果 }，一句只會落在一種 */
function hear(said) {
  const t = tidy(said); if (!/首頁|主頁|今[日天]頁|小工具|版面/.test(t) || [...t].length > 60) return null; let g;
  if ((g = first(t, AUTO))) return ['switch_home', hit({ auto: !g.no })];
  if (first(t, RESET)) return ['change_home', hit({ do: 'reset' })];
  if ((g = first(t, RENAME)) && (findLayout(g.lay) || on(t))) return ['rename_home_layout', hit({ layout: g.lay, name: g.name })];
  if ((g = first(t, DROP)) && !/新|小工具/.test(g.lay) && (findLayout(g.lay) || on(t))) return ['delete_home_layout', hit({ layout: g.lay })];
  if (on(t) && MAKE_ANY.test(t)) return ['add_home_layout', hit({}, 0.9, [{ field: 'name', text: '這個版面要叫什麼名字？' }])];
  if ((g = first(t, MAKE))) return ['add_home_layout', hit({ name: g.name, ...(g.list && { widgets: split(g.list) }) })];
  if (first(t, ASK_LAYOUT) && !/小工具/.test(t)) { if (/版面|模式|套|換/.test(t)) return ['home_widgets', hit({ what: 'layouts' })]; }
  if (first(t, ASK_NOW)) return ['home_widgets', hit({ what: 'board' })]; if (first(t, ASK_MORE)) return ['home_widgets', hit({ what: 'more' }, on(t) || /放|加|擺/.test(t) ? 0.96 : 0.8)];
  if ((g = first(t, SWITCH))) { const l = findLayout(g.lay); if (l) return ['switch_home', hit({ layout: g.lay })]; if (on(t) && /(?:模式|版面|那一?套)$/.test(t) && short(g.lay)) return ['switch_home', hit({ layout: g.lay }, 0.8)]; }
  const board = onBoard();
  if ((g = first(t, SIZE)) && (known(g.x, board) || on(t))) return ['change_home', hit({ do: 'resize', widgets: split(g.x), size: g.up ? 'bigger' : g.down ? 'smaller' : { 大: 'l', 中: 'm', 小: 's' }[g.size] }, known(g.x, board) ? 0.96 : short(g.x) ? 0.8 : 0.5)];
  if ((g = first(t, MOVE))) { if (known(g.x, board)) return ['change_home', hit({ do: 'move', widgets: split(g.x), to: g.to })]; if (on(t) && findWidgets(g.x).length) return ['add_home_widget', hit({ widgets: split(g.x), to: g.to })]; }
  if ((g = first(t, TAKE)) && !/^(?:有|多|加|放)/.test(g.x) && (known(g.x, board) || on(t))) return ['change_home', hit({ do: 'remove', widgets: split(g.x) }, known(g.x, board) ? 0.96 : short(g.x) ? 0.82 : 0.5)];
  if ((g = first(t, ASK_FOR)) && (/小工具/.test(t) || findWidgets(g.x).length)) return ['home_widgets', hit({ find: g.x }, 0.92)];
  if ((g = first(t, ADD))) { const k = known(g.x) || (on(t) && names(g.x).some((w) => findWidgets(w).length)); if (k ? on(t) || /小工具/.test(t) : (on(t) && short(g.x)) || (/小工具/.test(t) && on(t))) return ['add_home_widget', hit({ widgets: split(g.x), ...(g.size && { size: { 大: 'l', 中: 'm', 小: 's' }[g.size] }), ...(g.to && { to: g.to }) }, on(t) || k ? 0.96 : 0.82)]; }   // 說了首頁就是在排首頁，「首頁加喝水」不是喝了一杯
  return null;
}
const last = { t: null, r: null };
/** 每個工具都來問同一句，算一次就好 */
export const match = (name) => (text) => { if (last.t !== text) { last.t = text; last.r = hear(text); } return last.r?.[0] === name ? last.r[1] : null; };
