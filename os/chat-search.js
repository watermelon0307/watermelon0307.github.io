// 比對用字串與畫面分離，避免正規化改變原文或標亮位置。
(function () {
  const segmenter = typeof Intl.Segmenter === 'function' && new Intl.Segmenter('ja');
  function fold(value) {
    return String(value ?? '').normalize('NFKC').toLowerCase()
      .replace(/[ァ-ヶヽヾ]/g, c => String.fromCharCode(c.charCodeAt(0)-96));
  }
  function mark(value, query, escape) {
    const text = String(value ?? ''), needle = fold(query), key = fold(text);
    if (!needle || !key.includes(needle)) return escape(text);
    const boundaries = [];
    let length = 0, pos = 0;
    const units = segmenter ? segmenter.segment(text) : text.match(/(?:[ᄀ-ᄒ][ᅡ-ᅵ][ᆨ-ᇂ]?|.)[\p{M}ﾞﾟ]*/gsu) || [];
    for (const unit of units) {
      const glyph = segmenter ? unit.segment : unit;
      const width = fold(glyph).length;
      for (let j=0; j<width; j++) boundaries[length++] = [pos,pos+glyph.length];
      pos += glyph.length;
    }
    if (length !== key.length) return escape(text);
    let html = '', cursor = 0;
    for (let at=key.indexOf(needle);at>=0;at=key.indexOf(needle,at+needle.length)) {
      const start = boundaries[at][0], end = boundaries[at+needle.length-1][1];
      if (start < cursor) continue;
      html += escape(text.slice(cursor,start)) + '<mark>' + escape(text.slice(start,end)) + '</mark>';
      cursor = end;
    }
    return html + escape(text.slice(cursor));
  }
  function bind(input, submit) {
    let composing = false;
    input.addEventListener('compositionstart',()=>{ composing=true; });
    input.addEventListener('compositionend',()=>{ composing=false; });
    input.addEventListener('keydown',e=>{
      if (e.key !== 'Enter' || composing || e.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      submit();
    });
  }
  (typeof window === 'undefined' ? self : window).WarmthSearch = {fold, mark, bind};
})();
