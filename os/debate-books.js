/* 餘溫 DEBATE CLUB · 歷史檔案館（每場一冊：封面、辯題與陣容、逐字稿、論證地圖、評審報告、筆記）與個人能力中心 The Thinker */
(function () {
  'use strict';
  const DC = window.DC, R = DC.room;
  const { $, $$, esc, pad } = DC;
  const V = (DC.views = DC.views || {});
  const A = DC.act;
  const I = (n, c) => DC.I(n, c);
  const SZ = (x) => (x === 'aff' ? '正方' : x === 'neg' ? '反方' : '平手');

  // ================= 檔案館 =================
  V.archives = {
    scene: () => 'archives',
    html() {
      const idx = DC.store.index();
      let h = DC.top({ back: '大廳', kicker: 'THE ARCHIVES · ' + idx.length + (idx.length === 1 ? ' VOLUME' : ' VOLUMES'), title: '檔案館' });
      h += '<main class="dc-scroll ar"><div class="ar-head"><h1 class="dc-display dc-hero">The <i>Archives.</i></h1><p>每一場辯論都裝訂成一冊：封面、辯題、陣容、逐字稿、論證地圖、評審報告與你的筆記。</p></div>';
      if (!idx.length) {
        h += '<div class="shelf empty"><div class="shelf-row"><span class="bk ghost" style="--h:186px;--w:44px"></span><span class="bk ghost" style="--h:204px;--w:38px"></span><span class="bk ghost" style="--h:172px;--w:50px"></span></div><div class="shelf-board"></div></div><div class="dc-empty"><p>檔案館還沒有收藏。</p><p>完成第一場辯論、公布評審結果後，它會被裝訂成冊，放上這座書架。</p><button type="button" class="dc-btn p" data-a="new">開新辯論' + I('next') + '</button></div></main>';
        return h;
      }
      h += '<div class="shelf"><div class="shelf-row" role="list">' + idx.map((x, i) => {
        const hgt = 176 + (x.chars % 5) * 9, w = 38 + Math.min(20, Math.round((x.chars || 1000) / 260));
        return '<button type="button" class="bk ' + (x.winner || 'draw') + '" role="listitem" style="--h:' + hgt + 'px;--w:' + w + 'px" data-a="vol" data-id="' + x.id + '" aria-label="第 ' + x.no + ' 冊：' + esc(x.title) + '"><i class="bk-band" aria-hidden="true"></i><span class="bk-t">' + esc(x.title.replace(/[？?]$/, '')) + '</span><span class="bk-no mono">' + pad(x.no, 3) + '</span></button>';
      }).join('') + (idx.length < 5 ? [[188, 42], [204, 36], [174, 48], [196, 40]].slice(0, 5 - idx.length).map((g) => '<span class="bk ghost" style="--h:' + g[0] + 'px;--w:' + g[1] + 'px" aria-hidden="true"></span>').join('') + '<span class="shelf-cap" aria-hidden="true">下一冊<br>等你來寫</span>' : '') + '</div><div class="shelf-board"></div></div>';
      h += '<ol class="ar-index">' + idx.map((x) => '<li><button type="button" data-a="vol" data-id="' + x.id + '"><span class="mono ar-no">VOL.' + pad(x.no, 3) + '</span><span class="ar-t"><b>' + esc(x.title) + '</b><small>' + DC.dateStr(x.at) + ' · ' + esc(x.format) + ' · ' + esc((x.cast || []).slice(0, 4).join('、')) + (x.demo ? ' · 示範' : '') + '</small></span><span class="ar-w ' + (x.winner || 'draw') + '">' + (x.winner && x.winner !== 'draw' ? DC.mark(x.winner) : '') + SZ(x.winner) + (x.winner && x.winner !== 'draw' ? '勝' : '') + '</span></button></li>').join('') + '</ol>';
      return h + '</main>';
    },
  };
  A.vol = (el) => DC.go('volume', { vol: el.dataset.id, page: 0 });

  // ================= 檔案冊 =================
  const PAGES = [['cover', '封面'], ['lineup', '辯題與陣容'], ['script', '逐字稿'], ['atlas', '論證地圖'], ['report', '評審報告'], ['notes', '筆記與收藏']];
  V.volume = {
    scene: () => 'archives',
    html() {
      const s = DC.store.volume(DC.ui.vol);
      DC.volS = s;
      if (!s) return DC.top({ back: '檔案館', act: 'to-arch' }) + '<p class="dc-empty">找不到這一冊。</p>';
      let h = DC.top({ back: '檔案館', act: 'to-arch', kicker: 'VOL. ' + pad(s.no, 3) + ' · ' + DC.dateStr(s.createdAt), title: '檔案冊' });
      h += '<div class="book" id="book" tabindex="0" aria-label="檔案冊，左右滑動翻頁">' + PAGES.map((p, i) => '<section class="pg pg-' + p[0] + '" aria-label="第 ' + (i + 1) + ' 頁：' + p[1] + '"><div class="pg-in dc-scroll">' + page(s, p[0]) + '</div><footer class="pg-f"><span class="mono">VOL.' + pad(s.no, 3) + '</span><span>' + p[1] + '</span><span class="mono">' + (i + 1) + ' / ' + PAGES.length + '</span></footer></section>').join('') + '</div>';
      h += '<nav class="book-dots" aria-label="頁面">' + PAGES.map((p, i) => '<button type="button" data-a="bpage" data-v="' + i + '" aria-label="' + p[1] + '" aria-current="' + (i === (DC.ui.page || 0)) + '"><i></i><span>' + p[1] + '</span></button>').join('') + '</nav>';
      h += '<footer class="book-bar"><button type="button" data-a="rp-start">' + I('replay') + '<span>重看</span></button><button type="button" data-a="md">' + I('export') + '<span>匯出 Markdown</span></button><button type="button" data-a="vdel">' + I('trash') + '<span>刪除</span></button></footer>';
      return h;
    },
    mount() {
      const b = $('#book');
      if (!b) return;
      const go = DC.ui.page || 0;
      b.scrollLeft = go * b.clientWidth;
      let t = 0;
      b.addEventListener('scroll', () => { clearTimeout(t); t = setTimeout(() => { const i = Math.round(b.scrollLeft / b.clientWidth); if (i !== DC.ui.page) { DC.ui.page = i; $$('.book-dots button').forEach((x, k) => x.setAttribute('aria-current', k === i)); DC.store.write(DC.store.KEY.ui, DC.ui); } }, 90); }, { passive: true });
    },
  };
  function page(s, k) {
    const m = s.motion, v = s.verdict;
    if (k === 'cover') {
      return '<div class="cv"><small class="mono">WARMTH DEBATE ARCHIVE</small><span class="cv-no mono">VOL.<b>' + pad(s.no, 3) + '</b></span><div class="cv-rule"></div><h2>' + DC.tw(m.title) + '</h2><p class="cv-meta">' + DC.dateStr(s.createdAt, true) + ' · ' + esc(s.format) + ' ' + (s.style === 'brief' ? '精簡賽制' : '正式賽制') + (s.reverse ? ' · 反轉辯論' : '') + '</p>' +
        (v ? DC.sealHtml(v) : '') + '<p class="cv-cast">' + R.debaterKeys(s).map((k) => esc((R.who(s, k) || {}).name || '')).join(' · ') + '</p>' + (s.demo ? '<p class="cv-demo">示範模式 · 示範腳本與規則評分</p>' : '') + '<p class="cv-hint">左右滑動翻頁 →</p></div>';
    }
    if (k === 'lineup') {
      let h = '<div class="pg-h"><small>THE MOTION</small><b>辯題與陣容</b></div><p class="lu-m">' + DC.tw(m.title) + '</p>';
      h += '<dl class="lu-sides"><div class="aff"><dt>' + DC.mark('aff') + '正方 AFFIRMATIVE</dt><dd>' + esc(m.aff) + '</dd></div><div class="neg"><dt>' + DC.mark('neg') + '反方 NEGATIVE</dt><dd>' + esc(m.neg) + '</dd></div></dl>';
      h += '<div class="pg-h sm"><small>THE BENCH</small><b>陣容</b></div><ul class="lu-seats"><li>' + DC.face(R.who(s, 'host'), 30) + '<span><b>' + esc((R.who(s, 'host') || {}).name || '') + '</b><small>主持</small></span></li>' +
        R.debaterKeys(s).map((k) => '<li class="' + k.slice(0, 3) + '">' + DC.face(R.who(s, k), 30) + '<span><b>' + esc((R.who(s, k) || {}).name || '') + '</b><small>' + DC.mark(k.slice(0, 3)) + SZ(k.slice(0, 3)) + R.roleOf(s, k).zh + '</small></span></li>').join('') + '</ul>';
      h += '<div class="pg-h sm"><small>RULES</small><b>規則</b></div><ul class="lu-rules mono"><li>立論 ' + DC.mmss(s.rules.t.const) + '</li>' + (s.style === 'formal' ? '<li>質詢 ' + DC.mmss(s.rules.t.cx) + '</li>' : '') + '<li>自由 ' + DC.mmss(s.rules.t.free) + '</li><li>結辯 ' + DC.mmss(s.rules.t.close) + '</li><li>評審 ' + s.judges.length + '</li></ul>';
      return h;
    }
    if (k === 'script') return '<div class="pg-h"><small>TRANSCRIPT</small><b>逐字稿</b></div><p class="pg-tip">每一段的標題旁有「從這段重看」。</p>' + DC.scriptHtml(s, s.entries, false, { replay: true });
    if (k === 'atlas') return '<div class="pg-h"><small>ARGUMENT ATLAS</small><b>論證地圖</b></div>' + DC.atlasHtml(s, s.entries, { w: 306 });
    if (k === 'report') return '<div class="pg-h"><small>ADJUDICATION</small><b>評審報告</b></div>' + (v ? '<div class="rp-sum">' + DC.sealHtml(v) + '<p>' + (v.winner === 'draw' ? '平手' : SZ(v.winner) + '勝') + ' · 評審 <span class="mono">' + v.votes.aff + ' : ' + v.votes.neg + '</span>' + (v.best ? ' · 最佳辯手 ' + esc(v.best) : '') + '</p></div>' : '') + DC.reportHtml(s, true);
    if (k === 'notes') {
      const vz = (x) => ({ aff: '正方', neg: '反方', undecided: '未決定' }[x] || '沒有投票');
      let h = '<div class="pg-h"><small>NOTES</small><b>筆記與收藏</b></div>';
      h += '<div class="nt-b"><small>辯論中的筆記</small>' + (s.notes ? '<p>' + esc(s.notes) + '</p>' : '<p class="nt-none">這場沒有寫筆記。</p>') + '</div>';
      ['aff', 'neg'].forEach((x) => { const n = s.prep[x] && s.prep[x].notes; if (n) h += '<div class="nt-b"><small>' + DC.mark(x) + SZ(x) + '準備室私人筆記</small><p>' + esc(n) + '</p></div>'; });
      h += '<div class="nt-b"><small>收藏的論點</small>' + ((s.saved || []).length ? '<ul class="saved-l">' + s.saved.map((x) => '<li>' + DC.mark(x.side) + '<span>「' + esc(x.text) + '」<small>' + esc(x.name) + '</small></span></li>').join('') + '</ul>' : '<p class="nt-none">這場沒有收藏論點。</p>') + '</div>';
      h += '<div class="nt-b"><small>觀眾投票（與評審分開）</small><p>賽前 ' + vz(s.preVote) + ' → 賽後 ' + vz(s.postVote) + '</p></div>';
      return h;
    }
    return '';
  }
  A['to-arch'] = () => DC.go('archives');
  A.bpage = (el) => { const b = $('#book'); if (!b) return; const i = +el.dataset.v; DC.ui.page = i; b.scrollTo({ left: i * b.clientWidth, behavior: DC.reduced() ? 'auto' : 'smooth' }); $$('.book-dots button').forEach((x, k) => x.setAttribute('aria-current', k === i)); };
  A['rp-start'] = () => {
    const s = DC.store.volume(DC.ui.vol);
    if (!s) return;
    if (DC.S && DC.S.stage === 'chamber') { DC.toast('有一場辯論正在進行，先結束它再重看'); return; }
    R.replay(s);
    R.E.paused = false;
    DC.go('chamber', { chTab: 'stage' });
  };
  A.md = () => {
    const s = DC.store.volume(DC.ui.vol);
    if (!s) return;
    const md = R.markdown(s);
    DC._md = { text: md, name: 'debate-vol-' + pad(s.no, 3) + '.md' };
    DC.sheet(DC.sheetHead('EXPORT · MARKDOWN', '匯出這一冊') + '<div class="dc-sbody"><pre class="md-pre">' + esc(md) + '</pre><div class="dc-row2"><button type="button" class="dc-btn" data-a="md-copy">複製全文</button><button type="button" class="dc-btn p" data-a="md-dl">' + I('export') + '下載 .md</button></div></div>');
  };
  A['md-dl'] = () => {
    const d = DC._md; if (!d) return;
    try {
      const url = URL.createObjectURL(new Blob([d.text], { type: 'text/markdown;charset=utf-8' }));
      const a = document.createElement('a'); a.href = url; a.download = d.name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      DC.toast('已下載 ' + d.name);
    } catch (e) { DC.toast('這個瀏覽器不能直接下載，請改用「複製全文」'); }
  };
  A['md-copy'] = () => {
    const d = DC._md; if (!d) return;
    const done = () => DC.toast('已複製到剪貼簿');
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(d.text).then(done, () => fallbackCopy(d.text, done));
    else fallbackCopy(d.text, done);
  };
  function fallbackCopy(t, done) { const ta = document.createElement('textarea'); ta.value = t; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (e) { DC.toast('複製失敗'); } ta.remove(); }
  A.vdel = () => {
    const s = DC.store.volume(DC.ui.vol);
    if (!s) return;
    DC.sheet(DC.sheetHead('REMOVE VOLUME', '刪除這一冊？') + '<div class="dc-sbody"><p class="dc-p">「' + esc(s.motion.title) + '」（VOL.' + pad(s.no, 3) + '）的逐字稿、論證地圖、評審報告與筆記都會刪掉，不能復原。收藏過的論點會留在能力中心。</p><div class="dc-row2"><button type="button" class="dc-btn" data-a="sheet-close">留著</button><button type="button" class="dc-btn bad" data-a="vdel-ok">刪除這一冊</button></div></div>');
  };
  A['vdel-ok'] = () => { DC.store.delVolume(DC.ui.vol); DC.ui.vol = null; DC.go('archives'); DC.toast('已刪除這一冊'); };

  // ================= 能力中心 =================
  const DZ = { clarity: '清晰', reasoning: '推理', evidence: '證據', relevance: '相關', response: '回應', delivery: '表達' };
  function stats() {
    const idx = DC.store.index(), vols = idx.map((x) => DC.store.volume(x.id)).filter(Boolean), saved = DC.store.saved();
    let ms = vols.reduce((a, v) => a + (v.elapsed || 0), 0);
    if (DC.S && DC.S.stage !== 'archived' && idx.every((x) => x.id !== DC.S.id)) ms += DC.S.elapsed || 0;
    const spoke = vols.reduce((a, v) => a + v.entries.filter((e) => e.seat === 'user' && !e.skipped && e.text).length, 0);
    const cats = {};
    vols.forEach((v) => { const k = v.motion.catZh || '自訂辯題'; cats[k] = (cats[k] || 0) + 1; });
    // 你站過的那一方：評審對那一方各面向的平均（只用有你參與的場次）
    const mine = vols.filter((v) => R.userSide(v) && v.verdict);
    const dim = {};
    mine.forEach((v) => { const side = R.userSide(v); Object.keys(DZ).forEach((d) => { dim[d] = dim[d] || []; dim[d].push(v.verdict.avg[side][d]); }); });
    const advice = [];
    mine.slice(0, 4).forEach((v) => { const side = R.userSide(v); v.judges.forEach((j) => { const t = j.result && j.result.advice && j.result.advice[side]; if (t && !advice.some((x) => x.t === t)) advice.push({ t, no: v.no }); }); });
    const votes = vols.filter((v) => v.preVote && v.postVote && v.preVote !== 'undecided' && v.postVote !== 'undecided');
    const shift = votes.filter((v) => v.preVote !== v.postVote).length;
    const agree = vols.filter((v) => v.postVote && v.verdict && v.postVote === v.verdict.winner).length;
    return { vols, idx, saved, ms, spoke, cats, mine, dim, advice, votes, shift, agree };
  }
  function hours(ms) { const m = Math.round(ms / 60000); return m < 60 ? { n: m, u: '分鐘' } : { n: (m / 60).toFixed(1), u: '小時' }; }
  V.profile = {
    scene: () => 'profile',
    html() {
      const st = stats(), hr = hours(st.ms);
      let h = DC.top({ back: '大廳', kicker: 'THE THINKER', title: '能力中心' });
      h += '<main class="dc-scroll pf"><div class="pf-head"><h1 class="dc-display dc-hero">The <i>Thinker.</i></h1><p>這裡只整理你練習過什麼、想過什麼。不替你打分數，也不比較誰比較聰明；沒有連續天數，想來就來。</p></div>';
      h += '<div class="pf-stats"><div><b class="mono">' + st.vols.length + '</b><small>場次<br>SESSIONS</small></div><div><b class="mono">' + hr.n + '</b><small>練習' + hr.u + '<br>TIME</small></div><div><b class="mono">' + st.saved.length + '</b><small>收藏論點<br>SAVED</small></div><div><b class="mono">' + st.spoke + '</b><small>親自發言<br>SPOKEN</small></div></div>';
      // 近期練習方向
      h += '<section class="pf-sec"><div class="pg-secT"><span>近期練習方向</span><span class="mono">DIRECTIONS</span></div>';
      if (!st.vols.length) h += '<p class="pf-none">還沒有資料。完成一場辯論後，這裡會依你的紀錄整理出可以練習的方向。</p>';
      else {
        const items = [];
        const dims = Object.keys(st.dim).map((d) => [d, st.dim[d].reduce((a, b) => a + b, 0) / st.dim[d].length]).sort((a, b) => a[1] - b[1]);
        if (dims.length) items.push('你上場或擔任教練的 ' + st.mine.length + ' 場裡，評審給你那一方「' + DZ[dims[0][0]] + '」的平均分最低（<span class="mono">' + dims[0][1].toFixed(1) + '</span>），最高的是「' + DZ[dims[dims.length - 1][0]] + '」（<span class="mono">' + dims[dims.length - 1][1].toFixed(1) + '</span>）。下一場可以從' + DZ[dims[0][0]] + '下手：' + DC.Demo.ADVICE[dims[0][0]].replace(/「/g, '『').replace(/」/g, '』'));
        else items.push('目前的 ' + st.vols.length + ' 場你都是觀眾或記錄員，評審的分數不算在你身上。想練自己的論證，可以在「入座」時把「你」拖進辯手席，或在規則裡選教練。');
        st.advice.slice(0, 2).forEach((a) => items.push('VOL.' + pad(a.no, 3) + ' 評審給你那一方的建議：「' + esc(a.t).replace(/「/g, '『').replace(/」/g, '』') + '」'));
        const top = Object.keys(st.cats).sort((a, b) => st.cats[b] - st.cats[a]);
        if (top.length) items.push('最常練的題類是「' + esc(top[0]) + '」（' + st.cats[top[0]] + ' 場）' + (top.length < 3 ? '。題庫還有 ' + (20 - top.length) + ' 類沒碰過，換個領域也是一種練習。' : '。'));
        h += '<ol class="pf-dir">' + items.map((x) => '<li>' + x + '</li>').join('') + '</ol>';
      }
      h += '</section>';
      // 六個面向：只看練習紀錄（你上場或當教練的那一方），不評斷人
      const dk = Object.keys(DZ);
      if (Object.keys(st.dim).length) {
        h += '<section class="pf-sec"><div class="pg-secT"><span>六個面向</span><span class="mono">PRACTICE PROFILE</span></div><ul class="pf-dims">' + dk.map((d) => { const a = st.dim[d] || [], m = a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0; return '<li><span>' + DZ[d] + '</span><i style="--w:' + (m * 10).toFixed(1) + '%"></i><em class="mono">' + m.toFixed(1) + '</em></li>'; }).join('') + '</ul><p class="pf-note">' + I('info') + '依你參與的 ' + st.mine.length + ' 場、評審給你那一方的平均分。只看練習，不評斷人。</p></section>';
      } else if (st.vols.length) {
        h += '<section class="pf-sec"><div class="pg-secT"><span>六個面向</span><span class="mono">PRACTICE PROFILE</span></div><ul class="pf-dims empty">' + dk.map((d) => '<li><span>' + DZ[d] + '</span><i style="--w:0%"></i><em class="mono">—</em></li>').join('') + '</ul><p class="pf-note">' + I('info') + '坐進辯手席或擔任教練之後，這裡會依評審給你那一方的分數畫出來。只看練習，不評斷人。</p></section>';
      }
      if (st.votes.length || st.vols.length) {
        h += '<section class="pf-sec"><div class="pg-secT"><span>立場紀錄</span><span class="mono">STANCE</span></div><p class="pf-p">' + (st.votes.length ? '有賽前與賽後投票的 ' + st.votes.length + ' 場裡，你改變立場 <span class="mono">' + st.shift + '</span> 次。' : '還沒有同時投過賽前與賽後的票。') + (st.vols.length ? '你的觀眾投票和評審團一致 <span class="mono">' + st.agree + '</span> 次——不一致也很正常，觀眾票本來就和評審分開。' : '') + '</p></section>';
      }
      if (Object.keys(st.cats).length) {
        const max = Math.max.apply(null, Object.values(st.cats));
        h += '<section class="pf-sec"><div class="pg-secT"><span>練過的題類</span><span class="mono">CATEGORIES</span></div><ul class="pf-cats">' + Object.keys(st.cats).sort((a, b) => st.cats[b] - st.cats[a]).map((k) => '<li><span>' + esc(k) + '</span><i style="--w:' + (st.cats[k] / max) * 100 + '%"></i><em class="mono">' + st.cats[k] + '</em></li>').join('') + '</ul></section>';
      }
      h += '<section class="pf-sec"><div class="pg-secT"><span>收藏的論點</span><span class="mono">' + st.saved.length + '</span></div>';
      h += st.saved.length ? '<ul class="pf-saved">' + st.saved.slice(0, 60).map((x) => '<li class="' + (x.side || '') + '"><p>' + (x.side === 'aff' || x.side === 'neg' ? DC.mark(x.side) : '') + '「' + esc(x.text) + '」</p><small>' + esc(x.name || '') + ' · ' + esc(x.motion || '') + (x.no ? ' · VOL.' + pad(x.no, 3) : '') + '</small><button type="button" class="dc-ic sm" data-a="sdel" data-id="' + x.id + '" aria-label="移除這則收藏">' + I('close') + '</button></li>').join('') + '</ul>' : '<p class="pf-none">還沒有收藏的論點。辯論時按「收藏論點」，或在逐字稿、論證地圖裡收藏。</p>';
      h += '</section></main>';
      return h;
    },
  };
  A.sdel = (el) => { DC.store.delSaved(el.dataset.id); DC.keepScroll(() => DC.render()); };
})();
