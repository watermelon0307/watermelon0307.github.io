// 芝芝、指令面板、造物都叫得到的自動化工具。這份開機就載入，所以引擎一律在 run 裡才拿。
import { store } from '../../core/store.mjs';
import { titleOf, Denied } from '../../core/registry.mjs';
import { fmtRelDay, timeOf } from '../../core/time.mjs';
import { engine, start, ended } from './live.mjs';

const S = (title, more) => ({ type: 'string', title, ...more }), obj = (properties, required = []) => ({ type: 'object', properties, required });
const WHICH = S('哪一條自動化', { description: '自動化的名稱或編號（flow_…）' });
const flows = () => store.all('flow', { archived: false });
const norm = (s) => String(s || '').toLowerCase().replace(/[\s「」『』"'，。,.!！?？・]/g, '');

// ---------- 找是哪一條 ----------
// 名稱整個出現在句子裡最準；否則看有多少字重疊（「晨間簡報」對得到「每日晨間簡報」）
function rank(text) {
  const t = norm(text); if (!t) return [];
  return flows().map((f) => { const n = norm(titleOf(f)); let s = 0; if (n === t) s = 1; else if (t.includes(n)) s = 0.95; else if (n.includes(t) && t.length > 1) s = 0.9; else { const hit = [...new Set(n)].filter((c) => t.includes(c)).length; s = (hit / Math.max(3, new Set(n).size)) * 0.8; } return { f, s }; }).filter((x) => x.s > 0.55).sort((a, b) => b.s - a.s);
}
function pick(which) {
  const own = store.peek(which); if (own?.kind === 'flow' && !own.deletedAt) return own;
  const list = rank(which); if (list.length === 1 || (list[0] && list[0].s - (list[1]?.s || 0) > 0.08)) return list[0].f;
  if (list.length) throw new Error(`有好幾條像「${which}」的：${list.slice(0, 4).map((x) => titleOf(x.f)).join('、')}。說清楚是哪一條。`);
  throw new Error(flows().length ? `找不到「${which}」。現在有：${flows().slice(0, 8).map(titleOf).join('、')}` : '還沒有任何自動化。可以說一句想自動完成的事，請我建立。');
}
// 離線規則共用：句子裡有這個動作，再找是哪一條；找不到或有好幾條就問
function byName(text, verb, score = 0.94) {
  const m = verb.exec(text.trim()); if (!m) return null;
  const rest = text.replace(m[0], '').replace(/(自動化|工作流|流程|這條|那條|一下|請|幫我|把)/g, '').trim(), list = rank(rest);
  if (!rest || !list.length) return /自動化|工作流|流程/.test(text) && flows().length ? { args: {}, score: 0.8, ask: [{ field: 'workflow', text: '哪一條自動化？', options: flows().slice(0, 6).map((f) => ({ label: titleOf(f), value: f.id })) }] } : null;
  if (list.length > 1 && list[0].s - list[1].s < 0.08) return { args: {}, score: 0.85, ask: [{ field: 'workflow', text: '你說的是哪一條？', options: list.slice(0, 5).map((x) => ({ label: titleOf(x.f), value: x.f.id })) }] };
  return { args: { workflow: list[0].f.id }, score: Math.min(score, 0.5 + list[0].s / 2) };
}

// ---------- 說明 ----------
const when = (iso) => `${fmtRelDay(iso)} ${timeOf(iso)}`;
const line = (m, f) => ({ id: f.id, 名稱: titleOf(f), 觸發: m.describeTrigger(f.trigger), 狀態: f.enabled ? '啟用中' : '已暫停', 下次: (f.enabled && m.nextRuns(f, { count: 1 })[0]) || undefined, 上次: f.lastRun ? `${m.stateInfo(f.lastRun.status).name}（${when(f.lastRun.at)}）` : '還沒跑過' });
const steps = (m, f) => m.order(f).map((id) => f.nodes.find((n) => n.id === id)).filter((n) => n && !n.off).map((n) => n.name);
const lacking = (m, f) => m.neededPermissions(m.normalize(f)).filter((p) => !(f.granted || []).includes(p));
// 沒允許過的權限不能由芝芝代為允許。人就在對話前面時，跳出和按「執行」一樣的那一張，由他自己看過、自己按；其他時候說清楚要去哪裡允許
async function mustAllow(m, f, ctx, ok) {
  const stop = (text, open) => Object.assign(new Error(text), { open }), bad = m.validate(m.normalize(f)).find((x) => x.level === 'error'); if (bad) throw stop(`「${titleOf(f)}」還不能執行：${bad.text}。打開它設定好再試。`, '#/flow/edit/' + f.id);
  const n = lacking(m, f).length; if (!n) return f;
  if (((ctx?.session && !ctx.session.sub) || ctx?.source === 'user') && !document.hidden) { const { askPerms } = await import('./parts.mjs'); if (await askPerms(f, ok)) return store.peek(f.id); throw new Denied('你選擇先不允許，所以沒有執行'); }
  throw stop(`「${titleOf(f)}」有 ${n} 項權限還沒允許過，要由你自己看過再決定。在「自動化 → 工作流」打開它的開關，就會列出要允許什麼。`, '#/flow/list');
}
const doing = async (which) => { const m = await engine(), f = pick(which); return `${titleOf(f)}（${m.describeTrigger(f.trigger)}）\n步驟：${steps(m, f).join(' → ') || '還沒有步驟'}`; };
const settle = (r, ms) => Promise.race([r.done, new Promise((ok) => setTimeout(() => ok(null), ms))]);

export const flowTools = [
  { name: 'list_workflows', title: '列出自動化', core: true, perm: 'read', keywords: '自動化 工作流 流程 排程 有哪些', desc: '列出使用者的自動化：名稱、什麼時候觸發、有沒有啟用、下次與上次執行。', params: obj({ filter: S('範圍', { enum: ['all', 'enabled', 'paused'], default: 'all' }) }),
    async run({ filter }) { const m = await engine(), l = flows().filter((f) => filter === 'enabled' ? f.enabled : filter === 'paused' ? !f.enabled : true); return { message: l.length ? `${l.length} 條自動化，${l.filter((f) => f.enabled).length} 條啟用中` : '還沒有自動化', ids: l.map((f) => f.id), data: l.map((f) => line(m, f)), open: '#/flow/list' }; },
    match: (t) => (/^(我)?(有|現在有|目前有|列出)?(哪些|什麼|所有|全部)(的)?(自動化|工作流|排程)|^(列出|看看|查看)(我的|所有|全部)?(自動化|工作流)/.test(t.trim()) ? { args: { filter: /啟用|運作/.test(t) ? 'enabled' : /暫停|停用/.test(t) ? 'paused' : 'all' }, score: 0.94 } : null) },

  { name: 'get_workflow', title: '看一條自動化的內容', perm: 'read', keywords: '步驟 內容 說明 在做什麼', desc: '讀一條自動化的步驟、觸發方式、需要的權限和白話說明。修改或解釋之前先用它。', params: obj({ workflow: WHICH }, ['workflow']),
    async run({ workflow }) { const m = await engine(), f = pick(workflow); let text = ''; try { text = await m.explainFlow(f); } catch { /* 說明做不出來就只給步驟 */ } return { message: titleOf(f), ids: [f.id], open: '#/flow/edit/' + f.id, data: { ...line(m, f), 說明: text || undefined, 步驟: f.nodes.map((n) => ({ id: n.id, 類型: n.type, 名稱: n.name, 接在: n.dependsOn, 停用: n.off || undefined })), 執行方式: m.MODES.find((x) => x.id === f.executionMode)?.name, 還沒允許的權限: lacking(m, f) } }; } },

  { name: 'create_workflow', title: '建立自動化', core: true, perm: 'create', keywords: '自動化 工作流 每天 定時 自動 排程 當 之後', desc: '用一句話建立一條自動化（例如「每天早上七點整理行程和待辦寫成簡報」）。建立後是停用的，要使用者看過並允許權限才會啟用。text 照使用者的原話，不要改寫。', params: obj({ text: S('想自動完成的事'), title: S('名稱，不填就自動取') }, ['text']), brief: ({ text }) => `建立自動化：${text}`,
    async run({ text, title }, ctx) {
      const m = await engine(); let r = await m.generateFlow(text, {}); const answers = {};
      if (r.questions?.length && ctx.ask) { for (const q of r.questions.slice(0, 3)) { const v = await ctx.ask(q.text, (q.options || []).map((o) => o.label ?? o)); if (v != null) answers[q.id] = (q.options || []).find((o) => (o.label ?? o) === v)?.value ?? v; } if (Object.keys(answers).length) r = await m.generateFlow(text, { answers }); }
      if (!r.flow?.nodes?.length) throw new Error('這句話還排不出步驟。多說一點：什麼時候開始、要讀什麼、做完放哪裡。');
      const { id, ...data } = r.flow, f = store.create('flow', { ...data, title: title || data.title, enabled: false, granted: [] }, { label: '建立自動化' });
      return { message: `建立了「${titleOf(f)}」：${m.describeTrigger(f.trigger)}，${steps(m, f).length} 個步驟。現在是停用的，看過再打開。`, ids: [f.id], open: '#/flow/edit/' + f.id, data: { ...line(m, f), 步驟: steps(m, f), 備註: r.notes, 還要問使用者: r.questions?.filter((q) => !(q.id in answers)).map((q) => q.text) } };
    },
    match(t) {
      const s = t.trim(); if (/^(執行|跑|暫停|停止|停用|啟用|打開|關掉|刪除)/.test(s) || s.length < 6) return null;
      const m = /^(?:請|幫我)?(?:建立|新增|做|設定|弄)(?:一個|一條)?(?:新的)?(?:自動化|工作流|流程)[：:，,]?\s*(.*)$/.exec(s); if (m) return m[1] ? { args: { text: m[1] }, score: 0.96 } : { args: {}, score: 0.9, ask: [{ field: 'text', text: '想讓什麼自動完成？', options: ['每天早上七點生成晨間簡報', '每天晚上備份所有筆記', '每週日晚上整理下週計畫'] }] };
      const time = /每(天|日|週|周|個月|月|小時|隔|星期|個?平日)|(當|只要|每當|一旦).{1,16}(時|後|就)|(新增|匯入|收到|完成).{1,10}(時|後|之後).{0,4}(就|自動|幫)/.test(s), work = /(自動|整理|備份|彙整|摘要|生成|產生|同步|統計|轉錄|寫成|匯出|檢查)/.test(s);
      // 「整理每週報告」說的是哪一種報告，是自己要做的一件事；「每週整理報告」才是固定要跑的
      if (!/自動/.test(s) && /(?:完成|整理|寫|做|看|讀|更新|檢查|準備|製作|彙整|統計|產生|繳|交)每(?:日|週|周|月|季|年)(?![一二三四五六日天\d])/.test(s)) return null;
      return time && work ? { args: { text: s }, score: /自動/.test(s) ? 0.95 : 0.88 } : null;
    } },

  { name: 'edit_workflow', title: '修改自動化', perm: 'update', keywords: '改 調整 加一步 換時間', desc: '用一句話修改現有的自動化（例如「改成平日八點」「最後加一步寄通知」）。會先留下目前的版本。', params: obj({ workflow: WHICH, change: S('要改什麼，照使用者的原話') }, ['workflow', 'change']), brief: ({ change }) => `修改自動化：${change}`,
    async preview({ workflow, change }) { const m = await engine(), f = pick(workflow), r = await m.editFlow(f, change), d = m.diffFlows(f, r.flow); return d.length ? `「${titleOf(f)}」\n${d.map((x) => '・' + x.text).join('\n')}` : `「${titleOf(f)}」看起來不用改，或這句話還看不懂。`; },
    async run({ workflow, change }) { const m = await engine(), f = pick(workflow), r = await m.editFlow(f, change), d = m.diffFlows(f, r.flow); if (!d.length) throw new Error('沒有找到可以改的地方。說清楚是哪一步、要改成什麼。'); await m.saveVersion(f.id, '芝芝修改前'); const { id, granted, enabled, ...data } = r.flow, more = m.neededPermissions(r.flow).some((p) => !(f.granted || []).includes(p)); store.update(f.id, { ...data, ...(more && f.enabled ? { enabled: false } : null) }, { label: `修改「${titleOf(f)}」` }); return { message: `改好了：${d.map((x) => x.text).join('；')}${more && f.enabled ? '。多了新的權限，先停用，請使用者看過再打開' : ''}`, ids: [f.id], open: '#/flow/edit/' + f.id, data: { 改動: r.changes || d } }; } },

  { name: 'run_workflow', title: '執行自動化', core: true, perm: 'update', keywords: '執行 跑 啟動 現在', desc: '立刻執行一條自動化。preview 為 true 時只預覽、不改任何資料。權限沒允許過的會拒絕，並說明要使用者去哪裡允許。', params: obj({ workflow: WHICH, preview: { type: 'boolean', title: '只預覽', default: false } }, ['workflow']), brief: ({ preview }) => (preview ? '預覽一條自動化' : '立刻執行一條自動化'), preview: ({ workflow }) => doing(workflow),
    async run({ workflow, preview }, ctx) {
      const m = await start(); let f = pick(workflow); if (!preview) f = await mustAllow(m, f, ctx, '允許並執行');
      const r = await m.runFlow(f.id, { mode: preview ? 'draft' : 'live', source: 'ai' }), end = await settle(r, 20000), now = end || r.run.peek(), s = m.stateInfo(now.status).name, where = '#/flow/run/' + r.id;
      if (now.status === 'failed' || now.status === 'timed_out') { const d = m.diagnose(now); return { message: `「${titleOf(f)}」${s}：${d.why}`, ids: [f.id], open: '#/flow/doctor/' + r.id, data: { run: r.id, 原因: d.why, 修法: d.steps.map((x) => x.text) } }; }
      return { message: ended(now) ? `「${titleOf(f)}」${preview ? '預覽好了，沒有動到資料' : s}` : `「${titleOf(f)}」${now.status === 'approval' ? '停下來等你確認' : '還在跑'}`, ids: [f.id], open: where, data: { run: r.id, 狀態: s, 每一步: Object.entries(now.nodes).map(([k, n]) => ({ 步驟: f.nodes.find((x) => x.id === k)?.name || k, 狀態: n.status, 結果: n.output ? JSON.stringify(n.output).slice(0, 400) : undefined })) } };
    },
    match: (t) => byName(t, /^(?:請|幫我)?(?:立刻|馬上|現在)?(?:執行|跑一下|跑|啟動一次|試跑)/) },

  { name: 'enable_workflow', title: '啟用自動化', perm: 'update', keywords: '打開 啟用 開始 恢復', desc: '把一條自動化打開，之後會照觸發方式自動執行。權限沒允許過的會拒絕。', params: obj({ workflow: WHICH }, ['workflow']), brief: () => '啟用一條自動化', preview: ({ workflow }) => doing(workflow),
    async run({ workflow }, ctx) { const m = await start(), f = pick(workflow); if (f.enabled) return { message: `「${titleOf(f)}」本來就是啟用的`, ids: [f.id] }; await mustAllow(m, f, ctx, '允許並啟用'); await m.setEnabled(f.id, true); const next = m.nextRuns(store.peek(f.id), { count: 1 })[0]; return { message: `已啟用「${titleOf(f)}」${next ? `，下次 ${when(next)}` : ''}。芝芝開著的時候才會執行`, ids: [f.id], open: '#/flow/list' }; },
    match: (t) => byName(t, /^(?:請|幫我)?(?:啟用|打開|開啟|恢復|重新啟用)/, 0.93) },

  { name: 'pause_workflow', title: '暫停自動化', perm: 'update', keywords: '暫停 停用 關掉 不要再', desc: '暫停一條自動化，不再自動執行；正在跑的那一次會跑完。', params: obj({ workflow: WHICH }, ['workflow']), brief: () => '暫停一條自動化', preview: async ({ workflow }) => `「${titleOf(pick(workflow))}」不會再自動執行，隨時可以再打開。`,
    async run({ workflow }) { const m = await engine(), f = pick(workflow); if (!f.enabled) return { message: `「${titleOf(f)}」本來就是暫停的`, ids: [f.id] }; await m.setEnabled(f.id, false); return { message: `已暫停「${titleOf(f)}」`, ids: [f.id], open: '#/flow/list' }; },
    match: (t) => (/全部|所有/.test(t) ? null : byName(t, /^(?:請|幫我)?(?:先)?(?:暫停|停用|關掉|關閉|停掉|不要再跑)/, 0.93)) },

  { name: 'delete_workflow', title: '刪除自動化', perm: 'delete', desc: '把一條自動化移到垃圾桶，30 天內可以放回來。', params: obj({ workflow: WHICH }, ['workflow']), brief: () => '刪除一條自動化', preview: async ({ workflow }) => `「${titleOf(pick(workflow))}」會移到垃圾桶，30 天內可以放回來。執行紀錄會留著。`,
    async run({ workflow }) { const m = await engine(), f = pick(workflow); if (f.enabled) await m.setEnabled(f.id, false); store.remove(f.id, { label: `刪除「${titleOf(f)}」` }); return { message: `「${titleOf(f)}」已移到垃圾桶`, ids: [f.id] }; },
    match: (t) => (/自動化|工作流|流程/.test(t) ? byName(t, /^(?:請|幫我)?(?:刪除|刪掉|移除)/, 0.93) : null) },

  { name: 'get_workflow_runs', title: '看執行紀錄', perm: 'read', keywords: '跑了什麼 紀錄 成功 失敗 今天', desc: '查自動化最近跑了什麼：成功、失敗、取消的次數與每一次的時間、耗時、結果。', params: obj({ workflow: WHICH, days: { type: 'integer', minimum: 1, maximum: 90, default: 7, title: '最近幾天' }, status: S('只看哪種結果', { enum: ['completed', 'failed', 'cancelled'] }) }),
    async run({ workflow, days, status }) {
      const m = await engine(), f = workflow ? pick(workflow) : null, from = days === 1 ? new Date().setHours(0, 0, 0, 0) : 0, all = (await m.listRuns({ flowId: f?.id, status, days, limit: 200 })).filter((r) => r.mode === 'live' && Date.parse(r.startedAt) >= from), n = (s) => all.filter((r) => s.includes(r.status)).length, bad = n(['failed', 'timed_out']);
      return { message: all.length ? `${days === 1 ? '今天' : `最近 ${days} 天`}${f ? `「${titleOf(f)}」` : ''}跑了 ${all.length} 次：成功 ${n(['completed', 'partial'])}、失敗 ${bad}、取消 ${n(['cancelled'])}` : `${days === 1 ? '今天' : `最近 ${days} 天`}沒有執行紀錄`, open: '#/flow/runs' + (f ? '?flow=' + f.id : ''), data: all.slice(0, 40).map((r) => ({ run: r.id, 名稱: r.name, 開始: r.startedAt, 秒: Math.round((r.ms || 0) / 100) / 10, 結果: m.stateInfo(r.status).name, 錯誤: r.error?.message })) };
    },
    match: (t) => { const s = t.trim(); if (!/(自動化|工作流|排程|流程).{0,6}(紀錄|跑了|執行了|結果|成功|失敗)|(今天|昨天|最近|這週).{0,4}(自動)?(跑了|執行了)(什麼|哪些|幾次)/.test(s)) return null; return { args: { days: /今天/.test(s) ? 1 : /月/.test(s) ? 30 : 7, ...(/失敗/.test(s) ? { status: 'failed' } : null) }, score: 0.94 }; } },

  { name: 'diagnose_run', title: '診斷失敗的執行', perm: 'read', keywords: '為什麼 失敗 錯誤 怎麼修', desc: '分析一次失敗的執行：發生什麼、為什麼、怎麼修。不給 run 時看那條自動化最近一次的失敗。', params: obj({ run: S('執行編號（run_…）'), workflow: WHICH }),
    async run({ run, workflow }) { const m = await engine(), f = workflow ? pick(workflow) : null, r = run ? await m.getRun(run) : (await m.listRuns({ flowId: f?.id, status: ['failed', 'timed_out'], days: 90, limit: 1 }))[0]; if (!r) return { message: f ? `「${titleOf(f)}」最近沒有失敗` : '最近沒有失敗的執行' }; const d = m.diagnose(r); return { message: `「${r.name}」${when(r.startedAt)}：${d.title}。${d.why}`, open: '#/flow/doctor/' + r.id, data: { run: r.id, 原因: d.why, 修法: d.steps.map((x) => x.text), 可以接著跑: d.canResume } }; },
    match: (t) => { const s = t.trim(); if (!/(為什麼|怎麼會|怎麼).{0,14}(失敗|沒有?成功|沒跑|出錯|壞)|(失敗|出錯).{0,6}(原因|怎麼辦|怎麼修)/.test(s)) return null; const list = rank(s.replace(/為什麼|怎麼會|怎麼|失敗|出錯|沒有?成功|原因|怎麼辦|怎麼修|了|的/g, '')); return list.length ? { args: { workflow: list[0].f.id }, score: 0.94 } : /自動化|工作流|流程/.test(s) ? { args: {}, score: 0.93 } : null; } },

  { name: 'stop_all_workflows', title: '緊急停止全部', perm: 'update', keywords: '全部停止 緊急 停掉 取消', desc: '立刻停下所有正在執行的自動化。已經啟用的排程不會被關掉，要一起關請把 pause 設成 true。', params: obj({ pause: { type: 'boolean', title: '連排程一起暫停', default: false } }), brief: () => '緊急停止全部自動化', preview: ({ pause }) => `正在跑的全部停下來${pause ? '，並且先關掉總開關，之後都不會自動執行' : ''}。`,
    async run({ pause }) { const m = await engine(), n = [...m.live.peek().values()].filter((s) => !ended(s.peek())).length; await m.stopAll(); if (pause) (await import('./master.mjs')).setMaster(false); return { message: `${n ? `停下了 ${n} 個` : '現在沒有正在跑的'}${pause ? '，總開關也關了' : ''}`, open: '#/flow/runs' }; },
    match: (t) => (/^(緊急)?(停止|停掉|取消|暫停|關掉)(全部|所有)(的)?(自動化|工作流|流程|排程)?$|^全部(停止|停下來|暫停)$|^緊急停止/.test(t.trim().replace(/[。.!！]$/, '')) ? { args: { pause: /暫停|關掉/.test(t) }, score: 0.95 } : null) }
];
