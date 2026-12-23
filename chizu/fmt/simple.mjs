// 只有芝芝看得懂的區塊（圖表、投票、計時器…）→ 一般的段落、清單、表格，給 HTML、Word 匯出用。
import { newBlock } from './blocks.mjs';
import { mdToBlocks } from './md-read.mjs';

export const clock = (s) => { s = Math.max(0, Math.round(+s || 0)); const h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
export const hostOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };
export const plainInline = (s) => String(s ?? '').replace(/[\\`*_[\]<>#$~=^|]/g, '\\$&');
const text = (content, fields) => newBlock('paragraph', { content, ...fields });

export function plainBlocks(b, { nameOf } = {}) {
  switch (b.type) {
    case 'chart': return chart(b);
    case 'mindmap': return String(b.content || '').split('\n').filter((l) => l.trim()).map((l) => newBlock('bullet', { content: plainInline(l.trim().replace(/^[-*+]\s+/, '')), indent: Math.min(6, Math.floor(/^[\t ]*/.exec(l)[0].replace(/\t/g, '  ').length / 2)) }));
    case 'calc': case 'diagram': return b.content ? [newBlock('code', { lang: b.type === 'diagram' ? 'mermaid' : '', content: b.content })] : [];
    case 'poll': return [text(`**${plainInline(b.question || '投票')}**`), ...(b.options || []).map((o) => newBlock('bullet', { content: `${plainInline(o.text)}（${+o.votes || 0} 票）` }))];
    case 'button': return b.label ? [text(`［${plainInline(b.label)}］`)] : [];
    case 'timer': return [text(`計時器：${clock(b.seconds)}`)];
    case 'ai': return b.result ? mdToBlocks(b.result, { keepTitle: true }).blocks : [];
    case 'form': return [text('（表單，請在芝芝裡填寫）')];
    case 'dataview': return [text('（資料檢視，請在芝芝裡查看）')];
    case 'ink': return b.strokes?.length ? [text('（手寫內容）')] : [];
    case 'model3d': return [text('（3D 模型）')];
    case 'ref': case 'synced': return [text(plainInline(b.target || nameOf?.(b.to) || '（引用的內容）'))];
    case 'raw': return /^\s*(?:%%[\s\S]*%%|\[[^\]]+\]:\s*\S+.*)\s*$/.test(b.content) || !b.content.trim() ? [] : [newBlock('code', { content: b.content })];      // Obsidian 註解、連結定義：本來就不顯示
    default: return b.content ? [text(plainInline(b.content))] : [];
  }
}
function chart(b) {
  const rows = Array.isArray(b.data) ? b.data.filter((r) => r && typeof r === 'object') : [];
  if (!rows.length) return [text('（圖表）')];
  const keys = [...new Set(rows.flatMap(Object.keys))].slice(0, 12), cell = (v) => plainInline(v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : v);
  return [newBlock('table', { rows: [keys.map(cell), ...rows.slice(0, 200).map((r) => keys.map((k) => cell(r[k])))], header: true, align: keys.map((k) => (rows.every((r) => r[k] == null || typeof r[k] === 'number') ? 'right' : null)) })];
}
