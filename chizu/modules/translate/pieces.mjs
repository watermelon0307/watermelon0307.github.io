// 送去翻之前切小、保護不能翻的東西（網址、程式碼、固定譯名），翻完再接回來。純文字處理，不碰畫面和網路。
const NO_TOUCH = /`[^`\n]+`|!?\[[^\]\n]*\]\([^)\n]*\)|<\/?[a-z][^>\n]*>|https?:\/\/[^\s<>()「」，。]+|[\w.+-]+@[\w-]+\.[\w.-]+|\{\{[^}\n]*\}\}|\$\{[^}\n]*\}|%[sd]\b/gi;
/** 把不能翻的換成編號；back() 換回來，少了任何一個就回 null（要改用一段一段翻） */
export function shield(text) {
  const kept = [], out = String(text).replace(NO_TOUCH, (m) => { const link = /^(\[)([^\]]*)(\]\([^)]*\))$/.exec(m); if (link) { kept.push('[', link[3]); return `⟦${kept.length - 1}⟧${link[2]}⟦${kept.length}⟧`; } kept.push(m); return `⟦${kept.length}⟧`; });
  return { text: out, count: kept.length, back: (t) => { let seen = 0; const s = String(t).replace(/[⟦\[【]\s*(\d+)\s*[⟧\]】]/g, (m, n) => { const v = kept[Number(n) - 1]; if (v === undefined) return m; seen++; return v; }); return seen >= kept.length ? s : null; }, pieces: () => out.split(/(⟦\d+⟧)/).map((p) => { const n = /^⟦(\d+)⟧$/.exec(p)?.[1]; return n ? { keep: kept[Number(n) - 1] } : { text: p }; }) };
}
/** 太長的一段照句子切，每塊不超過 max 字 */
export function chunks(text, max = 1500) {
  if (text.length <= max) return [text]; const out = []; let cur = ''; for (const s of text.match(/[^。！？.!?\n]+[。！？.!?\n]*\s*|[。！？.!?\n]+/g) || [text]) { if (cur && cur.length + s.length > max) { out.push(cur); cur = ''; } if (s.length > max) { for (let i = 0; i < s.length; i += max) out.push(s.slice(i, i + max)); } else cur += s; } if (cur) out.push(cur); return out;
}
const isWord = (s) => /^[\p{Script=Latin}\p{N}' -]+$/u.test(s), escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const finder = (term) => (isWord(term) ? new RegExp(`(^|[^\\p{L}\\p{N}])(${escape(term)})(?![\\p{L}\\p{N}])`, 'giu') : new RegExp(`()(${escape(term)})`, 'gi'));
/** 這段用得到的固定譯名：方向對、原文裡真的有出現。長的排前面，「起司蛋糕」才不會被「起司」搶走 */
export function termsFor(text, list, to) { return (list || []).filter((t) => t.from?.trim() && t.to?.trim() && (!t.lang || t.lang === to) && finder(t.from.trim()).test(text)).sort((a, b) => b.from.length - a.from.length); }
/** 裝置上的翻譯不懂術語表：先把原文換成譯名再送 */
export function plantTerms(text, terms) { let s = text; for (const t of terms) s = s.replace(finder(t.from.trim()), (_, before) => before + t.to.trim()); return s; }
/** 翻完沒有出現的固定譯名 */
export const missedTerms = (out, terms) => terms.filter((t) => !out.toLowerCase().includes(t.to.trim().toLowerCase()));
/** 「**粗體**」被加了空白的修回來 */
export const fixMarks = (s) => s.replace(/\*\*[ \t]+([^*\n]+?)[ \t]*\*\*|\*\*([^*\n]+?)[ \t]+\*\*/g, (_, a, b) => `**${a ?? b}**`);

// ── 一次送很多段給模型 ──
/** 照順序把還沒翻的段落裝成一批一批：一批最多 count 段、size 個字 */
export function batches(items, { size = 2400, count = 30 } = {}) { const out = []; let cur = [], n = 0; for (const it of items) { if (cur.length && (cur.length >= count || n + it.text.length > size)) { out.push(cur); cur = []; n = 0; } cur.push(it); n += it.text.length; } if (cur.length) out.push(cur); return out; }
/** 模型回的 JSON → Map(編號 → 譯文)。形狀不對、空的、編號不認得的都丟掉 */
export function readBatch(reply, asked) { const list = Array.isArray(reply) ? reply : Array.isArray(reply?.items) ? reply.items : reply && typeof reply === 'object' ? Object.entries(reply).map(([i, t]) => ({ i, t })) : [], ids = new Set(asked.map((a) => a.i)), out = new Map(); for (const x of list) { const i = Number(x?.i), t = typeof x?.t === 'string' ? x.t.trim() : ''; if (ids.has(i) && t) out.set(i, t); } return out; }

// ── 一句話裡想翻什麼 ──
const THESE = '(?:(?:這|那)?(?:一|兩|二|三|四|五|幾|\\d+)?(?:個|句|段|行)?(?:字|詞|話|單字|句子|文字)?)?';
const NAMES = '繁體中文|簡體中文|简体中文|中文|國語|英文|英語|日文|日語|韓文|韓語|法文|法語|德文|德語|西班牙文|西語|義大利文|葡萄牙文|越南文|泰文|印尼文|馬來文|菲律賓文|俄文|阿拉伯文|荷蘭文|土耳其文|波蘭文|烏克蘭文|印地文', strip = (s) => s.trim().replace(/^[「『"“'：:]+|[」』"”'，,。]+$/g, '').trim();
/** 「把 good morning 翻成日文」「起司的英文怎麼說」「翻譯 cheese」→ { text, to } */
// 只說了「幫我翻成日文」「把這段翻成日文」，沒有給要翻的字
const NOTHING = /^(?:請|幫我|麻煩|你|可以|能不能|給我|把|將|[這那](?:一)?(?:段|句|則|篇|個|些|張)?(?:話|字|文字|內容|筆記|文章|訊息)?|它|他|內文|全文|選取的?(?:文字|內容)?)*$/;
export function readAsk(input, langId) {
  const s = String(input).trim(); let m; if (s.length > 4000) return null;
  // 「翻譯「字幕」這兩個字成日文」：引號裡的就是要翻的，外面說的是「這兩個字」
  if ((m = new RegExp(`^(?:請|幫我|麻煩)*(?:把|將)?(?:翻譯|翻)(?:一下)?\\s*[「『"“]([^」』"”]{1,200})[」』"”]\\s*${THESE}\\s*(?:(?:翻譯|翻)?(?:成|為|到)\\s*)?(${NAMES})$`).exec(s)) || (m = new RegExp(`^(?:請|幫我|麻煩)*(?:把|將)\\s*[「『"“]([^」』"”]{1,200})[」』"”]\\s*${THESE}\\s*(?:翻譯|翻)(?:成|為|到)\\s*(${NAMES})`).exec(s))) return { text: m[1].trim(), to: langId(m[2]), sure: .98 };
  if ((m = new RegExp(`^(?:請|幫我|麻煩|把|將|[這那]一?[段句])*(?:翻譯|翻)(?:成|為)\\s*(${NAMES})\\s*[：:，,\\s]\\s*([\\s\\S]+)$`).exec(s))) return { text: strip(m[2]), to: langId(m[1]), sure: .98 };
  if ((m = new RegExp(`^(?:請|幫我|麻煩)*(?:把|將)?\\s*([\\s\\S]*?)\\s*(?:翻譯|翻)(?:成|為|到)\\s*(${NAMES})`).exec(s))) return NOTHING.test(m[1].trim()) ? { text: '', to: langId(m[2]), sure: .9 } : { text: strip(m[1]), to: langId(m[2]), sure: .98 };
  if ((m = new RegExp(`^([\\s\\S]{1,80}?)\\s*的?\\s*(${NAMES})\\s*(?:怎麼說|怎麼講|怎麼寫|怎麼唸|怎麼念|是什麼|叫什麼)[?？]?$`).exec(s))) return { text: strip(m[1]), to: langId(m[2]), sure: .95 };
  if ((m = new RegExp(`^(${NAMES})的?\\s*([\\s\\S]{1,60}?)\\s*(?:怎麼說|怎麼講|怎麼寫)[?？]?$`).exec(s))) return { text: strip(m[2]), to: langId(m[1]), sure: .93 };
  if ((m = new RegExp(`^([\\s\\S]{1,60}?)\\s*(?:怎麼說|怎麼講|怎麼寫)\\s*(?:成)?(${NAMES})[?？]?$`).exec(s))) return { text: strip(m[1]), to: langId(m[2]), sure: .93 };
  if ((m = new RegExp(`^(?:用)?(${NAMES})(?:要|該)?(?:怎麼說|怎麼講|怎麼寫|說|講)\\s*([\\s\\S]{1,60}?)[?？]?$`).exec(s))) return { text: strip(m[2]), to: langId(m[1]), sure: .92 };
  if ((m = new RegExp(`^([\\s\\S]{1,60}?)\\s+(${NAMES})$`).exec(s))) return { text: strip(m[1]), to: langId(m[2]), sure: .8 };
  if ((m = /^(?:請|幫我|麻煩)*(?:翻譯|translate)(?:一下)?(?:這段|這句)?\s*[：:\s]\s*([\s\S]+)$/i.exec(s))) return { text: strip(m[1]), to: null, sure: .93 };
  return null;
}
