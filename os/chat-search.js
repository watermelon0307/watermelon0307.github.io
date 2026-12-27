// 比對用字串與畫面分離，避免正規化改變原文或標亮位置。
(function () {
  let segmenter;
  function fold(value) {
    return String(value ?? '').normalize('NFKC').toLowerCase()
      .replace(/[ァ-ヶヽヾ]/g, c => String.fromCharCode(c.charCodeAt(0)-96));
  }
  function mark(value, query, escape) {
    const text = String(value ?? ''), needle = fold(query), key = fold(text);
    if (!needle || !key.includes(needle)) return escape(text);
    // No offset map is needed for literal text. Keep grapheme-aware
    // boundaries for surrogate pairs, combining marks and complex scripts.
    if (text===key && /^[\x20-\x7e\n\r\t\u3041-\u3096\u3400-\u9fff]+$/.test(text)) {
      let out='', from=0;
      for (let i=text.indexOf(needle);i>=0;i=text.indexOf(needle,from)) {
        out+=escape(text.slice(from,i))+'<mark>'+escape(text.slice(i,i+needle.length))+'</mark>';
        from=i+needle.length;
      }
      return out+escape(text.slice(from));
    }
    segmenter ??= typeof Intl.Segmenter==='function' && new Intl.Segmenter('ja');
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
  // Start only on an explicit room search. Keep SQLite and the disposable
  // Worker on the signed-in shell so the API and sheet can reuse one build.
  async function prepare(id,signal) {
    if (typeof window==='undefined' || window!==window.top || !window.Worker ||
        typeof id!=='string' || !id || !signal || signal.aborted || document.hidden ||
        window.WarmthFluid?.policy?.preload===false || navigator.connection?.saveData ||
        window.YWIdn?.isCurrent?.()===false) return;
    const db=window.YWVecMemApp?.db;
    if (!db?.raw || db.raw.chatIndex || db.raw.searchClosed) return;
    try {
      const module=await import('./chat-search-index.mjs');
      if (window.YWVecMemApp?.db===db) module.prepare?.(db,id,signal);
    } catch { /* An old cached worker or a blocked import must not break search. */ }
  }
  (typeof window === 'undefined' ? self : window).WarmthSearch = {fold, mark, bind, prepare};
})();
