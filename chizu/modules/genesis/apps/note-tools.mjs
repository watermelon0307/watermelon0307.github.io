// 小應用和筆記之間的兩個工具：把小應用放進筆記、把筆記做成小應用。畫面上的選單和這裡叫的是同一份函式。
import { foldText } from '../../../core/find.mjs';
import { P, S, T } from '../../home/life/tool.mjs';
import { noteArg, noteTitle, whichNote } from '../../notes/which.mjs';
import { peekApps } from './list.mjs';

const START = /^(?:請|麻煩|可以|幫忙|幫我|替我|我想要?|我要)+/, trim = (t) => t.trim().replace(START, '').replace(/[。！!]+$/, ''), APP = '(?:小應用|小程式|應用程式|應用|app)', note = S('筆記的編號或標題');
const at = (id) => peekApps().find((a) => a.id === id)?.title || id || '';

// ---------- 把小應用放進筆記 ----------
const PIECE = { 清單: 'list', 列表: 'list', 統計: 'stat', 圖表: 'stat', 數字: 'stat', 表單: 'form', 輸入表單: 'form' }, PUT = [
  /^(?:把|將)(.{1,30}?)(?:放|加|插|嵌|貼|塞)(?:入|進|到|在|上)?(?:去)?(.{1,30}?)(?:裡面|裡|後面|最後面|上)?$/,
  /^在(.{1,30}?)(?:裡面|裡|後面|最後面|上)?(?:放|加|插|嵌)(?:入|進|上)?(?:一個|一塊)?(.{1,30})$/
];
/** 「習慣小應用的清單」→ 是哪一個、要哪一塊。名字對得上，或說了小應用，才算 */
function appIn(words) {
  const piece = words.match(/的?(輸入表單|清單|列表|統計|圖表|數字|表單)$/), base = piece ? words.slice(0, piece.index) : words, said = new RegExp(APP, 'i').test(base), name = base.replace(new RegExp(`(?:這個|那個|我的|我做的|自己做的)|\\s*的?${APP}`, 'gi'), '').replace(/^的|的$/g, '').trim(), key = foldText(name), list = peekApps(), full = foldText(words);
  const whole = list.find((a) => foldText(a.title) === full); if (whole) return { app: whole }; const hit = key && (list.find((a) => foldText(a.title) === key) || (said && list.find((a) => foldText(a.title).includes(key) || key.includes(foldText(a.title))))); if (!hit && !said) return null; return { app: hit || null, name, piece: piece && PIECE[piece[1]] };
}
async function putOf(raw, ctx) {
  const t = trim(raw); let m = PUT[0].exec(t), words = m && [m[1], m[2]]; if (!m && (m = PUT[1].exec(t))) words = [m[2], m[1]]; if (!words || !/筆記|[則篇頁]|[「『]/.test(words[1])) return null;
  const x = appIn(words[0]); if (!x) return null; const got = await noteArg(words[1], 'note', ctx, '放進'); if (!got) return null; const list = peekApps(), ask = x.app || !list.length ? [] : [{ field: 'app', text: x.name ? `找不到「${x.name}」，要放哪一個小應用？` : '要放哪一個小應用？', options: list.slice(0, 6).map((a) => ({ value: a.id, label: a.title })) }];
  return { args: { ...got.args, ...(x.app ? { app: x.app.id } : list.length ? {} : { app: x.name || '小應用' }), ...(x.piece && { show: x.piece }) }, ask: [...ask, ...(got.ask || [])], score: 0.975 };
}

// ---------- 把筆記做成小應用 ----------
const KINDS = { quiz: '測驗練習', list: '清單工具', base: '資料庫', calc: '計算工具', teach: '教學頁' }, WHAT = [[/練習|測驗|考試|考題|背|複習|單字|翻卡|題/, 'quiz'], [/清單|勾|待辦/, 'list'], [/資料庫|資料|表格/, 'base'], [/算/, 'calc'], [/教學|課程|學習/, 'teach']];
const TURN = new RegExp(`^(?:把|將|用|拿|從|照|依)(.{1,40}?)(?:的內容|裡的內容)?(?:做|變|改|轉|弄|生成|產生|建立?|整理)(?:成|出|為|一?個)(?:一個|個)?(.{0,16}?)的?(?:${APP}|小工具|工具)$`, 'i');
async function turnOf(raw, ctx) {
  const m = TURN.exec(trim(raw)); if (!m) return null; const [, words, more] = m, said = /筆記|文章|[這那]一?[則篇頁]|[「『《]/.test(words); if (!said && !(await whichNote(words, ctx)).id) return null;
  const got = await noteArg(words, 'note', ctx, '用'); if (!got) return null; const what = more.trim(), as = what && (WHAT.find(([re]) => re.test(what))?.[1] || 'other');
  return { args: { ...got.args, ...(as && { as }), ...(as === 'other' && { say: what }) }, ask: [...(got.ask || []), ...(as ? [] : [{ field: 'as', text: '要做成什麼？', options: Object.entries(KINDS).map(([value, label]) => ({ value, label })) }])], score: 0.975 };
}

export const list = [
  T('note_to_app', '把筆記做成小應用', 'create', 'magic-wand', '照一則筆記的內容做一個小應用，筆記裡的問答、清單、表格、數字、段落會變成第一批資料。只在這台裝置上整理，不送出去。as：quiz 測驗練習、list 清單工具、base 資料庫、calc 計算工具、teach 教學頁、other 其他（要寫 say）。', P({ note, as: S('做成什麼', { enum: [...Object.keys(KINDS), 'other'] }), say: S('其他時，要做成什麼') }, ['note', 'as']), {
    keywords: '筆記 變成 App 小應用 測驗 單字 練習 清單 資料庫 計算 教學', brief: (a) => [noteTitle(a.note), KINDS[a.as] || a.say].filter(Boolean).join(' → '), match: turnOf,
    async run(a) { const { appFromNote } = await import('./note-act.mjs'), { app, spec, from } = await appFromNote(a); return { message: `做好「${app.title}」了：${spec.pages.filter((p) => !p.of).map((p) => p.title).join('、')}。${from.found ? `放進了筆記裡的 ${from.found}。` : '筆記裡沒有找到可以放的內容，先是空的。'}`, ids: [app.id], open: '#/genesis/app/' + app.id, data: { app: app.id } }; } }),
  T('put_app_in_note', '把小應用放進筆記', 'update', 'app-window', '把使用者自己做的小應用放進一則筆記，在筆記裡直接用，資料是同一份。show 是只放哪一種：list 清單、stat 統計、form 輸入表單；不填就放整個。', P({ app: S('哪個小應用', { description: '名稱或編號' }), note, show: S('只放哪一種', { enum: ['list', 'stat', 'form'] }) }, ['app', 'note']), {
    keywords: '小應用 放進筆記 嵌入 插入 元件', brief: (a) => at(a.app), match: putOf,
    preview: async (a) => { const { planPut } = await import('./note-act.mjs'), p = await planPut(a); return `在「${noteTitle(p.note.id)}」最後面放進「${p.app.title}」${p.block.label ? `的${p.block.label}` : ''}`; },
    async run(a) { const { putInNote } = await import('./note-act.mjs'), p = await putInNote(a); return { message: `「${p.app.title}」放進「${noteTitle(p.note.id)}」了，在筆記裡直接用，資料是同一份`, ids: [p.note.id], open: '#/notes/' + p.note.id, undo: true }; } })
];
