// 比對用字串與畫面分離，避免正規化改變原文或標亮位置。
(function () {
  // Share only the imported code. The authenticated finder, database,
  // cursors and active search results stay with the current local profile.
  let catalogCode,attempt=0;
  function catalog(){
    if(!catalogCode){
      const path='./finder/catalog.mjs';
      catalogCode=import(attempt?path+'?retry='+attempt:path).catch(error=>{
        catalogCode=null; ++attempt; throw error;
      });
    }
    return catalogCode;
  }
  // Yield to input and painting without accumulating nested timer delays
  // in WebKit. Nothing on the channel is persisted or sent to a frame.
  function nextTask(){
    if(globalThis.scheduler?.yield)return globalThis.scheduler.yield();
    return new Promise(resolve=>{
      try{
        const {port1,port2}=new MessageChannel();
        port1.onmessage=()=>{port1.close();port2.close();resolve();};
        port2.postMessage(0);
      }catch{setTimeout(resolve,0);}
    });
  }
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
  // Only the drawer requests an excerpt. Keep the source untouched and
  // return clipping flags separately: added punctuation must never match.
  function excerpt(value, query) {
    const text=String(value??'');
    if (text.length<=38) return {text,clip:0};
    const needle=fold(query), key=needle ? fold(text) : '';
    let at=needle ? key.indexOf(needle) : -1;
    if (at>0 && key!==text && (key.length!==text.length || fold(text.slice(at,at+needle.length))!==needle)) {
      // NFKC may expand a ligature or compose several code points. Locate
      // the first matching source glyph without a per-character offset map.
      let lo=0,hi=text.length;
      while (hi>lo+1) {
        const mid=Math.floor((lo+hi)/2);
        if (fold(text.slice(0,mid)).length<=at) lo=mid;
        else hi=mid;
      }
      at=lo;
    }
    let start=Math.max(0,at-12);
    let end=Math.min(text.length,start+Math.max(128,needle.length*3+32));
    if (!start && end===text.length) return {text,clip:0};
    // Most rows only need code-unit offsets. For emoji, marks and complex
    // scripts use a grapheme boundary at either end of the preview.
    if (!/^[\x20-\x7e\n\r\t\u3041-\u3096\u3400-\u9fff]+$/.test(text)) {
      segmenter ??= typeof Intl.Segmenter==='function' && new Intl.Segmenter('ja');
      const segments=segmenter && segmenter.segment(text);
      if (segments?.containing) {
        if (start) {
          const head=segments.containing(start);
          const next=head.index+head.segment.length;
          start=next<=at ? next : head.index;
        }
        if (end<text.length) {
          const tail=segments.containing(end);
          end=tail.index>Math.max(start,at) ? tail.index : tail.index+tail.segment.length;
        }
      } else {
        // Even a WebView without Segmenter must not split a surrogate pair.
        if (start && /[\uDC00-\uDFFF]/.test(text[start])) start--;
        if (end<text.length && /[\uDC00-\uDFFF]/.test(text[end])) end--;
      }
    }
    return {text:text.slice(start,end),clip:(start?1:0)|(end<text.length?2:0)};
  }
  function bind(input, submit) {
    let composing = false;
    input.addEventListener('compositionstart',()=>{ composing=true; });
    input.addEventListener('compositionend',()=>{ composing=false; });
    input.addEventListener('keydown',e=>{
      if (e.key !== 'Enter' || composing || e.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      if (!e.repeat) submit();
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
    const owner=db?.raw, epoch=owner?.chatSearchEpoch;
    if (!owner || owner.chatIndex || owner.searchClosed) return;
    try {
      const module=await import('./chat-search-index.mjs');
      if (window.YWVecMemApp?.db===db && owner===db.raw && epoch===owner.chatSearchEpoch)
        module.prepare?.(db,id,signal);
    } catch { /* An old cached worker or a blocked import must not break search. */ }
  }
  // No IME dictionary at boot. Callers get a local scorer, a promise while
  // its public assets load, or null for plain text / a transient failure.
  let buildMatcher,starting,retryAt=0,moduleMiss=0;
  function nameMatcher(value) {
    if (typeof value!=='string'||value.length<2||value.length>128) return null;
    const term=value.normalize('NFKD').toLowerCase().replace(/u[\u0308:]/g,'v')
      .replace(/[\u0300\u0301\u0304\u030c\s·'’\-]/gu,'');
    if(!/^[a-z]{2,64}$/.test(term))return null;
    if(buildMatcher)return buildMatcher(term);
    if(!starting){
      if(Date.now()<retryAt)return null;
      let timer;
      const wait=new Promise(resolve=>{timer=setTimeout(()=>resolve(null),3000);});
      const path='./finder/pinyin.mjs';
      const ready=import(moduleMiss?path+'?retry='+moduleMiss:path).catch(error=>{
        ++moduleMiss; throw error;
      }).then(async m=>{
        const dict=await m.prepare();
        return q=>m.compile(dict,q);
      });
      starting=Promise.race([wait,ready]).catch(()=>null).then(make=>{
        clearTimeout(timer); starting=null;
        if(make)buildMatcher=make;
        else retryAt=Date.now()+5000;
        return make;
      });
    }
    return starting.then(make=>make?make(term):null);
  }
  (typeof window === 'undefined' ? self : window).WarmthSearch = {fold, mark, excerpt, bind, prepare, catalog, nameMatcher, nextTask};
})();
