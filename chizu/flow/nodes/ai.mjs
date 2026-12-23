// 芝芝 AI：寫作、摘要、抽取、分類、翻譯、出題。每一步都能指定模型；沒有模型時改用內建規則，並在 by 標明。
import { addDays, addMinutes, dateOf, timeOf, today, isDate, isTime } from '../../core/time.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { defineNode } from '../registry.mjs';
import { BY, FALLBACK, INPUT, MODEL, RULES, aiOr, askOf, callJSON, callModel, chunksOf, coins, fit, materialOf, needModel, roomFor, schemaOf, wrapAll } from './ai-kit.mjs';
import { atISO, asList, bullets, clampNum, clip, dayTitle, fail, joinParts, plainText, show, toText, upstreamText } from './util.mjs';

const EMPTY = '沒有內容可以處理。把這一步接在有結果的步驟後面，或在「內容」填上文字。';
const inputOf = (ctx) => { const t = materialOf(ctx); if (!t) throw fail(EMPTY, 'empty'); return t; };
const one = (name, text) => [{ name, text }];

// ---------- 寫作 ----------
const FORMATS = [{ v: 'markdown', label: '有標題和重點的文章' }, { v: 'text', label: '純文字' }, { v: 'json', label: '固定格式的資料' }];
const SAY = { markdown: '用 Markdown 排版：短標題、短段落、條列；不要用表情符號，不要用程式碼框包起來。', text: '只用一般文字，不要 Markdown 符號，也不要表情符號。' };
const personaPrompt = async (id) => { if (!id) return ''; const { personaOf, personaRaw } = await import('../../ai/personas.mjs'); if (!personaRaw(id)) throw fail('這一步選的助手已經刪掉了，請重新選一位。'); return personaOf(id).prompt; };
// 要處理的材料：提示詞裡抽出來的、「內容」欄位的；兩邊都沒有就用前面每一步的結果
function sources(ctx, data) {
  const own = ctx.params.input ? one('內容', materialOf(ctx)) : [], list = [...data, ...own].filter((x) => x.text); if (list.length) return list;
  return upstreamText(ctx, { rich: true }).map(({ name, text }) => ({ name, text }));
}
// 用【標題】分段的材料拆成一段一段，才排得出小標題
const sections = (list) => list.flatMap(({ name, text }) => { const cut = String(text).split(/^【([^】\n]{1,30})】[ \t]*$/m); if (cut.length < 3) return [{ name, text }]; const out = cut[0].trim() ? [{ name, text: cut[0].trim() }] : []; for (let i = 1; i < cut.length; i += 2) if (cut[i + 1]?.trim()) out.push({ name: cut[i], text: cut[i + 1].trim() }); return out; });
const DUE_FIRST = /(?:到期|過期|期限|截止)[^。\n]{0,16}(?:最上面|最前面|最上方|最先|開頭|第一)/, SOON = /^\s*[-*•]\s.*（[^（）]*(?:過期|前天|昨天|今天|明天|後天|\d+ ?天前)[^（）]*）\s*$/, COUNT = /^\S{0,12} ?\d+ 件\S{0,8}$/;
/** 交代裡說了「快到期的放最上面」：把今明後天到期和過期的那幾行提到最前面，其他的留在原本的段落 */
function dueFirst(list) {
  const top = [], rest = list.flatMap((s) => { const lines = s.text.split('\n'), due = lines.filter((l) => SOON.test(l)); if (!due.length) return [s]; top.push(...due); const left = lines.filter((l) => !SOON.test(l) && !COUNT.test(l.trim())).join('\n').trim(); return left ? [{ ...s, text: left }] : []; });
  return top.length ? [{ name: '先做這些', text: top.join('\n') }, ...rest] : list;
}
// 沒有模型時能做的：把前面的結果排整齊，很長的只留重點。除了誰放最前面，不假裝看得懂其他的交代
async function digest(given, format, ask = '') {
  const parted = sections(given), list = DUE_FIRST.test(ask) ? dueFirst(parted) : parted;
  if (!list.length) throw needModel('寫一篇新的內容'); const { summarize } = await import('../../text/summary.mjs');
  const parts = list.map(({ name, text }) => { const listy = /^\s*(?:[-*•]|\d+[.、])\s/m.test(text), t = text.length > 500 && !listy ? bullets(summarize(plainText(text), { mode: 'points', max: 5 }).points) || clip(text, 500) : text; return list.length === 1 ? t : format === 'text' ? `【${name}】\n${plainText(t)}` : `## ${name}\n\n${t}`; });
  const text = parts.join('\n\n'); return { text: format === 'text' ? plainText(text) : text, json: null };
}
defineNode({
  type: 'ai.generate', name: '請 AI 寫', desc: '照你的交代，用前面的結果寫出一份內容', icon: 'sparkles', group: 'ai', keywords: 'ai 生成 寫作 整理 簡報 報告 prompt 提示詞 潤稿 改寫',
  fields: [
    { id: 'prompt', label: '要它做什麼', type: 'longtext', required: true, vars: true, placeholder: '用三段話整理今天的行程與待辦，先講最重要的', hint: '像交代同事一樣寫。可以插入前面步驟的結果。' },
    { ...INPUT, label: '要處理的內容', hint: '不填就用前面每一步的結果。' }, { id: 'persona', label: '由誰來寫', type: 'persona', default: '', hint: '不選就是一般的寫法。' }, { id: 'format', label: '交出什麼', type: 'select', default: 'markdown', options: FORMATS },
    { id: 'schema', label: '資料的格式', type: 'json', required: true, when: (p) => p.format === 'json', placeholder: '{ "title": "標題", "score": 5, "tags": ["標籤"] }', hint: '寫一個例子就好，也可以用 JSON Schema。' }, MODEL, { id: 'maxCost', label: '這一步最多花幾虹幣', type: 'number', default: 300, min: 0, advanced: true, hint: '只有官方芝芝 AI 會用到虹幣。' }, FALLBACK
  ],
  outputs: [{ id: 'text', name: '寫好的內容', type: 'longtext', sample: '# 早安\n\n今天有 2 個行程，專案週會在 10:30。先把設計企劃書收尾。' }, { id: 'json', name: '固定格式的資料', type: 'json', sample: { title: '早安', score: 5 } }, BY],
  perm: 'ai.generate', level: 'read', cost: coins((p) => Math.min(p.maxCost > 0 ? p.maxCost : 300, 300)), summary: (p) => show(p.prompt, '還沒寫要它做什麼'),
  run: async (ctx) => {
    const p = ctx.params, format = p.format || 'markdown', { ask, data } = askOf(ctx); if (!ask && !data.length) throw fail('還沒寫要 AI 做什麼。');
    const list = sources(ctx, data), schema = format === 'json' ? schemaOf(p.schema) : null; if (format === 'json' && !schema) throw fail('選了固定格式，請寫一個例子，讓它知道要交出哪些欄位。');
    const system = async () => joinParts([await personaPrompt(p.persona), RULES([format === 'json' ? '只輸出一個 JSON，欄位名稱照格式寫，沒有資料的欄位給空字串或空清單。' : SAY[format]])]), prompt = () => joinParts([ask, schema && `輸出的結構：\n${JSON.stringify(schema)}`, wrapAll(fit(ctx, list, roomFor(ctx, 'write')))]);
    return aiOr(ctx, '寫這一段', async () => {
      if (format !== 'json') return { text: await callModel(ctx, { use: 'write', system: await system(), prompt: prompt() }), json: null };
      const json = await callJSON(ctx, { use: 'extract', schema, system: await system(), prompt: prompt() }); return { json, text: toText(json) || JSON.stringify(json) };
    }, () => { if (format === 'json') throw needModel('整理成固定格式'); return digest(list, format, ask); });
  }
});

// ---------- 摘要 ----------
const LENGTH = { short: { label: '一兩句話', ask: '用一到兩句話，80 字以內。' }, detail: { label: '一小段', ask: '用一段 150 到 300 字的短文，保留關鍵的人、時間、數字與結論。' }, points: { label: '列出重點', ask: '列出 3 到 6 個重點，一行一個，用「- 」開頭，每點 40 字以內。' } };
const pointsOf = (text) => { const l = String(text).split('\n').map((s) => s.trim()).filter(Boolean), items = l.filter((s) => /^(?:[-*•]|\d+[.、)])\s*/.test(s)).map((s) => plainText(s.replace(/^(?:[-*•]|\d+[.、)])\s*/, '')).trim()); return items.length > 1 ? items : (String(text).match(/[^。！？\n]+[。！？]?/g) || []).map((s) => s.trim()).filter((s) => s.length > 3).slice(0, 6); };
const SUM = (n) => RULES([LENGTH[n].ask, '照原文的意思，不加評論；原文裡的待辦、期限與數字優先留下。']);
defineNode({
  type: 'ai.summarize', name: '摘要', desc: '把長長的內容濃縮成重點', icon: 'text-quote', group: 'ai', keywords: '摘要 重點 濃縮 總結 summary',
  fields: [INPUT, { id: 'length', label: '多長', type: 'select', default: 'points', options: Object.entries(LENGTH).map(([v, x]) => ({ v, label: x.label })) }, MODEL, FALLBACK],
  outputs: [{ id: 'text', name: '摘要', type: 'longtext', sample: '- 週五前交設計企劃書\n- 週會改到下午三點' }, { id: 'points', name: '重點清單', type: 'list', sample: ['週五前交設計企劃書', '週會改到下午三點'] }, BY],
  perm: 'ai.generate', level: 'read', cost: coins((p) => (p.length === 'short' ? 100 : 150)), summary: (p) => LENGTH[p.length || 'points']?.label || '列出重點',
  run: async (ctx) => {
    const length = LENGTH[ctx.params.length] ? ctx.params.length : 'points', text = inputOf(ctx), room = roomFor(ctx, 'write'), out = (t) => ({ text: t, points: pointsOf(t) });
    return aiOr(ctx, '摘要', async () => {
      // 一次放不下就先各段抓重點，再合起來摘一次，後半段才不會被丟掉
      let source = text; if (text.length > room) { const parts = chunksOf(text, room).slice(0, 12), got = []; ctx.log?.(`內容很長，分成 ${parts.length} 段看`); for (const [i, t] of parts.entries()) { got.push(await callModel(ctx, { system: SUM('points'), prompt: wrapAll(one(`第 ${i + 1} 段，共 ${parts.length} 段`, t)) })); ctx.progress?.((i + 1) / (parts.length + 1)); } source = got.join('\n'); }
      return out(await callModel(ctx, { system: SUM(length), prompt: wrapAll(one('要摘要的內容', source)) }));
    }, async () => { const { summarize } = await import('../../text/summary.mjs'), r = summarize(plainText(text), { mode: length }), t = length === 'points' && r.points?.length ? bullets(r.points) : r.text; return { text: t || clip(text, 300), points: r.points?.length ? r.points : pointsOf(t || text) }; });
  }
});

// ---------- 抽取 ----------
const DAY = { type: 'string', description: 'YYYY-MM-DD，沒有就空字串' }, TIME = { type: 'string', description: 'HH:mm 24 小時制，沒有就空字串' }, str = { type: 'string' };
const rows = (properties, required) => ({ type: 'object', properties: { items: { type: 'array', items: { type: 'object', properties, required } } }, required: ['items'] });
const WHAT = {
  tasks: { label: '待辦', ask: '找出裡面要做的事。只列真的有要求或答應要做的；已經做完、別人的事、一般描述都不算。標題用動詞開頭、20 字以內。', schema: rows({ title: str, due: DAY, dueTime: TIME, priority: { type: 'string', enum: ['critical', 'high', 'medium', 'low', ''] }, assignee: str }, ['title']) },
  events: { label: '日程', ask: '找出裡面約好時間的事。沒有說哪一天的不要列，也不要自己猜。', schema: rows({ title: str, date: DAY, start: TIME, end: TIME, location: str }, ['title', 'date']) },
  keywords: { label: '關鍵字', ask: '挑出最能代表內容的 3 到 10 個關鍵字，用名詞，照重要程度排。', schema: rows({ word: str }, ['word']) },
  facts: { label: '名詞與解釋', ask: '找出值得記下來的名詞、概念與它的解釋。解釋要能從內容裡找到根據，一兩句話。', schema: rows({ term: str, definition: str }, ['term', 'definition']) },
  custom: { label: '自己決定' }
};
const TASK = (t) => ({ title: clip(t.title, 120), ...(isDate(t.due) ? { due: t.due } : {}), ...(isDate(t.due) && isTime(t.dueTime) ? { dueTime: t.dueTime } : {}), ...(t.priority ? { priority: t.priority } : {}), ...(t.assignee ? { assignee: t.assignee } : {}) });
const EVENT = (e) => { if (!isDate(e.date)) return null; const allDay = !isTime(e.start), startAt = allDay ? e.date : atISO(e.date, e.start), late = !allDay && isTime(e.end) ? atISO(e.end <= e.start ? addDays(e.date, 1) : e.date, e.end) : null; return { title: clip(e.title, 120), startAt, endAt: late || (allDay ? e.date : addMinutes(startAt, settings.peek('nl.prefs', {}).defaultDuration || 60)), allDay, location: e.location || '' }; };
const TIDY = { tasks: (l) => l.filter((t) => t.title?.trim()).map(TASK), events: (l) => l.filter((e) => e.title?.trim()).map(EVENT).filter(Boolean), keywords: (l) => [...new Set(l.map((k) => String(k.word ?? k).trim()).filter(Boolean))], facts: (l) => l.filter((f) => f.term?.trim() && f.definition?.trim()).map(({ term, definition }) => ({ term, definition })), custom: (l) => l };
const eventText = (e) => `${dayTitle(dateOf(e.startAt))} ${e.allDay ? '整天' : timeOf(e.startAt)}　${e.title}${e.location ? `（${e.location}）` : ''}`, taskText = (t) => `${t.title}${t.due ? `（${dayTitle(t.due)}${t.dueTime ? ' ' + t.dueTime : ''} 前）` : ''}`;
const LINES = { tasks: taskText, events: eventText, keywords: String, facts: (f) => `${f.term}：${f.definition}`, custom: (x) => toText(x) };
const BYRULE = {
  tasks: async (text) => { const [{ extractTasks }, { nlContext }] = await Promise.all([import('../../text/extract.mjs'), import('../../ai/rules.mjs')]); return extractTasks(text, nlContext()).filter((t) => (t.confidence ?? 1) >= 0.5).map((t) => TASK({ ...t, assignee: t.assignee && typeof t.assignee === 'object' ? t.assignee.name : t.assignee })); },
  events: async (text) => { const [{ extractEvents }, { nlContext }] = await Promise.all([import('../../text/extract.mjs'), import('../../ai/rules.mjs')]), l = await extractEvents(text, nlContext()); return l.filter((d) => d.title && d.date).map((d) => ({ title: d.title, date: d.date, start: d.allDay ? null : d.start, end: d.end, location: d.location })); },
  keywords: async (text) => { const { keywords } = await import('../../text/keywords.mjs'); return keywords(plainText(text), { top: 8 }).map((k) => k.word); },
  facts: async (text) => { const { extractFacts } = await import('../../text/extract.mjs'); return extractFacts(plainText(text)).map(({ term, definition }) => ({ term, definition })); }
};
const listOf = (v) => (Array.isArray(v) ? v : Array.isArray(v?.items) ? v.items : v && typeof v === 'object' ? [v] : []);
defineNode({
  type: 'ai.extract', name: '抓出資料', desc: '從一段文字裡抓出待辦、日程、關鍵字或你要的欄位', icon: 'list-filter', group: 'ai', keywords: '抽取 擷取 待辦 日程 關鍵字 知識 欄位 extract',
  fields: [INPUT, { id: 'what', label: '抓什麼', type: 'select', default: 'tasks', options: Object.entries(WHAT).map(([v, x]) => ({ v, label: x.label })) }, { id: 'schema', label: '每一筆要有哪些欄位', type: 'map', required: true, when: (p) => p.what === 'custom', placeholder: '店名＝文字', hint: '左邊是欄位名稱，右邊是它是什麼，例如「店名」＝「文字」、「金額」＝「數字」、「日期」＝「日期」。' }, MODEL, FALLBACK],
  outputs: (p) => [{ id: 'items', name: { tasks: '抓到的待辦', events: '抓到的日程', keywords: '關鍵字', facts: '名詞與解釋' }[p?.what || 'tasks'] || '抓到的資料', type: 'list', sample: { tasks: [{ title: '交設計企劃書', due: addDays(today(), 2) }], events: [{ title: '專案週會', startAt: atISO(today(), '15:00'), endAt: atISO(today(), '16:00'), allDay: false, location: 'A 會議室' }], keywords: ['設計', '企劃書'], facts: [{ term: '光合作用', definition: '植物用光能把水和二氧化碳變成養分' }] }[p?.what || 'tasks'] || [{}] }, { id: 'count', name: '數量', type: 'number', sample: 1 }, { id: 'text', name: '列成文字', type: 'longtext', sample: '- 交設計企劃書' }, BY],
  perm: 'ai.generate', level: 'read', cost: coins(150, 'extract'), summary: (p) => `抓出${WHAT[p.what || 'tasks']?.label || '待辦'}`,
  run: async (ctx) => {
    const what = WHAT[ctx.params.what] ? ctx.params.what : 'tasks', w = WHAT[what], text = inputOf(ctx), own = what === 'custom' && schemaOf(ctx.params.schema); if (what === 'custom' && !own) throw fail('請先寫下每一筆要有哪些欄位，例如「店名」「金額」。');
    const schema = own ? { type: 'object', properties: { items: own.type === 'array' ? own : { type: 'array', items: own } }, required: ['items'] } : w.schema, done = (l) => { const items = TIDY[what](listOf(l)); ctx.log?.(items.length ? `抓到 ${items.length} 筆` : '沒有找到符合的內容'); return { items, count: items.length, text: bullets(items.map(LINES[what])) }; };
    return aiOr(ctx, `抓出${w.label === '自己決定' ? '資料' : w.label}`, async () => {
      const parts = chunksOf(text, roomFor(ctx, 'extract')).slice(0, 8), all = []; for (const [i, t] of parts.entries()) { all.push(...listOf(await callJSON(ctx, { use: 'extract', schema, system: RULES([w.ask || '照格式把內容裡的資料一筆一筆列出來，沒有的欄位給空字串。', '只輸出 {"items":[…]}；一筆都沒有就給空清單。', '「明天、下週三」這類說法，換算成真正的日期。']), prompt: joinParts([`每一筆的結構：\n${JSON.stringify(schema.properties.items)}`, wrapAll(one('內容', t))]) }))); ctx.progress?.((i + 1) / parts.length); } return done(all);
    }, async () => { if (what === 'custom') throw needModel('抓出自訂的欄位'); return done(await BYRULE[what](text)); });
  }
});

// ---------- 分類 ----------
const optionsOf = (v) => asList(typeof v === 'string' ? v.split(/[,，、\n]+/) : v).map((o) => (typeof o === 'object' && o ? { id: String(o.id ?? o.v ?? o.label ?? o.name), name: String(o.name ?? o.label ?? o.id) } : { id: String(o).trim(), name: String(o).trim() })).filter((o) => o.name);
const same = (a, b) => a.replace(/[\s「」"'。]/g, '').toLowerCase() === b.replace(/[\s「」"'。]/g, '').toLowerCase();
// 之前已經有人分好的（同名的資料夾、標籤、專案）拿來當例子，內建規則才認得出你的分法
const samplesOf = (name) => { const f = store.all('folder').find((x) => same(x.title || '', name)); return store.all('note').filter((n) => !n.secret && ((f && n.folderId === f.id) || (n.tags || []).some((t) => same(t, name)))).slice(0, 12).map((n) => ({ title: n.title, text: n.excerpt || '', tags: n.tags })); };
defineNode({
  type: 'ai.classify', name: '分類', desc: '看內容比較像哪一類', icon: 'tags', group: 'ai', keywords: '分類 歸類 判斷 標籤 情緒 優先 classify',
  fields: [INPUT, { id: 'options', label: '有哪幾類', type: 'tags', required: true, vars: true, placeholder: '工作、生活、學習', hint: '至少兩類。後面接「分成幾路」就能走不同的處理。' }, MODEL, FALLBACK],
  outputs: [{ id: 'label', name: '哪一類', type: 'text', sample: '工作' }, { id: 'score', name: '多有把握', type: 'number', sample: 0.86 }, { id: 'why', name: '理由', type: 'text', sample: '提到專案與會議' }, BY],
  perm: 'ai.generate', level: 'read', cost: coins(45, 'extract'), summary: (p) => { const l = optionsOf(p.options); return l.length ? clip(l.map((o) => o.name).join('、'), 30) : '還沒寫有哪幾類'; },
  run: async (ctx) => {
    const opts = optionsOf(ctx.params.options), text = inputOf(ctx); if (opts.length < 2) throw fail('分類至少要有兩類可以選。');
    return aiOr(ctx, '分類', async () => {
      const r = await callJSON(ctx, { use: 'extract', schema: { type: 'object', properties: { label: str, score: { type: 'number' }, why: str }, required: ['label'] }, system: RULES([`從這幾類選一個：${opts.map((o) => `「${o.name}」`).join('、')}。label 一定要是其中一個，照抄。`, '輸出 {"label":"類別","score":0 到 1 的把握程度,"why":"一句話理由"}。']), prompt: wrapAll(fit(ctx, one('要分類的內容', text), roomFor(ctx, 'extract'))) });
      const hit = opts.find((o) => same(o.name, String(r.label))) || opts.find((o) => String(r.label).includes(o.name)); if (!hit) throw fail(`模型給了不在清單裡的類別「${clip(r.label, 20)}」。`, 'format');
      return { label: hit.name, score: Math.round(clampNum(r.score > 1 ? r.score / 100 : r.score, 0.8, 0, 1) * 100) / 100, why: r.why || '' };
    }, async () => { const { classify } = await import('../../text/classify.mjs'), [best] = classify(plainText(text), opts.map((o) => ({ ...o, samples: samplesOf(o.name) }))); if (!best?.score) ctx.log?.('看不出比較像哪一類，先放在第一類', 'warn'); return { label: opts.find((o) => o.id === best?.id)?.name || opts[0].name, score: Math.round((best?.score || 0) * 100) / 100, why: best?.why || '沒有明顯的線索' }; });
  }
});

// ---------- 翻譯 ----------
const LANGS = [{ v: 'zh-TW', label: '繁體中文', say: '繁體中文（台灣用語）' }, { v: 'en', label: '英文', say: '英文' }, { v: 'ja', label: '日文', say: '日文' }, { v: 'ko', label: '韓文', say: '韓文' }, { v: 'zh-CN', label: '簡體中文', say: '簡體中文' }, { v: 'es', label: '西班牙文', say: '西班牙文' }, { v: 'fr', label: '法文', say: '法文' }, { v: 'de', label: '德文', say: '德文' }, { v: 'vi', label: '越南文', say: '越南文' }, { v: 'th', label: '泰文', say: '泰文' }, { v: 'id', label: '印尼文', say: '印尼文' }];
defineNode({
  type: 'ai.translate', name: '翻譯', desc: '翻成另一種語言，段落和格式照原本的', icon: 'languages', group: 'ai', keywords: '翻譯 英文 日文 中文 translate',
  fields: [INPUT, { id: 'to', label: '翻成', type: 'select', default: 'zh-TW', options: LANGS.map(({ v, label }) => ({ v, label })) }, MODEL],
  outputs: [{ id: 'text', name: '翻好的內容', type: 'longtext', sample: '今天的會議改到下午三點。' }, BY],
  perm: 'ai.generate', level: 'read', cost: coins(300), summary: (p) => `翻成${LANGS.find((l) => l.v === (p.to || 'zh-TW'))?.label || show(p.to)}`,
  run: async (ctx) => {
    const text = inputOf(ctx), to = LANGS.find((l) => l.v === ctx.params.to)?.say || toText(ctx.params.to) || LANGS[0].say, parts = chunksOf(text, Math.min(3500, roomFor(ctx, 'write'))), out = []; if (parts.length > 24) throw fail(`內容有 ${text.length.toLocaleString('en-US')} 字，太長了。先分成幾份再翻。`, 'limit');
    try { for (const [i, t] of parts.entries()) { out.push(await callModel(ctx, { use: 'write', system: RULES([`把資料裡的內容翻成${to}，只輸出譯文。`, '保留原本的段落、清單、Markdown 符號、網址、程式碼與數字；人名和專有名詞沒有通用譯名就留原文。']), prompt: wrapAll(one(parts.length > 1 ? `第 ${i + 1} 段，共 ${parts.length} 段` : '要翻譯的內容', t)) })); ctx.progress?.((i + 1) / parts.length); } } catch (e) { throw e.code === 'none' ? needModel('翻譯') : e; }
    return { text: out.join('\n\n'), by: 'ai' };
  }
});

// ---------- 出題 ----------
const answerText = (q) => (q.type === 'tf' || typeof q.answer === 'boolean' ? (q.answer === true || q.answer === 'true' ? '對' : '不對') : Array.isArray(q.answer) ? q.answer.join('、') : toText(q.answer));
const quizText = (l) => [...l.map((q, i) => `${i + 1}. ${q.q}${q.options?.length ? '\n' + q.options.map((o, k) => `   ${'ABCDEFGH'[k]}. ${o}`).join('\n') : ''}`), '', '解答', ...l.map((q, i) => { const k = q.options?.findIndex((o) => o === q.answer); return `${i + 1}. ${k >= 0 ? 'ABCDEFGH'[k] + '. ' : ''}${answerText(q)}${q.explain ? `　${q.explain}` : ''}`; })].join('\n');
defineNode({
  type: 'ai.quiz', name: '出題', desc: '把內容變成練習題，附解答與說明', icon: 'circle-help', group: 'ai', keywords: '測驗 考試 練習 題目 複習 quiz',
  fields: [INPUT, { id: 'count', label: '幾題', type: 'number', default: 5, min: 1, max: 30 }, MODEL, FALLBACK],
  outputs: [{ id: 'questions', name: '題目', type: 'list', sample: [{ type: 'choice', q: '光合作用需要什麼？', options: ['光', '土', '風', '火'], answer: '光', explain: '植物用光能製造養分' }] }, { id: 'count', name: '幾題', type: 'number', sample: 1 }, { id: 'text', name: '排好的題目', type: 'longtext', sample: '1. 光合作用需要什麼？\n   A. 光\n   B. 土\n\n解答\n1. A. 光' }, BY],
  perm: 'ai.generate', level: 'read', cost: coins((p) => (clampNum(p.count, 5, 1, 30) > 10 ? 600 : 300), 'extract'), summary: (p) => `${show(p.count ?? 5)} 題`,
  run: async (ctx) => {
    const n = Math.round(clampNum(ctx.params.count, 5, 1, 30)), text = inputOf(ctx), done = (questions) => ({ questions, count: questions.length, text: quizText(questions) });
    return aiOr(ctx, '出題', async () => {
      const r = await callJSON(ctx, { use: 'extract', schema: rows({ q: str, options: { type: 'array', items: str }, answer: str, explain: str }, ['q', 'options', 'answer']), system: RULES([`出 ${n} 題四選一的選擇題，考的是理解，不是找字。`, '每一題只有一個正確答案，answer 要和 options 其中一個一字不差；其他選項要合理但是錯的。', 'explain 用一句話說明為什麼，要能從內容找到根據。', '輸出 {"items":[{"q","options","answer","explain"}]}。']), prompt: wrapAll(fit(ctx, one('出題範圍', text), roomFor(ctx, 'extract'))) });
      const ok = listOf(r).filter((q) => q.q && q.options?.length > 1 && q.options.includes(q.answer)).slice(0, n).map((q) => ({ type: 'choice', ...q })); if (!ok.length) throw fail('模型出的題目不完整，沒有可以用的。', 'format'); return done(ok);
    }, async () => { const { quizFrom } = await import('../../text/cards.mjs'), l = quizFrom(plainText(text), { count: n }); if (!l.length) throw fail('這段內容找不到可以出題的重點。換一段有名詞解釋或說明的內容，或接上模型。', 'empty'); return done(l); });
  }
});
