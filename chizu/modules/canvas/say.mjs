// 一句話 → 畫布的哪個動作（沒有接模型時用）。這裡只認「哪一張、怎麼排、存成什麼」，做事的在 tools.mjs。
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { same } from '../../core/find.mjs';
import { CANVAS, allOf, nameIn, oneArg, openOne, pieces, plain } from '../../canvas/which.mjs';

const IT = '(?:畫布|白板)', ON = '(?:上|裡)?(?:面)?(?:的)?(?:所有|全部)?(?:的)?(?:東西|物件|內容|節點|便利貼|圖)?', first = (table, s) => table.find(([, re]) => re.test(s))?.[0];
// 白板也可能是牆上真的那一塊：沒說「這張」、也沒有名字，就不當成 App 裡的
const real = (raw) => /白板/.test(raw) && !/[這那「『]/.test(raw) && !nameIn(raw, CANVAS);

// ---------- 排整齊 ----------
const TIDY = '(?:整理|排整齊|排好|排齊|排列|排版|重排|重新排列|自動排列|對齊|分組|分類|歸類|分堆|(?:照|依|按|用).{1,8}(?:排|分|整理)|排成.{1,8}|拉直)(?:整齊|好|開|堆|組|類|列)*';
const HOW = [['type', /種類|類型|同一種|分組|分類|分堆|歸類/], ['rows', /一[列排行]一[列排行]|拉直|對齊/], ['grid', /格子|網格|方格|棋盤/]];
const TIDY_IT = [new RegExp(`^(?:把|將)?(.{0,40}?${IT})${ON}(?:都|全部|重新|自動|再)*${TIDY}$`), new RegExp(`^(?:重新|自動)?(?:整理|排整齊|排好|排列|排版|對齊|重排)(?:好)?(?:一下)?(.{0,40}?${IT})${ON}$`)];
export async function organize(t) {
  const s = plain(t), m = TIDY_IT.map((r) => r.exec(s)).find(Boolean); if (!m || real(m[1])) return null;
  const at = await oneArg(m[1], 'canvas', CANVAS, '整理'), how = first(HOW, s.slice(s.search(IT))); return { ...at, args: { ...at.args, ...(how && { how }) }, score: 0.95 };
}

// ---------- 匯出 ----------
const FORMATS = [['svg', /svg|向量/i], ['pdf', /pdf/i], ['mermaid', /mermaid/i], ['json', /json|專案檔|原始檔|備份/i], ['png', /png|jpe?g|圖片|圖檔|照片|^圖$/i]];
const SAVE = [new RegExp(`^(?:把|將)?(.{0,40}?${IT})(?:整張)?(?:匯出|輸出|另存|存|下載|轉換|轉)(?:成|為)?(.{0,16})$`), new RegExp(`^(?:匯出|輸出|下載)(.{0,40}?${IT})(?:成|為)?(.{0,16})$`)];
export async function save(t) {
  const s = plain(t), m = SAVE.map((r) => r.exec(s)).find(Boolean), format = m && first(FORMATS, m[2].trim()); if (!m || (m[2].trim() && !format) || real(m[1])) return null;
  const at = await oneArg(m[1], 'canvas', CANVAS, '匯出'), ask = [...(at.ask || []), ...(format ? [] : [{ field: 'format', text: '要存成哪一種？', options: [{ value: 'png', label: '圖片（PNG）' }, { value: 'pdf', label: 'PDF' }, { value: 'svg', label: '向量圖（SVG）' }, { value: 'json', label: '專案檔，之後可以再匯入' }] }])];
  return { args: { ...at.args, ...(format && { format }), ...(/透明|去背/.test(s) && { transparent: true }) }, ...(ask.length && { ask }), score: 0.94 };
}

// ---------- 開一張：空白的，或從一種圖開始 ----------
// 左邊是 starts.mjs 的代號，右邊是人會怎麼說
export const KINDS = [
  ['mood', '情緒[板版]|mood ?board'], ['mind', '心智圖|心智導圖|思維導圖|腦圖'], ['class', '(?:uml ?)?類別圖'], ['sequence', '(?:uml ?)?(?:循序圖|時序圖|序列圖)'], ['state', '(?:uml ?)?狀態圖'], ['er', 'er ?圖|實體關[係聯]圖|資料[表庫]關[係聯]圖'],
  ['arch', '(?:系統|軟體|網路|網站|雲端|技術|服務|資訊)?架構圖'], ['lanes', '泳道圖|泳道流程圖|分工流程圖'], ['flow', '流程圖'], ['wires', '線框圖|畫面草圖|wireframe'], ['swot', 'swot ?(?:分析)?[圖表]?'], ['matrix', '四象限(?:圖|矩陣)?|艾森豪矩陣'], ['fishbone', '魚骨圖|特性要因圖'], ['concept', '概念圖'],
  ['affinity', '親和圖|想法分組圖'], ['journey', '(?:使用者|顧客|客戶|用戶)旅程[圖地]?圖?'], ['roadmap', '(?:產品|專案|開發|功能)?路線圖'], ['business', '商業模式[圖表]?'], ['storyboard', '分鏡[圖板表]|故事板'], ['people', '(?:人物|角色)關係圖'], ['plot', '(?:故事|劇情)曲線圖?'], ['timeline', '時間軸(?:圖)?']
];
// 說「…的畫布」時才算的短名稱
const BOARDS = [['kanban', /^看板/], ['week', /^(?:一)?週計畫$/], ['meeting', /^(?:會議|開會)$/], ['retro', /^回顧$/], ['compare', /^比較(?:表)?$/], ['timeline', /^時間軸$/], ['roadmap', /^路線圖$/], ['business', /^商業模式$/]];
const VERB = '(畫|做|開|建立?|新增|弄|來|產生|生成|設計)(?:出)?', COUNT = '((?:一|1)?[張個份幅塊面]|一|個新的|新的)?(?:新的?|空白的?)*', ANY = KINDS.map(([, w]) => w).join('|');
const DIAGRAM = new RegExp(`^${VERB}${COUNT}(.{0,30}?)的?(${ANY})(?:(?:的)?${IT})?(?:(?:叫做?|名稱是)\\s*(.{1,60})|\\s*[：:，,]\\s*([\\s\\S]+))?$`, 'i'), BLANK = new RegExp(`^${VERB}${COUNT}(.{0,30}?)的?${IT}(?:(?:[，,\\s]*(?:叫做?|名稱是)|[，,：:])\\s*(.{1,60}))?$`);
const bare = (v) => String(v || '').trim().replace(/^[「『"]|[」』"]$/g, '').replace(/^(?:關於|有關)/, '').trim();
const ARROW = /→|->|=>|⇒|➜|➡|－>/;
/** 冒號後面是「旅行、交通、住宿」：中心是前面說的主題，沒說就用第一個 */
function branches(topic, text) { const m = /^([^、，,；;\n（(：:]{1,30})\s*[（(：:]\s*([^）)]+)[）)]?$/s.exec(text.trim()), l = pieces(m ? m[2] : text), center = m ? m[1].trim() : topic || l.shift(); return [center, ...l.map((x) => `  - ${x}`)].join('\n').replace(/^([^\n]+)/, '- $1'); }
export function create(t) {
  const s = plain(t), asked = /^(?:請|麻煩|拜託|幫|替我|芝芝)/.test(String(t).trim()); let m = DIAGRAM.exec(s);
  if (m) {
    const [, verb, count, topic, word, title, content] = m, start = KINDS.find(([, w]) => new RegExp(`^(?:${w})$`, 'i').test(word))[0], about = bare(topic); if (content && (ARROW.test(content) || start === 'flow')) return null;       // 有步驟的交給畫流程圖
    if (!count && !asked && verb !== '畫' && !content) return null;                     // 「做簡報」「做架構圖」沒說一張，可能是自己要做的事
    const name = bare(title) || (about ? `${about}的${word}` : ''); if (start === 'mind' && content) return { args: { title: name, outline: branches(about, content) }, score: 0.92 };
    return { args: { title: name, start, ...(content && { items: pieces(content) }) }, score: 0.9 };
  }
  if (/^(?:畫|做|開|建立?|新增|設計)(?:一?張)?\s*uml\s*圖?$/i.test(s)) return { args: {}, score: 0.9, ask: [{ field: 'start', text: '要哪一種？', options: [{ value: 'class', label: '類別圖' }, { value: 'sequence', label: '循序圖' }, { value: 'state', label: '狀態圖' }] }] };
  m = BLANK.exec(s); if (!m || (!m[2] && m[1] === '做')) return null; const about = bare(m[3]), start = first(BOARDS, about); return { args: { title: bare(m[4]) || (start ? '' : about), ...(start && { start }) }, score: 0.88 };
}

// ---------- 畫流程圖：後面接著步驟 ----------
const STEPS = /(?:畫|做|產生|生成|轉)(?:成|出)?(?:一張|一個|個|張)?\s*(.{0,20}?)(?:的)?(流程圖|架構圖|循序圖|時序圖|狀態圖|類別圖)\s*[：:，,]\s*([\s\S]+)$/;
export function draw(t) {
  const m = STEPS.exec(String(t).trim()); if (!m || (m[2] !== '流程圖' && !ARROW.test(m[3]) && !/diagram/i.test(m[3]))) return null;
  return { args: { title: m[1] ? m[1].trim() + (m[2] === '流程圖' ? '流程' : m[2]) : '', text: m[3].trim() }, score: 0.93 };
}

// ---------- 放東西上去 ----------
const PUT = [new RegExp(`^(?:在|往)(.{0,40}?${IT})(?:上|裡)?(?:面)?(?:加|放|貼|寫|記|新增)(?:上|下|入|進)?(?:[\\d一兩二三四五六七八九十幾]*張?(?:便利貼|便條|文字|字))?[：:，,\\s]+([\\s\\S]+)$`), new RegExp(`^(?:把|將)([\\s\\S]{1,200}?)(?:放到|放上|放進|貼到|貼上|加到|加進|丟到)(.{0,40}?${IT})(?:上|裡)?(?:面)?(?:去)?$`)];
const THINGS = ['task', 'event', 'project', 'note'];
/** 「買牛奶這件待辦」「這則筆記」→ 那一件的編號；對不上就是要寫上去的字 */
async function thing(raw, ctx) {
  const name = raw.replace(/(?:的)?(?:這|那)?(?:一)?[件個則項篇]?(?:待辦|任務|日程|行程|專案|筆記)$/, '').replace(/^[「『"]|[」』"]$/g, '').trim(); if (/筆記$/.test(raw)) { const { whichNote } = await import('../notes/which.mjs'), w = await whichNote(raw, ctx); if (w.id) return w.id; }
  return name && THINGS.flatMap((k) => store.all(k, { archived: false })).find((o) => same(titleOf(o), name))?.id;
}
// 「這則筆記」「這件待辦」：說的是眼前那一個，不是要寫上去的字
const POINTED = /^(?:這|那)(?:一)?([件個則項篇張])?(待辦|任務|日程|行程|專案|筆記)$/, KIND_OF = { 待辦: 'task', 任務: 'task', 日程: 'event', 行程: 'event', 專案: 'project', 筆記: 'note' };
export async function add(t, ctx) {
  const s = plain(t), a = PUT[0].exec(s), b = !a && PUT[1].exec(s); if (!a && !b) return null; const at = await oneArg(a ? a[1] : b[2], 'canvas', CANVAS, '放到'); if (a) return { ...at, args: { ...at.args, notes: pieces(a[2]) }, score: 0.94 };
  const said = b[1].trim(), p = POINTED.exec(said), kind = p && KIND_OF[p[2]], id = (kind && openOne({ kind, pages: [] })?.id) || (await thing(said, ctx)); if (!id && real(b[2])) return null;
  if (kind && !id) { const l = allOf({ kind }).slice(0, 5); return l.length ? { ...at, ask: [...(at.ask || []), { field: 'objects', text: `要放哪一${p[1] || '個'}${p[2]}？`, options: l.map((o) => ({ value: o.id, label: titleOf(o) })), apply: (a, v) => { a.objects = [v]; } }], score: 0.92 } : null; }
  return { ...at, args: { ...at.args, ...(id ? { objects: [id] } : { notes: pieces(b[1]) }) }, score: 0.92 };
}
