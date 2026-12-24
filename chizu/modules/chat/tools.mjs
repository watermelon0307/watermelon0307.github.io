// 芝芝自己用的工具：找工具、問使用者、全站搜尋、讀內容、開畫面、記住事情、請其他助手幫忙、復原。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { tools, toolList, commandList, runTool, kinds, kindInfo, titleOf, routeOf, canShareWithAI, PERMS, modules, moduleNamed } from '../../core/registry.mjs';
import { find, findable } from '../../core/search.mjs';
import { foldText, same } from '../../core/find.mjs';
import { go } from '../../core/router.mjs';
import { shortId } from '../../core/id.mjs';
import { nowISO } from '../../core/time.mjs';
import { objectText } from '../../ai/context.mjs';
import { rankTools, Session } from '../../ai/agent.mjs';
import { readSkill, skillList } from '../../ai/skills.mjs';
import { rerank } from '../../ai/embed.mjs';
import { PERSONAS, personaList, personaOf, personaRaw, inScope, scoped } from '../../ai/personas.mjs';

const S = (title, extra) => ({ type: 'string', title, ...extra }), obj = (properties, required = []) => ({ type: 'object', properties, required });
// 有指定知識範圍的助手，只找得到範圍裡的內容
const talker = (ctx) => { const p = ctx.session && personaRaw(ctx.session.persona.peek()); return p && scoped(p) ? p : null; };
const brief = (o) => ({ id: o.id, 種類: kindInfo(o.kind).name, 標題: titleOf(o), 時間: kindInfo(o.kind).when?.(o) || undefined, 標籤: o.tags?.length ? o.tags : undefined, 更新: o.updatedAt?.slice(0, 16) });

// 「打開遊戲開發計畫」：名字一樣的優先，再來是名字裡有這幾個字的。說「看、開」這種平常也會說的，要一字不差、而且是一打開就看的東西（「看沙丘」是要去看電影）
const PLACES = new Set(['project', 'note', 'collection', 'canvas', 'wall', 'board', 'space', 'sheet', 'slides', 'deck', 'dashboard', 'flow', 'app', 'manuscript', 'story', 'calendar', 'folder', 'filebox', 'form', 'site', 'research']);
function namedThing(w, loose) {
  if (w.length < 2) return []; const all = store.everything().filter((o) => findable(o) && o.kind !== 'chat' && o.kind !== 'inbox' && (loose || PLACES.has(o.kind)) && routeOf(o)), hit = all.filter((o) => same(titleOf(o), w)); if (hit.length || !loose) return hit;
  const s = foldText(w); return all.filter((o) => foldText(titleOf(o)).includes(s));
}
// 同一本書可能有好幾筆：書架上的那一筆、「它放在哪個箱子」的那一筆。要打開的是書；真的分不出來才問，並說得出各是哪裡的
const homeOf = (o) => (o.kind === 'record' ? store.peek(o.collectionId) : null), stored = (o) => homeOf(o)?.system === 'things', whereOf = (o) => (homeOf(o) ? titleOf(homeOf(o)) : kindInfo(o.kind).name);
function preferWorks(list, w) { const top = list.filter((o) => same(titleOf(o), w)), works = top.filter((o) => !stored(o)); return works.length && works.length < top.length ? [...works, ...list.filter((o) => !top.includes(o))] : list; }
function matchOpen(text) {
  const bare = moduleNamed(text.trim().replace(/[。.！!]$/, '')); if (bare) return { args: { page: bare.id }, score: 0.93 };      // 只說了功能的名稱：「行事曆」「AI 中心」
  const m = /^(?:請|幫我|麻煩|芝芝)*(打開|開啟|切到|切換到|帶我去|顯示|回到|看看|看一下|看|開|去|到|回)\s*[「『《]?(.+?)[」』》]?(?:頁面|畫面|功能|這一?頁)?[。.！!]?$/.exec(text.trim()); if (!m) return null;
  const w = m[2].trim(), sure = m[1].length > 1 && !/^[看回]/.test(m[1]), page = !m[1].startsWith('看') && moduleNamed(w, { strict: m[1].length < 2 }); if (page) return { args: { page: page.id }, score: 0.97 }; if (/^[去到回]$/.test(m[1])) return null;
  const list = preferWorks(namedThing(w, sure), w).slice(0, 6), one = list.length === 1 || (list[0] && same(titleOf(list[0]), w) && !(list[1] && same(titleOf(list[1]), w))); if (!list.length) return null;
  return one ? { args: { id: list[0].id }, score: 0.95 } : { args: {}, score: 0.9, ask: [{ field: 'id', text: '要打開哪一個？', options: list.map((o) => ({ label: `${titleOf(o)}（${whereOf(o)}）`, value: o.id })) }] };
}

export const chatTools = [
  { name: 'find_tools', title: '找工具', quiet: true, perm: 'read', desc: '現有工具做不到時，用一句話描述想做的事，找出其他可以用的工具與它們的參數。找到後用 use_tool 執行。', params: obj({ need: S('想做的事') }, ['need']),
    run: ({ need }, ctx) => { const list = rankTools(need, toolList().filter((t) => t.name !== 'find_tools' && t.name !== 'use_tool')).slice(0, 8); return { message: list.length ? `找到 ${list.length} 個工具` : '沒有找到合適的工具', data: list.map((t) => ({ name: t.name, 用途: `${t.title}：${t.desc}`, 權限: PERMS[t.perm], params: t.params })) }; } },
  { name: 'use_tool', title: '使用工具', quiet: true, perm: 'read', desc: '執行用 find_tools 找到的工具。name 是工具名稱，args 是那個工具的參數。', params: obj({ name: S('工具名稱'), args: { type: 'object', title: '參數' } }, ['name']), run: ({ name, args }, ctx) => runTool(name, args || {}, ctx) },
  { name: 'ask_user', title: '問你一個問題', quiet: true, perm: 'read', desc: '缺少必要資訊、或有幾個方向要使用者決定時，問一個問題並給 2–4 個選項。能自己判斷的小事不要問。', params: obj({ question: S('問題'), options: { type: 'array', items: { type: 'string' }, title: '選項' } }, ['question']),
    async run({ question, options = [] }, ctx) { if (!ctx.ask) throw new Error('現在沒辦法問使用者'); const v = await ctx.ask(question, options.slice(0, 6)); return { message: v == null ? '使用者沒有回答，先停下來' : `使用者選了：${v}`, data: { answer: v } }; } },
  { name: 'search_all', title: '搜尋全部內容', core: true, perm: 'read', keywords: '找 查 在哪 哪裡 之前 寫過', desc: '在筆記、待辦、日程、收藏、附件文字等所有內容裡搜尋，回傳最相關的幾筆與片段。回答和使用者自己的資料有關的問題前先用它。',
    params: obj({ query: S('關鍵字或問題'), kinds: { type: 'array', items: { type: 'string' }, title: '只找哪些種類（例如 note、task、event、record）' }, limit: { type: 'integer', minimum: 1, maximum: 20, default: 8, title: '幾筆' } }, ['query']),
    async run({ query, kinds: only, limit }, ctx) { const who = talker(ctx), got = await find(query, { kinds: only?.filter((k) => kinds.has(k)), limit: who ? 400 : 40, forAI: ctx.source !== 'user', filter: who && ((o) => inScope(who, o)) }), many = [...got.best, ...got.near], r = (ctx.source === 'user' ? many : await rerank(query, many.slice(0, 40))).slice(0, limit); return { message: r.length ? `找到 ${r.length} 筆` : '沒有找到', ids: r.map((x) => x.id), sources: r.slice(0, 6).map((x) => ({ id: x.id, title: titleOf(x.object) })), data: r.map((x) => ({ ...brief(x.object), 片段: x.hits.map((h) => h.snippet).filter(Boolean).slice(0, 3) })) }; } },
  { name: 'get_object', title: '讀內容', core: true, perm: 'read', desc: '用編號讀一筆內容的全文（筆記、待辦、日程、收藏…）。', params: obj({ id: S('編號') }, ['id']),
    run({ id }, ctx) { const o = store.peek(id); if (!o || o.deletedAt) throw new Error('找不到這一筆'); if (ctx.source !== 'user' && !canShareWithAI(o)) throw new Error('這一筆設了密碼或屬於私密資料，沒有開放給 AI'); const who = talker(ctx); if (who && !inScope(who, o)) throw new Error(`這一筆不在「${who.title}」的知識範圍裡`); return { message: titleOf(o), ids: [id], sources: [{ id, title: titleOf(o) }], data: objectText(o, 12000) }; } },
  { name: 'open_page', title: '打開畫面', core: true, perm: 'read', keywords: '打開 開啟 切到 帶我去 顯示', desc: '打開某個功能的畫面，或打開某一筆內容。page 填功能代號，id 填內容編號，二選一。', params: obj({ page: S('功能代號'), id: S('內容編號') }),
    run({ page, id }) { const o = id && store.peek(id), h = o ? routeOf(o) : page && modules.has(page.split('/')[0]) ? '#/' + page : null; if (!h) throw new Error(`沒有這個畫面。可用的有：${[...modules.values()].filter((m) => !m.hidden).map((m) => `${m.id}（${m.name}）`).join('、')}`); go(h); return { message: `已打開${o ? `「${titleOf(o)}」` : modules.get(page.split('/')[0]).name}`, open: h }; },
    brief: (a) => (a.id ? `打開「${titleOf(store.peek(a.id) || {})}」` : `打開${modules.get(String(a.page || '').split('/')[0])?.name || '畫面'}`), match: matchOpen },
  { name: 'use_feature', title: '打開功能', perm: 'read', offline: true, desc: '打開一個功能的畫面或小視窗（指令）。', params: obj({ id: S('指令代號'), title: S('功能名稱') }, ['id']), brief: (a) => a.title || '打開一個功能',
    async run({ id }) { const c = commandList().find((x) => x.id === id); if (!c) throw new Error('這個功能現在沒有打開，到應用中心開啟就能用。'); await c.run(); return { message: `打開了「${c.title}」` }; } },
  { name: 'use_skill', title: '讀技能', perm: 'read', desc: '讀取一個技能的完整做法，然後照著做。', params: obj({ name: S('技能名稱'), file: S('附檔名稱（要讀附檔才填）') }, ['name']), run({ name, file }) { const r = readSkill(name, file); return { message: `已讀「${r.skill.title}」${file ? '的附檔' : ''}`, data: r.text }; },
    match(text) { const m = /^(?:請|幫我)?(?:用|使用|套用|打開)\s*[「『]?(.+?)[」』]?\s*(?:這個)?技能/.exec(text.trim()), s = m && skillList().find((x) => x.title === m[1].trim()); return s ? { args: { name: s.title }, score: 0.9 } : null; } },
  { name: 'remember', title: '記住一件事', perm: 'create', keywords: '記得 記住 以後都', desc: '使用者明確請你記住關於他的偏好或事實時使用。只記他說的，不記推測，也不記密碼、健康、證件資料。', params: obj({ text: S('要記住的內容') }, ['text']),
    match: async (t) => { const a = (await import('../../ai/aim.mjs')).aimOf(t); return a?.kind === 'keep' && a.what.length > 1 ? { args: { text: a.what }, score: 0.94 } : null; },
    run({ text }) { if (/(?:密碼|卡號|身分證|護照|金鑰|驗證碼|api\s*key|token|pin\s*碼?)/i.test(text) && /[0-9a-z]{4,}/i.test(text)) throw new Error('密碼、卡號和證件號碼不記在這裡，放進密碼箱比較安全'); settings.set('ai.memory', (l = []) => (l.some((m) => m.text === text) ? l : [...l, { id: shortId(), text: text.slice(0, 300), at: nowISO() }].slice(-80))); return { message: '記住了，可以在芝芝設定裡查看或刪除' }; } },
  { name: 'chat_to_note', title: '對話存成筆記', perm: 'create', icon: 'note-pencil', keywords: '聊天 整理 匯出 重點', desc: '把和使用者的這段對話存成一篇乾淨的問答筆記：整段，或最近幾則問答。summary 只在使用者說要重點、摘要時才用。', params: obj({ count: { type: 'integer', minimum: 1, maximum: 200, title: '最近幾則', description: '最近幾則問答（一問一答算一則），不給就是整段' }, ids: { type: 'array', items: { type: 'string' }, title: '選到的訊息' }, title: S('筆記的標題（不給就用第一個問題）'), summary: { type: 'boolean', title: '整理重點' } }), brief: (a) => (a.count ? `最近 ${a.count} 則問答存成筆記` : '這段對話存成筆記'),
    match: async (t) => (await import('./say.mjs')).saveChat(t), run: async (a, ctx) => (await import('./to-note.mjs')).toNote(a, ctx) },
  { name: 'undo_last', title: '復原上一步', perm: 'update', keywords: '復原 還原 取消剛剛 不要了 undo', desc: '復原最近一次的資料變更。', params: obj({}), preview: () => `會復原：${store.history()[0]?.label || '（沒有可以復原的步驟）'}`, run() { const l = store.undo(); if (!l) throw new Error('沒有可以復原的步驟'); return { message: `已復原「${l}」` }; },
    match: (t) => (/^(?:請|幫我)?(?:復原|還原|撤銷|undo|取消|收回)(?:一下)?(?:我?(?:剛剛|剛才|上一步|最後一?步|前一?步)(?:那|的)?(?:一?步|個|操作|動作|修改|變更|刪除|刪掉的.{0,8})?)?[。.]?$|^(?:剛剛|剛才)那?一?(?:步|個)?(?:不要|不算|取消)了?[。.]?$/i.test(t.trim()) && !/^(?:取消|收回)$/.test(t.trim()) ? { args: {}, score: 0.95 } : null) },
  { name: 'ask_agent', title: '請其他助手幫忙', perm: 'read', desc: '把一件可以獨立完成的子任務交給專門的助手，拿回他的結果。persona 可以是：' + PERSONAS.slice(1).map((p) => `${p.id}（${p.role}）`).join('、') + '。task 要寫清楚目標與需要的背景。', params: obj({ persona: S('助手代號'), task: S('任務') }, ['persona', 'task']),
    async run({ persona, task }, ctx) {
      const p = personaList().find((x) => x.id === persona || x.title === persona); if (!p) throw new Error('沒有這位助手'); if (ctx.session?.sub) throw new Error('助手不能再叫其他助手');
      const s = new Session({ persona: p.id, save: false, sub: true, spaceId: ctx.spaceId }); const off = () => s.stop(); ctx.signal?.addEventListener('abort', off, { once: true });
      // 子任務遇到需要確認的操作，一樣由使用者決定
      const stopWatch = s.messages.subscribe((l) => { const m = l.at(-1); for (const x of m?.parts || []) { if (x.t === 'step' && x.status === 'ask' && !x.asked) { x.asked = true; ctx.confirm?.({ tool: tools.get(x.name), args: x.args, preview: x.preview }).then((v) => s.reply(x.id, v)); } if (x.t === 'ask' && !x.done && !x.asked) { x.asked = true; ctx.ask?.(`${p.title}想問：${x.question}`, x.options).then((v) => s.reply(x.id, v)); } } });
      try { const m = await s.send(task); if (m?.state === 'error') throw new Error(m.error?.message || '沒有完成'); return { message: `${p.title}完成了`, sources: m.sources, data: m.parts.filter((x) => x.t === 'text').map((x) => x.text).join('\n\n') || '（沒有文字結果）' }; } finally { stopWatch(); ctx.signal?.removeEventListener('abort', off); }
    } }
];
export { personaOf };
