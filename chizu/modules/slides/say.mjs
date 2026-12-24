// 一句話 → 簡報的哪個動作（沒有接模型時用）：開一份、筆記變簡報、加一張、匯出。做事的在 tools.mjs。
import { DECK, nameIn, oneArg, openOne, plain } from '../../canvas/which.mjs';

const IT = '(?:簡報|投影片|ppt|powerpoint|keynote)';
// 左邊是範本的代號：說的是哪一種，就先排好那一種通常有的頁
const KINDS = [['book', /讀書(?:報告|心得|會)|書評|導讀/], ['weekly', /週報|周報|進度(?:報告|回報)?$|這週|本週/], ['portfolio', /作品集/], ['game', /遊戲/], ['trip', /旅行|旅遊|遊記/], ['me', /自我介紹|關於我/], ['lesson', /教案|教學|上課|課程/], ['class', /專題|論文|口試|發表|課堂|期[中末]|研究|實驗|報告/], ['pitch', /提案|企劃|募資|比稿|新品|計畫|合作/]];
const kindOf = (about) => KINDS.find(([, re]) => re.test(about))?.[0] || 'outline', bare = (s) => String(s || '').trim().replace(/^[「『"]|[」』"]$/g, '').replace(/^(?:關於|有關)/, '').replace(/的$/, '').trim();

const NEW = new RegExp(`^(做|開|新增|建立?|弄|產生|來|準備)(出)?((?:一|1)?[份個套]|新的?|空白)*(?:關於|有關)?(.{0,30}?)的?(空白)?${IT}(?:(?:叫做?|名稱是|[，,：:])\\s*(.+))?$`, 'i');
export function create(t) {
  const asked = /^(?:請|幫|替我|麻煩|拜託|芝芝|可以|能不能)/.test(String(t).trim()), m = NEW.exec(plain(t)); if (!m || /^(?:把|用|從)/.test(m[4])) return null; const [, verb, , count, topic, blank, named] = m;
  if (/^[做弄準]/.test(verb) && !count && !named && !asked) return null;                    // 「做簡報」可能是自己要做的事
  const about = bare(topic), title = bare(named) || about, empty = !!blank || /空白/.test(count || ''); return { args: { title: title || '未命名的簡報', start: empty ? 'blank' : kindOf(`${about} ${title}`) }, score: title ? 0.88 : 0.82 };
}

// 「把手沖筆記做成簡報」「用這則筆記做一份簡報」
const FROM = [new RegExp(`^(?:把|將)(.{1,40}?)(?:整理|排|做|變|轉|改)(?:成|為)(?:一?[份個套])?${IT}$`, 'i'), new RegExp(`^(?:用|從|拿|根據|依)(.{1,40}?)(?:來)?(?:做|產生|排|弄|生成)(?:出|成)?(?:一?[份個套])?${IT}$`, 'i')];
export async function fromNote(t, ctx) {
  const m = FROM.map((r) => r.exec(plain(t))).find(Boolean); if (!m || /大綱[：:]|錄音|會議(?!筆記|記錄|紀錄)|試算表|表格|^(?:這些|以下)/.test(m[1])) return null; const { noteArg, whichNote } = await import('../notes/which.mjs');
  if (!/筆記|文章|[「『]/.test(m[1])) { const got = await whichNote(m[1], ctx); if (!got.id) return null; }                // 沒說是筆記，就要真的有這一則
  return { ...(await noteArg(m[1], 'note', ctx, '用')), score: 0.92 };
}

const FORMATS = [['pptx', /pptx?|powerpoint|投影片檔|可以(?:再)?改/i], ['pdf', /pdf/i], ['png', /png|jpe?g|圖片|圖檔|照片|^圖$/i], ['html', /html|網頁/i], ['md', /markdown|\bmd\b|文字檔?|大綱/i]], CHOICES = [{ value: 'pptx', label: 'PowerPoint' }, { value: 'pdf', label: 'PDF' }, { value: 'png', label: '圖片' }, { value: 'html', label: '網頁檔' }];
const SAVE = [new RegExp(`^(?:把|將)?(.{0,40}?${IT})(?:整份)?(?:匯出|輸出|另存|存|下載|轉換|轉)(?:成|為)?(.{0,16})$`, 'i'), new RegExp(`^(?:匯出|輸出|下載)(.{0,40}?${IT})(?:成|為)?(.{0,16})$`, 'i')];
export async function save(t) {
  const m = SAVE.map((r) => r.exec(plain(t))).find(Boolean), format = m && FORMATS.find(([, re]) => re.test(m[2].trim()))?.[0]; if (!m || (m[2].trim() && !format)) return null;     // 「把簡報存成模板」是別的事
  const at = await oneArg(m[1], 'deck', DECK, '匯出'), ask = [...(at.ask || []), ...(format ? [] : [{ field: 'format', text: '要存成哪一種？', options: CHOICES }])]; return { args: { ...at.args, ...(format && { format }) }, ...(ask.length && { ask }), score: 0.94 };
}

const ADD = new RegExp(`^(?:在|到|幫|把)?(.{0,30}?${IT})?(?:裡面|裡|中|上)?(?:的)?(最後面?|後面|結尾|第\\s*\\d+\\s*[張頁]後面)?(?:再)?(?:加上?|新增|插入|多加)(?:一|1)?(?:個)?(?:新的)?(?:[張頁](?:新的)?${IT}?|投影片)(?:\\s*[：:，,]\\s*(.{1,200})|(?:叫做?|標題是|寫)\\s*(.{1,80}))?$`, 'i');
export async function add(t) {
  const s = plain(t), m = ADD.exec(s); if (!m || !(new RegExp(IT, 'i').test(s) || openOne(DECK))) return null; const title = bare(m[3] || m[4]), n = /\d+/.exec(m[2] || '')?.[0], name = m[1] ? nameIn(m[1], DECK) : '', at = name ? await oneArg(m[1], 'deck', DECK, '加在') : { args: {} };
  return { args: { ...at.args, ...(title && { title }), ...(n && { at: +n + 1 }) }, ask: [...(at.ask || []), ...(title ? [] : [{ field: 'title', text: '這一張的標題要寫什麼？', type: 'text' }])], score: 0.92 };
}
