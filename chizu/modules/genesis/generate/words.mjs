// 從一句話認出欄位、頁面、長相。只收看得懂的，看不懂就交回去，不亂猜。
import { foldText } from '../../../core/find.mjs';
import { SOUND, FILM, SOLID } from '../templates/kit.mjs';
import { headOf, nameOf } from './head.mjs';

const O = (list) => list.map((t) => { const [name, color, done] = t.split('|'); return { id: name, name, color: color || 'gray', ...(done ? { done: true } : null) }; });
const STATE = O(['還沒|gray', '進行中|cheese', '完成|matcha|done']);
// [認得的說法, 欄位名（空的用原本說的）, 代號, 種類, 其他設定]
const KNOWN = [
  ['封面|海報|封面圖', '封面', 'cover', 'image'], ['照片|相片|圖片|圖|配圖', '照片', 'photo', 'image'], ['頭像|大頭照|大頭貼', '', 'face', 'image'], ['立繪|差分|立繪及差分|立繪和差分|設定圖|圖庫|圖集|插圖', '', 'art', 'image'], ['附件|檔案', '附件', 'file', 'file'],
  ['語音|錄音|音檔|聲音|配音|聲線|語音素材|聲音素材|語音檔|聲音檔', '', 'voice', 'file', { accept: SOUND }], ['影片|短片|影片檔|動畫影片|pv', '', 'video', 'file', { accept: FILM }], ['3D ?模型|3D|3D ?檔|三維模型|立體模型|模型|模型檔', '', 'model', 'file', { accept: SOLID }],
  ['負責的人|負責人|誰負責|誰做|執行人|指派給', '', 'owner', 'text'], ['認識的人|人物關係|角色關係|人際關係', '', 'ties', 'relation', { self: true }], ['景別|鏡頭大小', '景別', 'shot', 'select', { options: O(['遠景|sea', '全景|matcha', '中景|cheese', '近景|caramel', '特寫|strawberry']) }], ['運鏡|鏡頭運動|攝影機運動', '運鏡', 'move', 'select', { options: O(['固定|gray', '推|cheese', '拉|sea', '搖|matcha', '移|caramel', '跟|taro']) }], ['秒數|幾秒|秒|長度（秒）', '秒數', 'seconds', 'number', { unit: '秒' }],
  ['評分|評價|星等|星星|打分數|打星星|幾顆星|喜好度|推薦度', '評分', 'rating', 'rating', { max: 5 }], ['標籤|hashtag|tag|tags', '標籤', 'tags', 'tags'], ['分類|類別|種類|類型|主題', '', 'kind', 'tags'], ['屬性|流派|風格', '', 'type', 'tags'],
  ['狀態|進度狀態|完成狀態', '狀態', 'state', 'select', { options: STATE }], ['進度|完成度', '進度', 'progress', 'percent'], ['優先順序|優先度|重要性|急不急', '重要性', 'level', 'select', { options: O(['不急|gray', '一般|sea', '很急|strawberry']) }],
  ['心情|情緒', '心情', 'mood', 'select', { options: O(['很好|cheese', '普通|gray', '難過|sea']) }], ['天氣', '天氣', 'sky', 'select', { options: O(['晴|cheese', '多雲|gray', '雨|sea']) }], ['季節', '季節', 'season', 'select', { options: O(['春|strawberry', '夏|matcha', '秋|caramel', '冬|sea']) }], ['性別', '性別', 'gender', 'select', { options: O(['女|strawberry', '男|sea', '其他|taro']) }],
  ['星期|星期幾|禮拜幾', '星期', 'weekday', 'select', { options: O(['一', '二', '三', '四', '五', '六', '日']) }], ['餐別|哪一餐', '哪一餐', 'meal', 'select', { options: O(['早餐|cheese', '午餐|matcha', '晚餐|caramel', '宵夜|taro']) }], ['難度', '難度', 'hard', 'rating', { max: 5 }],
  ['價格|價錢|售價|單價|票價', '價格', 'price', 'currency'], ['金額|花費|費用|花了多少|花多少錢|多少錢', '金額', 'amount', 'currency'], ['成本', '成本', 'cost', 'currency'], ['預算', '預算', 'budget', 'currency'],
  ['喝水|喝水量|水量|幾杯水', '喝了幾杯', 'cups', 'number', { unit: '杯' }], ['數量|幾個|庫存|庫存量', '數量', 'qty', 'number'], ['次數|幾次', '次數', 'times', 'number'], ['頁數', '頁數', 'pages', 'number'], ['集數|幾集', '集數', 'episodes', 'number'], ['身高', '身高', 'height', 'number', { unit: 'cm' }], ['體重|重量', '', 'weight', 'number', { unit: 'kg' }], ['年齡|歲數|幾歲', '年齡', 'age', 'number'],
  ['時長|時數|長度|花多久|多久', '多久', 'minutes', 'duration'], ['生日', '生日', 'birthday', 'date'], ['期限|截止日|截止日期|截止|到期日|有效期限|保存期限', '期限', 'due', 'date'], ['日期|哪天|哪一天|時間|觀看日期|購買日期|紀錄日期', '日期', 'day', 'date', { def: 'today' }], ['幾點', '幾點', 'at', 'time'],
  ['連結|網址|網站', '連結', 'url', 'url'], ['電話|手機|手機號碼', '電話', 'phone', 'phone'], ['信箱|email|電子郵件|mail', '信箱', 'mail', 'email'], ['地點|地址|位置|在哪裡|店址|出現的地點|出沒地點', '地點', 'place', 'text'], ['收集到了沒|收集到了嗎|有沒有收集到|收集到沒', '收集到了', 'got', 'check'], ['座標|地圖位置', '地圖位置', 'spot', 'location'],
  ['作者', '作者', 'author', 'text'], ['導演', '導演', 'director', 'text'], ['出版社', '出版社', 'press', 'text'], ['演員|卡司', '演員', 'cast', 'tags'], ['品牌', '品牌', 'brand', 'text'], ['顏色|色碼', '顏色', 'color', 'color'], ['平台|來源', '', 'from', 'tags'],
  ['心得|感想|評論|短評', '', 'review', 'longtext'], ['備註|筆記|註記|附註', '', 'note', 'longtext'], ['簡介|介紹|描述|說明|內容|大綱|劇情', '', 'about', 'longtext'], ['個性|性格|能力|背景故事|背景|外貌|外觀|設定|世界觀', '', '', 'longtext'], ['食材|材料|作法|步驟|歌詞|台詞|名言', '', '', 'longtext'],
  ['最愛|收藏|我的最愛', '最愛', 'love', 'check'], ['完成|做完|買了|看完|讀完', '', 'done', 'check'], ['是否完成', '完成', 'done', 'check'], ['角色|人物', '', 'who', 'tags'], ['購買方式|付款方式|付款', '付款方式', 'pay', 'select', { options: O(['現金|gray', '刷卡|sea', '行動支付|matcha']) }]
].map(([re, name, id, type, more]) => ({ re: new RegExp(`^(?:${re})$`, 'i'), any: new RegExp(re, 'i'), name, id, type, more }));
const TAILS = [
  [/(日期|日子|期限|截止|到期|紀念日)$/, 'date'], [/(封面|海報|照片|劇照|合照|自拍|圖片|截圖|插圖|立繪|圖示)$/, 'image'], [/(價格|價錢|金額|費用|花費|成本|預算|薪水|收入|支出|存款)$/, 'currency'], [/(數量|次數|集數|頁數|人數|分數|歲數|年齡|身高|體重|重量|公里數|天數|組數|字數)$/, 'number'],
  [/(評分|星等|程度|喜愛度|滿意度)$/, 'rating', { max: 5 }], [/(網址|連結)$/, 'url'], [/(電話|手機)$/, 'phone'], [/(標籤|關鍵字|分類|類型|種類|屬性)$/, 'tags'], [/^(是否|有沒有)|了沒$|了嗎$/, 'check'], [/(語音|錄音|音檔|聲音|配音)(?:素材|檔案?)?$/, 'file', { accept: SOUND }], [/(影片|短片)檔?$/, 'file', { accept: FILM }], [/(?:3D|三維|立體) ?(?:模型)?檔?$/i, 'file', { accept: SOLID }], [/(心得|感想|介紹|簡介|故事|背景|描述|說明|內容|筆記|備註|大綱|設定|作法|能力|個性|經歷)$/, 'longtext'], [/(狀態)$/, 'select', { options: STATE }]
];
const NOT_FIELD = /^(東西|小工具|小東西|小程式|小軟體|資料|內容們|作品|項目|紀錄|功能|畫面|介面|事情|一切|所有|全部|它|他|這些|那些|自己|大家|朋友|使用者|應用|App|app|軟體|工具|系統|網站|程式|頁面|分頁|按鈕|名字|名稱|標題)$/;
const trim = (s) => String(s || '').replace(/[「」『』"'（）()【】]/g, '').trim();
const tidy = (s) => trim(s).replace(/^(?:每|各)(?:一)?(?:部|本|個|次|天|筆|位|張|件|首|隻|盆|家|道|場)/, '').replace(/^(?:一|幾|兩|三)?(?:個|種|項|些|份|欄|格)/, '').replace(/^.*的(?=.{1,8}$)/, '').replace(/(?:欄位|欄|這一欄|等等?|之類的?|的功能|功能|的地方|啦|喔|呢|吧|了)$/, '').trim();
// 「哪天」「多少錢」「tag」這種口語才換成欄位的說法；講得出名字的（購買日期、花費）照他的話寫
const CASUAL = /^(?:哪|幾|多|花了|花多|打|急不|在哪|是否|圖$|時間$|tags?$|hashtag$|e?mail$)|不急$/i;
/** 一個名詞 → 欄位。看不懂的當文字；太長、像動作的不收 */
export function guessField(noun, { strict } = {}) {
  const whole = trim(noun), full = KNOWN.find((x) => x.re.test(whole)); if (full && whole.includes('的')) return { id: full.id, name: whole, type: full.type, ...full.more };
  // 「畫面、秒數、台詞」列在一起時是要放圖；單獨說「加一個畫面」是要加一頁
  const s = tidy(noun); if (!strict && s === '畫面') return { id: 'pic', name: '畫面', type: 'image' }; if (!s || [...s].length > 10 || NOT_FIELD.test(s) || /[?？!！]/.test(s)) return null;
  const k = KNOWN.find((x) => x.re.test(s)); if (k) return { id: k.id, name: CASUAL.test(s) && k.name ? k.name : s, type: k.type, ...k.more };
  const t = TAILS.find(([re]) => re.test(s)); if (t) return { id: '', name: s, type: t[1], ...t[2] };
  return strict || /^(可以|能|會|要|想|讓|把|用|在|很|不)/.test(s) ? null : { id: '', name: s, type: 'text' };
}
/** 整句話裡提到的常見欄位（評分、封面、標籤…），不管前後怎麼說 */
const LOUD = new Set(['cover', 'rating', 'tags', 'review', 'price', 'due', 'state', 'photo', 'url', 'mood']);
export const mentioned = (said) => KNOWN.filter((k) => LOUD.has(k.id) && k.any.test(said) && !(k.id === 'photo' && /圖鑑|圖表|地圖|圖庫|圖書/.test(said) && !/照片|相片|圖片/.test(said)) && !(k.id === 'url' && !/連結|網址/.test(said))).map((k) => ({ id: k.id, name: k.name || said.match(k.any)[0], type: k.type, ...k.more }));
// 「…的小工具」「…的 App」這種收尾不是欄位
const body = (said) => said.replace(/的\s*(?:小|簡單的?|可愛的?)?(?:工具|App|應用|軟體|程式|本子|網站|系統|東西|頁面|小遊戲)(?=$|[，。；！？\n])/gi, '').replace(/([\u4e00-\u9fff])\s+(?=[\u4e00-\u9fff])/g, '$1、');
const RECORD = /(?:可以|能夠?|要能?|想要?|用來|方便|讓我)?(?:記錄|紀錄|記下|記住|記|填寫|填|寫下|存|保存|整理|管理|包含|包括|需要|欄位有|欄位是|欄位：|裡面有|要有|加上|加入|新增|有)(?:每一?(?:部|本|個|次|天|筆|位|張|件|首|隻|盆|家|道|場))?([^，。；！？\n]+)/g;
export const splitNouns = (s) => String(s || '').split(/[、,，/／]|以及|還有|(?:和|跟|與|及)(?=[^\s]{1,8}(?:$|[、,，和跟與及]))/).map((x) => x.trim()).filter(Boolean);
/** 「記書名、作者、評分」這種列出來的，照順序變成欄位 */
export function listed(input) {
  const said = body(input), out = [], bare = said.split(/[，。；！？\n]/).filter((c) => (c.match(/、/g) || []).length > 1 && !/記|填|存|有|加|管理|整理|包/.test(c)).map((c) => [c, c]); for (const m of [...said.matchAll(RECORD), ...bare]) { const nouns = splitNouns(m[1]), many = nouns.length > 1; for (const n of nouns) { if (pageKind(n) || /提醒|通知|助手|搜尋|匯出/.test(n)) continue; const f = guessField(n, { strict: !many }); if (f) out.push(f); } }
  return out.filter((f, i) => out.findIndex((x) => x.name === f.name) === i);
}

/** 頁面的種類。順序就是先認哪一個 */
const PAGES = [['year', /年度|年終|年報|一整年|這一年/], ['calendar', /月曆|日曆|行事曆/], ['gantt', /甘特/], ['board', /看板|kanban/i], ['map', /地圖/], ['timeline', /時間軸|時間線|年表|歷程/], ['rank', /排行|排名|榜/], ['gallery', /相簿|圖庫|照片牆|相片牆|圖片牆|瀑布流|畫廊/], ['random', /抽籤|隨機|抽一|幫我選|轉盤/], ['table', /表格頁|總表|試算表|表格/], ['stats', /統計|圖表|分析|報表|報告|趨勢|占比|數據|總結/]];
export const pageKind = (s) => PAGES.find(([, re]) => re.test(s))?.[0] || null;
export const wantsPage = (said) => PAGES.filter(([id, re]) => re.test(said) && !(id === 'stats' && /年度|年終/.test(said) && !/統計|圖表|分析/.test(said)) && !(id === 'table' && !/表格頁|總表|表格/.test(said))).map(([id]) => id);

// 長相：[代號, 怎麼叫都算, 要跟「色、風、主題」連在一起才算]
const LOOKS = [['taro', '芋泥|芋頭', '紫'], ['berry', '草莓', '粉紅|粉'], ['matcha', '抹茶', '綠'], ['plain', '瑞士極簡|瑞士|極簡|簡約', '黑白|白'], ['star', '星空|宇宙|夜空', '深藍|黑'], ['origin', '原味|起司黃|奶油黃', '黃|奶油'], ['sea', '海鹽|海洋', '藍'], ['caramel', '焦糖', '棕|咖啡'], ['mint', '薄荷', '青'], ['sugar', '棉花糖|馬卡龍', ''], ['glass', '毛玻璃|玻璃', ''], ['cyber', '賽博|霓虹|龐克', '']];
const LOOK_TAIL = '(?:起司|泥)?(?:紫|粉|綠|黃|藍|棕)?(?:的)?(?:風格|風|主題|配色|色系|色調|色|系|介面|外觀|皮膚|感)', LOOK_HEAD = '(?:換成?|改成?|改為|變成|套用?|用|走)(?:一個|一種)?';
export function lookIn(said) { for (const [id, strong, weak] of LOOKS) if (new RegExp(`(?:${strong})${LOOK_TAIL}|${LOOK_HEAD}(?:${strong})`).test(said) || (weak && new RegExp(`(?:${weak})(?:色的?)?(?:風格|風|主題|配色|色系|色調|色|系)`).test(said) && !/按鈕|重點色|強調色|文字|字/.test(said))) return id; return null; }
export const HUES = { 紅: '#f0998f', 橘: '#f3b27a', 橙: '#f3b27a', 黃: '#ffd66b', 綠: '#a9cf9a', 藍: '#8ec0e0', 紫: '#c4b7ee', 粉: '#f4b6c2', 棕: '#cfa983', 咖啡: '#cfa983', 灰: '#c9c4bd', 黑: '#3c3a38', 青: '#8fd0c4' };

/** 名字：「叫做小食堂」「可以幫我做一個記帳的 App 嗎」→ 記帳。說得太長、或在講功能的就留白，用骨架的名字 */
export function nameIn(input) {
  const said = body(input);
  const q = said.match(/(?:名字|名稱|取名|命名)?(?:叫做?|名為|是)?「([^」]{1,16})」/) || said.match(/(?:名字|名稱)(?:就)?(?:叫做?|是|為)([^，。、！\s]{1,12})/) || said.match(/叫做([^，。、！\s的]{1,12})/) || String(input).match(/(?:^|[一個款套本名])叫([^，。、！\s的「」]{2,12})(?=的|$|[，。！])/) || said.match(/(?:取名|命名)(?:為|叫)?([^，。、！\s的「」]{2,12})/); if (q) return q[1].trim();
  return nameOf(headOf(input));
}
/** 時間：「晚上九點」「21:30」→ HH:MM */
const DIGIT = { 零: 0, 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10, 十一: 11, 十二: 12 };
export function timeIn(said) { const c = said.match(/([01]?\d|2[0-3])[:：]([0-5]\d)/); if (c) return `${c[1].padStart(2, '0')}:${c[2]}`; const m = said.match(/(早上|上午|中午|下午|傍晚|晚上|半夜|凌晨)?\s*(十[一二]|[一二兩三四五六七八九十]|\d{1,2})\s*點(半)?/); if (!m) return ''; let h = DIGIT[m[2]] ?? +m[2]; if (/下午|傍晚|晚上/.test(m[1] || '') && h < 12) h += 12; if (h > 23) return ''; return `${String(h).padStart(2, '0')}:${m[3] ? '30' : '00'}`; }
export const same = (a, b) => foldText(a) === foldText(b);
