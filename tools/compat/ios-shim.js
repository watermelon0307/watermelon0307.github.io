/* 舊 iPhone／iPad 相容（iOS 16.3 以前的 Safari 不認得正規表示式的「後顧」(?<=…)／(?<!…)）。
   只在不支援的瀏覽器上生效：建立 RegExp 失敗時，拿掉後顧那一段再試一次（比對會稍微寬鬆，但不會整頁黑掉）。
   這段只能用舊語法寫；由 tools/compat/ios-compat.mjs 放進 index.html 的 <head> 最前面。 */
(function () {
  try { new RegExp('(?<=a)b'); return; } catch (e) { /* 不支援：往下裝 */ }
  var N = window.RegExp;
  function strip(s) {
    var out = '', i = 0, n = s.length, cls = false;
    while (i < n) {
      var c = s.charAt(i);
      if (c === '\\') { out += s.substr(i, 2); i += 2; continue; }
      if (cls) { if (c === ']') cls = false; out += c; i++; continue; }
      if (c === '[') { cls = true; out += c; i++; continue; }
      if (c === '(' && s.charAt(i + 1) === '?' && s.charAt(i + 2) === '<' && (s.charAt(i + 3) === '=' || s.charAt(i + 3) === '!')) {
        var d = 0, k = i, inC = false;
        for (; k < n; k++) {
          var ch = s.charAt(k);
          if (ch === '\\') { k++; continue; }
          if (inC) { if (ch === ']') inC = false; continue; }
          if (ch === '[') { inC = true; continue; }
          if (ch === '(') d++;
          else if (ch === ')') { d--; if (d === 0) break; }
        }
        i = k + 1; continue;
      }
      out += c; i++;
    }
    return out;
  }
  function R(p, f) {
    var src = p;
    if (p instanceof N) { src = p.source; if (f === undefined) f = p.flags; }
    try { return new N(p, f); } catch (e) {
      var t = strip(String(src));
      if (t === String(src)) throw e;
      return new N(t, f);
    }
  }
  R.prototype = N.prototype;
  window.RegExp = R;
})();
