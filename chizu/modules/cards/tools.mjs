// 給芝芝用的工具。match 讓沒有接模型的時候，直接打字也做得到。
import { store } from '../../core/store.mjs';
import { placeText } from '../../ai/context.mjs';
import { QTY, num } from '../../nl/number.mjs';
import { NO_NOTE, askNote, saysHere, whichNote } from '../notes/which.mjs';
import { today } from '../../core/time.mjs';
import { createCards, decks, deckAt, tree, todayQueue, countByDeck, cards, ahead, quizable } from './data.mjs';
import { countOf, reviewDays, keepRate } from './plan.mjs';
import { openReview } from './session.mjs';
import { readTable, guessRoles, toSpecs } from './table.mjs';
import { nowISO, addDays } from '../../core/time.mjs';
import { go, link } from '../../core/router.mjs';
import { has, foldText } from '../../core/find.mjs';

const clean = (t) => String(t || '').trim().replace(/^(?:請|麻煩|幫我|可以)+/, '').replace(/[。.!！?？]+$/, '').trim();
const deckNamed = (name) => { const s = foldText(String(name || '').trim().replace(/(?:的)?(?:牌組|卡組|卡片|牌组|卡组)$/, '')), t = tree(); return s ? decks().find((d) => foldText(d.title) === s || foldText(t.path(d.id)) === s) || decks().find((d) => has(d.title, s)) || null : null; };
const INTO = /(?:，|,|\s)*(?:放進|加到|存到|放到|到)\s*[「『]?([^「」『』，,\n]{1,30}?)[」』]?\s*(?:牌組|卡組)?$/;

// 「把〈哪一則〉做成閃卡」：中間那段是哪一則交給 notes/which.mjs，這裡只認句型
const NOTE_CARDS = new RegExp(`^(?:把|將|用|從|拿|根據|依照|照|幫)?\\s*(.{0,40}?)(?:裡面?)?\\s*(做成|變成|整理成|轉成|改成|換成|整理出|生成|產生|出成|出|做|變)\\s*(?:(${QTY})\\s*)?(?:幾|一些|一套|一副|一疊)?\\s*[張個份]?的?(記憶|單字|知識|抽認|複習|閃|字)?卡片?$`), NOT_NOTE = /(?:錄音|影片|照片|圖片|單字|待辦|日程|行程|課表|網頁|書籤)$/;
async function fromNote(t, ctx) {
  const into = INTO.exec(t), m = NOTE_CARDS.exec(t) || (into && NOTE_CARDS.exec(t.slice(0, into.index))); if (!m && !/^出卡$/.test(t)) return null;
  const [, raw = '', how = '', n, kind] = m || [], here = saysHere(raw), count = n && num(n) > 1 ? num(n) : 0, more = { ...(count && { count }), ...(m && into && !NOTE_CARDS.test(t) && { deck: into[1] }) };
  if (m && !raw && !kind && !/成$/.test(how)) return null;                                     // 「做一張卡片」沒有說從哪裡來，不是這一支的事
  const w = await whichNote(raw, ctx); if (w.id) return { args: { noteId: w.id, ...more }, score: 0.93 };
  if (here && !/筆記|[這那]一?[則篇]/.test(raw) && placeText().trim()) return { args: { text: placeText(), ...more }, score: 0.92 };
  if (!here && (NOT_NOTE.test(raw) || !(kind || /筆記|[「『《]/.test(raw)))) return null; const q = askNote('noteId', w, '用'); return q ? { args: more, score: 0.92, ask: [q] } : /筆記|[這那]一?[則篇]/.test(raw) ? { args: { noteId: NO_NOTE, ...more }, score: 0.92 } : null;
}

const MATCH = {
  create_cards(t) {
    const m = /^(?:做|出|加|新增|建立|寫)(?:幾|一|\d+)?(?:張|個|些)?(?:新的?)?(記憶|單字|閃|字|抽認)?卡片?\s*[：:，,\n]?\s*([\s\S]+)$/.exec(t); if (!m || /^(?:記下|寫下|寫著|內容|上面)/.test(m[2])) return null; const into = INTO.exec(m[2]), body = into ? m[2].slice(0, into.index) : m[2], pair = m[1] ? /^\s*(.+?)\s*(?:[=＝｜|]|：|:|\s-\s|→|是)\s*(.+?)\s*$/ : /^\s*(.+?)\s*(?:[=＝｜|]|：|:|\s-\s|→)\s*(.+?)\s*$/;      // 沒說是閃卡時，「遺忘是正常的」是一句話，不是正反兩面
    const cards = body.split(/\n|；|;/).map((l) => pair.exec(l)).filter(Boolean).map((x) => ({ front: x[1], back: x[2] })); return cards.length ? { args: { cards, ...(into && { deck: into[1] }) }, score: 0.88 } : null;
  },
  cards_from_note: fromNote,
  review_due(t) { const go = /^(?:開始|來|我要|繼續)?(?:複習|背單字|背卡片|看卡片|(?:複習|背|看)(?:一下)?(?:我的)?(?:單字卡|閃卡|記憶卡|抽認卡|卡片))(?:吧|了)?$/.test(t), ask = /(?:今天|現在).{0,6}(?:複習|背).{0,6}(?:什麼|幾張|多少|哪些)|(?:有|還有).{0,3}(?:幾張|多少).{0,4}(?:卡|要複習)/.test(t), d = /^(?:複習|背)\s*[「『]?(.+?)[」』]?$/.exec(t), deck = d && deckNamed(d[1]); return go ? { args: { open: true }, score: 0.9 } : deck ? { args: { deck: deck.title, open: true }, score: 0.88 } : ask ? { args: {}, score: 0.9 } : null; },
  quiz_me(t) { const m = /^(?:考我|考考我|測驗我?|出題考我|幫我考試|來考)\s*[「『]?(.*?)[」』]?\s*(?:(\d{1,3})\s*題)?$/.exec(t); if (!m) return null; const d = m[1] ? deckNamed(m[1]) : null; if (m[1] && !d) return null; return { args: { ...(d && { deck: d.title }), ...(m[2] && { count: +m[2] }) }, score: 0.88 }; },
  import_deck(t) { const m = /^匯入(?:牌組|卡片|單字)?\s*[：:\n]\s*([\s\S]+)$/.exec(t), r = m && readTable(m[1]); return r && r.rows.length > 1 ? { args: { text: m[1] }, score: 0.86 } : null; }
};
export const match = (name, text, ctx) => MATCH[name]?.(name === 'import_deck' || name === 'create_cards' ? String(text || '').trim().replace(/^(?:請|幫我)+/, '') : clean(text), ctx) || null;

const RUN = {
  create_cards({ cards: list, deck }) { const specs = (list || []).map((c) => ({ type: c.type || (c.text && !c.front ? 'cloze' : 'basic'), ...c })), r = createCards(specs, { deck: deck || '我的卡片', source: 'ai', skipSame: true }); return { message: `做好 ${r.added} 張，放在「${store.peek(r.deckId).title}」${r.skipped ? `；有 ${r.skipped} 張本來就有，沒有重複加` : ''}。`, ids: r.ids, open: link('cards', r.deckId), undo: true }; },
  async cards_from_note({ noteId, text, deck, count = 12 }, ctx) { const { makeSpecs, sourceText } = await import('./make-logic.mjs'), n = noteId && store.peek(noteId); if (noteId && !n) throw new Error(store.all('note').length ? '找不到這則筆記。' : '還沒有筆記。先寫一則，再說一次。'); const src = n ? sourceText(n) : text; const list = (await makeSpecs(src, { count, title: n?.title, signal: ctx?.signal })).specs; if (!list.length) throw new Error('內容還不夠出卡，再多寫一點，或自己做一張。'); const r = createCards(list, { deck: deck || n?.title || '我的卡片', noteId: n?.id || null, source: 'ai', skipSame: true }); return { message: `整理出 ${r.added} 張，放在「${store.peek(r.deckId).title}」。`, ids: r.ids, open: link('cards', r.deckId), undo: true }; },
  review_due({ deck, open }) {
    const d = deck ? deckNamed(deck) : null; if (deck && !d) throw new Error(`找不到「${deck}」這副牌組。`); const q = todayQueue({ deckId: d?.id }), n = countOf(q), by = countByDeck(q), top = decks().filter((x) => !x.parentId && by.get(x.id)).map((x) => ({ deck: x.title, count: by.get(x.id) })), days = reviewDays(cards(), nowISO()), r = keepRate(days, addDays(today(), -29), today()), next = ahead({ days: 2, deckId: d?.id })[1];
    if (open && n) openReview({ deckId: d?.id }); return { message: n ? `今天還有 ${n} 張要複習${top.length > 1 ? `：${top.map((x) => `${x.deck} ${x.count} 張`).join('、')}` : ''}。` : !cards().length ? '還沒有卡片。打開一則筆記說「把這則筆記變成閃卡」，或自己做一張。' : `今天的都看完了${next.due + next.fresh ? `，明天有 ${next.due + next.fresh} 張` : ''}。`, data: { today: n, fresh: q.counts.fresh, tomorrow: next.due + next.fresh, decks: top, kept30days: r.rate == null ? null : Math.round(r.rate * 100) + '%' }, open: '#/cards' };
  },
  quiz_me({ deck, count = 10 }) { const d = deck ? deckNamed(deck) : null; if (deck && !d) throw new Error(`找不到「${deck}」這副牌組。`); const n = Math.min(+count || 10, quizable(d?.id).length); if (!n) throw new Error(d ? `「${d.title}」裡沒有可以考的卡片。先加幾張。` : '還沒有卡片可以考。先做幾張，或匯入一副牌組。'); const to = link('cards', 'test', { deck: d?.id, n }); go(to); return { message: `準備好了，${n} 題。`, open: to }; },
  import_deck({ text, deck }) { const t = readTable(text); if (!t) throw new Error('看不出來怎麼分成兩欄。一行一張，正面和背面中間用 Tab 或逗號隔開。'); const { specs, bad } = toSpecs(t, guessRoles(t)); if (!specs.length) throw new Error('沒有一行是完整的，至少要有正面和背面。'); const r = createCards(specs, { deck: deck || '匯入的卡片', source: 'import', skipSame: true }); return { message: `匯入 ${r.added} 張${r.skipped ? `，跳過 ${r.skipped} 張重複的` : ''}${bad ? `，${bad} 行少了正面或背面` : ''}。`, ids: r.ids, open: link('cards', r.deckId), undo: true }; }
};
export const run = (name, args = {}, ctx) => RUN[name](args, ctx);
export { deckAt, deckNamed };
