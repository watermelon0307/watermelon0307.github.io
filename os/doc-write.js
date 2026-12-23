/* 把結構化的內容做成真正的檔案（第一次用到才載入）→ window.YWDocWrite
   內容一律是一份 Markdown（標題、段落、清單、引用、程式碼、表格、--- 分頁線），檔案由這支程式產生，模型只提供內容。
   - make(type, src, { title, ai })  → Promise<Blob>   type：docx｜xlsx｜pdf｜csv｜md｜txt｜html
       docx：真正的 Word 段落樣式、編號清單、表格、可以點的連結
       xlsx：每個表格一張工作表（## 標題當工作表名稱），數字、百分比、日期存成可以計算的格式；也收 CSV 文字
       pdf ：在畫布上排版（中文字型用這台裝置的），底下墊一層看不見的文字，可以選取、搜尋、複製
   - preview(type, src) → 安全的 HTML（全部跳脫過）
   - blocks(src)、sheets(src)、guard(cell)
   公式注入：儲存格開頭是 = + - @ 的一律當文字存。只有「=SUM(B2:B9)」這種加總／平均／最大／最小／計數的同一張表範圍才會變成公式。
   ai:true 的檔案會在頁尾和檔案屬性寫明內容由 AI 產生。全部在這台裝置上處理，不上傳。 */
(function () {
  'use strict';
  var G = typeof window !== 'undefined' ? window : globalThis;
  if (G.YWDocWrite) return;
  var here = (typeof document !== 'undefined' && document.currentScript && document.currentScript.src) || (typeof location !== 'undefined' ? location.href : 'file:///');
  var AI_NOTE = '內容由 AI 產生，請自行核對';
  var MIME = {
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    pdf: 'application/pdf', csv: 'text/csv', md: 'text/markdown', txt: 'text/plain', html: 'text/html'
  };
  var MAX = { src: 60000, rows: 5000, cols: 60, sheets: 20, pages: 80 };

  var loading = null;
  function fflate() {
    if (G.fflate) return Promise.resolve(G.fflate);
    return loading || (loading = new Promise(function (ok, no) {
      var s = document.createElement('script'); s.src = new URL('../vendor/fflate/fflate.umd.js', here).href;
      s.onload = function () { ok(G.fflate); }; s.onerror = function () { loading = null; no(new Error('載入失敗，請確認網路後再試一次')); };
      document.head.appendChild(s);
    }));
  }

  /* ---------- 內容 → 區塊 ---------- */
  // 控制字元在 XML 裡不合法，落單的代理字也是
  function clean(v) { return String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '').replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(^|[^\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '$1'); }
  function esc(v) { return clean(v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // iOS 16.3 以前的 Safari 不認得正規表示式的「後顧」，整支程式會載不進來，所以前一個字是什麼用程式判斷
  function runs(text) {
    var out = [], re = /(\*\*|__)(?=\S)([\s\S]+?)\1|\*(?=\S)([^*\n]+?)\*(?!\*)|`([^`\n]+)`|~~([^~\n]+)~~|\[([^\]\n]{1,300})\]\((https?:\/\/[^\s)]{1,1500})\)/g, at = 0, m;
    text = String(text);
    function put(t, f) { if (t) out.push(Object.assign({ t: t }, f)); }
    while ((m = re.exec(text))) {
      if (m[3] != null && m.index && /[\w*]/.test(text[m.index - 1])) { re.lastIndex = m.index + 1; continue; }   // 2*3*4 不是斜體
      put(text.slice(at, m.index));
      if (m[2] != null) runs(m[2]).forEach(function (r) { out.push(Object.assign({}, r, { b: true })); });
      else if (m[3] != null) put(m[3], { i: true });
      else if (m[4] != null) put(m[4], { code: true });
      else if (m[5] != null) put(m[5], { s: true });
      else put(m[6], { href: m[7] });
      at = re.lastIndex;
    }
    put(text.slice(at));
    return out.length ? out : [{ t: '' }];
  }
  function cells(line) {
    var s = line.trim().replace(/^\|/, '').replace(/\|$/, ''), out = [], cur = '';
    for (var i = 0; i < s.length; i++) {
      if (s[i] === '\\' && s[i + 1] === '|') { cur += '|'; i++; }
      else if (s[i] === '|') { out.push(cur.trim()); cur = ''; }
      else cur += s[i];
    }
    out.push(cur.trim());
    return out;
  }
  var RULE = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;
  function blocks(src) {
    var L = clean(src).slice(0, MAX.src).replace(/\r\n?/g, '\n').split('\n'), out = [], para = [], m;
    function flush() { if (para.length) { out.push({ k: 'p', runs: runs(para.join('\n')) }); para = []; } }
    for (var i = 0; i < L.length; i++) {
      var s = L[i];
      if ((m = /^\s*(```|~~~)/.exec(s))) {
        flush(); var code = [];
        for (i++; i < L.length && L[i].trim().indexOf(m[1]) !== 0; i++) code.push(L[i]);
        out.push({ k: 'code', text: code.join('\n') }); continue;
      }
      if (!s.trim()) { flush(); continue; }
      if (s.indexOf('|') >= 0 && i + 1 < L.length && L[i + 1].indexOf('|') >= 0 && RULE.test(L[i + 1])) {
        flush();
        var head = cells(s).slice(0, MAX.cols), rows = [];
        for (i += 2; i < L.length && L[i].trim() && L[i].indexOf('|') >= 0 && rows.length < MAX.rows; i++) rows.push(cells(L[i]).slice(0, head.length));
        i--;
        rows.forEach(function (r) { while (r.length < head.length) r.push(''); });
        out.push({ k: 'table', head: head, rows: rows }); continue;
      }
      if ((m = /^(#{1,6})\s+(.*?)\s*#*$/.exec(s))) { flush(); out.push({ k: 'h', l: Math.min(4, m[1].length), runs: runs(m[2]) }); continue; }
      if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(s)) { flush(); out.push({ k: 'hr' }); continue; }
      if ((m = /^(\s*)([-*+•]|\d{1,3}[.)、])\s+(.*)$/.exec(s))) {
        flush();
        var box = /^\[([ xX])\]\s+/.exec(m[3]);
        out.push({ k: 'li', ord: /\d/.test(m[2]), n: parseInt(m[2], 10) || 0, l: Math.min(3, Math.floor(m[1].replace(/\t/g, '  ').length / 2)), runs: runs((box ? (box[1] === ' ' ? '☐ ' : '☑ ') : '') + (box ? m[3].slice(box[0].length) : m[3])) });
        continue;
      }
      if ((m = /^\s*>\s?(.*)$/.exec(s))) {
        flush(); var last = out[out.length - 1];
        if (last && last.k === 'quote' && last.line === i - 1) { last.raw += '\n' + m[1]; last.line = i; last.runs = runs(last.raw); }
        else out.push({ k: 'quote', raw: m[1], line: i, runs: runs(m[1]) });
        continue;
      }
      para.push(s.trim());
    }
    flush();
    return out;
  }
  function plain(rs) { return rs.map(function (r) { return r.t; }).join(''); }

  /* ---------- 表格 ---------- */
  function parseCSV(src) {
    var t = clean(src).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n'), rows = [[]], cur = '', q = false;
    var first = t.split('\n')[0], sep = first.indexOf('\t') >= 0 && first.indexOf(',') < 0 ? '\t' : ',';
    for (var i = 0; i < t.length; i++) {
      var c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"' && !cur) q = true;
      else if (c === sep) { rows[rows.length - 1].push(cur); cur = ''; }
      else if (c === '\n') { rows[rows.length - 1].push(cur); cur = ''; if (rows.length > MAX.rows) break; rows.push([]); }
      else cur += c;
    }
    rows[rows.length - 1].push(cur);
    return rows.filter(function (r) { return r.some(function (x) { return x.trim(); }); }).map(function (r) { return r.slice(0, MAX.cols); });
  }
  function sheets(src) {
    var bs = blocks(src), out = [], name = '';
    bs.forEach(function (b) {
      if (b.k === 'h') name = plain(b.runs);
      else if (b.k === 'table' && out.length < MAX.sheets) { out.push({ name: name, rows: [b.head].concat(b.rows).map(function (r) { return r.map(function (c) { return plain(runs(c)); }); }) }); name = ''; }
    });
    if (!out.length) {
      var rows = parseCSV(String(src).replace(/^\s*(```|~~~)\w*\n?|\n?(```|~~~)\s*$/g, ''));
      if (rows.length) out.push({ name: '', rows: rows });
    }
    var used = {};
    out.forEach(function (s, i) {
      // Excel 的工作表名稱：31 字內，不能有 : \ / ? * [ ]，不能用單引號開頭或結尾，不能重複
      var base = clean(s.name).replace(/[:\\/?*[\]\n]/g, ' ').replace(/^'+|'+$/g, '').trim().slice(0, 27) || '工作表' + (i + 1), n = base, k = 2;
      while (used[n.toLowerCase()]) n = base + ' ' + k++;
      used[n.toLowerCase()] = 1; s.name = n;
    });
    return out;
  }
  var RISK = /^[=+\-@\t\r]/, NUM = /^-?(?:\d{1,3}(?:,\d{3})+|\d{1,15})(?:\.\d{1,12})?$/;
  function number(v) { var s = String(v).trim(); return NUM.test(s) && !/^-?0\d/.test(s) && s.replace(/\D/g, '').length <= 15 ? Number(s.replace(/,/g, '')) : null; }
  /** CSV 沒有格式可以標：危險開頭的字前面加一個單引號，Excel 就不會當公式跑。負數照舊 */
  function guard(v) { var s = clean(v); return RISK.test(s) && number(s) === null ? "'" + s : s; }
  function csvText(rows) {
    return '\uFEFF' + rows.map(function (r) { return r.map(function (c) { var s = guard(c); return /[",\n\r]/.test(s) || s !== s.trim() ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(','); }).join('\r\n') + '\r\n';
  }

  /** 直接當文字存的 CSV：新出現的危險儲存格先加單引號，原本就有的不動；沒有要處理的就一字不改 */
  function safeCSV(src, old) {
    var had = {}, hit = false;
    if (old) parseCSV(old).forEach(function (r) { r.forEach(function (c) { had['$' + c] = 1; }); });
    var rows = parseCSV(src).map(function (r) { return r.map(function (c) { var g = had['$' + c] ? c : guard(c); if (g !== c) hit = true; return g; }); });
    if (!hit) return src;
    return rows.map(function (r) { return r.map(function (s) { return /[",\n\r]/.test(s) || s !== s.trim() ? '"' + s.replace(/"/g, '""') + '"' : s; }).join(','); }).join('\n') + (/\n$/.test(src) ? '\n' : '');
  }

  var XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  function bytes(files) {
    return fflate().then(function (F) {
      var u = {}; Object.keys(files).forEach(function (k) { u[k] = F.strToU8(files[k]); });
      return F.zipSync(u, { level: 6 });
    });
  }
  function props(o) {
    var now = new Date().toISOString().replace(/\.\d+Z/, 'Z');
    return XML + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>' + esc(o.title || '') + '</dc:title><dc:creator>WARMTH OS</dc:creator>' + (o.ai ? '<dc:description>' + AI_NOTE + '</dc:description>' : '') + '<dcterms:created xsi:type="dcterms:W3CDTF">' + now + '</dcterms:created></cp:coreProperties>';
  }
  function rels(list) {
    return XML + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + list.map(function (r) { return '<Relationship Id="' + r[0] + '" Type="' + r[1] + '" Target="' + esc(r[2]) + '"' + (r[3] ? ' TargetMode="External"' : '') + '/>'; }).join('') + '</Relationships>';
  }
  var OD = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/', PK = 'http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties';

  /* ---------- Excel ---------- */
  function colName(n) { var s = ''; for (n++; n; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s; return s; }
  function colIndex(s) { return s.split('').reduce(function (n, c) { return n * 26 + c.charCodeAt(0) - 64; }, 0) - 1; }
  var FORM = /^=(SUM|AVERAGE|MIN|MAX|COUNT)\(([A-Z]{1,2})([1-9]\d{0,3}):([A-Z]{1,2})([1-9]\d{0,3})\)$/i;
  // 加總／平均…的值先算好放進去（手機的預覽程式多半不會自己算）。算不出來、範圍超出表格或繞回自己的，當文字
  function calc(rows, r, c, seen) {
    var v = rows[r] && rows[r][c], n = v == null ? null : number(v);
    if (n !== null) return n;
    var m = FORM.exec(String(v == null ? '' : v).trim());
    if (!m) { var pc = /^(-?\d{1,9}(?:\.\d{1,6})?)%$/.exec(String(v || '').trim()); return pc ? Number(pc[1]) / 100 : null; }
    var key = r + ':' + c; if (seen[key]) throw new Error('circular');
    var next = Object.assign({}, seen); next[key] = 1;
    var c1 = colIndex(m[2].toUpperCase()), c2 = colIndex(m[4].toUpperCase()), r1 = m[3] - 1, r2 = m[5] - 1, list = [];
    if (c2 < c1 || r2 < r1 || r2 >= rows.length || c2 >= MAX.cols || (r2 - r1 + 1) * (c2 - c1 + 1) > 20000) throw new Error('range');
    for (var y = r1; y <= r2; y++) for (var x = c1; x <= c2; x++) { var k = calc(rows, y, x, next); if (k !== null) list.push(k); }
    var f = m[1].toUpperCase(), sum = list.reduce(function (a, b) { return a + b; }, 0);
    if (f === 'COUNT') return list.length;
    if (f === 'SUM') return Number(sum.toPrecision(15));
    if (!list.length) throw new Error('empty');
    return Number((f === 'AVERAGE' ? sum / list.length : list.reduce(function (a, b) { return f === 'MIN' ? Math.min(a, b) : Math.max(a, b); })).toPrecision(15));
  }
  function formula(rows, r, c) {
    var m = FORM.exec(String(rows[r][c]).trim()); if (!m) return null;
    try { return { f: (m[1] + '(' + m[2] + m[3] + ':' + m[4] + m[5] + ')').toUpperCase(), v: calc(rows, r, c, {}) }; } catch (e) { return null; }
  }
  function serial(s) {
    var m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(s); if (!m) return null;
    var t = Date.UTC(+m[1], m[2] - 1, +m[3]), d = new Date(t);
    return +m[1] >= 1901 && d.getUTCMonth() === m[2] - 1 && d.getUTCDate() === +m[3] ? Math.round(t / 864e5) + 25569 : null;
  }
  // 樣式：0 一般 1 表頭 2 文字（帶引號前綴） 3 千分位整數 4 日期 5 百分比 6 自動換行 7 兩位小數
  function sheetXml(s, o) {
    var width = [], body = s.rows.map(function (row, r) {
      return '<row r="' + (r + 1) + '">' + row.map(function (v, c) {
        var at = colName(c) + (r + 1), text = clean(v), n, f, d;
        var w = Math.max.apply(null, text.split('\n').map(function (x) { return Array.from(x).reduce(function (a, ch) { return a + (ch.charCodeAt(0) > 0x2E80 ? 2.1 : 1.1); }, 0); }));
        width[c] = Math.max(width[c] || 8, Math.min(48, w + 3));
        if (text === '') return '';
        if (r > 0) {
          if ((f = formula(s.rows, r, c))) return '<c r="' + at + '" s="' + (Number.isInteger(f.v) ? 3 : 7) + '"><f>' + f.f + '</f><v>' + f.v + '</v></c>';
          if ((n = number(text)) !== null) return '<c r="' + at + '" s="' + (/,/.test(text) ? (Number.isInteger(n) ? 3 : 7) : 0) + '"><v>' + n + '</v></c>';
          if ((d = serial(text.trim())) !== null) return '<c r="' + at + '" s="4"><v>' + d + '</v></c>';
          if (/^-?\d{1,9}(\.\d{1,6})?%$/.test(text.trim())) return '<c r="' + at + '" s="5"><v>' + Number((parseFloat(text) / 100).toPrecision(12)) + '</v></c>';
        }
        return '<c r="' + at + '" t="inlineStr" s="' + (r === 0 ? 1 : RISK.test(text) ? 2 : text.length > 24 || text.indexOf('\n') >= 0 ? 6 : 0) + '"><is><t xml:space="preserve">' + esc(text) + '</t></is></c>';
      }).join('') + '</row>';
    }).join('');
    var cols = Math.max.apply(null, s.rows.map(function (r) { return r.length; }));
    return XML + '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:' + colName(cols - 1) + s.rows.length + '"/><sheetViews><sheetView workbookViewId="0">' + (s.rows.length > 1 ? '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' : '') + '</sheetView></sheetViews><sheetFormatPr defaultRowHeight="17"/><cols>' +
      width.map(function (w, i) { return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w.toFixed(1) + '" customWidth="1"/>'; }).join('') + '</cols><sheetData>' + body + '</sheetData>' +
      (s.rows.length > 1 ? '<autoFilter ref="A1:' + colName(cols - 1) + s.rows.length + '"/>' : '') +
      '<pageSetup paperSize="9" orientation="' + (cols > 6 ? 'landscape' : 'portrait') + '"/><headerFooter><oddFooter>&amp;C&amp;P / &amp;N' + (o.ai ? '&amp;R' + AI_NOTE : '') + '</oddFooter></headerFooter></worksheet>';
  }
  function xlsx(src, o) {
    var ss = sheets(src);
    if (!ss.length) return Promise.reject(new Error('沒有可以放進試算表的內容，請給一個表格'));
    var files = {
      '[Content_Types].xml': XML + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>' + ss.map(function (s, i) { return '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'; }).join('') + '</Types>',
      '_rels/.rels': rels([['rId1', OD + 'officeDocument', 'xl/workbook.xml'], ['rId2', PK, 'docProps/core.xml']]),
      'docProps/core.xml': props(o),
      'xl/workbook.xml': XML + '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>' + ss.map(function (s, i) { return '<sheet name="' + esc(s.name) + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>'; }).join('') + '</sheets><definedNames>' + ss.map(function (s, i) { if (s.rows.length < 2) return ''; var c = Math.max.apply(null, s.rows.map(function (r) { return r.length; })); return '<definedName name="_xlnm._FilterDatabase" localSheetId="' + i + '" hidden="1">' + esc("'" + s.name.replace(/'/g, "''") + "'!$A$1:$" + colName(c - 1) + '$' + s.rows.length) + '</definedName>'; }).join('') + '</definedNames></workbook>',
      'xl/_rels/workbook.xml.rels': rels(ss.map(function (s, i) { return ['rId' + (i + 1), OD + 'worksheet', 'worksheets/sheet' + (i + 1) + '.xml']; }).concat([['rId' + (ss.length + 1), OD + 'styles', 'styles.xml']])),
      'xl/styles.xml': XML + '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="1"><numFmt numFmtId="164" formatCode="yyyy\\-mm\\-dd"/></numFmts><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FF24384F"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE3ECF6"/></patternFill></fill></fills><borders count="2"><border/><border><left/><right/><top/><bottom style="thin"><color rgb="FF9FB6CE"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="8"><xf xfId="0"/><xf fontId="1" fillId="2" borderId="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1" xfId="0"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="49" quotePrefix="1" applyNumberFormat="1" xfId="0"/><xf numFmtId="3" applyNumberFormat="1" xfId="0"/><xf numFmtId="164" applyNumberFormat="1" xfId="0"/><xf numFmtId="10" applyNumberFormat="1" xfId="0"/><xf applyAlignment="1" xfId="0"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="4" applyNumberFormat="1" xfId="0"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'
    };
    ss.forEach(function (s, i) { files['xl/worksheets/sheet' + (i + 1) + '.xml'] = sheetXml(s, o); });
    return bytes(files);
  }

  /* ---------- Word ---------- */
  function docx(src, o) {
    var links = [], nums = 0, prev = null;
    function run(r) {
      var pr = (r.b ? '<w:b/>' : '') + (r.i ? '<w:i/>' : '') + (r.s ? '<w:strike/>' : '') + (r.code ? '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/><w:shd w:val="clear" w:color="auto" w:fill="EEF2F7"/>' : '') + (r.href ? '<w:color w:val="2F6296"/><w:u w:val="single"/>' : '');
      // rPr 裡的順序是規定好的：rFonts 要在最前面
      if (r.code) pr = pr.replace(/^(.*?)(<w:rFonts[^>]*\/>)/, '$2$1');
      var x = r.t.split('\n').map(function (t) { return '<w:t xml:space="preserve">' + esc(t) + '</w:t>'; }).join('<w:br/>');
      x = '<w:r>' + (pr ? '<w:rPr>' + pr + '</w:rPr>' : '') + x + '</w:r>';
      if (!r.href) return x;
      links.push(r.href); return '<w:hyperlink r:id="lnk' + links.length + '">' + x + '</w:hyperlink>';
    }
    function p(pr, rs) { return '<w:p>' + (pr ? '<w:pPr>' + pr + '</w:pPr>' : '') + rs.map(run).join('') + '</w:p>'; }
    var body = blocks(src).map(function (b, i, all) {
      var before = prev; prev = b;
      if (b.k === 'h') return p('<w:pStyle w:val="Heading' + b.l + '"/>', b.runs);
      if (b.k === 'li') {
        if (b.ord && !(before && before.k === 'li' && (before.ord || before.l > b.l || before.inOrd))) nums++;
        b.inOrd = b.ord || !!(before && before.k === 'li' && before.inOrd && b.l > 0);
        return p('<w:pStyle w:val="ListParagraph"/><w:numPr><w:ilvl w:val="' + b.l + '"/><w:numId w:val="' + (b.ord ? nums + 1 : 1) + '"/></w:numPr>', b.runs);
      }
      if (b.k === 'quote') return p('<w:pStyle w:val="Quote"/>', b.runs);
      if (b.k === 'code') return p('<w:pStyle w:val="Code"/>', [{ t: b.text }]);
      if (b.k === 'hr') return i === all.length - 1 ? '' : '<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="B9C7D6"/></w:pBdr></w:pPr></w:p>';
      if (b.k === 'table') {
        var n = b.head.length, w = Math.floor(9070 / n);
        return '<w:tbl><w:tblPr><w:tblStyle w:val="Grid"/><w:tblW w:w="9070" w:type="dxa"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>' + b.head.map(function () { return '<w:gridCol w:w="' + w + '"/>'; }).join('') + '</w:tblGrid>' +
          [b.head].concat(b.rows).map(function (r, k) {
            return '<w:tr><w:trPr><w:cantSplit/>' + (k ? '' : '<w:tblHeader/>') + '</w:trPr>' + r.map(function (c) {
              return '<w:tc><w:tcPr><w:tcW w:w="' + w + '" w:type="dxa"/>' + (k ? '' : '<w:shd w:val="clear" w:color="auto" w:fill="E3ECF6"/>') + '</w:tcPr>' + p('<w:spacing w:before="50" w:after="50"/>', runs(c).map(function (x) { return k ? x : Object.assign({}, x, { b: true }); })) + '</w:tc>';
            }).join('') + '</w:tr>';
          }).join('') + '</w:tbl><w:p/>';
      }
      return p('', b.runs);
    }).join('');
    var W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
    function head(n, size, color) { return '<w:style w:type="paragraph" w:styleId="Heading' + n + '"><w:name w:val="heading ' + n + '"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:spacing w:before="' + (n === 1 ? 240 : 200) + '" w:after="100"/><w:outlineLvl w:val="' + (n - 1) + '"/></w:pPr><w:rPr><w:b/><w:color w:val="' + color + '"/><w:sz w:val="' + size + '"/><w:szCs w:val="' + size + '"/></w:rPr></w:style>'; }
    function levels(ord) { return [0, 1, 2, 3].map(function (l) { return '<w:lvl w:ilvl="' + l + '"><w:start w:val="1"/><w:numFmt w:val="' + (ord ? ['decimal', 'lowerLetter', 'lowerRoman', 'decimal'][l] : 'bullet') + '"/><w:lvlText w:val="' + (ord ? '%' + (l + 1) + '.' : ['•', '–', '•', '–'][l]) + '"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="' + (l + 1) * 420 + '" w:hanging="360"/></w:pPr></w:lvl>'; }).join(''); }
    var ids = ''; for (var k = 1; k <= nums; k++) ids += '<w:num w:numId="' + (k + 1) + '"><w:abstractNumId w:val="1"/>' + [0, 1, 2, 3].map(function (l) { return '<w:lvlOverride w:ilvl="' + l + '"><w:startOverride w:val="1"/></w:lvlOverride>'; }).join('') + '</w:num>';
    return bytes({
      '[Content_Types].xml': XML + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>',
      '_rels/.rels': rels([['rId1', OD + 'officeDocument', 'word/document.xml'], ['rId2', PK, 'docProps/core.xml']]),
      'docProps/core.xml': props(o),
      'word/document.xml': XML + '<w:document ' + W + '><w:body>' + (body || '<w:p/>') + '<w:sectPr><w:footerReference w:type="default" r:id="rId3"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1418" w:right="1418" w:bottom="1304" w:left="1418" w:header="709" w:footer="600" w:gutter="0"/></w:sectPr></w:body></w:document>',
      'word/_rels/document.xml.rels': rels([['rId1', OD + 'styles', 'styles.xml'], ['rId2', OD + 'numbering', 'numbering.xml'], ['rId3', OD + 'footer', 'footer1.xml']].concat(links.map(function (u, i) { return ['lnk' + (i + 1), OD + 'hyperlink', u, 1]; }))),
      'word/footer1.xml': XML + '<w:ftr ' + W + '><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:color w:val="7B8895"/><w:sz w:val="17"/></w:rPr><w:t xml:space="preserve">' + (o.ai ? AI_NOTE + '　' : '') + '</w:t></w:r><w:fldSimple w:instr=" PAGE "><w:r><w:rPr><w:color w:val="7B8895"/><w:sz w:val="17"/></w:rPr><w:t>1</w:t></w:r></w:fldSimple></w:p></w:ftr>',
      'word/numbering.xml': XML + '<w:numbering ' + W + '><w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>' + levels(false) + '</w:abstractNum><w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="multilevel"/>' + levels(true) + '</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>' + ids + '</w:numbering>',
      'word/styles.xml': XML + '<w:styles ' + W + '><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:eastAsia="Microsoft JhengHei" w:hAnsi="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="en-US" w:eastAsia="zh-TW"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="320" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
        head(1, 34, '24384F') + head(2, 28, '2F4F72') + head(3, 24, '2F4F72') + head(4, 22, '455B72') +
        '<w:style w:type="paragraph" w:styleId="ListParagraph"><w:name w:val="List Paragraph"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="50"/></w:pPr></w:style><w:style w:type="paragraph" w:styleId="Quote"><w:name w:val="Quote"/><w:basedOn w:val="Normal"/><w:pPr><w:pBdr><w:left w:val="single" w:sz="18" w:space="10" w:color="A9C0D8"/></w:pBdr><w:ind w:left="280"/></w:pPr><w:rPr><w:color w:val="55677A"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Code"><w:name w:val="Code"/><w:basedOn w:val="Normal"/><w:pPr><w:shd w:val="clear" w:color="auto" w:fill="F2F5F9"/><w:spacing w:line="260" w:lineRule="auto"/></w:pPr><w:rPr><w:rFonts w:ascii="Consolas" w:hAnsi="Consolas" w:cs="Consolas"/><w:sz w:val="19"/></w:rPr></w:style><w:style w:type="table" w:default="1" w:styleId="TableNormal"><w:name w:val="Normal Table"/><w:tblPr><w:tblInd w:w="0" w:type="dxa"/><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar></w:tblPr></w:style><w:style w:type="table" w:styleId="Grid"><w:name w:val="Table Grid"/><w:basedOn w:val="TableNormal"/><w:tblPr><w:tblBorders>' +
        ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(function (e) { return '<w:' + e + ' w:val="single" w:sz="4" w:space="0" w:color="B9C7D6"/>'; }).join('') + '</w:tblBorders></w:tblPr></w:style></w:styles>'
    });
  }

  /* ---------- PDF ----------
     字型不能假設檔案裡有（中文字型動輒十幾 MB），所以排版畫在畫布上當頁面圖，
     另外放一層看不見的文字：用一個只有空白字形的小字型，靠對照表知道每個字是什麼。 */
  var PW = 595.28, PH = 841.89, MX = 56, MT = 60, MB = 62;
  function blankFont() {
    // 最小的 TrueType：一個空白字形
    var T = {
      glyf: [0, 0, 0, 0],
      head: [0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0x5F, 0x0F, 0x3C, 0xF5, 0, 3, 0x03, 0xE8, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 8, 0, 2, 0, 0, 0, 0],
      hhea: [0, 1, 0, 0, 3, 0x20, 0xFF, 0x38, 0, 0, 3, 0xE8, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1],
      hmtx: [3, 0xE8, 0, 0], loca: [0, 0, 0, 0],
      maxp: [0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]
    }, tags = Object.keys(T).sort(), at = 12 + tags.length * 16, dir = [0, 1, 0, 0, 0, tags.length, 0, 64, 0, 2, 0, 32], data = [];
    function u32(n) { return [n >>> 24 & 255, n >>> 16 & 255, n >>> 8 & 255, n & 255]; }
    tags.forEach(function (t) {
      var b = T[t].slice(), len = b.length, sum = 0; while (b.length % 4) b.push(0);
      for (var i = 0; i < b.length; i += 4) sum = (sum + (b[i] * 16777216 + (b[i + 1] << 16) + (b[i + 2] << 8) + b[i + 3])) >>> 0;
      dir = dir.concat(t.split('').map(function (c) { return c.charCodeAt(0); }), u32(sum), u32(at), u32(len)); data = data.concat(b); at += b.length;
    });
    return new Uint8Array(dir.concat(data));
  }
  var SANS = '"PingFang TC","Noto Sans TC","Noto Sans CJK TC","Microsoft JhengHei","PingFang SC","Hiragino Sans",system-ui,sans-serif', MONO = 'ui-monospace,Menlo,Consolas,"Noto Sans Mono CJK TC",' + SANS;
  var NOSTART = /^[，。、；：？！）」』】》〉…—,.;:?!)\]}%]/;
  function layout(src, o) {
    var K = 2, probe = document.createElement('canvas').getContext('2d'), pages = [], page, y;
    if (!probe) throw new Error('這個瀏覽器不能產生 PDF');
    function font(r, size) { return (r.i ? 'italic ' : '') + (r.b ? '700 ' : '400 ') + size + 'px ' + (r.code ? MONO : SANS); }
    function add() { if (pages.length >= MAX.pages) throw new Error('內容太長，PDF 最多 ' + MAX.pages + ' 頁'); page = { draw: [] }; pages.push(page); y = MT; }
    // 斷行：中日韓一字一斷，英文整個字一起；行首不放標點
    function wrap(rs, size, width) {
      var lines = [[]], x = 0;
      rs.forEach(function (r) {
        var f = font(r, size); probe.font = f;
        (r.t.match(/\n|[\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF\u3000-\u30FF]|[\uD800-\uDBFF][\uDC00-\uDFFF]|\s|[^\s\u2E80-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF\u3000-\u30FF\uD800-\uDFFF]+/g) || []).forEach(function (tk) {
          if (tk === '\n') { lines.push([]); x = 0; return; }
          var parts = probe.measureText(tk).width > width ? Array.from(tk) : [tk];
          parts.forEach(function (t) {
            var w = probe.measureText(t).width, line = lines[lines.length - 1];
            if (x + w > width && line.length && !(NOSTART.test(t) && x + w < width + size * 1.1)) { if (!t.trim()) return; line = []; lines.push(line); x = 0; }
            var last = line[line.length - 1];
            if (last && last.r === r) { last.t += t; last.w = probe.measureText(last.t).width; x = last.x + last.w; }
            else { line.push({ t: t, x: x, w: w, r: r, f: f }); x += w; }
          });
        });
      });
      return lines;
    }
    function text(rs, size, opt) {
      opt = opt || {};
      var lh = size * (opt.lh || 1.62), x0 = MX + (opt.x || 0), width = PW - MX * 2 - (opt.x || 0) - (opt.pad || 0), lines = wrap(rs, size, width);
      lines.forEach(function (line, i) {
        if (y + lh > PH - MB) add();
        if (opt.back) page.draw.push(opt.back(lh, i === 0, i === lines.length - 1, y));
        if (i === 0 && opt.mark) page.draw.push({ k: 't', t: opt.mark, x: x0 - opt.gap, y: y + lh * .72, f: font({}, size), size: size, c: '#3B6A97', w: 0 });
        line.forEach(function (g) { page.draw.push({ k: 't', t: g.t, x: x0 + g.x, y: y + lh * .72, f: g.f, size: size, c: opt.c || (g.r.href ? '#2F6296' : '#1F2A36'), w: g.w, code: g.r.code && !opt.back, s: g.r.s, u: !!g.r.href, end: g === line[line.length - 1] }); });
        y += lh;
      });
      y += opt.after || 0;
    }
    function table(b) {
      var n = b.head.length, W = PW - MX * 2, size = n > 6 ? 8 : 9.5, lh = size * 1.5, pad = 5;
      probe.font = font({}, size);
      var need = b.head.map(function (h, c) { return Math.max(24, Math.min(220, Math.max.apply(null, [b.head].concat(b.rows.slice(0, 200)).map(function (r) { return probe.measureText(plain(runs(r[c]))).width; })))) + pad * 2; });
      var sum = need.reduce(function (a, c) { return a + c; }, 0), ws = need.map(function (w) { return w * W / sum; });
      function row(r, head) {
        var cs = r.map(function (c, i) { return wrap(runs(c).map(function (x) { return head ? Object.assign({}, x, { b: true }) : x; }), size, ws[i] - pad * 2); });
        var most = Math.floor((PH - MT - MB - pad * 2) / lh);
        cs = cs.map(function (l) { return l.length > most ? l.slice(0, most) : l; });
        var h = Math.max.apply(null, cs.map(function (l) { return l.length; })) * lh + pad * 2;
        if (y + h > PH - MB) { add(); if (!head) row(b.head, true); }
        var x = MX;
        cs.forEach(function (ls, i) {
          page.draw.push({ k: 'r', x: x, y: y, w: ws[i], h: h, c: head ? '#E3ECF6' : '', l: '#B9C7D6' });
          ls.forEach(function (line, j) { line.forEach(function (g) { page.draw.push({ k: 't', t: g.t, x: x + pad + g.x, y: y + pad + j * lh + lh * .74, f: g.f, size: size, c: '#1F2A36', w: g.w, end: g === line[line.length - 1] }); }); });
          x += ws[i];
        });
        y += h;
      }
      if (y + lh * 3 > PH - MB) add();
      row(b.head, true); b.rows.forEach(function (r) { row(r, false); }); y += 12;
    }
    add();
    var count = [];
    blocks(src).forEach(function (b, i, all) {
      if (b.k !== 'li') count = [];
      if (b.k === 'h') {
        var size = [22, 17, 14, 12.5][b.l - 1]; if (y > MT) y += size * .55;
        if (y + size * 4 > PH - MB) add();
        text(b.runs.map(function (r) { return Object.assign({}, r, { b: true }); }), size, { lh: 1.4, c: b.l === 1 ? '#24384F' : '#2F4F72', after: size * .35 });
      } else if (b.k === 'li') {
        if (b.ord) { count.length = b.l + 1; count[b.l] = (count[b.l] || (b.n > 0 ? b.n - 1 : 0)) + 1; }
        var gap = b.ord ? 17 : 12; text(b.runs, 11, { x: (b.l + 1) * 18, gap: gap, mark: b.ord ? count[b.l] + '.' : '•', after: all[i + 1] && all[i + 1].k === 'li' ? 2 : 8 });
      } else if (b.k === 'quote') text(b.runs, 11, { x: 16, c: '#55677A', after: 8, back: function (lh, a, z, at) { return { k: 'r', x: MX, y: at, w: 3, h: lh, c: '#A9C0D8' }; } });
      else if (b.k === 'code') text([{ t: b.text, code: true }], 9.5, { x: 8, pad: 8, lh: 1.5, after: 10, back: function (lh, a, z, at) { return { k: 'r', x: MX, y: at, w: PW - MX * 2, h: lh, c: '#F2F5F9' }; } });
      else if (b.k === 'hr') { y += 6; page.draw.push({ k: 'r', x: MX, y: y, w: PW - MX * 2, h: .8, c: '#B9C7D6' }); y += 12; }
      else if (b.k === 'table') table(b);
      else text(b.runs, 11, { after: 7 });
    });
    pages.forEach(function (p, i) {
      probe.font = font({}, 8.5);
      var t = (o.ai ? AI_NOTE + '　' : '') + (i + 1) + ' / ' + pages.length, w = probe.measureText(t).width;
      p.draw.push({ k: 't', t: t, x: (PW - w) / 2, y: PH - 30, f: font({}, 8.5), size: 8.5, c: '#7B8895', w: w, end: true });
    });
    return { pages: pages, k: K };
  }
  function paintPage(p, K) {
    var c = document.createElement('canvas'); c.width = Math.round(PW * K); c.height = Math.round(PH * K);
    var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.scale(K, K);
    // 同一頁先畫底色再寫字
    p.draw.forEach(function (d) { if (d.k !== 'r') return; if (d.c) { x.fillStyle = d.c; x.fillRect(d.x, d.y, d.w, d.h); } if (d.l) { x.strokeStyle = d.l; x.lineWidth = .7; x.strokeRect(d.x, d.y, d.w, d.h); } });
    p.draw.forEach(function (d) {
      if (d.k !== 't') return;
      if (d.code) { x.fillStyle = '#EEF2F7'; x.fillRect(d.x - 1, d.y - d.size * .95, d.w + 2, d.size * 1.3); }
      x.font = d.f; x.fillStyle = d.c; x.fillText(d.t, d.x, d.y);
      if (d.s) x.fillRect(d.x, d.y - d.size * .32, d.w, .7);
      if (d.u) x.fillRect(d.x, d.y + 1.6, d.w, .6);
    });
    return new Promise(function (ok, no) { c.toBlob(function (b) { c.width = c.height = 1; b ? b.arrayBuffer().then(function (a) { ok(new Uint8Array(a)); }, no) : no(new Error('畫布轉圖失敗')); }, 'image/jpeg', .86); });
  }
  function pdf(src, o) {
    var L = layout(src, o), enc = new TextEncoder(), parts = [], offs = [], len = 0, ids = new Map(), list = [];
    function push(b) { var u = typeof b === 'string' ? enc.encode(b) : b; parts.push(u); len += u.length; }
    function obj(id, body, data) { offs[id] = len; push(id + ' 0 obj\n' + body); if (data) { push('\nstream\n'); push(data); push('\nendstream'); } push('\nendobj\n'); }
    function hex(n) { return ('000' + n.toString(16).toUpperCase()).slice(-4); }
    function cid(ch) { if (!ids.has(ch)) { list.push(ch); ids.set(ch, list.length); } return ids.get(ch); }
    function ustr(s) { return '<FEFF' + String(s).split('').map(function (c) { return hex(c.charCodeAt(0)); }).join('') + '>'; }
    var chain = Promise.resolve(), n = L.pages.length;
    parts.push(new Uint8Array([37, 80, 68, 70, 45, 49, 46, 53, 10, 37, 226, 227, 207, 211, 10])); len = 15;
    obj(1, '<< /Type /Catalog /Pages 2 0 R /Lang (zh-Hant) /ViewerPreferences << /DisplayDocTitle true >> >>');
    obj(2, '<< /Type /Pages /Count ' + n + ' /Kids [' + L.pages.map(function (p, i) { return (10 + i * 3) + ' 0 R'; }).join(' ') + '] >>');
    L.pages.forEach(function (p, i) {
      chain = chain.then(function () { return paintPage(p, L.k); }).then(function (jpg) {
        var id = 10 + i * 3, cs = 'q ' + PW + ' 0 0 ' + PH + ' 0 0 cm /Im0 Do Q\nBT 3 Tr\n';
        p.draw.forEach(function (d) {
          if (d.k !== 't' || !d.t) return;
          var ch = Array.from(d.t), w = d.w || d.size * ch.length * .6;
          cs += '/F0 ' + d.size + ' Tf ' + (w / (ch.length * d.size) * 100).toFixed(2) + ' Tz 1 0 0 1 ' + d.x.toFixed(2) + ' ' + (PH - d.y).toFixed(2) + ' Tm <' + ch.map(function (c) { return hex(cid(c)); }).join('') + '> Tj\n';
        });
        cs = enc.encode(cs + 'ET');
        obj(id, '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ' + PW + ' ' + PH + '] /Resources << /XObject << /Im0 ' + (id + 2) + ' 0 R >> /Font << /F0 4 0 R >> >> /Contents ' + (id + 1) + ' 0 R >>');
        obj(id + 1, '<< /Length ' + cs.length + ' >>', cs);
        obj(id + 2, '<< /Type /XObject /Subtype /Image /Width ' + Math.round(PW * L.k) + ' /Height ' + Math.round(PH * L.k) + ' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ' + jpg.length + ' >>', jpg);
      });
    });
    return chain.then(function () {
      if (list.length > 65000) throw new Error('內容太長');
      var map = '/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def /CMapName /Adobe-Identity-UCS def /CMapType 2 def\n1 begincodespacerange <0000> <FFFF> endcodespacerange\n';
      for (var i = 0; i < list.length; i += 100) { var part = list.slice(i, i + 100); map += part.length + ' beginbfchar\n' + part.map(function (c, j) { return '<' + hex(i + j + 1) + '> <' + c.split('').map(function (u) { return hex(u.charCodeAt(0)); }).join('') + '>'; }).join('\n') + '\nendbfchar\n'; }
      map = enc.encode(map + 'endcmap CMapName currentdict /CMap defineresource pop end end');
      var f = blankFont(), gid = new Uint8Array((list.length + 1) * 2);
      obj(3, '<< /Title ' + ustr(o.title || '文件') + ' /Producer (WARMTH OS)' + (o.ai ? ' /Subject ' + ustr(AI_NOTE) : '') + ' >>');
      obj(4, '<< /Type /Font /Subtype /Type0 /BaseFont /YWBlank /Encoding /Identity-H /DescendantFonts [5 0 R] /ToUnicode 8 0 R >>');
      obj(5, '<< /Type /Font /Subtype /CIDFontType2 /BaseFont /YWBlank /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /FontDescriptor 6 0 R /DW 1000 /CIDToGIDMap 9 0 R >>');
      obj(6, '<< /Type /FontDescriptor /FontName /YWBlank /Flags 4 /FontBBox [0 -200 1000 800] /ItalicAngle 0 /Ascent 800 /Descent -200 /CapHeight 800 /StemV 80 /FontFile2 7 0 R >>');
      obj(7, '<< /Length ' + f.length + ' /Length1 ' + f.length + ' >>', f);
      obj(8, '<< /Length ' + map.length + ' >>', map);
      obj(9, '<< /Length ' + gid.length + ' >>', gid);
      var total = 10 + n * 3, at = len, x = 'xref\n0 ' + total + '\n0000000000 65535 f \n';
      for (var k = 1; k < total; k++) x += ('000000000' + offs[k]).slice(-10) + ' 00000 n \n';
      push(x + 'trailer\n<< /Size ' + total + ' /Root 1 0 R /Info 3 0 R >>\nstartxref\n' + at + '\n%%EOF\n');
      return new Blob(parts, { type: MIME.pdf });
    });
  }

  /* ---------- 預覽 ---------- */
  function inline(rs) {
    return rs.map(function (r) {
      var t = esc(r.t).replace(/\n/g, '<br>');
      if (r.code) t = '<code>' + t + '</code>'; if (r.s) t = '<s>' + t + '</s>'; if (r.i) t = '<em>' + t + '</em>'; if (r.b) t = '<strong>' + t + '</strong>';
      return r.href ? '<u title="' + esc(r.href) + '">' + t + '</u>' : t;
    }).join('');
  }
  function tableHTML(rows, sheet) {
    function show(v, r, c) { if (!sheet || !r) return inline(runs(v)); var f = formula(rows, r, c); return f ? '<span title="=' + esc(f.f) + '">' + esc(String(f.v)) + '</span>' : esc(v); }
    return '<div class="dw-scroll" tabindex="0" role="group" aria-label="表格"><table><thead><tr>' + rows[0].map(function (c, j) { return '<th' + (rows[1] && number(rows[1][j]) !== null ? ' class="n"' : '') + '>' + inline(runs(c)) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rows.slice(1, 301).map(function (r, i) { return '<tr>' + r.map(function (c, j) { return '<td' + (number(c) !== null || FORM.test(String(c).trim()) ? ' class="n"' : '') + '>' + show(c, i + 1, j) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>' + (rows.length > 301 ? '<p class="dw-more">還有 ' + (rows.length - 301) + ' 列，下載後看得到全部</p>' : '');
  }
  function preview(type, src) {
    if (type === 'xlsx' || type === 'csv') {
      var ss = sheets(src);
      return '<div class="dw">' + (ss.length ? ss.map(function (s) { return (type === 'xlsx' ? '<h3>' + esc(s.name) + '</h3>' : '') + tableHTML(s.rows, true); }).join('') : '<p>沒有表格</p>') + '</div>';
    }
    if (type === 'txt' || type === 'html') return '<div class="dw"><pre>' + esc(src) + '</pre></div>';
    var list = '', out = '', bs = blocks(src), n = [];
    bs.forEach(function (b) {
      if (b.k === 'li') {
        if (b.ord) { n.length = b.l + 1; n[b.l] = (n[b.l] || (b.n > 0 ? b.n - 1 : 0)) + 1; }
        list += '<p class="dw-li" style="--l:' + b.l + '"><i aria-hidden="true">' + (b.ord ? n[b.l] + '.' : '•') + '</i><span>' + inline(b.runs) + '</span></p>'; return;
      }
      out += list; list = ''; n = [];
      if (b.k === 'h') out += '<h' + (b.l + 1) + '>' + inline(b.runs) + '</h' + (b.l + 1) + '>';
      else if (b.k === 'quote') out += '<blockquote>' + inline(b.runs) + '</blockquote>';
      else if (b.k === 'code') out += '<pre>' + esc(b.text) + '</pre>';
      else if (b.k === 'hr') out += '<hr>';
      else if (b.k === 'table') out += tableHTML([b.head].concat(b.rows), false);
      else out += '<p>' + inline(b.runs) + '</p>';
    });
    return '<div class="dw">' + out + list + '</div>';
  }

  function make(type, src, o) {
    o = o || {}; src = String(src == null ? '' : src);
    return Promise.resolve().then(function () {
      if (!MIME[type]) throw new Error('不支援這種檔案');
      if (!src.trim()) throw new Error('沒有內容');
      if (src.length > MAX.src) throw new Error('內容太長，上限 ' + MAX.src + ' 字');
      if (type === 'docx') return docx(src, o);
      if (type === 'xlsx') return xlsx(src, o);
      if (type === 'pdf') return pdf(src, o);
      if (type === 'csv') { var s = sheets(src); if (!s.length) throw new Error('沒有可以放進試算表的內容，請給一個表格'); return csvText(s[0].rows); }
      return clean(src);
    }).then(function (b) { return b instanceof Blob ? b : new Blob([b], { type: MIME[type] }); });
  }
  G.YWDocWrite = Object.freeze({ make: make, preview: preview, blocks: blocks, sheets: sheets, parseCSV: parseCSV, guard: guard, safeCSV: safeCSV, csv: csvText, MIME: MIME, MAX: MAX, AI_NOTE: AI_NOTE });
})();
