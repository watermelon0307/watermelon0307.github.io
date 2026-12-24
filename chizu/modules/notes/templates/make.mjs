// 用一句話生一份模板。有模型就請模型寫，沒有就從內建的找最接近的一份，並且照實說。
import { complete, aiReady } from '../../../ai/agent.mjs';
import { wrapData } from '../../../ai/context.mjs';
import { mdToBlocks } from '../../../fmt/md.mjs';
import { TEMPLATES } from './list.mjs';
import { addTemplate } from './own.mjs';

const RULES = `你在設計一份可以重複使用的筆記模板。用繁體中文（台灣用語），輸出 Markdown。
第一行是「# 」開頭的筆記標題，可以用變數。接著 3 到 6 個「## 」小節，每節放具體的欄位、表格、勾選或問題，讓人一看就知道要寫什麼；不要放範例內容、不要解釋怎麼用。
會變的地方寫成變數：{{date}} 是日期；其他用中文取名，例如 {{主題}}、{{客戶}}，最多四個。勾選寫「- [ ] 」。只輸出 Markdown 本身。`;
const grams = (s) => { const t = String(s).toLowerCase().replace(/[\s，。、「」]/g, ''); return new Set([...t].map((c, i) => t.slice(i, i + 2)).filter((x) => x.length === 2)); };
/** 和這句話最接近的內建模板 */
export function nearest(text, n = 1) {
  const q = grams(text); if (!q.size) return [];
  return TEMPLATES.map((t) => { let hit = 0; for (const g of grams(t.title)) if (q.has(g)) hit += 3; hit += Math.max(0, ...t.also.map((a) => [...grams(a)].filter((g) => q.has(g)).length * 2)); for (const g of grams(t.desc)) if (q.has(g)) hit += 1; return { t, hit }; }).filter((x) => x.hit > 1).sort((a, b) => b.hit - a.hit).slice(0, n).map((x) => x.t);
}
export async function generateTemplate(topic, { signal } = {}) {
  const want = String(topic || '').trim(); if (!want) throw new Error('說一下想要什麼樣的模板。');
  if (aiReady('write')) {
    const md = await complete({ use: 'write', system: RULES, prompt: '想要的模板：' + wrapData('使用者的說明', want.slice(0, 600)), signal }), r = mdToBlocks(md.replace(/^```\w*\n|\n```$/g, ''));
    if (r.blocks.length < 3) throw new Error('這次生出來的內容太少，換個說法再試一次。');
    const t = addTemplate({ title: want.slice(0, 40), name: r.title, desc: '用一句話生出來的', blocks: r.blocks }, '產生模板');
    return { id: t.id, title: t.title, own: true, message: `生好了「${t.title}」，在我的模板裡，可以再改。` };
  }
  const [t] = nearest(want); if (!t) throw new Error('還沒有接上模型，內建的模板裡也沒有接近的。到「智能體 → 模型」接上之後就能生。');
  return { id: t.id, title: t.title, own: false, message: `還沒有接上模型，先找了內建最接近的一份「${t.title}」。` };
}
