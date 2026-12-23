// 兩個東西之間叫什麼：每種關係都有「反過來的叫法」。連結存 { to, rel, back }，沒存 back 就查這裡。
export const PAIRS = [['導師', '學生'], ['老師', '學生'], ['父母', '孩子'], ['主管', '部屬'], ['學長姐', '學弟妹'], ['介紹人', '介紹來的人'], ['房東', '房客'], ['客戶', '廠商'], ['作者', '作品'], ['譯者', '翻譯的書'], ['出版社', '出版的書'], ['主角', '登場作品'], ['角色', '出自'], ['包含', '屬於'], ['收在', '放著的東西'], ['送的人', '送的東西'], ['收禮的人', '收到的東西'], ['推薦人', '推薦的東西'], ['借給', '借來的東西'], ['教材', '用到的課'], ['摘錄', '摘自'], ['心得', '讀的書'], ['來源', '延伸出來的'], ['靈感來自', '啟發了'], ['參考', '被參考'], ['引用', '被引用'], ['前置', '後續'], ['依賴', '被依賴'], ['支持', '被支持'], ['反對', '被反對'], ['延伸', '延伸自'], ['提到', '提到它的'], ['立繪', '畫的是'], ['素材', '用在'], ['地點', '在這裡的事'], ['住處', '住在這裡的人']];
export const SAME = ['相關', '朋友', '同學', '同事', '家人', '伴侶', '室友', '鄰居', '隊友', '搭配', '同系列'];
const table = new Map(); for (const [a, b] of PAIRS) { if (!table.has(a)) table.set(a, b); if (!table.has(b)) table.set(b, a); } SAME.forEach((r) => table.set(r, r));
/** 對面看過來叫什麼。自己命名、又沒說反過來怎麼叫的，兩邊就用同一個名稱 */
export const inverseOf = (rel, back) => (back || '').trim() || table.get(rel) || rel || '相關';
// 兩種東西之間最常見的叫法，放在前面給人點
const HINTS = { 'person|person': ['朋友', '同學', '同事', '家人', '伴侶', '導師', '學生', '介紹人'], 'person|book': ['作品', '推薦的東西', '送的東西', '收到的東西', '借來的東西'], 'person|work': ['作品', '登場作品', '收到的東西'], 'person|item': ['送的東西', '收到的東西', '借來的東西'], 'person|place': ['住處', '推薦的東西'], 'person|course': ['教的課', '一起上的課'], 'person|project': ['參與的專案', '負責的專案'], 'person|event': ['參加的事'], 'place|item': ['放著的東西'], 'book|person': ['作者', '譯者', '推薦人', '送的人'], 'book|note': ['心得', '摘錄'], 'book|course': ['用到的課'], 'work|person': ['作者', '主角', '送的人'], 'work|work': ['同系列', '前置', '後續', '靈感來自'], 'work|media': ['素材', '立繪'], 'item|person': ['送的人', '收禮的人', '借給'], 'item|place': ['收在'], 'course|person': ['老師', '同學'], 'course|book': ['教材'], 'project|person': ['成員', '客戶'], 'project|note': ['文件'], 'project|media': ['素材'], 'idea|work': ['啟發了'], 'idea|media': ['來源'] };
const BACKS = { 教的課: '老師', 一起上的課: '同學', 參與的專案: '成員', 負責的專案: '負責人', 參加的事: '參加的人', 成員: '參與的專案', 文件: '屬於', 負責人: '負責的專案', 參加的人: '參加的事' };
for (const [a, b] of Object.entries(BACKS)) if (!table.has(a)) table.set(a, b);
/** 這兩種之間可以選的叫法：[{ rel, back }]，最常用的在前面 */
export function relChoices(from, to) { const first = HINTS[`${from}|${to}`] || (HINTS[`${to}|${from}`] || []).map((r) => inverseOf(r)), rest = from === to ? ['相關', '同系列', '包含', '屬於', '參考'] : ['相關', '屬於', '包含', '參考', '來源']; return [...new Set([...first, ...rest])].map((rel) => ({ rel, back: inverseOf(rel) })); }
// 一般的連結名稱不用特別標出來
export const isPlainRel = (rel) => !rel || rel === '相關' || rel === '提到' || rel === '提到它的' || rel === '來源';
