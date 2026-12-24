// 小隊：幾位助手照順序接力，或由協調的人決定下一步交給誰。AI 中心的「小隊」和 Flow 的 ai.team 節點用的是同一份設定。
//   team = { title, desc, icon, example 交代的例句, mode:'order' 照順序｜'lead' 由協調決定, perms:['read','create'] 整隊最多能做到哪幾類,
//            limits:{ calls 模型呼叫次數, minutes, coins 虹幣, rounds 審查可以退回幾次, steps 協調最多派幾次 },
//            roles:[{ id, role:'planner'|…, persona 由哪位助手擔任（空的用預設）, prompt 額外交代, provider 指定連線, off }] }
//   runTeam(team｜小隊 id｜角色陣列, { goal, input, signal, maxCost, spaceId, source, ask, confirm, onStep }) → { ok, text, steps, used, stopped, error }
// 每個角色都是一段真的對話：一樣要經過權限與確認，超過上限就停，做好的部分會留著。
import { store } from '../core/store.mjs';
import { shortId } from '../core/id.mjs';
import { nowISO } from '../core/time.mjs';
import { PERMS, titleOf } from '../core/registry.mjs';
import { secrets } from '../core/secrets.mjs';
import { Session, parseJSON } from './agent.mjs';
import { aiReady, AIError } from './providers.mjs';
import { personaOf, personaRaw } from './personas.mjs';
import { wrapData } from './context.mjs';

const role = (id, name, en, icon, tone, persona, job, perms, task) => ({ id, name, en, icon, tone, persona, job, perms, task });
export const ROLES = [
  role('planner', '規劃', 'Planner', 'list-todo', 'cheese', 'secretary', '把目標拆成步驟', ['read'], '把目標拆成最多 7 個步驟，一行一個，寫清楚做什麼、交出什麼。只要計畫，不要開始做。'),
  role('researcher', '研究', 'Researcher', 'binoculars', 'sea', 'researcher', '找資料、標出處', ['read', 'external'], '照計畫找資料：先找使用者自己的內容，再用可以用的搜尋工具。每個重點都附來源（[[標題]] 或網址）；查不到就寫查不到，不要用記憶補。'),
  role('developer', '開發', 'Developer', 'code', 'gray', 'engineer', '寫程式與測試', ['read', 'create'], '寫出可以直接用的程式，附上怎麼測試；用到的假設寫清楚。'),
  role('writer', '撰寫', 'Writer', 'pencil-line', 'taro', 'editor', '把資料寫成成品', ['read', 'create'], '根據前面的資料寫出成品。只用前面有的事實；出處保留在句子後面。'),
  role('executor', '執行', 'Executor', 'zap', 'matcha', 'runner', '用工具動手做', ['read', 'create', 'update', 'delete', 'share', 'external'], '用工具把需要動手的步驟做完，一次一步。最後列出做成了什麼、沒做成什麼。沒有成功的不要說成功。'),
  role('reviewer', '審查', 'Reviewer', 'badge-check', 'strawberry', 'analyst', '驗證結果，不行就退回', ['read'], '對照目標檢查成果：有沒有漏、有沒有根據、前後有沒有矛盾。第一行只寫「通過」或「退回」；退回時接著列出最多三點要改的，具體到可以照做。'),
  role('memory', '記錄', 'Memory', 'notebook-pen', 'taro', 'editor', '把前面的內容濃縮給下一位', [], '把目前為止的內容整理成給下一位看的摘要：目標、已經確定的事、重要資料與出處、還沒解決的。600 字以內，不要加入新的判斷。'),
  role('guardian', '把關', 'Guardian', 'shield-check', 'caramel', '', '檢查權限、費用與敏感內容', [], ''),
  role('coordinator', '協調', 'Coordinator', 'waypoints', 'cocoa', 'chizu', '決定交給誰，最後合成結果', ['read'], '把大家的成果合成一份可以直接用的結果，重複的合併、矛盾的並列。不要寫過程。')
];
export const roleOf = (id) => ROLES.find((r) => r.id === id) || ROLES[0];
export const DEFAULT_LIMITS = { calls: 20, minutes: 10, coins: 500, rounds: 1, steps: 8 };
export const DEFAULT_PERMS = ['read', 'create'];
export const makeRole = (id, more) => ({ id: 'r' + shortId(6), role: id, persona: '', prompt: '', provider: null, off: false, ...more });
const team = (id, icon, title, desc, example, roles, more) => ({ id, icon, title, desc, example, mode: 'order', perms: DEFAULT_PERMS, limits: {}, roles, ...more });
export const TEAM_TEMPLATES = [
  team('report', 'file-text', '研究報告', '找資料、寫成報告，再檢查每一句有沒有根據', '整理我最近關於室內植物的筆記，寫一份新手指南', ['guardian', 'planner', 'researcher', 'writer', 'reviewer']),
  team('library', 'library', '整理知識庫', '看過一批筆記，提出分類與標籤的建議，你同意才動手', '把還沒分類的筆記分成幾個主題，並加上標籤', ['guardian', 'researcher', 'planner', 'executor', 'reviewer'], { perms: ['read', 'create', 'update'] }),
  team('app', 'code', '做一個小工具', '先定規格，再寫程式，最後照規格檢查', '做一個可以記錄每天喝水杯數的小工具', ['guardian', 'planner', 'developer', 'reviewer']),
  team('project', 'chart-column', '專案進度檢查', '讀專案的待辦與日程，找出落後和風險，寫成一頁說明', '檢查目前進行中的專案，哪些事可能來不及', ['guardian', 'researcher', 'writer', 'reviewer'], { perms: ['read'] }),
  team('doc', 'notebook-text', '製作文件', '協調的人看情況派工，直到文件完成', '把產品想法寫成一份給朋友看的說明文件', ['guardian', 'coordinator', 'researcher', 'writer', 'reviewer', 'memory'], { mode: 'lead' })
];
export const fromTemplate = (t) => ({ title: t.title, desc: t.desc, icon: t.icon, mode: t.mode, perms: [...t.perms], limits: { ...DEFAULT_LIMITS, ...t.limits }, roles: t.roles.map((r) => makeRole(r)), example: t.example });
// 例句以前放在 sample，和「這是範例資料」的記號撞名，自己組的小隊會被當成範例清掉；舊的小隊還讀得回來
export const exampleOf = (t) => t?.example || (typeof t?.sample === 'string' ? t.sample : '');
// 小隊 id、範本 id、角色陣列（['planner', …] 或完整的角色物件）都收
export function resolveTeam(t) {
  if (typeof t === 'string') { const o = store.peek(t), tpl = TEAM_TEMPLATES.find((x) => x.id === t); if (o?.kind === 'team' && !o.deletedAt) t = o; else if (tpl) t = fromTemplate(tpl); else throw new Error('找不到這個小隊，可能已經刪掉了'); }
  if (Array.isArray(t)) t = { roles: t };
  const roles = (t.roles || []).map((r) => (typeof r === 'string' ? makeRole(r) : { ...makeRole(r.role || r.id), ...r })).filter((r) => !r.off && ROLES.some((x) => x.id === r.role));
  if (!roles.some((r) => r.role !== 'guardian')) throw new Error('小隊裡至少要有一位會做事的角色');
  return { title: t.title || '小隊', mode: t.mode === 'lead' ? 'lead' : 'order', perms: Array.isArray(t.perms) ? t.perms : DEFAULT_PERMS, limits: { ...DEFAULT_LIMITS, ...t.limits }, roles };
}
// 這個角色真正能用的權限：角色該有的 ∩ 整隊允許的 ∩ 那位助手自己被允許的
export const permsOf = (r, t) => roleOf(r.role).perms.filter((p) => t.perms.includes(p) && (!personaRaw(r.persona || roleOf(r.role).persona)?.tools?.perms || personaRaw(r.persona || roleOf(r.role).persona).tools.perms.includes(p)));
export const whoOf = (r) => personaRaw(r.persona || roleOf(r.role).persona) || null;

const clip = (s, n) => (s.length > n ? s.slice(0, n) + `\n（後面還有 ${s.length - n} 字沒有附上）` : s);
const MAKERS = ['researcher', 'developer', 'writer', 'executor', 'planner', 'coordinator'];
class Stop extends Error {}

export async function runTeam(which, { goal, input = '', signal, maxCost, spaceId = null, ask, confirm, onStep } = {}) {
  const t = resolveTeam(which), L = { ...t.limits, ...(maxCost ? { coins: Math.min(+maxCost, t.limits.coins || Infinity) } : null) }, began = Date.now();
  goal = String(goal || '').trim(); if (!goal) throw new Error('先寫下這一隊要完成什麼');
  if (!aiReady('chat')) throw new AIError('小隊要接上模型才能跑', 'none');
  const run = { goal, steps: [], used: { calls: 0, tokens: 0, coins: 0, ms: 0 }, state: 'run', ok: false, text: '', stopped: null, error: null };
  const tell = () => { run.used.ms = Date.now() - began; onStep?.({ ...run, used: { ...run.used }, steps: run.steps.map((s) => ({ ...s })) }); };
  let live = null, digest = null;                                                  // digest：記錄的人整理過的摘要，之後的人看摘要就好
  const over = () => (run.used.calls >= L.calls ? `已經呼叫模型 ${run.used.calls} 次，到了這一隊的上限` : L.coins && run.used.coins >= L.coins ? `已經用了 ${run.used.coins} 虹幣，到了這一隊的上限` : Date.now() - began > L.minutes * 60000 ? `已經跑了 ${L.minutes} 分鐘，到了這一隊的上限` : '');
  const gate = () => { if (signal?.aborted) throw new Stop('已停止'); const m = over(); if (m) throw new Stop(m); };
  const add = (r, more) => { const d = roleOf(r.role), who = whoOf(r), s = { id: shortId(6), role: d.id, name: d.name, who: who?.title || '', persona: who?.id || '', status: 'run', text: '', did: [], at: nowISO(), ms: 0, calls: 0, coins: 0, ...more }; run.steps.push(s); tell(); return s; };
  const sofar = () => { const list = run.steps.filter((s) => s.text && s.role !== 'guardian' && (!digest || run.steps.indexOf(s) >= run.steps.indexOf(digest))); return list.map((s) => `【${s.name}】\n${clip(s.text, 5000)}`).join('\n\n'); };

  // 讓一位角色做他的那一段
  async function play(r, task) {
    gate(); const d = roleOf(r.role), p = personaOf(r.persona || d.persona), step = add(r), t0 = Date.now(), seen = new Set(), base = { ...run.used };
    const s = new Session({ persona: p.id, save: false, sub: true, spaceId, over: { title: `${d.name}・${p.title}`, prompt: [`你是「${t.title}」這個小隊裡負責「${d.name}」的人：${d.job}。只做自己這一段，做完就交給下一位。`, p.prompt, r.prompt && `另外交代：${r.prompt}`].filter(Boolean).join('\n'), tools: { ...p.tools, perms: permsOf(r, t), ...(permsOf(r, t).length ? null : { mode: 'none' }) }, provider: r.provider || p.provider } });
    live = s; const halt = () => s.stop(); signal?.addEventListener('abort', halt, { once: true });
    const un = s.messages.subscribe((list) => {
      const m = list.at(-1); if (m?.role !== 'ai') return;
      step.text = m.parts.filter((x) => x.t === 'text').map((x) => x.text).join('\n\n'); step.did = m.parts.filter((x) => x.t === 'step').map((x) => ({ id: x.id, title: x.title, perm: x.perm, status: x.status, message: x.message || '', ids: x.ids || [], undoId: x.undoId || null }));
      step.calls = m.usage?.calls || 0; step.coins = m.usage?.coins || 0; step.ms = Date.now() - t0;
      run.used = { ...run.used, calls: base.calls + step.calls, coins: base.coins + step.coins, tokens: base.tokens + (m.usage?.in || 0) + (m.usage?.out || 0) };
      for (const x of m.parts) {                                                     // 需要使用者決定的，轉給外面；沒有人可以問就當作不同意
        if (seen.has(x.id)) continue;
        if (x.t === 'step' && x.status === 'ask') { seen.add(x.id); Promise.resolve(confirm ? confirm({ title: x.title, name: x.name, perm: x.perm, args: x.args, preview: x.preview, step: { ...step } }) : false).then((v) => s.reply(x.id, v || null)); }
        if (x.t === 'ask' && !x.done) { seen.add(x.id); Promise.resolve(ask ? ask(`${d.name}想問：${x.question}`, x.options) : null).then((v) => s.reply(x.id, v)); }
      }
      tell(); if (over() && s.busy.peek() && !step.halted) { step.halted = true; setTimeout(halt); }
    });
    try {
      const m = await s.send([`目標：${goal}`, input && wrapData('補充資料', clip(String(input), 12000)), sofar() && `目前為止大家交出來的：\n${sofar()}`, `現在輪到你（${d.name}）：${task || d.task}`].filter(Boolean).join('\n\n'));
      if (m?.state === 'error') { step.status = 'bad'; step.error = m.error?.message || '沒有完成'; throw Object.assign(new Error(step.error), { code: m.error?.code }); }
      if (m?.state === 'stopped') { step.status = 'stop'; gate(); throw new Stop('已停止'); }
      step.status = 'ok'; return step;
    } finally { un(); signal?.removeEventListener('abort', halt); live = null; if (step.status === 'run') step.status = 'stop'; tell(); }
  }
  // 審查：退回就請上一位做東西的人改，最多退回 rounds 次
  async function review(r) {
    for (let k = 0; ; k++) {
      const s = await play(r), first = s.text.trim().split('\n')[0].replace(/[*#「」。\s]/g, ''); s.verdict = /退回|不通過|未通過/.test(first) ? 'back' : 'pass'; tell();
      const maker = s.verdict === 'back' && k < L.rounds && [...run.steps].reverse().find((x) => MAKERS.includes(x.role) && x.status === 'ok'); if (!maker) return;
      const again = t.roles.find((x) => x.role === maker.role && (whoOf(x)?.id || '') === maker.persona) || t.roles.find((x) => x.role === maker.role);
      const fix = await play(again, `審查的人退回了，照他寫的意見修改，交出改好的完整內容，不要只寫改了什麼。`); fix.round = k + 1; tell();
    }
  }
  // 把關不靠模型判斷：權限和上限由程式擋，這裡把範圍講清楚，並檢查交代的內容有沒有夾帶金鑰
  function guard(r) {
    const s = add(r), can = [...new Set(t.roles.flatMap((x) => permsOf(x, t)))], leak = JSON.stringify(secrets.redact({ goal, input: String(input) })) !== JSON.stringify({ goal, input: String(input) });
    s.text = [`可以做：${can.map((p) => PERMS[p]).join('、') || '只能討論，不能用工具'}。修改、刪除、分享和對外連線，會照你的權限設定先問。`, `上限：呼叫模型 ${L.calls} 次、${L.minutes} 分鐘${L.coins ? `、${L.coins} 虹幣` : ''}，超過就停。`, leak && '交代的內容裡有看起來像金鑰的文字，先停下來。請把它拿掉，改存到「憑證」。'].filter(Boolean).join('\n');
    s.status = leak ? 'bad' : 'ok'; if (leak) { s.error = '內容裡有像金鑰的文字'; tell(); throw new Error('交代的內容裡有看起來像金鑰的文字，先停下來了'); } tell();
  }
  async function one(r, task) { if (r.role === 'guardian') return guard(r); if (r.role === 'reviewer') return review(r); const s = await play(r, task); if (r.role === 'memory') digest = s; return s; }
  // 協調：每一輪看目前的成果，決定下一步交給誰
  async function lead() {
    const boss = t.roles.find((r) => r.role === 'coordinator') || makeRole('coordinator'), crew = t.roles.filter((r) => !['coordinator', 'guardian'].includes(r.role));
    for (const g of t.roles.filter((r) => r.role === 'guardian')) guard(g);
    for (let i = 0; i < L.steps; i++) {
      const s = await play(boss, `決定下一步交給誰。隊員：${crew.map((r) => `${r.role}（${roleOf(r.role).name}：${roleOf(r.role).job}）`).join('、')}。成果已經可以交差就用 done。只輸出一個 JSON：{"next":"隊員代號或 done","task":"要他做什麼，寫清楚","why":"一句話理由"}`);
      let pick = {}; try { pick = parseJSON(s.text); } catch { /* 看不懂就當作做完了 */ } s.plan = { next: pick.next || 'done', why: pick.why || '' }; s.text = pick.why || (pick.next && pick.next !== 'done' ? '' : '可以收尾了'); tell();
      const r = crew.find((x) => x.role === pick.next); if (!r) break; await one(r, pick.task);
    }
    await play(boss);
  }
  try {
    if (t.mode === 'lead') await lead(); else for (const r of t.roles) await one(r);
    run.ok = true; run.state = 'done';
  } catch (e) {
    const stop = e instanceof Stop || signal?.aborted; run.state = stop ? 'stopped' : 'error'; run.stopped = stop ? e.message || '已停止' : null; run.error = stop ? null : { message: e.message, code: e.code || '' }; if (!stop) console.warn('小隊沒有跑完', e);
  } finally { live?.stop(); }
  // 成果：最後一位交出東西的人寫的（審查、摘要、把關不算）
  run.text = [...run.steps].reverse().find((s) => MAKERS.includes(s.role) && s.text && !s.plan && s.status === 'ok')?.text || ''; tell();
  return run;
}
// 跑完記在小隊上（最近 5 次），不進復原
export function keepRun(id, run) { if (!store.peek(id)) return; const brief = { id: shortId(8), at: nowISO(), goal: run.goal, ok: run.ok, state: run.state, text: clip(run.text, 20000), used: run.used, stopped: run.stopped, error: run.error, steps: run.steps.map((s) => ({ ...s, text: clip(s.text, 4000) })) }; store.update(id, (d) => { d.runs = [brief, ...(d.runs || [])].slice(0, 5); d.lastRun = { at: brief.at, ok: brief.ok }; }, { undo: false }); }
export const teamTitle = (id) => titleOf(store.peek(id));
