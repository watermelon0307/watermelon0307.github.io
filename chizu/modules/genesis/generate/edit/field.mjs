// 欄位：加一欄、換種類、幾分制、必填、預設、單位、不能重複。
import { SOUND, FILM, SOLID } from '../../templates/kit.mjs';
import { finishOf } from '../../../../genesis/stamp.mjs';
import { guessField, splitNouns, pageKind, same } from '../words.mjs';
import { ownTables, mainTable } from '../pages.mjs';
import { quote, bare, clean, esc, CUT, find, fieldIn, fieldNamed, tableIn, nounsOf } from './spot.mjs';
import { fieldChange, pageChange, searchChange, numberOf } from './changes.mjs';

// [怎麼說, 種類, 白話]
const TYPES = [['下拉(?:式)?(?:選單)?|選單|單選|選擇題|選項|(?:用)?選的', { type: 'select' }, '下拉選單'], ['複選|多選|可複選|(?:可以)?選(?:好幾|很多|多|幾)個', { type: 'multi' }, '複選'], ['純?數字|數值|整數', { type: 'number' }, '數字'], ['(?:短|純|一行)?文字|一行字', { type: 'text' }, '文字'], ['長文字?|長一點的?文字|多行文字|一大段(?:文|字|文字)?|段落', { type: 'longtext' }, '長文'], ['日期|日子|選日期', { type: 'date' }, '日期'], ['時間|時刻|幾點', { type: 'time' }, '時間'], ['評分|打?星星|星等', { type: 'rating', max: 5 }, '評分'], ['勾選框?|打勾|勾勾|核取方塊|是非|開關', { type: 'check' }, '勾選'], ['圖片|照片|相片|圖', { type: 'image' }, '圖片'], ['網址|連結', { type: 'url' }, '網址'], ['金額|價錢|價格|錢', { type: 'currency' }, '金額'], ['標籤', { type: 'tags' }, '標籤'], ['進度條?|百分比', { type: 'progress' }, '進度'], ['檔案|附件', { type: 'file' }, '檔案'], ['錄音|聲音|語音|音檔', { type: 'file', accept: SOUND }, '聲音'], ['影片', { type: 'file', accept: FILM }, '影片'], ['3D ?(?:模型)?', { type: 'file', accept: SOLID }, '3D 模型'], ['電話|手機', { type: 'phone' }, '電話'], ['信箱|e-?mail', { type: 'email' }, '信箱'], ['地點|位置|座標', { type: 'location' }, '地點'], ['顏色|色票', { type: 'color' }, '顏色']].map(([re, def, name]) => ({ re: new RegExp(`^(?:${re})$`, 'i'), def, name }));
export const typeIn = (w) => TYPES.find((t) => t.re.test(String(w || '').trim())) || null;
const KIND = '下拉式?選單|下拉|選單|單選|複選|多選|數字|文字|長文|日期|時間|評分|星星|勾選|打勾|圖片|照片|網址|連結|金額|標籤|進度|檔案|錄音|聲音|語音|影片|3D ?模型|電話|信箱|地點|顏色';

// 認不得、但看字尾就知道是在記一項資料的
const LIKE = /[^，]{1,6}(?:編號|代號|號碼|型號|序號|人|者|商|員|師|名|國家|語言|版本|規格|尺寸|公司|廠牌|產地|口味|材質)$|^(?:編劇|監督|製作|原作|主唱|樂團|作曲|作詞|譯者|產地|口味|材質|尺寸|版本|語言|國家|公司)$/;
/** 要加的東西一個一個看：搜尋、頁、欄位。sure 是「聽得很清楚」，沒把握的交給模型或變成建議 */
export function addThings(spec, t, nouns, { whole = false, field = false, sure = false, def = null } = {}) {
  const out = [], known = (n) => /搜尋/.test(n) || pageKind(n) || guessField(n, { strict: true }) || LIKE.test(n), some = sure || nouns.length > 1 && nouns.some(known);
  for (const raw of nouns) {
    const noun = bare(raw).replace(/^(?:一|個|兩|新的|自己的|的|叫做?)+(?=.{2,})/, ''), kind = !field && pageKind(noun), name = noun.replace(/的?(?:頁面|分頁|頁|功能)$/, '');
    if (!field && /搜尋/.test(noun)) { out.push((t && searchChange(spec, t)) || { have: '本來就可以搜尋' }); continue; }
    if (!field && (whole || kind)) { out.push(pageChange(spec, kind || 'note', { title: [...name].length <= 10 && name ? name : undefined, table: t || undefined })); continue; }
    const f = t && (def ? { ...def, id: def.id || '', name: noun } : guessField(noun) || (field && [...noun].length <= 12 ? { id: '', name: noun, type: 'text' } : null)), had = f && t.fields.find((x) => same(x.name, f.name)); if (had) out.push({ have: `${quote(t.name)}已經有${quote(had.name)}了` }); else if (f) out.push({ ...fieldChange(spec, t, f), sure: some || !!known(noun) });
  } return out.length ? out : null;
}
const V = '(?:加上?|加入|加個|新增|增加|添加|多(?:加|了|出)?|補上?|建立|弄|來)(?:一|兩|幾)?(?:個|欄|項|種|格)?(?:新的?)?';
const CALLED = new RegExp(`^(.*?)${V}\\s*(${KIND})?(?:的)?(?:欄位?|格子)\\s*(?:，|：|:|是|叫做?|名叫|名稱(?:是|叫)|用?來?(?:放|記|寫|填)|放|記|寫|填)?\\s*(.+)$`), NAMED = new RegExp(`^(.*?)${V}\\s*(?:叫做?|名叫|名為)(.+?)的?(${KIND})?(?:的)?(?:欄位?|格子)$`), PLAIN = new RegExp(`^(.*?)${V}\\s*(.+?)(?:的|這個|這一)?(?:欄位|欄|格子)$`), TYPED = new RegExp(`^()(${KIND})(?:的)?欄位?(?:叫做?|名叫|是|：|:)?\\s*((?!位|移|搬|排|放|改|換|拿|刪|不|裡|可以|要|有|變|最).+)$`), LINE = /^(.*?)(?:多|加|新增|增加|再加|多加)(?:上|了|個)?一個?(?:欄位?|格子?)\s*(?:叫做?|是|：|:|來?(?:放|記|寫|填))?(.+)$/, FIELDS = /^(?:.{0,8}的)?欄位(?:裡)?(?:再|也|還|要)*(?:加上?|多|新增|增加|有)(?:一|兩)?(?:個|項)?(.+)$/;
/** 「加一個欄位叫導演」「新增導演欄」「加一個數字欄位叫重看次數」 */
function explicit(s, spec) {
  if (!/欄|格/.test(s) || CUT.test(s) || /改|換|必填|卡片|一排|分欄|風格|格式/.test(s)) return null; const t = tableIn(spec, s); if (!t) return null;
  const a = s.match(NAMED), b = !a && s.match(PLAIN), c = !a && !b && (s.match(CALLED) || s.match(TYPED)), d = !a && !b && !c && (s.match(LINE) || s.match(FIELDS)), kind = typeIn(a ? a[3] : c ? c[2] : ''), rest = a ? a[2] : b ? b[2] : c ? c[3] : d ? d.at(-1) : ''; if (!rest) return null;
  const tick = rest.match(/^(?:可以|能夠?|要能|用來)?(?:打勾|勾選|勾)(.+)$/); if (tick) return addThings(spec, t, nounsOf(tick[1]), { field: true, sure: true, def: { type: 'check' } });
  const nouns = nounsOf(rest.replace(/^(?:可以|能夠?|要能|用來|專門)(?:記|寫|填|放|選|上傳)?/, '')); if (!nouns.length) return null; if (!kind) return addThings(spec, t, nouns, { field: true, sure: true });
  return nouns.map((name) => { const had = t.fields.find((x) => same(x.name, name)); return had ? { have: `${quote(t.name)}已經有${quote(had.name)}了` } : { ...fieldChange(spec, t, { id: '', name, ...structuredClone(kind.def), ...(['select', 'multi'].includes(kind.def.type) ? { options: [], hint: `接著說「${name}多一個選項叫…」就能放選項` } : null) }), sure: true, field: name }; });
}
/** 「加一個付款方式的下拉選單」：說了用什麼填 */
const CONTROL = new RegExp(`^(.*?)${V}\\s*(.+?)的(下拉式?選單|下拉|選單|單選|複選|多選|勾選框?|打勾|日期欄?)$`);
function control(s, spec) { const m = !CUT.test(s) && s.match(CONTROL), kind = m && typeIn(m[3]), t = kind && tableIn(spec, s); if (!t) return null; return nounsOf(m[2]).flatMap((name) => { const f = guessField(name, { strict: true }); return addThings(spec, t, [name], { field: true, sure: true, def: f?.type === kind.def.type ? { ...f, name } : { ...structuredClone(kind.def), ...(['select', 'multi'].includes(kind.def.type) ? { options: [], hint: `接著說「${name}多一個選項叫…」就能放選項` } : null) } }); }); }
/** 「可以拍發票」「能附上收據」 */
function attach(s, spec) {
  const m = !CUT.test(s) && s.match(/^(?:.{0,6}?)(?:可以|能夠?|要能|要可以|想要?|要)?(拍攝?|拍下|上傳|附上?|貼上?|夾帶?)(?:一張|幾張|一個|幾個)?([^，]{1,8}?)$/), t = m && tableIn(spec, s); if (!t || /頁|按鈕|網站|雲端/.test(s)) return null; const name = bare(m[2]).replace(/^照$/, '照片'), f = guessField(name, { strict: true });
  return addThings(spec, t, [name], { field: true, sure: true, def: f && ['image', 'file', 'url'].includes(f.type) ? f : /拍|貼/.test(m[1]) || /照|圖/.test(name) ? { type: 'image' } : { type: 'file' } });
}
/** 「每部作品要能記導演」「作品要有導演」「記錄導演」 */
function each(s, spec) {
  if (CUT.test(s) || /改|換|幾(?!張|個)|多少|平均|圖$|圖表|按鈕|提醒|通知|顯示|卡片|排/.test(s)) return null; const names = ownTables(spec).flatMap((t) => [t.name]).map(esc).join('|');
  const m = s.match(new RegExp(`^(?:每(?:一)?(?:部|本|個|筆|次|張|件|首|位|隻|家|道|場|則|項|天|款|份|種|集)?(?:${names})?|(?:${names}))(?:裡面?|上面?)?((?:都|也|還|再|要|可以|能夠?|想|希望)*)(?:記錄|紀錄|記下|記上|記住|記|填寫|填上?|寫上|寫下|寫|加上|加|放上?|標上?|標記|存|附上?|帶|有)(?:得了|到)?(.+)$`)); if (m && (m[1] || /^每/.test(s))) return addThings(spec, tableIn(spec, s), nounsOf(m[2]), { sure: true });
  const n = s.match(/^(?:想|要|可以|能夠?|能|也|還|再)*(?:記錄|紀錄|記下|記上|填寫?|寫下|寫上|標註|標記|記)(?:一下|上)?(.+)$/); if (!n || /每|今天|昨天|明天|^帳|^得|^事/.test(n[1])) return null; const nouns = nounsOf(n[1].replace(/^在哪(?:個|一個|一)?(.{1,6}?)(?:看|買|讀|聽|玩|吃)?的?$/, '$1')); return nouns.every((x) => [...bare(x)].length <= 8) ? addThings(spec, tableIn(spec, s), nouns, { sure: true }) : null;
}

const MAX = '一百|百|二十|十|七|五|三|100|20|10|7|5|3', FULL = new RegExp(`(?:滿分|最高|總分)?(?:是|為|改成|改為|換成|設成|用|變成|到|可以打到)?\\s*(${MAX})\\s*(?:分制|分為?滿分|分滿分|顆星(?:星)?|個星星|星制|級分?制?|分(?!鐘|類|享|組))`), TOP = new RegExp(`(?:滿分|最高|改成|改為|換成)(?:是|為|改成|改為|設成|用)?\\s*(${MAX})(?:分)?$`);
/** 幾分制：舊的分數要跟著換算，不然原本的滿分會變成不及格 */
function scale(s, spec) {
  const hit = fieldIn(spec, s, (f) => f.type === 'rating' || (f.type === 'number' && f.unit === '分' && f.max)); if (!hit) return null; const m = s.match(FULL) || s.match(TOP); if (!m) return null;
  const { f, t } = hit, max = { 百: 100, 一百: 100 }[m[1]] || numberOf(m[1]), was = f.max || 5; if (max === was) return [{ have: `${quote(f.name)}本來就是 ${max} 分滿分` }];
  const say = { 10: '十分制', 5: '五分制', 100: '百分制' }[max] || `${max} 分滿分`, k = max / was, one = Math.round(was * 0.8), to = +(one * k).toFixed(2); return [{ icon: 'star', title: `${quote(f.name)}改成${say}`, sub: `原本 ${was} 分滿分，打過的會${k > 1 ? `乘 ${+k.toFixed(2)}` : `除以 ${+(1 / k).toFixed(2)}`}（${one} 分變 ${to} 分）`, risky: true, ops: [{ op: 'scale', table: t.id, field: f.id, max }] }];
}
/** 換種類 */
function retype(s, spec) {
  const m = s.match(/^(?:把|將)?(.+?)(?:這一?欄|這個欄位|欄位)?(?:的(?:種類|類型|格式|型別))?(?:要|應該)?(?:改成|改為|換成|變成|改用|設成|改作|是|用)(?:一個|成)?(.+?)(?:的?(?:欄位|類型|格式|型別|種類|模式|方式|就好))?$/); if (!m) return null;
  const right = bare(m[2]), kind = typeIn(right) || typeIn(right.replace(/^(?:可以|用)/, '')), hit = kind && fieldNamed(spec, m[1]); if (!hit || (/是$/.test(s.slice(0, s.indexOf(m[2]))) && !/應該/.test(s))) return null; const { t, f } = hit;
  if (f.type === kind.def.type && (f.accept || '') === (kind.def.accept || '')) return [{ have: `${quote(f.name)}本來就是${kind.name}` }];
  return [{ icon: 'replace', title: `${quote(f.name)}改成${kind.name}`, sub: '已經填的會照新的種類轉，轉不過去的會空著', risky: true, ops: [{ op: 'field', table: t.id, field: { id: f.id, ...structuredClone(kind.def), ...(['select', 'multi'].includes(kind.def.type) ? { options: f.options || [] } : null) } }] }];
}
const MUST = /(?:必填|必須填|一定要填|一定要寫|不能(?:留空|空白|空著|不填|沒填))/, FREE = /(?:選填|不用填|不必填|不填也(?:可以|行|沒關係)|可以不填|可以(?:空白|留空|空著)|可填可不填|(?:不要|取消|不是|不用)必填)/;
function must(s, spec) {
  const free = FREE.test(s); if (!free && !MUST.test(s)) return null; const hit = fieldIn(spec, s); if (!hit) { const t = tableIn(spec, s); return t && s.includes(t.titleName) ? [{ have: `${quote(t.titleName)}本來就一定要填` }] : null; } const { t, f } = hit; if (!!f.required === !free) return [{ have: `${quote(f.name)}本來就${free ? '可以不填' : '一定要填'}` }];
  return [{ icon: 'asterisk', title: `${quote(f.name)}${free ? '可以不填' : '一定要填'}`, sub: free ? '空著也存得起來' : '以前空著的不動，之後新增、修改時要填', ops: [{ op: 'field', table: t.id, field: { id: f.id, required: !free } }] }];
}
function more(s, spec) {
  const once = /不能重複|不要重複|不可以重複|不重複/.test(s), def = s.match(/(?:的)?預設(?:值)?(?:是|為|填|用|選|改成|改為|設成)?(.+)$/), unit = s.match(/(?:的)?單位(?:是|為|用|改成|改為|換成|設成)(.{1,6})$/); if (!once && !def && !unit) return null; const hit = fieldIn(spec, unit ? s.slice(0, unit.index) : def ? s.slice(0, def.index) : s), t = hit?.t || tableIn(spec, s), f = hit?.f;
  if (once && t && (!f || s.includes(t.titleName))) return s.includes(t.titleName) ? [{ icon: 'fingerprint', title: `${quote(t.titleName)}不能重複`, sub: '新增一樣的會說跟哪一筆重複', ops: [{ op: 'patchTable', id: t.id, value: { titleUnique: true } }] }] : null; if (!f) return null;
  if (once) return [{ icon: 'fingerprint', title: `${quote(f.name)}不能重複`, sub: '新增一樣的會說跟哪一筆重複', ops: [{ op: 'field', table: t.id, field: { id: f.id, unique: true } }] }]; if (unit) return [{ icon: 'ruler', title: `${quote(f.name)}的單位用${quote(bare(unit[1]))}`, sub: '只換後面的字，數字不動', ops: [{ op: 'field', table: t.id, field: { id: f.id, unit: bare(unit[1]) } }] }];
  const want = bare(def[1]), o = f.options?.find((x) => same(x.name, want)); if (f.options && !o) return null; const value = f.type === 'date' ? (/今天|當天/.test(want) ? 'today' : null) : ['number', 'currency', 'rating', 'progress'].includes(f.type) ? (Number.isFinite(parseFloat(want)) ? parseFloat(want) : numberOf(want) || null) : f.type === 'check' ? /勾|是|要/.test(want) : o ? o.name : want; if (value === null) return null;
  return [{ icon: 'text-cursor-input', title: `${quote(f.name)}預設${quote(want)}`, sub: '新增時先幫你填好，已經記的不動', ops: [{ op: 'field', table: t.id, field: { id: f.id, def: value } }] }];
}

const ADD = /^(?:(.*?)(?:要可以|可以|要能夠?|能夠?|要有|也要|要|多了?|再)?)?(加上|加入|加個|加|新增|增加|添加|多一|多|建立|自訂|記錄|記|填|上傳|支援|顯示|要有|有)(.*)$/;
const FEEL = /(?:更|比較|看起來|感覺)[^，]{0,4}有|[^溫濕痛]感$|(?:氣氛|靈魂|溫度|個性|活力)$/;                // 說的是感覺，不是一個欄位
/** 剩下的「加…」：頁、搜尋、認得的欄位。認不得的東西不硬塞，標成沒把握 */
export function loose(s, spec) {
  const m = s.match(ADD); if (!m || CUT.test(s) || /^(?:卡片|清單|列表)|按鈕|一鍵|選項/.test(s) || (/圖表?$/.test(s) && !pageKind(s)) || FEEL.test(s)) return null; const subject = m[1] || '', rest = (m[3] || '').replace(/^(?:一|個|兩|新的|些)+(?=.)/, (x) => (/頁/.test(m[3]) ? x : '')), t = ownTables(spec).find((x) => (subject + rest).includes(x.name)) || mainTable(spec), whole = /^(?:一|個|兩|新的)*(?:分?頁|頁面)/.test(rest) || /頁$|頁面$/.test(rest);
  return addThings(spec, t, splitNouns(rest.replace(/^(?:一|個|兩|新的|些)*(?:分?頁|頁面)?(?:叫做?|名叫|：|:)?/, '')), { whole, sure: whole });
}
/** 「看完時自動填日期」 */
function stamp(s, spec) {
  if (!/自動/.test(s) || !/日期|哪天|哪一天|那天|時間/.test(s)) return null; const t = tableIn(spec, s); if (!t) return null; const p = finishOf(t); if (p && JSON.stringify(t.on || {}).includes(`"${p.date.id}":"{{today}}"`)) return [{ have: `${quote(p.date.name)}本來就會自動填` }];
  const f = t.fields.find((x) => ['select', 'status'].includes(x.type) && x.options?.some((o) => o.done)); if (!p && !f) return null; const verb = f?.options.find((o) => o.done)?.name.replace(/^已/, '') || '完成', add = p ? [] : [{ op: 'field', table: t.id, field: { id: 'finished', name: verb + '那天', type: 'date' } }];
  return [{ icon: 'calendar-check', title: `${verb}時自動填日期`, sub: p ? `填在${quote(p.date.name)}，自己填過的不動` : `多一欄${quote(verb + '那天')}，自己填過的不動`, ops: [...add, { op: 'stamp', table: t.id }] }];
}
/** 「把類型放到第一欄」「評分移到心得前面」 */
function order(s, spec) {
  const m = s.match(/^(?:把|將)?(.+?)(?:這一?欄|這個欄位|欄位)?(?:移|搬|排|放|調|拉)(?:到|在|去)?(?:(最前面?|第一(?:欄|個|格)|最上面?|開頭)|(最後面?|最後一(?:欄|個|格)|最下面?)|(.+?)(?:這一?欄|欄位)?(?:的)?(前面|後面|之前|之後|前|後|上面|下面))$/), hit = m && fieldNamed(spec, m[1]); if (!hit) return null; const { t, f } = hit, x = m[4] && fieldNamed(spec, m[4]); if (m[4] && (!x || x.t.id !== t.id || x.f.id === f.id)) return null;
  const rest = t.fields.filter((y) => y.id !== f.id), to = m[2] ? 0 : m[3] ? rest.length : rest.findIndex((y) => y.id === x.f.id) + (/後|下/.test(m[5]) ? 1 : 0); if (t.fields.indexOf(f) === to) return [{ have: `${quote(f.name)}本來就在那裡` }];
  return [{ icon: 'arrow-up-down', title: `${quote(f.name)}移到${m[2] ? '最前面' : m[3] ? '最後面' : `${quote(x.f.name)}${/後|下/.test(m[5]) ? '後面' : '前面'}`}`, sub: '表單和每一筆的內容都照這個順序', ops: [{ op: 'moveField', table: t.id, field: f.id, to }] }];
}
export default [control, attach, stamp, scale, must, more, order, retype];
export const adds = [explicit, each];
export const again = { find, clean };
