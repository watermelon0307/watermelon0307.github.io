// 卡片與牌組的存取。計算在 plan.mjs、題型在 model.mjs；別的模組請從 index.mjs 用。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { nowISO, addDays, today } from '../../core/time.mjs';
import { shortId } from '../../core/id.mjs';
import { cardsOf, planSave, checkSpec, frontKey } from './model.mjs';
import { queueOf, outlook, deckTree, rulesFor, srsOpts, answer, choices, stateOf, BASE } from './plan.mjs';

export const base = () => ({ perDay: settings.get('cards.perDay', BASE.perDay), perDayReview: settings.get('cards.perDayReview', BASE.perDayReview), retention: settings.get('cards.retention', BASE.retention), leech: settings.get('cards.leech', BASE.leech) });
export const decks = () => store.all('deck');
export const cards = () => store.all('card');
export const tree = () => deckTree(decks());
// 可以拿來考的：遮圖沒辦法出題，雙向的只算一次，暫停的不考
export const quizable = (deckId) => (deckId ? cardsIn(deckId) : cards()).filter((c) => c.type !== 'mask' && stateOf(c) !== 'suspended' && !(c.type === 'both' && c.ord === 1));
export const cardsIn = (deckId, t = tree()) => { const set = new Set(t.under(deckId)); return cards().filter((c) => set.has(c.deckId)); };
export const family = (card) => (card?.group ? cards().filter((c) => c.group === card.group).sort((a, b) => (a.ord > b.ord ? 1 : -1)) : card ? [card] : []);
export const todayQueue = (o = {}) => queueOf({ cards: cards(), decks: decks(), now: nowISO(), base: base(), ...o });
export const ahead = (o = {}) => outlook({ cards: cards(), decks: decks(), now: nowISO(), base: base(), ...o });
// 今天的牌按牌組數：上層的數字包含裡面的
export function countByDeck(q, t = tree()) { const n = new Map(); for (const c of [...q.list, ...q.waiting]) for (const d of t.up(c.deckId)) n.set(d.id, (n.get(d.id) || 0) + 1); return n; }
export function totalByDeck(t = tree()) { const n = new Map(); for (const c of cards()) for (const d of t.up(c.deckId)) n.set(d.id, (n.get(d.id) || 0) + 1); return n; }

// ---------- 複習 ----------
export const optsOf = (card, now = nowISO()) => srsOpts(rulesFor(tree(), card.deckId, base()), now);
export const gradesOf = (card) => { const now = nowISO(); return choices(card, now, optsOf(card, now)); };
// 復原由複習畫面自己的「退一張」負責；不進全站的復原，免得在別頁按復原時把複習退掉
export function gradeCard(card, grade, ms = 0) { const now = nowISO(), patch = answer(card, grade, now, optsOf(card, now), ms); store.update(card.id, patch, { undo: false }); return patch; }
export const KEEP = ['srs', 'due', 'bury', 'log'];
export const putBack = (id, before) => store.update(id, before, { undo: false });
export const snapshot = (c) => Object.fromEntries(KEEP.map((k) => [k, c[k] ?? null]));

// ---------- 存內容 ----------
// 新的就建立；舊的照著改，同一個空、同一塊遮罩沿用原本那張，記得多牢才不會重來。回傳這份內容的每一張 id
export function saveSpec(spec, { ids = [], label, merge, undo, ...fields } = {}) {
  const bad = checkSpec(spec); if (bad) throw new Error(bad);
  const old = ids.map((i) => store.peek(i)).filter((c) => c && !c.deletedAt), p = planSave(old, spec), from = old[0] || {}, group = p.update.length + p.create.length > 1 ? from.group || 'g_' + shortId(8) : from.group || null;
  return store.tx(label || (old.length ? '修改卡片' : '新增卡片'), () => {
    const out = p.update.map(([id, x]) => { store.update(id, { ...x, ...fields, group }); return id; }), keep = { deckId: from.deckId ?? null, tags: from.tags || [], noteId: from.noteId ?? null, wordId: from.wordId ?? null, order: from.order ?? 0 };
    for (const x of p.create) out.push(store.create('card', { ...keep, due: nowISO(), ...x, ...fields, group }).id);
    if (p.remove.length) store.remove(p.remove); return out;
  }, { merge, undo });
}
// 牌組的名字可以帶上一層：「日文 › N5」「日文::N5」「日文/N5」。沒有的就建立
export function deckAt(name, { create = true, color } = {}) {
  const path = (Array.isArray(name) ? name : String(name || '').split(/\s*(?:›|::|\/|>)\s*/)).map((x) => x.trim()).filter(Boolean); let parentId = null, d = null;
  for (const title of path.length ? path : ['我的卡片']) { d = store.all('deck').find((x) => (x.parentId || null) === parentId && x.title.trim().toLowerCase() === title.toLowerCase()); if (!d) { if (!create) return null; d = newDeck({ title, parentId, color }); } parentId = d.id; }
  return d;
}
export const TONES = { taro: '芋泥紫', matcha: '抹茶綠', caramel: '焦糖', sea: '海鹽藍', strawberry: '草莓粉', cheese: '起司黃' }, COLORS = Object.keys(TONES);
// 存的是色調的名字，換主題時會跟著變；別的功能做的牌組可能存色碼，照著用
export const colorOf = (d) => { const c = d?.color || ''; return /^#[0-9a-f]{3,8}$/i.test(c) ? c : `var(--${/^[a-z]+$/.test(c) ? c : 'taro'}, var(--taro))`; };
export const newDeck = ({ title, parentId = null, color, ...rest }) => { const all = store.all('deck'); return store.create('deck', { title: String(title || '').trim() || '新的牌組', parentId, color: color || (parentId && store.peek(parentId)?.color) || COLORS[all.length % COLORS.length], order: all.length, ...rest, perDay: rest.perDay ?? null }, { label: '新增牌組' }); };
// 一次加很多份。deckId 或 deck（名字）二選一；skipSame：同一副已經有一樣正面的就跳過 → { deckId, ids, added, skipped }
export function createCards(specs, { deckId, deck, label, skipSame = false, source, ...fields } = {}) {
  const good = specs.filter((s) => !checkSpec(s)); if (!good.length) throw new Error(specs.length ? checkSpec(specs[0]) : '沒有可以加的卡片');
  return store.tx(label || `新增 ${good.length} 張卡片`, () => {
    const home = deckId || deckAt(deck).id, out = { deckId: home, ids: [], added: 0, skipped: 0 }, have = new Map(), start = store.all('card').length;
    const known = (id) => { if (!have.has(id)) have.set(id, new Set(store.all('card').filter((c) => c.deckId === id).map((c) => frontKey(c.type === 'cloze' ? c.text : c.front)))); return have.get(id); };
    good.forEach((s, i) => {
      const at = s.deckId || (s.deck ? deckAt(s.deck).id : home), key = frontKey(s.type === 'cloze' ? s.text : s.front); if (skipSame && key && known(at).has(key)) { out.skipped++; return; } known(at).add(key);
      const made = cardsOf(s), group = made.length > 1 ? 'g_' + shortId(8) : null; for (const x of made) out.ids.push(store.create('card', { ...x, group, deckId: at, tags: s.tags || [], noteId: s.noteId ?? null, wordId: s.wordId ?? null, due: nowISO(), order: start + i, ...(source && { source }), ...fields }).id); out.added++;
    });
    if (out.ids.length) out.deckId = store.peek(out.ids[0]).deckId; return out;
  }, { source });
}

// ---------- 整理 ----------
export const pauseCards = (ids, on) => store.tx(on ? `暫停 ${ids.length} 張卡片` : `恢復 ${ids.length} 張卡片`, () => ids.forEach((id) => store.update(id, (c) => { const srs = { ...(c.srs || {}) }; if (on) srs.suspended = true; else delete srs.suspended; c.srs = Object.keys(srs).length ? srs : null; })));
export const resetCards = (ids) => store.updateMany(ids, { srs: null, due: nowISO(), bury: null }, { label: `重新開始 ${ids.length} 張卡片` });
export const buryCards = (ids, until = today()) => store.updateMany(ids, { bury: until }, { label: '明天再看' });
export const moveCards = (ids, deckId) => store.updateMany(ids, { deckId }, { label: `移動 ${ids.length} 張卡片` });
export const retagCards = (ids, add = [], drop = []) => store.tx(`修改 ${ids.length} 張卡片的標籤`, () => ids.forEach((id) => { const c = store.peek(id); store.update(id, { tags: [...new Set([...(c.tags || []).filter((t) => !drop.includes(t)), ...add])] }); }));
// 尋找取代：填空改原文，其他改正反面。→ 改了幾張
export function replaceIn(ids, find, to) {
  const swap = (s) => (s ? s.split(find).join(to) : s), done = new Set(); let n = 0;
  store.tx(`取代「${find}」`, () => { for (const id of ids) { const c = store.peek(id); if (!c || done.has(c.group || id)) continue; done.add(c.group || id); const kin = family(c), hit = [c.front, c.back, c.text, c.extra, c.hint, ...(c.options || [])].some((s) => s?.includes(find)); if (!hit) continue; if (c.type === 'cloze') { try { saveSpec({ type: 'cloze', text: swap(c.text), extra: swap(c.extra), hint: swap(c.hint), lang: c.lang }, { ids: kin.map((x) => x.id) }); } catch { continue; } } else kin.forEach((x) => store.update(x.id, { front: swap(x.front), back: swap(x.back), extra: swap(x.extra), hint: swap(x.hint), ...(x.options && { options: x.options.map(swap) }) })); n++; } });
  return n;
}
// 刪牌組：裡面的小牌組和卡片一起進垃圾桶，復原也一起回來
export function removeDeck(id) { const t = tree(), all = t.under(id), set = new Set(all), list = cards().filter((c) => set.has(c.deckId)); store.remove([...all, ...list.map((c) => c.id)], { label: `刪除牌組「${t.map.get(id)?.title || ''}」` }); return list.length; }
export const tomorrow = () => addDays(today(), 1);
export const tagsUsed = () => { const n = new Map(); for (const c of cards()) for (const t of c.tags || []) n.set(t, (n.get(t) || 0) + 1); return [...n].sort((a, b) => b[1] - a[1]).map(([t]) => t); };
