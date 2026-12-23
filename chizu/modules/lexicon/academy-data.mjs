// 讀《餘溫》語伴學院的教材（os/academy/<語言>.json）。只讀，不改；內容是自編教材，介面上要標明出處。
const cache = new Map(), at = (lang) => new URL(`../../../os/academy/${lang}.json`, import.meta.url).href;
// 泰文只有字母沒有單字，所以不列
export const ACADEMY = ['ja', 'en', 'ko', 'zh', 'fr', 'de', 'es', 'it', 'pt', 'ru', 'vi', 'id'];
export function academy(lang) {
  if (!cache.has(lang)) cache.set(lang, fetch(at(lang)).then((r) => { if (!r.ok) throw 0; return r.json(); }).then((d) => { const names = Object.fromEntries((d.meta?.levels || []).map((l) => [l.id, l.n])), vocab = (d.vocab || []).filter((v) => v.w && v.m); return { vocab, notice: d.meta?.notice || '', levels: [...new Set(vocab.map((v) => v.lv))].map((id) => ({ id, name: names[id] || (lang === 'ko' ? `第 ${id} 級` : String(id)), n: vocab.filter((v) => v.lv === id).length })) }; }).catch(() => { cache.delete(lang); throw new Error('教材沒有下載下來。連上網路後再試一次，看過一次之後離線也能用。'); }));
  return cache.get(lang);
}
export const toWord = (v, lang) => ({ title: v.w, lang, reading: v.r || '', pos: v.p || '', meaning: v.m, examples: v.ex ? [{ text: v.ex, trans: v.exz || '' }] : [], level: String(v.lv || ''), tags: v.t ? [v.t] : [], source: '語伴學院', academyId: v.id });
export async function lookup(title, lang) { if (!ACADEMY.includes(lang)) return null; const s = title.trim().toLowerCase(); return (await academy(lang)).vocab.find((v) => v.w.toLowerCase() === s || (v.r && v.r === s)) || null; }
