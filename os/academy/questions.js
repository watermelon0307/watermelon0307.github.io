// One deterministic question bank for lessons, self-assessments and tests.
// No storage, account or model access. Keep the original trial ids and order.
(function(root) {
  'use strict';
  function library(AD={}) {
    function starterUnits(id) { var l = (AD.LANGS || []).filter(function (x) { return x.id === id; })[0]; return l ? l.units || [] : []; }
    function cardOf(it, lv) { return { id: it.id, lv: lv, w: it.w, r: it.r || '', p: it.p || '', m: it.m || '', ex: it.ex ? it.ex[0] || '' : '', exz: it.ex ? it.ex[1] || '' : '', col: it.col || [], syn: it.syn || [], ant: it.ant || [], note: it.note || '', lines: it.lines || null }; }
    function trialBank(id) {
      var units = starterUnits(id), vocab = [];
      units.forEach(function (u) { (u.items || []).forEach(function (it) { if (!it.lines) vocab.push(cardOf(it, u.id)); }); });
      var chs = units.map(function (u, i) { var v = vocab.filter(function (x) { return x.lv === u.id; }); return { id: u.id, n: u.n, sub: v.length + ' 個試讀單字', free: true, vocab: v, q: autoQ(v, vocab), grammar: [], read: [] }; }).filter(function (c) { return c.vocab.length; });
      if(id==='zh'){
        const ch=chs.find(c=>c.id==='zh-idiom');
        const poems=units.flatMap(u=>(u.items||[]).filter(it=>Array.isArray(it.lines)));
        if(ch&&poems.length){
          ch.sub+='、'+poems.length+' 首唐詩';
          ch.read=poems.map(it=>({t:it.r+'〈'+it.w+'〉 · '+it.m,
            ps:it.lines.map((line,i)=>line+(i%2?'。':'，')).join(''),pz:it.note||'',note:true,q:[]}));
        }
      }
      return { id: id, meta: { title: '試讀單字', notice: '這是試讀單字（自編），完整課程還在製作中，開放順序見語言列表下方。', counts: { vocab: vocab.length, q: 0, grammar: 0 } }, vocab: vocab, q: [], chs: chs, trial: true };
    }
    // 試讀語言沒有題庫：用單字做「意思選擇」題
    function autoQ(list, all) {
      return list.map(function (v) {
        var r=rng(v.id), wrong=Array.from(new Set(all.filter(function(x){return x.m && x.m!==v.m;}).map(function(x){return x.m;}))), o=[];
        while(wrong.length && o.length<3) o.push(wrong.splice(Math.floor(r()*wrong.length),1)[0]);
        o.splice(Math.floor(r()*(o.length+1)),0,v.m);
        return { id: 'auto:' + v.id, lv: v.lv, c: 'vocab', q: '「' + v.w + '」的意思是？', o: o, a: o.indexOf(v.m), e: v.w + (v.r ? '（' + v.r + '）' : '') + '：' + v.m, v: v.id };
      }).filter(function (q) { return q.o.length >= 2; });
    }
    function build(id, d) {
      if (d.meta && d.meta.kind === 'course') return buildCourse(id, d);
      var vocab = d.vocab || [], q = d.q || [], X = d.extra || {};
      // 日文：起步教材裡同一個字的搭配、近反義、用法補到詞條上
      var rich = {}; starterUnits(id).forEach(function (u) { (u.items || []).forEach(function (it) { if (it.w && !rich[it.w]) rich[it.w] = it; }); });
      if(id==='ja')vocab=vocab.map(function(v){
        var r=rich[v.w];
        return r?{...v,col:r.col||[],syn:r.syn||[],ant:r.ant||[],note:r.note||''}:v;
      });
      var chs = [];
      function ch(o) { o.vocab = o.vocab || []; o.q = o.q || []; o.grammar = o.grammar || []; o.read = o.read || []; chs.push(o); }
      function passages(list) { var m = {}, out = []; list.filter(function (x) { return x.c === 'reading' && x.ps; }).forEach(function (x) { if (!m[x.ps]) { m[x.ps] = { ps: x.ps, pz: x.pz || '', t: x.t || '', q: [] }; out.push(m[x.ps]); } m[x.ps].q.push(x); }); return out; }
      if (id === 'ja') {
        var kana = starterUnits('ja').filter(function (u) { return u.kana; }), kv = [];
        kana.forEach(function (u) { (u.items || []).forEach(function (it) { kv.push(cardOf(it, 'intro')); }); });
        ch({ id: 'intro', n: '入門・假名與發音', sub: '平假名、片假名、濁音、拗音、音拍', free: true, vocab: kv, q: q.filter(function (x) { return x.lv === 'intro'; }) });
        ['N5', 'N4', 'N3', 'N2', 'N1'].forEach(function (lv, i) {
          var ql = q.filter(function (x) { return x.lv === lv; });
          ch({ id: lv, n: lv + ({ N5: '・日常基礎', N4: '・生活會話', N3: '・日常生活', N2: '・社會與職場', N1: '・評論與抽象' })[lv], sub: '', free: i === 0, vocab: vocab.filter(function (v) { return v.lv === lv; }), q: ql,
            grammar: ql.filter(function (x) { return x.c === 'grammar'; }).map(function (x) { return { id: x.id, pat: x.t || '', e: x.e, ex: x.full || '', exz: x.tr || '', q: x }; }), read: passages(ql) });
        });
        ch({ id: 'special', n: '專門課程', sub: '敬語、授受、關西方言、動漫日語、擬聲擬態', vocab: [], q: q.filter(function (x) { return x.lv === 'special'; }) });
      } else if (id === 'ko') {
        var al = (X.alphabet || []).map(function (a) { return { id: a.id, lv: 0, w: a.jamo, r: a.romanization, p: a.kind, m: a.kind + '「' + a.romanization + '」', ex: '', exz: '' }; });
        var ph = (X.phonology || []).map(function (p, i) { return { id: 'KO-P-' + i, lv: 0, w: p.ko, r: '[' + p.pronunciationHangul + ']', p: '音變・' + p.rule, m: p.explanationZh, ex: '', exz: '' }; });
        ch({ id: 'L0', n: '入門・字母與音變', sub: '母音、子音、收音、緊音化等音變規則', free: true, vocab: al.concat(ph), q: q.filter(function (x) { return x.lv === 0; }) });
        var gram = d.grammar || [];
        for (var lv = 1; lv <= 6; lv++) {
          (function (lv) {
            var ql = q.filter(function (x) { return x.lv === lv && x.c !== 'special'; });
            var rd = (X.reading || []).filter(function (r) { return r.level === lv; }).map(function (r) { return { ps: r.passageKo, pz: '', t: r.id, q: ql.filter(function (x) { return x.c === 'reading' && x.ps===r.passageKo; }) }; });
            ch({ id: 'L' + lv, n: lv + ' 級・' + ['', '入門生活', '日常進階', '社會日常', '公共議題', '學術論述', '高階專業'][lv], sub: '', free: lv === 1, vocab: vocab.filter(function (v) { return v.lv === lv; }), q: ql,
              grammar: gram.filter(function (g) { return g.lv === lv; }).map(function (g) { return { id: g.id, pat: g.pat, e: g.e, ex: g.ex, exz: g.exz, q: q.filter(function (x) { return x.g === g.id; })[0] || null }; }), read: rd });
          })(lv);
        }
        var sp = X.specialty || [];
        ch({ id: 'special', n: '專門課程', sub: '敬語、半語、釜山方言、網路用語、韓劇、偶像訪談、正式郵件', vocab: sp.map(function (s) { return { id: s.id, lv: 'special', w: s.context, r: '', p: s.topic, m: '回答：' + s.modelAnswer, ex: s.modelAnswer, exz: s.explanationZh }; }), q: q.filter(function (x) { return x.c === 'special'; }) });
      }
      return { id: id, meta: d.meta || {}, vocab: vocab, q: q, chs: chs, writing: X.writing || null };
    }

    // 課程格式（tools/academy/build.py 編出來的）：入門（字母與發音）＋各等級。
    // 「意思選擇、看中文選字、例句填空」三種題由單字與例句出題；用單字 id 當亂數種子，同一題每次的選項都一樣
    function hash(s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
    function rng(seed) { var a = hash(seed) || 1; return function () { a = a + 0x6D2B79F5 | 0; var t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
    function mcq(id, v, c, qq, right, cand, e, r, hint) {
      var seen = Object.create(null), pool = []; seen[right] = 1;
      cand.forEach(function (x) { if (x && !seen[x]) { seen[x] = 1; pool.push(x); } });
      if (pool.length < 3) return null;
      var o = []; while (o.length < 3) o.push(pool.splice(Math.floor(r() * pool.length), 1)[0]);
      o.splice(Math.floor(r() * 4), 0, right);
      var q = { id: id, lv: v.lv, c: c, t: v.t || '', q: qq, o: o, a: o.indexOf(right), e: e, v: v.id };
      if (hint) q.hint = hint;
      return q;
    }
    const similarUses=[['咸','皆','具'],['及','越'],['惟','獨'],['孰','何'],['以','當','或']];
    function courseQ(list, zhOnly, lang) {
      var out = [];
      list.forEach(function (v) {
        var r = rng(v.id), other = list.filter(function (x) { return x.id !== v.id && x.m !== v.m && x.w !== v.w; });
        var near = other.filter(function (x) { return x.p === v.p; }), pool = near.length >= 3 ? near : other;
        // A loose idiom cloze can have several acceptable completions.
        // Keep same-theme contrasts in the authored questions. For a classical
        // word, supply the actual passage instead of treating it as monosemous.
        var meaning='「' + v.w + '」的意思是？', wording='哪一個是「' + v.m + '」？';
        var gap=v.cx, hint=v.exz && !zhOnly ? v.exz : '提示：' + v.m;
        if(zhOnly){
          var outside=other.filter(function(x){return x.t!==v.t;});
          // These uses can share a gloss even in different works.
          var group=v.lv==='WY' && similarUses.find(function(xs){return xs.includes(v.w);});
          if(group)outside=outside.filter(function(x){return !group.includes(x.w);});
          var samePart=outside.filter(function(x){return x.p===v.p;});
          if(outside.length>=3)pool=samePart.length>=3?samePart:outside;
          if(v.lv==='WY'){
            meaning=v.ex+'　這裡的「'+v.w+'」是什麼意思？';
            wording='在〈'+v.t+'〉中，哪個字詞讀作「'+v.r+'」，表示「'+v.m+'」？';
            gap='按原文填入「'+v.m+'」的用字。'+v.cx;
          }else if(v.lv==='TS'){
            meaning=v.ex+'　「'+v.w+'」在這裡寫的是什麼？';
            wording='哪一句詩詞的意思是「'+v.m+'」？';
            gap='按詩詞原文填空。'+v.cx;
          }else{
            gap='依「'+v.m+'」的意思填入成語。'+v.cx;
          }
          hint='';
        }else if(lang==='yue' && v.r){
          // A direct translation often contains the very same written word.
          hint='按粵拼「'+v.r+'」填空';
        }
        var e = v.w + (v.r ? '（' + v.r + '）' : '') + '：' + v.m + (v.ex ? '\n' + v.ex + (v.exz ? '　' + v.exz : '') : '');
        out.push(mcq('m:' + v.id, v, 'vocab', meaning, v.m, pool.map(function (x) { return x.m; }), e, r));
        out.push(mcq('w:' + v.id, v, 'vocab2', wording, v.w, pool.map(function (x) { return x.w; }), e, r));
        if (v.cz) out.push(mcq('c:' + v.id, v, 'cloze', gap, v.cz, pool.map(function (x) { return x.cz; }), e, r, hint));
      });
      return out.filter(Boolean);
    }
    function buildCourse(id, d) {
      // Student and exam projections can share one verified document.
      // Expand clozes and reading links on private copies.
      var vocab = (d.vocab || []).map(v=>({...v})), q = (d.q || []).map(v=>({...v}));
      var X = d.extra || {}, M = d.meta || {}, chs = [], allQ = q.slice();
      vocab.forEach(function (v) { var m = /\[([^\[\]]+)\]/.exec(v.ex || ''); if (m) { v.cz = m[1]; v.cx = v.ex.replace(m[0], '＿＿＿'); v.ex = v.ex.replace(m[0], m[1]); } });
      (X.reading || []).forEach(function (r) { q.forEach(function (x) { if (x.rd === r.id) { x.ps = r.ps; x.pz = r.pz; } }); });
      function gramOf(lv) { return (d.grammar || []).filter(function (g) { return g.lv === lv; }).map(function (g) { return { id: g.id, pat: g.pat, e: g.e, ex: g.ex, exz: g.exz, q: q.filter(function (x) { return x.g === g.id; })[0] || null, key: g.id }; }); }
      if (M.intro && (X.alphabet || []).length) {
        chs.push({ id: 'intro', n: M.intro.n, sub: M.intro.sub || '', free: true, vocab: X.alphabet.map(function (a) { return { id: a.id, lv: 'intro', w: a.w, r: a.r, p: '字母與發音', m: a.m, ex: a.ex, exz: a.exz }; }),
          q: q.filter(function (x) { return x.lv === 'intro'; }), grammar: gramOf('intro'), read: [], talk: [] });
      }
      (M.levels || []).forEach(function (lv) {
        var vs = vocab.filter(function (v) { return v.lv === lv.id; }), aq = courseQ(vs, M.zhOnly, id);
        allQ = allQ.concat(aq);
        chs.push({ id: lv.id, n: lv.n, sub: '', hint: lv.sub || '', free: !!lv.free, vocab: vs, q: aq.concat(q.filter(function (x) { return x.lv === lv.id; })), grammar: gramOf(lv.id),
          read: (X.reading || []).filter(function (r) { return r.lv === lv.id; }).map(function (r) { return { id: r.id, t: r.t, ps: r.ps, pz: r.pz, q: q.filter(function (x) { return x.rd === r.id; }) }; }),
          talk: (X.dialogs || []).filter(function (t) { return t.lv === lv.id; }) });
      });
      return { id: id, meta: M, vocab: vocab, q: allQ, chs: chs, writing: null, course: true };
    }
    function cardCount(id,entry) {
      const regular=entry.cards||entry.vocab||entry.alpha||0;
      if(id==='ko')return regular;
      const starter=starterUnits(id).filter(u=>id!=='ja'||u.kana);
      return regular+starter.reduce((n,u)=>n+(u.items||[]).filter(x=>!x.lines).length,0);
    }
    function lessons(id,doc) {
      const bank=build(id,doc);
      if(!bank.course)return bank;
      // Keep old cards and resume records reachable. They retain exactly
      // their former ids and choices, and don't inflate the published count.
      const trial=trialBank(id);
      for(const ch of trial.chs){
        ch.legacy=true;
        ch.n='試讀單字 · '+ch.n;
        bank.chs.push(ch);
      }
      return bank;
    }
    return Object.freeze({build,lessons,starterUnits,trialBank,cardCount});
  }
  // On a partial update, refuse mixed question and answer versions.
  async function read(response,id,entry) {
    if(!response.ok)throw new Error('教材下載失敗（'+response.status+'）');
    const text=(await response.text()).replace(/\r\n/g,'\n');
    if(!entry || text.length>1500000)throw new Error('教材格式不正確');
    const hash=await root.crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
    const digest=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
    if(entry.digest!==digest)throw new Error('教材版本已更新，請重新連線並整理頁面');
    const doc=JSON.parse(text);
    if(!doc?.meta||doc.meta.lang!==id||!Array.isArray(doc.q))throw new Error('教材格式不正確');
    return doc;
  }
  const value=Object.freeze({library,read});
  if(typeof module==='object'&&module.exports)module.exports=value;
  else Object.defineProperty(root,'YWQuestions',{value});
})(globalThis);
