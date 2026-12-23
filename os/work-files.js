/* 工作區共用零件（虛擬檔案、聊天檔案卡、確認卡共用，用到才載入）→ window.YWWork
   - describe(row)            → 名稱、種類、大小這些顯示用的資料
   - preview(row, get)        → Promise<{ html, text, image, note, blob }>   get(路徑) 回 Response；html 全部跳脫過
   - text(row, get)           → Promise<文字>：Word、Excel、PDF 用 os/doc-read.js 在這台裝置讀；圖片回空字串
   - blob(row, get)           → Promise<Blob>：下載或另外開啟用
   - diff(舊, 新)             → { html, add, del }：逐行比較，只留有變的地方和前後兩行
   - save(name, blob)         → 下載
   row 是 /api/core/files/:id 回來的那一列；kind 是 file 時 body 是一張收據 { url, bytes, mime, ext, src }。
   src 有值＝這份檔案是由內容產生的（os/doc-write.js），預覽和修改都用原本的內容，不用拆檔。 */
(function () {
  'use strict';
  if (window.YWWork) return;
  var here = (document.currentScript && document.currentScript.src) || location.href;
  var url = function (p) { return new URL(p, here).href; };
  function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function size(n) { n = +n || 0; return n >= 1048576 ? (n / 1048576).toFixed(1) + ' MB' : n >= 1024 ? Math.round(n / 1024) + ' KB' : n + ' B'; }
  function ext(name) { var m = /\.([a-z0-9]{1,8})$/i.exec(String(name || '')); return m ? m[1].toLowerCase() : ''; }

  var once = {};
  function script(src, name) {
    if (window[name]) return Promise.resolve(window[name]);
    return once[src] || (once[src] = new Promise(function (ok, no) {
      var s = document.createElement('script'); s.src = url(src); s.async = true;
      s.onload = function () { delete once[src]; if (window[name]) ok(window[name]); else no(new Error('文件工具沒有載入，請再試一次')); };
      s.onerror = function () { delete once[src]; s.remove(); no(new Error('文件工具載入失敗，請確認網路後再試一次')); };
      document.head.appendChild(s);
    }));
  }
  function writer() { return script('doc-write.js', 'YWDocWrite'); }
  function reader() { return script('doc-read.js', 'YWDocRead'); }
  function style() {
    if (document.querySelector('link[data-yww]')) return;
    var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = url('work-files.css'); l.setAttribute('data-yww', ''); document.head.appendChild(l);
  }

  var TONE = { pdf: 'pdf', docx: 'word', doc: 'word', xlsx: 'sheet', xlsm: 'sheet', xls: 'sheet', csv: 'sheet', html: 'code', htm: 'code', json: 'code', js: 'code', css: 'code', png: 'image', jpg: 'image', jpeg: 'image', webp: 'image', gif: 'image' };
  var LABEL = { pdf: 'PDF', word: 'Word', sheet: '表格', code: '程式碼', image: '圖片', text: '文字' };
  function receipt(row) { try { var b = JSON.parse(row.body); return b && /^\/uploads\/wf_[\w]+\.[a-z0-9]+$/i.test(b.url) ? b : null; } catch (e) { return null; } }
  function describe(row) {
    var b = row.kind === 'file' && row.body ? receipt(row) : null, e = ext(row.title) || (b && b.ext) || (row.kind === 'text' ? 'txt' : '');
    var tone = TONE[e] || 'text';
    return { ext: e, tone: tone, label: LABEL[tone], badge: (e || 'TXT').slice(0, 4).toUpperCase(), bytes: b ? b.bytes : row.bytes || row.size || 0, made: !!(b && b.src != null) };
  }
  function blob(row, get) {
    if (row.kind !== 'file') {
      var e = ext(row.title), type = { html: 'text/html', htm: 'text/html', csv: 'text/csv', json: 'application/json', md: 'text/markdown' }[e] || 'text/plain';
      return Promise.resolve(new Blob([(e === 'csv' ? '\uFEFF' : '') + row.body], { type: type + ';charset=utf-8' }));
    }
    var b = receipt(row);
    if (!b) return Promise.reject(new Error('這個檔案的資料壞了'));
    return get(b.url).then(function (r) {
      if (!r.ok) throw new Error('原檔不在這台裝置上（可能是從別的裝置同步來的，或備份時沒有帶到）');
      return r.blob();
    }).then(function (x) { return new Blob([x], { type: b.mime }); });
  }
  function text(row, get) {
    if (row.kind !== 'file') return Promise.resolve(row.body);
    var b = receipt(row), d = describe(row);
    if (b && b.src != null) return Promise.resolve(b.src);
    if (d.tone === 'image') return Promise.resolve('');
    return Promise.all([reader(), blob(row, get)]).then(function (x) { return x[0].text(new File([x[1]], row.title, { type: x[1].type })); }).then(function (r) { return r.text; });
  }
  // os/doc-read.js 讀出來的試算表：【工作表：名稱】開頭，欄用 Tab 隔開
  function grid(t) {
    var out = '', name = '', rows = [];
    function flush() {
      if (!rows.length) return;
      var w = Math.min(60, Math.max.apply(null, rows.map(function (r) { return r.length; })));
      out += (name ? '<h3>' + esc(name) + '</h3>' : '') + '<div class="dw-scroll" tabindex="0" role="group" aria-label="' + esc(name || '表格') + '"><table><tbody>' + rows.slice(0, 200).map(function (r) {
        var h = ''; for (var i = 0; i < w; i++) h += '<td' + (/^-?[\d,.]+%?$/.test(r[i] || '') ? ' class="n"' : '') + '>' + esc(r[i] || '') + '</td>'; return '<tr>' + h + '</tr>';
      }).join('') + '</tbody></table></div>' + (rows.length > 200 ? '<p class="dw-more">還有 ' + (rows.length - 200) + ' 列，下載後看得到全部</p>' : '');
      rows = [];
    }
    String(t).split('\n').forEach(function (l) { var m = /^【工作表：(.+)】$/.exec(l); if (m) { flush(); name = m[1]; } else if (l) rows.push(l.split('\t')); });
    flush();
    return '<div class="dw">' + out + '</div>';
  }
  function plain(t, mono) { return '<div class="dw"><pre' + (mono ? ' class="mono"' : '') + '>' + esc(t.slice(0, 60000)) + '</pre>' + (t.length > 60000 ? '<p class="dw-more">後面還有 ' + (t.length - 60000).toLocaleString() + ' 字，下載後看得到全部</p>' : '') + '</div>'; }
  function preview(row, get) {
    style();
    var d = describe(row), b = row.kind === 'file' ? receipt(row) : null;
    if (b && b.src != null) return writer().then(function (D) { return { html: D.preview(d.ext, b.src), text: b.src, note: d.ext === 'pdf' || d.ext === 'docx' ? '這是內容預覽，下載後的分頁和字型會依你的裝置而定。' : '' }; });
    if (row.kind === 'text') {
      if (d.ext === 'md' || d.ext === 'csv') return writer().then(function (D) { return { html: row.body.trim() ? D.preview(d.ext, row.body) : '', text: row.body }; });
      return Promise.resolve({ html: row.body ? plain(row.body, d.tone === 'code') : '', text: row.body });
    }
    if (d.tone === 'image') return blob(row, get).then(function (x) { return { html: '', text: '', image: URL.createObjectURL(x), blob: x }; });
    return text(row, get).then(function (t) { return { html: d.tone === 'sheet' ? grid(t) : plain(t, d.tone === 'code'), text: t, note: '這裡只顯示讀得到的文字，下載後看得到原本的排版。' }; });
  }

  /* ---------- 新舊差異 ---------- */
  function diff(a, b) {
    style();
    a = String(a).replace(/\r\n?/g, '\n'); b = String(b).replace(/\r\n?/g, '\n');
    var A = a === '' ? [] : a.split('\n'), B = b === '' ? [] : b.split('\n'), s = 0, e = 0, ops = [], add = 0, del = 0;
    while (s < A.length && s < B.length && A[s] === B[s]) s++;
    while (e < A.length - s && e < B.length - s && A[A.length - 1 - e] === B[B.length - 1 - e]) e++;
    var x = A.slice(s, A.length - e), y = B.slice(s, B.length - e), n = x.length, m = y.length, i, j;
    A.slice(0, s).forEach(function (l) { ops.push([' ', l]); });
    if (n * m > 4e6) { x.forEach(function (l) { ops.push(['-', l]); }); y.forEach(function (l) { ops.push(['+', l]); }); }
    else {
      var w = m + 1, T = new Uint32Array((n + 1) * w);
      for (i = n - 1; i >= 0; i--) for (j = m - 1; j >= 0; j--) T[i * w + j] = x[i] === y[j] ? T[(i + 1) * w + j + 1] + 1 : Math.max(T[(i + 1) * w + j], T[i * w + j + 1]);
      for (i = j = 0; i < n || j < m;) {
        if (i < n && j < m && x[i] === y[j]) { ops.push([' ', x[i]]); i++; j++; }
        else if (i < n && (j >= m || T[(i + 1) * w + j] >= T[i * w + j + 1])) ops.push(['-', x[i++]]);
        else ops.push(['+', y[j++]]);
      }
    }
    A.slice(A.length - e).forEach(function (l) { ops.push([' ', l]); });
    var show = new Uint8Array(ops.length);
    ops.forEach(function (o, k) { if (o[0] === ' ') return; if (o[0] === '+') add++; else del++; for (var q = Math.max(0, k - 2); q <= Math.min(ops.length - 1, k + 2); q++) show[q] = 1; });
    var html = '', skip = 0, lines = 0;
    function gap() { if (skip) html += '<div class="dg">… ' + skip + ' 行沒有變 …</div>'; skip = 0; }
    ops.forEach(function (o, k) {
      if (!show[k]) { skip++; return; }
      if (lines++ > 600) return;
      gap();
      html += '<div class="' + (o[0] === '+' ? 'da' : o[0] === '-' ? 'dd' : 'dc') + '"><i aria-label="' + (o[0] === '+' ? '新增' : o[0] === '-' ? '刪除' : '') + '">' + (o[0] === ' ' ? '' : o[0] === '-' ? '−' : '+') + '</i><span>' + (esc(o[1]) || '&nbsp;') + '</span></div>';
    });
    if (lines > 600) html += '<div class="dg">改動太多，後面 ' + (lines - 600) + ' 行沒有列出來</div>'; else gap();
    return { html: '<div class="dw-diff" tabindex="0" role="group" aria-label="新舊差異">' + html + '</div>', add: add, del: del };
  }
  function save(name, b) {
    var u = URL.createObjectURL(b), a = document.createElement('a');
    a.download = String(name).replace(/[\\/:*?"<>|]/g, '-'); a.href = u; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(u); }, 60000);
  }
  window.YWWork = Object.freeze({ describe: describe, receipt: receipt, preview: preview, text: text, blob: blob, diff: diff, save: save, size: size, ext: ext, esc: esc, writer: writer, reader: reader, style: style });
})();
