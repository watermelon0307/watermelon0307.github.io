/* 讀檔案裡的文字（角色卡、劇本、聊天記錄匯入共用）→ window.YWDocRead
   - text(file)  → Promise<{ text, kind }>   kind：txt｜json｜docx｜pdf
       .txt／.md／.json／.csv：自動判斷編碼（UTF-8、UTF-16、簡體中文常見的 GBK／GB18030、繁體的 Big5）
       .docx（Word）：解開 zip 讀 word/document.xml，段落、換行、表格都保留成文字
       .pdf：用 vendor/pdfjs（只有選到 PDF 才下載，約 2 MB），逐頁讀文字；掃描成圖片的 PDF 讀不到字會明講
       .doc（舊版 Word）、.pages、.rtf：讀不了，回一句「請另存成 .docx 或 PDF」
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
    if (/\.(doc|pages|rtf|wps)$/.test(n) || t === 'application/msword') return 'old';
    if (/\.zip$/.test(n) || /zip/.test(t)) return 'zip';
    if (/\.json$/.test(n) || t === 'application/json') return 'json';
    if (/\.(png|jpe?g|webp|gif|heic)$/.test(n) || /^image\//.test(t)) return 'image';
    return 'txt';
  }
  function text(file, opt) {
    var k = kindOf(file);
    if (k === 'old') return Promise.reject(new Error('舊版 Word（.doc）、Pages、RTF 讀不了：請另存成 .docx 或 PDF 再匯入'));
    if (k === 'image') return Promise.reject(new Error('這是圖片，不是文字檔'));
    return buf(file).then(function (u8) {
      if (k === 'pdf' || (u8[0] === 0x25 && u8[1] === 0x50 && u8[2] === 0x44 && u8[3] === 0x46)) return pdf(u8, opt && opt.onPage).then(function (t) { return { text: t, kind: 'pdf' }; });
      if (k === 'docx' || (k === 'zip' && u8[0] === 0x50)) {
        if (k === 'zip') return unzip(u8).then(function (z) {
          if (z['word/document.xml']) return docx(u8).then(function (t) { return { text: t, kind: 'docx' }; });
          throw new Error('這是壓縮檔，請先解壓縮再選裡面的檔案');
        });
        return docx(u8).then(function (t) { return { text: t, kind: 'docx' }; });
      }
      var t = decode(u8).replace(/\r\n?/g, '\n');
      return { text: t, kind: /^\s*[{[]/.test(t) ? 'json' : 'txt' };
    });
  }

  window.YWDocRead = { text: text, unzip: unzip, decode: decode, kindOf: kindOf, accept: '.txt,.md,.json,.docx,.pdf,text/plain,application/json,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
})();
