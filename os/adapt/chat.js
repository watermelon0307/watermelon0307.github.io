// Only loaded by Main.dc.html. Shared helpers live in ../adapters.js.
'use strict';
window.WOS?.bindPageAdapter?.('Main', function ({
  W, LIVE, localMap, localMapPut, slotKey, hashHue, hsl, lastChar,
    getAff, saveAff, checkedAff, checkAff, affStorage, unsavedAff, ringOut, keepLine, loadScript, repairAsset, dreamVapor
}) {
  // TA 回覆最後的手機動作標記 [[手機 …]]：外殼的 phone-agent.js 負責執行，聊天畫面只顯示其餘的文字
  // 記帳標記 [[記帳 …]]（舊訊息裡的，功能已收掉）、[[查崗 …]]（snoop.js 跳卡片問你）、[[代購 …]]（shop-agent.js 跳確認卡）：聊天畫面都不顯示
  var PHONE_MARK = /\[\[\s*(?:手機\s+|記帳\s+|付款\s+|音樂\s+|音乐\s+|查崗|代購|美團|美团|工作區|工作区)[^\]]*\]\]/g; PHONE_MARK = new RegExp(PHONE_MARK.source + '|\\[\\[\\s*工具\\s[\\s\\S]*?\\]\\]', 'g');   // 萬物互聯的工具標記（os/mcp-agent.js，參數是 JSON，可能有 ]）
  function noMark(t) { return String(t || '').replace(PHONE_MARK, '').replace(/[ \t]+\n/g, '\n').trim(); }
  // 語音的聲音效果〔輕笑〕、唱的段落〔唱〕…〔/唱〕（外殼的 yw-vfx.js）：泡泡和轉文字裡不顯示括號，唱的段落前後加 ♪
  function vfxShow(t) { var F = null; try { F = window.top.YWVfx || null; } catch (e) { F = null; } return F && F.has(t) ? F.display(t) : t; }

  /** 把後端訊息轉成設計稿聊天室用的格式；不該顯示的回傳 null。
      圖片、語音、貼圖、紅包、轉帳、照片、分享歌曲、位置、外賣、提醒、戳一戳都保留成自己的類型（chat-plus.js 畫成卡片），
      其他動作與通話、系統訊息照舊是置中的一行字 */
  var PIC_RE = /^(\/uploads\/[\w.-]+|https?:\/\/\S+|data:image\/[\w.+-]+;base64,\S+)$/i;

  function mapMsg(m) {
    var from = m.sender === 'user' ? 'me' : (m.sender === 'system' ? 'sys' : 'npc');
    var meta = m.meta || {}, text = String(m.content || ''), act = meta.action || null, out = null;
    var base = function (o) {
      if (typeof meta !== 'object' || Array.isArray(meta) || meta.hidden || meta.error || meta.rejected || meta.visit!=null) o.branchBlocked=true;
      // A recall can arrive before the POST acknowledgement. Keep its link
      // to the optimistic row without retaining any of the recalled text.
      if (from === 'me' && (m.kind === 'text' || m.kind === 'voice') && typeof meta.operationId === 'string') o.operationId = meta.operationId;
      return Object.assign({ sid: m.id, srv: true, from: from, text: '', ts: Number.isFinite(m.createdAt) ? m.createdAt : Number(m.createdAt) || Date.now(), turn: m.turnId || null, srvKind: m.kind, reacts: meta.reactions || null, edited: !!meta.edited }, o);
    };
    // 撤回的訊息只顯示一行提示，不顯示原文（以前角色撤回的內容會照樣出現）
    if (meta.recalled && from !== 'sys') return base({ from: 'sys', text: (from === 'me' ? '你' : '對方') + '撤回了一則訊息', recalled: true });
    // 串門（角色去找另一個角色聊天）：開頭、每一句、結尾都畫成同一段框起來的區塊（chat-visit.js）
    if (meta.visit && typeof meta.visit === 'object' && (m.kind === 'system' || m.kind === 'text' || m.kind === 'voice')) {
      return base({ from: 'sys', xk: 'visit', visit: meta.visit, vSender: String(m.sender || ''), text: noMark(meta.transcript && m.kind === 'voice' ? meta.transcript : text) || ' ' });
    }
    // TA 唱給你聽的歌（玩家自己架的唱歌服務做的，yw-cover-api.js 寫的 meta.cover）：chat-sing.js 畫成歌的卡片（播放、波形、收藏）
    if (meta.cover && typeof meta.cover === 'object' && from === 'npc' && typeof meta.cover.url === 'string') {
      var cv = meta.cover;
      return base({ xk: 'song', type: 'song', text: noMark(text), sng: { url: String(cv.url), title: String(cv.title || ''), sec: +cv.sec || 0, peaks: Array.isArray(cv.peaks) ? cv.peaks.slice(0, 48).map(Number) : [] } });
    }
    switch (m.kind) {
      case 'text':
        if (meta.screen && meta.ocr && from==='me') {
          out=base({text:text+'\n'+String(meta.ocr).slice(0,3900),screenText:true});
          break;
        }
        // 傳給 TA 的文件（chat-files.js 畫成檔案卡）：泡泡裡只放你說的那句話，檔名和字數在卡片上，全文點開才讀
        if (Array.isArray(meta.files) && meta.files.length) {
          out = base({ text: String(meta.caption || ''), files: meta.files.slice(0, 4).map(function (f) { f = f || {}; return { name: String(f.name || '未命名檔案'), kind: String(f.kind || 'txt'), size: +f.size || 0, chars: +f.chars || 0, total: +f.total || +f.chars || 0, head: String(f.head || '') }; }), fdHead: !!meta.fdHead });
          break;
        }
        out = base({ text: vfxShow(noMark(text)) }); break;
      case 'voice': {
        var vraw = noMark(meta.transcript || text), vt = vfxShow(vraw);
        // 自動轉成語音的普通回覆，原本已經顯示過文字。重讀舊紀錄時也沿用這個判斷。
        var autoText = from === 'npc' && !!m.turnId && !!meta.gen && !meta.asked && !meta.sing;
        out = base({ voice: { tx: vt, raw: vraw, autoText: autoText, sing: !!meta.sing, dur: Math.max(1, Math.min(meta.audio ? 600 : 60, Math.round(+meta.durationSec || Array.from(vt).length / 4) || 1)) } });
        // 自己按住說話時留下的原聲；noText＝當時沒有轉成文字
        if (from === 'me' && meta.audio && /^\/uploads\/va_[\w.]+$/.test(String(meta.audio.url || ''))) { out.voice.audio = String(meta.audio.url); if (meta.noText) { out.voice.noText = true; out.voice.tx = out.voice.raw = ''; } }
        break;
      }
      case 'image': {
        var pic = PIC_RE.test(text.trim()) ? text.trim() : String(meta.url || meta.image || '');
        out = pic ? base({ pic: pic, text: String(meta.caption || '') }) : base({ text: '［圖片］' + (meta.caption ? ' ' + meta.caption : '') });
        // 一次傳好幾張（grp）、影片（vid）、從餘溫相簿挑的（alb）：chat-pics.js 畫成一疊
        if (pic) { out.grp = meta.grp && +meta.grp.n > 1 ? meta.grp : null; out.vid = meta.video || null; out.alb = meta.album || null; }
        break;
      }
      case 'sticker': {
        var st = meta.sticker || {}, nm = String(st.name || meta.name || text).trim();
        if (st.url) { out = base({ type: 'stk', stkUrl: String(st.url), stkName: nm, stkMean: String(st.meaning || '') }); break; }
        // 自己傳的表情（這台裝置記得是哪一張）；內建表情用名字對；都對不到就顯示名字
        var mine = from === 'me' ? localMap('stk')[m.id] : '';
        out = base({ type: 'stk', stkId: mine || '', stkName: nm.replace(/（[^）]*）$/, ''), text: '［貼圖］' + nm.replace(/（[^）]*）$/, '') });
        break;
      }
      case 'action': {
        var ty = act && act.type;
        if (ty === 'redpacket' || ty === 'transfer') {
          var stt = String(act.status || '');
          if (from === 'npc' && stt === 'returned') { out = base({ from: 'sys', text: text, icon: ty === 'redpacket' ? 'rp' : 'tf' }); break; }
          // 轉帳一送出錢就到 TA 的錢包了（後端不會再改狀態），所以直接是「已收款」；紅包要等 TA 決定收下或退回
          out = base({ type: ty === 'redpacket' ? 'rp' : 'tf', amt: Math.max(0, Math.round(+act.amount || 0)), note: String(act.note || '') || (ty === 'redpacket' ? '恭喜發財，大吉大利' : ''),
            st: from === 'me' ? (stt === 'returned' ? 'back' : stt === 'received' || stt === 'accepted' || ty === 'transfer' ? 'got' : 'sent') : stt === 'expired' ? 'back' : act.packetId && stt === 'received' ? 'got' : 'new' });
          if (from === 'npc' && act.packetId) out.pkt = String(act.packetId);   // WARMTH PAY：要到後端領取（24 小時沒領退回）
          var sk0 = from === 'me' ? localMap('skin')[m.id] : null;
          if (sk0 && sk0.skin) { out.skin = sk0.skin; if (sk0.mimg) out.mimg = sk0.mimg; }
        } else if (ty === 'card' || ty === 'bill' || ty === 'payreq') {
          out = base({ from: 'sys', text: text, icon: 'none', pay: act });   // WARMTH PAY：角色給的卡、記帳建議、請你付款（chat-menu.js 畫成卡片）
        } else if (ty === 'photo') {
          out = base({ pic: String(act.url || act.image || ''), picCap: String(act.caption || ''), picGrad: Array.isArray(act.gradient) ? act.gradient.slice(0, 3) : null, text: '' });
          if (meta.video && out.pic) { out.vid = meta.video; out.picCap = (out.picCap ? out.picCap + '・' : '') + 'AI 生成'; }   // TA 拍的影片（yw-clip.js）：這裡放封面，點開播放
        } else if (ty === 'poke') {
          out = base({ from: 'sys', text: text, icon: 'care' });
        } else if (ty === 'bond') {
          out = base({ card: { kind: 'bond', t: String(act.t || '好友'), st: String(act.st || 'pending'), content: text } });
        } else if (ty === 'bond_reply' || ty === 'couple_reply') {
          out = base({ from: 'sys', text: text.replace(/^（|）$/g, ''), icon: 'care' });
        } else if (ty === 'couple_invite') {   // 情侶空間的邀請（os/Couple.html 接受）
          out = base({ card: { kind: 'couple_invite', st: String(act.st || 'pending'), inviteId: String(act.inviteId || ''), line: String(act.line || ''), content: text } });
        } else if (ty === 'choice') {   // 選項卡（chat-live.js 畫）：TA 出的題，選完發出
          out = base({ from: 'sys', xk: 'choice', text: '［選項卡］' + String(act.q || ''), choice: { q: String(act.q || ''), opts: Array.isArray(act.opts) ? act.opts.map(String).slice(0, 6) : [], multi: !!act.multi, st: String(act.st || 'open'), picked: Array.isArray(act.picked) ? act.picked : [], other: String(act.other || '') } });
        } else if (ty === 'memfile') {   // 記憶檔案的確認卡（chat-memfile.js 畫）：沒按「記下來」就沒有寫
          out = base({ from: 'sys', xk: 'memfile', text: text, mf: act });
        } else if (ty === 'clip') {   // TA 想拍一段影片（chat-clip.js 畫）：按了才送出
          out = base({ from: 'sys', xk: 'clip', text: text, clip: act });
        } else if (ty === 'checkin') {
          out = base({ from: 'sys', text: '今天打卡了' + ((act.n | 0) > 1 ? ' · 連續 ' + (act.n | 0) + ' 天' : ''), icon: 'care' });
        } else if (ty === 'music' || ty === 'location' || ty === 'order' || ty === 'remind' || ty === 'mtplan' || ty === 'dyfeed' || ty === 'agent' || ty === 'flow' || ty === 'gift' || ty === 'docfile') {   // gift：禮物卡片（chat-gift.js 畫）
          out = base({ card: Object.assign({}, act, { kind: ty, content: text, song: meta.song || null }) });
        } else if (ty === 'read_start' || ty === 'read_tick' || ty === 'read_mark' || ty === 'read_end') {
          // 一起看書（os/Read.html）帶來的段落：置中一行字、不配預設的電話圖示；拿掉外層括號，「邀你一起看《書》 · 第 3／10 段：「…」」（存的內容不變，TA 看到的也不變）
          out = base({ from: 'sys', text: text.replace(/^（|）$/g, '').replace('，讀到', ' · ').replace('；這一段的內文：', '：'), icon: 'none' });
        } else out = base({ from: 'sys', text: text });
        break;
      }
      case 'call': case 'system':
        // 通話（chat-call.js 畫成卡片，點開看這通電話說了什麼、再打一次）：後端存的是「通話 mm:ss」「未接來電」「對方已拒接」
        if (m.kind === 'call') { out = base({ from: 'sys', xk: 'call', text: text, call: { id: String(meta.callId || ''), dur: Math.max(0, Math.round(+meta.durationSec || 0)), lines: Array.isArray(meta.transcript) ? meta.transcript : null, missed: !!meta.missed, declined: !!meta.declined, video: !!meta.video, out: from === 'me' } }); break; }
        // 搬到別的頻道（chat-channels.js 畫成一行，點了可以過去看或移回來）
        if (m.kind === 'system' && meta.moved) { out = base({ from: 'sys', xk: 'moved', text: text, moved: { to: String(meta.moved.to || ''), n: +meta.moved.n || 0 } }); break; }
        // 封檔線、一章的結尾（chat-tidy.js 畫成一條線）：最新的那條（on）以上的對話不再送給 TA；chap 有提要，TA 每一輪帶著
        if (m.kind === 'system' && (meta.seal || meta.chap)) { var cp = meta.chap; out = base({ from: 'sys', xk: 'seal', text: text || '以上的對話已封檔', seal: { n: +meta.n || 0, by: +meta.by || 0, on: !!meta.seal, chap: cp ? { id: String(cp.id || ''), no: +cp.no || 1, title: String(cp.title || ''), on: cp.on !== false } : null } }); break; }
        if (m.kind === 'system' && Array.isArray(meta.ops) && meta.ops.length) { out = base({ from: 'sys', xk: 'op', text: text, op: { ok: meta.ops.every(function (x) { return x && x.st === 'done'; }), items: meta.ops.slice(0, 6) } }); break; }
        out = base({ from: 'sys', text: text });
        if (meta.blockedNote || meta.verifyOk) { out.icon = 'none'; if (meta.verify) out.verify = true; }   // TA 把你拉黑：「…開啟了朋友驗證…」＋「傳送朋友驗證」
        if (meta.fileNote) out.icon = 'file';   // 工作區的小字（圖示由 chat-docs.js 換）
        if (meta.payNote) out.icon = meta.icon === 'rp' ? 'rp' : 'tf';
        if (meta.versionNote) out.icon = 'ver';   // 換性格版本、換形態（糖糖開播變超天醬）：「…換成了…」那一句配一顆星星，不是電話
        if (meta.listenSwap) out.icon = 'music';   // 一起聽的時候你換了歌：「你換了《歌名》」（TA 下一次回覆就知道）   // WARMTH PAY 的系統訊息（領紅包、收卡、過期退回）
        // AI 回覆沒送出：chat-err.js 畫成錯誤卡（原因、怎麼辦、重試、去設定）；舊的訊息只有內容，也一樣認得
        if (m.kind === 'system' && (meta.error || /^（[^）]{0,60}?訊息沒送出：/.test(text))) out.err = { meta: meta, text: text };
        break;
      // 思路（chat-live.js 畫成折疊）：這一輪想起的記憶、模型的思考、TA 心裡的盤算
      case 'thinking':
        out = base({ from: 'sys', xk: 'think', think: { label: text, thinking: String(meta.thinking || ''), note: String(meta.note || ''), mems: Array.isArray(meta.mems) ? meta.mems.map(String).slice(0, 5) : [], memIds: meta.memIds && typeof meta.memIds === 'object' ? meta.memIds : {}, memMark: meta.memMark && typeof meta.memMark === 'object' ? meta.memMark : {}, memWhy: meta.memWhy && typeof meta.memWhy === 'object' ? meta.memWhy : {}, ms: +meta.ms || 0 } });
        break;
      // 工具：聯網搜索畫成搜索卡（搜了什麼、引用了哪條）；其他工具是一行可以點開的操作卡片（chat-live.js；參數與結果在 meta.op）
      case 'tool':
        if (!meta.search || typeof meta.search !== 'object') {
          if (meta.tool === 'block_user' || !text.trim()) return null;   // 拉黑另外有自己的提示
          out = base({ from: 'sys', xk: 'op', text: text, op: { tool: true, ok: meta.ok !== false, items: meta.op && typeof meta.op === 'object' ? [meta.op] : [] } });
          break;
        }
        out = base({ from: 'sys', xk: 'search', search: meta.search, searchOk: meta.ok !== false });
        break;
      default: return null;
    }
    if (!out) return null;
    if (!String(out.text || '').trim() && !out.pic && !out.picGrad && !out.picCap && !out.voice && !out.files && !out.type && !out.card && !out.xk) return null;
    // 引用：發言者、選取的一段、多重引用、原訊息撤回／刪除（後端 meta.quote／meta.quotes；畫法在 chat-ops.js）
    var qs = Array.isArray(meta.quotes) && meta.quotes.length > 1 ? meta.quotes : meta.quote ? [meta.quote] : [];
    if (qs.length && qs[0]) {
      var q0 = qs[0], qn = function (x) { return { id: String((x && x.id) || ''), sender: String((x && x.sender) || ''), text: String((x && x.text) || ''), part: String((x && x.part) || ''), kind: String((x && x.kind) || 'text'), gone: String((x && x.gone) || ''), at: Number(x && x.at) || 0 }; };
      out.q = Object.assign(qn(q0), { n: qs.length, by: String(q0.by || ''), all: qs.map(qn) });
      out.quote = q0.gone ? (q0.gone === 'recalled' ? '原訊息已撤回' : '原訊息已刪除') : (q0.part || String(q0.text || '')) || '［訊息］';
    }
    if (meta.gen) out.gen = meta.gen;            // 訊息詳情：哪個模型寫的
    if (from === 'npc' && meta.usage && typeof meta.usage === 'object') out.usage = meta.usage;   // 這次回覆的上下文用量、快取（長按看；chat-more.js）
    // 轉發的聊天記錄：畫成一張卡片，點開看全部（chat-more.js）
    if (meta.fwd && typeof meta.fwd === 'object' && Array.isArray(meta.fwd.items)) out.fwd = { part: Array.isArray(meta.fwd.part) ? meta.fwd.part.slice(0, 2).map(Number) : null, a: String(meta.fwd.a || '我'), b: String(meta.fwd.b || 'TA'), n: +meta.fwd.n || meta.fwd.items.length, items: meta.fwd.items.slice(0, 60).map(function (x) { return { s: x && x.s === 'me' ? 'me' : 'npc', n: String((x && x.n) || ''), t: String((x && x.t) || ''), at: +(x && x.at) || 0 }; }) };
    if (from === 'npc' && Array.isArray(meta.refs)) {   // 句尾的引用號：這一則用到哪幾條搜尋結果（chat-live.js 畫、點開看來源）
      var rfs = meta.refs.filter(function (x) { return x && +x.n > 0 && /^https:\/\//.test(String(x.u || '')); }).slice(0, 8);
      if (rfs.length) out.refs = rfs.map(function (x) { return { n: +x.n, t: String(x.t || ''), u: String(x.u), src: String(x.src || ''), s: String(x.s || '') }; });
    }
    if (meta.noMem) out.noMem = true;            // 不納入記憶
    if (meta.memId) out.memId = String(meta.memId);   // 已加進長期記憶
    if (meta.userRevision) out.userRevision=true;
    if (meta.original && meta.edited) out.orig = String(meta.original);
    // 只說原文的角色：中文字幕跟著訊息存（meta.sub）；補翻譯失敗時 meta.subErr，畫面上可以點一下重試
    out.sub = from === 'npc' && typeof meta.sub === 'string' ? meta.sub : '';
    out.subErr = from === 'npc' && !!meta.subErr;
    if (from === 'me' && meta.rejected) out.rejected = true;   // TA 把你拉黑了：這則被拒收
    // 悄悄話：只有你看得到（泡泡下方折起來的一條；chat-whisper.js）。keep＝留住，之後的對話與想起記憶也用得到
    if (from === 'me' && meta.whisper && typeof meta.whisper === 'object' && meta.whisper.t) out.wh = { t: String(meta.whisper.t), keep: !!meta.whisper.keep };
    // 內心獨白：TA 沒說出口的那一句（後端 meta.os），泡泡下方折起來，點一下才看得到（chat-tidy.js）
    if (from === 'npc' && typeof meta.os === 'string' && meta.os.trim()) out.os = meta.os.trim().slice(0, 400);
    if (meta.manual) out.manual = true;          // 補記的一則（不是當時真的傳的；chat-tidy.js）
    return out;
  }

  var SKIN_KEY = 'warmth.os.skin';

  // ============================================================
  // 聊天室外觀：跟著介面工作室「套用」的主題（氣泡、背景、字體、字級）
  // 在聊天室自己的「外觀」裡改了任何東西，就改用聊天室自己的設定（最後動手的為準）
  // ============================================================
  function readSkin() { try { var o = JSON.parse(localStorage.getItem(SKIN_KEY) || 'null'); return o && o.v === 1 ? o : null; } catch (e) { return null; } }
  function loadFont(href) {
    if (!href || document.querySelector('link[data-wos-font="' + href + '"]')) return;
    var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; l.setAttribute('data-wos-font', href); document.head.appendChild(l);
  }
  function rgbaOf(hex, a) {
    var m = /#([0-9a-f]{6})/i.exec(String(hex || ''));
    if (!m) return 'rgba(255,255,255,' + a + ')';
    var n = parseInt(m[1], 16);
    return 'rgba(' + ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255) + ',' + a + ')';
  }
  W.adapt('Main', function (inst) {
    var t0 = Date.now(), style = null;
    var oTheme = inst.lookTheme, oShape = inst.shapeOf, oWall = inst.wallVals, oSet = inst.lookSet;
    function cur() { var k = readSkin(), c = k && k.chat && k.chat.active ? k.chat : null; if (c && window.YWThemeWall && window.YWThemeWall.id(c.wall)) c.wall = window.YWThemeWall.turn(c.wall); return c; }   // 主題桌布：直橫換成對的那張
    // 只給某一位的背景（介面工作室的「專屬設定」）；使用者在聊天室替這位選過的（own）優先。氣泡在 chat-look.js
    function ownWall(who) { var w = ((inst.state && inst.state.look || {}).wall || {})[who]; return !!(w && w.own); }
    function wallSkin(who) { var k = readSkin(), w = k && k.who && k.who[who]; return w && w.hasWall && w.wall && !ownWall(who) ? w : null; }
    // 消息列表本身是設計稿寫死的星夜配色：主題啟用時，用 CSS 變數把背景、玻璃卡片和文字顏色換掉
    var RULES = [
      'html.wos-skin .wos-fit{background:var(--sk-wall)!important;color:var(--sk-tx)!important}',
      'html.wos-skin .wos-fit .gls,html.wos-skin .wos-fit .gc,html.wos-skin .wos-fit .gbtn{background:var(--sk-surf)!important;box-shadow:var(--sk-surfsh)!important;-webkit-backdrop-filter:var(--sk-bf)!important;backdrop-filter:var(--sk-bf)!important;color:var(--sk-tx)!important}',
      'html.wos-skin .wos-fit .gt{background:linear-gradient(120deg,var(--sk-tx) 20%,var(--sk-ac))!important;-webkit-background-clip:text!important;background-clip:text!important}',
      'html.wos-skin .wos-fit .kick{color:var(--sk-muted)!important}',
      'html.wos-skin .wos-fit [style*="color: rgb(140, 155, 194)"],html.wos-skin .wos-fit [style*="color: rgb(174, 188, 220)"],html.wos-skin .wos-fit [style*="color: rgb(120, 137, 176)"]{color:var(--sk-muted)!important}',
      'html.wos-skin .wos-fit [style*="color: rgb(220, 228, 255)"],html.wos-skin .wos-fit [style*="color: rgb(234, 241, 255)"]{color:var(--sk-tx)!important}',
      'html.wos-skin .wos-fit [style*="color: rgb(159, 202, 255)"]{color:var(--sk-ac)!important}',
      'html.wos-skin .wos-fit [style*="box-shadow: rgb(11, 20, 51) 0px 0px 0px 2.5px"]{box-shadow:0 0 0 2.5px var(--sk-b0)!important}',
      'html.wos-skin .wos-fit .tw,html.wos-skin .wos-fit svg[width="390"][height="844"]{display:none!important}'
    ].join('\n');
    function paintFont() {
      var c = cur(), H = document.documentElement;
      if (!style) { style = document.createElement('style'); style.id = 'wos-chatskin'; document.head.appendChild(style); }
      if (!c) { style.textContent = ''; H.classList.remove('wos-skin'); return; }
      if (c.font) loadFont(c.href);
      var v = { '--sk-wall': c.wall, '--sk-tx': c.tx, '--sk-muted': c.muted, '--sk-ac': c.ac, '--sk-surf': c.surf, '--sk-surfsh': c.dark ? 'inset 0 0 0 1px rgba(255,255,255,.1), 0 12px 26px -14px rgba(0,0,0,.6)' : '0 1px 2px rgba(0,0,0,.05), 0 10px 22px -12px rgba(0,0,0,.18)', '--sk-bf': c.bf || 'none', '--sk-b0': c.dark ? '#0B1433' : '#FFFFFF' };
      Object.keys(v).forEach(function (k) { H.style.setProperty(k, v[k]); });
      H.classList.add('wos-skin');
      style.textContent = RULES + (c.font ? '\n.wos-fit{font-family:' + c.font + ' !important}' : '');
    }
    inst.lookTheme = function (base, who, shapeK, cx) {
      var t = oTheme.apply(inst, arguments), c = cx ? null : cur(), w = cx ? null : wallSkin(who);
      if (!c && !w) return t;
      if (w) { t.text = w.tx; t.muted = w.muted; t.bar = w.surf; t.starOp = 0; t.line = rgbaOf(w.tx, 0.16); t.chip = rgbaOf(w.tx, 0.08); }
      if (!c) return t;
      var free = !w && !ownWall(who);   // 這位有自己的背景：字和頂欄跟著那張背景，其他照介面工作室
      if (free) { t.text = c.tx; t.muted = c.muted; t.bar = c.surf; t.line = rgbaOf(c.tx, 0.16); t.chip = rgbaOf(c.tx, 0.08); }
      t.theirs = c.thBg; t.theirsText = c.thInk; t.theirsSh = c.thSh || 'none'; t.theirsBd = c.thOl && c.thOl !== 'none' ? c.thOl : '0';
      t.mine = c.miBg; t.mineText = c.miInk; t.mineSh = c.miSh || 'none'; t.mineBd = c.miOl && c.miOl !== 'none' ? c.miOl : '0';
      t.mineTail = inst.colorTok(c.miBg); t.theirsTail = inst.colorTok(c.thBg);
      t.sendBg = c.send; t.sendInk = c.sendInk; t.sendSh = '0 8px 18px -10px ' + rgbaOf(c.ac, 0.8);
      t.bf = c.bBf || 'none'; t.starOp = 0;
      var fs = Math.round(15 * (c.fscale || 1)); t.fs = fs; t.lh = Math.round(fs * 1.5);
      return t;
    };
    inst.shapeOf = function (k) {
      var sh = oShape.apply(inst, arguments), c = k ? null : cur();
      return c ? [sh[0], sh[1], c.r, c.cr, ''] : sh;
    };
    inst.wallVals = function (who, cx) {
      var v = oWall.apply(inst, arguments), c = cx || ownWall(who) ? null : wallSkin(who) || cur();
      if (!c || !c.wall) return v;
      return { on: true, bg: c.wall, blur: 0, sc: 1, op: 1, dim: 0, dimC: c.dark ? '#050916' : '#FFFFFF', tone: c.dark ? 'dark' : 'light' };
    };
    inst.lookSet = function (fn, opt) {
      // 使用者在聊天室裡自己改外觀：之後以聊天室的設定為準；只改一位（opt.one）不動大家的
      if (!(opt && opt.one) && Date.now() - t0 > 1500) {
        var k = readSkin();
        if (k && k.chat && k.chat.active) { k.chat.active = false; try { localStorage.setItem(SKIN_KEY, JSON.stringify(k)); } catch (e) {} paintFont(); }
      }
      return oSet.apply(inst, arguments);
    };
    paintFont();
    W.refresh();
    window.addEventListener('storage', function (e) { if (e.key === SKIN_KEY) { paintFont(); W.refresh(); } });
  });

  // 聊天背景在別的畫面換了（Icon 工坊的手繪灰套裝「換成我自己的圖／換回原本的」）：開著的聊天跟著換
  W.adapt('Main', function (inst) {
    if (!inst || typeof inst.lookLoad !== 'function' || typeof inst.setState !== 'function') return;
    window.addEventListener('storage', function (e) {
      if (e.key !== 'warmth.chat.look' && !(e.key && e.key.indexOf('warmth.chat.wallimg.') === 0)) return;
      if (e.key.indexOf('warmth.chat.wallimg.') === 0 && !e.newValue && inst.imgs) delete inst.imgs['w_' + e.key.slice(20)];
      try { var L = inst.lookLoad(), p = { look: L }; if (e.key === 'warmth.chat.look' && inst.THEMES && inst.THEMES[L.theme]) p.theme = L.theme; inst.setState(p); } catch (x) { /* 略過 */ }   // 換方案時底色主題也要跟著換
    });
  });

  // 聊天室裡自己那一側的頭像：沒在「聊天室外觀」另外設一張只給聊天室用的，就用你的個人頭像（os/me-avatar.js；/uploads 的跟外殼拿回來換成 blob 網址）。
  //   點自己的頭像 → 看／換個人頭像；還沒設頭像時，「我」的角落有一個小「＋」。換好之後主畫面「你和 TA」也跟著換。
  W.adapt('Main', function (inst) {
    if (!LIVE || !inst || !inst.imgs) return;
    // A single live inbox owns both renderers. Keep only its display data,
    // never the response or a settled request in the parent window.
    const owner=W.draftOwner?.(), H=document.documentElement;
    let profile, stamp, notify, pending, timer, active=false, dirty=true, dead=false;
    const current=()=>!dead && W.isCurrentProfile?.()!==false && W.draftOwner?.()===owner;
    const key='warmth.local.meav.at';
    function lastSave() { try { return localStorage.getItem(key); } catch { return null; } }
    function own() { try { return localStorage.getItem('warmth.chat.meav') || ''; } catch (e) { return ''; } }
    function apply() {
      const src=current() ? own() || profile?.src : '';
      H.classList.toggle('wos-meav-none', !src);
      if ((inst.imgs.meav || '')===(src || '')) return;
      if (src) inst.imgs.meav=src; else delete inst.imgs.meav;
      W.refresh();
    }
    inst.__watchSelf=function (fn) {
      notify=fn;
      // wx.js can attach after the local read, before its panes exist.
      Promise.resolve().then(()=>{ if (notify===fn && profile && current()) fn(profile); });
    };
    function publish(next) {
      profile=next;
      apply();
      notify?.(next);
    }
    function cancel() {
      clearTimeout(timer);
      timer=null;
      if (!pending) return;
      const read=pending;
      pending=null;
      dirty=true;
      read.abort();
    }
    async function load() {
      timer=null;
      if (!dirty || pending || !active || !current()) return;
      const read=pending=new AbortController();
      const valid=()=>pending===read && active && current();
      dirty=false;
      stamp=lastSave();
      try {
        const d=await W.api('/api/home/summary?view=avatar',{signal:read.signal});
        if (!valid()) return;
        if (!d?.user) { dirty=true; return; }
        const {avatar,nickname,name}=d.user;
        const raw=typeof avatar==='string' ? avatar.trim() : '';
        let src='';
        if (raw) {
          await loadScript('me-avatar.js',false,true);
          if (!valid()) return;
          src=await window.WarmthAvatar?.src(raw) || '';
          if (!valid()) return;
          if (!src) dirty=true;
        }
        publish({name:String(nickname || name || ''),src});
      } catch {
        if (valid()) dirty=true; // retry on show/online, not on a timer loop
      } finally {
        if (pending===read) pending=null;
      }
    }
    function changed() {
      if (!current()) return;
      dirty=true;
      if (timer) return;
      cancel();
      // One save notifies via both the host and a cross-frame storage event.
      if (active) timer=setTimeout(load,48);
    }
    function stop() {
      if (dead) return;
      dead=true;
      cancel();
      window.WarmthAvatar?.close();
      publish(null);
      notify=null;
    }
    W.onOwnerChange(stop);
    window.addEventListener('wos:discard',stop,{once:true});
    W.listenHost('yw-user-changed',changed);
    W.listenHost('online',()=>{ if (!timer && dirty) load(); });
    W.onVisibility(show=>{
      active=show;
      if (!show) cancel();
      else load();
    });
    window.addEventListener('storage',function (e) {
      if (!current()) return;
      // A delayed storage event may follow an already completed refresh.
      if (!e.key || (e.key===key && (dirty || !stamp || stamp!==lastSave()))) changed();
      if (!e.key || e.key==='warmth.chat.meav') apply();
    });
    var oRm = inst.meRm;
    if (typeof oRm === 'function') inst.meRm = function () { var r = oRm.apply(inst, arguments); apply(); return r; };
    var st = document.createElement('style');
    st.textContent = '.cr-meav{cursor:pointer}html.wos-meav-none .cr-meav::after{content:"+";position:absolute;right:-4px;bottom:-4px;width:15px;height:15px;border-radius:50%;background:#557DA6;color:#fff;font:700 12px/15px -apple-system,sans-serif;text-align:center;box-shadow:0 0 0 1.5px #fff;pointer-events:none}';
    document.head.appendChild(st);
    apply();
    document.addEventListener('click', function (e) {
      var t = e.target && e.target.closest && e.target.closest('.cr-meav');
      if (!t) return;
      e.preventDefault(); e.stopPropagation();
      loadScript('me-avatar.js',false,true).then(function () {
        if (!current() || !active) return;
        if (!window.WarmthAvatar) return W.toast('頭像工具暫時無法載入，請再試一次');
        window.WarmthAvatar.sheet({
          src: profile?.src,
          known: !!profile && !dirty,
          note: own() ? '「聊天室外觀」裡另外設了一張只給聊天室用的頭像；換了之後，聊天室會改用新的這張。' : '',
          done: function (u) {
            if (!current()) return;
            try { localStorage.removeItem('warmth.chat.meav'); } catch (x) { /* 略過 */ }
            publish({name:profile?.name,src:u});
          }
        });
      });
    }, true);
  });

  // ============================================================
  // 聊天的「角色」分頁（2026-12）：角色搜尋 Library.html?in=chat 嵌在聊天裡，取代舊的「角色庫」入口。
  // 原本的底部、微信風格（wx.js）、各種排版（chat-styles.js）的分頁列都在「消息」右邊多一顆「角色」。
  // 第一次點開才載入；沒選中時發 wos:cover 給它（bridge.js 的 embedFrame），動畫就停下來。
  // 在裡面按返回、或「認識 TA」之後要回聊天：收起＝回到消息分頁。
  // ============================================================
  var HUB_SRC = 'Library.html?in=chat';
  // One entry on the inbox itself, shared by the original layout and all
  // alternate chat skins. Neither feed is downloaded until the user chooses it.
  W.chatAngel = function (head, classic) {
    if (!head || head.querySelector('.chat-angel')) return;
    var tr = window.WCS && window.WCS.t;
    var title = tr ? tr('angelPosts') : 'AI 角色動態與社團';
    var planets = tr ? tr('angelStars') : '興趣星球';
    var bar = document.createElement('div');
    bar.className = 'chat-angel';
    function entry(target, label, tip, path, text) {
      var button = document.createElement('button');
      button.type = 'button';
      button.setAttribute('aria-label', label);
      button.setAttribute('aria-description', tip);
      button.title = tip;
      button.dataset.chatAngel = target;
      button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true">' + path + '</svg>';
      button.appendChild(document.createTextNode(text));
      button.addEventListener('click', function () {
        if (!W.isCurrentProfile()) return;
        W.openNested(target, target === 'Social' ? '#angel' : '');
      });
      bar.appendChild(button);
    }
    entry('Angel', 'ANGEL.NET', title,
      '<path d="M12 11C8 5 3 7 2 4c-.1 5 1.2 9.8 6.4 10.2M4.2 12.5c.4 3.8 3.1 5 6.1 5.1M12 11c4-6 9-4 10-7 .1 5-1.2 9.8-6.4 10.2m4.2-1.7c-.4 3.8-3.1 5-6.1 5.1"/><ellipse cx="12" cy="4.3" rx="3.9" ry="1.5"/><path d="M12 11v9"/>',
      'ANGEL.NET');
    entry('Social', planets, planets,
      '<circle cx="12" cy="12" r="7.35"/><path d="M4.8 11.8C1.9 14.2.4 16.1 1.1 17.3c1.1 2.1 7 1 13-2.1s10-7.1 8.8-8.9c-.6-1-2.6-.9-5.3-.2M5 3.1v3M3.5 4.6h3"/>',
      planets);
    // Give the two social destinations one shared row under the title.
    // The compact glyphs above remain in place for custom chat skins.
    if (!classic && document.documentElement.dataset.chatStyle === 'warmth') {
      const top = head.querySelector('.cs-top[data-k="inbox"]');
      if (top) {
        bar.classList.add('chat-angel-hubs');
        top.appendChild(bar);
        const badges = [
          '<g stroke-width="1.65"><ellipse cx="23" cy="7.4" rx="7.2" ry="2.5" transform="rotate(-9 23 7.4)" fill="none" stroke="#d89b4c"/>' +
          '<path d="M20 34Q9 36 9 26C5 24 4 19 5 13c4 5 10 2 16 9m5 12q11 2 11-8c4-2 5-7 4-13-4 5-10 2-16 9" fill="#fff"/>' +
          '<path d="M8 25q2 1 6 1m24-1q-3 1-6 1" fill="none"/>' +
          '<rect x="12.5" y="18" width="21" height="17" rx="4" fill="#c7e4ff"/><path d="m13.5 20 8 6a3 3 0 0 0 3 0l8-6M14 33l6-6m12 6-6-6" fill="none"/></g>' +
          '<path d="m23 22 1.4 3.1 3.1 1.4-3.1 1.4L23 31l-1.4-3.1-3.1-1.4 3.1-1.4Z" fill="#ffda86" stroke="#b98332" stroke-width="1.2"/>',
          '<g stroke-width="1.65"><circle cx="23" cy="22" r="14.5" fill="#e4ddff"/><path d="M13 19a11 11 0 0 1 13-7" fill="none" stroke="white" stroke-width="2.4"/>' +
          '<path d="M9 24C-4 37 4 40 26 29s22-21 10-17l1.4 3C43 15 36 21 24 26S5 33 10 28Z" fill="#fff1cc"/>' +
          '<path d="m33 4 1.6 4.4L39 10l-4.4 1.6L33 16l-1.6-4.4L27 10l4.4-1.6Z" fill="#ffda86" stroke="#be8838" stroke-width="1.2"/></g>'
        ];
        Array.from(bar.children).forEach((button, i) => {
          button.firstElementChild.setAttribute('viewBox', '0 0 46 44');
          button.firstElementChild.innerHTML = badges[i] +
            '<path d="M6 7v4M4 9h4m30 22v4m-2-2h4" stroke-width="1.6"/>';
        });
        return;
      }
    }
    if (classic) {
      const line = document.createElement('div');
      line.className = 'chat-angel-line';
      head.before(line);
      line.append(head, bar);
    } else {
      bar.classList.add('chat-angel-own');
      head.appendChild(bar);
    }
  };

  function hubCss() {
    if (document.getElementById('wos-hub-css')) return;
    var st = document.createElement('style');
    st.id = 'wos-hub-css';
    st.textContent = [
      '.wos-pane.wos-hubpane{--hub-l:0px}',
      'html[data-chat-style="night"] .cs-on > .wos-hubpane{--hub-l:68px}',
      '.wos-hubpane > .wos-hubfr{position:absolute;top:0;left:var(--hub-l);width:calc(100% - var(--hub-l));height:calc(100% - var(--cs-navh, 96px));border:0;display:block;background:#0B1424;opacity:0;transition:opacity .3s}',
      'html[data-chat-style="night"] .cs-on > .wos-hubpane > .wos-hubfr{height:100%}',
      '.wos-hubpane.ready > .wos-hubfr{opacity:1}',
      '.wos-hubpane > .wos-hubwait{position:absolute;left:calc(50% + var(--hub-l) / 2);top:42%;display:flex;gap:7px;transform:translateX(-50%)}',
      '.wos-hubpane > .wos-hubwait i{width:7px;height:7px;border-radius:50%;background:#A9D8F5;opacity:.25;animation:wosHubDot 1.2s ease-in-out infinite}',
      '.wos-hubpane > .wos-hubwait i:nth-child(2){animation-delay:.18s}.wos-hubpane > .wos-hubwait i:nth-child(3){animation-delay:.36s}',
      '.wos-hubpane.ready > .wos-hubwait{display:none}',
      '@keyframes wosHubDot{0%,100%{opacity:.2;transform:translateY(0)}45%{opacity:1;transform:translateY(-4px)}}',
      '@media (prefers-reduced-motion:reduce){.wos-hubpane > .wos-hubwait i{animation:none;opacity:.6}}'
    ].join('\n');
    document.head.appendChild(st);
  }
  /** 把角色搜尋放進一個分頁的底（pane）：o.close＝回消息分頁。回傳 { show(看得見嗎), back() } */
  W.hubTab = function (pane, o) {
    if (pane.__hub) return pane.__hub;
    o = o || {};
    hubCss();
    pane.classList.add('wos-hubpane');
    pane.style.setProperty('background', '#0B1424', 'important');   // 各種排版、主題都會換分頁的底；這一頁固定深藍（行內 !important 才壓得過）
    var fr = document.createElement('iframe'), wait = document.createElement('span');
    fr.className = 'wos-hubfr'; fr.title = '角色搜尋';
    fr.setAttribute('allow', 'clipboard-read; clipboard-write');
    wait.className = 'wos-hubwait'; wait.setAttribute('aria-hidden', 'true'); wait.innerHTML = '<i></i><i></i><i></i>';
    var ready = function () { pane.classList.add('ready'); };
    var emb = W.embedFrame ? W.embedFrame(fr, { close: function () { if (o.close) o.close(); }, ready: ready }) : null;
    fr.addEventListener('load', function () { setTimeout(ready, 1200); });   // 畫面沒回報也一定顯示
    pane.appendChild(fr); pane.appendChild(wait);
    fr.src = HUB_SRC;
    var api = pane.__hub = {
      frame: fr,
      show: function (v) { if (emb) emb.show(v); },
      /** 返回：先收它裡面的抽屜、彈窗、整頁；都沒有就回 false */
      back: function () { try { var Y = fr.contentWindow && fr.contentWindow.YWHub; return !!(Y && Y.back && Y.back()); } catch (e) { return false; } }
    };
    return api;
  };
  /** 外殼按返回：「角色」分頁開著時，先收它裡面的東西，再回消息分頁。cur()＝現在的分頁、pane()＝角色分頁的底、toInbox()＝切回消息 */
  W.hubBack = function (cur, pane, toInbox) {
    var prev = W.handleBack;
    W.handleBack = function () {
      if (cur() === 'hub') { var p = pane(), h = p && p.__hub; if (!(h && h.back())) toInbox(); return true; }
      return prev ? prev.apply(W, arguments) : false;
    };
  };

  // ============================================================
  // 聊天底部：消息／角色／發現／我。角色＝角色搜尋（上面的 W.hubTab）；發現＝朋友圈與其他入口；我＝個人頁（頭像、ID、錢包、表情、外觀、設定）
  // ============================================================
  W.adapt('Main', function (inst) {
    var root = W.root(), nav = root && root.querySelector('.wos-chatnav');
    if (!nav) return;
    var layer = nav.parentElement;
    W.chatAngel(layer.querySelector('h1.gt'), true);
    // Both signed-in shortcuts target this inbox, including after an intro
    // or login redirect. Consume a fixed route once, without forwarding data.
    var entry = location.hash;
    if (LIVE && (entry === '#angel' || entry === '#roles') && W.isCurrentProfile()) {
      history.replaceState(history.state, '', location.pathname + location.search);
      if (entry === '#roles') W.openNested('Angel');
      else W.openNested('Social', '#angel');
    }
    layer.classList.add('wos-iblayer');
    var st = document.createElement('style');
    st.textContent = [
      '.wos-chatnav [data-wos-tab]{color:#8C9BC2;background:transparent;box-shadow:none;transition:background .3s,color .3s,box-shadow .3s}',
      '.wos-chatnav [data-wos-tab].on{color:#8FC0FF;background:rgba(111,180,255,.16);box-shadow:inset 0 0 0 1px rgba(111,180,255,.22)}',
      'html.wos-skin .wos-chatnav [data-wos-tab]{color:var(--sk-muted)}',
      'html.wos-skin .wos-chatnav [data-wos-tab].on{color:var(--sk-ac);background:color-mix(in srgb,var(--sk-ac) 15%,transparent);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--sk-ac) 30%,transparent)}',
      '.wos-iblayer{isolation:isolate}',
      '.wos-iblayer > .wos-chatnav{z-index:4}',
      '.wos-iblayer > .wos-chatnav + div[aria-hidden]{z-index:5}',
      '.wos-pane{position:absolute;inset:0;z-index:3;opacity:0;visibility:hidden;transform:translateY(10px);transition:opacity .26s ease,transform .38s cubic-bezier(.2,.9,.2,1),visibility 0s .26s}',
      '.wos-pane.on{opacity:1;visibility:visible;transform:none;transition:opacity .26s ease,transform .38s cubic-bezier(.2,.9,.2,1),visibility 0s}',
      'html.wos-skin .wos-pane{background:var(--sk-wall)!important}',
      '.wos-paneon > button.pbtn[aria-label="新增"]{opacity:0;pointer-events:none;transform:scale(.8);transition:opacity .2s,transform .2s}',
      '.wos-rows{margin-top:14px;border-radius:24px;overflow:hidden;padding:4px 0}',
      '.wos-row{display:flex;align-items:center;gap:13px;width:100%;padding:11px 16px;box-sizing:border-box;text-align:left;color:inherit;text-decoration:none;background:none;border:0;font:inherit;cursor:pointer}',
      '.wos-row + .wos-row{box-shadow:inset 0 1px 0 rgba(190,215,255,.1)}',
      'html.wos-skin .wos-row + .wos-row{box-shadow:inset 0 1px 0 color-mix(in srgb,var(--sk-tx) 10%,transparent)}',
      '.wos-row .ic{width:38px;height:38px;flex:none;border-radius:13px;display:flex;align-items:center;justify-content:center;color:#fff}',
      '.wos-row .tx{flex:1;min-width:0}',
      '.wos-row b{display:block;font-size:15.5px;font-weight:700}',
      '.wos-row small{display:block;margin-top:2px;font-size:12px;opacity:.62;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.wos-row .ch{flex:none;opacity:.45}',
      '.wos-mecard{display:flex;align-items:center;gap:16px;margin-top:18px;padding:18px;border-radius:26px;color:inherit;text-decoration:none}',
      '.wos-mecard .av{width:72px;height:72px;flex:none;border-radius:22px;background:linear-gradient(135deg,#FFB3D9,#B49CFF);background-size:cover;background-position:center;display:flex;align-items:center;justify-content:center;font-size:28px;font-weight:800;color:#2A1446;box-shadow:0 10px 24px -12px rgba(0,0,0,.6)}',
      '.wos-mecard b{display:block;font-size:21px;font-weight:800;line-height:1.3}',
      '.wos-mecard small{display:block;margin-top:4px;font-size:13px;opacity:.65}'
    ].join('\n');
    document.head.appendChild(st);

    var CH = '<svg class="ch" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>';
    var BACK = '<a href="Home.dc.html" aria-label="回主畫面" class="gls tap" style="width:42px;height:42px;border-radius:21px;display:flex;align-items:center;justify-content:center;color:inherit"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg></a>';
    function ic(bg, d) { return '<span class="ic" style="background:' + bg + '"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg></span>'; }
    function row(o) {
      var inner = ic(o.bg, o.d) + '<span class="tx"><b>' + o.n + '</b>' + (o.s ? '<small>' + o.s + '</small>' : '') + '</span>' + CH;
      return o.href ? '<a class="wos-row" href="' + o.href + '">' + inner + '</a>' : '<button type="button" class="wos-row" data-act="' + o.act + '">' + inner + '</button>';
    }
    function head(t, k) { return '<div style="display:flex;align-items:center;justify-content:space-between">' + BACK + '</div><h1 class="gt" style="margin:16px 0 0;font-size:32px;line-height:38px;letter-spacing:.1em">' + t + '</h1><div class="kick" style="margin-top:8px;letter-spacing:.34em">' + k + '</div>'; }
    var AP = 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM12 3l4.5 7.8M21 12h-9M16.5 19.8L12 12M7.5 19.8L12 12M3 12h9M7.5 4.2L12 12';
    function discoverHtml() {
      return head('發現', 'FIND // DISCOVER') +
        '<div class="gc wos-rows">' + row({ n: '朋友圈', s: '看看大家今天在做什麼', href: 'Moments.dc.html', bg: 'conic-gradient(from 20deg,#FF8FA3,#FFC36B,#7ED957,#4FC3F7,#B49CFF,#FF8FA3)', d: AP }) + '</div>' +
        '<div class="gc wos-rows">' +
          row({ n: 'ANGEL TALK', s: '玩家論壇（連網）', href: 'Forum.dc.html', bg: 'linear-gradient(135deg,#FF9FCF,#9D8CFF)', d: 'M12 3l2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z' }) +
          row({ n: '心情日曆', s: '每天的心情與日常', href: 'Mood.dc.html', bg: 'linear-gradient(135deg,#FFD36B,#FF9F68)', d: 'M12 8a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5' }) +
        '</div>' +
        '<div class="gc wos-rows">' +
          row({ n: '一起聽', s: '網易雲播放器', act: 'music', bg: 'linear-gradient(135deg,#FF9AA8,#E5474F)', d: 'M9 18.5V6l10-2v12.5M9 18.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM19 16.5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z' }) +
          row({ n: '新霓市', s: '城市、工作與居民', href: 'NeonCity.dc.html', bg: 'linear-gradient(135deg,#7CF5FF,#FF6FD8)', d: 'M3 20h18M5 20V10h4v10M9 20V5h5v15M14 20v-8h5v8' }) +
          row({ n: '次元小窩', s: '自介卡、谷子、同好、OC', href: 'Anima.html', bg: 'linear-gradient(135deg,#8FD6B0,#F5B8C8)', d: 'M4 11.2 12 4.8l8 6.4V20H4zM12 17.4l-2.5-2.4a1.6 1.6 0 0 1 2.5-2 1.6 1.6 0 0 1 2.5 2z' }) +
          row({ n: dreamVapor() ? '蒸汽夢境' : '深藍夢境', s: dreamVapor() ? '薰衣草蒸汽波開場與動態桌面（可設成主畫面）' : '月光湖面開場與動態桌面（可設成主畫面）', href: 'Abyss.html', bg: 'linear-gradient(135deg,#73B8FF,#0B1A4A)', d: 'M15.5 4.5A8 8 0 1 0 19.5 16a6.5 6.5 0 0 1-4-11.5zM3 19.5c2-1.5 4-1.5 6 0s4 1.5 6 0 4-1.5 6 0' }) +
        '</div>';
    }
    function meHtml(u) {
      var av = u.av ? ' style="background-image:url(\'' + u.av.replace(/'/g, '%27') + '\')"' : '';
      return head('我', 'ME // PROFILE') +
        '<a class="gc wos-mecard" href="Settings.dc.html"><span class="av"' + av + '>' + (u.av ? '' : esc(u.ini)) + '</span><span style="flex:1;min-width:0"><b>' + esc(u.name) + '</b><small>WARMTH ID：' + esc(u.id) + '</small><small>' + (u.about ? esc(u.about) : '點這裡編輯個人資料') + '</small></span>' + CH + '</a>' +
        '<div class="gc wos-rows">' + row({ n: '錢包', s: 'WARMTH PAY・身分帳戶、角色給的卡、記帳', act: 'pay', bg: 'linear-gradient(135deg,#D9C49A,#9C8355)', d: 'M4 7.5h16v11H4zM4 7.5l2.5-3h11l2.5 3M15.5 13h1.5' }) + row({ n: '充值中心', s: (u.coins != null ? '餘額 ' + u.coins.toLocaleString('en-US') + ' 虹幣・' : '') + '充值虹幣、會員、消費明細', act: 'center', bg: 'linear-gradient(135deg,#7ED957,#2FBF71)', d: 'M4 7h16v12H4zM4 7l2-3h12l2 3M16 13h.01' }) + '</div>' +
        '<div class="gc wos-rows">' +
          row({ n: '朋友圈', s: '我的動態', href: 'Moments.dc.html', bg: 'conic-gradient(from 20deg,#FF8FA3,#FFC36B,#7ED957,#4FC3F7,#B49CFF,#FF8FA3)', d: AP }) +
          row({ n: '相簿', href: 'Album.html', bg: 'linear-gradient(135deg,#6FB4FF,#9D8CFF)', d: 'M4.5 5.5h15v13h-15zM8.5 10a1.5 1.5 0 1 0 0-.01M19.5 15l-4.5-4.5-7.5 8' }) +
          row({ n: '表情', s: '收藏、上傳與管理', act: 'stickers', bg: 'linear-gradient(135deg,#FFD36B,#FFB13F)', d: 'M12 3.5a8.5 8.5 0 1 1 0 17 8.5 8.5 0 0 1 0-17zM9 10h.01M15 10h.01M8.5 14a4 4 0 0 0 7 0' }) +
          row({ n: '信箱', s: '慢信', href: 'Letters.dc.html', bg: 'linear-gradient(135deg,#9FC7FF,#5B7CFA)', d: 'M3 5.5h18v13H3zM3 6l9 7 9-7' }) +
        '</div>' +
        '<div class="gc wos-rows">' +
          row({ n: '聊天室外觀', s: '氣泡、背景、字級', act: 'look', bg: 'linear-gradient(135deg,#B49CFF,#FF9FCF)', d: 'M4 12a8 7 0 1 1 3.5 5.8L4 19l1-3.6A6.8 6.8 0 0 1 4 12z' }) +
          row({ n: '介面工作室', s: '主題、字體、鍵盤、組件、Icon', href: 'Studio.dc.html', bg: 'linear-gradient(135deg,#8FB8FF,#B49CFF)', d: 'M12 3.5a8.5 8.5 0 0 0 0 17c1.4 0 2-1 1.5-2-.6-1.2.2-2.5 1.6-2.5H17a3.5 3.5 0 0 0 3.5-3.5c0-5-3.8-9-8.5-9z' }) +
          row({ n: '我的', href: 'Settings.dc.html', bg: 'linear-gradient(135deg,#9FB0D6,#5B6C99)', d: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 13.5l1.6 1.2-2 3.4-1.9-.7a7.6 7.6 0 0 1-2 1.2L14.8 21h-4l-.3-2a7.6 7.6 0 0 1-2-1.2l-1.9.7-2-3.4 1.6-1.2a7.4 7.4 0 0 1 0-2.4L4.6 10.3l2-3.4 1.9.7a7.6 7.6 0 0 1 2-1.2l.3-2h4l.3 2a7.6 7.6 0 0 1 2 1.2l1.9-.7 2 3.4-1.6 1.2a7.4 7.4 0 0 1 0 2.4z' }) +
        '</div>';
    }
    function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function pane(k) {
      var el = document.createElement('div');
      el.className = 'wos-pane';
      el.setAttribute('data-pane', k);
      el.setAttribute('role', 'region');
      el.setAttribute('aria-label', { me: '我', hub: '角色', discover: '發現' }[k] || k);
      try { var cs = getComputedStyle(root); el.style.background = cs.backgroundImage !== 'none' ? cs.backgroundImage : cs.backgroundColor; } catch (e) {}
      el.innerHTML = '<div class="ns" style="position:absolute;inset:0;overflow-y:auto;padding:14px 18px 120px;box-sizing:border-box"></div>';
      layer.insertBefore(el, nav);
      return el;
    }
    var panes = { hub: pane('hub'), discover: pane('discover'), me: pane('me') };
    panes.hub.firstChild.remove();   // 角色分頁的內容是一個 iframe（第一次點開才放進去）
    panes.discover.firstChild.innerHTML = discoverHtml();
    function user() {
      var u = { name: '我', id: '—', ini: '我', av: (inst.imgs && inst.imgs.meav) || '', about: '', coins: null };
      try { var se = JSON.parse(localStorage.getItem('yowen_session') || 'null'); if (se) { u.name = se.nick || u.name; u.id = se.id || se.login || u.id; } } catch (e) {}
      try { var c = localStorage.getItem('warmth.coins'); if (c != null) u.coins = Math.max(0, Math.round(+c || 0)); } catch (e) {}
      u.ini = Array.from(u.name)[0] || '我';
      return u;
    }
    function paintMe() {
      var u = user();
      panes.me.firstChild.innerHTML = meHtml(u);
      if (W.live) W.api('/api/home/summary?view=profile').then(function (d) {
        var x = d && d.user; if (!x) return;
        var nm = x.nickname || x.name;
        if (nm) u.name = nm, u.ini = Array.from(nm)[0];
        if (x.about) u.about = x.about;
        if (!u.av && typeof x.avatar === 'string' && /^(https?:|data:image|\/)/.test(x.avatar)) u.av = x.avatar;
        panes.me.firstChild.innerHTML = meHtml(u);
      }, function () {});
    }
    // 長按自己的頭像：打開外殼的快速切換身分（多重身分）；長按過就不再打開個人資料
    (function () {
      var lp = 0, fired = false, xy = null;
      function shell() { try { return window.parent && window.parent !== window ? window.parent.WarmthOS : null; } catch (er) { return null; } }
      panes.me.addEventListener('pointerdown', function (e) {
        var av = e.target.closest && e.target.closest('.wos-mecard .av'); if (!av) return;
        fired = false; xy = [e.clientX, e.clientY]; clearTimeout(lp);
        lp = setTimeout(function () { var O = shell(); if (O && O.identitySheet) { fired = true; O.identitySheet(); } }, 520);
      });
      panes.me.addEventListener('pointermove', function (e) { if (xy && Math.abs(e.clientX - xy[0]) + Math.abs(e.clientY - xy[1]) > 14) clearTimeout(lp); });
      ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (t) { panes.me.addEventListener(t, function () { clearTimeout(lp); }); });
      panes.me.addEventListener('contextmenu', function (e) { if (e.target.closest && e.target.closest('.wos-mecard .av')) e.preventDefault(); });
      panes.me.addEventListener('click', function (e) { if (fired && e.target.closest && e.target.closest('.wos-mecard')) { e.preventDefault(); e.stopPropagation(); fired = false; } }, true);
    })();
    var cur = 'inbox';
    function setTab(k) {
      cur = k;
      Array.prototype.forEach.call(nav.querySelectorAll('[data-wos-tab]'), function (b) {
        var on = b.getAttribute('data-wos-tab') === k;
        b.classList.toggle('on', on);
        if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
      });
      if (k === 'me') paintMe();
      if (k === 'hub') W.hubTab(panes.hub, { close: function () { setTab('inbox'); } });
      if (panes.hub.__hub) panes.hub.__hub.show(k === 'hub');
      Object.keys(panes).forEach(function (p) { panes[p].classList.toggle('on', p === k); });
      layer.classList.toggle('wos-paneon', k !== 'inbox');
    }
    // 微信風格（wx.js）蓋上來之後，返回鍵由它那邊接手（它的分頁不是這裡的）
    W.hubBack(function () { return layer.classList.contains('wx-on') ? '' : cur; }, function () { return panes.hub; }, function () { setTab('inbox'); });
    nav.addEventListener('click', function (e) {
      var b = e.target.closest('[data-wos-tab]');
      if (!b) return;
      e.preventDefault();
      setTab(b.getAttribute('data-wos-tab'));
    });
    layer.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('.wos-pane [data-act]');
      if (!b) return;
      var a = b.getAttribute('data-act');
      if (a === 'music') { var h = W.host; if (h && h.music) { if (h.music.configured) h.music.open(); else h.music.setup(); } else W.toast('從 WARMTH OS 打開才能使用播放器'); }
      else if (a === 'pay') { if (W.openNested) W.openNested('Pay'); else W.go('Pay.html'); }   // WARMTH PAY 餘溫錢包：模擬的生活錢包（和虹幣分開）
      else if (a === 'center') { try { sessionStorage.setItem('warmth.store.center', '1'); } catch (er) { /* 略過 */ } if (W.openNested) W.openNested('Wallet'); else W.go('Wallet.dc.html'); }   // 充值中心：在聊天裡滑進來，直接到虹幣充值中心
      else if (a === 'stickers') inst.setState({ sheet: '', stkMgr: true });
      else if (a === 'look') inst.setState({ sheet: '', lkOn: true, lkScope: 'all' });
    });
    setTab('inbox');
  });

  // ============================================================
  // 聊天（消息列表＋聊天室）：真角色、真對話、送出給 AI、即時回覆
  // ============================================================
  W.adapt('Main', function (inst) {
    if (!LIVE) return;
    var TPL = ['yan', 'bai', 'zhou'];
    var convOf = Object.create(null), charOf = Object.create(null), keyOfConv = Object.create(null);
    // Two imported characters can share a template name or the last twelve
    // characters of an id. Keep each direct room's slot stable for the lifetime
    // of this chat frame, even across reorders, renames and temporary hiding.
    // No draft, tool or navigation references use these view keys as room ids.
    const slots = new Map(), taken = new Set();
    function directSlot(ch,id) {
      const pair = JSON.stringify([ch.id,id]);
      if (slots.has(pair)) return slots.get(pair);
      const base = slotKey(ch);
      const key = taken.has(base) ? 'role_'+slots.size : base;
      slots.set(pair,key);
      taken.add(key);
      return key;
    }
    const seenSid = new Set(), cached = new Map();
    function seen(id) {
      if (!id) return;
      seenSid.add(id);
      if (seenSid.size > 1024) seenSid.delete(seenSid.values().next().value);
    }
    function unsaved(m) {
      return m.failed || (m.from === 'me' && !m.srv && !m.sid &&
        (m.text || m.voice || m.pic || m.upl || m.files || m.type));
    }
    // 僅存活於這個視窗和這一輪。正式訊息仍由資料庫提供。
    // Removal broadcasts can arrive once per selected row. Mask invalid
    // bubbles before paint, but reconcile the SQLite snapshot once. An
    // explicit menu refresh or roster replacement takes over that read.
    const removedRows=new Map(), dirtyThreads=new Map();
    let reconcileTimer=0, rosterRemovals=null;
    function maskRemoved() {
      if (!removedRows.size || retiredInbox) return;
      const work=[...removedRows];
      removedRows.clear();
      if (!W.isCurrentProfile()) return;
      let threads;
      for (const [key,{room,ids}] of work) {
        if (convOf[key]?.id!==room) continue;
        const list=inst.state.threads[key];
        if (!list?.length) continue;
        const kept=list.filter(m=>!ids.has(m.sid));
        if (kept.length===list.length) continue;
        if (!threads) threads={...inst.state.threads};
        threads[key]=kept;
      }
      if (threads) inst.setState({threads});
    }
    function forgetRefresh(key) {
      const pending=dirtyThreads.get(key);
      if (!pending) return;
      dirtyThreads.delete(key);
      pending.request?.abort();
      if (!dirtyThreads.size) {clearTimeout(reconcileTimer);reconcileTimer=0;}
    }
    function afterRemoval(key,ids) {
      const conv=convOf[key];
      if (!conv) return;
      rosterRemovals?.add(conv.id);
      if (ids?.length) {
        if (!removedRows.size) queueMicrotask(maskRemoved);
        let batch=removedRows.get(key);
        if (batch?.room!==conv.id) {
          batch={room:conv.id,ids:new Set()};
          removedRows.set(key,batch);
        }
        for (const id of ids) if (id) batch.ids.add(id);
      }
      // Invalidate in-flight history and jumps even when a provider
      // ignores abort, including in a parked iframe.
      const previous=dirtyThreads.get(key);
      if (previous && !previous.request && previous.conv===conv) return;
      previous?.request?.abort();
      olderBusy[key]?.();
      threadRound[key]={conv,status:''};
      cached.delete(key);
      dirtyThreads.set(key,{conv});
      scheduleRemoved();
    }
    function needsRefresh(key) {
      return affVisible && !retiredInbox && (inst.state.view==='inbox' ||
        inst.state.view==='chat' && inst.state.who===key);
    }
    function scheduleRemoved() {
      if (!dirtyThreads.size) return;
      let needed=false;
      for (const [key,pending] of dirtyThreads) {
        if (convOf[key]!==pending.conv || retiredInbox) { forgetRefresh(key);continue; }
        if (!needsRefresh(key)) {
          if (pending.request) {pending.request.abort();pending.request=null;}
        } else if (!pending.request) needed=true;
      }
      if (!needed) {clearTimeout(reconcileTimer);reconcileTimer=0;return;}
      if (reconcileTimer || rosterDirty || groupsLoading) return;
      reconcileTimer=setTimeout(()=>{
        reconcileTimer=0;
        if (!affVisible || retiredInbox || rosterDirty || groupsLoading || !W.isCurrentProfile()) return;
        // Coalesce a large cross-room operation into one roster query.
        // On failure fall back to bounded room reads, never a retry loop.
        if (inst.state.view==='inbox' && dirtyThreads.size>4 && ![...dirtyThreads.values()].some(p=>p.batched)) {
          for (const p of dirtyThreads.values()) p.batched=true;
          queueInbox();return;
        }
        let slots=3;
        for (const p of dirtyThreads.values()) if (p.request) slots--;
        for (const [key,pending] of dirtyThreads) {
          if (!needsRefresh(key) || pending.request || convOf[key]!==pending.conv) continue;
          if (slots--<=0) break;
          const request=pending.request=new AbortController();
          const compact=inst.state.view==='inbox' && (inst.state.threads[key]?.length||0)<=1;
          loadThread(key,{signal:request.signal},compact).then(()=>{
            if (request.signal.aborted || convOf[key]!==pending.conv || retiredInbox) return;
            if (inst.state.view==='inbox') {orderKeys(); W.refresh();}
          }).catch(()=>{}).finally(()=>{
            if (pending.request===request && dirtyThreads.get(key)===pending) {
              dirtyThreads.delete(key);
              scheduleRemoved();
            }
          });
        }
      },40);
    }
    const streams = inst.__textStreams = new Map(), generating = new Map();
    // Each conversation can be waiting for its own first reply. A background
    // job must not turn the visible character's typing indicator on or off.
    const waiting = new Map();
    // OCR is visible inside the transcript. Keep it out of both the
    // themed and fallback inboxes, even while a room is still loaded.
    inst.__screenPreview = () => {
      const lang=window.WarmthI18n?.lang?.();
      return ({'zh-Hans':'[画面文字]',ja:'[画面の文字]',ko:'[화면 텍스트]',en:'[Screen text]'})[lang] || '[畫面文字]';
    };
    inst.__isTyping = key => waiting.has(convOf[key]?.id);
    function stopTyping(id, generation) {
      if (!generation || waiting.get(id) === generation) waiting.delete(id);
    }
    inst.__generating = key => {
      const id = convOf[key]?.id;
      for (const current of generating.values()) if (current === id) return true;
      return false;
    };
    function beginText(m, generation) {
      if (!generation || m.kind !== 'text' || !m.turnId || !m.id || m.sender === 'user' || m.sender === 'system') return;
      const listeners = new Set();
      let pending;
      const store = { generation, id:m.conversationId, turn:m.turnId, sender:m.sender, seq:0,
        subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
        // No formatting work for a background room or a virtualized row.
        // React reads the latest accepted preview when the row mounts again.
        read() {
          if (pending) {
            store.snapshot = { text:vfxShow(noMark(pending.text)), at:pending.at };
            pending = undefined;
          }
          return store.snapshot;
        },
        reset() { pending = store.snapshot = undefined; },
        accept(ev) {
          if (ev.generation !== generation || ev.turnId !== store.turn || ev.sender !== store.sender ||
              ev.conversationId !== store.id || !Number.isSafeInteger(ev.seq) || ev.seq <= store.seq) return;
          store.seq = ev.seq;
          pending = { text:ev.text, at:ev.at };
          for (const fn of listeners) fn();
        }
      };
      streams.set(m.id, store);
      store.speech = { confirmed:false };
      return store.speech;
    }
    // 逐字出現：整句已經到了，畫面上一個字一個字擺出來（chat-reveal.js）。只換那一顆泡泡裡的字，不重畫整串。
    // 語音、只說外文的角色（泡泡裡有中文那一行）、別的聊天室、設定選「整句」的一次出現；同一間同時只有一顆在跑。
    const revealing = new Map();
    function revealText(key, m, mm) {
      const conv = convOf[key], R = window.YWReveal, nl = charOf[key]?.data?.nativeLang, lang = nl && (typeof nl === 'string' ? nl : nl.code);
      if (!R || !conv || m.kind !== 'text' || mm.from !== 'npc' || mm.type || mm.sub || mm.voice || mm.card || mm.xk || m.meta?.partial || streams.has(m.id) ||
          lang && !/^zh/i.test(lang) || conv.settings?.typing === 'whole' || conv.settings?.mirror || inst.state.view !== 'chat' || inst.state.who !== key || !R.ok(mm.text)) return;
      const listeners = new Set();
      const store = { reveal:true, id:m.conversationId, seq:0, text:mm.text,
        subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
        read() { return store.snapshot; },
        reset() { store.finish(); }, accept() {},
        finish() {}
      };
      const tell = () => { for (const fn of listeners) fn(); };
      streams.set(m.id, store);
      store.finish = R.run(mm.text, text => { store.snapshot = { text }; tell(); }, () => {
        // 露完就換回原本那一則的文字；下一次重畫時這顆泡泡自然變回一般的樣子，不另外重畫整串
        store.snapshot = undefined;
        if (mm.refs) queueMicrotask(() => inst.setState({}));   // 字露完了，句尾的引用號這時才出現
        if (streams.get(m.id) === store) streams.delete(m.id);
        if (revealing.get(key) === store) revealing.delete(key);
        tell();
      });
      if (streams.get(m.id) === store) revealing.set(key, store);
    }
    // 立刻補齊：下一則到了、按了停止、離開聊天室
    inst.__finishReveal = function (key) { for (const [k, store] of Array.from(revealing)) if (key == null || k === key) store.finish(); };
    var drafts = W.draftStore('direct', 4000);
    // Use this frame's existing draft store, including its per-room tab
    // recovery and multi-tab conflict rules. A late recognition result must
    // never append to the composer which happens to be visible now.
    inst.__appendVoiceDraft = function (s,text) {
      if (!text || !W.isCurrentProfile() || s.owner!==W.draftOwner()) return false;
      const here=inst.state.view==='chat' && inst.state.who===s.who &&
        convOf[s.who]?.id===s.room && charOf[s.who]?.id===s.role;
      const start=String(here ? inst.state.draft || '' : drafts.get(s.room) || '');
      const joined=start ? start+' '+text : text;
      if (joined.length>4000) {
        // Keep the original draft intact. Recovery is private to this owner.
        for (let offset=0;offset<text.length;) {
          let end=Math.min(offset+4000,text.length);
          if (end<text.length && /[\uD800-\uDBFF]/.test(text[end-1]))end--;
          if (!W.beginMessage(text.slice(offset,end)))return false;
          offset=end;
        }
        W.toast('文字超過輸入框長度，已把聽寫內容另存到草稿復原');
        return false;
      }
      if (here) inst.setState({draft:joined});
      else {
        drafts.set(s.room,joined);
        drafts.flush();
        W.toast('已將聽寫文字留在原本的對話草稿');
      }
      return true;
    };

    // Mount the real composer on the first chat frame. The optional voice
    // extension upgrades this formatter in place. Adding the React wrapper
    // later would replace a focused textarea (including an active IME).
    inst.__composerState = function (draft) {
      const has=!!String(draft || '').trim();
      return {draft,sendOp:has?1:.4,sendT:has?'scale(1)':'scale(.88)',
        xmic:{on:false,sendD:''}};
    };
    inst.__editDraft = function (value) {
      var state = inst.state, conv = convOf[state.who];
      var draft = value.slice(0, 4000);
      if (!conv || state.view !== 'chat') return false;
      const changed = !!draft.trim() !== !!state.draft.trim();
      if (changed && !inst.__refreshComposer) return false;
      // DCLogic 也用不可變物件同步更新。保留原有依帳號／對話保存與衝突處理。
      inst.state = Object.assign({}, state, { draft: draft });
      drafts.set(conv.id, draft);
      if (changed) inst.__refreshComposer();
      return true;
    };
    // 從列表、通話或通知切換時，讓新對話和自己的草稿同時進入畫面。
    // Let the thread and the keyboard settle first. Ownership stays with
    // this frame until a real recall takes over the read in the shell.
    let previewTimer, previewIdle, previewController;
    function cancelPreview() {
      clearTimeout(previewTimer);
      if (previewIdle!=null) window.cancelIdleCallback?.(previewIdle);
      previewIdle=null;
      previewController?.abort();
      previewController=null;
    }
    function schedulePreview(id) {
      cancelPreview();
      if (!id || typeof AbortController!=='function') return;
      const current=()=>affVisible && !document.hidden && !inst.state.call &&
        inst.__viewingConv?.()===id && !document.documentElement.matches('.wos-parked,.wos-covered');
      previewTimer=setTimeout(()=>{
        if (!current()) return;
        function read() {
          previewIdle=null;
          if (!current()) return;
          try {
            previewController=new AbortController();
            window.top.YWVecMem?.prepare?.(id,previewController.signal).catch(()=>{});
          } catch { /* A detached or sandboxed frame can skip speculative reads. */ }
        }
        if (window.requestIdleCallback) previewIdle=window.requestIdleCallback(read,{timeout:900});
        else read();
      },320);
    }
    window.addEventListener('pagehide',cancelPreview);
    var update = inst.setState;
    inst.setState = function (patch) {
      var state = inst.state;
      if (patch && typeof patch === 'object') {
        var who = patch.who || state.who;
        if (patch.view === 'chat' && state.view !== 'chat') startThreadTools?.();
        var restart = (patch.view && patch.view !== state.view) ||
          ('call' in patch && !!patch.call !== !!state.call);
        // A notification or a shortcut can switch rooms before scrollend.
        // Capture while the old thread and its measured DOM are still paired.
        if (state.view === 'chat' && (who !== state.who || (patch.view && patch.view !== 'chat'))) {
          cancelPicture?.();
          W.chatScroll?.capture?.();
        }
        if (patch.sheet || patch.call || patch.side) cancelPicture?.();
        var conv = convOf[who];
        if (who !== state.who || (patch.view === 'chat' && state.view !== 'chat')) {
          arguments[0] = Object.assign({}, patch, { draft: drafts.get(conv && conv.id), replyTo: null,
            typing: inst.__isTyping(who) ? who : null });
        } else if (conv && typeof patch.draft === 'string' && patch.draft !== state.draft) {
          drafts.set(conv.id, patch.draft);
        }
      }
      var result = update.apply(this, arguments);
      // 邏輯已換房，React 可能還沒畫。這時若接著輸入，原生 input 事件會帶上上一間的整份草稿。
      if (state.view !== inst.state.view || state.who !== inst.state.who) {
        var field = document.getElementById('draft');
        var text = inst.state.view === 'chat' ? inst.state.draft || '' : '';
        if (field && field.value !== text) field.value = text;
      }
      if (restart) W.planNested?.();
      if (restart || (who && who!==state.who)) {
        scheduleRemoved();
        if ((patch.view || state.view)==='chat' && !patch.call) schedulePreview(conv?.id);
        else cancelPreview();
      }
      return result;
    };
    var seq = 100000;

    function palette(name) {
      var h = hashHue(name);
      return { bg: hsl(h, 32, 58), ink: hsl(h, 40, 14), av: [hsl(h, 32, 58), hsl((h + 24) % 360, 30, 52), hsl((h + 340) % 360, 28, 62), hsl((h + 12) % 360, 24, 48)] };
    }

    /** 為設計稿沒有的角色開一個新位置：複製範本角色的所有表格，再換上名字與顏色 */
    function ensureSlot(key, ch, i) {
      var tpl = TPL[i % TPL.length];
      if (!inst.CH[key]) {
        Object.keys(inst).forEach(function (prop) {
          if (prop === 'state' || prop === 'props') return;
          var v = inst[prop];
          if (v && typeof v === 'object' && !Array.isArray(v) && v.yan !== undefined && v.bai !== undefined && v.zhou !== undefined && v[key] === undefined) {
            try { v[key] = JSON.parse(JSON.stringify(v[tpl])); } catch (e) { v[key] = v[tpl]; }
          }
        });
        var C = inst.CH[key], p = palette(ch.name);
        C.name = ch.name; C.mark = lastChar(ch.name); C.bg = p.bg; C.ink = p.ink; C.av = p.av;
        C.nicks = [ch.name]; C.status = '在線'; C.chip = ''; C.deco = ''; C.dot = '#5FE0B0';
        var sig = ch.data && (ch.data.signature || ch.data.tagline || ch.data.occupation);
        C.sigs = [sig ? String(sig).slice(0, 24) : '在新霓市'];
        // 親情線的角色：心情小記不沿用範本角色那幾句（裡面有「有點想你，店裡好安靜」這種），換成家人之間的版本；順序對應 想念／平靜／開心／疲倦
        if (ch.data && ch.data.familyLock && inst.NOTES) inst.NOTES[key] = ['想到你，不知道你今天過得好不好。', '今天過得很平常，很安心。', '今天學到一件新的事。', '有點睏，想早點睡。'];
      } else if (inst.CH[key].name !== ch.name) {
        // 改了名字（或換了形態，例如糖糖⇄超天醬，os/chat-forms.js）：頂端的名字、頭像上的字、底色和簽名一起換，不然聊天室還掛著舊名字
        var C2 = inst.CH[key], p2 = palette(ch.name), sg = ch.data && (ch.data.signature || ch.data.tagline || ch.data.occupation);
        C2.name = ch.name; C2.mark = lastChar(ch.name); C2.nicks = [ch.name]; C2.bg = p2.bg; C2.ink = p2.ink; C2.av = p2.av;
        if (sg) C2.sigs = [String(sg).slice(0, 24)];
      }
    }

    function stateWith(keys) {
      // Copy each state table once per refresh, not once per conversation.
      const s = inst.state;
      const affinity=new Map();
      const patch = { npc: {...s.npc}, unread: {...s.unread}, aff: {...s.aff}, alog: {...s.alog},
        listens: {...s.listens}, today: {...s.today} };
      keys.forEach(function (k) {
        patch.npc[k] ??= { av: 0, hist: [0], nick: 0, sig: 0 };
        patch.aff[k] ??= 0;
        patch.alog[k] ??= [];
        patch.listens[k] ??= 0;
        if (patch.today[k]===undefined) patch.today[k]=0;
        // 好感度：設計稿給「沈硯／江逾白／顧聞舟」的假分數（376…）和假紀錄不能拿來用——換成這台裝置真的記下的（沒有就是 0）
        const actor=charOf[k]?.id;
        if (!affinity.has(actor)) affinity.set(actor,getAff(actor));
        var rec=affinity.get(actor);
        if (rec || !affSeeded[k]) {
          patch.aff[k] = rec ? rec.p : 0;
          patch.alog[k] = rec && Array.isArray(rec.log) ? rec.log.slice() : (affSeeded[k] ? patch.alog[k] : []);
        }
        if (!affSeeded[k]) patch.listens[k] = 0;
        affSeeded[k] = true;
      });
      return patch;
    }

    var affSeeded = {};
    const origBump = inst.bump;
    if (typeof origBump === 'function') inst.bump = function (who,n,why) {
      const ch=charOf[who], rec=getAff(ch?.id) || {}, state=inst.state;
      const p=Math.max(0,(rec.p ?? state.aff[who] ?? 0)+n);
      const log=[{n,why,at:inst.now()}].concat(rec.log || state.alog[who] || []).slice(0,6);
      const result=origBump.apply(inst,arguments);
      if (ch) saveAff(ch.id,{...rec,p,at:Date.now(),kin:!!ch.data?.familyLock,log});
      return result;
    };
    // 只核對前台私聊。訊息事件和送出回執可能同時到，合併後讀取已確認的記錄。
    let affRequest, affTimer, midnight, affVisible=false, affRevision=0, affReceipt=null;
    const affStatus=new Map();
    function refreshAff(key=inst.state.who, receipt) {
      if (key!==inst.state.who) {
        if (convOf[key]) checkedAff.delete(convOf[key].id);
        return;
      }
      const conv=convOf[key]?.id, ch=charOf[key];
      // Both delivery paths refer to the same recorded message. Do not
      // supersede the in-flight count or repeat it after the response.
      if (receipt && affReceipt?.id===receipt && affReceipt.conv===conv) return;
      affReceipt=null;
      clearTimeout(affTimer);
      affRequest?.abort();
      const rev=++affRevision;
      const current=()=>rev===affRevision && affVisible && inst.state.who===key && inst.state.view==='chat' &&
        convOf[key]?.id===conv && charOf[key]?.id===ch.id && W.isCurrentProfile();
      if (!ch || !conv || !current()) return;
      if (receipt) affReceipt={id:receipt,conv};
      affTimer=setTimeout(async()=>{
        if (!current()) return;
        const request=affRequest=new AbortController();
        try {
          const result=await checkAff(ch.id,conv,!!ch.data?.familyLock,current,!!inst.state.side,request.signal);
          if (!result || !current()) return;
          const {rec,today,credited,saved,untilMidnight}=result;
          const status=!saved?'儲存空間不足，暫時只在本頁顯示':rec.p>=500?'已達最高等級':credited?'今日已計入':'今日尚未計入';
          clearTimeout(midnight);
          midnight=setTimeout(()=>refreshAff(),Math.max(100,untilMidnight+50));
          const s=inst.state, changed=affStatus.get(conv)!==status;
          affStatus.set(conv,status);
          if (changed || s.aff[key]!==rec.p || (s.side && s.today[key]!==today) || JSON.stringify(s.alog[key])!==JSON.stringify(rec.log)) {
            inst.setState({aff:{...s.aff,[key]:rec.p},alog:{...s.alog,[key]:rec.log},today:{...s.today,[key]:today}});
          } else if (s.today[key]!==today) {
            // The exact count is requested on panel open. Do not rebuild the thread.
            inst.state={...s,today:{...s.today,[key]:today}};
          }
        } catch {
          if (!current()) return;
          affReceipt=null;
          affStatus.set(conv,'暫時無法核對，重新打開面板可再試');
          inst.setState({});
        } finally {
          if (affRequest===request) affRequest=null;
        }
      },0);
    }
    let inboxRoster = null, rosterTimer = 0, rosterDirty = false, retiredInbox = false, passiveRoster;
    let branchStage = 0, lastQuickSave=null, lastQuickTimer;
    let groupsTimer, groupsRead, groupsDirty=false, groupsLoading=false, preempted=false;
    W.onVisibility(on=>{
      if (!on) cancelPicture?.();
      if (!on && affVisible) {
        ++branchStage;
        clearTimeout(lastQuickTimer);
        lastQuickSave=null;
        groupsDirty=true;
        cancelGroups();
        if (stopPassiveRoster()) rosterDirty=true;
      }
      affVisible=on;
      scheduleRemoved();
      if (!on) { clearTimeout(rosterTimer); rosterTimer = 0; }
      if (on && rosterDirty) queueInbox();
      else if (on && groupsDirty) refreshGroups();
      if (on) schedulePreview(inst.__viewingConv?.());
      else cancelPreview();
      clearTimeout(midnight);
      refreshAff();
    });
    window.addEventListener('storage',e=>{
      const id=charOf[inst.state.who]?.id;
      if (id && e.key===affStorage(id)) refreshAff();
    });
    W.onOwnerChange(()=>{
      retiredInbox = true;
      removedRows.clear();
      rosterRemovals=null;
      scheduleRemoved();
      stopPassiveRoster();
      threadRound=Object.create(null);
      for (const release of Object.values(olderBusy || {})) release();
      inboxRoster = null;
      clearTimeout(rosterTimer);
      rosterTimer = 0;
      rosterDirty = false;
      affRevision++;
      cancelGroups();
      groupsDirty=false;
      inst.__inboxGroups=[];
      affReceipt=null;
      affVisible=false;
      affRequest?.abort();
      cancelPreview();
      clearTimeout(midnight);
      clearTimeout(affTimer);
      affStatus.clear();
      checkedAff.clear();
      unsavedAff.clear();
    });
    inst.affTip=key=>'每天首則送達的私聊 +1 · '+(affStatus.get(convOf[key]?.id) || '核對中…');

    function orderKeys() {
      var ks = Object.keys(convOf);
      ks.sort(function (a, b) {
        var ta = lastTs(a), tb = lastTs(b);
        return tb - ta;
      });
      inst.ORDER = ks;
    }
    function lastTs(k) {
      var th = (inst.state.threads || {})[k] || [];
      var last = th[th.length - 1];
      return last ? last.ts : (convOf[k] && convOf[k].lastMessageAt) || 0;
    }

    function withIds(list, before) {
      seq = Math.max(seq, inst.state.seq || 0);
      const ids = new Map(), pending = new Map();
      for (const m of before || []) {
        if (m.srv && m.sid) ids.set(m.sid,m.id);
        else if (m.from==='me' && m.operationId) pending.set(m.operationId,m.id);
      }
      return list.map(m=>{
        seen(m.sid);
        const local = pending.get(m.operationId);
        if (local !== undefined) pending.delete(m.operationId);
        return Object.assign({ id: ids.get(m.sid) ?? local ?? ++seq }, m);
      });
    }
    // A durable receipt can arrive via a preview, an older page, a jump
    // or a refresh. Only mapMsg supplies server-side operation IDs, and
    // only for our own text/voice messages (including recalled messages).
    function mergeReceipts(list,live,retain) {
      if (!live.length) return list;
      let restored;
      for (const m of list) if (m.operationId) (restored ||= new Set()).add(m.operationId);
      for (const m of live) {
        if (!m.srv && m.operationId && restored?.has(m.operationId)) {
          if (m.failed) confirmFailed(m);
          continue;
        }
        if (m.deliveryFor && restored?.has(m.deliveryFor)) continue;
        if (!retain || retain(m)) list.push(m);
      }
      return list;
    }
    function prependHistory(mapped,live) {
      if (!mapped.some(m=>m.operationId)) return withIds(mapped).concat(live);
      const pending = live.filter(m=>!m.srv && m.from==='me' && m.operationId);
      const added = withIds(mapped,pending);
      return pending.length ? mergeReceipts(added,live) : added.concat(live);
    }
    function keepThread(key, th) {
      cached.delete(key);
      cached.set(key,convOf[key]?.id);
      if (cached.size <= 4) return;
      for (const [older] of cached) {
        if (older===key || older===inst.state.who || olderBusy[older] || inst.__generating(older)) continue;
        cached.delete(older);
        const list = th[older] || [];
        // 僅卸載可從 SQLite 再讀的舊頁。未送達、待重送和最後一則均保留。
        if (list.length>1) th[older]=list.filter((m,i)=>i===list.length-1 || unsaved(m));
        if (cached.size<=4) break;
      }
    }

    // Track edits only while a history request can still return an older copy.
    // Overlapping refresh, scroll and quote reads have distinct start/end times.
    // Never insert an event absent from the requested page or another branch.
    const historyReads = new WeakMap();
    function beginHistoryRead(conv) {
      let readers = historyReads.get(conv);
      if (!readers) historyReads.set(conv, readers = new Set());
      const edits = new Map();
      readers.add(edits);
      return {
        map: row => mapMsg(edits.get(row.id) || row),
        finish() {
          if (!readers.delete(edits)) return;
          edits.clear();
          if (!readers.size) historyReads.delete(conv);
        }
      };
    }
    var loadRound = 0, threadRound = Object.create(null);
    inst.__threadStatus = function (key) {
      const active = threadRound[key];
      if (active && active.conv === convOf[key] && active.status) return active.status;
      return convOf[key] && olderFailed[key] === convOf[key] ? 'older' : '';
    };
    inst.__threadLoaded = function (key) { var a = threadRound[key]; return !!(a && a.conv === convOf[key] && a.done); };   // 紀錄真的讀完了：空的才是「還沒說過話」
    // A cursor belongs to a stored row, including rows without a visible
    // bubble. Skip a completely filtered page without declaring end of history.
    // Only keep the current page. Yield between bursts on large imports.
    async function visiblePage(key, conv, round, read, limit, before, signal) {
      const base = '/api/conversations/' + encodeURIComponent(conv.id) + '/messages?limit=';
      const visited = new Set();
      const current = () => !signal?.aborted && convOf[key] === conv && threadRound[key] === round;
      while (current()) {
        if (before) {
          if (visited.has(before.sid)) throw new Error('歷史訊息讀取位置未前進');
          visited.add(before.sid);
        }
        const rows = await W.api(base + limit + (before ? cursor(before.ts, before.sid) : ''), signal ? {signal} : undefined);
        if (!current()) return [];
        if (!Array.isArray(rows)) throw new Error('歷史訊息格式錯誤');
        if (rows.length < limit || rows.some(read.map)) return rows;
        // An inbox preview normally needs a single row. If the last row
        // is filtered, skip older hidden records in pages, not one by one.
        if (limit===1) limit=40;
        const first = rows[0];
        if (!first?.id || !Number.isFinite(first.createdAt)) throw new Error('歷史訊息缺少讀取位置');
        before = {ts:first.createdAt, sid:first.id};
        if (visited.size % 4 === 3) await new Promise(resolve => setTimeout(resolve, 0));
      }
      return [];
    }
    function loadThread(key, options, compact=false) {
      const signal=options?.signal;
      if (signal?.aborted || retiredInbox) return Promise.resolve();
      if (!signal || dirtyThreads.get(key)?.request?.signal!==signal) forgetRefresh(key);
      var conv = convOf[key];
      if (!conv) return Promise.resolve();
      var token = threadRound[key] = {conv:conv,status:''};
      const read = beginHistoryRead(conv);
      function status(value) {
        if (signal?.aborted || threadRound[key] !== token || convOf[key] !== conv || token.status===value) return;
        token.status=value;
        if (inst.state.who === key && inst.state.view === 'chat') inst.setState({});
      }
      const indicator = setTimeout(()=>status('loading'),250);
      // Ignore a late result, and release the edit watcher immediately if
      // the bridge is unable to settle its promise on cancellation.
      function release() {
        clearTimeout(indicator);
        signal?.removeEventListener('abort',release);
        read.finish();
      }
      signal?.addEventListener('abort',release,{once:true});
      var base = '/api/conversations/' + encodeURIComponent(conv.id) + '/messages';
      // 已經往上翻過（手上比最新 60 則多）：重新載入時載到一樣深。不然在舊訊息那邊刪一則、撤回一則，整個列表會縮回最新 60 則、畫面跳走。
      var had = (inst.state.threads && inst.state.threads[key]) || [];
      var have = Object.create(null), deep = had.length > 60 ? firstServer(had) : null, deepTs = deep?.ts;
      return token.ready = visiblePage(key,conv,token,read,compact?1:60,null,signal).then(function (rows) {
        if (!Array.isArray(rows)) throw new Error('訊息資料格式錯誤');
        var pages = 0;
        rows.forEach(function (m) { if (m) have[m.id] = true; });
        function more() {
          if (signal?.aborted || threadRound[key] !== token || convOf[key] !== conv) return [];
          var first = rows.length ? Number(rows[0].createdAt) : NaN;
          if (deepTs == null || !Number.isFinite(first) || first < deepTs || have[deep.sid] || pages++ >= 40) return rows;
          return W.api(base + '?limit=100' + cursor(first, rows[0].id),options).then(function (r2) {
            if (signal?.aborted) return [];
            if (!Array.isArray(r2)) throw new Error('歷史訊息格式錯誤');
            r2 = r2.filter(function (m) { return m && !have[m.id]; });
            if (!r2.length) return rows;
            r2.forEach(function (m) { have[m.id] = true; });
            rows = r2.concat(rows);
            return more();
          });
        }
        return more();
      }).then(function (rows) {
        if (signal?.aborted || threadRound[key] !== token || convOf[key] !== conv) return;
        var live = inst.state.threads[key] || [];
        if (deepTs != null && rows.length > 60) {   // 一頁 100 則會多載一些：只留到原本那麼深（最新 60 則一定留），列表上方才不會多出一截把畫面往下推
          var cut = rows.length - 60;
          for (var k = 0; k < rows.length - 60; k++) { if (have[deep.sid] ? rows[k].id === deep.sid : Number(rows[k].createdAt) >= deepTs) { cut = k; break; } }
          if (cut > 0) {
            // Preserve the contiguous portion through an older receipt in
            // the over-read page. Never fetch extra history for a pending send.
            const pending = new Set(live.filter(m=>!m.srv && m.from==='me' && m.operationId).map(m=>m.operationId));
            if (pending.size) for (let n=0; n<cut; n++) {
              const row=rows[n];
              if (row.sender==='user' && pending.has(row.meta?.operationId)) { cut=n; break; }
            }
            if (cut) rows = rows.slice(cut);
          }
        }
        // 重讀歷史期間，同一則訊息可能已經更新為完整文字、語音或撤回提示。
        // 用新事件覆蓋舊快照的同一列，不補回已被刪除或不在目前版本的內容。
        const mapped=rows.map(read.map).filter(Boolean);
        var list = withIds(compact ? mapped.slice(-1) : mapped, live);
        // 不用較早的歷史快照覆蓋等待期間收到的新訊息，也要留下可供重送的失敗訊息。
        var ids = new Set(list.map(function (m) { return m.sid; }));
        // A row pending at request start can be acknowledged before the
        // older snapshot returns. It was never part of that snapshot.
        const prior = new Set(had.filter(m=>m.srv || !m.operationId).map(m=>m.id));
        mergeReceipts(list,live,m=>!(m.sid && ids.has(m.sid)) && (!prior.has(m.id) || unsaved(m)));
        if (olderEnd) { olderEnd[conv.id] = false; olderCur[conv.id] = 0; }
        var th = Object.assign({}, inst.state.threads); th[key] = list;
        if (!compact) keepThread(key,th);
        inst.setState({ threads: th, seq: Math.max(inst.state.seq || 0, seq + 1) });
      }).then(function () {
        release();
        if (signal?.aborted) { token.status=''; return; }
        token.done = !compact;
        status('');
        if (threadRound[key] === token && inst.state.who === key && inst.state.view === 'chat' && !(inst.state.threads[key] || []).length) inst.setState({});
      },function (error) {
        release();
        if (signal?.aborted) { token.status=''; return; }
        status('failed');
        throw error;
      });
    }
    inst.__threadReady = key => threadRound[key]?.conv===convOf[key] ? threadRound[key]?.ready : null;
    inst.__loadThread = loadThread;   // 長按選單（chat-menu.js）切換版本、回溯之後重新載入
    // 點引用框跳回原文（chat-ops.js）：原文不在已載入的 60 則裡，就一頁一頁往前載，最多 max 頁（每頁 100 則）
    function firstServer(list) {
      return list.find(m => m.srv && m.sid && Number.isFinite(m.ts));
    }
    function cursor(ts, sid) {
      return '&before=' + ts + '&beforeId=' + encodeURIComponent(sid);
    }
    // Search older pages with one view commit. A replaced conversation, newer
    // jump or route change invalidates the entire pending jump.
    let jumpSerial = 0;
    inst.__loadUntil = async function (key, sid, max, accept) {
      const conv=convOf[key], round=threadRound[key], ticket=++jumpSerial;
      const current=()=>conv && (!accept || accept()) && ticket===jumpSerial && convOf[key]===conv && threadRound[key]===round &&
        inst.state.view==='chat' && inst.state.who===key;
      if (!current()) return false;
      const list=inst.state.threads[key] || [];
      const have=new Set(list.map(m=>m.sid)), pages=[];
      if (have.has(sid)) return true;
      const read = beginHistoryRead(conv);
      try {
        let before=firstServer(list);
        for (let i=0;before && i<(max || 30);i++) {
          const path='/api/conversations/'+encodeURIComponent(conv.id)+'/messages?limit=100'+cursor(before.ts,before.sid)+
            (!i && max===40 ? '&seekId='+encodeURIComponent(sid) : '');
          const rows=await W.api(path);
          if (!current() || !Array.isArray(rows) || !rows.length) return false;
          pages.push(rows);
          if (rows.some(m=>m.id===sid)) {
            const live=inst.state.threads[key] || [];
            const ids=new Set(live.map(m=>m.sid));
            const older=pages.reverse().flat().filter(m=>!ids.has(m.id) && ids.add(m.id));
            const next=prependHistory(older.map(read.map).filter(Boolean),live);
            inst.setState({threads:{...inst.state.threads,[key]:next},seq:seq+1});
            return next.some(m=>m.sid===sid);
          }
          if (rows.length<100 || rows[0].id===before.sid) return false;
          before={ts:rows[0].createdAt,sid:rows[0].id};
        }
        return false;
      } finally { read.finish(); }
    };

    // 往上翻再補（os/chat-scroll.js 快滑到頂時叫）：一次補一頁更早的，沒有更早的就記下來不再問。
    // 進聊天室只裝最新 60 則（loadThread），所以幾千則的對話打開也一樣快；看完舊的回到最新或離開時再收回（__trimThread）。
    var olderFailed = Object.create(null), OLDER_PAGE = 40, olderBusy = Object.create(null), olderEnd = Object.create(null), olderCur = Object.create(null);
    inst.__loadOlder = function (key, hooks) {
      var conv = convOf[key];
      const signal = hooks?.signal;
      if (!conv || signal?.aborted || olderBusy[key] || olderEnd[conv.id]) return Promise.resolve(0);
      var cur = function () { return (inst.state.threads && inst.state.threads[key]) || []; };
      var oldest = firstServer(cur()), prior = olderCur[conv.id];
      if (prior && (!oldest || prior.ts < oldest.ts)) oldest = prior;
      if (oldest == null) return Promise.resolve(0);
      const round = threadRound[key], read = beginHistoryRead(conv);
      // Some local reads finish despite abort. Release the slot and the edit
      // tracker immediately, but never release a newer read of the same room.
      olderBusy[key] = release;
      function release() {
        if (olderBusy[key] !== release) return;
        delete olderBusy[key];
        signal?.removeEventListener('abort', release);
        read.finish();
      }
      signal?.addEventListener('abort',release,{once:true});
      const current = () => olderBusy[key] === release && convOf[key] === conv && threadRound[key] === round;
      function failed() {
        olderFailed[key] = conv;
        if (inst.state.who === key) inst.setState({});
        return 0;
      }
      return visiblePage(key,conv,round,read,OLDER_PAGE,oldest,signal).then(function (rows) {
        if (!current()) return 0;
        if (!Array.isArray(rows)) return failed();
        if (olderFailed[key]) { delete olderFailed[key]; inst.setState({}); }
        var have = Object.create(null); cur().forEach(function (m) { if (m.sid) have[m.sid] = true; });
        var all = Array.isArray(rows) ? rows : [];
        rows = all.filter(function (m) { return m && !have[m.id]; });
        // A simultaneous quote jump may already have inserted this entire
        // page. Only a short response proves there is no earlier history.
        if (!rows.length) { if (all.length < OLDER_PAGE) olderEnd[conv.id] = true; return 0; }
        olderCur[conv.id] = { ts: Number(rows[0].createdAt), sid: rows[0].id };
        if (all.length < OLDER_PAGE) olderEnd[conv.id] = true;
        var add = rows.map(read.map).filter(Boolean);
        if (!add.length) return 0;
        if (hooks && hooks.before) { try { hooks.before(); } catch (e) { /* 略過 */ } }
        var th = Object.assign({}, inst.state.threads); th[key] = prependHistory(add,cur());
        inst.setState({ threads: th, seq: seq + 1 });
        return add.length;
      }, function (e) {
        // 狀態列讀取失敗狀態即可。捲動元件另外需要錯誤訊息，但不能跨對話顯示。
        if (!current()) return 0;
        failed();
        if (hooks?.rejectOnError && inst.state.who === key && current()) throw e;
        return 0;
      }).finally(release);
    };
    inst.__olderEnd = function (key) { var conv = convOf[key]; return !conv || !!olderEnd[conv.id]; };
    // 收回：只留最新 keep 則（翻過很多舊訊息之後，畫面上的元素不會一直留著拖慢打字和捲動）
    inst.__trimThread = function (key, keep) {
      var conv = convOf[key], list = (inst.state.threads && inst.state.threads[key]) || [];
      keep = keep || 60;
      if (!conv || olderBusy[key] || list.length <= keep) return false;
      var th = Object.assign({}, inst.state.threads);
      th[key] = list.filter((m,i)=>i>=list.length-keep || unsaved(m));
      if (th[key].length === list.length) return false;
      olderEnd[conv.id] = false; olderCur[conv.id] = 0;
      inst.setState({ threads: th });
      return true;
    };

    function groupRows(convs) {
      return convs.filter(c=>c.type==='group').map(c=>({
          key:'aigroup:'+c.id,id:c.id,name:c.title||'AI 群聊',avatar:c.settings?.avatar || '',
          isGroup:true,threads:[],pinned:!!c.pinned,unread:(c.settings?.mute || c.settings?.dnd)?0:Number(c.unread)||0,
          ts:Number(c.lastMessageAt)||0,sig:String(c.preview||c.settings?.intro||'').slice(0,80)
        }));
    }
    function cancelGroups() {
      clearTimeout(groupsTimer);
      groupsTimer=null;
      groupsRead?.abort();
      groupsRead=null;
      preempted=false;
    }
    function refreshGroups() {
      groupsDirty=true;
      if (!affVisible || groupsLoading || groupsTimer || !W.isCurrentProfile()) return;
      // Supersede one slow read, then let the replacement finish even
      // when another burst arrives. Drain one trailing refresh afterwards.
      if (groupsRead && preempted) return;
      if (groupsRead) { preempted=true; groupsRead.abort(); groupsRead=null; }
      groupsTimer=setTimeout(async()=>{
        groupsTimer=null;
        if (!affVisible || !W.isCurrentProfile()) return;
        const request=groupsRead=new AbortController();
        groupsDirty=false;
        try {
          const rows=await W.api('/api/conversations?view=group-cards',{signal:request.signal});
          if (groupsRead!==request || !affVisible || !W.isCurrentProfile() || !Array.isArray(rows)) return;
          const before=inst.__inboxGroups, next=groupRows(rows);
          if (before && before.length===next.length && before.every((a,i)=>{
            const b=next[i];
            return a.id===b.id && a.name===b.name && a.avatar===b.avatar && a.pinned===b.pinned &&
              a.unread===b.unread && a.ts===b.ts && a.sig===b.sig;
          })) return;
          inst.__inboxGroups=next;
          if (inst.state.view==='inbox') W.refresh();
        } catch { /* keep the last successful rows until the next change */ }
        finally {
          if (groupsRead===request) {
            groupsRead=null;
            preempted=false;
            if (groupsDirty) refreshGroups();
          }
        }
      },180);
    }
    // Only auto-refresh and the optional post-save fallback have this
    // lifetime. The initial load and deep links own independent promises.
    function stopPassiveRoster() {
      if (!passiveRoster) return false;
      const request=passiveRoster;
      passiveRoster=null;
      ++loadRound;
      rosterRemovals=null;
      groupsLoading=false;
      request.abort();
      return true;
    }
    // Only coalesce notifications. A user-requested reload, including one
    // for a new deep link, always starts immediately and owns its promise.
    function queueInbox() {
      if (retiredInbox) return;
      rosterDirty = true;
      if (!affVisible || rosterTimer) return;
      rosterTimer = setTimeout(() => {
        rosterTimer = 0;
        if (!affVisible || retiredInbox || !rosterDirty || !W.isCurrentProfile()) return;
        load(true).catch(() => {
          if (affVisible && !retiredInbox && W.isCurrentProfile()) W.toast('暫時無法更新聊天列表，請稍後再試');
        });
      }, 48);
    }
    // Keep the active read ticket and its edit watcher when the roster
    // changes but the underlying history does not. A pending page still
    // belongs to this room, even if it resolves just after a pin update.
    function retainHistory(key,conv,list){
      const read=threadRound[key], old=read?.conv;
      if(!conv.historyRevision || !read?.done || read.status || old?.id!==conv.id ||
          old.members?.[0]!==conv.members[0] || old.historyRevision!==conv.historyRevision ||
          old.latest?.id!==conv.latest?.id || cached.get(key)!==conv.id ||
          (list.length<=60 && !historyReads.has(old)) ||
          dirtyThreads.has(key) || olderFailed[key] || inst.__generating(key) ||
          list.some(m=>!m.sid || unsaved(m)))return false;
      convOf[key]=Object.assign(old,conv);
      return true;
    }
    function load(passive=false) {
      if (retiredInbox || !W.isCurrentProfile()) return Promise.resolve();
      if (passive && !affVisible) { rosterDirty=true; return Promise.resolve(false); }
      stopPassiveRoster();
      const request=passive ? new AbortController() : null;
      const options=request ? {signal:request.signal} : undefined;
      passiveRoster=request;
      clearTimeout(rosterTimer);
      rosterTimer = 0;
      rosterDirty = false;
      const round = ++loadRound;
      cancelGroups();
      groupsLoading=true;
      groupsDirty=false;
      const invalidated=rosterRemovals=new Set();
      const previousRoster=inboxRoster;
      const path='/api/characters?view=inbox'+(previousRoster ? '&since='+encodeURIComponent(previousRoster.revision) : '');
      const work=Promise.all([W.api(path,options), W.api('/api/conversations?latest=1',options)]).then(function (r) {
        if (round !== loadRound || retiredInbox || !W.isCurrentProfile()) return;
        const result=r[0];
        const roster=result?.unchanged && previousRoster && result.revision===previousRoster.revision ? previousRoster : result;
        // Previous engines ignore view= and return the original array.
        const chars=Array.isArray(roster) ? roster : roster?.rows, convs=r[1];
        if (!Array.isArray(chars) || !Array.isArray(convs)) throw new Error('聊天列表資料不完整');
        rosterRemovals=null;
        inboxRoster = roster?.revision ? roster : null;
        var previous = {};
        Object.keys(convOf).forEach(function (k) { previous[k] = convOf[k].id; });
        var byId = Object.create(null); chars.forEach(function (c) { byId[c.id] = c; });
        const seen = new Set(), liveKeys = new Set();
        // AI groups use the dedicated Group room. Do not assign them a one-to-one character slot.
        inst.__inboxGroups = groupRows(convs);
        var keys = [], unread = {}, i = 0;
        convs.forEach(function (c) {
          if (c.type !== 'direct' || !c.members || c.members.length !== 1) return;
          var ch = byId[c.members[0]];
          if (!ch) return;
          var rl = (ch.data && ch.data.rel) || {};
          if (rl.hidden || rl.unfriend) return;   // 隱藏角色、刪除好友：不在聊天列表裡（我的 → 好友與關係 → 黑名單 可以找回）
          var branch = c.settings && c.settings.branchOf;
          if (!branch) {
            if (seen.has(ch.id)) return;
            seen.add(ch.id);
          }
          var key = branch ? 'branch_'+c.id : directSlot(ch,c.id);
          if (liveKeys.has(key)) return;
          liveKeys.add(key);
          ensureSlot(key, ch, i++);
          if (branch) inst.CH[key].name = ch.name + ' · ' + c.title;
          // 響鈴卡片上用 TA 真正的頭像（網址或內嵌圖片；/uploads 的要經過後端，先不放）
          if (inst.CH[key]) inst.CH[key].pic = publicPortrait(ch.avatar);
          convOf[key] = c; charOf[key] = ch; keyOfConv[c.id] = key;
          keys.push(key);
          unread[key] = rl.mute ? 0 : Number(c.unread) || 0;   // 訊息免打擾：照常收訊息，不算未讀數
        });
        // 刪掉的角色（或沒有一對一聊天了）：從清單拿掉，不然重新載入後還會留在消息列表
        Object.keys(convOf).forEach(function (k) { if (!liveKeys.has(k)) { if (keyOfConv[convOf[k].id]===k) delete keyOfConv[convOf[k].id]; delete convOf[k]; delete charOf[k]; } });
        for (const id of affStatus.keys()) if (!keyOfConv[id]) { affStatus.delete(id); checkedAff.delete(id); }
        for (const id of waiting.keys()) if (!keyOfConv[id]) waiting.delete(id);
        for (const [gen,id] of generating) if (!keyOfConv[id]) generating.delete(gen);
        for (const [sid,stream] of streams) if (!keyOfConv[stream.id]) streams.delete(sid);
        var patch = stateWith(keys);
        patch.typing = inst.__isTyping(inst.state.who) ? inst.state.who : null;
        Object.assign(patch.unread, unread);
        // 只清除原型和換過對話的槽位，重新整理期間保留畫面和未送出的內容。
        const th = {}, wanted = new Set();
        const active = inst.state.view === 'chat' && keys.includes(inst.state.who) ? inst.state.who : null;
        if (active) wanted.add(active);
        try {
          const entry=keyOfConv[sessionStorage.getItem('wos.openConv')];
          if (entry && keys.includes(entry)) wanted.add(entry);
        } catch {}
        for (const [k,id] of cached) {
          if (convOf[k]?.id!==id) cached.delete(k);
          else if (wanted.size<4) wanted.add(k);
        }
        if (!wanted.size && keys.length) wanted.add(keys[0]);
        for (const k of keys) {
          const c=convOf[k], prior=previous[k]===c.id ? inst.state.threads[k] || [] : [];
          // A roster read can predate a removal even if it resolves later.
          // Keep the already masked list until an authoritative fresh read.
          if (invalidated.has(c.id)) {
            forgetRefresh(k);
            dirtyThreads.set(k,{conv:c});
            c.latest=null;
            th[k]=prior;
            continue;
          }
          if (wanted.has(k) || !Object.hasOwn(c,'latest')) {
            if (wanted.has(k) && retainHistory(k,c,prior)) wanted.delete(k);
            th[k]=prior;
            continue;
          }
          // 每個非前台會話只需一則真正的預覽。進入時才索取最新 60 則。
          const m=c.latest && mapMsg(c.latest);
          th[k]=mergeReceipts(withIds(m ? [m] : [],prior),prior,unsaved);
          delete threadRound[k];
          cached.delete(k);
        }
        patch.threads = th;
        patch.seq=Math.max(inst.state.seq || 0,seq+1);
        if (keys.indexOf(inst.state.who) < 0 && keys.length) patch.who = keys[0];
        inst.setState(patch);
        document.dispatchEvent(new Event('wos:chat-roster'));
        if (active) { checkedAff.delete(convOf[active].id); refreshAff(active); }
        return Promise.allSettled(Array.from(wanted,key=>loadThread(key,options))).then(function () {
          if (round===loadRound && !retiredInbox && W.isCurrentProfile()) { orderKeys(); W.refresh(); }
        });
      }).finally(()=>{
        if (round===loadRound) {
          passiveRoster=null;
          rosterRemovals=null;
          groupsLoading=false;
          scheduleRemoved();
          if (groupsDirty) refreshGroups();
        }
      });
      if (!request) return work;
      // A local provider may ignore abort. Release the branch operation
      // immediately. loadRound and the per-thread signal guard late data.
      return new Promise((resolve,reject)=>{
        const stop=()=>resolve(false);
        if (request.signal.aborted) stop();
        else request.signal.addEventListener('abort',stop,{once:true});
        work.then(resolve,reject).finally(()=>request.signal.removeEventListener('abort',stop));
      });
    }

    // 觸碰情境：形象（os/l2d.js）被摸時記在 localStorage「warmth.l2d.touch」——{ 角色 id: { text:'（使用者剛剛摸了摸你的頭）', at } }。
    // 取了就清；三分鐘內的才算「剛剛」。這一頁沒載入 l2d.js 也讀得到（同一個網域共用 localStorage）。
    function takeTouch(charId) {
      if (!charId) return '';
      try {
        var L2D = window.YWLive2D || (window.top && window.top.YWLive2D);
        if (L2D && L2D.takeTouchContext) return String(L2D.takeTouchContext(charId) || '').slice(0, 60);
      } catch (e) { /* 跨來源就自己讀 */ }
      try {
        var all = JSON.parse(localStorage.getItem('warmth.l2d.touch') || '{}') || {}, cur = all[charId];
        if (!cur) return '';
        delete all[charId];
        localStorage.setItem('warmth.l2d.touch', JSON.stringify(all));
        return cur.text && Date.now() - (Number(cur.at) || 0) < 180000 ? String(cur.text).slice(0, 60) : '';
      } catch (e) { return ''; }
    }

    // 送出：寫進真對話，回覆交給後端的 AI（不再用原型的劇本）
    var origSend = inst.send;
    inst.send = function (override, cmd) {
      var s0 = inst.state, who = s0.who, conv = convOf[who];
      // 只有本機備忘錄不依賴聊天選單。選單接手後會在呼叫這層之前處理。
      if (!cmd && typeof override !== 'string' && /^\s*\//.test(s0.draft || '')) {
        var saved = window.ywLocalDraftNote?.(String(s0.draft), function (message) { W.toast(message); });
        if (saved) {
          if (saved === true) inst.setState({draft:''});
          return {localCommand:true};
        }
      }
      // 指令面板尚未載入時，保留草稿，避免把查詢傳給角色。
      if (!cmd && typeof override !== 'string' && (/^\/(?:search|model|memory|note|worldbook|translate|scene|game|theme|name|sign|avatar|status|voice|save|branch|export|tools|balance|mute|help)(?:\s|$)/i.test(String(s0.draft || '').trim()) || window.ywIsAlias?.(s0.draft || ''))) {
        W.toast('指令尚未就緒，請稍後再試');
        return { localCommand: true };
      }
      if (cmd || !conv) return origSend(override, cmd);
      var text = typeof override === 'string' ? override : String(s0.draft || '').trim();
      if (!text) return;
      if (text.length > 4000) { W.toast('一則最多 4,000 字，這段有 ' + text.length + ' 字。分成幾則，或從「＋ → 文件」傳'); return; }
      var owner = W.draftOwner(), operationId = W.beginMessage(text);
      if (!operationId) return;
      var r = s0.replyTo;
      inst.setState({ draft: typeof override === 'string' && text !== String(s0.draft || '').trim() ? s0.draft : '', replyTo: null, stkOn: false });
      var rq = r && (r.sids || r.sid) ? { id: String(r.sid || (r.sids && r.sids[0]) || ''), sender: r.sender || '', text: String(r.full || r.text || ''), part: String(r.part || ''), kind: 'text', gone: '', n: r.sids ? r.sids.length : 1, all: [] } : null;
      // 悄悄話（chat-whisper.js）：寫好的那一句跟著這則送出，送出後就清掉
      var wh = inst.__whTake ? inst.__whTake(who) : '';
      var outgoing = { from: 'me', text: text, quote: r ? r.text : '', q: rq, operationId: operationId };
      if (wh) outgoing.wh = { t: wh, keep: false };
      var added = inst.push(who, [outgoing]);
      var local = added && added[0];
      // 引用：把被引用那則的伺服器 id 一起送出，TA 才知道你回的是哪一句（重新整理後引用也還在）
      // 多重引用帶 quoteIds（最多 5 則）；只引用選取的一段帶 quoteText（後端會核對是不是原文的一部分）
      // 保留舊版 cid 交接，新版與舊版服務共用同一個送出編號。
      var body = { text: text, operationId: operationId, cid: operationId };
      var okId = function (x) { return /^m_[\w-]+$/.test(String(x || '')); };
      if (r && Array.isArray(r.sids) && r.sids.filter(okId).length > 1) body.quoteIds = r.sids.filter(okId).slice(0, 5);
      else if (r && okId(r.sid)) { body.quoteId = String(r.sid); if (r.part) body.quoteText = String(r.part).slice(0, 300); }
      // 觸碰：三分鐘內在 TA 會動的形象上摸過、拍過，這則一起帶過去，TA 回話會提到（重送也帶著）
      var touch = takeTouch(charOf[who] && charOf[who].id);
      if (touch) body.touch = touch;
      if (wh) body.whisper = wh;
      postLocal(who,conv.id,local,body,owner,false);
    };
    // The local event, POST acknowledgement and a refreshed history page
    // may arrive in any order. Never infer delivery by comparing the text.
    const retriesByOp = new Map();
    function confirmFailed(row) {
      if (row.failOwner!==undefined && !row.failBody?.files)
        W.confirmMessage(row.operationId,row.failOwner);
    }
    function acceptDelivery(who,row,fields) {
      if (!row.failed) return patchMsg(who,m=>m.id===row.id,fields);
      // Only remove the notice belonging to this operation, never another
      // failed send, even when their content and timestamps are identical.
      confirmFailed(row);
      const th=Object.assign({},inst.state.threads);
      const list=th[who].filter(m=>m.deliveryFor!==row.operationId);
      const at=list.indexOf(row);
      if (at<0) return;
      list[at]=Object.assign({},row,fields,{failed:false,failBody:null,failOwner:undefined,failRoom:undefined});
      th[who]=list;
      inst.setState({threads:th});
    }
    function postLocal(who,room,local,body,owner,retry) {
      const op=body.operationId;
      const current=()=>!retiredInbox && owner===W.draftOwner() && W.isCurrentProfile() && convOf[who]?.id===room;
      function find() {
        return local && inst.state.threads[who]?.find(m=>m.id===local.id && m.operationId===op);
      }
      function delivered(msg,row) {
        if (!body.files && !row?.failed) W.confirmMessage(op,owner);
        refreshAff(who,msg.id);
        seen(msg.id);
        const rejected=!!msg.meta?.rejected;
        // The event often arrives first. Keep the existing bubble unchanged.
        if (row && (row.sid!==msg.id || !row.srv || row.failed || (rejected && !row.rejected)))
          acceptDelivery(who,row,rejected ? {sid:msg.id,srv:true,rejected:true} : {sid:msg.id,srv:true});
        if (rejected && inst.__blkRecheck) inst.__blkRecheck(who);
      }
      return W.api('/api/conversations/' + encodeURIComponent(room) + '/messages', {body:body}).then(function (msg) {
        if (!current()) {
          // The inbox may have been evicted. Only a confirmed receipt may
          // clear its own recovery copy and only in the same profile.
          if (msg?.id && !body.files) W.confirmMessage(op,owner);
          return;
        }
        if (!msg?.id) throw new Error('沒有收到訊息編號');
        delivered(msg,find());
      }).catch(function (error) {
        if (!current()) return;
        const row=find();
        // Losing the HTTP reply does not undo a committed message event.
        if (row?.srv && row.sid) {
          if (!body.files) W.confirmMessage(op,owner);
          return;
        }
        if (retry) throw error;
        if (!row || row.failed) return;
        const text=(body.files ? '文件沒有確認送達：' : '未確認送達，請先核對對話。') +
          (error?.message || '連線失敗') + '（長按訊息可用原編號重送）';
        inst.msgUpd(who,row.id,{failed:true,failBody:body,failOwner:owner,failRoom:room},
          [{from:'sys',text,failed:true,deliveryFor:op}]);
      });
    }
    inst.__postLocal = postLocal;
    // 長按選單的「重送」用
    inst.__resend = function (who, localId) {
      var conv = convOf[who], list = (inst.state.threads && inst.state.threads[who]) || [], m = null;
      list.forEach(function (x) { if (x.id === localId) m = x; });
      if (m && m.failBody && m.failBody.pics && inst.__pics) return inst.__pics.resend(who, m);   // 整批照片一起重送
      if (m?.failBody?.kind==='voice' && m.failRoom && inst.__retryVoice)return inst.__retryVoice(who,m);
      if (!conv || !m?.failed || m.srv || !m.operationId || m.failBody?.operationId!==m.operationId ||
          (m.failRoom && conv.id!==m.failRoom) || !W.isCurrentProfile() ||
          (m.failOwner!==undefined && m.failOwner!==W.draftOwner())) return Promise.reject(new Error('找不到要重送的訊息'));
      const op=m.operationId;
      if (retriesByOp.has(op)) return retriesByOp.get(op);
      const flight=postLocal(who,conv.id,m,m.failBody,m.failOwner,true).finally(()=>retriesByOp.delete(op));
      retriesByOp.set(op,flight);
      return flight;
    };
    // 表情包：畫面照樣顯示圖片，同時把「傳了什麼表情」告訴後端，TA 會用自己的方式回應
    var origStk = inst.stkSend;
    inst.stkSend = function (id) {
      var who = inst.state.who, conv = convOf[who], st = inst.stkGet && inst.stkGet(id);
      origStk.call(inst, id);
      if (!conv || !st) return;
      var label = st.n + (st.tags ? '（' + String(st.tags).split(/\s+/).slice(0, 3).join('、') + '）' : '');
      W.api('/api/conversations/' + encodeURIComponent(conv.id) + '/action', { body: { type: 'sticker', sticker: label } }).catch(function () {});
    };
    // 原型的自動回覆、送紅包劇本都關掉：真的回覆會從後端事件進來
    inst.npcAfter = function () { return { text: '', it: null, src: '', sid: null, crisis: false }; };
    inst.npcGift = function () {};

    // 打開聊天室：標成已讀
    var origOpen = inst.openChat;
    inst.openChat = function (who) {
      // 同一個捷徑連按或切回目前分頁時，不重開聊天室。原本的
      // openChat 會清掉草稿和引用，也會多送一個已讀請求。
      if (inst.state.view === 'chat' && inst.state.who === who && convOf[who]) return;
      startThreadTools?.();
      origOpen.call(inst, who);
      refreshAff(who);
      var conv = convOf[who];
      if (conv && cached.get(who)!==conv.id) loadThread(who).catch(()=>{});
      else if (conv) { cached.delete(who); cached.set(who,conv.id); }
      if (conv) W.api('/api/conversations/' + encodeURIComponent(conv.id) + '/read', { body: {} }).catch(function () {});
    };

    // 撥電話：先在原本的「正在呼叫 TA」卡片響回鈴，接通後交給 App 本體的真通話（AI 語音）；
    // 按「視訊」的話接通後自動打開你的鏡頭；響鈴中按取消會真的取消（後端已建立的那通也會結束）
    var mainRing = null;
    inst.callOut = function (video) {
      var who = inst.state.who, ch = charOf[who];
      if (!ch) { W.toast('這位角色還不能通話'); return; }
      if (mainRing || inst.state.call) return;
      mainRing = ringOut({
        ch: ch, video: video === true,
        show: function () { inst.setState({ call: { who: who, dir: 'out', phase: 'ring' }, secs: 0, mute: false, spk: !!video, vid: !!video, pipD: null, mini: false, prof: false, sheet: '' }); },
        hide: function () { mainRing = null; inst.setState({ call: null }); },
        fail: function (m) { W.toast(/就能/.test(m) ? m + '（不想等的話：點 TA 的頭像，關掉「養成模式」）' : m); inst.setState({ vid: false }); },
        open: function (call, line) {
          keepLine(call.id, line);
          try { if (video === true) sessionStorage.setItem('yw.call.video', String(call.id)); else sessionStorage.removeItem('yw.call.video'); } catch (e) { /* 略過 */ }
          inst.setState({ vid: false });
          W.openApp('#/call/' + encodeURIComponent(call.id));
        }
      });
    };
    var origDecline = inst.decline;
    if (typeof origDecline === 'function') inst.decline = function () {
      var c = inst.state.call;
      if (mainRing && c && c.dir === 'out') { mainRing.cancel(); mainRing = null; }
      return origDecline.apply(inst, arguments);
    };
    // 工具列「鈴聲與手機」：這位角色的專屬鈴聲、操作／鎖手機的權限（外殼的小抽屜）
    inst.ringPick = function () {
      var ch = charOf[inst.state.who], A = null;
      try { A = window.top.YWPhoneAgent; } catch (e) { A = null; }
      inst.setState({ sheet: '' });
      if (!ch || !A) { W.toast('這位角色還不能設定'); return; }
      A.openCharSheet(ch.id);
    };

    // Release readers before waiting for a frame, page of history or
    // IndexedDB. Both adapters are optional and attach only when opened.
    function updateSpeech(key,sid,row) {
      if (!sid) return;
      inst.__xpVoice?.onChange?.(key,sid,row);
      inst.__readChange?.(key,sid,row);
    }
    function patchMsg(key, test, fields, backgroundStream) {
      var th = Object.assign({}, inst.state.threads), list = th[key] || [];
      var changed = false;
      th[key] = list.map(function (m) { if (test(m)) { changed = true; return Object.assign({}, m, typeof fields === 'function' ? fields(m) : fields); } return m; });
      if (!changed) return;
      if (backgroundStream && inst.state.view === 'chat' && key !== inst.state.who) {
        // The inbox is hidden. Keep the same immutable thread snapshot for the
        // next navigation without re-rendering another room for a checkpoint.
        inst.state = Object.assign({}, inst.state, {threads:th});
      } else inst.setState({ threads: th });
    }

    W.on(function (ev) {
      if (retiredInbox || !ev || !ev.type) return;
      if (ev.type === 'message_preview') {
        const store = streams.get(ev.id);
        if (store && keyOfConv[ev.conversationId]) store.accept(ev);
        return;
      }
      if (ev.type==='group_index' || ev.type==='refresh' && ev.scope==='group_members') {
        refreshGroups();
        return;
      }
      if (ev.type==='messages_removed' || ev.type==='inbox_read' ||
          ev.type==='message_update' && (!ev.generation || ev.message?.meta?.edited || ev.message?.meta?.recalled)) {
        const id=ev.conversationId || ev.message?.conversationId;
        if (!keyOfConv[id] && inst.__inboxGroups?.some(g=>g.id===id)) refreshGroups();
      }
      if (ev.type === 'message' && ev.message) {
        var m = ev.message, key = keyOfConv[m.conversationId];
        if (!key && (ev.roomType==='group' || inst.__inboxGroups?.some(g=>g.id===m.conversationId))) refreshGroups();
        if (key && m.sender==='user') refreshAff(key,m.id);
        if (!key || seenSid.has(m.id) || inst.state.threads[key]?.some(x=>x.sid===m.id)) return;
        var transfer = m.sender === 'user' && m.meta?.action?.type === 'transfer' && m.meta.action.transferId;
        if (transfer) {
          var look = inst.__transferLook?.(transfer);
          if (look) localMapPut('skin', m.id, look);
        }
        var mm = mapMsg(m);
        seen(m.id);
        if (!mm) return;
        // 自己剛送的那則（事件比 API 回應先到）：對到畫面上那則，補上 sid 就好
        if (mm.from === 'me') {
          var th = (inst.state.threads[key] || []), dup = null, kind = m.kind;
          // Identical strings can be separate sends. Use the operation ID
          // across the whole thread; retain the heuristic for older events.
          if (transfer) {
            // The committed server message is the only bubble for this receipt.
          } else if ((kind === 'text' || kind === 'voice') && mm.operationId) {
            dup = th.find(x=>x.from==='me' && !x.srv && !x.sidLock && x.operationId===mm.operationId);
          } else if (kind === 'image' && inst.__pics && (dup = inst.__pics.match(th, mm))) {
            // 一整批照片照順序對，不能從最後一張往回猜
          } else for (var i = th.length - 1; i >= 0 && i >= th.length - 8; i--) {
            var x = th[i];
            if (x.from !== 'me' || x.srv || x.sidLock) continue;
            if (kind === 'sticker' ? x.type === 'stk' : mm.type === 'rp' || mm.type === 'tf' ? x.type === mm.type && +x.amt === +mm.amt : kind === 'image' ? !!x.upl : kind === 'voice' ? !!x.voice : (!x.sid && x.text === mm.text && !x.type)) { dup = x; break; }
          }
          if (dup) {
            var patch = { sid: m.id, srv: true };
            if ((kind==='text' || kind==='voice') && dup.operationId && mm.operationId===dup.operationId) {
              if (mm.rejected) patch.rejected=true;
              acceptDelivery(key,dup,patch);
              return;
            }
            if (kind === 'sticker') { patch.stkId = dup.stkId || dup.sid; if (patch.stkId) localMapPut('stk', m.id, patch.stkId); }
            if (mm.type === 'rp' || mm.type === 'tf') { if (dup.skin) localMapPut('skin', m.id, { skin: dup.skin, mimg: dup.mimg || '' }); patch.st = mm.st === 'got' || mm.st === 'back' ? mm.st : dup.st; }
            if (kind === 'image') { patch.picSrv = mm.pic; if (mm.vid) patch.vid = mm.vid; if (mm.alb) patch.alb = mm.alb; }
            patchMsg(key, function (y) { return y.id === dup.id; }, patch);
            return;
          }
        }
        const speech = beginText(m, ev.generation);
        if (speech) mm.streamSpeech = speech;
        inst.__finishReveal(key);
        revealText(key, m, mm);
        if (mm.from === 'npc') stopTyping(m.conversationId,ev.generation);
        const added = inst.push(key, [mm]);
        if (mm.from === 'npc' && ev.replyStartedAt && m.kind === 'text' && !mm.type && mm.text) {
          inst.__measureReply?.(key, added?.[0]?.id, ev.replyStartedAt);
        }
        if (mm.from === 'npc' && inst.state.typing === key && !inst.__isTyping(key)) inst.setState({ typing: null });
        orderKeys(); W.refresh();
        if (inst.state.view === 'chat' && inst.state.who === key) W.api('/api/conversations/' + encodeURIComponent(m.conversationId) + '/read', { body: {} }).catch(function () {});
      } else if (ev.type === 'message_update' && ev.message) {
        var key2 = keyOfConv[ev.message.conversationId];
        if (key2 && ev.message.sender==='user') refreshAff(key2);
        const readers = key2 && historyReads.get(convOf[key2]);
        if (readers) for (const edits of readers) edits.set(ev.message.id, ev.message);
        const stream = streams.get(ev.message.id);
        const update = ev.message.meta;
        const blocked = !!update && (typeof update !== 'object' || Array.isArray(update) ||
          update.hidden || update.error || update.rejected || update.visit!=null);
        if (stream) {
          // A persisted intermediate chunk is followed by a scoped preview.
          // Keep the live textarea and thread mounted through that checkpoint.
          if (ev.generation && ev.generation === stream.generation && stream.id === ev.message.conversationId &&
              stream.turn === ev.message.turnId && stream.sender === ev.message.sender && ev.message.kind === 'text' &&
              !blocked && !update?.recalled && !update?.edited && inst.state.view === 'chat' && inst.state.who === key2) return;
          if (stream.reveal) {
            // 還在逐字露出時補了表情、內心獨白：字沒變就讓它露完；字變了、撤回了就直接換成新的
            const now = ev.message.kind === 'text' && !ev.message.meta?.recalled && !ev.message.meta?.sub && mapMsg(ev.message);
            if (!now || blocked || now.text !== stream.text) stream.finish();
          }
          else if (blocked || update?.recalled || update?.edited || ev.message.kind !== 'text') streams.delete(ev.message.id);
          else stream.reset();
        }
        var mm2 = key2 && mapMsg(ev.message);
        if (key2) updateSpeech(key2,ev.message.id,mm2);
        // 內容或類型改了（例如文字變成語音、照片生好了、紅包被領取或退回）：整則換成新的樣子；自己點開過的紅包維持已領取
        if (mm2) patchMsg(key2, function (x) { return x.sid === ev.message.id; }, function (old) {
          var p = Object.assign({}, mm2); delete p.ts;
          ['voice', 'pic', 'picCap', 'picGrad', 'type', 'stkUrl', 'card', 'q', 'quote', 'gen', 'noMem', 'memId', 'orig', 'xk', 'think', 'search', 'op', 'refs', 'choice', 'mf', 'clip', 'visit', 'vSender', 'wh', 'os', 'manual', 'seal', 'grp', 'vid', 'alb', 'files', 'fdHead', 'moved', 'branchBlocked'].forEach(function (k) { if (!(k in p)) p[k] = undefined; });
          if (old.grp && p.grp) p.grp = old.grp;   // 剛傳的那一批還用這台裝置的編號，別拆開
          if (old.from === 'npc' && old.st === 'got' && p.st === 'new') p.st = 'got';
          return p;
        }, !!stream && !stream.reveal);
      } else if (ev.type === 'typing') {
        var key3 = keyOfConv[ev.conversationId];
        if (ev.generation) {
          if (ev.on && key3) generating.set(ev.generation, ev.conversationId);
          if (!ev.on) {
            generating.delete(ev.generation);
            let clear = false;
            for (const [id, store] of streams) if (store.generation === ev.generation) {
              if (store.speech) {
                store.speech.confirmed = id === ev.completedProse;
                store.speech.blocked = !!ev.discarded;
              }
              streams.delete(id);
              clear = true;
            }
            if (clear && key3 && inst.state.who === key3) inst.setState({});
          }
        }
        if (!key3) return;
        if (ev.on) {
          // The multi-bubble renderer can repeat the typing signal without
          // a token. Keep the generation that must be cleared on cancellation.
          waiting.set(ev.conversationId,ev.generation || waiting.get(ev.conversationId));
        } else stopTyping(ev.conversationId,ev.generation);
        const current = inst.state;
        if (current.view === 'chat' && current.who !== key3) return;
        const value = inst.__isTyping(current.who) ? current.who : null;
        if (current.view === 'inbox' || current.typing !== value) inst.setState({typing:value});
      } else if (ev.type === 'messages_removed') {
        var key4 = keyOfConv[ev.conversationId];
        for (const id of ev.ids || []) {
          if (key4) updateSpeech(key4,id,null);
          const store=streams.get(id);
          if (store?.reveal) store.finish();
          streams.delete(id);
        }
        if (key4) refreshAff(key4);
        if (key4) afterRemoval(key4,ev.ids);
      } else if (ev.type === 'refresh' && (ev.scope === 'all' || ev.scope === 'conversations')) {
        if (ev.reconnected && ev.session) {
          generating.clear();
          waiting.clear();
          for (const turn of ev.session.typing) {
            const {conversationId:id,generation:gen,sender,stream} = turn;
            if (!keyOfConv[id]) continue;
            if (turn.waiting) waiting.set(id,gen);
            if (!gen) continue;
            generating.set(gen,id);
            if (stream && !streams.has(stream.id)) {
              beginText({...stream,conversationId:id,sender,kind:'text'},gen);
            }
          }
          for (const [sid,store] of streams) {
            if (!store.reveal && generating.get(store.generation)!==store.id) streams.delete(sid);
          }
          const who = inst.state.who;
          inst.setState({typing:inst.__isTyping(who) ? who : null});
        }
        queueInbox();
      }
    });

    // 靈動島用：正在看哪段聊天（不重複跳提示）、點提示直接打開那段聊天
    inst.__viewingConv = function () { var c = inst.state.view === 'chat' && convOf[inst.state.who]; return c ? c.id : null; };
    // 已經開著同一段聊天就不再開一次（再開會把你正在打的字清掉；從角色設定回聊天時，晚到的「打開這段聊天」常會撞上）
    inst.__openConv = function (id) { var k = keyOfConv[id]; if (!k) return false; if (!(inst.state.view === 'chat' && inst.state.who === k)) inst.openChat(k); return true; };
    // 微信風格（wx.js）用：真的對話、角色與對應表
    // The quick-save command and the long-press menu write through one
    // per-room flight. A confirmed write survives navigation; its UI does not.
    // Menu actions and keyboard shortcuts must agree about the visible
    // pivot. The backend checks the original row again before copying.
    function canBranch(m) {
      return !!m?.sid && m.from!=='sys' && !m.recalled && !m.failed && !m.rejected &&
        !m.branchBlocked && (!m.srvKind || m.srvKind==='text');
    }
    // Only accept the row for this precise write. A roster update, older
    // API or changed contact falls back to a fresh read, never another POST.
    function addBranchRow(who,source,round,result) {
      const row=result?.inboxRow, ch=charOf[who], rel=ch?.data?.rel;
      if (!row || !ch || !result.id || row.id!==result.id || row.type!=='direct' ||
          row.settings?.branchOf!==source.id || row.members?.length!==1 || row.members[0]!==ch.id ||
          !Object.hasOwn(row,'latest') || !row.latest?.id || row.latest.conversationId!==row.id ||
          rel?.hidden || rel?.unfriend || convOf[who]!==source || keyOfConv[row.id] ||
          round!==loadRound || groupsLoading || rosterDirty) return false;
      const key='branch_'+row.id, last=mapMsg(row.latest);
      if (!last || convOf[key]) return false;
      ensureSlot(key,ch,inst.ORDER.length);
      inst.CH[key].name=ch.name+' · '+row.title;
      inst.CH[key].pic=publicPortrait(ch.avatar);
      convOf[key]=row;
      charOf[key]=ch;
      keyOfConv[row.id]=key;
      const patch=stateWith([key]);
      patch.unread[key]=rel?.mute ? 0 : Number(row.unread) || 0;
      patch.threads={...inst.state.threads,[key]:withIds([last],[])};
      patch.seq=Math.max(inst.state.seq || 0,seq+1);
      orderKeys();
      inst.setState(patch);
      document.dispatchEvent(new Event('wos:chat-roster'));
      return true;
    }
    const branchWrites=new Set();
    async function saveBranch(who, messageId, title, open) {
      const source=convOf[who],id=source?.id,round=loadRound;
      if (!id || !messageId || retiredInbox || !affVisible || !W.isCurrentProfile() || inst.__viewingConv()!==id) return;
      const announce=text=>typeof inst.flash==='function' ? inst.flash(text) : W.toast(text);
      if (branchWrites.has(id)) { announce('這段對話正在儲存中'); return; }
      const step=inst.__xmApi?.roomTurn(), stage=branchStage;
      const here=()=>!retiredInbox && W.isCurrentProfile() && affVisible && stage===branchStage &&
        inst.__viewingConv()===id && (step==null || inst.__xmApi?.roomTurn()===step);
      // The second click of a double tap can land after a small room
      // already finished. Only suppress the exact same quick save in
      // this visit. A new title, a new message or a retry still works.
      if (!open && lastQuickSave?.id===id && lastQuickSave.step===step &&
          lastQuickSave.title===title && lastQuickSave.messageId===messageId &&
          performance.now()<lastQuickSave.until) {
        announce('剛剛已儲存這份對話');
        return;
      }
      let saved=false;
      branchWrites.add(id);
      try {
        announce('正在儲存分支…');
        const result=await W.api('/api/conversations/'+encodeURIComponent(id)+'/branches',
          {method:'POST',body:{title,messageId,inboxRow:true}});
        saved=true;
        if (retiredInbox || !W.isCurrentProfile()) return;
        if (!here()) { queueInbox(); return; }
        // The write has committed. A read error must not invite a second copy.
        try {
          if (!addBranchRow(who,source,round,result) &&
              await inst.__live.reload({passive:true})===false) return;
          if (!here()) return;
          if (open && !inst.__xmApi?.sheet() && !inst.__openConv(result.id)) {
            announce('分支已儲存，請重新整理清單');
            return;
          }
          announce(open ? '已建立分支 · '+result.count+' 則文字' :
            '存好了「'+title+'」，'+result.count+' 則文字。在世界線裡打開');
        } catch {
          if (here()) announce('分支已儲存，請重新整理清單');
        }
      } catch (error) {
        if (here()) announce('無法儲存分支，'+(error?.message || '請重試。'));
      } finally {
        branchWrites.delete(id);
        if (saved && !open && here()) {
          clearTimeout(lastQuickTimer);
          lastQuickSave={id,step,title,messageId,until:performance.now()+450};
          lastQuickTimer=setTimeout(()=>{lastQuickSave=null;},450);
        }
      }
    }
    inst.__live = { convOf: convOf, charOf: charOf, keyOfConv: keyOfConv, canBranch, saveBranch, reload: function (opts) { return load(opts?.passive===true); } };
    // 親情線的角色（data.familyLock，例如大肥魚）：聊天室頂端好感度的等級名稱用親情版；原本那組的「心動／摯愛」是戀愛向
    var LV_LOVE = inst.LV, LV_KIN = ['初識', '熟悉', '親近', '信任', '依賴', '家人'];
    try {
      Object.defineProperty(inst, 'LV', { configurable: true, get: function () { var ch = charOf[inst.state.who]; return ch && ch.data && ch.data.familyLock ? LV_KIN : LV_LOVE; } });
    } catch (e) { /* 換不了就維持原本的名稱 */ }
    // 心情與好感面板的稱呼：女生「她」、男生「他」、沒填「TA」；親情線的角色把「好感度」叫「親近度」（Main.dc.html 的 himOf／affWordOf）
    inst.himOf = function (k) { var ch = charOf[k]; if (!ch) return ''; var g = String(ch.data && ch.data.gender || ''); return /女/.test(g) ? '她' : /男/.test(g) ? '他' : 'TA'; };
    inst.affWordOf = function (k) { var ch = charOf[k]; return ch && ch.data && ch.data.familyLock ? '親近度' : ''; };
    // 「心情與好感」裡「我們」那一列：在一起的第一天（os/together.js，使用者自己選的日期，存在 warmth.together.<角色 id>；主畫面「你和 TA」讀同一筆）
    loadScript('together.js').then(function () {
      var T = window.WarmthTogether;
      if (!T) return;
      inst.togetherOf = function (k) { var ch = charOf[k]; if (!ch || !ch.id) return null; var v = T.get(ch.id); return { text: v ? T.text(v) : '', days: v ? T.daysFrom(v) : 0 }; };
      inst.openTogether = function (k) { var ch = charOf[k]; if (ch && ch.id) T.open({ id: ch.id, name: ch.name, done: function () { W.refresh(); } }); };
      W.refresh();
    });
    window.addEventListener('storage', function (e) { if (e.key && e.key.indexOf('warmth.together.') === 0) W.refresh(); });
    // 「認識了幾天」：設計稿給每位角色的假天數（31 天、「那天也在下雨」）換成真的——從加入那天算起
    function realDays(v) {
      var who = inst.state.who, ch = charOf[who], t0 = ch && Number(ch.createdAt);
      if (!ch || !v || !v.af || !v.pf) return;
      if (inst.state.today[who]===null) v.af.msgs='…';
      var DAY = 86400000, today = new Date(); today.setHours(0, 0, 0, 0);
      if (!(t0 > 0)) { v.pf.since = ''; v.pf.startTxt = '—'; return; }
      var st = new Date(t0); st.setHours(0, 0, 0, 0);
      var days = Math.max(1, Math.round((today.getTime() - st.getTime()) / DAY) + 1);
      var MS = [30, 50, 64, 100, 120, 150, 180, 200, 300, 365, 500, 520, 1000];
      var nx = MS.filter(function (m) { return m > days; })[0] || days + 100, pv = [0].concat(MS).filter(function (m) { return m <= days; }).pop();
      var nd = new Date(st.getTime() + (nx - 1) * DAY);
      v.af.days = days; v.pf.days = days;
      v.pf.since = days === 1 ? '今天剛認識。' : '從 ' + st.getFullYear() + ' 年 ' + (st.getMonth() + 1) + ' 月 ' + st.getDate() + ' 日開始。';
      v.pf.barT = 'scaleX(' + (inst.state.prof ? ((days - pv) / Math.max(1, nx - pv)).toFixed(3) : '0') + ')';
      v.pf.nextTxt = '距離 ' + nx + ' 天紀念日'; v.pf.nextLeft = '還有 ' + (nx - days) + ' 天';
      v.pf.startTxt = (st.getFullYear() === today.getFullYear() ? '' : st.getFullYear() + '年') + (st.getMonth() + 1) + '月' + st.getDate() + '日';   // 不是今年認識的才寫年份
    }
    // 有真的頭像圖的角色（例如大肥魚；內建那批「一個大字」的 SVG 和 /uploads 的不算）：聊天室原本畫「底色＋一個字」的地方改放真的頭像
    // Uploaded portraits are owned by the visible element, just like chat
    // previews. Never fetch a whole directory or keep a second blob cache.
    function publicPortrait(raw) {
      const src=W.portraitSource?.(raw) ?? (typeof raw==='string' ? raw.trim() : '');
      if (!/^(https?:|data:image\/|blob:|\.?\/(?!uploads\/))/.test(src)) return '';
      try { return new URL(src,window.top.location.href).href; } catch { return ''; }
    }
    function faceOf(ch) {
      const local = W.portraitFill?.(ch?.avatar);
      if (local) return local;
      const src = publicPortrait(ch?.avatar);
      if (!src || /\.svg(?:[?#]|$)/i.test(src)) return '';
      return 'url("' + src.replace(/["\\\n\r]/g, '') + '") center / cover no-repeat';
    }
    // The shortcut editor is optional and loads after the first chat.
    // Format the same display values before it arrives. Keep the original
    // character, conversation, prompts and cloned room data untouched.
    inst.__quickHeader = function (v, ready) {
      if (!v?.npc) return;
      const who=inst.state.who, ch=charOf[who], id=ch?.id;
      if (!id) return;
      try {
        if (!W.isCurrentProfile()) return;
        let Q=window.YWQuick;
        if (!Q) {
          // Only borrow the local formatter from our own mounted shell.
          // Never consult another account, an old frame or a foreign host.
          const home=window.top, me=window.YWIdn, shell=home.YWIdn;
          if (!me || !shell || me.scope!==shell.scope || me.account!==shell.account ||
              !me.isCurrent() || !shell.isCurrent()) return;
          Q=home.YWQuick;
        }
        if (!Q) return;
        const c=Q.char(id,true);
        if (!c) return;
        const o=inst.CH?.[who]?.sigs?.[0] || '', conv=convOf[who]?.id || '';
        const s=Q.sigOf(id,o,{conv},c), name=Q.nameOf(id,ch.name,c);
        const st=Q.statusOf(id,undefined,c), line=String(v.npc.line || ''), n={...v.npc};
        const customName=!!(c.rk || c.nick) && typeof name==='string';
        if (customName) n.name=name;
        if (typeof c.emoji==='string' && c.emoji) n.name+=' '+c.emoji;
        const cut=line.indexOf(' · '), pres=cut>=0 ? line.slice(0,cut) : '';
        // Typing and listening indicators own the line until they end.
        if (pres || line===o) {
          const t=s.show && typeof s.t==='string' ? (s.deco ? s.deco+' ' : '')+s.t.replace(/\s*\n+\s*/g,' ') : '';
          n.line=(st ? (st.e ? st.e+' ' : '')+st.t : pres) || t || '寫一句簽名';
          if (t && n.line!==t) n.line+=' · '+t;
        }
        if (n.sig!==undefined) n.sig=s.show && typeof s.t==='string' ? (s.deco ? s.deco+' ' : '')+s.t : '';
        v.npc=n;
        if (ready) v.lkAria='快捷面板';
        if (customName && /^傳訊息給 .+…$/.test(v.ph || '')) v.ph='傳訊息給 '+name+'…';
        if (customName && /@/.test(v.ph || '') && document.documentElement.getAttribute('data-chat-style')==='night')
          v.ph=v.ph.replace(/@[\s\S]*$/,()=> '@'+name);
      } catch { /* Keep the room usable without optional display metadata. */ }
    };
    var faceRV = inst.renderVals;
    let affPanel=null;
    inst.renderVals = function () {
      var v = faceRV.apply(this, arguments);
      if (inst.state.view === 'chat') checkRoomSkin?.(inst.state.who);
      const call = inst.state.call;
      if (call && v?.cn) {
        const fill = W.portraitFill?.(charOf[call.who]?.avatar);
        if (fill) v.cn.pic = fill;
      }
      const panel=inst.state.side ? inst.state.who : null;
      if (affPanel!==panel) {
        affPanel=panel;
        if (panel) queueMicrotask(()=>refreshAff(panel));
      }
      try {
        var look = null;
        // In a private thread, draft keystrokes should not rebuild the
        // avatar table for the entire (hidden) classic inbox.
        const s = inst.state;
        const faces = v?.rows?.length || v?.stories?.length || v?.newOpts?.length
          ? Object.keys(charOf)
          : new Set([s.who, s.call?.who, (s.rpv || inst._rpLast)?.who, (s.tfv || inst._tfLast)?.who]);
        faces.forEach(function (k) {
          if (!k || !charOf[k]) return;
          var f = faceOf(charOf[k]), C = inst.CH[k];
          if (!f || !C || !Array.isArray(C.av)) return;
          look = look || {};
          C.av.forEach(function (c) { look[C.mark + '|' + c] = f; });
          if (typeof C.bg === 'string') look[C.mark + '|' + C.bg] = f;
        });
        if (look && v) {
          var fix = function (o) { var f = o && typeof o.bg === 'string' && look[o.mark + '|' + o.bg]; if (f) { o.bg = f; o.mark = ''; } };
          fix(v.npc); fix(v.cn);
          [v.rpk, v.tfk, v.payk].forEach(function (o) { var f = o && typeof o.c === 'string' && look[o.mark + '|' + o.c]; if (f) { o.c = f; o.mark = ''; } });
          [v.rows, v.stories, v.newOpts].forEach(function (L) { if (Array.isArray(L)) L.forEach(fix); });
        }
      } catch (e) { /* 維持原本的字 */ }
      if (!inst.__quick && inst.state.view==='chat') inst.__quickHeader(v,false);
      try { realDays(v); } catch (e) { /* 維持原本的天數 */ }
      return v;
    };
    function openPending() {
      var id = null;
      try { id = sessionStorage.getItem('wos.openConv'); sessionStorage.removeItem('wos.openConv'); } catch (e) { id = null; }
      if (id) inst.__openConv(id);
      // 主畫面的「好感度等級」小組件：網址帶 #aff=<聊天 id>，打開那段聊天，再打開「心情與好感」
      var m = /[#&]aff=([\w-]+)/.exec(location.hash || '');
      if (m) {
        try { history.replaceState(null, '', location.pathname + location.search); } catch (e) { /* 留著也只會再開一次 */ }
        if (inst.__openConv(m[1])) inst.setState({ side: true, hint: false, calSel: null, prof: false });
      }
    }

    // ---------- 一起聽：聊天裡的聽歌條＝真的在放的那首（外殼播放器的狀態），不再拿設計稿的示意歌、假進度假裝在播 ----------
    // 誰在一起聽存在 localStorage「warmth.listen」，音樂頁（os/Music.dc.html，os/adapters.js 的「音樂 · 一起聽的對象」）讀同一筆，
    // 兩個畫面都開著時用 storage 事件同步。離開音樂頁後歌由外殼接著播（host.music）：在放就顯示那首、播放鍵直接暫停／繼續；
    // 沒在放歌就寫「還沒選歌」，播放鍵＝打開音樂挑一首。
    var HM = W.host && W.host.music, npSig = '';
    function npSet(force) {
      if (!inst.SONGS) return;
      var st = HM ? HM.state : null, so = st && st.song && st.song.name ? st.song : null;
      var at = st ? Number(st.at) || 0 : 0, playing = !!(so && st.playing);
      inst.SONGS.np = so ? { t: so.name, a: so.artist || '網易雲音樂', c: ['#2A3266', '#8C6FD8'] } : { t: '還沒選歌', a: '按播放鍵去音樂挑一首', c: ['#3A3F5C', '#8C8FB0'] };
      if (inst.SDUR) inst.SDUR.np = so && st.duration > 1 ? st.duration : so ? 240 : 1;
      var sig = (so ? so.name + '|' + so.artist : '') + '|' + playing, s = inst.state;
      var exp = s.tplay ? (Date.now() - (s.tT0 || Date.now())) / 1000 : (s.tPos || 0);
      if (!force && sig === npSig && Math.abs(exp - at) < 3) return;
      npSig = sig;
      if (s.together) inst.setState({ tsong: 'np', tplay: playing, tT0: Date.now() - at * 1000, tPos: at, tnow: Date.now() });
    }
    function listenSync() {
      var v = null;
      try { v = JSON.parse(localStorage.getItem('warmth.listen') || 'null'); } catch (e) { v = null; }
      if (v && v.who && inst.CH[v.who] && Date.now() - (v.at || 0) < 45 * 60000) {
        if (inst.state.together !== v.who) inst.setState({ together: v.who, tsong: 'np' });
        npSet(true);
      } else if (!v && inst.state.together) inst.setState({ together: null });
    }
    npSet(true);
    var origInvite = inst.invite;
    // 一起聽的邀請：
    //   ① 沒在放歌 → 不送「還沒選歌」的邀請，先引導去音樂挑一首網易雲能播的歌（sessionStorage「warmth.listen.ask」記住要邀誰），
    //      在音樂頁按「回聊天室邀請」才回來真的送出（「warmth.listen.go」），好感紀錄寫的就是那首歌的真名字。
    //   ② TA 答應的那句：不用設計稿（沈硯）的固定台詞。有設定 AI 就照 TA 的人設產生一句短回覆；沒有 AI／太久沒回就用不帶名字的通用句。
    var YES = ['好啊，我也戴上耳機了。', '好，一起聽。', '嗯，我在聽了。', '好，我這邊也按下播放了。'];
    // One read for a burst of banner, translation and listening checks. Cache
    // only the boolean, never a key or an authorization to perform an action.
    let availability, probing, freshUntil = 0;
    function invalidateAI() {
      freshUntil = 0;
      const old = probing;
      probing = null;
      old?.controller.abort();
    }
    window.addEventListener('storage', e => {
      if (!e.key || e.key === 'warmth.ai.rev') invalidateAI();
    });
    window.addEventListener('pagehide', invalidateAI);
    window.addEventListener('wos:discard', invalidateAI);
    function hasAI() {
      if (!W.isCurrentProfile()) return Promise.resolve(null);
      if (probing) return probing.promise;
      if (performance.now() < freshUntil) return Promise.resolve(availability);
      const item = probing = { controller:new AbortController() };
      item.promise = W.api('/api/providers?view=availability', {signal:item.controller.signal}).then(data => {
        if (item !== probing || !W.isCurrentProfile()) return null;
        // An open legacy shell can still return the old provider response.
        const configured = typeof data?.configured === 'boolean' ? data.configured :
          data?.active?.provider ? data.active.provider !== 'mock' : null;
        if (configured !== null) {
          availability = configured;
          freshUntil = performance.now() + 30000;
        }
        return configured;
      }, () => null).finally(() => { if (probing === item) probing = null; });
      return item.promise;
    }
    inst.__aiConfigured = hasAI;
    function persona(ch) {
      var d = (ch && ch.data) || {}, o = {};
      ['personality', 'persona', 'speech', 'speechStyle', 'tone', 'occupation', 'tagline', 'signature', 'description', 'background'].forEach(function (f) { if (d[f]) o[f] = typeof d[f] === 'string' ? d[f].slice(0, 300) : d[f]; });
      if (ch && ch.description) o.description = String(ch.description).slice(0, 300);
      return JSON.stringify(o).slice(0, 1500);
    }
    function yesLine(k, so) {
      var fall = YES[Math.floor(Math.random() * YES.length)], ch = charOf[k];
      if (!ch) return Promise.resolve(fall);
      var late = new Promise(function (res) { setTimeout(function () { res(''); }, 6000); });
      var job = hasAI().then(function (ok) {
        if (!ok) return '';
        return W.api('/api/ai/design', { body: {
          system: '你在扮演聊天 App 裡的角色「' + String(ch.name).slice(0, 40) + '」。照角色設定的性格與說話方式，用繁體中文回一句很短的話（30 字內），表示答應和對方一起聽歌。只輸出那句話本身，不要引號、不要旁白、不要動作描寫，不要寫親密或露骨的內容。',
          prompt: '角色設定：' + persona(ch) + '\n對方邀請你一起聽〈' + String(so.name).slice(0, 60) + '〉' + (so.artist ? '（' + String(so.artist).slice(0, 40) + '）' : '') + '。回一句答應的話。',
          maxTokens: 120 } }).then(function (r) {
          var t = String((r && r.text) || '').trim().split('\n')[0].replace(/^["「『“]+|["」』”]+$/g, '').trim();
          return t && t.length <= 60 ? t : '';
        }, function () { return ''; });
      });
      return Promise.race([job, late]).then(function (t) { return t || fall; });
    }
    function askSong(k) {
      var C = inst.CH[k] || {}, conv = convOf[k], nm = C.name || 'TA';
      var old = document.getElementById('wos-lsask'); if (old) old.remove();
      var box = document.createElement('div');
      box.id = 'wos-lsask'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', '先選一首歌');
      box.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;align-items:flex-end;justify-content:center;background:rgba(3,5,16,.55)';
      box.innerHTML = '<div style="width:100%;max-width:420px;margin:0 10px 18px;padding:20px 18px 16px;border-radius:24px;background:#151A3C;color:#EEF2FF;box-shadow:0 20px 50px -20px rgba(0,0,0,.8),inset 0 0 0 1px rgba(200,215,255,.14);font-size:14px;line-height:22px">' +
        '<b style="display:block;font-size:16px;margin-bottom:6px">先選一首歌</b>' +
        '<span style="display:block;color:#AEBCDC">現在沒有在放歌。去音樂搜一首網易雲能播的歌（或從你的歌單挑一首）按下播放，再按「回聊天室邀請」，就會把那首歌送給 ' + String(nm).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }) + '。</span>' +
        '<div style="display:flex;gap:8px;margin-top:14px"><button type="button" data-a="no" style="flex:1;height:44px;border-radius:22px;background:rgba(255,255,255,.08);color:#EEF2FF;font-weight:700">取消</button>' +
        '<button type="button" data-a="go" style="flex:2;height:44px;border-radius:22px;background:linear-gradient(110deg,#8FB8FF,#B49CFF 55%,#FF9FCF);color:#0B0A24;font-weight:800">去音樂挑歌</button></div></div>';
      box.addEventListener('click', function (e) {
        var a = e.target && e.target.closest ? e.target.closest('[data-a]') : null;
        if (e.target === box || (a && a.getAttribute('data-a') === 'no')) { box.remove(); return; }
        if (a && a.getAttribute('data-a') === 'go') {
          try { sessionStorage.setItem('warmth.listen.ask', JSON.stringify({ who: k, name: nm, conv: conv ? conv.id : '', at: Date.now() })); } catch (er) { /* 略過 */ }
          box.remove(); W.go('Music.dc.html');
        }
      });
      document.body.appendChild(box);
      var b = box.querySelector('[data-a="go"]'); if (b) b.focus();
    }
    if (typeof origInvite === 'function') inst.invite = function (who) {
      var k = who || inst.state.who, P = inst.PICK, keep = P && P[k], self = this, args = arguments;
      if (inst.state.together === k) return origInvite.apply(inst, args);
      var st = HM ? HM.state : null, so = st && st.song && st.song.name ? st.song : null;
      if (!so) { inst.setState({ sheet: '', prof: false }); askSong(k); return; }
      var C = inst.CH[k];
      inst.setState({ sheet: '', prof: false });
      if (inst.flash) inst.flash('正在邀請 ' + ((C && C.name) || 'TA') + ' 一起聽〈' + so.name + '〉');
      return yesLine(k, so).then(function (line) {
        var keepYes = C ? C.yes : null;
        if (C) C.yes = line;
        npSet(true);
        if (P) P[k] = ['np', 'np', 'np'];   // 邀請卡片上的歌＝現在真的在放的
        try { return origInvite.apply(self, args); } finally { if (P) P[k] = keep; if (C) C.yes = keepYes; setTimeout(function () { npSet(true); }, 2800); }
      });
    };
    // 從音樂頁挑好歌回來：打開那段聊天後送出邀請
    function listenGo() {
      var g = null;
      try { g = JSON.parse(sessionStorage.getItem('warmth.listen.go') || 'null'); sessionStorage.removeItem('warmth.listen.go'); } catch (e) { g = null; }
      if (!g || !g.who || !inst.CH[g.who] || Date.now() - (g.at || 0) > 10 * 60000) return;
      setTimeout(function () { npSet(true); inst.invite(g.who); }, 900);
    }
    inst.lbToggle = function () {
      var st = HM && HM.state;
      if (st && st.song && HM.control && HM.control('toggle')) return;
      W.go('Music.dc.html');
    };
    if (HM && HM.on) W.bindHost(()=>HM.on(function () { npSet(false); }));
    window.addEventListener('storage', function (e) { if (e.key === 'warmth.listen') listenSync(); });

    // 一起聽的紀錄（外殼的 yw-listen-log.js）要知道聊天室的代號是哪個角色
    function listenMap() { try { var L = window.top.YWListenLog, o = {}; if (!L) return; Object.keys(charOf).forEach(function (k) { if (charOf[k] && charOf[k].id) o[k] = charOf[k].id; }); L.map(o); } catch (e) { /* 略過 */ } }
    // 第一次載入失敗：畫面上留一條說明原因＋「重試」（以前只跳一下 toast，錯過就只能整頁重開）
    function loadErr(e) {
      console.warn('[WOS] chat live data', e);
      var r = W.root(); if (!r) { W.toast('聊天資料載入失敗：' + (e && e.message ? e.message : '')); return; }
      var bar = document.getElementById('yw-loaderr');
      if (!bar) {
        bar = document.createElement('div'); bar.id = 'yw-loaderr'; bar.setAttribute('role', 'alert');
        bar.style.cssText = 'position:absolute;left:12px;right:12px;top:calc(env(safe-area-inset-top,0px) + 64px);z-index:40;display:flex;align-items:center;gap:10px;padding:10px 12px 10px 14px;border-radius:16px;background:rgba(40,30,44,.92);color:#FFE9EE;font-size:13px;line-height:18px;box-shadow:0 10px 30px -12px rgba(0,0,0,.5);transition:opacity .16s';
        r.appendChild(bar);
      }
      var why = !navigator.onLine ? '這台裝置現在沒有網路' : (e && e.message ? e.message : '不明原因');
      bar.innerHTML = '<span style="flex:1;min-width:0">聊天資料載入失敗：' + String(why).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }) + '</span><button type="button" style="flex:none;height:32px;padding:0 14px;border-radius:16px;background:#FFE9EE;color:#3A2430;font-weight:700;font-size:13px">重試</button>';
      bar.querySelector('button').onclick = function () { bar.style.opacity = '.5'; startLoad(); };
    }
    function startLoad() {
      return load().then(function () {
        var bar = document.getElementById('yw-loaderr'); if (bar) bar.remove();
        listenMap(); openPending(); listenSync(); listenGo();
      }).catch(loadErr);
    }
    const initialLoad = startLoad();
    if (W.hold) W.hold(initialLoad);
  });

  // ============================================================
  // 聊天：微信風格（參考 LiquidUI 的單色玻璃）。我的 → 外觀與主題 → 動效與靈動島 可以關
  // ============================================================
  var inboxStyle, startThreadTools, cancelPicture, checkRoomSkin;
  if (LIVE && W.page === 'Main') prepareChatStyle();
  function prepareChatStyle() {
    function enabled(value) {
      try { return (JSON.parse(value || '{}') || {}).wxui !== false; } catch (e) { return true; }
    }
    var on = true;
    try { on = enabled(localStorage.getItem('warmth.fx')); } catch (e) { /* 使用預設風格 */ }
    window.addEventListener('storage', function (e) {
      if (e.key === 'warmth.fx' && enabled(e.newValue) !== on) location.reload();
    });
    if (!on || document.getElementById('wx-css')) return;
    // 解析主畫面時就平行下載。相依腳本保留執行順序，介面本身等樣式就緒才掛上。
    var scripts = ['wx-themes.js', 'wx-liquid.js', 'wx-manage.js'].map(function (src) {
      return loadScript(src, true);
    });
    // 好友資料層先於收件匣掛載。缺少選用的好友模組時，仍可開啟本機角色聊天。
    var friendsReady = Promise.all(['link-api.js', 'friends.js'].map(function (src) {
      return loadScript(src, true);
    }));
    var styles = [['wx-css', 'wx.css'], ['wxl-css', 'wx-liquid.css']];
    function preload(src, type) {
      if (document.head.querySelector('link[rel="preload"][href="'+src+'"]')) return;
      var link = document.createElement('link');
      link.rel = 'preload'; link.as = type; link.fetchPriority = 'low'; link.href = src;
      document.head.appendChild(link);
    }
    // A disabled Home hint must not reappear here. The mount below
    // requests the styles and renderer when the inbox actually needs them.
    if (window.WarmthFluid?.policy?.preload !== false && !navigator.connection?.saveData) {
      preload('wx.js', 'script');
      styles.forEach(function (pair) { preload(pair[1], 'style'); });
    }
    W.adapt('Main', function (inst) {
      // The shell waits up to 1.5s for the enhanced inbox. Don't create a
      // second copy of every row behind that splash. Restore the classic
      // list on a loading error or before the shell's own safety timeout.
      inst.__wxInbox = 'pending';
      function fallback() {
        if (inst.__wxInbox !== 'pending') return;
        inst.__wxInbox = false;
        W.refresh();
      }
      const deadline = setTimeout(fallback, 1100);
      // 沿用原本的樣式優先順序。資源失敗時保留可以操作的基礎介面。
      var css = styles.map(function (pair) {
        return new Promise(function (resolve) {
          var link = document.createElement('link');
          link.id = pair[0]; link.rel = 'stylesheet'; link.href = pair[1];
          link.onload = function () { resolve(true); };
          link.onerror = function () { resolve(false); };
          document.head.appendChild(link);
        });
      });
      var ready = Promise.all([Promise.all(scripts.concat(css)), friendsReady]).then(function ([ok]) {
        // W.adapt attaches the inbox synchronously before the script load event.
        if (ok.every(Boolean)) return loadScript('wx.js');
      });
      inboxStyle = ready.finally(function () {
        clearTimeout(deadline);
        fallback();
      });
      if (W.hold) W.hold(inboxStyle);
    });
  }

  // Only two skins have a JS decorator. Subscribe once so switching
  // skins in the theme picker still installs the chosen effect immediately.
  function loadChatDecoration() {
    const skin = document.documentElement.dataset.chatStyle;
    if (skin === 'tide') loadScript('chat-cover.js');
    if (skin === 'liquid') loadScript('chat-glass.js');
  }
  loadChatDecoration();
  window.WCS?.on?.(loadChatDecoration);

  // 聊天自動捲動（chat-scroll.js）：送出跳到最新、停在最新就跟著回覆、看舊訊息時顯示「↓ N 則新訊息」；示範模式也要
  W.adapt('Main', function () { loadScript('chat-scroll.js'); loadScript('chat-reveal.js'); });
  W.adapt('Main', function (inst) {
    if (!LIVE) {
      loadScript('chat-topics.js');
      loadScript('voice-stream.js');
      if (!window.__ywFavLite)
        loadScript('favorites.js').then(function () { return loadScript('chat-fav-lite.js'); });
      return;
    }
    if (startThreadTools || document.getElementById('xp-css')) return;

    // One retry for an independent static asset. Never replay a chat,
    // model request or payment. A hidden frame cannot start the retry.
    // An offline launch can miss several files together. Share one set
    // of lifecycle listeners; unmount or account change abandons the queue.
    let retries;
    let repairPins;
    function chatPin(file) {
      if (!repairPins) {
        try { repairPins = JSON.parse(document.querySelector('script[data-chat-repair]').textContent); }
        catch { repairPins = {}; } // Earlier offline frame.
      }
      return repairPins?.[file];
    }
    function retryVisible(run) {
      if (!W.isCurrentProfile()) return;
      if (retries) { retries.push(run); return; }
      const pending = retries = [run];
      let active=false, timer=0;
      const online=W.listenHost('online',plan);
      const owner=W.onOwnerChange(stop);
      const visibility=W.onVisibility(show=>{
        active=show;
        if (!show) { clearTimeout(timer); timer=0; }
        else plan();
      });
      function stop() {
        if (pending !== retries) return;
        retries = null;
        clearTimeout(timer);
        online(); owner(); visibility();
      }
      function plan() {
        if (timer || !active || navigator.onLine===false) return;
        timer=setTimeout(()=>{
          timer=0;
          if (!active || navigator.onLine===false) return;
          if (pending !== retries || !W.isCurrentProfile()) return stop();
          const batch = pending.splice(0, 4);
          if (pending.length) plan();
          else stop();
          for (const recoverFile of batch) recoverFile();
        },350);
      }
    }
    function style(href, id) {
      var link = document.createElement('link');
      link.rel = 'stylesheet';
      if (id) link.id = id;
      if (href === 'chat-live.css') link.fetchPriority = 'high';
      if (/^chat-(?:live|plus|pics|menu|taisho)\.css$/.test(href)) {
        link.onerror = () => retryVisible(() => {
          if (!link.isConnected) return;
          const next = link.cloneNode();
          if (repairAsset) next.href = repairAsset(next, href, chatPin(href));
          link.replaceWith(next);
        });
      }
      link.href = href;
      document.head.appendChild(link);
    }
    // A rejected static download stays in loadScript's lookup table.
    // Replace only that exact failure. A tap and a reconnect may race
    // to recover it, and both must join the same subsequent attempt.
    async function recover(src, task, ordered) {
      if (await task) return true;
      if (!W.isCurrentProfile()) return false;
      const failed = document.querySelector('script[data-wos-src="' + src + '"]');
      if (failed?.__p === task) failed.remove();
      return loadScript(src, ordered, false, chatPin(src));
    }
    function tool(src, ordered) {
      const task = loadScript(src, ordered);
      task.then(ok => {
        if (!ok) retryVisible(() => recover(src, task, ordered));
      });
      return task;
    }
    // The opening adapter already requested both. Join its exact promises
    // and give a failed cold start the same single, verified retry.
    tool('chat-scroll.js');
    tool('chat-reveal.js');
    // Only independently mountable extensions can run out of order on
    // recovery. Do not hold the rest of the group for a second download.
    const recoverable = new Set([
      'chat-plus.js', 'chat-menu.js', 'chat-ops.js', 'chat-voice.js',
      'chat-more.js', 'chat-docs.js', 'chat-files.js', 'chat-tidy.js'
    ]);
    function ordered(sources) {
      return Promise.all(sources.map(src => recoverable.has(src) ? tool(src, true) : loadScript(src, true)));
    }

    // Keep the optional room skin (including its clock and observers)
    // out of ordinary chats. The id may arrive after the initial render.
    const specialRooms = /^official_(?:tanjiro|nezuko|zenitsu|inosuke|kanao|genya|giyu|shinobu|rengoku|tengen|muichiro|mitsuri|obanai|sanemi|gyomei|muzan|kokushibo|doma|akaza|daki|gyutaro|kaigaku|nakime)$/;
    let lastSkinId;
    checkRoomSkin = function (who) {
      const id = inst.__live?.charOf?.[who]?.id || who;
      if (!id || id === lastSkinId) return;
      lastSkinId = id;
      if (!specialRooms.test(id)) return;
      checkRoomSkin = null;
      queueMicrotask(() => {
        if (!W.isCurrentProfile()) return;
        style('chat-taisho.css');
        tool('chat-taisho.js');
      });
    };

    // The inbox uses signatures, notes and swipe gestures. Keep them live
    // even when a user never opens a one-to-one conversation.
    style('../yw-quick.css');
    style('quick-chat.css');
    // Role replies can arrive while the user stays in the inbox. Subscribe
    // independently of the thread tools, without holding the first paint.
    loadScript('state-engine.js').then(function (ok) {
      if (ok && W.isCurrentProfile()) window.WarmthState?.watch(W);
    });
    const quickCore = loadScript('../yw-quick-core.js');
    loadScript('chat-real.js').then(() => quickCore)
      .then(() => loadScript('quick-chat.js')).then(() => loadScript('quick-list.js'));

    // Start basic message controls after the first inbox paint, or on
    // intent if sooner. An immediate deep link must not wait for an idle slot.
    let controls, kit, pictures, offVisibility;
    function startControls() {
      if (controls || !W.isCurrentProfile()) return controls;
      offVisibility?.();
      style('chat-plus.css', 'xp-css');
      style('chat-menu.css');
      style('chat-err.css');
      style('chat-ops.css');
      scheduleVideoSweep();
      loadScript('chat-err.js');
      const ready = loadScript('wx-themes.js').then(function () {
        if (window.WXT && window.WXT.guard) window.WXT.guard(W);
      });
      // Both batches download together and execute in insertion order.
      // The photo picker need not wait for stickers, favourites or menus.
      kit = ready.then(() => ordered([
        'voice-stream.js','bond.js','emoji-art.js','emoji.js','chat-plus.js'
      ]));
      controls = Promise.all([
        kit,
        ready.then(() => ordered(['stk-plus.js','char-plus.js','favorites.js','chat-ops.js','chat-menu.js']))
      ]);
      kit.then(() => { if (inst.__xpKit) root?.removeEventListener('click', earlyPhoto); });
      return controls;
    }

    inst.__inboxControls=startControls;

    function scheduleVideoSweep() {
      const key='warmth.chat.vidsweep', owner=W.draftOwner();
      let timer, visible=false, started=false;
      const current=()=>visible && W.isCurrentProfile() && W.draftOwner()===owner;
      function due() {
        try {
          const last=Number(localStorage.getItem(key)), now=Date.now();
          return !last || last>now || now-last>=86400000;
        } catch { return false; }
      }
      if (!due()) return;
      const stop=W.onVisibility(on=>{
        visible=on;
        clearTimeout(timer);
        if (on && !started) timer=setTimeout(sweepVideos,20000);
      });
      async function sweepVideos() {
        if (!current() || started) return;
        started=true;
        try {
          if (!due()) return;
          let cleared = true;
          if (typeof indexedDB.databases !== 'function' ||
              (await indexedDB.databases()).some(d => d.name === 'warmth-chat-video')) {
            if (!current()) return;
            const { sweepChatVideos } = await import('../chat-video-store.mjs');
            cleared = await sweepChatVideos(W, current);
          }
          if (cleared && current()) localStorage.setItem(key,String(Date.now()));
        } catch { /* 未完成不留標記，重開時可再核對 */ }
        finally { stop(); }
      }
    }

    // Keep the inbox free of the photo panel, gesture listeners and
    // media UI. Download in parallel on intent. The picker joins its kit
    // whichever script finishes first, even on a direct conversation link.
    function startPictures() {
      if (pictures || !W.isCurrentProfile()) return;
      startControls();
      style('chat-pics.css');
      tool('pinch-view.js');
      pictures = Promise.all([kit, loadScript('chat-pics.js')]);
    }

    // The composer can be ready before the media panel. Bind the first
    // request to the original recipient, even if the user switches back.
    inst.__openPictures = function (who, src, image) {
      const room = inst.__viewingConv?.(), owner = W.draftOwner();
      if (!room || inst.state.who !== who || !W.isCurrentProfile()) return;
      cancelPicture?.();
      if (inst.__pics) return inst.__pics.open(who, src, image);
      startPictures();
      function cancel() {
        clearTimeout(timer);
        if (cancelPicture === cancel) cancelPicture = null;
      }
      const active = () => cancelPicture === cancel && W.isCurrentProfile() && W.draftOwner() === owner &&
        inst.__viewingConv?.() === room && inst.state.who === who && !document.hidden;
      const timer = setTimeout(() => { if (active()) W.toast('正在開啟照片工具…', 900); }, 300);
      cancelPicture = cancel;
      pictures.then(async () => {
        // A failed script is normally cached by the loader. Retry the
        // missing picker once on an explicit request, never in the inbox.
        if (!active()) return;
        if (!inst.__xpKit) await recover('chat-plus.js', loadScript('chat-plus.js', true), true);
        if (!active() || !inst.__xpKit || window.__pkPics) return;
        await (pictures = recover('chat-pics.js', loadScript('chat-pics.js', true), true));
      }).then(() => {
        if (!active()) return;
        cancel();
        if (!inst.__pics) return W.toast('照片工具未能載入，請重新開啟聊天');
        // Do not try to open the camera after the tap has expired.
        const camera = src === 'camera' && navigator.userActivation?.isActive;
        inst.__pics.open(who, camera ? 'camera' : '', image);
      }).finally(cancel);
    };
    function earlyPhoto(e) {
      const button = e.target.closest?.('.cr-inbar [data-xpq]');
      if (button && !inst.__xpKit) inst.__openPictures(inst.state.who, button.dataset.xpq);
    }
    const root = W.root();
    root?.addEventListener('click', earlyPhoto);

    // No need to install render hooks, media tools and character-specific
    // styles when the user only wants to read the inbox or visit ANGEL.NET.
    let threadStarted = false;
    const onIntent = (e) => {
      if (e.target.closest?.('[data-wx="open"], [data-wx="q-open"]')) startThreadTools();
    };
    startThreadTools = function () {
      if (threadStarted || !W.isCurrentProfile()) return;
      threadStarted = true;
      document.removeEventListener('pointerdown', onIntent, true);
      // Burst delivery state, incoming bubbles and task cards are usable
      // independently of voice, stickers and the photo viewer. async=false
      // would put them on the same queue as those much heavier modules.
      const live = 'chat-live.js';
      loadScript(live, false, true).then(ok=>{
        if (!ok) retryVisible(() => loadScript(live, false, true, chatPin(live)));
      });
      const basic = startControls();
      startPictures();
      tool('chat-travel.js');
      [
        'write-style','chat-live','chat-forms','chat-call','chat-gift',
        'chat-memfile','chat-visit','chat-more','chat-files','voice-skin','chat-tidy',
        'chat-channels','chat-sing'
      ].forEach(name => style(name + '.css'));
      [
        'chat-topics.js','chat-forms.js','chat-call.js','chat-gift.js',
        'chat-visit.js','chat-whisper.js','screen-chat.js'
      ].forEach(src => loadScript(src));
      ordered(['chat-memfile.js', 'chat-clip.js']);

      // Files used to wait for a dozen serial network round trips. Fetch
      // together, preserving script order and the voice → singing dependency.
      basic.then(() => ordered([
        'chat-more.js','chat-files.js','chat-docs.js','chat-tidy.js','chat-channels.js',
        'voice-skin.js','write-style.js','chat-voice.js','vn-entry.js'
      ])).then(() => ordered(['sing-client.js', 'chat-sing.js']));
    };
    if (inst.state.view === 'chat') {
      checkRoomSkin?.(inst.state.who);
      startThreadTools();
    }
    else {
      document.addEventListener('pointerdown', onIntent, { capture: true, passive: true });
      Promise.resolve(inboxStyle).then(function () {
        if (controls) return;
        // A direct #roles / #angel link opens a panel above the inbox.
        // Keep its first paint free of background message tools.
        let visible = false;
        const whenIdle = () => { if (visible && !controls) startControls(); };
        offVisibility = W.onVisibility(function (on) {
          visible = on;
          if (on) requestAnimationFrame(function () {
            if (!visible || controls) return;
            if (window.requestIdleCallback) requestIdleCallback(whenIdle, { timeout: 500 });
            else setTimeout(whenIdle, 0);
          });
        });
      });
    }
  });
});
