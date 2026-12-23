// 參考資料：來源的欄位、文中引用與書目的寫法（APA、MLA、Chicago 作者－年份），以及 BibTeX、RIS 匯入。
// 一筆來源：{ id, type, authors:['王小明', 'Smith, John'], year, title, source, vol, issue, pages, url, doi, visited }。輸出用 Markdown，*斜體* 是書名與期刊名。
import { shortId } from '../../core/id.mjs';

export const REF_TYPES = [
  { id: 'book', name: '書', icon: 'book', source: '出版社' }, { id: 'paper', name: '期刊論文', icon: 'file-text', source: '期刊名稱' }, { id: 'web', name: '網頁', icon: 'globe', source: '網站名稱' },
  { id: 'news', name: '報導', icon: 'newspaper', source: '媒體名稱' }, { id: 'thesis', name: '學位論文', icon: 'graduation-cap', source: '學校與系所' }, { id: 'report', name: '報告', icon: 'clipboard-list', source: '發表單位' }
];
export const CITE_STYLES = [{ id: 'apa', name: 'APA', sub: '（王小明，2021）' }, { id: 'mla', name: 'MLA', sub: '（王小明 25）' }, { id: 'chicago', name: 'Chicago', sub: '（王小明 2021）' }];
const isHan = (s) => /[\u3400-\u9fff]/.test(s || ''), dot = (s) => (/[.。?？!！]$/.test(s) ? s : s + '.');
// 'John Smith'、'Smith, John' → { last, first }
function person(a) { const s = String(a || '').trim(); if (isHan(s)) return { last: s, first: '' }; if (s.includes(',')) { const [last, first = ''] = s.split(/,\s*/); return { last, first }; } const w = s.split(/\s+/); return w.length > 1 ? { last: w.pop(), first: w.join(' ') } : { last: s, first: '' }; }
const initials = (f) => f.split(/[\s.-]+/).filter(Boolean).map((x) => x[0].toUpperCase() + '.').join(' ');
export const readAuthors = (text) => String(text || '').split(/\s*[;；、\n]\s*|\s+and\s+/i).map((x) => x.trim()).filter(Boolean);

const han = (r) => isHan(r.authors?.[0] || r.title);
/** 文中引用：（王小明，2021）、(Smith & Lee, 2021)。page 是「第幾頁」 */
export function citeLabel(r, style = 'apa', page = '') {
  const cn = han(r), list = (r.authors || []).map((a) => person(a).last), year = r.year || (cn ? '無日期' : 'n.d.');
  const who = !list.length ? (cn ? `〈${r.title}〉` : `"${r.title}"`) : list.length > 2 ? list[0] + (cn ? '等' : ' et al.') : list.join(cn ? '、' : style === 'apa' ? ' & ' : ' and ');
  if (style === 'mla') return cn ? `（${who}${page ? ' ' + page : ''}）` : `(${who}${page ? ' ' + page : ''})`;
  const sep = style === 'apa' ? (cn ? '，' : ', ') : ' ', at = page ? (cn ? `，頁 ${page}` : `, ${style === 'apa' ? 'p. ' : ''}${page}`) : '';
  return cn ? `（${who}${sep}${year}${at}）` : `(${who}${sep}${year}${at})`;
}
const namesEn = (list, style) => {
  const p = list.map(person);
  if (style === 'apa') { const s = p.map((x) => (x.first ? `${x.last}, ${initials(x.first)}` : x.last)); return s.length > 1 ? `${s.slice(0, -1).join(', ')}, & ${s[s.length - 1]}` : s[0]; }
  if (style === 'mla' && p.length > 2) return `${p[0].last}, ${p[0].first}, et al`;
  return p.map((x, i) => (i || !x.first ? [x.first, x.last].filter(Boolean).join(' ') : `${x.last}, ${x.first}`)).join(p.length > 2 ? ', ' : ', and ');
};
const link = (r) => (r.doi ? 'https://doi.org/' + String(r.doi).replace(/^https?:\/\/(?:dx\.)?doi\.org\//, '') : r.url || '');
export function formatRef(r, style = 'apa') { const out = (han(r) ? refHan : refEn)(r, style); return out.replace(/\s+/g, ' ').replace(/([。，])\s+/g, '$1').trim(); }
function refHan(r, style) {
  const who = (r.authors || []).join('、'), year = r.year || '無日期', vol = [r.vol && `*${r.vol}*`, r.issue && `（${r.issue}）`].filter(Boolean).join(''), at = r.pages ? `，${r.pages}` : '', url = link(r), seen = r.visited ? `（${r.visited} 瀏覽）` : '', src = r.source || '';
  const whole = r.type === 'book' || r.type === 'report' || r.type === 'thesis', name = whole ? `《${r.title}》` : `〈${r.title}〉`;
  if (style === 'apa') { const head = who ? `${who}（${year}）。` : '', t = whole ? `*${r.title}*` : r.title, tail = who ? '' : `（${year}）`; return `${head}${t}${r.type === 'thesis' ? `〔學位論文，${src}〕` : ''}${tail}。${whole ? (r.type === 'thesis' ? '' : src && src + '。') : src ? `*${src}*${vol ? '，' + vol : ''}${at}。` : ''}${url}`; }
  if (style === 'mla') return `${who ? who + '。' : ''}${name}。${src && (whole ? src : `《${src}》`)}${r.vol ? `，第 ${r.vol} 卷` : ''}${r.issue ? `第 ${r.issue} 期` : ''}${src ? '，' : ''}${year}${r.pages ? `，頁 ${r.pages}` : ''}。${url}${seen}`;
  return `${who ? who + '。' : ''}${year}。${name}。${src && (whole ? src : `《${src}》`)}${r.vol ? ` ${r.vol}` : ''}${r.issue ? `（${r.issue}）` : ''}${r.pages ? `：${r.pages}` : ''}${src ? '。' : ''}${url}${seen}`;
}
function refEn(r, style) {
  const who = r.authors?.length ? namesEn(r.authors, style) : '', year = r.year || 'n.d.', whole = r.type === 'book' || r.type === 'report' || r.type === 'thesis', url = link(r), src = r.source || '';
  if (style === 'apa') { const t = whole ? `*${r.title}*` : r.title, kind = r.type === 'thesis' ? ` [Thesis, ${src}]` : ''; return `${who ? `${dot(who)} (${year}). ${dot(t + kind)}` : `${t}${kind}. (${year}).`} ${whole ? (r.type === 'thesis' || !src ? '' : dot(src)) : src ? dot(`*${src}*${r.vol ? `, *${r.vol}*` : ''}${r.issue ? `(${r.issue})` : ''}${r.pages ? `, ${r.pages}` : ''}`) : ''} ${url}`; }
  const t = whole ? `*${r.title}*.` : `"${r.title}."`;
  if (style === 'mla') return `${who ? dot(who) + ' ' : ''}${t} ${src ? (whole ? src : `*${src}*`) + ', ' : ''}${r.vol ? `vol. ${r.vol}, ` : ''}${r.issue ? `no. ${r.issue}, ` : ''}${year}${r.pages ? `, pp. ${r.pages}` : ''}${url ? `, ${url}` : ''}.`;
  return `${who ? dot(who) + ' ' : ''}${year}. ${t} ${src ? (whole ? src : `*${src}*`) : ''}${r.vol ? ` ${r.vol}` : ''}${r.issue ? ` (${r.issue})` : ''}${r.pages ? `: ${r.pages}` : ''}${src ? '.' : ''} ${url}`;
}
/** 書目：中文在前（依字元順序），外文在後照字母 */
export const sortRefs = (refs) => [...refs].sort((a, b) => han(b) - han(a) || String(person(a.authors?.[0] || a.title).last).localeCompare(person(b.authors?.[0] || b.title).last, han(a) ? 'zh-Hant' : 'en') || String(a.year || '').localeCompare(String(b.year || '')));
export const refTitle = (style, cn = true) => (cn ? (style === 'mla' ? '引用書目' : '參考文獻') : style === 'mla' ? 'Works Cited' : 'References');

// ── 文章裡的引用是一個連結 [（王小明，2021）](cite:來源id)，換格式的時候整篇一起換 ──
const CITE = /\[([^\]]*)\]\(cite:([\w-]+)(?:#([^)]*))?\)/g;
export const citeText = (r, style, page = '') => `[${citeLabel(r, style, page)}](cite:${r.id}${page ? '#' + encodeURIComponent(page) : ''})`;
export const citedIds = (blocks) => [...new Set((blocks || []).flatMap((b) => [...String(b.content || '').matchAll(CITE)].map((m) => m[2])))];
export function restyle(blocks, refs, style) {
  const by = new Map(refs.map((r) => [r.id, r])); let hit = 0;
  const out = (blocks || []).map((b) => { if (!b.content?.includes('](cite:')) return b; const content = b.content.replace(CITE, (m, _t, id, page) => (by.has(id) ? citeText(by.get(id), style, page ? decodeURIComponent(page) : '') : m)); if (content === b.content) return b; hit++; return { ...b, content }; });
  return hit ? out : blocks;
}
/** 匯出之前：引用變成一般文字 */
export const plainCites = (text) => String(text || '').replace(CITE, '$1');

// ── 匯入 ──
const BIB = { article: 'paper', inproceedings: 'paper', book: 'book', incollection: 'book', phdthesis: 'thesis', mastersthesis: 'thesis', techreport: 'report', online: 'web', misc: 'web' };
const RIS = { JOUR: 'paper', JFULL: 'paper', CONF: 'paper', BOOK: 'book', CHAP: 'book', THES: 'thesis', RPRT: 'report', ELEC: 'web', WEB: 'web', NEWS: 'news', MGZN: 'news' };
const clean = (s) => String(s || '').replace(/[{}]/g, '').replace(/\\&/g, '&').replace(/--/g, '–').replace(/\s+/g, ' ').trim();
function readBib(text) {
  const out = [];
  for (const m of text.matchAll(/@(\w+)\s*\{\s*[^,]*,/g)) {
    if (/^(?:comment|string|preamble)$/i.test(m[1])) continue;
    const f = {}; let i = m.index + m[0].length, depth = 1;
    while (i < text.length && depth > 0) {
      const k = /^[\s,]*([\w-]+)\s*=\s*/.exec(text.slice(i, i + 200)); if (!k) { if (text[i] === '}') depth--; i++; continue; }
      i += k[0].length; let v = '', d = 0; const q = text[i] === '"';
      for (let first = true; i < text.length; i++) { const c = text[i]; if (q && first) { first = false; continue; } if (q && c === '"' && !d) { i++; break; } if (c === '{') d++; else if (c === '}') { if (!d) break; d--; if (!d && !q) { v += c; i++; break; } } else if (!q && !d && c === ',') break; v += c; first = false; }
      f[k[1].toLowerCase()] = clean(v);
    }
    if (f.title) out.push({ type: BIB[m[1].toLowerCase()] || 'web', title: f.title, authors: (f.author || '').split(/\s+and\s+/).filter(Boolean), year: (f.year || f.date || '').slice(0, 4), source: f.journal || f.booktitle || f.publisher || f.school || f.institution || f.howpublished || '', vol: f.volume || '', issue: f.number || '', pages: f.pages || '', doi: f.doi || '', url: f.url || '' });
  }
  return out;
}
function readRis(text) {
  return text.split(/^ER\s{2}-.*$/m).map((rec) => {
    const f = {}; for (const m of rec.matchAll(/^([A-Z][A-Z0-9])\s{2}-\s?(.*)$/gm)) (f[m[1]] ||= []).push(m[2].trim());
    const one = (...k) => k.map((x) => f[x]?.[0]).find(Boolean) || ''; if (!one('TI', 'T1')) return null;
    return { type: RIS[one('TY')] || 'web', title: one('TI', 'T1'), authors: f.AU || f.A1 || [], year: one('PY', 'Y1', 'DA').slice(0, 4), source: one('JO', 'JF', 'T2', 'PB'), vol: one('VL'), issue: one('IS'), pages: [one('SP'), one('EP')].filter(Boolean).join('–'), doi: one('DO'), url: one('UR') };
  }).filter(Boolean);
}
export const readRefs = (text) => { const t = String(text || ''); return (/^TY\s{2}-/m.test(t) ? readRis(t) : readBib(t)).map((r) => ({ id: shortId(8), ...r })); };

/** 研究室的一份來源 → 這裡的一筆。from 記著是哪一份，同一份不會加兩次 */
const AS = { article: 'paper', conf: 'paper', preprint: 'paper', book: 'book', chapter: 'book', thesis: 'thesis', report: 'report', news: 'news' };
export function fromSource(s) {
  const name = (a) => a.literal || (isHan((a.family || '') + (a.given || '')) ? `${a.family || ''}${a.given || ''}` : [a.family, a.given].filter(Boolean).join(', ')), type = AS[s.type] || 'web', where = s.type === 'chapter' ? [s.container, s.publisher] : type === 'book' || type === 'thesis' ? [s.publisher || s.container] : [s.container || s.publisher];
  return { id: shortId(8), from: s.id, type, title: s.title, authors: (s.authors?.length ? s.authors : s.editors || []).map(name).filter(Boolean), year: String(s.date || '').slice(0, 4), source: where.filter(Boolean).join('，'), vol: s.volume || '', issue: s.issue || '', pages: s.pages || '', url: s.url || '', doi: s.doi || '', visited: s.accessed || '' };
}
