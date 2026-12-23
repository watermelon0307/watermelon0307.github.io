// 把一件事拆成 2～5 分鐘就做得完的小步驟。有模型就請模型拆，沒有就用常見事情的做法。
//
// typeOf(文字) → { id, name, base }   這件事大概是哪一類（寫東西、買東西、聯絡人…），估時也用它
// splitLocal(t) → [{ id, title, minutes, state }]　makeSteps(t, { signal, more }) → { steps, by:'model'|'rules' }
// stepOf(t) → 下一步；markStep(id, stepId, 'done'|'skip'|'todo')　addStep　editStep
import { store } from '../../core/store.mjs';
import { shortId } from '../../core/id.mjs';
import { nowISO } from '../../core/time.mjs';
import { canShareWithAI } from '../../core/registry.mjs';
import { isOpen, projectName } from './logic.mjs';

// [代號, 說法, 一般要幾分鐘, 認字]。順序要緊：愈專門的放愈前面
const TYPES = [
  ['pay', '繳費', 8, /繳|付款|轉帳|匯款|帳單|儲值|房租|水電費/], ['slides', '做簡報', 90, /簡報|投影片|ppt|slides/i], ['contact', '聯絡人', 12, /打電話|回電|電話給|回信|回覆|寄信|寫信|e-?mail|聯絡|通知|訊息|預約|問(?!題)|邀請|約(?!定|會)/i],
  ['write', '寫東西', 60, /寫|報告|企劃|企畫|策劃|策畫|提案|文章|文案|作業|論文|心得|履歷|自傳|稿|[週月日年]報|日記|筆記|腳本|故事|設定(?=$)|書審/], ['code', '寫程式', 90, /程式|開發|bug|除錯|debug|部署|api|引擎|重構|前端|後端|測試/i],
  ['design', '做設計', 90, /設計|畫|海報|封面|logo|剪輯|剪片|修圖|配色|建模|模型|插圖|排版|特效|場景|介面|拍照|拍片/i], ['cook', '做飯', 40, /煮|料理|做飯|備餐|便當|烘焙|烤|晚餐|午餐/], ['pack', '收行李', 40, /打包|行李/],
  ['read', '讀東西', 30, /讀|閱讀|看完|看書|複習|預習|背|單字|課程|上課|教材|考試|題目|影片|文獻/], ['sort', '整理資料', 35, /整理.{0,10}(?:需求|資料|筆記|素材|檔案|照片|相簿|文件|重點|清單|信箱|想法|名單|紀錄|書籤|桌面檔)|歸檔|分類|盤點/],
  ['tidy', '打掃整理', 30, /整理|打掃|清理|收拾|大掃除|斷捨離|洗車|拖地|吸地|擦|換床單/], ['chore', '家事', 12, /倒垃圾|垃圾|澆花|澆水|餵|曬衣|摺衣|洗衣|洗碗|碗盤|貓砂|遛狗|吃藥/], ['buy', '買東西', 25, /買|採購|訂購|下單|補貨|訂位|訂票|訂房/],
  ['form', '辦手續', 25, /申請|報名|填|辦|註冊|報稅|簽證|護照|證件|續約|登記|文件|簽名/], ['errand', '跑一趟', 30, /寄|領|還(?!沒)|送|取件|拿(?!出)|加油|看診|看醫生|牙醫|剪頭髮/], ['meet', '開會討論', 60, /開會|會議|討論|面試|面談|訪談/],
  ['move', '運動', 30, /運動|跑步|健身|瑜[伽珈]|散步|走路|游泳|伸展|重訓/], ['plan', '規劃', 30, /規劃|規畫|計畫|計劃|安排|準備|籌備|行程|想一下|構思|列出/], ['decide', '做決定', 20, /決定|挑|選|比較|評估/]
];
const OTHER = { id: 'other', name: '其他', base: 30 };
export function typeOf(text) { const s = String(text || ''), t = TYPES.find(([, , , re]) => re.test(s)); return t ? { id: t[0], name: t[1], base: t[2] } : OTHER; }
export const typeById = (id) => { const t = TYPES.find((x) => x[0] === id); return t ? { id: t[0], name: t[1], base: t[2] } : OTHER; };

// 「完成一份遊戲策劃案」→ 遊戲策劃案；「把第二章改完」→ 第二章
export function thingOf(title) {
  let s = String(title || '').trim(); const whole = s;
  s = s.replace(/^(?:先|要|去|記得|今天|幫忙|開始)+/, '').replace(/^(?:把|將)(.+?)(?:改完|做完|寫完|弄好|整理好|處理好|看完|讀完|改好|寫好|做好|完成|搞定)$/, '$1');
  s = s.replace(/^(?:完成|做完|寫完|讀完|看完|改完|處理|準備|整理|規劃|規畫|設計|製作|製做|撰寫|修改|更新|檢查|複習|預習|閱讀|回覆|打掃|清理|收拾|購買|採買|申請|繳交|交|寫|讀|看|背|買|做|改|畫|繳|寄|辦|填|回)(?=.{2,})/, '').replace(/^(?:一)?[份篇個本張支件組堂章封則](?=.{2,})/, '').trim();
  return s && s.length < 40 ? s : whole.slice(0, 40);
}
// 每一類的做法。第一步都是不用想就能動手的小動作
const PLAN = {
  write: [['打開一份空白文件，最上面寫「{o}」', 2], ['想到什麼就寫什麼，列三個一定要提到的', 4], ['把這幾點排個順序，變成大綱', 3], ['挑最好寫的一段，先寫三句', 5], ['把這一段寫完，不用漂亮', 5], ['接著寫下一段，卡住就先留空白', 5], ['從頭念一遍，把空白補上', 5], ['存檔，交出去', 2]],
  slides: [['打開簡報，第一頁寫上「{o}」', 2], ['寫一句話：聽的人最後要記得什麼', 3], ['開五張空白頁，每頁只寫標題', 4], ['先填最熟的那一頁', 5], ['剩下的頁面各寫一句', 5], ['補圖、把字放大', 5], ['對著螢幕講一遍', 5]],
  read: [['把「{o}」拿出來，翻到要看的地方', 2], ['先看標題和粗體，大概知道在講什麼', 3], ['只讀第一小段', 5], ['用自己的話寫一句重點', 2], ['再讀一小段', 5], ['蓋起來，說說看記得什麼', 3], ['把不懂的圈起來，晚點再查', 3]],
  buy: [['寫下要買哪些', 2], ['看一下家裡還剩多少', 3], ['決定去哪裡買，或上網找', 3], ['放進購物車或袋子', 4], ['結帳，記下花了多少', 3]],
  contact: [['找出對方的聯絡方式，或打開那封信', 2], ['寫一句：這次要說什麼、要問什麼', 2], ['把訊息打好，或直接撥過去', 4], ['送出', 2], ['記下對方怎麼回、接下來要做什麼', 2]],
  errand: [['把要帶的東西放到門口', 2], ['查一下幾點關門', 2], ['看路線，有沒有別的事可以順便辦', 3], ['換鞋，先走到樓下', 3], ['辦好以後把單據拍下來', 2]],
  pay: [['找出帳單或通知', 2], ['打開付款的 App 或網頁', 2], ['核對金額和期限', 2], ['付款，把證明存起來', 3]],
  design: [['找三張喜歡的參考', 5], ['寫一句：看到的人要有什麼感覺', 2], ['拿紙畫兩三個草圖，每個一分鐘', 5], ['選一個，開新檔案把大塊的位置放好', 5], ['放上文字和圖', 5], ['調顏色和間距', 5], ['站遠一點看，改最明顯的一處', 4]],
  code: [['把專案打開、跑起來，看看現在的樣子', 3], ['寫一句：做完以後會有什麼不一樣', 2], ['找到要改的那個檔案', 4], ['先讓最小的一塊動起來', 5], ['跑一次，看結果', 3], ['補上會出錯的情況', 5], ['整理一下，存檔送出', 3]],
  plan: [['拿一張紙，寫上「{o}」', 2], ['想到什麼就列什麼，不用排順序', 5], ['圈出一定要有的三樣', 2], ['幫這三樣各寫下第一個動作', 4], ['填上日期', 3], ['想想哪裡最可能卡住，先準備', 4]],
  sort: [['把要整理的都放進同一個地方', 4], ['先分成「要留」和「不要」兩堆', 5], ['要留的分成三類，取個名字', 4], ['先處理最小的一類', 5], ['再處理一類', 5], ['剩下的放進「之後再看」', 3]],
  tidy: [['選一個小角落，先把垃圾丟掉', 3], ['不屬於這裡的東西，全部放進一個籃子', 4], ['擦一擦這一塊', 4], ['把籃子裡的東西放回原位', 5], ['把垃圾拿出去', 3]],
  chore: [['走過去，把要用的東西拿好', 2], ['先做最前面的一小塊', 4], ['做完剩下的', 5], ['把東西放回去', 2]],
  form: [['打開表單或網站，先看要填什麼', 3], ['把需要的證件和資料放在手邊', 4], ['先填會的，不確定的跳過', 5], ['補上剛剛跳過的', 4], ['檢查一次，送出', 3], ['把結果或收據存起來', 2]],
  meet: [['寫一句：這次要決定什麼', 2], ['列三個想問的問題', 4], ['把要看的資料先打開', 3], ['看一次上次的紀錄', 4], ['倒杯水，準時進去', 2]],
  move: [['換上運動的衣服和鞋子', 3], ['走到門口，或把墊子鋪好', 2], ['先動五分鐘，慢慢來', 5], ['還可以的話，再五分鐘', 5], ['收操、喝水', 4]],
  cook: [['看一下冰箱有什麼', 2], ['決定做哪一道', 2], ['把材料拿出來', 3], ['洗好、切好', 5], ['開火', 5], ['裝盤，順手把鍋子泡水', 3]],
  pack: [['把行李箱打開放在地上', 2], ['先放最重要的：證件、錢包、充電器', 3], ['照天數拿衣服', 5], ['收盥洗用品', 4], ['對一次清單，關起來', 3]],
  decide: [['寫下有哪幾個選擇', 3], ['寫一句：我最在意的是什麼', 2], ['每個選擇寫一個好處、一個麻煩', 5], ['劃掉最不想要的', 2], ['先選一個試，寫下哪天再回頭看', 3]],
  other: [['把需要的東西打開或拿出來', 2], ['寫一句：做到什麼樣子就算好', 2], ['先做最前面、最小的一塊', 5], ['再做下一塊', 5], ['看一眼哪裡還沒好，補上', 4], ['收尾', 2]]
};
const step = (title, minutes = 5, more) => ({ id: shortId(6), title: String(title).trim().slice(0, 80), minutes: Math.max(1, Math.min(60, Math.round(minutes) || 5)), state: 'todo', ...more });
const listLines = (note) => String(note || '').split('\n').map((l) => /^\s*(?:[-*•]|\d{1,2}[.)、])\s*(?!\[x\])(?:\[ \]\s*)?(.{2,60})$/i.exec(l)?.[1]?.trim()).filter(Boolean);

// 使用者自己寫過的（第一步、檢查清單、子任務、備註裡的條列）優先，沒有才用範本
export function splitLocal(t, { more = false } = {}) {
  const kids = store.all('task').filter((k) => k.parentId === t.id && isOpen(k)), out = [];
  if (!more && t.firstStep) out.push(step(t.firstStep, 3));
  const mine = [...(t.checklist || []).filter((c) => !c.completed).map((c) => step(c.title, 5, { check: c.title })), ...kids.map((k) => step(k.title, Math.min(k.estimate || 5, 30), { child: k.id }))];
  const lines = mine.length ? mine : listLines(t.note).map((l) => step(l, 5));
  if (lines.length) { if (!out.length && !more) out.push(step(`把「${thingOf(t.title)}」要用的東西打開`, 2)); return [...out, ...lines].slice(0, 12); }
  const o = thingOf(t.title), plan = PLAN[typeOf(t.title).id], small = t.estimate && t.estimate <= 10, pick = more ? plan.slice(3, -1) : small ? [plan[0], plan[Math.min(2, plan.length - 2)], plan.at(-1)] : plan;
  const list = pick.map(([s, m]) => step(s.replace('{o}', o), m)); return out.length ? [...out, ...list.slice(1)] : list;
}

async function splitWithModel(t, { signal, more, hint }) {
  const [{ complete }, { wrapData }] = await Promise.all([import('../../ai/agent.mjs'), import('../../ai/context.mjs')]);
  const done = (t.steps || []).filter((s) => s.state === 'done').map((s) => s.title), facts = [`標題：${t.title}`, t.note && `備註：${String(t.note).slice(0, 1200)}`, t.projectId && `專案：${projectName(t)}`, t.checklist?.length && `檢查清單：${t.checklist.map((c) => (c.completed ? '（已完成）' : '') + c.title).join('、')}`, t.estimate && `預估：${t.estimate} 分鐘`, done.length && `已經做完：${done.join('、')}`, hint && `現在卡住的地方：${hint}`].filter(Boolean).join('\n');
  const r = await complete({ use: 'write', signal, json: true, system: '你幫人把一件事拆成很小、可以馬上動手的步驟。每一步都是一個看得見的動作，2 到 5 分鐘做得完；第一步要小到不用想就能做。用繁體中文、台灣用語，句子短，不用驚嘆號、不評價、不催促。輸出 {"steps":[{"title":"要做的動作","minutes":3}]}。', prompt: `${more ? '接著往下拆 3 到 6 步，不要重複已經做完的。' : '拆成 4 到 7 步。'}\n${wrapData('待辦', facts)}` });
  const steps = (Array.isArray(r) ? r : r?.steps || []).filter((s) => s?.title).slice(0, 10).map((s) => step(s.title, Math.max(2, Math.min(5, s.minutes || 5))));
  if (steps.length < 2) throw new Error('拆出來的步驟太少'); return steps;
}
export async function makeSteps(t, opts = {}) {
  if (canShareWithAI(t) && opts.model !== false) { try { const { aiReady } = await import('../../ai/agent.mjs'); if (aiReady()) return { steps: await splitWithModel(t, opts), by: 'model' }; } catch (e) { if (e?.name === 'AbortError' || opts.signal?.aborted) throw e; } }
  return { steps: splitLocal(t, opts), by: 'rules' };
}

// ---------- 走步驟 ----------
export const stepOf = (t) => (t?.steps || []).find((s) => s.state === 'todo') || null;
export const skipped = (t) => (t?.steps || []).filter((s) => s.state === 'skip');
export const lastDone = (t) => (t?.steps || []).filter((s) => s.state === 'done').sort((a, b) => (a.at || '').localeCompare(b.at || '')).at(-1) || null;
export const saveSteps = (id, steps, by, label = '拆成小步驟') => store.update(id, { steps, ...(by && { stepsBy: by }) }, { label });
const change = (id, fn, label) => { const t = store.peek(id); return t && store.update(id, { steps: fn((t.steps || []).map((s) => ({ ...s }))) }, { label }); };
export function markStep(id, stepId, state) {
  const t = store.peek(id), s = t?.steps?.find((x) => x.id === stepId); if (!s) return null;
  return store.tx(state === 'done' ? '做完一步' : state === 'skip' ? '先跳過這一步' : '改步驟', () => {
    change(id, (l) => l.map((x) => (x.id === stepId ? { ...x, state, at: state === 'todo' ? null : nowISO() } : x)));
    // 步驟是從檢查清單或子任務來的，兩邊一起勾
    if (s.check) store.update(id, { checklist: (store.peek(id).checklist || []).map((c) => (c.title === s.check ? { ...c, completed: state === 'done' } : c)) });
    if (s.child && store.peek(s.child)) store.update(s.child, state === 'done' ? { status: 'done', doneAt: nowISO() } : { status: 'todo', doneAt: null });
    if (state === 'done' && store.peek(id).status === 'todo') store.update(id, { status: 'doing' });
  });
}
// 插在下一步前面：卡住時先做一個更小的動作
export const insertStep = (id, titles, { at } = {}) => change(id, (l) => { const i = at ? l.findIndex((s) => s.id === at) : l.findIndex((s) => s.state === 'todo'), add = titles.map((x) => (typeof x === 'string' ? step(x, 3) : step(x.title, x.minutes))); l.splice(i < 0 ? l.length : i, 0, ...add); return l; }, '加一步');
export const replaceStep = (id, stepId, titles) => change(id, (l) => l.flatMap((s) => (s.id === stepId ? titles.map((x) => step(x.title || x, x.minutes || 3)) : [s])), '把這一步拆小');
export const editStep = (id, stepId, patch) => change(id, (l) => l.map((s) => (s.id === stepId ? { ...s, ...patch } : s)), '改步驟');
export const dropStep = (id, stepId) => change(id, (l) => l.filter((s) => s.id !== stepId), '刪掉一步');
export const retrySkipped = (id) => change(id, (l) => l.map((s) => (s.state === 'skip' ? { ...s, state: 'todo' } : s)), '回頭做跳過的');
// 一步還是太大：照這一步在做什麼，換成更小的三個動作
const SMALL = [
  [/寫|列|記下|草稿|大綱|標題|一句|填/, ['打開空白的地方，或拿出紙筆', '寫下三個想到的詞，不用成句', '挑一個詞，寫成一句話']], [/找|查|搜尋|參考/, ['打開搜尋的頁面，打上一個關鍵字', '先找到一個就好', '把找到的存下來']],
  [/電話|訊息|聯絡|送出|回覆|回信|撥/, ['找到對方的名字，停在那個畫面', '打出要說的第一句', '送出去']], [/畫|草圖|設計|顏色|排版|素材/, ['打開檔案，或拿一張紙', '畫一個很醜的版本，一分鐘就好', '改最明顯的一個地方']],
  [/讀|看|複習|背|頁/, ['翻到要看的那一頁', '只看第一段', '用自己的話說一句重點']], [/整理|收|清|丟|擦|分類|分成|打掃|放回/, ['只挑手邊的三樣東西', '決定這三樣要留還是要丟', '放到它們該去的地方']],
  [/程式|跑起來|檔案|測試|修|改/, ['把檔案打開，捲到要改的地方', '只改一行', '看一下結果']]
];
export function smaller(s) { const o = s.title.replace(/[，,：:（(].*$/, ''), l = SMALL.find(([re]) => re.test(s.title))?.[1] || ['把會用到的東西拿到面前', `只做「${o.slice(0, 16)}」的前兩分鐘`, '看看還差多少，補上']; return l.map((title, i) => ({ title, minutes: i ? 2 : 1 })); }
