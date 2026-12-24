// 聽不懂、沒把握的時候：給兩三個最接近、而且真的做得到的改法，讓人自己按。
import { THEMES } from '../../../../genesis/theme.mjs';
import { applyOps } from '../ops.mjs';
import { guessField, lookIn } from '../words.mjs';
import { mainTable, hasComp, hasPage } from '../pages.mjs';
import { bare, CUT, find, fieldIn, quote, homeList, pageIn, mainPages, choosable } from './spot.mjs';
import { fieldChange, pageChange, remindChange, searchChange } from './changes.mjs';
import { luckChange, doneChange } from './button.mjs';
import { showAs } from './look.mjs';

const VERB = /^(?:記一下|記下|記錄|記|可以|能不能|能|要|想|讓|把|將|在|它|這個|應用|App|加入|加上|加個|加|新增|增加|添加|多一?|有|弄|做|放|幫|我|一|個|點|些|新的?|的)+/i, TAIL = /(?:的?(?:功能|地方|東西|樣子|感覺|設定|按鈕|頁面|頁|欄位))?(?:嗎|吧|呢|啦|喔|了)?$/, FEEL = /好看|漂亮|可愛|質感|風格|顏色|配色|靈魂|氣氛|溫度|個性|活力|有感|醜|無聊|特別|溫暖|清爽|一樣$|風$/, ADDS = /加|多|新增|增加|補|要有|記|欄|頁/;
const theme = (id) => ({ icon: 'palette', title: `換成${quote(THEMES.find((t) => t[0] === id)[1])}`, sub: '整個應用的顏色', ops: [{ op: 'theme', value: { id } }] }), text = (value, title, icon, sub) => ({ icon, title, sub, ops: [{ op: 'theme', value }] });
/** 句子裡的那個東西：去掉「可以幫我加一個…的功能」 */
export const thingIn = (s) => { const w = bare(s).replace(VERB, '').replace(TAIL, '').trim(); return [...w].length >= 1 && [...w].length <= 8 && !/[，。？?]/.test(w) ? w : ''; };
function* guesses(spec, s) {
  const t = mainTable(spec), word = thingIn(s), hit = t && fieldIn(spec, s), page = pageIn(spec, s), cut = CUT.test(s);
  if (cut) { const x = word && find(spec, word); if (x?.kind === 'field') yield { icon: 'trash-2', title: `拿掉${quote(x.table.name)}的${quote(x.name)}`, sub: '已經填的內容會留著，加回來就看得到', risky: true, ops: [{ op: 'dropField', table: x.table.id, id: x.o.id }] }; if (hit) yield { icon: 'trash-2', title: `拿掉${quote(hit.t.name)}的${quote(hit.f.name)}`, sub: '已經填的內容會留著，加回來就看得到', risky: true, ops: [{ op: 'dropField', table: hit.t.id, id: hit.f.id }] }; if (page && mainPages(spec).length > 1 && page !== mainPages(spec)[0]) yield { icon: 'trash-2', title: `拿掉${quote(page.title)}頁`, sub: '這一頁的畫面不見，資料還在', ops: [{ op: 'dropPage', id: page.id }] }; return; }
  if (FEEL.test(s)) for (const id of ['taro', 'matcha', 'berry', 'caramel']) if (id !== spec.theme.id && id !== lookIn(s)) yield theme(id);
  if (/字|看不清|老花/.test(s) && !spec.theme.size) yield text({ size: 'l' }, '字大一點', 'type', '每一頁的字一起換，版面不動'); if (/擠|亂|密|鬆|空/.test(s)) yield text({ dense: false }, '排得鬆一點', 'rows-3');
  if (/抽|隨機|決定|挑|選一/.test(s) && t && !hasComp(spec, 'lots', 'wheel')) yield luckChange(spec, t, s); if (/完成|標|勾|打卡/.test(s) && t) yield doneChange(spec, t);
  if (/提醒|通知|忘|記得|每天|每週/.test(s)) yield remindChange(spec, s); if (/找|搜|查/.test(s) && t) yield searchChange(spec, t);
  if (/統計|圖|數據|分析|趨勢/.test(s) && t && !hasPage(spec, 'stats')) yield pageChange(spec, 'stats', {}); if (/日期|時間|行程|哪天/.test(s) && t && !hasPage(spec, 'calendar')) yield pageChange(spec, 'calendar', {});
  if (hit && word && !choosable(hit.f)) { const at = homeList(spec, hit.t); if (at && ['cards', 'list'].includes(at.n.type)) yield { icon: 'text-cursor-input', title: `${at.n.type === 'cards' ? '卡片' : '清單'}上寫出${quote(hit.f.name)}`, sub: `在${quote(at.screen.title)}`, ops: [{ op: 'node', id: at.n.id, patch: { props: { sub: `{{item.${hit.f.id}}}` } } }] }; }
  const from = s.match(/^(?:把|將)?(.{1,8}?)(?:改成|改為|換成|變成|要|的)/)?.[1], known = word && find(spec, word), noun = /改成|改為|換成|變成/.test(s) ? from && !find(spec, from) && guessField(from, { strict: true }) : word && !known && !FEEL.test(word) && !/^(?:改|換|變|移|排|怎|為|更|很|太|不)|給|讓|可以/.test(word) && (ADDS.test(s) || guessField(word, { strict: true })) ? guessField(word) : null;
  if (noun && t) yield fieldChange(spec, t, noun); if (noun) yield pageChange(spec, 'note', { title: noun.name });
  if (/卡片|清單|排版|版面|列表/.test(s) && t) { const now = homeList(spec, t)?.n.type; yield showAs(spec, t, now === 'cards' ? 'list' : 'cards'); }
}
/** (規格, 一句話, [規則猜到但沒把握的]) → 最多三個改法。套得上去、真的有改到東西的才列 */
export function nearOf(spec, s, unsure = []) {
  const out = [], was = JSON.stringify(spec); for (const c of [...unsure, ...guesses(spec, s)]) { if (!c?.ops || out.some((x) => x.title === c.title)) continue; const r = applyOps(spec, c.ops); if (r.skipped.length || JSON.stringify(r.spec) === was) continue; const { sure, field, ...rest } = c; out.push(rest); if (out.length === 3) break; } return out;
}
