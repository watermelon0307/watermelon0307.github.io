// 自動排版：把零碎的文字變成有標題、清單的文章。只加結構，不改字。離線規則；有接模型時再請芝芝整理（zhi.mjs）。
import { newBlockId, inlineText } from '../../fmt/blocks.mjs';

const CN = '[一二三四五六七八九十]{1,3}', BUL = /^\s*[-*•‧·●○■□▪◆◇※▶►✓–]\s*(?=\S)/, END = /[。！？!?；;，,：:…」』）)]$/;
const RULES = [
  [new RegExp(`^\\s*(?:第${CN}[章節部]|${CN}[、．.])\\s*`), 1], [new RegExp(`^\\s*[（(]${CN}[）)]\\s*`), 2], [/^\s*\d{1,2}\.\d{1,2}\.\d{1,2}[.、\s]+/, 3], [/^\s*\d{1,2}\.\d{1,2}[.、\s]+/, 2]
];
const NUM = /^\s*(?:\d{1,2}[.、)）]|[（(]\d{1,2}[）)])\s*(?=\S)/, KNOWN = /^(?:摘要|前言|緒論|引言|背景|動機|目的|研究目的|研究方法|方法|文獻探討|文獻回顧|結果|研究結果|分析|討論|結論|建議|結語|參考資料|參考文獻|附錄|謝辭|總結|問題|現況|規劃|時程|預算|風險)$/;
const base = (b, patch) => { const { level: _l, checked: _c, ...rest } = b; return { ...rest, ...patch }; };
const short = (t) => [...t].length <= 24 && !END.test(t);
/** blocks → blocks。已經是標題、清單、表格的不動 */
export function autoLayout(blocks) {
  const src = (blocks || []).flatMap((b) => (b.type === 'paragraph' && b.content?.includes('\n') ? b.content.split('\n').map((content, i) => ({ ...b, id: i ? newBlockId() : b.id, content })) : [b])), out = [];
  const plain = (b) => (b && b.type === 'paragraph' ? inlineText(b.content || '').trim() : null), numbered = src.filter((b) => NUM.test(plain(b) || '')).length;
  src.forEach((b, i) => {
    const t = plain(b); if (t === null) return out.push(b); if (!t) { if (out.length && out[out.length - 1].type === 'paragraph' && !out[out.length - 1].content.trim()) return undefined; if (!out.length || i === src.length - 1) return undefined; return undefined; }
    const raw = b.content.replace(/^[\s\u3000]+/, ''), next = src.slice(i + 1).map(plain).find((x) => x), rule = RULES.find(([re]) => re.test(raw));
    if (rule && [...t].length <= 40 && !/[。；]$/.test(t)) return out.push(base(b, { type: 'heading', level: rule[1], content: raw, indent: 0 }));
    if (KNOWN.test(t)) return out.push(base(b, { type: 'heading', level: 1, content: raw, indent: 0 }));
    if (BUL.test(raw)) return out.push(base(b, { type: 'bullet', content: raw.replace(BUL, '') }));
    if (numbered > 1 && NUM.test(raw)) return out.push(base(b, { type: 'numbered', content: raw.replace(NUM, '') }));
    if (/^(?:注意|提醒|重點|備註)[：:]/.test(t)) return out.push(base(b, { type: 'callout', tone: /^注意/.test(t) ? 'warn' : 'tip', content: raw }));
    // 短短一行、沒有句尾標點、後面跟著一整段的，多半是小標
    if (short(t) && next && [...next].length > 30 && !/[：:]/.test(t) && !/^[「『]/.test(t)) return out.push(base(b, { type: 'heading', level: 2, content: raw, indent: 0 }));
    return out.push(raw === b.content ? b : { ...b, content: raw });
  });
  return tame(out);
}
// 沒有第一層的時候把第二層往上提，層級才不會跳
function tame(list) { const used = [...new Set(list.filter((b) => b.type === 'heading').map((b) => b.level || 1))].sort(); return list.map((b) => (b.type === 'heading' && used.indexOf(b.level || 1) + 1 !== (b.level || 1) ? { ...b, level: used.indexOf(b.level || 1) + 1 } : b)); }
