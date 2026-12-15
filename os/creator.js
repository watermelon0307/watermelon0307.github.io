/* 餘溫 · 創作者收益（WARMTH CREATOR MARKET）
   - 收益：待結算（T+7）／可提現／提現中／已提現；每一筆成交公開成交額、渠道費、平台費、我的收入；提現申請；帳單匯出 CSV。
   - 規則：創作者等級、商品類別抽成、渠道費率（含生效日期）、單件試算。
   資料：Supabase（supabase/migrations/20261214_warmth_creator_market.sql）。用登入者的憑證讀自己的資料（RLS），提現走 RPC warmth_creator_withdraw。
   沒登入、後端還沒建表時照實說，不顯示任何假的成交。
   拆帳計算：os/market-settle.js（與資料庫同一套規則）。 */
(function () {
  'use strict';
  var M = window.WarmthMarket, W = window.WOS;
  var TOP = window; try { if (window.top && window.top.document) TOP = window.top; } catch (e) { TOP = window; }
  var CFG = (function () { try { return TOP.YOWEN_AUTH_CONFIG || window.YOWEN_AUTH_CONFIG || {}; } catch (e) { return window.YOWEN_AUTH_CONFIG || {}; } })();
  var SB = String(CFG.supabaseUrl || '').replace(/\/+$/, ''), APIKEY = String(CFG.supabasePublishableKey || CFG.supabaseAnonKey || '');
  var I = window.WarmthI18n;

  // ------------------------------------------------------------ 文字（五種語言：繁、簡、日、韓、英）
  var TX = {
    'cm.title': ['創作者收益', '创作者收益', 'クリエイター収益', '크리에이터 수익', 'Creator earnings'],
    'cm.tab.earn': ['收益', '收益', '収益', '수익', 'Earnings'],
    'cm.tab.out': ['提現', '提现', '出金', '출금', 'Withdraw'],
    'cm.tab.rules': ['規則與試算', '规则与试算', 'ルールと試算', '규칙과 계산', 'Rules & preview'],
    'cm.pending': ['待結算', '待结算', '確定待ち', '정산 대기', 'Pending'],
    'cm.available': ['可提現', '可提现', '出金可能', '출금 가능', 'Available'],
    'cm.withdrawing': ['提現中', '提现中', '出金処理中', '출금 처리 중', 'Withdrawing'],
    'cm.withdrawn': ['已提現', '已提现', '出金済み', '출금 완료', 'Withdrawn'],
    'cm.t7': ['成交後 7 天（T+7）轉為可提現', '成交后 7 天（T+7）转为可提现', '成約から 7 日後（T+7）に出金可能になります', '거래 7일 후(T+7) 출금 가능', 'Becomes available 7 days after the sale (T+7)'],
    'cm.tier': ['目前等級', '目前等级', '現在のランク', '현재 등급', 'Current tier'],
    'cm.sales': ['成交明細', '成交明细', '売上明細', '판매 내역', 'Sales'],
    'cm.prev': ['上一頁','上一页','前へ','이전','Previous'],
    'cm.next': ['下一頁','下一页','次へ','다음','Next'],
    'cm.allCsv': ['匯出全部 CSV','导出全部 CSV','すべて CSV 出力','CSV 전체 내보내기','Export all CSV'],
    'cm.csvStop': ['取消匯出','取消导出','出力を中止','내보내기 취소','Cancel export'],
    'cm.csvFail': ['匯出中斷，未下載不完整的帳單','导出中断，未下载不完整的账单','中断しました。部分データは保存されません','중단되어 불완전한 내역을 저장하지 않았어요','Export interrupted. No partial file was saved.'],
    'cm.csv': ['匯出 CSV', '导出 CSV', 'CSV 出力', 'CSV 내보내기', 'Export CSV'],
    'cm.none': ['還沒有成交。商品上架、有人購買並完成付款驗證後，這裡會逐筆列出。', '还没有成交。商品上架、有人购买并完成付款验证后，这里会逐笔列出。', 'まだ売上はありません。購入と支払い確認が済むと、ここに 1 件ずつ表示されます。', '아직 판매가 없어요. 구매와 결제 확인이 끝나면 여기에 한 건씩 표시돼요.', 'No sales yet. Each verified purchase will be listed here.'],
    'cm.amount': ['成交額', '成交额', '売上', '판매액', 'Sale'],
    'cm.channel': ['渠道費', '渠道费', '決済手数料', '결제 수수료', 'Channel fee'],
    'cm.platform': ['平台費', '平台费', 'プラットフォーム手数料', '플랫폼 수수료', 'Platform fee'],
    'cm.mine': ['我的收入', '我的收入', 'あなたの収入', '내 수입', 'Your share'],
    'cm.by.tier': ['依等級', '按等级', 'ランク基準', '등급 기준', 'by tier'],
    'cm.by.category': ['依類別', '按类别', 'カテゴリ基準', '분류 기준', 'by category'],
    'cm.refunded': ['已退款', '已退款', '返金済み', '환불됨', 'Refunded'],
    'cm.partial': ['部分退款', '部分退款', '一部返金', '부분 환불', 'Partly refunded'],
    'cm.settled': ['已結算', '已结算', '確定済み', '정산 완료', 'Settled'],
    'cm.settle.on': ['{d} 結算', '{d} 结算', '{d} に確定', '{d} 정산', 'Settles {d}'],
    'cm.out.lead': ['最低 ¥50，每天可以申請一次。手續費按實際支付渠道成本。虹幣不能提現。', '最低 ¥50，每天可以申请一次。手续费按实际支付渠道成本。虹币不能提现。', '最低 ¥50、1 日 1 回申請できます。手数料は実際の決済コストです。虹コインは出金できません。', '최소 ¥50, 하루 한 번 신청할 수 있어요. 수수료는 실제 결제 수단 비용이에요. 무지개 코인은 출금할 수 없어요.', 'Minimum ¥50, one request per day. Fees follow the actual payout cost. Rainbow coins cannot be withdrawn.'],
    'cm.out.amount': ['提現金額（¥）', '提现金额（¥）', '出金額（¥）', '출금 금액(¥)', 'Amount (¥)'],
    'cm.out.go': ['申請提現', '申请提现', '出金を申請', '출금 신청', 'Request withdrawal'],
    'cm.out.done': ['已送出申請，營運核對後付款', '已送出申请，运营核对后付款', '申請しました。確認後にお支払いします', '신청했어요. 확인 후 지급돼요', 'Requested. We will pay after review'],
    'cm.out.hist': ['提現紀錄', '提现记录', '出金履歴', '출금 기록', 'History'],
    'cm.out.none': ['還沒有提現紀錄', '还没有提现记录', '出金履歴はありません', '출금 기록이 없어요', 'No withdrawals yet'],
    'cm.st.requested': ['審核中', '审核中', '確認中', '검토 중', 'In review'],
    'cm.st.paid': ['已付款', '已付款', '支払い済み', '지급 완료', 'Paid'],
    'cm.st.rejected': ['已退回', '已退回', '差し戻し', '반려됨', 'Returned'],
    'cm.guardian': ['未成年創作者需要監護人同意後才能提現，請聯絡營運登記。', '未成年创作者需要监护人同意后才能提现，请联系运营登记。', '未成年のクリエイターは保護者の同意登録後に出金できます。運営に連絡してください。', '미성년 크리에이터는 보호자 동의 등록 후 출금할 수 있어요. 운영팀에 연락해 주세요.', 'Creators under 18 need a guardian’s consent on file before withdrawing. Please contact us.'],
    'cm.login.t': ['需要登入', '需要登录', 'ログインが必要です', '로그인이 필요해요', 'Sign in required'],
    'cm.login.d': ['收益與提現跟著你的帳號，登入後才看得到。下面的「規則與試算」不用登入也能看。', '收益与提现跟着你的账号，登录后才看得到。下面的「规则与试算」不用登录也能看。', '収益と出金はアカウントに紐づきます。「ルールと試算」はログインなしで見られます。', '수익과 출금은 계정에 연결돼요. 「규칙과 계산」은 로그인 없이 볼 수 있어요.', 'Earnings are tied to your account. Rules & preview work without signing in.'],
    'cm.off.t': ['創作者商城尚未開通', '创作者商城尚未开通', 'クリエイターマーケットは準備中です', '크리에이터 마켓 준비 중', 'Creator market is not open yet'],
    'cm.off.d': ['伺服器還沒建好創作者商城的資料表，也還沒接上任何付款渠道，所以目前沒有任何成交。', '服务器还没建好创作者商城的数据表，也还没接上任何付款渠道，所以目前没有任何成交。', 'サーバー側のテーブルと決済の接続がまだのため、売上はありません。', '서버 테이블과 결제 연결이 아직이라 판매가 없어요.', 'The server tables and payment channels are not set up yet, so there are no sales.'],
    'cm.net.t': ['連不上伺服器', '连不上服务器', 'サーバーに接続できません', '서버에 연결할 수 없어요', 'Cannot reach the server'],
    'cm.retry': ['再試一次', '再试一次', 'もう一度', '다시 시도', 'Try again'],
    'cm.rule.tiers': ['創作者等級', '创作者等级', 'クリエイターランク', '크리에이터 등급', 'Creator tiers'],
    'cm.rule.tiers.d': ['抽成按「扣掉渠道費之後的可分潤金額」計算；等級抽成與商品類別抽成取較低者，不疊加。', '抽成按「扣掉渠道费之后的可分润金额」计算；等级抽成与商品类别抽成取较低者，不叠加。', '手数料は決済手数料を引いた後の金額にかかります。ランクとカテゴリの手数料は低い方を適用し、重ねません。', '수수료는 결제 수수료를 뺀 금액에 적용돼요. 등급과 분류 수수료 중 낮은 쪽을 적용하고 중복하지 않아요.', 'Fees apply to the amount after the channel fee. The lower of tier and category fee applies; they never stack.'],
    'cm.rule.cats': ['商品類別標準抽成', '商品类别标准抽成', 'カテゴリ別の標準手数料', '분류별 표준 수수료', 'Standard fee by category'],
    'cm.rule.rates': ['支付渠道費率', '支付渠道费率', '決済手数料率', '결제 수수료율', 'Payment channel rates'],
    'cm.rule.from': ['{d} 起', '{d} 起', '{d} から', '{d}부터', 'from {d}'],
    'cm.rule.month': ['月費', '月费', '月額', '월 요금', 'Monthly'],
    'cm.rule.share': ['創作者分潤', '创作者分润', 'クリエイター分配', '크리에이터 몫', 'Creator share'],
    'cm.rule.take': ['平台抽成', '平台抽成', 'プラットフォーム手数料', '플랫폼 수수료', 'Platform fee'],
    'cm.calc': ['單件試算', '单件试算', '1 件の試算', '한 건 계산', 'One-item preview'],
    'cm.calc.price': ['售價（¥）', '售价（¥）', '価格（¥）', '가격(¥)', 'Price (¥)'],
    'cm.calc.channel': ['付款渠道', '付款渠道', '決済方法', '결제 수단', 'Channel'],
    'cm.calc.tier': ['我的等級', '我的等级', '私のランク', '내 등급', 'My tier'],
    'cm.calc.cat': ['商品類別', '商品类别', 'カテゴリ', '분류', 'Category'],
    'cm.rate.note': ['公開費率，實際以簽約為準', '公开费率，实际以签约为准', '公開料率です。実際は契約によります', '공개 요율이며 실제는 계약에 따라요', 'Public rates; actual rates depend on contracts'],
    'cm.calc.note': ['假設值，不是正式報價或法定稅率', '假设值，不是正式报价或法定税率', '仮の値です。正式な見積もりや法定税率ではありません', '가정값이며 공식 견적이나 법정 세율이 아니에요', 'Assumed values, not a quote or a legal tax rate'],
    'cm.store.rule': ['iOS／Android 上購買數位商品必須走商店內購，不能用虹幣或外部連結繞過。', 'iOS／Android 上购买数字商品必须走商店内购，不能用虹币或外部链接绕过。', 'iOS／Android でのデジタル商品の購入はストアのアプリ内課金が必要です。虹コインや外部リンクで回避できません。', 'iOS/Android에서 디지털 상품은 스토어 인앱 결제를 써야 해요. 무지개 코인이나 외부 링크로 우회할 수 없어요.', 'Digital goods on iOS/Android must use store in-app purchase; coins or outside links cannot be used to bypass it.'],
    'cm.err.MIN': ['最低提現 ¥50', '最低提现 ¥50', '最低出金額は ¥50 です', '최소 출금액은 ¥50이에요', 'Minimum is ¥50'],
    'cm.err.BALANCE': ['可提現金額不足', '可提现金额不足', '出金可能額が足りません', '출금 가능 금액이 부족해요', 'Not enough available'],
    'cm.err.DAILY': ['今天已經申請過，明天可以再申請', '今天已经申请过，明天可以再申请', '本日は申請済みです。明日また申請できます', '오늘은 이미 신청했어요. 내일 다시 신청할 수 있어요', 'Already requested today'],
    'cm.err.GUARDIAN': ['未成年創作者需要監護人同意後才能提現', '未成年创作者需要监护人同意后才能提现', '保護者の同意が必要です', '보호자 동의가 필요해요', 'Guardian consent required'],
    'cm.err.other': ['沒有送出：{m}', '没有送出：{m}', '送信できませんでした：{m}', '보내지 못했어요: {m}', 'Not sent: {m}']
  };
  var LG = ['zh-Hant', 'zh-Hans', 'ja', 'ko', 'en'];
  if (I && I.extend) {
    var more = {};
    Object.keys(TX).forEach(function (k) { var o = {}; LG.forEach(function (l, i) { o[l] = TX[k][i]; }); more[k] = o; });
    I.extend(more);
  }
  function t(k, vars) {
    var s = I && I.t ? I.t(k, TX[k] ? TX[k][0] : k) : (TX[k] ? TX[k][0] : k);
    if (vars) Object.keys(vars).forEach(function (v) { s = s.replace('{' + v + '}', vars[v]); });
    return s;
  }

  // ------------------------------------------------------------ 小工具
  var root = document.getElementById('crroot'), view = document.getElementById('cmview'), tabsEl = document.getElementById('cmtabs'), toastEl = document.getElementById('cmtoast');
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var toast = window.WOS.ui.notice(toastEl, 3000);
  function day(t) { var d = new Date(t); return d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate(); }
  function y(fen) { return M.yuan(Number(fen) || 0); }

  // ------------------------------------------------------------ 後端
  function token() {
    try { var Y = TOP.YowenID; if (Y && typeof Y.accessToken === 'function') return Promise.resolve(Y.accessToken()).then(function (x) { return x || ''; }, function () { return ''; }); } catch (e) { /* 略過 */ }
    return Promise.resolve('');
  }
  function err(code, msg, status) { var e = new Error(msg || code); e.code = code; e.status = status; return e; }
  function owner() {
    try { return JSON.stringify([TOP.YowenID?.session?.()?.id || '', TOP.YWIdn?.scope || '']); }
    catch (_) { return ''; }
  }
  function http(method, path, body, signal) {
    var expected=owner();
    function verify() { if (expected!==owner() || signal?.aborted) throw err('CANCEL'); }
    if (!SB) return Promise.reject(err('OFF'));
    return token().then(function (tok) {
      verify(); if (!tok) throw err('AUTH');
      var h = { authorization: 'Bearer ' + tok, 'content-type': 'application/json' }; if (APIKEY) h.apikey = APIKEY;
      return fetch(SB + path, { method: method, signal:signal, cache:'no-store', headers: h, body: body ? JSON.stringify(body) : undefined }).then(function (r) {
        return r.json().catch(function () { return null; }).then(function (j) {
          verify(); if (r.ok) return j;
          var msg = String((j && (j.message || j.error)) || r.status), m = /^MARKET_([A-Z]+):\s*(.*)$/.exec(msg);
          if (m) throw err(m[1], m[2], r.status);
          if (r.status === 404 || (j && (j.code === 'PGRST202' || j.code === 'PGRST205' || j.code === '42P01'))) throw err('OFF', msg, r.status);
          if (r.status === 401 || r.status === 403) throw err('AUTH', msg, r.status);
          throw err('HTTP', msg, r.status);
        });
      }, function (e) { throw err('NET', String(e && e.message || e)); });
    });
  }
  var S = { tab: /rules/.test(location.hash) ? 'rules' : 'earn', state: 'loading', sum: null, orders: [], wds: [], calc: { price: '30', channel: 'ios_cn', tier: 'free', cat: 'character_card' } };
  var sales = '/rest/v1/warmth_market_orders?select=id,title,sku,category,channel,amount_fen,channel_bp,channel_fen,take_bp,take_by,platform_fen,creator_fen,refunded_fen,status,paid_at,settle_at&order=paid_at.desc,id.desc';
  var pageSize=40, query, paging, exporting, identity=owner(), suspended=false, historyKeys=[null];
  // A timeout ends the read even when the token provider never resolves.
  function read(method,path,body,parent) {
    var c=new AbortController(), stop, timeout;
    var gone=new Promise(function(_,reject) { stop=function() { c.abort(); reject(err('CANCEL')); }; });
    if (parent.aborted) return Promise.reject(err('CANCEL'));
    parent.addEventListener('abort',stop,{once:true});
    timeout=setTimeout(stop,15000);
    return Promise.race([http(method,path,body,c.signal),gone]).finally(function() {
      clearTimeout(timeout); parent.removeEventListener('abort',stop);
    });
  }
  async function rowsAfter(last,n,signal) {
    var url=sales+'&limit='+(n+1);
    if (last) {
      if (!/^[a-f0-9-]{36}$/i.test(last.id) || !/^[0-9T:.Z+\- ]+$/.test(last.paid_at)) throw err('HTTP');
      url+='&or='+encodeURIComponent('(paid_at.lt.'+last.paid_at+',and(paid_at.eq.'+last.paid_at+',id.lt.'+last.id+'))');
    }
    var rows=await read('GET',url,undefined,signal);
    if (!Array.isArray(rows) || (last && rows.some(function(r){return r.id===last.id;}))) throw err('HTTP');
    return {items:rows.slice(0,n),more:rows.length>n};
  }
  function stopReads() {
    if (query) query.abort();
    if (paging) paging.abort();
    if (exporting) exporting.abort();
    query=paging=exporting=null;
  }
  function resetData() {
    S.state='loading'; S.orders=[]; S.wds=[]; S.sum=null; S.more=false; historyKeys=[null];
  }
  function load() {
    if (query) return;
    stopReads(); resetData(); render();
    if (suspended) return;
    var job=query=new AbortController(), signal=job.signal;
    Promise.all([
      read('POST','/rest/v1/rpc/warmth_creator_summary',{},signal),
      rowsAfter(null,pageSize,signal),
      read('GET','/rest/v1/warmth_creator_withdrawals?select=id,amount_fen,fee_fen,status,requested_at,done_at,note&order=requested_at.desc&limit=100',undefined,signal)
    ]).then(function (r) {
      if (query!==job || identity!==owner()) return;
      if (!r[0] || !r[0].balance || !Array.isArray(r[2])) throw err('HTTP');
      S.sum=r[0]; S.orders=r[1].items; S.more=r[1].more; S.wds=r[2]; S.state='ok'; render();
    }).catch(function(e) {
      if (query!==job || identity!==owner()) return;
      job.abort(); S.state=e.code==='AUTH'?'auth':e.code==='OFF'?'off':'net'; render();
    }).finally(function() { if (query===job) { query=null; refreshIdentity(); } });
  }
  function refreshIdentity() {
    if (identity===owner()) return;
    identity=owner(); stopReads(); resetData(); render();
    if (!suspended) load();
  }
  async function turnPage(forward) {
    if (paging || query || S.state!=='ok' || (forward ? !S.more : historyKeys.length===1)) return;
    var last=forward ? S.orders[S.orders.length-1] : historyKeys[historyKeys.length-2];
    var key=last && {id:last.id,paid_at:last.paid_at};
    var job=paging=new AbortController();
    view.querySelectorAll('[data-c="next"],[data-c="prev"]').forEach(function(x){ x.disabled=true; });
    try {
      var page=await rowsAfter(key,pageSize,job.signal);
      if (paging!==job || identity!==owner()) return;
      if (forward && !page.items.length) { S.more=false; return; }
      if (forward) historyKeys.push(key); else historyKeys.pop();
      S.orders=page.items; S.more=page.more; view.scrollTop=0;
    } catch (e) { if (!job.signal.aborted) toast(t('cm.net.t')); }
    finally { if (paging===job) { paging=null; refreshIdentity(); if (S.tab==='earn') render(); } }
  }
  function pager() {
    return historyKeys.length===1 && !S.more ? '' : '<div class="cm-row"><button class="cm-btn ghost" data-c="prev"' +
      (historyKeys.length===1 || paging ? ' disabled':'') + '>' + esc(t('cm.prev')) + '</button><span aria-live="polite">' + historyKeys.length +
      '</span><button class="cm-btn ghost" data-c="next"' + (!S.more || paging ? ' disabled':'') + '>' + esc(t('cm.next')) + '</button></div>';
  }

  // ------------------------------------------------------------ 畫面
  function tabs() {
    tabsEl.innerHTML = ['earn', 'out', 'rules'].map(function (k) { return '<button type="button" role="tab" data-c="tab" data-t="' + k + '" aria-selected="' + (S.tab === k) + '">' + esc(t('cm.tab.' + k)) + '</button>'; }).join('') + '<i class="cm-ink" style="transform:translateX(' + (['earn', 'out', 'rules'].indexOf(S.tab) * 100) + '%)"></i>';
    document.getElementById('cmtitle').textContent = t('cm.title');
  }
  function state() {
    if (S.state === 'loading') return '<div class="cm-empty"><span class="cm-spin"></span></div>';
    var k = S.state === 'auth' ? 'login' : S.state === 'off' ? 'off' : 'net';
    return '<div class="cm-empty"><b>' + esc(t('cm.' + k + '.t')) + '</b>' + (k === 'net' ? '' : '<p>' + esc(t('cm.' + k + '.d')) + '</p>') +
      '<div class="cm-row">' + (k === 'net' ? '<button type="button" class="cm-btn" data-c="retry">' + esc(t('cm.retry')) + '</button>' : '') +
      '<button type="button" class="cm-btn ghost" data-c="tab" data-t="rules">' + esc(t('cm.tab.rules')) + '</button></div></div>';
  }
  function balance() {
    var b = (S.sum && S.sum.balance) || {}, tier = M.tier(S.sum && S.sum.tier) || M.TIERS[0];
    return '<section class="cm-bal"><div class="cm-bal-main"><small>' + esc(t('cm.available')) + '</small><b class="num">' + esc(y(b.available_fen)) + '</b>' +
      '<span class="cm-chip">' + esc(t('cm.tier')) + ' · ' + esc(tier.en) + ' ' + esc(tier.name) + ' · ' + esc(t('cm.rule.take')) + ' ' + M.pct(tier.takeBp) + '</span></div>' +
      '<div class="cm-bal-grid"><span><small>' + esc(t('cm.pending')) + '</small><b class="num">' + esc(y(b.pending_fen)) + '</b></span>' +
      '<span><small>' + esc(t('cm.withdrawing')) + '</small><b class="num">' + esc(y(b.withdrawing_fen)) + '</b></span>' +
      '<span><small>' + esc(t('cm.withdrawn')) + '</small><b class="num">' + esc(y(b.withdrawn_fen)) + '</b></span></div>' +
      '<p class="cm-note">' + esc(t('cm.t7')) + '</p></section>';
  }
  function orderRow(o) {
    var st = o.status === 'refunded' ? t('cm.refunded') : o.status === 'partial_refund' ? t('cm.partial') : (new Date(o.settle_at) <= new Date() ? t('cm.settled') : t('cm.settle.on', { d: day(o.settle_at) }));
    var ch = M.CHANNEL_RATES.filter(function (r) { return r.channel === o.channel; })[0];
    return '<article class="cm-order"><header><b>' + esc(o.title || o.sku) + '</b><small>' + esc(day(o.paid_at)) + ' · ' + esc(ch ? ch.label : o.channel) + '</small><em class="' + (/refund/.test(o.status) ? 'rf' : '') + '">' + esc(st) + '</em></header>' +
      '<dl><div><dt>' + esc(t('cm.amount')) + '</dt><dd class="num">' + esc(y(o.amount_fen)) + '</dd></div>' +
      '<div><dt>' + esc(t('cm.channel')) + ' ' + M.pct(o.channel_bp) + '</dt><dd class="num">−' + esc(y(o.channel_fen).replace('¥', '¥')) + '</dd></div>' +
      '<div><dt>' + esc(t('cm.platform')) + ' ' + M.pct(o.take_bp) + ' <i>' + esc(t('cm.by.' + o.take_by)) + '</i></dt><dd class="num">−' + esc(y(o.platform_fen)) + '</dd></div>' +
      '<div class="me"><dt>' + esc(t('cm.mine')) + '</dt><dd class="num">' + esc(y(o.creator_fen)) + (o.refunded_fen ? ' <s>' + esc(y(o.refunded_fen)) + '</s>' : '') + '</dd></div></dl></article>';
  }
  function earn() {
    if (S.state !== 'ok') return state();
    return balance() + '<div class="cm-lab"><span>' + esc(t('cm.sales')) + '</span>' + (S.orders.length ? '<button type="button" class="cm-link" data-c="csv">' + esc(t(exporting ? 'cm.csvStop' : 'cm.allCsv')) + '</button>' : '') + '</div>' +
      (S.orders.length ? S.orders.map(orderRow).join('') + pager() : '<p class="cm-quiet">' + esc(t('cm.none')) + '</p>');
  }
  function out() {
    if (S.state !== 'ok') return state();
    var s = S.sum || {}, b = s.balance || {}, block = s.is_minor && !s.guardian_ok;
    return balance() + '<section class="cm-card"><p class="cm-note">' + esc(t('cm.out.lead')) + '</p>' +
      (block ? '<p class="cm-warn">' + esc(t('cm.guardian')) + '</p>' : '') +
      '<label class="cm-flab" for="cmamt">' + esc(t('cm.out.amount')) + '</label><input id="cmamt" class="cm-in num" inputmode="decimal" placeholder="50.00" value="' + ((b.available_fen || 0) >= M.MIN_WITHDRAW_FEN ? ((b.available_fen | 0) / 100).toFixed(2) : '') + '">' +
      '<button type="button" class="cm-btn pri" data-c="withdraw"' + (block || s.requested_today || (b.available_fen || 0) < M.MIN_WITHDRAW_FEN ? ' disabled' : '') + '>' + esc(t('cm.out.go')) + '</button>' +
      (s.requested_today ? '<p class="cm-note">' + esc(t('cm.err.DAILY')) + '</p>' : '') + '</section>' +
      '<div class="cm-lab"><span>' + esc(t('cm.out.hist')) + '</span></div>' +
      (S.wds.length ? S.wds.map(function (w) { return '<div class="cm-wd"><span><b class="num">' + esc(y(w.amount_fen)) + '</b><small>' + esc(day(w.requested_at)) + (w.fee_fen ? ' · ' + esc(t('cm.channel')) + ' ' + esc(y(w.fee_fen)) : '') + (w.note ? ' · ' + esc(w.note) : '') + '</small></span><em class="' + esc(w.status) + '">' + esc(t('cm.st.' + w.status)) + '</em></div>'; }).join('') : '<p class="cm-quiet">' + esc(t('cm.out.none')) + '</p>');
  }
  function opt(list, cur) { return list.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === cur ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join(''); }
  function calcBox() {
    var c = S.calc, fen = Math.round(parseFloat(c.price) * 100), r = null;
    try { if (fen > 0) r = M.settle({ amountFen: fen, channel: c.channel, at: new Date(), tier: c.tier, category: c.cat }); } catch (e) { r = null; }
    var chs = M.channels().map(function (k) { var x = M.rateAt(k, new Date()); return [k, x.label + ' · ' + M.pct(x.rateBp)]; });
    return '<section class="cm-card"><h3>' + esc(t('cm.calc')) + '</h3>' +
      '<div class="cm-form"><label><span>' + esc(t('cm.calc.price')) + '</span><input class="cm-in num" data-k="price" inputmode="decimal" value="' + esc(c.price) + '"></label>' +
      '<label><span>' + esc(t('cm.calc.channel')) + '</span><select class="cm-in" data-k="channel">' + opt(chs, c.channel) + '</select></label>' +
      '<label><span>' + esc(t('cm.calc.tier')) + '</span><select class="cm-in" data-k="tier">' + opt(M.TIERS.map(function (x) { return [x.id, x.en + ' ' + x.name + ' · ' + M.pct(x.takeBp)]; }), c.tier) + '</select></label>' +
      '<label><span>' + esc(t('cm.calc.cat')) + '</span><select class="cm-in" data-k="cat">' + opt(M.CATEGORIES.map(function (x) { return [x.id, x.name + ' · ' + M.pct(x.takeBp)]; }), c.cat) + '</select></label></div>' +
      (r ? '<div class="cm-split" aria-hidden="true"><i class="ch" style="flex:' + r.channelFen + '"></i><i class="pf" style="flex:' + r.platformFen + '"></i><i class="me" style="flex:' + r.creatorFen + '"></i></div>' +
        '<dl class="cm-res"><div><dt>' + esc(t('cm.channel')) + ' ' + M.pct(r.channelBp) + '</dt><dd class="num">−' + esc(y(r.channelFen)) + '</dd></div>' +
        '<div><dt>' + esc(t('cm.platform')) + ' ' + M.pct(r.takeBp) + ' <i>' + esc(t('cm.by.' + r.takeBy)) + '</i></dt><dd class="num">−' + esc(y(r.platformFen)) + '</dd></div>' +
        '<div class="me"><dt>' + esc(t('cm.mine')) + '</dt><dd class="num">' + esc(y(r.creatorFen)) + '</dd></div></dl>' : '') +
      '<p class="cm-note">' + esc(t('cm.calc.note')) + '</p></section>';
  }
  function rules() {
    var rates = M.channels().map(function (k) {
      var h = M.history(k), cur = M.rateAt(k, new Date());
      return '<div class="cm-rate"><span><b>' + esc(cur.label) + '</b><small>' + esc(cur.note || '') + '</small>' +
        (h.length > 1 ? '<small class="old">' + h.filter(function (x) { return x !== cur; }).map(function (x) { return M.pct(x.rateBp) + '（' + esc(t('cm.rule.from', { d: x.from })) + '）'; }).join('　') + '</small>' : '') +
        '</span><em class="num">' + M.pct(cur.rateBp) + '<small>' + esc(t('cm.rule.from', { d: cur.from })) + '</small></em></div>';
    }).join('');
    return calcBox() +
      '<section class="cm-card"><h3>' + esc(t('cm.rule.tiers')) + '</h3><p class="cm-note">' + esc(t('cm.rule.tiers.d')) + '</p><table class="cm-tbl"><thead><tr><th></th><th>' + esc(t('cm.rule.month')) + '</th><th>' + esc(t('cm.rule.share')) + '</th><th>' + esc(t('cm.rule.take')) + '</th></tr></thead><tbody>' +
      M.TIERS.map(function (x) { return '<tr><td><b>' + esc(x.en) + '</b><small>' + esc(x.name) + '</small></td><td class="num">' + (x.monthlyFen ? esc(y(x.monthlyFen)) : '¥0') + '</td><td class="num">' + M.pct(M.BP - x.takeBp) + '</td><td class="num">' + M.pct(x.takeBp) + '</td></tr>'; }).join('') + '</tbody></table></section>' +
      '<section class="cm-card"><h3>' + esc(t('cm.rule.cats')) + '</h3><div class="cm-cats">' + M.CATEGORIES.map(function (x) { return '<span>' + esc(x.name) + '<b class="num">' + M.pct(x.takeBp) + '</b></span>'; }).join('') + '</div></section>' +
      '<section class="cm-card"><h3>' + esc(t('cm.rule.rates')) + '</h3><p class="cm-note">' + esc(t('cm.rate.note')) + '</p>' + rates + '<p class="cm-warn soft">' + esc(t('cm.store.rule')) + '</p></section>';
  }
  function render() {
    tabs();
    view.innerHTML = S.tab === 'rules' ? rules() : S.tab === 'out' ? out() : earn();
  }

  // ------------------------------------------------------------ CSV（帳單匯出，免費）
  async function csv() {
    if (exporting) { exporting.abort(); return; }
    if (S.state!=='ok' || owner()!==identity) { refreshIdentity(); return; }
    var job=exporting=new AbortController(), last=null;
    function label(key) { var btn=view.querySelector('[data-c="csv"]'); if (btn) btn.textContent=t(key); }
    label('cm.csvStop');
    var head = ['paid_at', 'title', 'sku', 'category', 'channel', 'amount', 'channel_rate', 'channel_fee', 'platform_rate', 'platform_fee', 'my_income', 'refunded', 'status', 'settle_at'];
    var f = function (fen) { return ((Number(fen) || 0) / 100).toFixed(2); };
    var q = function (s,i) {
      s=String(s==null?'':s);
      if (i>=1 && i<=4 && /^[\s\uFEFF]*[=+\-@]/.test(s)) s="'"+s;
      return /[",\n\r]/.test(s) ? '"'+s.replace(/"/g,'""')+'"' : s;
    };
    try {
      var parts=['\uFEFF'+head.join(',')+'\r\n'];
      for (;;) {
        var page=await rowsAfter(last,200,job.signal);
        if (job.signal.aborted || owner()!==identity) return;
        var rows=page.items.map(function(o) { return [o.paid_at, o.title, o.sku, o.category, o.channel, f(o.amount_fen), M.pct(o.channel_bp), f(o.channel_fen), M.pct(o.take_bp), f(o.platform_fen), f(o.creator_fen), f(o.refunded_fen), o.status, o.settle_at].map(q).join(','); });
        parts.push(new Blob([rows.join('\r\n')+'\r\n']));
        if (!page.more) break;
        last=page.items[page.items.length-1];
      }
      var blob=new Blob(parts,{type:'text/csv;charset=utf-8'});
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'warmth-creator-sales-' + new Date().toISOString().slice(0, 10) + '.csv';
      document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    } catch (e) { if (!job.signal.aborted) toast(t('cm.csvFail')); }
    finally { if (exporting===job) { exporting=null; label('cm.allCsv'); refreshIdentity(); } }
  }

  function withdraw(btn) {
    var v = Math.round(parseFloat(document.getElementById('cmamt').value) * 100), s = S.sum || {};
    var chk = M.canWithdraw({ amountFen: v, availableFen: (s.balance || {}).available_fen || 0, isMinor: s.is_minor, guardianConsent: s.guardian_ok, requestedToday: s.requested_today });
    if (!chk.ok) { toast(t('cm.err.' + chk.code)); return; }
    btn.disabled = true;
    http('POST', '/rest/v1/rpc/warmth_creator_withdraw', { p_amount_fen: v }).then(function () { toast(t('cm.out.done')); load(); },
      function (e) { btn.disabled = false; toast(TX['cm.err.' + e.code] ? t('cm.err.' + e.code) : t('cm.err.other', { m: e.message })); });
  }

  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-c]'); if (!b) return;
    var a = b.getAttribute('data-c');
    if (a === 'back') { if (W && W.back) W.back(); else history.back(); }
    else if (a === 'tab') { S.tab = b.getAttribute('data-t'); render(); view.scrollTop = 0; }
    else if (a === 'retry') load();
    else if (a === 'csv') csv();
    else if (a === 'next' || a === 'prev') turnPage(a==='next');
    else if (a === 'withdraw') withdraw(b);
  });
  root.addEventListener('change', function (e) { var k = e.target.getAttribute && e.target.getAttribute('data-k'); if (k) { S.calc[k] = e.target.value; render(); } });
  root.addEventListener('input', function (e) {
    var k = e.target.getAttribute && e.target.getAttribute('data-k');
    if (k === 'price') { S.calc.price = e.target.value; var pos = e.target.selectionStart; render(); var n = view.querySelector('[data-k="price"]'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (er) { /* 略過 */ } } }
  });
  document.addEventListener('warmth:lang', render);
  function hide() { suspended=true; stopReads(); }
  function show() {
    suspended=false; refreshIdentity();
    if (S.state==='loading') load();
    else if (S.tab==='earn') render();
  }
  if (W.bindHost) W.bindHost(function () {
    TOP.document.addEventListener('yowen:logout',refreshIdentity);
    TOP.document.addEventListener('yowen:authenticated',refreshIdentity);
    return function () {
      TOP.document.removeEventListener('yowen:logout',refreshIdentity);
      TOP.document.removeEventListener('yowen:authenticated',refreshIdentity);
    };
  });
  window.addEventListener('storage',function (e) { if (!e.key || e.key==='yowen_session') refreshIdentity(); });
  document.addEventListener('wos:hidden',hide); document.addEventListener('wos:shown',show);
  window.addEventListener('pagehide',hide); window.addEventListener('wos:discard',hide);
  window.addEventListener('pageshow',show);
  load();
})();
