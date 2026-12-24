// 第二大腦給芝芝用的動作。只讀的可以直接做；會改內容的先讓人看會變成什麼。
import { store } from '../../core/store.mjs';
import { canShareWithAI, kindInfo, routeOf, titleOf } from '../../core/registry.mjs';
import { search, similar } from '../../core/search.mjs';
import { fold } from '../../text/hans.mjs';
import { L, N, P, S, T } from '../home/life/tool.mjs';
import { excerptOf } from '../notes/data.mjs';
import { noteArg, whichNote } from '../notes/which.mjs';
import { linkIdeas, loadTopics, mapOf, para, pool, setPara, topicName } from './data.mjs';
import { PARA, paraName } from './think.mjs';

const own = (ctx) => ctx?.source === 'user', may = (o, ctx) => !!o && !o.deletedAt && (own(ctx) || canShareWithAI(o)), f = (s) => fold(String(s || '')).toLowerCase().trim(), q = (o) => `「${titleOf(o)}」`, src = (l) => l.slice(0, 6).map((o) => ({ id: o.id, title: titleOf(o) }));
/** 編號、標題或大概的說法 → 一則筆記 */
async function noteOf(v, ctx) {
  const o = store.peek(v); if (may(o, ctx)) return o; const w = f(v), all = store.all('note').filter((n) => may(n, ctx)); if (!w) throw new Error('要指定是哪一則筆記');
  const hit = all.find((n) => f(titleOf(n)) === w) || all.filter((n) => f(titleOf(n)).includes(w)).sort((a, b) => titleOf(a).length - titleOf(b).length)[0] || (await search(String(v), { kinds: ['note'], limit: 1, forAI: !own(ctx) }))[0]?.object;
  if (!hit) throw new Error(all.length ? `找不到「${v}」這則筆記` : '還沒有筆記。先寫一則，再說一次。'); return hit;
}
async function topicBy(name, ctx) {
  const t = await loadTopics(), w = f(name), hit = t.topics.find((x) => f(topicName(x)) === w) || t.topics.find((x) => f(topicName(x)).includes(w) || w.includes(f(topicName(x)))); if (hit) return { ...hit, ids: hit.ids.filter((id) => may(store.peek(id), ctx)) };
  const tagged = pool().filter((o) => may(o, ctx) && (o.tags || []).some((x) => f(x) === w)), list = tagged.length > 1 ? tagged : (await search(name, { kinds: ['note', 'webclip'], limit: 20, forAI: !own(ctx) })).filter((x) => x.score > 0.4).map((x) => x.object);
  if (list.length < 2) throw new Error(`關於「${name}」的筆記還不到兩則，整理不成一頁`); return { id: 't_' + list[0].id, hub: list[0].id, name, words: [], ids: list.map((o) => o.id) };
}
const scopeBy = (name) => { const w = f(name); if (!w) return null; const s = store.all('folder').find((x) => f(x.title) === w), sp = store.all('space').find((x) => f(x.title) === w), p = PARA.find((x) => x.name === name); return s ? { type: 'folder', id: s.id, name } : sp ? { type: 'space', id: sp.id, name } : p ? { type: 'para', id: p.id, name } : { type: 'tag', id: name.replace(/^#/, ''), name }; };
const note = S('筆記的編號或標題'), rows = (l) => l.map((x) => `・${x}`).join('\n');

// ---------- 句子裡說的是哪一則、哪個主題 ----------
const LIKE = '(?:有關係?|相關|類似|相近|接近|很像|差不多)', OLD = '(?:舊|以前(?:寫)?|其他|別|過去)?的?', THING = '(?:筆記|內容|東西|文章)', END = '[?？。]?$';
const RELATED = [
  new RegExp(`^(?:幫我|請)?(?:推薦|找|列出|給我|看看)?(?:一下|一些|幾則)?(?:有哪些|哪些|有沒有|還有)?.{0,3}(?:和|跟|與)(.{1,30}?)${LIKE}的?${OLD}${THING}${END}`),
  new RegExp(`^(?:幫我|請)?(?:看看|找)?(?:還)?(?:有)?(?:哪些|什麼|沒有)${OLD}${THING}(?:是)?(?:和|跟|與)(.{1,30}?)${LIKE}(?:的)?(?:嗎|呢)?${END}`),
  new RegExp(`^(?:幫我|請)?(?:推薦|找|列出)(.{1,30}?)的?(?:相關|有關)的?${OLD}${THING}${END}`)
];
/** 「跟這則有關的舊筆記」：說「這則」要對得上打開的那一則；說主題的話，沒有那一則也能照字面找 */
async function relatedTo(t, ctx) {
  const m = RELATED.map((r) => r.exec(t.trim())).find(Boolean); if (!m) return null;
  const w = await whichNote(m[1], ctx), got = w.id ? { args: { note: w.id } } : w.here ? await noteArg(m[1], 'note', ctx, '看') : { args: { note: w.name } }; return got && { ...got, score: 0.93 };
}
const PAGE = '(?:主題地圖|主題頁|主題索引|索引頁|目錄頁|MOC)', TOPIC = [
  /^(?:把|將)?(.{1,20}?)(?:的?(?:筆記|內容))?整理成(?:一頁|主題頁|主題地圖|目錄|索引|MOC)[。]?$/i,
  new RegExp(`^(?:把|將|幫|替|用)(.{1,20}?)(?:的?(?:筆記|內容))?(?:做|整理|畫)(?:成|出)?(?:一?[張頁份個])?${PAGE}[。]?$`, 'i'),
  new RegExp(`^(?:做|畫|整理|建立?|生)(?:出)?(?:一?[張頁份個])?(?:關於|有關)?(.{0,20}?)(?:相關)?的?${PAGE}[。]?$`, 'i')
];
async function mocOf(t) {
  const s = t.trim().replace(/^(?:請|麻煩|幫我|替我|我想要?|我要)+/, ''), m = TOPIC.map((r) => r.exec(s)).find(Boolean); if (!m) return null;
  const topic = m[1].trim(); if (topic) return { args: { topic }, score: 0.92 };
  const names = (await loadTopics()).topics.map(topicName).slice(0, 6); return names.length ? { args: {}, score: 0.92, ask: [{ field: 'topic', text: '要整理哪個主題？', type: 'text', options: names }] } : null;
}
const SPLIT = /^(?:把|將|幫|請)?(.{0,40}?)(?:拆|切|分)(?:開來?)?(?:成|為|出)?\s*(?:好?幾|一些|很多|一)?張?(?:一張一張|小|知識|小知識|只講一件事)?的?\s*(?:知識)?(?:小)?卡片?[。]?$/;
async function splitOf(t, ctx) { const m = SPLIT.exec(t.trim().replace(/^(?:請|麻煩|幫我)+/, '')), got = m && (await noteArg(m[1], 'note', ctx, '拆')); return got && { ...got, score: 0.93 }; }
// 冒號後面整段照抄，一個字都不動；「做、新增」後面寫成「正面 = 背面」的，留給記憶卡
const BOX = /^(?:在|放進|放到|加到|記到|寫進)?(?:我的)?卡片盒(?:裡)?(?:寫|記|加|放)?(?:一張)?(?:卡片?)?[：:，,\s]+([\s\S]{2,})$/, ONE_CARD = /^(寫|記|新增|加|建立|做|開)(?:下)?一?[張個]?(?:新的?)?(?:知識|想法|點子|靈感)?卡片?(?:[，,]?\s*(?:內容|上面|裡面|記下|寫下|寫著)(?:是|寫)?)?\s*[：:，,\n]\s*([\s\S]{2,})$/;
function zettelOf(t) {
  const s = t.trim().replace(/^(?:請|麻煩|幫我)+/, ''), box = BOX.exec(s); if (box) return { args: { text: box[1] }, score: 0.93 };
  const m = ONE_CARD.exec(s); return m && !/[=＝｜|→]/.test(m[2]) ? { args: { text: m[2] }, score: /寫|記/.test(m[1]) || /(?:知識|想法|點子|靈感)卡/.test(s) ? 0.93 : 0.87 } : null;
}

// 「回放我這一年的知識圖譜」「看知識圖譜怎麼長大的」；只說「看知識圖譜」就是打開
const MAP = '(?:知識(?:圖譜|地圖|網路?)|筆記(?:的)?(?:圖譜|關[係聯]圖)|第二大腦的?圖譜)', GROW = '(?:成長|長大|變化|演變|長出來|變成這樣)', REPLAY = new RegExp(`^(?:回放|重播|播放|放).{0,14}${MAP}|${MAP}.{0,8}${GROW}|^看.{0,6}${GROW}.{0,4}${MAP}`), SHOW = new RegExp(`^(?:打開|開|看看?|顯示|給我看|叫出|畫出?)(?:一下|一張)?(?:我的|整個)?(?:的)?${MAP}$`), ALONE = /孤兒的?筆記|(?:孤立|落單)的?筆記|(?:沒有?|還沒有?|沒被|未)(?:被)?(?:連結|連起來|連到|連著|關聯).{0,8}筆記|筆記.{0,4}(?:沒有?|還沒有?|沒被|未)(?:被)?(?:連結|連起來|連到|關聯)/;
const graphOf = (t) => { const s = t.trim().replace(/^(?:請|麻煩|幫我|我想要?)+/, '').replace(/[。！!~～？?]+$/, ''); return REPLAY.test(s) ? { args: { play: true }, score: 0.95 } : SHOW.test(s) ? { args: {}, score: 0.9 } : null; };

export const list = [
  T('ask_knowledge', '問我的筆記', 'read', 'message-circle-question', '從使用者自己的筆記、收藏、附件內文找出能回答問題的段落，每一段都有編號與來源。回答時只能用這些段落，每一句都要標出是哪一段；沒有就說筆記裡沒寫。', P({ question: S('問題'), scope: S('只看哪個資料夾、標籤或空間'), limit: N('最多幾段', { minimum: 1, maximum: 16 }) }, ['question']), {
    keywords: '筆記 知識庫 之前寫過 記過 有沒有寫 出處', brief: (a) => `查筆記：${a.question}`,
    match: (t) => { const m = /^(?:問(?:一?下)?(?:我的)?(?:筆記|知識庫)|(?:查|翻)(?:一?下)?(?:我的)?(?:筆記|知識庫))[：:，,\s]*(.{2,})$/.exec(t.trim()) || /^我(?:的筆記(?:裡|中)?|之前|以前)(?:有沒有|有)?(?:寫過|記過|提過|寫到|提到)(.{2,}?)(?:嗎|呢)?[?？。]?$/.exec(t.trim()); return m ? { args: { question: m[1] }, score: 0.93 } : null; },
    async run({ question, scope, limit = 8 }, ctx) {
      const rag = await import('./rag.mjs'), at = scopeBy(scope); await loadTopics().catch(() => {});
      if (own(ctx)) { const r = await rag.answer(question, { scope: at, limit }); return { message: r.by === 'model' ? r.parts.map((p) => p.text + p.refs.map((n) => `[${n}]`).join('')).join('') : r.list.length ? `筆記裡最接近的是：\n${rows(r.list.slice(0, 4).map((x) => `《${x.title}》${x.text.slice(0, 80)}`))}` : '筆記裡沒有寫到。', ids: [...new Set(r.list.map((x) => x.id))].slice(0, 8), sources: src([...new Set(r.list.map((x) => x.id))].map((id) => store.peek(id))), open: `#/brain/ask?q=${encodeURIComponent(question)}` }; }
      const got = await rag.passages(question, { scope: at, limit, forAI: true }), ids = [...new Set(got.map((x) => x.id))]; return { message: got.length ? `找到 ${got.length} 段。回答時每一句都要標出處，段落裡沒有的不要說。` : '筆記裡沒有寫到這件事。', ids, sources: src(ids.map((id) => store.peek(id))), data: got.map((x) => ({ 段: x.n, 標題: x.title, id: x.id, 位置: x.place || undefined, 內容: x.text.slice(0, 700) })) };
    } }),
  T('find_related', '找相關的筆記', 'read', 'network', '找出和某一則筆記、或某段文字內容相近的東西，並說明為什麼像。', P({ note, text: S('或直接給一段文字'), limit: N('幾則', { minimum: 1, maximum: 12 }) }), {
    keywords: '相關 類似 有關 延伸', match: relatedTo,
    async run({ note: n, text, limit = 6 }, ctx) {
      let one = null; if (n) one = await noteOf(n, ctx).catch((e) => { if (text) return null; text = n; return null; }); if (!one && !text) throw new Error('要給一則筆記或一段文字');
      const l = (one ? await similar(one.id, limit * 3) : await search(text, { limit: limit * 3, forAI: !own(ctx) })).filter((x) => may(x.object, ctx) && x.id !== one?.id).slice(0, limit);
      return { message: l.length ? `${one ? `和${q(one)}` : '和這段話'}相近的有 ${l.length} 則：\n${rows(l.map((x) => `${titleOf(x.object)}${x.words?.length ? `（都提到${x.words.slice(0, 3).join('、')}）` : ''}`))}` : '沒有找到相近的。', ids: l.map((x) => x.id), sources: src(l.map((x) => x.object)), data: l.map((x) => ({ id: x.id, 標題: titleOf(x.object), 種類: kindInfo(x.object.kind).name, 共同: x.words, 開頭: (x.object.excerpt || '').slice(0, 120) })) };
    } }),
  T('suggest_links', '建議可以連起來的筆記', 'read', 'link', '列出內容有關、但還沒有連起來的筆記，一組一組說明理由。使用者同意後再用 link_notes 連。', P({ note, limit: N('幾組', { minimum: 1, maximum: 20 }) }), {
    keywords: '連結 雙向連結 關聯 建議', match: (t) => (/(?:哪些|有沒有|幫我找|建議|推薦).{0,8}(?:可以|應該|要)?(?:連起來|連結|關聯)的?.{0,4}(?:筆記)?[?？。]?$/.test(t.trim()) && /筆記|連結/.test(t) ? { args: {}, score: 0.88 } : null),
    async run({ note: n, limit = 6 }, ctx) { const t = await loadTopics(), one = n && (await noteOf(n, ctx)), l = linkIdeas(t, { of: one?.id }).filter((x) => may(store.peek(x.a), ctx) && may(store.peek(x.b), ctx)).slice(0, limit); return { message: l.length ? `可以連起來的有 ${l.length} 組：\n${rows(l.map((x) => `${titleOf(store.peek(x.a))} ↔ ${titleOf(store.peek(x.b))}：${x.why}`))}` : '沒有看到要連的。', ids: [...new Set(l.flatMap((x) => [x.a, x.b]))], data: l.map((x) => ({ from: x.a, to: x.b, 理由: x.why })), open: '#/brain/tidy/links' }; } }),
  T('build_moc', '整理成主題頁', 'create', 'list-tree', '把同一個主題的筆記整理成一頁：分小節，每一則一行並連回去，也列出提到但還沒寫的。已經有那一頁就只加新的。', P({ topic: S('主題、標籤或關鍵字') }, ['topic']), {
    keywords: '主題地圖 MOC 索引 目錄 整理', match: mocOf,
    preview: async ({ topic }, ctx) => { const { draftFor } = await import('./cards.mjs'), x = await topicBy(topic, ctx), d = draftFor(x); return `「${d.title}」\n${d.sections.map((s) => `${s.name ? s.name + '\n' : ''}${rows(s.items.map((i) => i.title))}`).join('\n')}${d.wants.length ? `\n還沒寫的：${d.wants.join('、')}` : ''}`; },
    async run({ topic }, ctx) { const { draftFor, saveMoc } = await import('./cards.mjs'), x = await topicBy(topic, ctx), n = await saveMoc(x, draftFor(x), { open: false }); return { message: `整理好了：${q(n)}，收了 ${x.ids.length} 則`, ids: [n.id], open: routeOf(n) }; } }),
  T('find_duplicates_notes', '找重複的筆記', 'read', 'copy', '找出內容很像的筆記，一組一組列出來。不會自己合併。', P({}), {
    keywords: '重複 一樣 很像 合併', match: (t) => (/(?:找|有沒有|哪些|檢查|^有|清掉|清理|刪掉|刪除|整理|處理|合併).{0,6}(?:重複|很像|一樣)的?.{0,3}筆記|筆記.{0,4}(?:有沒有)?重複|^(?:有)?(?:哪些|哪幾[則篇])筆記(?:是)?(?:很像|一樣|重複|差不多)的?[?？。]?$/.test(t) ? { args: {}, score: 0.92 } : null),
    async run(_, ctx) { const { findDupes } = await import('../notes/ops.mjs'), l = (await findDupes()).filter((g) => g.ids.every((id) => may(store.peek(id), ctx))).slice(0, 12); return { message: l.length ? `有 ${l.length} 組很像：\n${rows(l.map((g) => g.ids.map((id) => titleOf(store.peek(id))).join(' ＝ ')))}` : '沒有重複的筆記。', ids: l.flatMap((g) => g.ids), data: l, open: l.length ? '#/brain/tidy/same' : undefined }; } }),
  T('knowledge_overview', '我知道些什麼', 'read', 'brain', '知識庫的概況：分成哪些主題、各有幾則、最近反覆寫到什麼。', P({}), {
    keywords: '主題 最近在想 總覽 概況', match: (t) => (/^我(?:最近)?(?:都)?(?:在想|在關心|在意)(?:些)?什麼[?？。]?$|^我(?:到底)?知道(?:些)?什麼[?？。]?$|(?:知識庫|第二大腦)(?:的)?(?:概況|總覽|狀況)|^我(?:的筆記|最近)?(?:主要|大概|大多|都|平常)*(?:在)?寫(?:了)?(?:些)?(?:什麼|哪些)(?:主題|東西)?[?？。]?$/.test(t.trim()) ? { args: {}, score: 0.94 } : null),
    async run(_, ctx) { const t = await loadTopics(), top = t.topics.map((x) => ({ name: topicName(x), ids: x.ids.filter((id) => may(store.peek(id), ctx)), words: x.words })).filter((x) => x.ids.length); return { message: top.length ? `你寫的東西大概分成 ${top.length} 個主題：${top.slice(0, 8).map((x) => `${x.name}（${x.ids.length}）`).join('、')}。${t.themes.length ? `最近常寫到${t.themes.map((x) => `「${x.word}」`).join('')}。` : ''}` : '寫的還不多，看不出主題。', data: { 主題: top.map((x) => ({ 名稱: x.name, 則數: x.ids.length, 常見的詞: x.words })), 最近在想: t.themes.map((x) => ({ 詞: x.word, 次數: x.now.length })) }, open: '#/brain' }; } }),
  T('knowledge_gaps', '找知識的缺口', 'read', 'unplug', '找出內容相近卻沒有連起來的主題，以及很多則提到、但還沒寫的筆記。', P({}), {
    keywords: '缺口 還沒寫 漏掉', match: (t) => (/(?:知識|筆記|主題).{0,5}(?:缺口|缺了什麼|還缺什麼|漏了什麼)/.test(t) ? { args: {}, score: 0.92 } : null),
    async run(_, ctx) { const t = await loadTopics(), g = mapOf(), gaps = await (await import('./gaps.mjs')).gapsIn(t, g), want = new Map(); for (const e of g.edges) if (String(e.to).startsWith('want:') && may(store.peek(e.from), ctx)) want.set(e.to.slice(5), (want.get(e.to.slice(5)) || 0) + 1); const w = [...want].sort((a, b) => b[1] - a[1]).slice(0, 8); return { message: [gaps.length && `沒有連起來的主題：\n${rows(gaps.map((x) => `${x.names.join(' 和 ')}：${x.why}`))}`, w.length && `提到了但還沒寫：${w.map(([n]) => n).join('、')}`].filter(Boolean).join('\n') || '沒有看到缺口。', data: { gaps: gaps.map((x) => ({ 主題: x.names, 理由: x.why })), 還沒寫: w.map(([n, k]) => ({ 名稱: n, 被提到: k })) }, open: '#/brain/tidy/gaps' }; } }),
  T('set_para', '放到專案、領域、資源或封存', 'update', 'archive', '把筆記放到 PARA 的其中一格。', P({ notes: L('哪幾則（編號或標題）', { type: 'string' }), to: S('放哪一格', { enum: PARA.map((p) => p.id), description: 'project 專案、area 領域、resource 資源、archive 封存' }) }, ['notes', 'to']), {
    keywords: 'PARA 專案 領域 資源 封存', match: (t) => { const m = /^把[「『]?(.{1,30}?)[」』]?(?:放到|放進|改成|歸到)(專案|領域|資源|封存)(?:區|裡)?[。]?$/.exec(t.trim()); return m ? { args: { notes: [m[1]], to: PARA.find((p) => p.name === m[2]).id }, score: 0.86 } : null; },
    preview: async ({ notes, to }, ctx) => rows((await Promise.all([].concat(notes).map((n) => noteOf(n, ctx)))).map((o) => `${titleOf(o)}：${paraName(para(o))} → ${paraName(to)}`)),
    async run({ notes, to }, ctx) { const l = await Promise.all([].concat(notes).map((n) => noteOf(n, ctx))); setPara(l.map((o) => o.id), to); return { message: `${l.length === 1 ? q(l[0]) : `${l.length} 則`}放到「${paraName(to)}」了`, ids: l.map((o) => o.id) }; } }),
  T('write_zettel', '卡片盒加一張', 'create', 'file-stack', '在卡片盒寫一張卡：一張只放一個想法。after 是接在哪一張後面（編號如 1a，或標題）。', P({ text: S('內容，用使用者自己的話'), title: S('標題（可不填）'), after: S('接在哪一張後面') }, ['text']), {
    keywords: '卡片盒 Zettelkasten 想法', match: zettelOf,
    async run({ text, title, after }, ctx) { const { addCard, boxCards } = await import('./box.mjs'), up = after && (boxCards().find((c) => c.zk === String(after).trim()) || (await noteOf(after, ctx))), o = addCard({ text, title, after: up?.id }); return { message: `寫好了，編號 ${o.zk}：${titleOf(o)}`, ids: [o.id], open: '#/brain/box/' + o.id }; } }),
  T('split_to_cards', '拆成小卡片', 'create', 'scissors', '把一則長筆記拆成一張只講一件事的小卡片，放進卡片盒，每一張都連回原本那則。原本的不會動。', P({ note }, ['note']), {
    keywords: '拆 知識卡片 長文', match: splitOf, preview: async ({ note: n }, ctx) => { const o = await noteOf(n, ctx), l = (await import('./cards.mjs')).piecesFor(o); return l.length > 1 ? rows(l.map((c) => c.title)) : '這則只講了一件事，不用拆。'; },
    async run({ note: n }, ctx) { const o = await noteOf(n, ctx), { makeCards, piecesFor } = await import('./cards.mjs'), l = piecesFor(o); if (l.length < 2) throw new Error('這則只講了一件事，不用拆'); const ids = makeCards(o, l); return { message: `${q(o)}拆成 ${ids.length} 張卡片`, ids, open: '#/brain/box/' + ids[0] }; } }),
  T('recall_notes', '今天要重溫的筆記', 'read', 'sprout', '列出好久沒看、但很重要的筆記，今天可以再看一眼。', P({}), {
    keywords: '重溫 忘記 複習 舊筆記', match: (t) => (/(?:有什麼|哪些|有沒有).{0,8}(?:重溫|再看一次|再看一眼|好久沒看)|好久沒看的筆記|^(?:今天)?(?:要|可以|該)?重溫(?:什麼|哪些|哪幾則)(?:筆記)?[?？。]?$/.test(t) ? { args: {}, score: 0.9 } : null),
    async run(_, ctx) { const l = (await import('./recall.mjs')).todayRecall().filter((x) => may(x.o, ctx)); return { message: l.length ? `今天可以再看：\n${rows(l.map((x) => `${titleOf(x.o)}（${x.days} 天沒動）`))}` : '今天沒有要重溫的。', ids: l.map((x) => x.o.id), data: l.map((x) => ({ id: x.o.id, 標題: titleOf(x.o), 內容: excerptOf(x.o.blocks || []) })), open: '#/brain/recall' }; } }),
  T('knowledge_graph', '看知識圖譜', 'read', 'network', '打開知識地圖。play 設成 true 就從一年前開始，一則一則長出來，回放筆記是怎麼連起來的。', P({ play: { type: 'boolean', title: '回放這一年' } }), {
    keywords: '知識地圖 圖譜 回放 成長', match: (t) => graphOf(t),
    async run({ play }, ctx) { const g = mapOf(), mine = g.nodes.filter((n) => !n.ghost && may(store.peek(n.id), ctx)).length; if (!mine) throw new Error('還沒有筆記。寫幾則、互相連起來，圖譜就會長出來'); return { message: play ? `從一年前開始，回放這 ${mine} 則是怎麼連起來的` : `知識地圖上有 ${mine} 則、${g.edges.length} 條連結`, open: play ? '#/brain?play=1' : '#/brain' }; } }),
  T('orphan_notes', '看沒連結的筆記', 'read', 'unlink', '列出還沒有和任何東西連在一起的筆記（孤兒筆記）。', P({}), {
    keywords: '孤兒筆記 沒有連結 落單', match: (t) => (ALONE.test(t) && !/建議|幫我連|連起來吧|應該|可以/.test(t) ? { args: {}, score: 0.93 } : null),
    async run(_, ctx) { const l = (await import('../notes/list/scope.mjs')).notesIn('orphan').filter((o) => may(o, ctx)); return { message: l.length ? `還沒和別的連起來的有 ${l.length} 則：${l.slice(0, 5).map(q).join('、')}${l.length > 5 ? '…' : ''}` : '每一則都有連起來。', ids: l.slice(0, 20).map((o) => o.id), data: l.slice(0, 40).map((o) => ({ id: o.id, 標題: titleOf(o) })), open: '#/notes/smart/orphan' }; } }),
  T('knowledge_snapshot', '留一份知識庫快照', 'create', 'camera', '把現在的內容和主題留一份，之後可以比較或回到那時候。', P({ label: S('叫什麼名字') }), {
    keywords: '快照 備份 還原點', match: (t) => (!/(?:這|那)一?[則篇頁份張]|[「『]/.test(t) && /(?:留|存|拍|做).{0,5}(?:知識庫|筆記).{0,4}快照|^(?:幫我)?備份(?:一下)?(?:我的)?(?:知識庫|第二大腦)$/.test(t) ? { args: {}, score: 0.92 } : null),
    async run({ label }) { const s = await (await import('./snaps.mjs')).take(label || ''); return { message: `留好了：${s.shape.notes} 則、${s.shape.links} 條連結`, open: '#/brain/time' }; } })
];
