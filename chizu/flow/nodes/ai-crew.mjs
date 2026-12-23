// 讓助手自己動手：ai.agent（一位助手，用你選的工具）、ai.team（幾位分工）。
// 助手能碰到的只有這一步列出來的工具；會改東西的，照你的工具權限停下來問。
import { tools, PERMS, nameOfId } from '../../core/registry.mjs';
import { previewWords, argWords } from '../../core/preview.mjs';
import { store } from '../../core/store.mjs';
import { defineNode } from '../registry.mjs';
import { BY, INPUT, MODEL, coins, materialOf, needModel, providerFor, wrapAll } from './ai-kit.mjs';
import { targetNames } from './perms.mjs';
import { bullets, clampNum, clip, fail, joinParts, oneLine, show, stopped, toText, uniq } from './util.mjs';

const list = (v) => (Array.isArray(v) ? v : typeof v === 'string' ? v.split(/[,，、\s]+/) : []).map((t) => String(t?.name ?? t).replace(/^tool\./, '')).filter(Boolean);
const picked = (p) => list(p.tools).filter((n) => tools.has(n)), RANK = Object.keys(PERMS);
// 做過的事 → 給後面的步驟與執行紀錄看
const didOf = (parts) => parts.filter((x) => x.t === 'step').map((x) => ({ title: x.title, tool: x.name || '', perm: x.perm || '', status: x.status, message: x.message || '', ids: x.ids || [], undoId: x.undoId || null }));
const doneText = (acts) => bullets(acts.filter((a) => a.status === 'ok' && a.perm !== 'read').map((a) => `${a.title}${a.message ? '：' + oneLine(a.message, 60) : ''}`));
const undoIds = (acts) => acts.map((a) => a.undoId).filter(Boolean);
const undoAll = async (out) => { let n = 0; for (const id of [...(out?.undoIds || [])].reverse()) if (store.undoStep(id)) n++; return n; };
const allow = (ctx, { title, preview, args }) => ctx.approve({ title, show: previewWords(preview, { title: nameOfId }) || argWords(null, args, nameOfId) || title, value: null, allowEdit: false, kind: 'tool' }).then((r) => r?.ok === true);

targetNames['ai.agent'] = (t) => `讓助手自己${{ create: '新增內容', update: '修改內容', delete: '刪除內容', share: '分享內容', external: '連到外面' }[t] || PERMS[t] || t}`;

defineNode({
  type: 'ai.agent', name: '交給助手', desc: '說出目標，讓一位助手用你選的工具一步一步完成', icon: 'bot', group: 'ai', keywords: 'agent 助手 代理 工具 自動 規劃',
  fields: [
    { id: 'goal', label: '要完成什麼', type: 'longtext', required: true, vars: true, placeholder: '看過這週的待辦，把過期的改到下週一，然後告訴我改了哪些' }, { ...INPUT, label: '給它的資料' }, { id: 'persona', label: '交給哪位助手', type: 'persona', default: 'chizu' },
    { id: 'tools', label: '可以用哪些工具', type: 'tools', default: [], hint: '沒有選的都不能用。不選就只能看資料，不能改。' }, { id: 'maxSteps', label: '最多幾步', type: 'number', default: 6, min: 1, max: 12, hint: '做到上限就停，已經做好的會留著。' }, MODEL
  ],
  outputs: [{ id: 'text', name: '它的回報', type: 'longtext', sample: '把 2 件過期的待辦改到下週一了：交設計企劃書、回信給客戶。' }, { id: 'actions', name: '做了哪些事', type: 'list', sample: [{ title: '修改待辦', status: 'ok', message: '改到下週一' }] }, BY],
  // 選到的每個工具都要另外允許，換了工具就要重新問
  perm: (p) => uniq(['ai.agent', ...picked(p || {}).map((n) => 'tool.' + n)]), level: 'update', cost: coins((p) => 100 * clampNum(p.maxSteps, 6, 1, 12), 'chat'),
  summary: (p) => (p.goal ? show(p.goal) : '還沒寫目標'), forAI: (o) => joinParts([o.text, doneText(o.actions || [])]),
  preview: async ({ params: p }) => { const l = picked(p); return `會請助手完成「${clip(toText(p.goal), 60)}」，最多 ${clampNum(p.maxSteps, 6, 1, 12)} 步。\n它可以用：\n${l.length ? bullets(l.map((n) => `${tools.get(n).title}（${PERMS[tools.get(n).perm]}）`)) : '- 只能看資料的工具'}`; },
  run: async (ctx) => {
    const p = ctx.params, goal = toText(p.goal).trim(), max = Math.round(clampNum(p.maxSteps, 6, 1, 12)), names = picked(p); if (!goal) throw fail('還沒寫要助手完成什麼。'); const gone = list(p.tools).filter((n) => !tools.has(n)); if (gone.length) ctx.log?.(`有 ${gone.length} 個工具現在沒有安裝或被關掉了：${gone.join('、')}`, 'warn');
    const [{ Session, aiReady }, { personaOf, personaRaw }] = await Promise.all([import('../../ai/agent.mjs'), import('../../ai/personas.mjs')]), own = providerFor(p.model); if (!own && !aiReady('chat')) throw needModel('請助手做事');
    const who = personaOf(personaRaw(p.persona) ? p.persona : 'chizu'), perms = names.length ? uniq(['read', ...names.map((n) => tools.get(n).perm)]) : ['read'];
    const s = new Session({ persona: who.id, save: false, sub: true, over: { prompt: joinParts([who.prompt, `你正在一條自動化裡做其中一步，沒有人會跟你聊天。不要反問；資訊不夠就用合理的作法，並在最後說明。最多用 ${max} 次工具，最後用幾句話說做成了什麼、沒做成什麼；沒有成功的不要說成功。`]), tools: { mode: names.length ? 'pick' : 'all', names, modules: [], perms, mcp: names.length ? undefined : [] }, provider: own?.id || who.provider || null } });
    const asked = new Set(), halt = () => s.stop(); let over = false; ctx.signal?.addEventListener('abort', halt, { once: true });
    // 需要你決定的事轉到流程的「等你確認」；它停下來問的問題也一樣
    const off = s.messages.subscribe((l) => {
      const m = l.at(-1); if (m?.role !== 'ai') return; if ((m.usage?.calls || 0) >= max + 1 && s.busy.peek() && !over) { over = true; setTimeout(halt); } ctx.progress?.(Math.min(0.95, (m.usage?.calls || 0) / (max + 1)));
      for (const x of m.parts) {
        if (asked.has(x.id)) continue;
        if (x.t === 'step' && x.status === 'ask') { asked.add(x.id); allow(ctx, { title: `助手想「${x.title}」，可以嗎`, preview: x.preview, args: x.args }).then((ok) => s.reply(x.id, ok || null), () => s.reply(x.id, null)); }
        if (x.t === 'ask' && !x.done) { asked.add(x.id); ctx.approve({ title: `助手想問：${x.question}`, show: '', fields: [{ id: 'answer', label: x.question, type: x.options?.length ? 'select' : 'text', options: (x.options || []).map((o) => ({ v: o.label ?? String(o), label: o.label ?? String(o) })), required: true }], value: { answer: '' }, kind: 'ask' }).then((r) => s.reply(x.id, r?.ok ? r.value?.answer ?? r.value ?? null : null), () => s.reply(x.id, null)); }
        if (x.t === 'step' && ['ok', 'bad', 'no'].includes(x.status) && !asked.has(x.id + '!')) { asked.add(x.id + '!'); ctx.log?.(`${x.title}：${x.status === 'ok' ? oneLine(x.message, 80) || '完成' : x.status === 'no' ? '你沒有同意' : oneLine(x.message, 80)}`, x.status === 'ok' ? 'info' : 'warn'); }
      }
    });
    try {
      const data = materialOf(ctx), m = await s.send(joinParts([goal, data && wrapAll([{ name: '前面步驟的結果', text: clip(data, 12000) }])])); stopped(ctx.signal);
      const actions = didOf(m?.parts || []), text = (m?.parts || []).filter((x) => x.t === 'text').map((x) => x.text).join('\n\n').trim(), ids = undoIds(actions), extra = { undoIds: ids, undoId: ids.at(-1) || null, ...(ids.length ? { $undo: ids.at(-1) } : {}), $cost: m?.usage?.coins || 0 };
      if (m?.state === 'error') throw Object.assign(fail(m.error?.message || '助手沒有做完。', m.error?.code || 'server'), { undoIds: ids }); if (over) ctx.log?.(`已經做了 ${max} 步，先停在這裡`, 'warn');
      return { text: text || doneText(actions) || '沒有做任何變更。', actions, by: 'ai', ...extra };
    } finally { off(); ctx.signal?.removeEventListener('abort', halt); s.stop(); }
  },
  undo: undoAll
});

// ---------- 小隊 ----------
const ROLE = [['planner', '規劃'], ['researcher', '研究'], ['developer', '開發'], ['writer', '撰寫'], ['executor', '執行'], ['reviewer', '審查'], ['memory', '記錄'], ['guardian', '把關'], ['coordinator', '協調']], roleName = (id) => ROLE.find(([k]) => k === id)?.[1] || id;
const crew = (p) => (Array.isArray(p.roles) ? p.roles : list(p.roles)).map((r) => (typeof r === 'string' ? r : r?.role || r?.id)).filter((id) => ROLE.some(([k]) => k === id));
// 選了存好的小隊：成員、各自的助手與模型、權限、上限都照那一隊，之後在小隊頁改了這裡也跟著變
const teamOf = (p) => { const o = p?.teamId ? store.peek(p.teamId) : null; return o?.kind === 'team' && !o.deletedAt ? o : null; };
const teamPerms = (t) => (Array.isArray(t.perms) ? t.perms : ['read', 'create']), own = (p) => !p.teamId;
const LEVELS = [['read', '看資料'], ['create', '新增內容'], ['update', '修改內容'], ['external', '連到外面']];
defineNode({
  type: 'ai.team', name: '交給小隊', desc: '規劃、研究、撰寫、審查分工，一起完成比較大的事', icon: 'users', group: 'ai', keywords: 'team 多代理 協作 分工 agent 小隊',
  fields: [
    { id: 'goal', label: '要完成什麼', type: 'longtext', required: true, vars: true, placeholder: '根據這些資料寫一份提案，並檢查有沒有漏掉的' }, { ...INPUT, label: '給他們的資料' },
    { id: 'teamId', label: '用哪一隊', type: 'object', kinds: ['team'], hint: '在「AI 中心」排好的小隊。不選就用下面的角色臨時組一隊。' },
    { id: 'roles', label: '有誰', type: 'multi', required: true, when: own, default: ['planner', 'writer', 'reviewer'], options: ROLE.map(([v, label]) => ({ v, label })), hint: '照這個順序接力。有「把關」時會先檢查權限和有沒有夾帶金鑰。' },
    { id: 'mode', label: '怎麼合作', type: 'select', default: 'order', when: own, options: [{ v: 'order', label: '照順序一位一位來' }, { v: 'lead', label: '由協調的人決定下一位' }] },
    { id: 'perms', label: '最多可以做到', type: 'multi', default: ['read'], when: own, options: LEVELS.map(([v, label]) => ({ v, label })), hint: '修改和連到外面的事，還是會照你的工具權限先問。' },
    { id: 'maxCost', label: '最多花幾虹幣', type: 'number', default: 500, min: 0, hint: '到了就停，已經做好的會留著。只有官方芝芝 AI 會用到虹幣。' }
  ],
  outputs: [{ id: 'text', name: '成果', type: 'longtext', sample: '# 提案\n\n……' }, { id: 'steps', name: '每一位做了什麼', type: 'list', sample: [{ name: '規劃', text: '分成三個步驟……' }] }, BY],
  // 每一種會動到東西的權限分開問
  perm: (p) => uniq(['ai.agent', ...(teamOf(p) ? teamPerms(teamOf(p)) : [].concat(p?.perms || [])).filter((x) => x !== 'read' && RANK.includes(x)).map((x) => 'ai.agent:' + x)]), level: 'update',
  cost: coins((p) => Math.min(p.maxCost > 0 ? p.maxCost : Infinity, 200 * Math.max(1, (teamOf(p)?.roles || crew(p)).filter((r) => !r?.off).length)), 'chat'), summary: (p) => { if (p.teamId) return teamOf(p)?.title || '找不到這一隊了'; const l = crew(p); return l.length ? l.map(roleName).join('、') : '還沒選有誰'; },
  preview: async ({ params: p }) => `會由 ${teamOf(p) ? `「${teamOf(p).title}」` : crew(p).map(roleName).join('、')} 一起完成「${clip(toText(p.goal), 60)}」，最多做到：${(teamOf(p) ? teamPerms(teamOf(p)) : [].concat(p.perms || ['read'])).map((x) => PERMS[x] || x).join('、')}。`,
  run: async (ctx) => {
    const p = ctx.params, goal = toText(p.goal).trim(), roles = crew(p); if (!goal) throw fail('還沒寫要小隊完成什麼。'); const team = teamOf(p); if (p.teamId && !team) throw fail('找不到這一隊，可能已經刪掉了。到這一步重新選一隊，或改用角色臨時組。'); if (!team && !roles.some((r) => r !== 'guardian')) throw fail('小隊裡至少要有一位會做事的人。');
    const [{ runTeam }, { aiReady }] = await Promise.all([import('../../ai/team.mjs'), import('../../ai/providers.mjs')]); if (!aiReady('chat')) throw needModel('請小隊做事'); let told = 0;
    const r = await runTeam(team ? team.id : { title: ctx.node?.name || '小隊', mode: p.mode === 'lead' ? 'lead' : 'order', perms: uniq(['read', ...[].concat(p.perms || [])]).filter((x) => RANK.includes(x)), limits: { coins: p.maxCost > 0 ? p.maxCost : 0 }, roles }, {
      goal, input: materialOf(ctx), signal: ctx.signal, maxCost: p.maxCost, confirm: (x) => allow(ctx, { title: `${x.step?.name || '小隊'}想「${x.title}」，可以嗎`, preview: x.preview, args: x.args }),
      ask: (q, options) => ctx.approve({ title: q, fields: [{ id: 'answer', label: q, type: options?.length ? 'select' : 'text', options: (options || []).map((o) => ({ v: o.label ?? String(o), label: o.label ?? String(o) })) }], value: { answer: '' }, kind: 'ask' }).then((a) => (a?.ok ? a.value?.answer ?? null : null)),
      onStep: (run) => { const done = run.steps.filter((s) => s.status !== 'run'); for (; told < done.length; told++) ctx.log?.(`${done[told].name}：${oneLine(done[told].text || done[told].error || '沒有內容', 80)}`, done[told].status === 'bad' ? 'warn' : 'info'); ctx.progress?.(Math.min(0.95, done.length / Math.max(1, team ? team.roles.length : roles.length))); }
    });
    stopped(ctx.signal); const ids = r.steps.flatMap((s) => (s.did || []).map((d) => d.undoId).filter(Boolean)), extra = { undoIds: ids, undoId: ids.at(-1) || null, ...(ids.length ? { $undo: ids.at(-1) } : {}), $cost: r.used?.coins || 0 };
    if (!r.ok && !r.text) throw fail(r.error?.message || r.stopped || '小隊沒有做完。', r.error?.code || (r.stopped ? 'limit' : 'server')); if (r.stopped) ctx.log?.(`${r.stopped}，先交出目前的成果`, 'warn');
    return { text: r.text, steps: r.steps.map((s) => ({ role: s.role, name: s.name, who: s.who || '', text: s.text, status: s.status, did: (s.did || []).map((d) => d.title) })), by: 'ai', ...extra };
  },
  undo: undoAll
});
