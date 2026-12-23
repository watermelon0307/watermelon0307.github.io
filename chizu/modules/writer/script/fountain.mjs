// Fountain（純文字的劇本格式，其他編劇軟體也看得懂）。中文沒有大小寫，所以角色用 @、場景用 . 開頭標明。
//   toFountain({ title, author, parts:[{ title, blocks }] }) → 文字　fromFountain(文字) → { title, author, draft, style, parts:[{ title, blocks }] }
import { lineOf } from './format.mjs';

const under = (s) => String(s || '').replace(/\[([^\]]*)\]\{u\}/g, '_$1_').trim(), over = (s) => String(s || '').replace(/(^|[\s，。])_([^_\n]+)_/g, '$1[$2]{u}').trim();
const MUST = /^(?:[.@!>#=~]|\[\[|\/\*|INT|EXT|EST|I\/E)|TO:$/i;
function writeLine(b, prev) {
  const t = under(b.content), gap = prev && !['s-char', 's-paren'].includes(prev) ? '\n' : '';
  switch (b.type) {
    case 's-scene': return `${gap}${/^(?:INT|EXT|EST|I\/E)[. /]/i.test(t) ? '' : '.'}${t || '場景'}\n`;
    case 's-char': return t ? `${gap}${/^[A-Z][A-Z0-9 .'()-]*$/.test(t) ? '' : '@'}${t}\n` : '';
    case 's-paren': return t ? `(${t.replace(/^[（(]|[）)]$/g, '')})\n` : '';
    case 's-line': return t ? t + '\n' : '';
    case 's-trans': return t ? `${gap}> ${t}\n` : '';
    case 's-page': return `${gap}## 頁${t ? ' ' + t : ''}\n`;
    case 's-panel': return `${gap}### 格${t ? ' ' + t : ''}\n`;
    case 's-cue': return t ? `${gap}!【音效】${t}\n` : ''; case 's-music': return t ? `${gap}!【音樂】${t}\n` : ''; case 's-sfx': return t ? `${gap}!【狀聲詞】${t}\n` : ''; case 's-cap': return t ? `${gap}!【旁白】${t}\n` : '';
    default: return t ? `${gap}${MUST.test(t) ? '!' : ''}${t}\n` : '';
  }
}
export function toFountain({ title, author, parts }) {
  let s = [`Title: ${title || '未命名'}`, author && `Author: ${author}`].filter(Boolean).join('\n') + '\n', prev = 's-action';
  for (const p of parts) { if (p.title && parts.length > 1) { s += `\n# ${p.title}\n`; prev = 's-action'; } for (const b of p.blocks || []) { const line = writeLine(b, prev); if (line) { s += line; prev = b.type; } } }
  return s.replace(/\n{3,}/g, '\n\n');
}
const TAGS = { 音效: 's-cue', 音樂: 's-music', 狀聲詞: 's-sfx', 旁白: 's-cap' }, KEY = /^(title|credit|authors?|source|notes|draft date|date|contact|copyright)\s*:\s*(.*)$/i;
export const looksFountain = (t) => /^title\s*:/im.test(String(t).slice(0, 400)) && /^(?:@|\.(?!\.)|INT|EXT)/m.test(t) || (String(t).match(/^(?:INT|EXT|INT\.?\/EXT)[. ]/gm) || []).length > 1 || (String(t).match(/^@\S/gm) || []).length > 2;
export function fromFountain(input) {
  let t = String(input || '').replace(/^\ufeff/, '').replace(/\r\n?/g, '\n').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\[\[[\s\S]*?\]\]/g, ''); const meta = {};
  if (KEY.test(t.split('\n')[0] || '')) {
    const end = t.search(/\n\s*\n/), head = end < 0 ? t : t.slice(0, end); let key = '';
    for (const l of head.split('\n')) { const m = KEY.exec(l); if (m) { key = m[1].toLowerCase().replace('authors', 'author'); meta[key] = m[2].trim(); } else if (key && l.trim()) meta[key] = [meta[key], l.trim()].filter(Boolean).join(' '); }
    t = end < 0 ? '' : t.slice(end);
  }
  const lines = t.split('\n'), parts = [{ title: '', blocks: [] }]; let style = 'film', talking = false; const put = (type, text) => parts[parts.length - 1].blocks.push(lineOf(type, over(text)));
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i].trim(), above = !(lines[i - 1] || '').trim(), below = (lines[i + 1] || '').trim(); let m;
    if (!l) { talking = false; continue; }
    if (talking) { if (/^[（(].*[）)]$/.test(l)) put('s-paren', l.slice(1, -1)); else { const list = parts[parts.length - 1].blocks, last = list[list.length - 1]; if (last.type === 's-line') last.content += '\n' + over(l); else put('s-line', l); } continue; }
    if ((m = /^(#{1,6})\s*(.*)$/.exec(l))) { if (/^[頁頁]/.test(m[2])) { style = 'comic'; put('s-page', m[2].slice(1)); } else if (/^格/.test(m[2])) put('s-panel', m[2].slice(1)); else if (m[1].length === 1) { if (parts[parts.length - 1].blocks.length || parts[parts.length - 1].title) parts.push({ title: m[2], blocks: [] }); else parts[0].title = m[2]; } else put('s-action', m[2]); continue; }
    if (/^={3,}$/.test(l) || /^=/.test(l)) continue;
    if ((m = /^!\s*【(音效|音樂|狀聲詞|旁白)】(.*)$/.exec(l))) { if (style === 'film' && /音效|音樂/.test(m[1])) style = 'radio'; put(TAGS[m[1]], m[2]); continue; }
    if (l[0] === '!') { put('s-action', l.slice(1)); continue; }
    if (/^\.(?!\.)/.test(l) || (above && (/^(?:INT|EXT|EST|INT\.?\/EXT|I\/E)[. ]/i.test(l) || /^(?:內外景|內景|外景|第[0-9零一二三四五六七八九十百]+場)[\s.．、]/.test(l)))) { put('s-scene', l.replace(/^\./, '').replace(/\s*#[^#]+#$/, '')); continue; }
    if (/^>.*<$/.test(l)) { put('s-action', l.slice(1, -1)); continue; }
    if (l[0] === '>' || (above && !below && /^[A-Z ]+TO:$/.test(l))) { put('s-trans', l.replace(/^>\s*/, '')); continue; }
    if (below && (l[0] === '@' || (above && /^[A-Z][A-Z0-9 .'-]*(?:\([^)]*\))?\s*\^?$/.test(l)))) { put('s-char', l.replace(/^@/, '').replace(/\s*\^$/, '')); talking = true; continue; }
    put('s-action', l.replace(/^~\s*/, ''));
  }
  return { title: meta.title?.replace(/[_*]/g, '') || '', author: meta.author || '', style, parts: parts.filter((p) => p.blocks.length || p.title) };
}
