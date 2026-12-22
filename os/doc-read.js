/* 讀檔案裡的文字（角色卡、劇本、聊天記錄匯入共用）→ window.YWDocRead
   - text(file)  → Promise<{ text, kind }>   kind：txt｜json｜docx｜xlsx｜pdf
       .txt／.md／.json／.csv、程式碼：自動判斷編碼（UTF-8、UTF-16、簡體中文常見的 GBK／GB18030、繁體的 Big5）
       .docx（Word）：解開 zip 讀 word/document.xml，段落、換行、表格都保留成文字
       .xlsx（Excel）：每一張工作表一段，列＝一行、欄用 Tab 隔開；日期格照日期寫出來，公式取上次算好的結果
       .pdf：用 vendor/pdfjs（只有選到 PDF 才下載，約 2 MB），逐頁讀文字；掃描成圖片的 PDF 讀不到字會明講
       .doc（舊版 Word）、.xls、.ppt、.pages、.rtf：讀不了，回一句該另存成什麼
       其他二進位檔（影片、安裝檔…）：明講不是文字檔，不會讀出一堆亂碼
   - unzip(file, want) → Promise<{ [路徑]: Uint8Array }>   want(路徑) 回 true 的才解（DeepSeek 匯出包用）
   全部在這台裝置上處理，檔案不會上傳。 */
(function () {
  'use strict';
  if (window.YWDocRead) return;
  var here = (document.currentScript && document.currentScript.src) || location.href;
  var url = function (p) { return new URL(p, here).href; };
  var MAX = 40 * 1024 * 1024;

  var once = {};
  function script(src) {
    return once[src] || (once[src] = new Promise(function (ok, no) {
      var s = document.createElement('script'); s.src = src; s.async = true;
      s.onload = function () { ok(); }; s.onerror = function () { delete once[src]; no(new Error('載入失敗，請確認網路後再試一次')); };
      document.head.appendChild(s);
    }));
  }
  function fflate() { return window.fflate ? Promise.resolve(window.fflate) : script(url('../vendor/fflate/fflate.umd.js')).then(function () { return window.fflate; }); }

  function buf(file) {
    if (file.size > MAX) return Promise.reject(new Error('檔案太大（上限 40 MB）'));
    return file.arrayBuffer().then(function (b) { return new Uint8Array(b); });
  }

  // ---------- 文字編碼 ----------
  function decode(u8) {
    if (u8[0] === 0xEF && u8[1] === 0xBB && u8[2] === 0xBF) return new TextDecoder('utf-8').decode(u8.subarray(3));
    if (u8[0] === 0xFF && u8[1] === 0xFE) return new TextDecoder('utf-16le').decode(u8.subarray(2));
    if (u8[0] === 0xFE && u8[1] === 0xFF) return new TextDecoder('utf-16be').decode(u8.subarray(2));
    try { return new TextDecoder('utf-8', { fatal: true }).decode(u8); } catch (e) { /* 不是 UTF-8 */ }
    // 不是 UTF-8：簡體（GB18030）和繁體（Big5）都試，挑看起來比較像中文的
    var best = '', score = -1;
    ['gb18030', 'big5'].forEach(function (enc) {
      try {
        var t = new TextDecoder(enc).decode(u8), bad = (t.match(/�/g) || []).length, han = (t.match(/[一-鿿]/g) || []).length;
        var s = han - bad * 20;
        if (s > score) { score = s; best = t; }
      } catch (e) { /* 這台瀏覽器沒有這種編碼 */ }
    });
    return best || new TextDecoder('utf-8').decode(u8);
  }

  // ---------- ZIP ----------
  function unzip(file, want) {
    return Promise.all([fflate(), file instanceof Uint8Array ? file : buf(file)]).then(function (x) {
      var F = x[0], u8 = x[1];
      if (!(u8[0] === 0x50 && u8[1] === 0x4B)) throw new Error('這不是 zip 檔');
      try { return F.unzipSync(u8, { filter: function (f) { return !want || want(f.name); } }); }
      catch (e) { throw new Error('壓縮檔解不開（可能壞掉了，或用了加密）'); }
    });
  }

  // ---------- Word（.docx） ----------
  function xmlText(s) {
    return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
      .replace(/&#x([0-9a-f]+);/gi, function (m, h) { return String.fromCodePoint(parseInt(h, 16)); })
      .replace(/&#(\d+);/g, function (m, d) { return String.fromCodePoint(+d); }).replace(/&amp;/g, '&');
  }
  function docx(u8) {
    return unzip(u8, function (n) { return n === 'word/document.xml'; }).then(function (z) {
      var x = z['word/document.xml'];
      if (!x) throw new Error('這個 Word 檔裡找不到內文');
      var xml = new TextDecoder('utf-8').decode(x);
      var body = (xml.match(/<w:body[\s\S]*<\/w:body>/) || [xml])[0];
      var out = [];
      body.split(/<\/w:p>/).forEach(function (p) {
        var line = '';
        p.replace(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\/>|<w:br\/>|<w:cr\/>|<\/w:tc>/g, function (m, t) {
          if (t != null) line += xmlText(t);
          else if (m === '<w:tab/>' || m === '</w:tc>') line += '\t';
          else line += '\n';
          return m;
        });
        out.push(line.replace(/\t+$/, ''));
      });
      return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    });
  }

  // ---------- Excel（.xlsx） ----------
  var XMAX = 3000000;   // 一本最多讀出這麼多字，避免整本資料庫把頁面卡住
  function attr(tag, name) { var m = tag.match(new RegExp('(?:^|\\s)' + name + '="([^"]*)"')); return m ? xmlText(m[1]) : ''; }
  function runs(x) {   // <t>…</t> 接起來；日文注音（<rPh>）不算內容
    var o = ''; x.replace(/<(?:\w+:)?rPh[\s\S]*?<\/(?:\w+:)?rPh>/g, '').replace(/<(?:\w+:)?t(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?t>/g, function (m, t) { o += xmlText(t); return m; }); return o;
  }
  function colOf(ref) { var n = 0, i = 0, c; for (; i < ref.length; i++) { c = ref.charCodeAt(i); if (c < 65 || c > 90) break; n = n * 26 + c - 64; } return n - 1; }
  // 哪些儲存格格式是日期／時間：內建編號＋自訂格式字串裡有年月日時分
  function dateStyles(xml) {
    var fmt = {}, out = [];
    xml.replace(/<(?:\w+:)?numFmt\s([^>]*)>/g, function (m, a) { fmt[attr(a, 'numFmtId')] = attr(a, 'formatCode'); return m; });
    ((xml.match(/<(?:\w+:)?cellXfs[\s\S]*?<\/(?:\w+:)?cellXfs>/) || [''])[0]).replace(/<(?:\w+:)?xf\s([^>]*)>/g, function (m, a) {
      var id = +attr(a, 'numFmtId'), f = fmt[id], kind = '';
      if (f != null) {
        f = f.replace(/"[^"]*"|\\.|\[[^\]]*\]|_./g, '').toLowerCase();
        if (/[yd]/.test(f)) kind = /h|s/.test(f) ? 'dt' : 'd'; else if (/h|s/.test(f)) kind = 't';
      } else if ((id >= 14 && id <= 17) || (id >= 27 && id <= 31) || id === 36 || (id >= 50 && id <= 58)) kind = 'd';
      else if (id === 22) kind = 'dt'; else if ((id >= 18 && id <= 21) || (id >= 32 && id <= 35) || (id >= 45 && id <= 47)) kind = 't';
      out.push(kind); return m;
    });
    return out;
  }
  function dateText(v, kind, d1904) {
    var n = parseFloat(v); if (!isFinite(n) || n < 0 || n > 2958466) return v;
    var p = function (x) { return (x < 10 ? '0' : '') + x; };
    var d = new Date(Math.round((n + (d1904 ? 1462 : 0) - 25569) * 86400) * 1000);
    var hm = p(d.getUTCHours()) + ':' + p(d.getUTCMinutes()) + (d.getUTCSeconds() ? ':' + p(d.getUTCSeconds()) : '');
    if (kind === 't') return hm;
    return d.getUTCFullYear() + '-' + p(d.getUTCMonth() + 1) + '-' + p(d.getUTCDate()) + (kind === 'dt' ? ' ' + hm : '');
  }
  function xlsx(u8) {
    return unzip(u8, function (n) { return /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|styles\.xml|worksheets\/[^/]+\.xml)$/.test(n); }).then(function (z) {
      var get = function (n) { return z[n] ? new TextDecoder('utf-8').decode(z[n]) : ''; };
      var wb = get('xl/workbook.xml'); if (!wb) throw new Error('這個 Excel 檔裡找不到工作表');
      var rel = {}, shared = [], dates = dateStyles(get('xl/styles.xml')), d1904 = /date1904="(1|true)"/.test(wb), out = [], size = 0, cut = false;
      get('xl/_rels/workbook.xml.rels').replace(/<Relationship\s([^>]*)>/g, function (m, a) { rel[attr(a, 'Id')] = attr(a, 'Target').replace(/^\/?(xl\/)?/, 'xl/'); return m; });
      get('xl/sharedStrings.xml').replace(/<(?:\w+:)?si(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?si>|<(?:\w+:)?si\/>/g, function (m, x) { shared.push(runs(x || '')); return m; });
      var sheets = [];
      wb.replace(/<(?:\w+:)?sheet\s([^>]*)>/g, function (m, a) { sheets.push({ n: attr(a, 'name'), f: rel[attr(a, 'r:id') || attr(a, '\\w+:id')], hid: /hidden/i.test(attr(a, 'state')) }); return m; });
      sheets.forEach(function (s) {
        if (cut) return;
        var x = get(s.f || ''), rows = [], last = 0;
        x.replace(/<(?:\w+:)?row(\s[^>]*[^/>]|)>([\s\S]*?)<\/(?:\w+:)?row>/g, function (m, ra, body) {
          if (cut) return m;
          var cells = [], next = 0;
          body.replace(/<(?:\w+:)?c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?c>)/g, function (mm, a, inner) {
            a = a || ''; var ref = attr(a, 'r'), at = ref ? colOf(ref) : next, t = attr(a, 't'), v = '';
            if (at < 0 || at > 16383) at = next; next = at + 1;
            if (inner) {
              if (t === 'inlineStr') v = runs(inner);
              else {
                v = xmlText((inner.match(/<(?:\w+:)?v(?:\s[^>]*)?>([\s\S]*?)<\/(?:\w+:)?v>/) || ['', ''])[1]);
                if (t === 's') v = shared[+v] || ''; else if (t === 'b') v = v === '1' ? 'TRUE' : 'FALSE';
                else if (v && (!t || t === 'n') && dates[+attr(a, 's')]) v = dateText(v, dates[+attr(a, 's')], d1904);
                else if (v && (!t || t === 'n') && /\.\d{12,}/.test(v)) v = String(+(+v).toPrecision(12));   // 0.30000000000000004 → 0.3
              }
            }
            if (v) cells[at] = v.replace(/\s*\n\s*/g, ' ').replace(/\t/g, ' ');
            return mm;
          });
          var line = ''; for (var i = 0; i < cells.length; i++) line += (i ? '\t' : '') + (cells[i] || '');
          if (line) { var no = +attr(ra, 'r') || last + 1; if (rows.length && no > last + 1) rows.push(''); last = no; rows.push(line); size += line.length + 1; if (size > XMAX) cut = true; }
          return m;
        });
        if (rows.length) out.push('【工作表：' + (s.n || '未命名') + (s.hid ? '（隱藏）' : '') + '】\n' + rows.join('\n'));
      });
      if (!out.length) throw new Error('這個 Excel 檔是空的，或內容是圖表、圖片，讀不到文字');
      return out.join('\n\n') + (cut ? '\n\n（表格太大，後面的列沒有讀）' : '');
    });
  }

  // ---------- 不是文字的檔案 ----------
  function isBinary(u8) {
    if ((u8[0] === 0xFF && u8[1] === 0xFE) || (u8[0] === 0xFE && u8[1] === 0xFF)) return false;
    var n = Math.min(u8.length, 8192), bad = 0;
    for (var i = 0; i < n; i++) if (u8[i] === 0 || (u8[i] < 9) || (u8[i] > 13 && u8[i] < 27)) bad++;
    return n > 0 && bad / n > 0.02;
  }

  // ---------- PDF ----------
  var pdfLib = null;
  function pdfjs() {
    if (!pdfLib) {
      pdfLib = import(url('../vendor/pdfjs/pdf.min.mjs')).then(function (m) {
        m.GlobalWorkerOptions.workerSrc = url('../vendor/pdfjs/pdf.worker.min.mjs');
        return m;
      }, function (e) { pdfLib = null; throw new Error('PDF 讀取工具載入失敗，請確認網路後再試一次'); });
    }
    return pdfLib;
  }
  function pdf(u8, onPage) {
    return pdfjs().then(function (m) {
      return m.getDocument({ data: u8, cMapUrl: url('../vendor/pdfjs/cmaps/'), cMapPacked: true, isEvalSupported: false, disableFontFace: true, useSystemFonts: false }).promise;
    }).then(function (doc) {
      var n = Math.min(doc.numPages, 300), pages = [], i = 0;
      function next() {
        if (i >= n) return Promise.resolve();
        i++;
        return doc.getPage(i).then(function (pg) { return pg.getTextContent(); }).then(function (tc) {
          var line = '', lines = [], lastY = null;
          tc.items.forEach(function (it) {
            if (typeof it.str !== 'string') return;
            var y = it.transform ? Math.round(it.transform[5]) : null;
            if (lastY !== null && y !== null && Math.abs(y - lastY) > 2) { lines.push(line); line = ''; }
            line += it.str; if (it.hasEOL) { lines.push(line); line = ''; y = null; }
            lastY = y;
          });
          if (line) lines.push(line);
          pages.push(lines.join('\n'));
          if (onPage) try { onPage(i, n); } catch (e) { /* 略過 */ }
          return next();
        });
      }
      return next().then(function () {
        try { doc.destroy(); } catch (e) { /* 略過 */ }
        var t = pages.join('\n\n').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
        if (!t) throw new Error('這個 PDF 讀不到文字（可能是掃描成圖片的）：可以截圖改用「貼上文字」，或用有文字的版本');
        return t;
      });
    }, function (e) {
      if (e && /password/i.test(e.name + ' ' + e.message)) throw new Error('這個 PDF 有密碼，請先解除密碼再匯入');
      throw e && /載入失敗/.test(e.message) ? e : new Error('這個 PDF 讀不出來（可能壞掉了）');
    });
  }

  function kindOf(file) {
    var n = String(file.name || '').toLowerCase(), t = String(file.type || '');
    if (/\.pdf$/.test(n) || t === 'application/pdf') return 'pdf';
    if (/\.docx$/.test(n) || /officedocument\.wordprocessingml/.test(t)) return 'docx';
    if (/\.xls[xm]$/.test(n) || /officedocument\.spreadsheetml/.test(t)) return 'xlsx';
    if (/\.(doc|pages|rtf|wps)$/.test(n) || t === 'application/msword') return 'old';
    if (/\.(xls|et|numbers)$/.test(n) || t === 'application/vnd.ms-excel' && !/\.csv$/.test(n)) return 'oldx';
    if (/\.(pptx?|dps|key)$/.test(n) || /presentation/.test(t)) return 'slides';
    if (/\.zip$/.test(n) || /zip/.test(t)) return 'zip';
    if (/\.json$/.test(n) || t === 'application/json') return 'json';
    if (/\.(png|jpe?g|webp|gif|heic)$/.test(n) || /^image\//.test(t)) return 'image';
    return 'txt';
  }
  function text(file, opt) {
    var k = kindOf(file);
    if (k === 'old') return Promise.reject(new Error('舊版 Word（.doc）、Pages、RTF 讀不了：請另存成 .docx 或 PDF 再匯入'));
    if (k === 'oldx') return Promise.reject(new Error('舊版 Excel（.xls）、Numbers 讀不了：請另存成 .xlsx、CSV 或 PDF 再匯入'));
    if (k === 'slides') return Promise.reject(new Error('簡報檔讀不了：請匯出成 PDF 再匯入'));
    if (k === 'image') return Promise.reject(new Error('這是圖片，不是文字檔'));
    return buf(file).then(function (u8) {
      if (k === 'pdf' || (u8[0] === 0x25 && u8[1] === 0x50 && u8[2] === 0x44 && u8[3] === 0x46)) return pdf(u8, opt && opt.onPage).then(function (t) { return { text: t, kind: 'pdf' }; });
      if (k === 'docx' || (k === 'zip' && u8[0] === 0x50)) {
        if (k === 'zip') return unzip(u8).then(function (z) {
          if (z['word/document.xml']) return docx(u8).then(function (t) { return { text: t, kind: 'docx' }; });
          if (z['xl/workbook.xml']) return xlsx(u8).then(function (t) { return { text: t, kind: 'xlsx' }; });
          throw new Error('這是壓縮檔，請先解壓縮再選裡面的檔案');
        });
        return docx(u8).then(function (t) { return { text: t, kind: 'docx' }; });
      }
      if (k === 'xlsx') return xlsx(u8).then(function (t) { return { text: t, kind: 'xlsx' }; });
      if (isBinary(u8)) throw new Error('這個檔案不是文字，讀不出內容');
      var t = decode(u8).replace(/\r\n?/g, '\n');
      return { text: t, kind: /^\s*[{[]/.test(t) ? 'json' : 'txt' };
    });
  }

  window.YWDocRead = { max: MAX, text: text, unzip: unzip, decode: decode, kindOf: kindOf, accept: '.txt,.md,.json,.docx,.pdf,text/plain,application/json,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
})();
