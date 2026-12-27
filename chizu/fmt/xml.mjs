// XML → 樹（Word、EPUB 的內部檔案）。節點形狀和 html-parse 一樣，find／findAll 可以共用。
// 標籤用「固定前綴:名稱」：名稱空間看的是網址，不是檔案裡寫的字，因為有些軟體會把 w: 寫成 ns0:。
import { decodeEntities } from './entities.mjs';
import { toText } from './zip.mjs';

const OOXML = ['http://schemas.openxmlformats.org/', 'http://purl.oclc.org/ooxml/'];
const NS = new Map([
  ...OOXML.flatMap((b) => [[b + 'presentationml/2006/main', 'p'], [b + 'presentationml/main', 'p'], [b + 'wordprocessingml/2006/main', 'w'], [b + 'wordprocessingml/main', 'w'], [b + 'officeDocument/2006/relationships', 'r'], [b + 'officeDocument/relationships', 'r'], [b + 'officeDocument/2006/math', 'm'], [b + 'officeDocument/math', 'm'], [b + 'drawingml/2006/main', 'a'], [b + 'drawingml/main', 'a'], [b + 'drawingml/2006/picture', 'pic'], [b + 'drawingml/picture', 'pic'], [b + 'drawingml/2006/wordprocessingDrawing', 'wp'], [b + 'drawingml/wordprocessingDrawing', 'wp'], [b + 'drawingml/2006/chart', 'c'], [b + 'markup-compatibility/2006', 'mc'], [b + 'package/2006/relationships', ''], [b + 'package/2006/content-types', ''], [b + 'package/2006/metadata/core-properties', 'cp']]),
  ['http://schemas.microsoft.com/office/drawing/2017/decorative', 'adec'],
  ['urn:schemas-microsoft-com:vml', 'v'], ['urn:schemas-microsoft-com:office:office', 'o'], ['http://schemas.microsoft.com/office/word/2010/wordml', 'w14'], ['http://schemas.microsoft.com/office/word/2010/wordprocessingShape', 'wps'],
  ['http://purl.org/dc/elements/1.1/', 'dc'], ['http://purl.org/dc/terms/', 'dcterms'], ['http://www.idpf.org/2007/opf', ''], ['http://www.idpf.org/2007/ops', 'epub'], ['http://www.daisy.org/z3986/2005/ncx/', ''], ['urn:oasis:names:tc:opendocument:xmlns:container', ''], ['http://www.w3.org/1999/xhtml', '']
]);

export function parseXml(src) {
  const s = (typeof src === 'string' ? src : toText(src)).replace(/^\uFEFF/, ''), root = { tag: '#root', attrs: Object.create(null), children: [], parent: null };
  let at = root, scope = { map: { __proto__: null }, names: new Map(), depth: 0 }, i = 0, depth = 0;
  const scopes = [];
  const text = (t) => { if (t) at.children.push({ text: t, parent: at }); };
  while (i < s.length) {
    const lt = s.indexOf('<', i);
    if (lt < 0) { text(decodeEntities(s.slice(i), { html: true })); break; }
    if (lt > i) text(s.slice(i, lt).includes('&') ? decodeEntities(s.slice(i, lt), { html: true }) : s.slice(i, lt));
    const c = s[lt + 1];
    if (c === '!' || c === '?') {
      const [open, close] = s.startsWith('<!--', lt) ? [4, '-->'] : s.startsWith('<![CDATA[', lt) ? [9, ']]>'] : c === '?' ? [2, '?>'] : [2, '>'], end = s.indexOf(close, lt + open);
      if (open === 9) text(s.slice(lt + 9, end < 0 ? s.length : end));
      i = end < 0 ? s.length : end + close.length;
      if (close === '>' && s.slice(lt, i).includes('[')) { const e = s.indexOf(']>', lt); if (e > 0) i = e + 2; }      // DOCTYPE 裡面可能還有定義
      continue;
    }
    const gt = tagEnd(s, lt);
    if (gt < 0) break;
    i = gt + 1;
    if (c === '/') {
      const tag = nameOf(s.slice(lt + 2, gt).trim(), scope);
      let up = at;
      while (up !== root && up.tag !== tag) up = up.parent;
      if (up === root) continue;                       // 多出來的結尾標籤：不理它
      for (;;) { const done = at === up; at = at.parent; depth--; if (scope.depth > depth) scope = scopes.pop(); if (done) break; }
      continue;
    }
    const self = s[gt - 1] === '/', body = s.slice(lt + 1, self ? gt - 1 : gt), cut = body.search(/\s/), raw = cut < 0 ? body : body.slice(0, cut), attrs = cut < 0 ? [] : attrsOf(body.slice(cut));
    let mine = null;
    for (const [k, v] of attrs) if (k === 'xmlns' || k.startsWith('xmlns:')) { mine ||= { ...scope.map, __proto__: null }; mine[k.slice(6)] = v; }
    if (mine) { scopes.push(scope); scope = { map: mine, names: new Map(), depth: depth + 1 }; }
    const node = { tag: nameOf(raw, scope), attrs: Object.create(null), children: [], parent: at };
    for (const [k, v] of attrs) if (!k.startsWith('xmlns')) node.attrs[k.includes(':') ? nameOf(k, scope) : k] = v;
    at.children.push(node);
    if (self) { if (mine) scope = scopes.pop(); } else { at = node; depth++; }
  }
  return root;
}
function tagEnd(s, lt) {
  for (let gt = s.indexOf('>', lt); gt >= 0; gt = s.indexOf('>', gt + 1)) {
    let q = '';
    for (let k = lt; k < gt; k++) { const c = s[k]; if (q) { if (c === q) q = ''; } else if (c === '"' || c === "'") q = c; }
    if (!q) return gt;                                 // 引號沒關：這個 > 是屬性值裡的字
  }
  return -1;
}
function attrsOf(s) {
  const out = [];
  for (const m of s.matchAll(/([^\s=]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) { const v = m[2] ?? m[3]; out.push([m[1], v.includes('&') ? decodeEntities(v, { html: true }) : v]); }
  return out;
}
function nameOf(raw, scope) {
  let hit = scope.names.get(raw);
  if (hit === undefined) {
    const c = raw.indexOf(':'), prefix = c < 0 ? '' : raw.slice(0, c), local = raw.slice(c + 1), url = scope.map[prefix], own = url === undefined ? prefix : NS.has(url) ? NS.get(url) : prefix;
    scope.names.set(raw, hit = own ? own + ':' + local : local);
  }
  return hit;
}
export const xmlText = (node) => { let out = ''; const run = (n) => { if (!n.tag) out += n.text; else n.children.forEach(run); }; if (node) run(node); return out; };
export const child = (node, tag) => node?.children.find((c) => c.tag === tag) || null;
export const children = (node, tag) => (node ? node.children.filter((c) => (tag ? c.tag === tag : c.tag)) : []);

// 壓縮檔裡的相對路徑：'word/document.xml' ＋ '../media/a.png' → 'media/a.png'
export function joinPath(from, target) {
  let t = String(target || '').replace(/\\/g, '/').replace(/[?#].*$/s, '');
  try { t = decodeURIComponent(t); } catch { /* 檔名裡本來就有 % */ }
  const out = t.startsWith('/') ? [] : from.split('/').slice(0, -1);
  for (const p of t.split('/')) { if (p === '..') out.pop(); else if (p && p !== '.') out.push(p); }
  return out.join('/').normalize('NFC');
}
// 找檔案不分大小寫：有些軟體包的時候大小寫和目錄寫的不一樣
export function fileFinder(files) {
  let lower = null;
  return (path) => { if (files[path]) return files[path]; if (!lower) { lower = new Map(Object.keys(files).map((k) => [k.toLowerCase(), k])); } const k = lower.get(String(path).toLowerCase()); return k ? files[k] : null; };
}
