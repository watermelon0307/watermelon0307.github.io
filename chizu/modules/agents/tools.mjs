// 給芝芝用的工具：助手、小隊、模型、技能、權限、紀錄、憑證。沒有模型時，match() 讓直接打字也做得到。
// 改權限一定會先問（always）：就算「修改」設成允許，芝芝也不能自己把權限放寬。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { PERMS, tools as allTools, toolLog, titleOf, PERM_DEFAULT } from '../../core/registry.mjs';
import { secrets } from '../../core/secrets.mjs';
import { addDays, today, dateOf, fmtAgo } from '../../core/time.mjs';
import { providers, usable, isLocal, localOnly } from '../../ai/providers.mjs';
import { USES } from '../../ai/route.mjs';
import { usedIn, UNITS } from '../../ai/limits.mjs';
import { personaList, personaRaw, savePersona, scoped, scopeNames } from '../../ai/personas.mjs';
import { allSkills, saveSkill, giveSkill, skillFits } from '../../ai/skills.mjs';
import { runTeam, resolveTeam, roleOf, keepRun, TEAM_TEMPLATES, fromTemplate } from '../../ai/team.mjs';

const S = (title, extra) => ({ type: 'string', title, ...extra }), L = (title, extra) => ({ type: 'array', items: { type: 'string' }, title, ...extra }), obj = (properties, required = []) => ({ type: 'object', properties, required });
const LEVELS = { allow: '允許', ask: '每次問', deny: '不允許' }, clean = (t) => t.trim().replace(/^(請|麻煩|幫我|可以)+/, '').replace(/[。.！!？?]+$/, '').trim();
const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
const byName = (list, q, ...keys) => list.find((x) => same(x.id, q) || same(x.title || x.name, q)) || list.find((x) => keys.some((k) => same(x[k], q))) || (String(q || '').trim().length > 1 && list.find((x) => (x.title || x.name || '').toLowerCase().includes(String(q).trim().toLowerCase()))) || null;
const persona = (q) => byName(personaList({ all: true }), q, 'role') || byName(personaList({ all: true }), '芝芝' + q);
const mustPersona = (q) => { const p = persona(q); if (!p) throw new Error(`沒有「${q}」這位助手。現在有：${personaList({ all: true }).map((x) => x.title).join('、')}`); return p; };
const provider = (q) => byName(providers(), q, 'model', 'preset') || (/本機|離線/.test(q) ? providers().find(isLocal) : /官方/.test(q) ? providers().find((p) => p.type === 'warmth') : null);
const mustProvider = (q) => { const p = provider(q); if (!p) throw new Error(`沒有「${q}」這個連線。現在有：${providers().map((x) => x.name).join('、')}。要加新的，到「模型」頁設定`); return p; };
const useOf = (q) => USES.find((u) => u.id === q || same(u.name, q));
const levels = () => ({ ...PERM_DEFAULT, ...settings.peek('perm.class', {}) });
const permKey = (q) => Object.keys(PERMS).find((k) => k === q || PERMS[k] === q) || { 新增: 'create', 更改: 'update', 編輯: 'update', 移除: 'delete', 連外: 'external', 外部: 'external', 寄信: 'external' }[q];

const personaFields = { title: S('名字'), role: S('職稱（四到八個字）'), desc: S('一句話介紹'), nature: S('個性'), prompt: S('提示詞：負責什麼、怎麼做、交出什麼、不能做什麼；要使用者填的資料寫成 {{變數}}'), greeting: S('開場白'), tips: L('可以這樣跟他說的句子') };
const FIELD_NAME = { title: '名字', role: '職稱', desc: '介紹', nature: '個性', prompt: '提示詞', greeting: '開場白', tips: '範例句子' };

export const agentTools = [
  // ---------- 助手 ----------
  { name: 'list_agents', title: '看有哪些助手', perm: 'read', keywords: '助手 人格 代理 八位', desc: '列出所有助手：名稱、擅長什麼、知識範圍、用哪個模型。', params: obj({}),
    run() { const list = personaList(); return { message: `有 ${list.length} 位助手`, data: list.map((p) => ({ id: p.id, 名稱: p.title, 職稱: p.role, 介紹: p.desc, 知識範圍: scoped(p) ? scopeNames(p) : '全部內容', 模型: providers().find((x) => x.id === p.provider)?.name || '跟著預設' })), open: '#/agents' }; },
    match: (t) => (/(有哪些|有幾位|列出|所有|看看)(的)?(助手|助理|人格|代理)/.test(t) ? { args: {}, score: 0.86 } : null) },
  { name: 'switch_agent', title: '換一位助手', perm: 'read', keywords: '切換 換人 老師 秘書', desc: '把目前的對話換給另一位助手接手。只換說話的人，不改任何資料。', params: obj({ agent: S('助手的名稱或職稱') }, ['agent']), brief: (a) => a.agent,
    async run({ agent }) { const p = mustPersona(agent); (await import('../chat/session.mjs')).setPersona(p.id); return { message: `換${p.title}來回答了` }; },
    match(t) { const m = /^(?:換|切換|改|改由|找|叫|請)(?:成|到|由|給|一下)?\s*[「『]?(.+?)[」』]?\s*(?:來回答|來說|來幫忙|來幫我|跟我說|跟我聊|回答|接手|幫忙|來)?$/.exec(clean(t)), p = m && (personaList().find((x) => same(x.title, m[1]) || same(x.title, '芝芝' + m[1]) || same(x.role, m[1]))); return p ? { args: { agent: p.title }, score: 0.93 } : null; } },
  { name: 'create_agent', title: '新增助手', perm: 'create', keywords: '建立 做一位 人格 角色', desc: '建立一位新的助手。提示詞用條列寫清楚負責什麼、怎麼做、交出什麼、不能做什麼。新助手預設只能讀取和建立。', params: obj(personaFields, ['title']), brief: (a) => a.title,
    run(a) { const used = personaList({ all: true }).some((p) => same(p.title, a.title)); if (used) throw new Error(`已經有一位叫「${a.title}」的助手，換個名字`); const o = store.create('persona', { icon: 'smile', color: '#FFD66B', role: '', desc: '', prompt: '', tips: [], ...a, title: a.title.slice(0, 24), tools: { mode: 'all', perms: ['read', 'create'] } }, { label: `新增助手「${a.title}」` }); return { message: `「${o.title}」加入名單了`, ids: [o.id], open: '#/agents/persona/' + o.id }; },
    match(t) { const m = /^(?:新增|建立|做|創建|加)(?:一位|一個|個|位)?(?:新的)?(?:助手|助理|人格)(?:叫做|名字叫|叫|[:：])?\s*[「『]?(.{1,24}?)[」』]?$/.exec(clean(t)); return m ? { args: { title: m[1] }, score: 0.92 } : null; } },
  { name: 'update_agent', title: '修改助手', perm: 'update', keywords: '改 個性 提示詞 開場白', desc: '修改一位助手的名字、介紹、個性、提示詞、開場白或範例句子。工具權限要使用者自己到助手頁調。', params: obj({ agent: S('要改哪一位'), ...personaFields }, ['agent']), brief: (a) => a.agent,
    preview({ agent, ...patch }) { const p = mustPersona(agent); return `「${p.title}」\n${Object.entries(patch).filter(([k, v]) => v !== undefined && FIELD_NAME[k]).map(([k, v]) => `・${FIELD_NAME[k]}：${Array.isArray(v) ? v.join('、') : v}`).join('\n')}`; },
    run({ agent, ...patch }) { const p = mustPersona(agent), d = Object.fromEntries(Object.entries(patch).filter(([k, v]) => v !== undefined && FIELD_NAME[k])); if (!Object.keys(d).length) throw new Error('沒有說要改什麼'); const o = savePersona(p.id, d); return { message: `改好「${p.title}」了`, ids: [o?.id || p.id], open: '#/agents/persona/' + p.id }; } },

  // ---------- 小隊 ----------
  { name: 'list_teams', title: '看有哪些小隊', perm: 'read', keywords: '代理集群 多代理 分工', desc: '列出已經組好的小隊和可以直接用的範本：角色、順序、上限。', params: obj({}),
    run() { const mine = store.all('team', { archived: false }), brief = (t, id) => ({ id, 名稱: t.title, 用途: t.desc, 角色: t.roles.map((r) => roleOf(typeof r === 'string' ? r : r.role).name) }); return { message: mine.length ? `組了 ${mine.length} 隊` : '還沒有組小隊，可以直接用範本', data: { 我的: mine.map((t) => brief(t, t.id)), 範本: TEAM_TEMPLATES.map((t) => brief(t, t.id)) }, open: '#/agents' }; },
    match: (t) => (/(有哪些|列出|所有|看看)(的)?小隊/.test(t) ? { args: {}, score: 0.86 } : null) },
  { name: 'run_team', title: '請小隊做一件事', perm: 'external', keywords: '代理集群 研究報告 分工 團隊', desc: '讓一個小隊接力完成比較大的目標，會呼叫模型很多次。team 填小隊的名稱、編號或範本代號；goal 寫清楚要完成什麼。', params: obj({ team: S('哪一隊'), goal: S('要完成什麼') }, ['team', 'goal']), brief: (a) => a.goal,
    preview({ team, goal }) { const t = resolveTeam(findTeam(team)); return `「${t.title}」會接力完成：${goal}\n・${t.roles.map((r) => roleOf(r.role).name).join('、')}\n・最多呼叫模型 ${t.limits.calls} 次、${t.limits.minutes} 分鐘、${t.limits.coins} 虹幣`; },
    async run({ team, goal }, ctx) {
      const which = findTeam(team), r = await runTeam(which, { goal, signal: ctx.signal, spaceId: ctx.spaceId || null, ask: ctx.ask, confirm: ctx.confirm && ((x) => ctx.confirm({ tool: { title: x.title, perm: x.perm, params: obj({}) }, args: x.args || {}, preview: x.preview })) });
      if (which.id) keepRun(which.id, r); if (!r.ok) throw new Error(r.stopped || r.error || '小隊沒有完成'); return { message: `小隊完成了，用了 ${r.used.calls} 次模型呼叫`, data: r.text, open: which.id ? '#/agents/team/' + which.id : undefined };
    } },

  // ---------- 模型 ----------
  { name: 'list_models', title: '看有哪些模型', perm: 'read', keywords: '連線 AI 模型 預設', desc: '列出接上的模型連線、哪個是預設、每種用途交給誰、今天和這個月用了多少。', params: obj({}),
    run() {
      const def = settings.peek('ai.default', 'warmth'), route = settings.peek('ai.route', {}), list = providers(), name = (id) => list.find((p) => p.id === id)?.name;
      return { message: `接了 ${list.length} 個連線，預設是「${name(def) || '還沒選'}」${localOnly() ? '；純本機模式開著' : ''}`, open: '#/agents/models',
        data: { 連線: list.map((p) => ({ id: p.id, 名稱: p.name, 模型: p.type === 'warmth' ? '官方' : p.model || '還沒選', 在本機: isLocal(p), 現在能用: usable(p), 預設: p.id === def })), 用途: Object.fromEntries(USES.map((u) => [u.name, name(route[u.id]) || '跟著預設'])) } };
    },
    match: (t) => (/(現在|目前)?(用|接)(了|的是)?(哪個|哪些|什麼)(AI\s*)?模型|(有哪些|列出)(的)?(AI\s*)?模型/i.test(t) ? { args: {}, score: 0.88 } : null) },
  { name: 'set_model', title: '換模型', perm: 'update', keywords: '切換 改用 預設 用途 寫作', desc: '把預設模型、某個用途（對話、寫作、整理、看圖、寫程式）或某位助手改用另一個已經接好的連線。不能新增連線，也不能填金鑰。', params: obj({ model: S('連線名稱或模型名稱'), use: S('只改這個用途（不填就是預設）', { enum: USES.map((u) => u.id) }), agent: S('只改這位助手') }, ['model']), brief: (a) => a.model,
    preview({ model, use, agent }) { const p = mustProvider(model); return `${agent ? `「${mustPersona(agent).title}」` : use ? `「${useOf(use).name}」` : '預設'}改用「${p.name}」${p.model && p.type !== 'warmth' ? `（${p.model}）` : ''}${usable(p) ? '' : '\n它現在還不能用，要先到模型頁設定好'}`; },
    run({ model, use, agent }) {
      const p = mustProvider(model);
      if (agent) { const a = mustPersona(agent); savePersona(a.id, { provider: p.id }); return { message: `「${a.title}」改用「${p.name}」` }; }
      if (use) { const old = settings.peek('ai.route', {}); settings.set('ai.route', { ...old, [use]: p.id }); return { message: `「${useOf(use).name}」改用「${p.name}」`, undo: () => settings.set('ai.route', old) }; }
      const old = settings.peek('ai.default', 'warmth'); settings.set('ai.default', p.id); return { message: `預設改成「${p.name}」`, undo: () => settings.set('ai.default', old) };
    },
    match(t) {
      const m = /^(?:把)?(?:(對話|寫作|整理|看圖|寫程式)|預設|AI|模型|預設模型)*\s*(?:的模型)?(?:換成|改成|改用|切換到|切到|換)\s*[「『]?(.+?)[」』]?(?:模型)?$/.exec(clean(t)), p = m && provider(m[2]); return p ? { args: { model: p.name, ...(m[1] ? { use: useOf(m[1]).id } : null) }, score: 0.9 } : null; } },
  { name: 'ai_usage', title: '看 AI 用量', perm: 'read', keywords: '虹幣 token 次數 花費 上限', desc: '今天或這個月用了幾次模型、多少字、多少虹幣，以及自己訂的上限。', params: obj({ span: S('範圍', { enum: ['day', 'month'], default: 'day' }) }),
    run({ span }) { const u = usedIn(span), lim = settings.peek('ai.limits', {})[span] || {}, name = span === 'day' ? '今天' : '這個月'; return { message: u.calls ? `${name}用了 ${u.calls} 次${u.coins ? `、${u.coins} 虹幣` : ''}` : `${name}還沒用過`, data: { 次數: u.calls, 送出和收到的字數: u.chars, token: u.tokens, 虹幣: u.coins, 上限: Object.fromEntries(UNITS.filter((x) => lim[x.id]).map((x) => [x.name, lim[x.id]])) }, open: '#/agents/models' }; },
    match: (t) => (/(AI|模型|虹幣|token|芝芝).{0,8}(用了多少|用多少|用量|花了多少|花多少|剩多少)/i.test(t) ? { args: { span: /月/.test(t) ? 'month' : 'day' }, score: 0.9 } : null) },
  { name: 'set_local_only', title: '開關純本機模式', perm: 'update', keywords: '離線 隱私 不連外', desc: '開啟後 AI 只用這台電腦或區域網路裡的模型，任何內容都不會送出去；沒有本機模型時，芝芝改用離線規則。', params: obj({ on: { type: 'boolean', title: '開啟' } }, ['on']),
    preview: ({ on }) => (on ? `開啟純本機模式：${providers().some((p) => isLocal(p) && p.model) ? '改用本機模型' : '你還沒有接本機模型，芝芝會改用離線規則'}，MCP 與雲端模型都不會用到` : '關閉純本機模式：對話內容會送到你選的模型服務'),
    run({ on }) { const old = localOnly(); settings.set('ai.localOnly', on); return { message: on ? '純本機模式開著' : '純本機模式關掉了', undo: () => settings.set('ai.localOnly', old) }; },
    match(t) { const m = /^(打開|開啟|啟用|開|關閉|關掉|停用|關)\s*純?本機模式$/.exec(clean(t)); return m ? { args: { on: /開|啟/.test(m[1]) && !/關|停/.test(m[1]) }, score: 0.95 } : null; } },

  // ---------- 技能 ----------
  { name: 'list_skills', title: '看有哪些技能', perm: 'read', keywords: 'skill 做法 方法', desc: '列出技能的名稱、用途、有沒有開、哪些助手能用。', params: obj({}),
    run() { const list = allSkills(); return { message: `有 ${list.length} 個技能，${list.filter((s) => s.on !== false).length} 個開著`, data: list.map((s) => ({ 名稱: s.title, 用途: s.desc, 開著: s.on !== false, 誰能用: s.who ? s.who.map((id) => personaRaw(id)?.title).filter(Boolean) : '每位助手' })), open: '#/agents/skills' }; },
    match: (t) => (/(有哪些|列出|所有|看看)(的)?技能|會(哪些|什麼)技能/.test(t) ? { args: {}, score: 0.88 } : null) },
  { name: 'save_skill', title: '存成技能', perm: 'create', keywords: '新增 做法 以後照這樣 教你', desc: '把一套可以重複用的做法存成技能（SKILL.md）。desc 要寫清楚什麼時候該用它；body 用 Markdown 寫步驟、交出什麼、不要做什麼。', params: obj({ title: S('技能名稱'), desc: S('什麼時候用、做什麼'), body: S('完整做法（Markdown）') }, ['title', 'desc', 'body']), brief: (a) => a.title,
    run({ title, desc, body }) { if (allSkills().some((s) => same(s.title, title))) throw new Error(`已經有「${title}」這個技能，換個名稱`); const o = store.create('skill', { title: title.slice(0, 80), desc: desc.slice(0, 400), body, on: true, who: null, from: '芝芝整理的' }, { label: `存成技能「${title}」` }); return { message: `存成技能「${o.title}」了`, ids: [o.id], open: '#/agents/skills/' + o.id }; } },
  { name: 'set_skill', title: '開關技能', perm: 'update', keywords: '停用 啟用 誰能用', desc: '開啟或關閉一個技能；有給 agent 時，只決定那位助手能不能用。', params: obj({ skill: S('技能名稱'), on: { type: 'boolean', title: '開啟' }, agent: S('只改這位助手') }, ['skill', 'on']), brief: (a) => a.skill,
    preview({ skill, on, agent }) { const s = byName(allSkills(), skill); if (!s) throw new Error('沒有這個技能'); return agent ? `${on ? '讓' : '不讓'}「${mustPersona(agent).title}」用「${s.title}」` : `${on ? '開啟' : '關閉'}「${s.title}」`; },
    run({ skill, on, agent }) { const s = byName(allSkills(), skill); if (!s) throw new Error(`沒有「${skill}」這個技能`); if (agent) { const p = mustPersona(agent); if (skillFits(s, p.id) !== on) giveSkill(s.id, p.id, on); return { message: `「${p.title}」${on ? '可以' : '不會再'}用「${s.title}」` }; } saveSkill(s.id, { on }); return { message: `「${s.title}」${on ? '開著' : '關掉了'}` }; },
    match(t) { const m = /^(打開|開啟|啟用|關閉|關掉|停用)\s*[「『]?(.+?)[」』]?\s*(?:這個)?技能$/.exec(clean(t)), s = m && allSkills().find((x) => same(x.title, m[2])); return s ? { args: { skill: s.title, on: /開|啟/.test(m[1]) }, score: 0.92 } : null; } },

  // ---------- 權限、紀錄、憑證 ----------
  { name: 'list_permissions', title: '看目前的權限', perm: 'read', keywords: '授權 允許 確認 可以做什麼', desc: '列出 AI 現在可以做什麼：六類權限的預設、個別工具的例外。', params: obj({}),
    run() { const c = levels(), one = settings.peek('perm.tool', {}); return { message: Object.keys(PERMS).map((k) => `${PERMS[k]}：${LEVELS[c[k]]}`).join('；'), data: { 預設: Object.fromEntries(Object.keys(PERMS).map((k) => [PERMS[k], LEVELS[c[k]]])), 工具例外: Object.fromEntries(Object.entries(one).map(([n, v]) => [allTools.get(n)?.title || n, LEVELS[v] || v])) }, open: '#/agents/perms' }; },
    match: (t) => (/(目前|現在|有)?(哪些|什麼)權限|權限(設定|狀態|有哪些)|你(可以|能)(自己)?動(到)?(哪些|什麼)/.test(t) ? { args: {}, score: 0.85 } : null) },
  { name: 'set_permission', title: '改權限', perm: 'update', always: true, keywords: '授權 允許 不允許 先問我 禁止', desc: '改變某一類動作（讀取、建立、修改、刪除、分享、外部連線）或某個工具要不要先問使用者。只在使用者明確要求時使用，每次都會請使用者確認。', params: obj({ perm: S('哪一類', { enum: Object.keys(PERMS) }), tool: S('只改這個工具（工具名稱）'), level: S('改成', { enum: Object.keys(LEVELS) }) }, ['level']),
    preview({ perm, tool, level }) { const c = levels(), t = tool && allTools.get(tool), from = t ? settings.peek('perm.tool', {})[tool] || c[t.perm] : c[perm]; return `「${t ? t.title : PERMS[perm] || '？'}」從「${LEVELS[from] || '？'}」改成「${LEVELS[level]}」${level === 'allow' && ['delete', 'share', 'external'].includes(t ? t.perm : perm) ? '\n之後做這類事情不會再先問你' : ''}`; },
    run({ perm, tool, level }, ctx) {
      if (ctx.source && !['user', 'ai'].includes(ctx.source)) throw new Error('權限只能由你本人，或在對話裡當面確認後修改');
      if (tool) { const t = allTools.get(tool); if (!t) throw new Error(`沒有「${tool}」這個工具`); const old = settings.peek('perm.tool', {}); settings.set('perm.tool', { ...old, [tool]: level }); return { message: `「${t.title}」改成${LEVELS[level]}`, undo: () => settings.set('perm.tool', old), open: '#/agents/perms' }; }
      if (!PERMS[perm]) throw new Error('要指定哪一類權限，或哪一個工具'); const old = settings.peek('perm.class', {}); settings.set('perm.class', { ...old, [perm]: level });
      return { message: `「${PERMS[perm]}」改成${LEVELS[level]}`, undo: () => settings.set('perm.class', old), open: '#/agents/perms' };
    },
    match(t) {
      const m = /^(?:以後|之後)?(?:你)?(讀取|建立|新增|修改|更改|編輯|刪除|移除|分享|外部連線|連外|外部|寄信)(?:的時候|時|的動作|東西|資料)*(?:都|一律|要|就|全部|改成|設成)*(不用問|直接做|允許|每次問|先問我|問我|先問|不允許|禁止|不可以|不准)(?:了|我)?$/.exec(clean(t)); if (!m) return null;
      return { args: { perm: permKey(m[1]), level: /不允許|禁止|不可以|不准/.test(m[2]) ? 'deny' : /不用問|直接做|^允許/.test(m[2]) ? 'allow' : 'ask' }, score: 0.94 }; } },
  { name: 'agent_log', title: '看操作紀錄', perm: 'read', keywords: '做了什麼 動了什麼 歷史 日誌 稽核', desc: '查最近芝芝、自動化和外掛做過哪些動作：時間、誰、做了什麼、有沒有成功、能不能復原。', params: obj({ days: { type: 'integer', minimum: 1, maximum: 90, default: 1, title: '最近幾天' }, by: S('只看誰', { enum: ['ai', 'flow', 'plugin', 'app', 'user'] }) }),
    run({ days, by }) { const from = addDays(today(), 1 - days), list = toolLog.peek().filter((e) => dateOf(e.at) >= from && (by ? e.source === by : e.source !== 'user') && e.perm !== 'read'); return { message: list.length ? `${days === 1 ? '今天' : `最近 ${days} 天`}有 ${list.length} 個動作` : `${days === 1 ? '今天' : `最近 ${days} 天`}沒有動過你的資料`, data: list.slice(0, 40).map((e) => ({ 時間: fmtAgo(e.at), 做了: e.title, 結果: e.ok ? e.message || '完成' : e.error })), open: '#/agents/log' }; },
    match: (t) => (/(今天|昨天|最近|這週|剛剛)?.{0,4}(你|芝芝|AI|自動化).{0,6}(做了什麼|動了什麼|改了什麼|做過什麼|做了哪些)|操作紀錄/i.test(t) ? { args: { days: /週|最近/.test(t) ? 7 : /昨天/.test(t) ? 2 : 1 }, score: 0.88 } : null) },
  { name: 'list_keys', title: '看有哪些憑證', perm: 'read', keywords: '金鑰 API Key token 憑證 機密', desc: '列出存在這台裝置的憑證名稱、可以送到哪些主機、最後什麼時候用。看不到內容，也不會有任何一碼。', params: obj({}),
    async run() { const list = await secrets.list(); return { message: list.length ? `有 ${list.length} 把鑰匙` : '沒有存放憑證', data: list.map((k) => ({ 名稱: k.name, 可以送到: k.hosts?.length ? k.hosts : '沒有限制主機', 最後使用: k.usedAt ? fmtAgo(k.usedAt) : '沒用過' })), open: '#/agents/keys' }; },
    match: (t) => (/(有哪些|列出|存了哪些|看看)(的)?(憑證|金鑰|鑰匙|API\s*Key)/i.test(t) ? { args: {}, score: 0.9 } : null) }
];
// 名稱、編號或範本代號都收；找不到就說有哪些
function findTeam(q) { const mine = byName(store.all('team', { archived: false }), q); if (mine) return mine; const t = byName(TEAM_TEMPLATES, q); if (t) return fromTemplate(t); throw new Error(`沒有「${q}」這一隊。可以用：${[...store.all('team').map(titleOf), ...TEAM_TEMPLATES.map((x) => x.title)].join('、')}`); }
