// 兩個欄位是不是在講同一件事：「角色姓名」就是「名字」、「性格」就是「個性」。加欄位以前都先問這裡，一張表才不會有兩個一樣的。
import { foldText } from '../../../core/find.mjs';
import { folded } from './fold.mjs';

const GROUPS = Object.entries({
  name: '名稱|名字|姓名|標題|稱呼|全名|本名|大名', nature: '個性|性格|性格設定|個性設定|人格|脾氣|性情', ties: '關係|人物關係|角色關係|人際關係|認識的人|關係圖|朋友圈', world: '世界觀|世界|所屬世界觀|所屬世界|世界觀設定',
  face: '頭像|大頭照|大頭貼|頭貼', art: '立繪|差分|立繪及差分|立繪和差分|立繪與差分|設定圖|圖庫|圖集|插圖|全身圖|更多圖', cover: '封面|封面圖|海報|主圖|主視覺|票根或海報', photo: '照片|相片|圖片|圖|配圖|影像',
  rating: '評分|評價|星等|星星|幾分|喜好度|喜愛度|推薦度|喜歡程度|喜歡嗎|好吃嗎|滿意度|幾顆星|打分數|打星星|今天幾分', due: '期限|截止日|截止日期|截止|到期日|到期|有效期限|保存期限|什麼時候前|哪天交|最晚寄出|有效到|deadline',
  note: '備註|筆記|註記|附註|註解|補充|要記得的|下次要記得', review: '心得|感想|評論|短評|讀後感|觀後感|感受|散場後想說的|聽的時候想到', money: '金額|花費|費用|花了多少|花多少錢|花了多少錢|花多少|多少錢', price: '價格|價錢|售價|單價|票價|價位|定價|大約多少錢',
  sort: '分類|類別|種類|類型|哪一類', state: '狀態|進度狀態|完成狀態|目前狀態|階段|走到哪', progress: '進度|完成度|做到多少|看到第幾集|讀到第幾頁|看到哪|讀到哪|看到哪裡|讀到哪裡|目前進度|追到第幾集', place: '地點|位置|地址|在哪裡|哪裡|在哪|場所|出現的地點|出現地點|出沒地點|在哪裡找到|哪裡找到|取得地點|取得方式|放在哪|放在哪裡',
  got: '收集到了沒|收集到了嗎|收集到了|收集到沒|有沒有收集到|有沒有|有了沒|擁有|已擁有|已收集|收集狀態|是否收集|是否擁有|入手了沒|抓到了沒|收集了沒', owner: '負責的人|負責人|誰做|誰負責|執行人|指派給|指派|承辦人|經手人|負責',
  story: '故事|背景故事|背景|身世|經歷|來歷|故事背景|人物故事|角色故事', looks: '外表|外貌|外觀|長相|外型|外貌特徵|外表特徵', birthday: '生日|出生日期|誕生日', age: '年齡|年紀|歲數|幾歲', likes: '喜歡|喜好|喜歡的東西|興趣|嗜好|喜歡什麼', hates: '討厭|不喜歡|雷點|討厭的東西|討厭什麼',
  tags: '標籤|關鍵字|hashtag|tag|tags', day: '日期|日子|哪天|哪一天|紀錄日期|記錄日期', qty: '數量|幾個|現有|庫存|庫存量|剩多少|存量|剩餘數量', link: '連結|網址|網站|相關連結', phrase: '口頭禪|口癖|常說的話', mates: '跟誰去|跟誰|同行的人|和誰|跟誰看|和誰去|和誰看', author: '作者|作家|原作|原作者',
  reps: '次數|每組次數|每組幾下|一組幾下|一組次數|幾下|下數|做幾下', sets: '組數|幾組|做幾組|共幾組',
  voice: '語音|錄音|音檔|聲音|配音|語音素材|聲音素材|聲線|聲音檔|語音檔', video: '影片|短片|影片檔|動態影片|pv', model: '3d 模型|3d模型|三維模型|立體模型|3d|模型|模型檔|3d 檔|3d檔', food: '材料|食材|用料|配料', way: '作法|步驟|做法|製作步驟|料理步驟', finished: '看完那天|讀完那天|看完日期|讀完日期|完成日期|哪天完成|完成日|完成的日期|觀看日期|觀看日|看完的日子', level: '優先|優先順序|優先度|重要性|急不急|重要程度|緊急程度', phone: '電話|手機|手機號碼|聯絡電話', mail: '信箱|email|電子郵件|mail', school: '科目|哪一科|哪一門課'
}).flatMap(([key, words]) => words.split('|').map((w) => [w, key]));
const KEY = folded(() => new Map(GROUPS.map(([w, k]) => [foldText(w), k]))), THING = '角色|人物|作品|書籍|書本|書|影片|電影|動漫|動畫|漫畫|遊戲|商品|產品|客戶|客人|顧客|會員|任務|工作|專案|怪物|道具|寶物|店家|餐廳|店|景點|單字|題目|寵物|植物|歌曲|專輯|文章|活動|課程|會議|訂單|食譜|菜|片|品|歌|個人|基本|目前|主要|相關';
const key = (name) => KEY().get(foldText(name).trim()) || null;
/** 拿掉前面的種類：「角色姓名」→ 姓名、「商品的售價」→ 售價 */
function bare(name, t) {
  const s = String(name || '').trim(), own = [t?.name, String(t?.titleName || '')].filter((x) => x && [...x].length < 5).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')), m = s.match(new RegExp(`^(?:${[...own, THING].join('|')})(?:的)?(.+)$`)); return m && ([...m[1]].length > 1 || key(m[1])) ? m[1] : s;
}
/** 名字在說什麼：同義的回同一個代號，其他的回它自己 */
function sense(name, t) { const s = String(name || '').trim(), b = bare(s, t); return key(s) || key(b) || (/^(?:.{1,4})?(?:名|名稱|名字|姓名)$/.test(b) && new RegExp(`^(?:${THING})?(?:名|名稱|名字|姓名)$`).test(s) ? 'name' : '=' + foldText(b)); }
export const sameSense = (a, b, t) => foldText(a) === foldText(b) || sense(a, t) === sense(b, t);
// 說法不同、但表裡只有這一格可以放的時候，也算有了：只有一張圖的表，「封面」就是那張「照片」
const PICTURE = new Set(['cover', 'photo', 'art', 'face']), WORDS = new Set(['note', 'review']);
const near = (f, x, a, b, t) => {
  const only = (type) => t.fields.filter((y) => y.type === type).length === 1; if (f.type === 'image' && x.type === 'image') return PICTURE.has(a) && PICTURE.has(b) && only('image'); if (f.type === 'longtext' && x.type === 'longtext') return WORDS.has(a) && WORDS.has(b);
  if (f.type === 'rating' && x.type === 'rating') return a === 'rating' || b === 'rating'; if (a === 'progress') return b === 'state' || /進度|第幾|讀到|看到/.test(x.name); if (a === 'state') return b === 'progress' && !!x.options; if (['money', 'price'].includes(a) && x.type === 'currency') return only('currency') || ['money', 'price'].includes(b);
  if (['sort', 'tags'].includes(a) && ['sort', 'tags'].includes(b)) return !t.fields.some((y) => y !== x && sense(y.name, t) === a); if (a === 'day' && x.type === 'date') return only('date') || b === 'finished'; if (a === 'finished' && b === 'day') return true; return false;
};
/** 這張表裡已經在講同一件事的那一欄（或名稱）→ { id, name }，沒有就是 null。taken：已經對給別人的，模糊的不能再對一次 */
export function alikeIn(t, f, taken = new Set()) {
  if (foldText(t.titleName || '名稱') === foldText(f.name)) return { id: 'title', name: t.titleName }; const exact = t.fields.find((x) => foldText(x.name) === foldText(f.name)); if (exact) return exact; const a = sense(f.name, t);
  const hit = t.fields.find((x) => sense(x.name, t) === a); if (hit) return hit; if (a === 'name' || a === sense(t.titleName || '名稱', t)) return { id: 'title', name: t.titleName || '名稱' };
  const tail = t.fields.find((x) => [...x.name].length > 1 && foldText(f.name).endsWith(foldText(x.name)) && x.type === f.type); if (tail && !taken.has(tail.id)) return tail; return t.fields.find((x) => !taken.has(x.id) && near(f, x, a, sense(x.name, t), t)) || null;
}
/** 骨架裡已經有了，不用再加一欄：欄位、別張表、某個選項，或骨架自己說有的（have） */
export function coveredBy(tables, t, f, { have = '', taken } = {}) {
  const w = foldText(f.name), hit = alikeIn(t, f, taken); if (hit) { taken?.add(hit.id); return true; }
  return have.split(/\s+/).some((x) => x && foldText(x) === w) || tables.some((x) => foldText(x.name) === w || (x !== t && foldText(x.titleName || '') === w) || x.fields.some((y) => (y.options || []).some((o) => foldText(o.name) === w)));
}
/** 同一份清單裡意思一樣的只留第一個 */
export const unique = (fields) => fields.filter((f, i) => fields.findIndex((x) => x.name === f.name || sameSense(x.name, f.name)) === i);
