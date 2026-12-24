// Word 檔排成一頁：標題、粗體、清單、表格、圖片照原本的意思排；邊界、字型、頁首頁尾不管（要看原本的版面就下載）。
// 回傳跟筆記一樣的一塊一塊（os/mini/notes/md.mjs），圖片是檔案裡面的路徑。只讀字和圖，巨集、外部連結都不碰。
import { zipper } from '../notes/hand.mjs';
import { tidy } from '../notes/md.mjs';

const kids = (el, name) => [...(el?.children || [])].filter((x) => x.localName === name), kid = (el, ...path) => path.reduce((e, name) => kids(e, name)[0], el);
const val = (el, name = 'val') => { for (const a of el?.attributes || []) if (a.localName === name) return a.value; return null; };
const yes = (el) => !!el && !/^(0|false|none|off)$/.test(val(el) ?? '1');
const safe = (s) => s.replace(/[\\`*_~|=[\]]/g, '\\$&');
const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp' };
const same = (a, b) => a.b === b.b && a.i === b.i && a.k === b.k && a.m === b.m;
/** 一段一段的字 → 行內記號。記號不跨行、不包住頭尾的空白 */
const mark = (list) => { const runs = []; for (const r of list) { const last = runs.at(-1); if (last && same(last, r)) last.s += r.s; else runs.push({ ...r }); }
  return runs.map((r) => r.s.split('\n').map((l) => { const [, a, t, z] = /^(\s*)([\s\S]*?)(\s*)$/.exec(l); if (!t) return l; let x = safe(t); if (r.b) x = '**' + x + '**'; if (r.i) x = '*' + x + '*'; if (r.k) x = '~~' + x + '~~'; if (r.m) x = '==' + x + '=='; return a + x + z; }).join('\n')).join(''); };

/** 位元組 → { blocks, url(圖片), done() }。讀不懂丟錯，呼叫的人改用只有字的那一份 */
export async function word(u8) {
  const F = await zipper(), z = F.unzipSync(u8, { filter: (f) => /^word\/(?:(?:document|styles|numbering)\.xml|_rels\/document\.xml\.rels|media\/.+)$/.test(f.name) && f.originalSize < 4e7 });
  const xml = (n) => { const b = z['word/' + n]; if (!b) return null; const d = new DOMParser().parseFromString(F.strFromU8(b), 'application/xml'); return d.getElementsByTagName('parsererror').length ? null : d.documentElement; };
  const body = kid(xml('document.xml'), 'body'); if (!body) throw new Error('這份 Word 打不開，可能壞掉了。');
  const styles = new Map(), nums = new Map(), rels = new Map(), urls = new Map();
  for (const s of kids(xml('styles.xml'), 'style')) styles.set(val(s, 'styleId'), { name: (val(kid(s, 'name')) || '').toLowerCase(), up: val(kid(s, 'basedOn')), line: val(kid(s, 'pPr', 'outlineLvl')), num: kid(s, 'pPr', 'numPr') });
  { const root = xml('numbering.xml'), kinds = new Map(kids(root, 'abstractNum').map((a) => [val(a, 'abstractNumId'), kids(a, 'lvl').map((l) => val(kid(l, 'numFmt')) || 'bullet')])); for (const n of kids(root, 'num')) nums.set(val(n, 'numId'), kinds.get(val(kid(n, 'abstractNumId'))) || []); }
  for (const r of kids(xml('_rels/document.xml.rels'), 'Relationship')) if (val(r, 'TargetMode') !== 'External') rels.set(val(r, 'Id'), (val(r, 'Target') || '').replace(/^\/?(word\/)?/, ''));
  const chain = (id) => { const out = []; for (let s = styles.get(id); s && out.length < 12; s = styles.get(s.up)) out.push(s); return out; };
  const level = (pr) => { const c = chain(val(kid(pr, 'pStyle'))), own = val(kid(pr, 'outlineLvl')) ?? c.find((s) => s.line != null)?.line; if (c.some((s) => s.name === 'title')) return 1; const m = c.map((s) => /^heading (\d)/.exec(s.name)).find(Boolean); return m ? Math.min(3, +m[1]) : own != null && +own < 9 ? Math.min(3, +own + 1) : 0; };

  /** 一段 → 字、圖片、文字方塊 */
  const inside = (el, out) => {
    for (const x of el.children) switch (x.localName) {
      case 'r': run(x, out); break;
      case 'hyperlink': case 'ins': case 'moveTo': case 'smartTag': case 'fldSimple': case 'customXml': case 'sdt': case 'sdtContent': case 'dir': case 'bdo': inside(x, out); break;
      case 'AlternateContent': { const c = kid(x, 'Choice') || kid(x, 'Fallback'); if (c) inside(c, out); break; }
    }
    return out;
  };
  const run = (r, out) => {
    const pr = kid(r, 'rPr'); if (yes(kid(pr, 'vanish'))) return; const at = { b: yes(kid(pr, 'b')), i: yes(kid(pr, 'i')), k: yes(kid(pr, 'strike')), m: yes(kid(pr, 'highlight')) }, put = (s) => out.runs.push({ ...at, s });
    const each = (el) => { for (const x of el.children) switch (x.localName) {
      case 't': put(x.textContent); break; case 'tab': put('\u3000'); break; case 'noBreakHyphen': put('-'); break; case 'cr': put('\n'); break; case 'br': if (val(x, 'type') !== 'page') put('\n'); break;
      case 'AlternateContent': { const c = kid(x, 'Choice') || kid(x, 'Fallback'); if (c) each(c); break; }
      case 'drawing': case 'pict': { const all = [...x.getElementsByTagName('*')], box = all.find((y) => y.localName === 'txbxContent'), pic = all.find((y) => y.localName === 'blip' || y.localName === 'imagedata'), path = pic && rels.get(val(pic, 'embed') || val(pic, 'id')), size = all.find((y) => y.localName === 'extent'); if (path && z['word/' + path] && MIME[path.split('.').pop().toLowerCase()]) out.more.push({ t: 'img', id: path, s: '', w: size ? Math.round(+val(size, 'cx') / 9525) : 0 }); if (box) out.more.push(...flow(box)); break; }
    } };
    each(r);
  };
  const para = (p, bare) => {
    const pr = kid(p, 'pPr'), got = inside(p, { runs: [], more: [] }), n = level(pr), np = kid(pr, 'numPr') || chain(val(kid(pr, 'pStyle'))).find((s) => s.num)?.num, id = val(kid(np, 'numId')), d = Math.min(3, +(val(kid(np, 'ilvl')) || 0)), kind = id && id !== '0' ? nums.get(id)?.[d] || 'bullet' : '';
    const s = mark(n ? got.runs.map((r) => ({ ...r, b: false })) : got.runs).replace(/^\n+|\s+$/g, ''); if (bare) return s; const at = !s ? null : n ? { t: 'h', n, s: s.replace(/\n/g, ' ') } : kind && kind !== 'none' ? { t: kind === 'bullet' ? 'li' : 'ol', d, s } : { t: 'p', s }; return [at, ...got.more].filter(Boolean);
  };
  const words = (el) => [...el.children].flatMap((x) => (x.localName === 'p' ? [para(x, true)] : x.localName === 'tbl' ? kids(x, 'tr').map((r) => kids(r, 'tc').map(words).join('\u3000')) : x.localName === 'sdt' ? [words(kid(x, 'sdtContent') || x)] : [])).filter(Boolean).join('\n');
  const table = (t) => { const rows = kids(t, 'tr').map((r) => kids(r, 'tc').flatMap((c) => [kid(c, 'tcPr', 'vMerge') && val(kid(c, 'tcPr', 'vMerge')) !== 'restart' ? '' : words(c), ...Array(Math.max(0, Math.min(20, +(val(kid(c, 'tcPr', 'gridSpan')) || 1)) - 1)).fill('')])), n = Math.min(20, Math.max(0, ...rows.map((r) => r.length))); if (!n) return []; if (rows.length === 1 && n === 1) return rows[0][0] ? [{ t: 'q', s: rows[0][0] }] : []; return [{ t: 'table', rows: rows.map((r) => Array.from({ length: n }, (_, i) => r[i] || '')), al: Array(n).fill('') }]; };
  function flow(el) { const out = []; for (const x of el.children) { if (out.length > 8000) break; if (x.localName === 'p') out.push(...para(x)); else if (x.localName === 'tbl') out.push(...table(x)); else if (x.localName === 'sdt') out.push(...flow(kid(x, 'sdtContent') || x)); else if (x.localName === 'customXml' || x.localName === 'ins') out.push(...flow(x)); } return out; }

  return { blocks: tidy(flow(body)), url(id) { if (!urls.has(id)) urls.set(id, URL.createObjectURL(new Blob([z['word/' + id]], { type: MIME[id.split('.').pop().toLowerCase()] }))); return urls.get(id); }, done() { urls.forEach((u) => URL.revokeObjectURL(u)); urls.clear(); } };
}
