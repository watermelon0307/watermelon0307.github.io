// 比對用字串與畫面分離，避免正規化改變原文或標亮位置。
(function () {
  // A fragment gives the browser a fresh module identity but preserves
  // the canonical public URL for offline reuse and release verification.
  // Share only the imported code. The authenticated finder, database,
  // cursors and active search results stay with the current local profile.
  let catalogCode,attempt=0;
  function catalog(){
    if(!catalogCode){
      const path='./finder/catalog.mjs';
      catalogCode=import(attempt?path+'#retry-'+attempt:path).catch(error=>{
        catalogCode=null; ++attempt; throw error;
      });
    }
    return catalogCode;
  }
  // Yield to input and painting without accumulating nested timer delays
  // in WebKit. Nothing on the channel is persisted or sent to a frame.
  function nextTask(waitingForWorker=false){
    // scheduler.yield() boosts its continuation above the module's load
    // event in Chromium. While a lookup is waiting on that download, give
    // normal tasks a chance to run before reading another batch of rows.
    if(!waitingForWorker && !loadingIndex && globalThis.scheduler?.yield)return globalThis.scheduler.yield();
    return new Promise(resolve=>{
      try{
        const {port1,port2}=new MessageChannel();
        port1.onmessage=()=>{port1.close();port2.close();resolve();};
        port2.postMessage(0);
      }catch{setTimeout(resolve,0);}
    });
  }
  // One versioned definition serves both the lazy search module and its
  // classic worker. This object never owns rows, lookups or user state.
  // Keep the original single-page codec for previews and older workers.
  // Only a returned directory with format 2 uses four masks per page.
  const BLOCK=512, WORDS=1024;
  function pair(a,b) { return Math.imul((a<<16)|b,0x9e3779b1); }
  function triple(ab,c) { return (ab+Math.imul(c,0x85ebca77))>>>17; }
  function addText(bits,at,text,mask=WORDS-1) {
    // Carry the pair forward. Read each UTF-16 unit once, without a
    // lookahead branch on every position in a multi-megabyte archive.
    if (text.length<2) return;
    let b=text.charCodeAt(1), ab=pair(text.charCodeAt(0),b);
    for (let i=2;i<text.length;i++) {
      const c=text.charCodeAt(i), p=ab>>>17, t=triple(ab,c);
      bits[at+((p>>>5)&mask)]|=1<<(p&31);
      bits[at+((t>>>5)&mask)]|=1<<(t&31);
      ab=pair(b,c);
      b=c;
    }
    const last=ab>>>17;
    bits[at+((last>>>5)&mask)]|=1<<(last&31);
  }
  // Return only confirmed misses. A stale or unsupported worker returns null
  // so the caller falls back to the ordinary bounded scan.
  function exclusions({format,lo,hi,bits},needle,slices=false) {
    const length=Math.ceil((hi-lo+1)/BLOCK);
    if ((format!==1 && format!==2) || !Number.isSafeInteger(lo) || !Number.isSafeInteger(hi) ||
        !(bits instanceof Uint32Array) || length<1 || length>300 || bits.length!==length*WORDS ||
        typeof needle!=='string' || needle.length<2) return null;
    if (format===1) return slices ? null : filterBlocks(bits,needle,length);
    // One 4 KiB page still covers 512 rowids. Independent 1 KiB masks
    // line up with the 128-row SQL reads. A worker can only omit a whole
    // page if *all four* slices prove that the term is absent.
    const parts=filterBlocks(bits,needle,length*4,WORDS/4);
    if (slices) return parts;
    const skip=new Uint8Array(length);
    for(let j=0,i=0;j<length;j++,i+=4)
      skip[j]=parts[i]&parts[i+1]&parts[i+2]&parts[i+3];
    return skip;
  }
  // Preview pages use an ordered SQL cursor, not a worker rowid range.
  // An incomplete hint is never enough to bypass the authoritative scan.
  function missesPage(bits,needle) {
    return bits instanceof Uint32Array && bits.length===WORDS &&
      typeof needle==='string' && needle.length>=2 && filterBlocks(bits,needle,1)[0]===1;
  }
  function missesSlices(bits,needle) {
    return bits instanceof Uint32Array && bits.length===WORDS &&
      typeof needle==='string' && needle.length>=2 && filterBlocks(bits,needle,4,WORDS/4).every(Boolean);
  }
  function filterBlocks(bits,needle,length,words=WORDS) {
    const skip=new Uint8Array(length);
    // A prefix is sufficient to prove absence, not presence.
    for (let i=1;i<Math.min(needle.length,65);i++) {
      const ab=pair(needle.charCodeAt(i-1),needle.charCodeAt(i));
      const p=ab>>>17;
      const t=i+1<needle.length ? triple(ab,needle.charCodeAt(i+1)) : p;
      const pi=(p>>>5)&(words-1), ti=(t>>>5)&(words-1);
      for (let j=0,at=0;j<length;j++,at+=words)
        if (!(bits[at+pi]&(1<<(p&31))) || !(bits[at+ti]&(1<<(t&31)))) skip[j]=1;
      if (length===1 && skip[0]) break;
    }
    return skip;
  }
  const blocks=Object.freeze({format:1, BLOCK, WORDS, pair, triple, exclusions, addText, missesPage, missesSlices});
  let segmenter;
  function fold(value) {
    const text=String(value ?? '');
    // An already folded page only needs one check. Never skip combining
    // marks, compatibility ideographs, kana or case-sensitive text.
    if (text.length>=512 && !/[^\x00-\x40\x5b-\x7f\u3001\u3002\u3008-\u3011\u3400-\u4dbf\u4e00-\u9fff]/.test(text))
      return text;
    return text.normalize('NFKC').toLowerCase()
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
  // The local keepsakes setting counts Unicode code points. Avoid showing
  // the results of an invisible prefix after a long phrase is pasted.
  function limitNotice(q,kind='') {
    const max=kind?40:60;
    if (q.length<=max || q.length<=max*2 && Array.from(q).length<=max) return '';
    const language=globalThis.WarmthI18n?.lang?.();
    return ({
      'zh-Hans':'请将关键词缩短到 '+max+' 个字以内。',
      ja:'検索語は'+max+'文字以内にしてください。',
      ko:'검색어를 '+max+'자 이내로 줄여 주세요.',
      en:'Shorten your search to '+max+' characters or fewer.'
    })[language] || '請將關鍵字縮短到 '+max+' 個字以內。';
  }
  function bind(input, submit) {
    let composing = false;
    input.addEventListener('compositionstart',()=>{ composing=true; });
    input.addEventListener('compositionend',()=>{ composing=false; });
    input.addEventListener('blur',()=>{ composing=false; });
    input.addEventListener('keydown',e=>{
      if (e.key !== 'Enter' || composing || e.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      if (!e.repeat) submit();
    });
  }
  // Share code, never a database or query. A rejected dynamic import stays
  // rejected for the life of the document. A retry needs a fresh URL.
  let indexCode,loadingIndex,waitUntil,attempts=0,retryIndexAt=0,transfers=0;
  function online(){retryIndexAt=0;}
  function loadIndex(){
    const path='./chat-search-index.mjs';
    // A fragment gives a rejected module a fresh identity. When a timed
    // out transfer is still in flight Chromium can join that same download
    // despite the fragment. Only that case needs a distinct request URL.
    const source=attempts?path+(transfers?'?resume=':'#retry-')+attempts:path;
    transfers++;
    let timer;
    // Let slow public assets finish in the background. Interactive
    // callers share a shorter deadline, including subsequent inbox rooms.
    const started=performance.now();
    waitUntil=started+180;
    const deadline=new Promise(resolve=>{timer=setTimeout(()=>resolve(null),1500);});
    const ready=import(source).then(module=>{
      if(typeof module.findPositions!=='function')return null;
      globalThis.removeEventListener?.('online',online);
      // Only the first usable import counts, even when an earlier request
      // finally arrives after a retry. Do not count each waiting reader.
      if (!indexCode) {
        indexCode=module;
        try { globalThis.WarmthFluid?.note?.('search-load',performance.now()-started); }
        catch { /* Optional local metrics cannot break search. */ }
      }
      return indexCode;
    },()=>null).finally(()=>{transfers--;});
    loadingIndex=Promise.race([ready,deadline]).then(module=>{
      clearTimeout(timer);
      loadingIndex=null;
      if(!indexCode){
        retryIndexAt=Date.now()+Math.min(30000,1000*2**Math.min(5,attempts));
        attempts++;
        globalThis.addEventListener?.('online',online,{once:true});
      }
      return module;
    });
    return loadingIndex;
  }
  function indexModule(signal,background=false){
    if(signal?.aborted)return null;
    if(indexCode)return indexCode;
    if(Date.now()<retryIndexAt)return null;
    const pending=loadingIndex||loadIndex();
    const remaining=waitUntil-performance.now();
    if(!background && remaining<=0)return null;
    return new Promise(resolve=>{
      let timer;
      const finish=module=>{
        clearTimeout(timer);
        signal?.removeEventListener('abort',cancel);
        resolve(module);
      };
      const cancel=()=>finish(null);
      signal?.addEventListener('abort',cancel,{once:true});
      if(!background)timer=setTimeout(cancel,remaining);
      pending.then(finish);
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
      const module=await indexModule(signal,true);
      if (module && !signal.aborted && window.YWVecMemApp?.db===db && owner===db.raw && epoch===owner.chatSearchEpoch)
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
      const ready=import(moduleMiss?path+'#retry-'+moduleMiss:path).catch(error=>{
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
  (typeof window === 'undefined' ? self : window).WarmthSearch = {
    fold, mark, excerpt, bind, limitNotice, prepare, indexModule, catalog, nameMatcher, nextTask, blocks,
    get loadedIndex() { return indexCode; }
  };
})();
