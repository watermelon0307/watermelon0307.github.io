// 聽到的一句話 → 要做的事。走芝芝的離線規則和工具：看資料直接做，改動、刪除、送出去的一定先問。
//   obey(文字)；history 是每一句的經過 [{ id, text, state, brief, message, … }]
//     state：think 在想｜ask 要補一個答案（q）｜confirm 等你點頭（preview）｜done｜fail｜no 你說不要｜none 聽不懂
import { signal } from '../../core/lib.mjs';
import { shortId } from '../../core/id.mjs';
import { Denied, modules, runTool, tools } from '../../core/registry.mjs';

export const history = signal([]);
const waits = new Map(), SURE = 0.7, put = (id, p) => { history.value = history.peek().map((x) => (x.id === id ? { ...x, ...p } : x)); };
const wait = (id, p) => { put(id, p); return new Promise((ok) => waits.set(id, ok)); };
/** 畫面上按了選項、確定或不要 */
export function reply(id, v) { const ok = waits.get(id); waits.delete(id); ok?.(v); }
export const waiting = () => history.value.find((x) => x.state === 'ask' || x.state === 'confirm') || null;
// 「把買牛奶改成買豆漿」：前後都是「買…」，是換名字，不是換地方
const RENAME = /^([把將]?)(([\u3400-\u9fff]).{1,14}?)改成(\3.{1,14})$/, IS_WHEN = /^[週星下這本明後今早晚上中\d一二兩三四五六七八九十]/;
const renamed = (t) => { const m = RENAME.exec(t); return m && !IS_WHEN.test(m[4]) ? `${m[1]}${m[2]}改名為${m[4]}` : t; };
/** 口語的客套和句尾的標點不影響意思 */
export const plainOrder = (t) => renamed(t.trim().replace(/[。！!，,、\s]+$/, '').replace(/^(?:那個|嗯|欸|請你?|麻煩(?:你)?|可不可以|可以)[，,\s]*/, '').replace(/^幫我(?=打開|開啟|切|新增|加|記|寫|做)/, '').replace(/([\u3400-\u9fff])\s+(?=[\u3400-\u9fff])/g, '$1')).replace(/^(?:新增|新|加|記|寫|做)(?:一?[則篇個]|下)?筆記[，：:\s]*(?=.)/, '新增筆記 ');
/** 「打開日曆」：名字對不上時，用模組的關鍵字找（日曆＝日程） */
function pageFor(text) { const m = /^(?:打開|開啟|切到|切換到|帶我去|回到|去|看)\s*(.+?)(?:頁面|畫面|功能)?$/.exec(text); if (!m || !tools.has('open_page')) return null; const w = m[1].trim(), hit = [...modules.values()].find((x) => !x.hidden && (x.name === w || x.alias?.includes(w))) || [...modules.values()].find((x) => !x.hidden && String(x.keywords || '').split(/\s+/).includes(w)); return hit ? { tool: tools.get('open_page'), args: { page: hit.id }, score: 0.95, ask: null } : null; }
/** 規則讀出來的檢查清單是一格一格的，工具要的是文字 */
export const argsOf = (p) => { const a = structuredClone(p.args); if (a.checklist) a.checklist = a.checklist.map((c) => c?.title ?? c); return a; };
const setPath = (args, field, v) => { const path = String(field).split('.'); let o = args; while (path.length > 1) o = o[path.shift()] ||= {}; o[path[0]] = v; };

/** 前一句還在做就等一下：剛說「新增買牛奶」接著說「改到明天」，才找得到那一筆。最多等四秒，不讓一件久的事擋住後面 */
async function turn(id) {
  let off, end; await new Promise((ok) => { end = setTimeout(ok, 4000); off = history.subscribe((l) => { if (!l.slice(l.findIndex((x) => x.id === id) + 1).some((x) => x.state === 'think')) ok(); }); }); clearTimeout(end); off();
}
export async function obey(said) {
  const text = plainOrder(said), id = shortId(); if (!text) return null; const old = waiting(); if (old) { const yes = /^(?:好|對|是|可以|確定|沒錯|做吧|要)/.test(text), no = /^(?:不|取消|算了|停)/.test(text); if (old.state === 'confirm' && (yes || no)) { reply(old.id, yes); return old.id; } if (old.state === 'ask') { reply(old.id, text); return old.id; } reply(old.id, null); }
  history.value = [{ id, text, state: 'think', at: Date.now() }, ...history.peek()].slice(0, 30);
  try {
    if ((await import('../../text/care.mjs')).needsCare(text)) { put(id, { state: 'done', message: '芝芝在旁邊回你了' }); (await import('../../shell/ai.mjs')).ask(text); return id; }
    await turn(id); const { plan, readAnswer } = await import('../../ai/rules.mjs'), p = pageFor(text) || (await plan(text))[0]; if (!p) { put(id, { state: 'none' }); return id; }
    const args = argsOf(p); for (const q of p.ask || []) { let v = await wait(id, { state: 'ask', q, tool: p.tool.title }); v = v == null ? null : await readAnswer(q, v); if (v == null) { put(id, { state: 'no', q: null }); return id; } setPath(args, q.field, v); q.apply?.(args, v); }
    const brief = p.tool.brief?.(args) || p.tool.title; put(id, { brief, icon: p.tool.icon, q: null });
    if (p.score < SURE && p.tool.perm !== 'read' && !(await wait(id, { state: 'confirm', unsure: true }))) { put(id, { state: 'no' }); return id; }
    put(id, { state: 'think' }); const r = await runTool(p.tool.name, args, { source: 'voice', confirm: ({ preview }) => wait(id, { state: 'confirm', preview, unsure: false }) }); put(id, { state: 'done', message: r.message || brief, open: r.open, undoId: r.undoId });
  } catch (e) { put(id, e instanceof Denied && /選擇不執行/.test(e.message) ? { state: 'no' } : { state: 'fail', message: e.message || '沒有做成，再試一次。' }); }
  return id;
}
