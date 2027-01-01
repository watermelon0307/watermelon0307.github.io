/* 餘溫・AI 付（window.YWPayAsk）
 * TA 可以開口「請你付這筆」，聊天裡會出現一張「For TA」付款單；付不付都由你決定。
 *
 * 規則（都在這支檔案裡，不靠提示詞）：
 *   - TA 只能提出，不能扣款。扣款只有一個入口 settle()，要帶 confirm 和你在確認畫面看到的金額，兩個都對才扣。
 *   - 扣款、改付款單狀態寫在同一個交易裡：不是全部成功，就是全部不動。重按、網路重試只會扣一次。
 *   - 給 TA 的卡（額度、凍結、收回）只限制 TA 能「提出」多少，從來不會自動扣款。
 *   - 每天能提的次數和代購的「驚喜」共用（os/shop-agent.js 的 SURPRISE_MAX）；未成年保護開著，TA 就不能提。
 *   - WARMTH PAY 是模擬餘額，不是真錢，也不是虹幣。要花真錢的（platform）餘溫不扣款、不代付，
 *     只把你帶到官方頁面，由你自己付；付了沒有，餘溫看不到，只能由你自己標記。
 *
 * 資料：沿用 pay_drafts（多了 kind、note、expires_at、done_at、src 幾欄）。付款單的狀態是 ask／paid／no／expired／self，
 *       不用 pending，所以舊版程式不會把它當成記帳單。給 TA 的卡存在設定 pay:forTa:<角色 id>。
 * 主程式（index.app.js）只在幾個地方問它；沒載入時一律當作沒有這個功能，聊天照舊。 */
(function (root) {
  'use strict';

  var HOLD = 864e5, DAY = 2, NOMORE = 3 * 864e5, KEY = 'pay:forTa:';
  var LIMITS = [100, 300, 500, 1000, 3000], LIMIT_MAX = 100000, FACES = ['ink', 'rose', 'mist', 'ivory'];
  // 要花真錢時能去的官方頁面。只有這幾個，網址寫死在這裡；TA 給的網址一律不用
  var REAL = {
    taobao: { n: '淘寶', url: 'https://m.taobao.com/', a: /淘宝|淘寶|taobao|天貓|天猫/i },
    jd: { n: '京東', url: 'https://m.jd.com/', a: /京東|京东|^jd$/i },
    meituan: { n: '美團外賣', url: 'https://h5.waimai.meituan.com/', a: /美團|美团|meituan/i },
    eleme: { n: '餓了麼', url: 'https://h5.ele.me/', a: /餓了麼|饿了么|eleme/i },
    rail: { n: '12306 訂票', url: 'https://www.12306.cn/', a: /12306|火車|火车|高鐵|高铁/ },
    ctrip: { n: '攜程', url: 'https://m.ctrip.com/', a: /攜程|携程|ctrip/i },
    damai: { n: '大麥', url: 'https://m.damai.cn/', a: /大麥|大麦|damai/i }
  };

  // ---------- 小工具 ----------
  function line(v, n) { return Array.from(String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\[\[|\]\]|<<<|>>>/g, '').replace(/\s+/g, ' ').trim()).slice(0, n).join(''); }
  function num(v) { var n = typeof v === 'string' ? +v.replace(/[,，\s元塊块¥￥$]/g, '') : +v; return isFinite(n) ? Math.round(n) : 0; }
  function p2(n) { return String(n).padStart(2, '0'); }
  function platform(v) {
    var s = String(v == null ? '' : v).trim(); if (!s) return '';
    if (Object.prototype.hasOwnProperty.call(REAL, s)) return s;
    for (var k in REAL) if (REAL[k].a.test(s)) return k;
    return '?';
  }
  function since(e, period) { var d = new Date(e.now()); return period === 'day' ? new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() : new Date(d.getFullYear(), d.getMonth(), 1).getTime(); }
  function when(t) { var d = new Date(t); return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + p2(d.getHours()) + ':' + p2(d.getMinutes()); }
  function bad(error, status, code) { return { error: error, status: status || 400, code: code }; }

  // ---------- 給 TA 的卡 ----------
  function tidy(o) {
    o = o && typeof o === 'object' ? o : {};
    var lim = num(o.limit);
    return { on: o.on !== false, frozen: o.frozen === true, limit: lim >= 1 && lim <= LIMIT_MAX ? lim : 500, period: o.period === 'day' ? 'day' : 'month',
      face: FACES.indexOf(o.face) >= 0 ? o.face : 'ink', card4: /^\d{4}$/.test(o.card4) ? o.card4 : '' };
  }
  function cfg(e, id, cards) {
    var c = tidy(cards ? cards.get(KEY + id) : e.db.getSetting(KEY + id, null));
    if (!c.card4) { var h = 7; for (var i = 0; i < String(id).length; i++) h = (h * 31 + String(id).charCodeAt(i)) >>> 0; c.card4 = String(1000 + h % 9000); }
    return c;
  }
  function used(e, id, c) {
    var r = e.db.get("SELECT COALESCE(SUM(amount),0) s FROM pay_drafts WHERE kind = 'request' AND char_id = ? AND status = 'paid' AND done_at >= ?", id, since(e, c.period));
    return Math.round(+(r && r.s) || 0);
  }
  function waiting(e, id) {
    var r = e.db.get("SELECT COALESCE(SUM(amount),0) s FROM pay_drafts WHERE kind = 'request' AND char_id = ? AND status = 'ask' AND src = '' AND expires_at > ?", id, e.now().getTime());
    return Math.round(+(r && r.s) || 0);
  }
  function today(e, id, dailyCount) {
    var n = dailyCount ?? (+e.db.get("SELECT COUNT(*) n FROM pay_drafts WHERE kind = 'request' AND char_id = ? AND at >= ?", id, since(e, 'day')).n || 0), s = 0;
    try { s = root.YWShopAgent && root.YWShopAgent.askedToday ? +root.YWShopAgent.askedToday(id) || 0 : 0; } catch (x) { s = 0; }
    return Math.max(n, s);
  }
  function perDay() { try { return +(root.YWShopAgent && root.YWShopAgent.SURPRISE_MAX) || DAY; } catch (x) { return DAY; } }

  function out(e, r, D) {
    var ch = r.char_id && D.char(e, r.char_id), late = r.status === 'ask' && +r.expires_at <= e.now().getTime();
    return { id: r.id, at: +r.at, amount: +r.amount, title: r.title, reason: r.note || '', cat: r.cat, charId: r.char_id, charName: ch ? ch.name : 'TA', status: late ? 'expired' : r.status,
      expiresAt: +r.expires_at || 0, doneAt: +r.done_at || 0, real: r.src || '', realName: REAL[r.src] ? REAL[r.src].n : '' };
  }
  function row(e, id) { return e.db.get("SELECT * FROM pay_drafts WHERE id = ? AND kind = 'request'", String(id == null ? '' : id)); }
  function mark(e, D, r, status) {
    if (!r.msg_id) return;
    try { D.edit(e, r.msg_id, function (a) { return a?.type==='payreq' && a.askId===r.id ? Object.assign({},a,{status:status}) : a; }); } catch (x) { /* 訊息可能已經刪掉，付款單照樣算數 */ }
  }
  /** 過期的付款單收起來。沒有扣款，也不叫 TA 出來講話 */
  function sweep(e, D) {
    var now = e.now().getTime();
    e.db.all("SELECT * FROM pay_drafts WHERE kind = 'request' AND status = 'ask' AND expires_at <= ? LIMIT 50", now).forEach(function (r) {
      e.db.run("UPDATE pay_drafts SET status = 'expired', done_at = ? WHERE id = ? AND status = 'ask'", now, r.id); mark(e, D, r, 'expired');
    });
  }

  // ---------- TA 提出 ----------
  /** o = { title, amount, reason, platform }。只建付款單，不碰餘額。回傳 { ok, id, again } 或 { error } */
  function ask(e, D, conv, ch, o) {
    o = o || {};
    if (!conv || conv.type !== 'direct' || !ch) return bad('只有兩個人的聊天可以用');
    if (conv.settings && conv.settings.chapterId) return bad('劇情裡不能請對方付款');
    var c = cfg(e, ch.id), title = line(o.title, 24), reason = line(o.reason, 60), v = num(o.amount), real = platform(o.platform), now = e.now().getTime();
    if (D.minor(e)) return bad('未成年保護開著，不能請對方付款。別再提這件事');
    if (!c.on) return bad('對方把給你的卡收回了，現在不能請對方付款。尊重對方，別追問');
    if (c.frozen) return bad('對方把給你的卡凍結了，現在不能請對方付款。尊重對方，別追問');
    if (real === '?') return bad('這個平台不能用。能帶對方去的官方頁面：' + Object.keys(REAL).map(function (k) { return REAL[k].n; }).join('、'));
    if (!title) return bad('要說清楚付的是什麼');
    if (!(v >= 1)) return bad('金額要大於 0');
    if (v > LIMIT_MAX) return bad('金額太大了');
    sweep(e, D);
    var same = e.db.get("SELECT * FROM pay_drafts WHERE kind = 'request' AND char_id = ? AND status = 'ask' AND title = ? AND expires_at > ?", ch.id, title, now);
    if (same) return { ok: true, again: true, id: same.id };
    if (e.db.get("SELECT id FROM pay_drafts WHERE kind = 'request' AND char_id = ? AND status = 'no' AND title = ? AND done_at > ?", ch.id, title, now - NOMORE)) return bad('這件事對方最近說過不付了，別再提');
    var max = perDay();
    if (today(e, ch.id) >= max) return bad('今天已經提過 ' + max + ' 次了，明天再說');
    if (!real) {
      var left = Math.max(0, c.limit - used(e, ch.id, c) - waiting(e, ch.id));
      if (v > left) return bad('超過對方給你的額度了：' + (c.period === 'day' ? '今天' : '這個月') + '還能提的是 ' + left + ' 元');
    }
    var id = D.id('ask_'), cat = D.cat(o.cat, title);
    var act = { type: 'payreq', askId: id, amount: v, title: title, reason: reason, status: 'ask', expiresAt: now + HOLD, sym: D.sym(e), card4: c.card4, face: c.face };
    if (real) { act.real = real; act.realName = REAL[real].n; }
    e.db.tx(function () {
      var m = D.msg(e, { conversationId: conv.id, sender: ch.id, kind: 'action', content: '［請你付款］' + title + ' ' + v + ' 元' + (real ? '（真錢，' + REAL[real].n + '）' : '') + (reason ? '：' + reason : ''), meta: { action: act } });
      e.db.run("INSERT INTO pay_drafts(id, at, amount, dir, cat, title, char_id, msg_id, status, kind, note, expires_at, src) VALUES(?,?,?,'out',?,?,?,?,'ask','request',?,?,?)", id, now, v, cat, title, ch.id, m.id, reason, now + HOLD, real);
    });
    try { root.YWShopAgent && root.YWShopAgent.countAsk && root.YWShopAgent.countAsk(ch.id); } catch (x) { /* 次數以資料庫為準 */ }
    return { ok: true, id: id };
  }

  /** 不支援工具的模型用文字標記：[[付款 名目=晚餐 金額=128 原因=…]]。一則回覆最多一個 */
  var MARK = /\[\[\s*付款\s+([^\]]*?)\s*\]\]/;
  function parse(text) {
    var m = MARK.exec(String(text || '')); if (!m) return null;
    var K = { 名目: 'title', 項目: 'title', 项目: 'title', 金額: 'amount', 金额: 'amount', 原因: 'reason', 理由: 'reason', 官方: 'platform', 平台: 'platform' };
    var re = /(名目|項目|项目|金額|金额|原因|理由|官方|平台)\s*[=＝:：]\s*/g, hit = [], h, o = {};
    while ((h = re.exec(m[1]))) hit.push({ k: K[h[1]], at: h.index, end: re.lastIndex });
    hit.forEach(function (x, i) { var v = m[1].slice(x.end, i + 1 < hit.length ? hit[i + 1].at : m[1].length).trim().replace(/^["「『]|["」』]$/g, ''); if (v && !o[x.k]) o[x.k] = v; });
    return o.title && o.amount ? o : null;
  }
  function fromText(e, D, conv, ch, text) { var o = parse(text); return o ? ask(e, D, conv, ch, o) : null; }

  /** 給 TA 看的說明（每輪一小段）。不能用的時候只留一句，或什麼都不說 */
  // The spending cap covers the whole card. Its titles, however, may
  // only come from live, visible source actions in this conversation.
  function visible(e, ch, o, open, now) {
    const seal=Number(o?.sealAt??0);
    if(!o?.room || !Number.isSafeInteger(seal) || seal<0)return [];
    const state=open ? "d.status='ask' AND d.expires_at>?" :
      "d.status IN ('paid','no','self') AND d.done_at>?";
    const order=open ? 'd.at' : 'd.done_at';
    return e.db.all(`SELECT d.title,d.amount,d.status FROM pay_drafts d CROSS JOIN messages m
      WHERE d.kind='request' AND d.char_id=? AND ${state}
        AND m.id=d.msg_id AND m.kind='action' AND m.sender=d.char_id AND m.conversation_id=?
        AND m.deleted_at IS NULL AND m.created_at>?
        AND (m.turn_id IS NULL OR EXISTS(SELECT 1 FROM turns t
          WHERE t.id=m.turn_id AND t.conversation_id=m.conversation_id AND t.active_variant=m.variant))
        AND CASE WHEN json_valid(m.meta) THEN
          json_extract(m.meta,'$.action.type')='payreq' AND json_extract(m.meta,'$.action.askId')=d.id
          AND coalesce(json_extract(m.meta,'$.hidden'),0)=0 AND coalesce(json_extract(m.meta,'$.error'),0)=0
          AND coalesce(json_extract(m.meta,'$.rejected'),0)=0 AND coalesce(json_extract(m.meta,'$.recalled'),0)=0
          AND coalesce(json_extract(m.meta,'$.noMem'),0)=0 END
      ORDER BY ${order} DESC,d.rowid DESC LIMIT 3`,ch.id,open?now:now-2*864e5,o.room,seal);
  }
  function note(e, D, ch, o) {
    if (o?.isolated || D.minor(e)) return '';
    var c=cfg(e,ch.id);
    if (!c.on || c.frozen) return '';
    const now=e.now().getTime();
    // A single SQLite round trip for all three totals. Each subquery
    // uses its own date range instead of scanning the character archive.
    const totals=e.db.get(`SELECT
      (SELECT COUNT(*) FROM pay_drafts WHERE kind='request' AND char_id=? AND at>=?) AS today,
      (SELECT coalesce(sum(amount),0) FROM pay_drafts
        WHERE kind='request' AND char_id=? AND status='paid' AND done_at>=?) AS paid,
      (SELECT coalesce(sum(amount),0) FROM pay_drafts
        WHERE kind='request' AND char_id=? AND status='ask' AND src='' AND expires_at>?) AS waiting`,
      ch.id,since(e,'day'),ch.id,since(e,c.period),ch.id,now);
    const n=Math.max(0,perDay()-today(e,ch.id,totals.today));
    const left=Math.max(0,c.limit-Math.round(totals.paid)-Math.round(totals.waiting));
    const open=visible(e,ch,o,true,now),done=visible(e,ch,o,false,now);
    var say = function (r) { return '「' + line(r.title, 24) + '」' + Math.round(+r.amount) + ' 元'; };
    var t = '';
    if (n > 0 && left > 0) t = '【請對方付】只在有需要時用 wallet_request_pay 或 [[付款 名目=晚餐 金額=128]]，須等對方再次確認，別說已付。今天還能提 '+n+' 次，'+(c.period==='day'?'今天':'這個月')+'額度剩 '+left+' 元。剛認識、心情不好或手頭緊時別提。不施壓、不拿感情交換，拒絕就停。';
    if (open.length) t += '【等對方決定】' + open.map(say).join('、') + '。別催。';
    if (done.length) t += '【付款單結果】' + done.map(function (r) { return say(r) + (r.status === 'paid' ? '付了' : r.status === 'self' ? '對方說自己在官方頁面付了' : '沒有付'); }).join('、') + '。';
    return t;
  }

  // ---------- 你決定 ----------
  /** 付款。b = { confirm: true, amount }。真錢的單子不從這裡走 */
  function settle(e, D, id, b) {
    var r0 = row(e, id), done = null;
    if (!r0) return bad('找不到這張付款單', 404);
    if (r0.src) return bad('這筆要花真的錢，餘溫不能代付。請到官方頁面自己付', 400, 'REAL');
    if (r0.status === 'paid') return { ok: true, again: true, ask: out(e, r0, D) };
    if (!b || b.confirm !== true) return bad('還沒確認，沒有扣款', 400, 'CONFIRM');
    if (!Number.isSafeInteger(r0.amount) || r0.amount<1 || r0.amount>LIMIT_MAX || num(b.amount)!==r0.amount) return bad('金額對不上，沒有扣款。重新打開這張單子再試', 409, 'AMOUNT');
    var ch = D.char(e, r0.char_id), stop = null;
    if (!ch) return bad('這位角色已經不在了，沒有扣款', 404);
    sweep(e, D);
    e.db.tx(function () {
      var r = row(e, id), c = cfg(e, r.char_id), v = Math.round(+r.amount);
      if (r.status === 'paid') { done = { ok: true, again: true }; return; }
      // sweep() is deliberately bounded. Even a huge backlog cannot
      // extend the life of the confirmation that is being settled now.
      var now=e.now().getTime();
      if (r.status==='ask' && (!Number.isSafeInteger(r.expires_at) || !Number.isSafeInteger(now) || r.expires_at<=now)) {
        e.db.run("UPDATE pay_drafts SET status='expired',done_at=? WHERE id=? AND status='ask'",now,r.id);
        mark(e,D,r,'expired');
        r.status='expired';
      }
      if (r.status === 'expired') { stop = bad('這張付款單過期了，沒有扣款', 410, 'EXPIRED'); return; }
      if (r.status !== 'ask') { stop = bad('這張付款單已經處理過了', 409, 'DONE'); return; }
      if (D.minor(e)) { stop = bad('未成年保護開著，不能付 TA 提出的款項。沒有扣款', 403, 'MINOR'); return; }
      if (!c.on) { stop = bad('給 TA 的卡已經收回，要先恢復才能付。沒有扣款', 403, 'REVOKED'); return; }
      if (c.frozen) { stop = bad('給 TA 的卡凍結了，要先解凍才能付。沒有扣款', 403, 'FROZEN'); return; }
      if (used(e, r.char_id, c) + v > c.limit) { stop = bad('超過你給 TA 的額度了，沒有扣款。可以到卡包調整', 403, 'LIMIT'); return; }
      if (v > D.balance(e)) { stop = bad('錢包餘額不夠，沒有扣款', 402, 'BALANCE'); return; }
      e.db.run("UPDATE pay_drafts SET status = 'paid', done_at = ? WHERE id = ? AND status = 'ask'", now, r.id);
      D.charge(e, v, { title: r.title, cat: r.cat, char: r.char_id, memo: ch.name + '請你付的' });
      done = { ok: true };
    });
    if (stop) return stop;
    var r = row(e, id);
    if (!done.again) {
      mark(e, D, r, 'paid');
      tell(e, D, r, ch, '你付了' + ch.name + '提的「' + r.title + '」' + Math.round(+r.amount) + ' 元',
        '對方剛剛按下付款，付了你提的「' + line(r.title, 24) + '」' + Math.round(+r.amount) + ' 元（WARMTH PAY 模擬餘額）。用你的方式說一句，真心就好，不要再提別的要付的東西。', '對方付了你提的「' + line(r.title, 24) + '」');
    }
    done.ask = out(e, r, D);
    return done;
  }
  /** 不付。說不永遠可以：卡凍結、過期、額度不夠都不影響 */
  function decline(e, D, id) {
    var r = row(e, id); if (!r) return bad('找不到這張付款單', 404);
    if (r.status === 'no') return { ok: true, again: true, ask: out(e, r, D) };
    sweep(e, D); r = row(e, id);
    if (r.status !== 'ask') return bad(r.status === 'expired' ? '這張付款單已經過期了' : '這張付款單已經處理過了', 409, 'DONE');
    e.db.run("UPDATE pay_drafts SET status = 'no', done_at = ? WHERE id = ? AND status = 'ask'", e.now().getTime(), r.id);
    mark(e, D, r, 'no');
    var ch = D.char(e, r.char_id);
    if (ch) tell(e, D, r, ch, '你沒有付「' + r.title + '」', '對方決定不付你提的「' + line(r.title, 24) + '」。大方接受，別問為什麼、別失落給對方看、別再提這件事，自然地聊別的。', '');
    return { ok: true, ask: out(e, row(e, id), D) };
  }
  /** 真錢：你自己在官方頁面付完，回來標記。餘溫沒有經手，也沒辦法核對 */
  function selfPaid(e, D, id) {
    var r = row(e, id); if (!r) return bad('找不到這張付款單', 404);
    if (!r.src) return bad('這筆用的是 WARMTH PAY，請按付款');
    if (r.status === 'self') return { ok: true, again: true, ask: out(e, r, D) };
    if (r.status !== 'ask' && r.status !== 'expired') return bad('這張付款單已經處理過了', 409, 'DONE');
    e.db.run("UPDATE pay_drafts SET status = 'self', done_at = ? WHERE id = ?", e.now().getTime(), r.id);
    mark(e, D, r, 'self');
    var ch = D.char(e, r.char_id), nm = REAL[r.src] ? REAL[r.src].n : '官方頁面';
    if (ch) tell(e, D, r, ch, '你說「' + r.title + '」在' + nm + '付好了（餘溫沒有經手）', '對方說自己在' + nm + '付了你提的「' + line(r.title, 24) + '」。這是對方自己花的真錢，餘溫沒有經手也看不到。真心謝一句，不要再提別的要付的東西。', '對方自己在' + nm + '付了你提的「' + line(r.title, 24) + '」');
    return { ok: true, ask: out(e, row(e, id), D) };
  }
  // 聊天裡留一行小字，再讓 TA 知道結果。TA 那邊出錯不影響已經完成的付款
  function tell(e, D, r, ch, sys, hint, mem) {
    try {
      // A deleted card is still in the wallet. Its result no longer
      // belongs in any conversation, including the character's main room.
      if (!r.msg_id || D.minor(e)) return;
      var m=e.db.get("SELECT conversation_id,created_at,meta FROM messages WHERE id=? AND sender=? AND kind='action' AND deleted_at IS NULL",r.msg_id,r.char_id);
      if (!m) return;
      var meta=JSON.parse(m.meta), act=meta?.action;
      if (meta.recalled || act?.type!=='payreq' || act.askId!==r.id) return;
      var conv=D.conv(e,m.conversation_id);
      if (!conv || conv.id!==m.conversation_id || conv.type!=='direct' ||
          conv.members?.length!==1 || conv.members[0]!==ch.id ||
          !(m.created_at>Number(conv.settings?.sealAt||0))) return;
      D.sys(e, conv.id, sys);
      if (mem && !meta.noMem) D.memory(e, conv, ch, mem);
      D.reply(e, conv, ch, '（導演提示）' + hint);
    } catch (x) { console.error('[pay ask]', x); }
  }

  // ---------- 卡包頁 ----------
  function view(e, D, visible) {
    sweep(e, D);
    var minor = !!D.minor(e), people = visible || D.chars(e);
    // Display projection only. Each confirmation still checks permission,
    // daily allowance and balance at the time the user makes the decision.
    var settings = people.length && D.cardSettings?.(e, people.map(ch => KEY + ch.id));
    var day = since(e,'day'), month = since(e,'month');
    var totals = new Map();
    if (people.length) {
      var summary = e.db.all(`SELECT char_id,COUNT(*) AS total,
        SUM(CASE WHEN at>=? THEN 1 ELSE 0 END) AS count_today,
        SUM(CASE WHEN status='paid' AND done_at>=? THEN amount ELSE 0 END) AS paid_today,
        SUM(CASE WHEN status='paid' AND done_at>=? THEN amount ELSE 0 END) AS paid_month
        FROM pay_drafts WHERE kind='request' AND char_id IN (` + people.map(()=>'?').join(',') + ') GROUP BY char_id',
        day,day,month,...people.map(ch => ch.id));
      for (var row of summary) totals.set(row.char_id, row);
    }
    return { minor: minor, perDay: perDay(), limits: LIMITS, limitMax: LIMIT_MAX,
      open: e.db.all("SELECT * FROM pay_drafts WHERE kind = 'request' AND status = 'ask' ORDER BY at DESC LIMIT 20").map(function (r) { return out(e, r, D); }),
      cards: people.map(function (ch) {
        var stats = totals.get(ch.id) || {}, c = cfg(e, ch.id, settings);
        var u = Math.round(+(c.period === 'day' ? stats.paid_today : stats.paid_month) || 0);
        return { charId: ch.id, charName: ch.name, on: c.on, frozen: c.frozen, limit: c.limit, period: c.period, face: c.face, card4: c.card4, used: u, left: Math.max(0, c.limit - u), today: today(e, ch.id, +stats.count_today || 0),
          count: +stats.total || 0 };
      }) };
  }
  function log(e, D, id) { sweep(e, D); return e.db.all("SELECT * FROM pay_drafts WHERE kind = 'request' AND char_id = ? ORDER BY at DESC, rowid DESC LIMIT 60", id).map(function (r) { return out(e, r, D); }); }
  function setCard(e, D, id, b) {
    if (!D.char(e, id)) return bad('找不到角色', 404);
    var c = cfg(e, id), n = Object.assign({}, c);
    if (b.on !== undefined) { if (typeof b.on !== 'boolean') return bad('資料格式不對'); n.on = b.on; }
    if (b.frozen !== undefined) { if (typeof b.frozen !== 'boolean') return bad('資料格式不對'); n.frozen = b.frozen; }
    if (b.limit !== undefined) { var v = num(b.limit); if (!(v >= 1 && v <= LIMIT_MAX)) return bad('額度要在 1～' + LIMIT_MAX + ' 之間'); n.limit = v; }
    if (b.period !== undefined) { if (b.period !== 'day' && b.period !== 'month') return bad('資料格式不對'); n.period = b.period; }
    if (b.face !== undefined) { if (FACES.indexOf(b.face) < 0) return bad('沒有這個卡面'); n.face = b.face; }
    e.db.setSetting(KEY + id, n);
    return { ok: true, card: n };
  }

  /** /api/pay/ask… ：GET /（總覽）、GET /log/:角色、PUT /card/:角色、POST /:id/pay|no|self、GET /:id */
  async function handle(e, c, D, current) {
    const stale=()=>c.json({error:"帳號或存檔已切換，請重新開啟生活錢包。",code:"STALE"},409);
    if (current && !current()) return stale();
    var path = new URL(c.req.url).pathname.replace(/^\/api\/pay\/ask\/?/, '').split('/').filter(Boolean).map(decodeURIComponent), how = c.req.method, r;
    var send = function (x) { return x.error ? c.json({ error: x.error, code: x.code }, x.status || 400) : c.json(x); };
    if (how === 'GET') {
      if (!path[0]) return c.json(view(e, D));
      if (path[0] === 'log' && path[1]) return c.json({ log: log(e, D, path[1]) });
      sweep(e, D); r = row(e, path[0]);
      if (!r) return c.json({ error: '找不到這張付款單' }, 404);
      var k = cfg(e, r.char_id);
      return c.json({ ask: out(e, r, D), balance: D.balance(e), sym: D.sym(e), minor: !!D.minor(e), face: k.face, card4: k.card4, card: { on: k.on, frozen: k.frozen, limit: k.limit, period: k.period, left: Math.max(0, k.limit - used(e, r.char_id, k)) }, url: REAL[r.src] ? REAL[r.src].url : '' });
    }
    var body = await c.req.json().catch(function () { return null; });
    if (current && !current()) return stale();
    if (!body || typeof body !== 'object') return c.json({ error: '資料格式不對' }, 400);
    if (how === 'PUT' && path[0] === 'card' && path[1]) r = setCard(e, D, path[1], body);
    else if (how === 'POST' && path[1] === 'pay') {
      try { r=settle(e,D,path[0],body); }
      catch { return c.json({code:'LEDGER',error:'目前無法核對這張付款單，請先查看生活帳本。'},503); }
    }
    else if (how === 'POST' && path[1] === 'no') r = decline(e, D, path[0]);
    else if (how === 'POST' && path[1] === 'self') r = selfPaid(e, D, path[0]);
    else return c.json({ error: 'not found' }, 404);
    const saved=r.error || await D.flush(e);
    if (current && !current()) return stale();
    if (!saved) return c.json({ code: 'SAVE', error: path[1] === 'pay' ? '已經扣款，但還沒存進這台裝置。先別關掉餘溫，清出空間後再存一次（不會重複扣）' : '已經改好，但還沒存進這台裝置。先別關掉餘溫，清出空間後再存一次' }, 507);
    try { e.bus.publish({ type: 'refresh', scope: 'wallet' }); } catch (x) { /* 沒有別的視窗 */ }
    return send(r);
  }

  /** 給支援工具的模型 */
  function tool(e, D, conv, ch) {
    var c = cfg(e, ch.id);
    if (D.minor(e) || !c.on || c.frozen) return [];
    return [{ name: 'wallet_request_pay', description: '請對方付一筆錢（一起吃飯、訂位、你想要的東西）。只會在聊天裡放一張付款單，對方按付款、再確認一次才會付；你不能替對方付，也不要說已經付好了。只有真的需要時才用，不施壓。要花真錢買現實裡的東西才填 platform，餘溫不代付，只會帶對方去官方頁面自己付。',
      schema: { type: 'object', properties: { title: { type: 'string', description: '付什麼，簡短說清楚' }, amount: { type: 'number', description: '金額（整數）' }, reason: { type: 'string', description: '想說的一句話' }, platform: { type: 'string', description: '只有要花真錢才填：' + Object.keys(REAL).map(function (k) { return k + '＝' + REAL[k].n; }).join('、') } }, required: ['title', 'amount'] },
      run: async function (n) {
        var r = ask(e, D, conv, ch, n);
        return r.error ? { content: r.error, isError: true, chip: '付款單沒有送出' } : { content: r.again ? '同一張付款單還在等對方決定，沒有重複送出。別催' : '付款單已經給對方，等對方決定。還沒有付款', chip: r.again ? '付款單還在等你決定' : '請你付一筆錢' };
      } }];
  }

  var API = { v: 1, REAL: REAL, FACES: FACES, LIMITS: LIMITS, HOLD: HOLD, cfg: cfg, used: used, ask: ask, parse: parse, fromText: fromText, note: note, tool: tool, settle: settle, decline: decline, selfPaid: selfPaid, sweep: sweep, view: view, log: log, setCard: setCard, handle: handle };
  root.YWPayAsk = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
