// Markdown 沒有對應寫法的區塊（圖表、投票、按鈕…）：整個區塊寫在一行註解裡，底下附一段給別的軟體看的替代文字。
//   <!-- chizu {"type":"poll",…} -->
//   午餐吃什麼
//   - 便當（3 票）
// 讀回來時以註解為準；替代文字被別人改過就以改過的為準（md-read 用 typedFallback 比對）。
import { newBlock } from './blocks.mjs';
import { linkTarget } from './inline-write.mjs';

const plain = (s) => String(s ?? '').replace(/\s*\n\s*/g, ' ').trim();
const esc = (s) => plain(s).replace(/[\\`*_[\]<>|#~=$]/g, '\\$&');
const src = (x) => (x.blobId ? 'chizu:blob/' + x.blobId : x.url || '');
const link = (text, x) => (src(x) ? `[${esc(text)}]${linkTarget(src(x))}` : esc(text));
const CHART = { bar: '長條圖', line: '折線圖', area: '面積圖', donut: '圓環圖', pie: '圓餅圖', heatmap: '熱力圖' };

// 替代文字：不能有空行（空行就是結束），沒東西可寫就回 ''
export function typedFallback(b) {
  switch (b.type) {
    case 'gallery': return (b.items || []).filter(src).map((x) => `![${esc(x.caption)}]${linkTarget(src(x))}`).join('\n');
    case 'image': return src(b) ? `![${esc(b.caption)}]${linkTarget(src(b))}` : '（圖片）';
    case 'audio': return link(b.title || '錄音', b);
    case 'video': return link(b.title || '影片', b);
    case 'file': return link(b.name || '附件', b);
    case 'model3d': return link('3D 模型', b);
    case 'embed': return b.url ? `<${b.url.replace(/[\s<>]/g, encodeURIComponent)}>` : '（嵌入內容）';
    case 'ref': case 'synced': return b.target ? `[[${b.target}${b.heading ? '#' + b.heading : ''}]]` : '（引用的內容）';
    case 'chart': return chartText(b);
    case 'dataview': return '（資料檢視）';
    case 'button': return `［${esc(b.label) || '按鈕'}］`;
    case 'poll': return [esc(b.question) || '投票', ...(b.options || []).map((o) => `- ${esc(o.text)}（${Number(o.votes) || 0} 票）`)].join('\n');
    case 'form': return '（表單）';
    case 'timer': return `（計時器：${clock(b.seconds)}）`;
    case 'ai': return quoteText(b.result || b.prompt) || '（AI 區塊）';
    case 'ink': return '（手寫內容）';
    case 'table': return '（表格）';
    default: return b.content ? quoteText(b.content) : '';
  }
}
const clock = (s) => { s = Math.max(0, Math.round(+s || 0)); const m = Math.floor(s / 60); return [m ? m + ' 分' : '', s % 60 || !m ? (s % 60) + ' 秒' : ''].filter(Boolean).join(' '); };
const quoteText = (s) => (String(s ?? '').trim() ? String(s).trim().split('\n').map((l) => ('> ' + l).trimEnd()).join('\n') : '');
function chartText(b) {
  const name = `（${CHART[b.chartType] || '圖表'}）`, rows = Array.isArray(b.data) ? b.data : [];
  const flat = rows.length && rows.length <= 60 && rows.every((r) => r && typeof r === 'object' && !Array.isArray(r) && Object.values(r).every((v) => v === null || typeof v !== 'object'));
  if (!flat) return name;
  const keys = [...new Set(rows.flatMap(Object.keys))].slice(0, 8);
  return [`| ${keys.map(esc).join(' | ')} |`, `|${keys.map(() => ' --- |').join('')}`, ...rows.map((r) => `| ${keys.map((k) => esc(r[k] ?? '')).join(' | ')} |`)].join('\n');
}

// 貼給別人看的字：檔案不在對方手上，說明那裡有什麼就好，不留打不開的連結
export function spokenText(b) {
  const about = (what, name) => `（${what}${plain(name) ? '：' + esc(name) : ''}）`, own = b.blobId || !b.url;
  switch (b.type) {
    case 'gallery': return (b.items || []).map((x) => (x.url && !x.blobId ? `![${esc(x.caption)}]${linkTarget(x.url)}` : about('圖片', x.caption))).join('\n');
    case 'image': return about('圖片', b.caption || b.alt);
    case 'audio': return own ? about('錄音', b.title) : typedFallback(b);
    case 'video': return own ? about('影片', b.title) : typedFallback(b);
    case 'file': return own ? about('附件', b.name) : typedFallback(b);
    case 'model3d': return own ? about('3D 模型', b.title || b.name) : typedFallback(b);
    case 'ref': case 'synced': return b.target ? `「${plain(b.target)}」` : '';
    default: return typedFallback(b);
  }
}

const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
// 只留跟預設值不同的欄位，註解才不會又長又難讀
export function changedFields(b, skip = []) {
  const base = newBlock(b.type), out = {};
  for (const [k, v] of Object.entries(b)) if (k !== 'type' && k !== 'id' && k !== 'indent' && v !== undefined && !skip.includes(k) && !(k in base && same(base[k], v))) out[k] = v;
  return out;
}
// 註解裡不能出現 -->；JSON 用 \u 寫法代替，讀回來一樣
export const commentJson = (v) => JSON.stringify(v).replace(/>/g, '\\u003e').replace(/--/g, '-\\u002d').replace(/[\u2028\u2029]/g, (c) => '\\u' + c.charCodeAt(0).toString(16));
export function typedText(b, extra) {
  const head = `<!-- chizu ${commentJson({ type: b.type, ...extra, ...changedFields(b, ['anchor']) })} -->`, seen = typedFallback(b);
  return seen ? head + '\n' + seen : head;
}
