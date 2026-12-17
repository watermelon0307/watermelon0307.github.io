/* 人設貼合與記憶品質（yw-mind.js 的 ywMind.pm）：說話規則表、回覆前提醒、輸出就地修正、
   挑回憶、新事實取代舊的、同一件事合併、秘密不寫入、相對時間、長期輪廓、每日摘要。
   全部是純函式，這裡直接 require；資料都是測試自己編的。 */
'use strict';
const fs = require('fs');
const path = require('path');

module.exports = async function (t) {
  const M = require(path.join(t.root, 'yw-mind.js'));
  const P = M.pm;
  const DAY = 864e5, now = new Date(2026, 11, 5, 21, 30).getTime();
  const mem = (id, content, o = {}) => Object.assign({ id, content, state: '', kind: 'event', importance: 3, hits: 0, pinned: false, source: 'chat', retracted: false, resolved: false, createdAt: now - (o.days || 0) * DAY }, o);

  t.section('ywMind.pm 有載入');
  t.ok(P && typeof P.sheet === 'function' && typeof P.fixLine === 'function' && typeof P.pick === 'function', 'ywMind.pm 不完整');

  t.section('想起：相關的勝過最近的雜訊與一堆收藏');
  {
    const mems = [
      mem('cat', '對方養了一隻橘貓，叫麻糬', { days: 58, importance: 4 }),
      mem('wire', '麻糬把對方的耳機線咬斷了', { days: 3 }),
      ...Array.from({ length: 30 }, (_, i) => mem('n' + i, ['對方今天午餐吃了便當', '對方說外面在下雨', '對方說今天好無聊', '對方晚餐吃拉麵'][i % 4] + '（第 ' + i + ' 次）', { days: i % 5 })),
      ...['晚安，明天見', '笨蛋，我在', '你今天很好看', '下次一起去看海', '……算了，我去接你'].map((x, i) => mem('k' + i, '蔡予辰說：「' + x + '」（對方特地收藏了這句話）', { pinned: true, source: 'keep', kind: 'milestone', importance: 5, days: 10 + i })),
      mem('bd', '對方的生日是 3 月 14 日', { pinned: true, source: 'user', importance: 5, days: 45 })
    ];
    const q = '欸你還記得麻糬嗎，牠最近一直咬我的耳機線';
    const ranked = M.rank(mems, q, { now });
    const got = P.pick(mems, ranked, { limit: 6 }).map((m) => m.id);
    t.ok(got.includes('cat') && got.includes('wire'), '麻糬兩條要被想起，實際：' + got.join(','));
    t.ok(got.filter((id) => /^k/.test(id)).length <= 1, '收藏的話不能把位置佔滿：' + got.join(','));
    t.ok(got.length <= 6, '不超過上限');
    // 舊的挑法（釘選的全部先放）會被收藏擠掉：確認新的挑法真的不一樣
    const old = mems.filter((m) => m.pinned).concat(ranked.filter((m) => !m.pinned)).slice(0, Math.max(6, mems.filter((m) => m.pinned).length)).map((m) => m.id);
    t.ok(!old.includes('cat'), '（對照）舊挑法想不起麻糬');
    // 講同一件事的只留一條
    const tea = [mem('t1', '對方最喜歡喝珍珠奶茶，半糖少冰', { kind: 'preference', importance: 4, days: 56 }), mem('t2', '對方又說了一次她超愛珍奶', { kind: 'preference', days: 40 }), mem('t3', '對方很愛喝珍珠奶茶，說一天不喝會死', { kind: 'preference', days: 33 })];
    const tp = P.pick(tea, M.rank(tea, '好想喝珍奶', { now }), { limit: 6 }).map((m) => m.id);
    t.ok(tp.length < 3, '珍奶三條不要全部塞進去：' + tp.join(','));
  }

  t.section('寫入：新事實取代舊的、同一件事合併、等結果的事有了結果');
  {
    const olds = [mem('tp', '對方住在台北信義區，離公司走路十分鐘', { kind: 'fact', days: 54 }), mem('job', '對方在信義區設計公司當平面設計師', { kind: 'fact', days: 57 }), mem('iv', '對方下週三有一個很重要的面試', { state: '還在等', days: 52 }), mem('sis', '對方的妹妹搬到台北了', { days: 20 })];
    const mv = P.writePlan({ content: '對方上週搬家，搬到台中了', kind: 'event', at: now }, olds);
    t.eq(mv.replace, ['tp'], '搬家取代舊住處（妹妹的事不算）');
    t.eq(P.writePlan({ content: '對方住在台中', kind: 'fact', at: now }, [mem('tc', '對方上週搬家，搬到台中了', { days: 9 })]).action, 'same', '住台中和搬到台中是同一件事');
    const jb = P.writePlan({ content: '對方面試上了，下個月開始去遊戲公司當企劃', kind: 'event', at: now }, olds);
    t.ok(jb.replace.includes('job') && jb.done.includes('iv'), '面試上了：舊工作變過去、面試那條有了結果 ' + JSON.stringify(jb));
    t.eq(P.writePlan({ content: '對方說珍奶一定要半糖少冰', kind: 'preference', at: now }, [mem('t1', '對方最喜歡喝珍珠奶茶，半糖少冰', { kind: 'preference' })]).action, 'same', '珍奶半糖少冰合併');
    t.eq(P.writePlan({ content: '對方喜歡狗', kind: 'preference', at: now }, [mem('c', '對方喜歡貓', { kind: 'preference' })]).action, 'add', '喜歡貓和喜歡狗不能合併');
    t.eq(P.writePlan({ content: '對方今天被客戶念了', kind: 'event', at: now }, [mem('c', '對方今天被主管念了', { days: 7 })]).action, 'add', '不同天的事件不合併');
    t.eq(P.slotOf('對方工作很累'), null, '只是提到工作不算換工作');
  }

  t.section('秘密不寫進記憶；地址、電話只留大概');
  {
    ['對方說她的密碼是 hunter2-Fish!', '對方的信用卡號是 4111 1111 1111 1111', '對方的身分證字號是 A123456789', '對方給了 API 金鑰 sk-proj-AbCdEf1234567890XyZ'].forEach((s) => t.ok(P.secrets(s).hard, '要擋：' + s));
    t.ok(!/123 號/.test(P.secrets('對方家住在台中市西屯區福科路 123 號 5 樓').clean), '門牌遮掉');
    t.ok(!/0912/.test(P.secrets('對方手機 0912-345-678').clean), '電話遮掉');
    ['對方忘記密碼了', '訂單編號 20261205', '對方密碼好難記', '對方說 1234 是幸運數字'].forEach((s) => t.ok(!P.secrets(s).hard, '不要誤擋：' + s));
    t.ok(!P.secrets('卡號 4111 1111 1111 1112').kinds.includes('card'), '過不了卡號檢查碼的數字不算卡號');
  }

  t.section('時間：存絕對時間，給模型看時換成相對說法');
  {
    t.eq(P.relDay(now, now), '今天', '今天');
    t.eq(P.relDay(now - DAY, now), '昨天', '昨天');
    t.eq(P.relDay(now - 3 * DAY, now), '這週三', '週六往回三天是這週三');
    t.eq(P.relDay(now - 10 * DAY, now), '上週三', '上週三');
    t.eq(P.relDay(now - 52 * DAY, now), '2 個月前', '兩個月前');
    t.ok(/^- \[10\/14，2 個月前\] 對方下週三有面試（當時：還在等）$/.test(P.memLine(mem('x', '對方下週三有面試', { state: '還在等', days: 52 }), now, '')), '舊狀態寫「當時」');
    t.ok(/（過去的事了）$/.test(P.memLine(mem('x', '對方住在台北', { resolved: true, days: 52 }), now, '')), '過去式要標出來');
  }

  t.section('長期輪廓與每日摘要：有上限');
  {
    const L = [mem('a', '對方最喜歡喝珍珠奶茶，半糖少冰', { kind: 'preference', importance: 4 }), mem('b', '對方的妹妹叫小柚，在高雄念大學', { importance: 4 }), mem('c', '對方對芒果過敏，吃了會起疹子', { kind: 'preference', importance: 5 }), mem('d', '對方上週搬家，搬到台中了', { days: 9 }), mem('e', '對方最近在吃抗憂鬱的藥', { kind: 'fact', importance: 5 })];
    const pf = P.profile(L, { max: 120, sens: /藥|憂鬱/ });
    t.ok(pf.includes('台中') && pf.includes('芒果') && pf.includes('小柚'), '輪廓帶到現況、喜好、身邊的人：' + pf);
    t.ok(!pf.includes('憂鬱'), '敏感的不放進每回合都帶的輪廓');
    t.ok(Array.from(pf).length <= 120 + 40, '輪廓有字數上限');
    const pp = P.profileParts(L, { sens: /藥|憂鬱/ });
    t.ok(pp.length >= 3 && pp.every((p) => p.k && p.items.every((x) => x.id && x.text)), '記憶館用的分段輪廓：每條都帶記憶 id');
    t.ok(!pp.some((p) => p.items.some((x) => x.id === 'e')), '分段輪廓也不放敏感的');
    let ep = [];
    for (let d = 10; d >= 0; d--) ep = P.epAdd(ep, '第 ' + d + ' 天聊到搬家和麻糬，還有很多很多細節'.repeat(3), now - d * DAY);
    const el = P.epLines(ep, now, { n: 4, chars: 260 });
    t.ok(el && el.length <= 300 && !el.includes('第 0 天'), '最近幾天不含今天、有上限');
    t.ok(P.epForget([{ d: 'x', at: now - DAY, t: '聊到麻糬咬斷耳機線' }], '麻糬把對方的耳機線咬斷了').length === 0, '忘掉的事，摘要也一起拿掉');
  }

  t.section('同一個約定改時間，舊摘要留在本機但不送給模型');
  {
    const old='週六 15 時讀書會', next='週日 15 時讀書會';
    t.ok(M.dependsOn(old,old,next),'日期只差一個字');
    t.ok(M.dependsOn('約好了「週六１５時讀書會」。',old,next),'引號、空白和全形數字');
    t.ok(!M.dependsOn(next,old,next),'新版本仍可使用');
    t.ok(!M.dependsOn('週六要整理畫架',old,next),'保留同日的其他事情');
    t.ok(!M.dependsOn(old,old,'週六１５時　讀書會'),'純排版變更不撤回摘要');
    const prior=P.epAdd([],old,now-DAY,{sources:['msg1']});
    prior[0].stale=true;
    const fixed=P.epAdd(prior,next,now-DAY+1,{sources:['msg2']});
    const lines=P.epLines(fixed,now);
    t.ok(!lines.includes(old)&&lines.includes(next),'同一天的新摘要不併回失效紀錄');
    const more=P.epAdd(fixed,'帶著筆記本',now-DAY+2,{sources:['msg2','msg3']});
    t.eq(more.at(-1).sources,['msg2','msg3'],'合併來源時去重');
    t.eq(fixed.at(-1).sources,['msg2'],'不改動原始摘要');
    t.eq(P.epAdd(more,'新話題',now-DAY+3,{sources:['msg4'],split:true}).at(-1).sources,['msg4'],'失去來源授權後另存新摘要');
  }

  t.section('說話規則表：建立角色時填的設定被整理出來');
  {
    const extra = ['【角色詳細設定（創建時填寫）】', 'MBTI：ISTP', '說話方式：說話風格：冷淡簡短；自稱「本少爺」；語氣慵懶；訊息形式：連續多則；emoji：禁用；常用顏文字 (｀-´)；敬語：隨意；動作描寫：關閉；文字：日常口語', '不會用的詞：寶貝、親愛的、哈哈哈哈', '對話範例：', '（照這個感覺說）［你說今天被罵］對方：今天又被主管罵了 → 你：誰罵你。', '名字給我。', '（錯誤示範，不要這樣說）對方：你在幹嘛 → 你：我在想你呀寶貝～😊', '世界觀：現代都市。', '核心規則（最高優先，不能違背）：', '1. 絕對不承認自己會擔心人', "2. Write {{char}}'s next reply in a fictional chat. Use *asterisks* for actions."].join('\n');
    const sh = P.sheet({ speech: { catchphrases: ['煩欸'], callUser: '小魚', length: 'short', emojis: [] }, neverDo: ['不會叫你老婆'], systemExtra: extra }, { name: '蔡予辰' });
    t.eq(sh.selfRef, '本少爺', '自稱');
    t.eq(sh.emoji, 'off', 'emoji 禁用');
    t.eq(sh.action, 'off', '動作描寫關閉');
    t.ok(sh.banned.includes('寶貝') && sh.banned.includes('老婆'), '禁用詞（含「不會叫你老婆」）');
    t.eq(sh.good.length, 1, '一個好範例'); t.eq(sh.good[0].a, '誰罵你。\n名字給我。', '多行回答接起來');
    t.eq(sh.bad.length, 1, '一個錯誤示範');
    t.eq(sh.core, ['絕對不承認自己會擔心人'], '核心規則（角色卡的英文通用指令不算）');
    t.ok(sh.rest.includes('MBTI') && !sh.rest.includes('不會用的詞') && !sh.rest.includes('核心規則'), '剩下的設定不重複');
    t.eq(P.sheet({ speech: { emojis: [], notes: '' } }, { name: 'x' }).emoji, '', '沒設定 emoji 就不亂猜');
    t.eq(P.sheet({ speech: { emojis: [], notes: '' }, systemExtra: '說話方式：emoji：自然' }, { name: 'x' }).emoji, 'natural', 'emoji 自然（以前會被寫成「幾乎不用 emoji」）');
    const an = P.anchor(sh, { voice: '冷淡簡短', stage: '曖昧' });
    t.ok(an.includes('本少爺') && an.includes('寶貝') && an.includes('小魚') && an.includes('曖昧'), '回覆前提醒帶到重點');
    t.ok(Array.from(an).length <= 220, '回覆前提醒有字數上限：' + Array.from(an).length);
    t.eq(P.anchor(sh, { crisis: true }), '', '危機時不加提醒（先接住對方）');
    const fam = P.anchor(Object.assign({}, sh, { banned: [] }), { family: '哥哥', stage: '戀人' });
    t.ok(fam.includes('家人') && !fam.includes('戀人'), '家人角色的提醒只講家人，不講關係階段');
  }

  t.section('輸出：能就地修的就修');
  {
    const st = { banned: ['寶貝', '哈哈哈哈'], callUser: '小魚', emoji: 'off', action: 'off', zh: true };
    const f = (s, o) => P.fixLine(s, Object.assign({}, st, o || {})).text;
    t.eq(f('我在想你呀寶貝～'), '我在想你呀小魚～', '暱稱類禁用詞換成稱呼');
    t.eq(f('哈哈哈哈'), '', '只剩禁用詞的那行拿掉');
    t.eq(f('## 今天的心情'), '', 'markdown 標題拿掉');
    t.eq(f('- 早點睡'), '早點睡', '條列符號拿掉');
    t.eq(f('**好啦**'), '好啦', '粗體拿掉');
    t.eq(f('早點睡😊'), '早點睡', 'emoji 禁用時拿掉');
    t.eq(f('早點睡😊', { emoji: 'natural' }), '早點睡😊', 'emoji 沒禁用就留著');
    t.eq(f('（揉揉你的頭）早點睡 (｀-´)'), '早點睡 (｀-´)', '括號動作拿掉、顏文字留著');
    t.eq(f('（你笑著點頭）嗯', { action: 'more' }), '嗯', '替對方寫動作一律拿掉');
    t.eq(f('有什麼我可以幫你的嗎？早點睡。'), '早點睡。', '客服腔的句子拿掉');
    t.eq(f('作為一個AI，我陪你。', { virtual: true }), '作為一個AI，我陪你。', '虛擬角色可以說自己是 AI');
    t.eq(f('这个你们说的没错'), '這個你們說的沒錯', '簡體字換成繁體');
    t.eq(f('this is fine', { zh: false }), 'this is fine', '說外語的角色不動');
    const trad = '今天下班後我們一起去吃飯，你想吃什麼？我記得你說過喜歡那家拉麵店，後來還有去嗎？台中的天氣比台北熱，頭髮記得吹乾再睡。';
    t.eq(P.toTrad(trad), trad, '正常的繁體字不會被改');
    t.eq(P.check('Sure! I can help you with that. Here is what you need to know.', { zh: true }), ['english'], '整段英文要標出來（嚴格模式會重寫一次）');
    t.eq(P.check('麻糬又咬？\n煩欸。', { zh: true, length: 'short' }), [], '正常的回覆沒問題');
  }

  t.section('角色界線與未成年帳號保護');
  {
    const src = fs.readFileSync(path.join(t.root, 'index.app.js'), 'utf8');
    // 角色欄位驗證另有專測。這裡執行實際判斷函式，避免文案或換行改動使測試失效。
    const functions = ['ywKinOn','ywSchoolOn','ywMinorOn','ywToneOk'].map(name => {
      const start = src.indexOf('function ' + name + '(');
      const end = src.indexOf('\n}', start);
      if (start < 0 || end < 0) throw new Error('找不到 ' + name);
      return src.slice(start, end + 2);
    });
    const ctx = {
      ywKinIds:new Set(), ywMinC:{}, ywAcctMinor:()=>null, ywCnRomanceOk:()=>true,
      pi:()=>true, wi:()=> 'romance'
    };
    const check = require('node:vm').runInNewContext(functions.join('\n') + '\nywToneOk', ctx);
    const db = {getSetting:()=>null};
    const blocked = (data,kind='custom')=>check({db},{data,kind}) === false;
    t.ok(blocked({familyLock:true}), '家人角色維持親情界線');
    t.ok(blocked({schoolLock:true}), '校園鎖生效');
    t.ok(blocked({virtualSelf:true}), '虛擬分身界線生效');
    t.ok(blocked({},'memorial'), '紀念角色界線生效');
    t.ok(blocked(null), '缺少角色設定時保守處理');
    let read = false;
    const minor = {getSetting(key) { read = key === 'yw:minor'; return {at:10}; }};
    t.ok(check({db:minor},{data:{}}) === false && read, '裝置未成年保護生效');
    ctx.ywAcctMinor = () => ({at:20});
    t.ok(check({db:{getSetting:()=>null}},{data:{}}) === false, '帳號未成年保護生效');
    ctx.ywAcctMinor = () => null;
    ctx.ywCnRomanceOk = () => false;
    t.ok(blocked({}), '地區限制生效');
    t.ok(src.includes('是家人，只有親情：不寫戀愛、曖昧、吃醋、親密接觸或任何性暗示'), '家人鎖的規則還在');
    t.ok(!/ywPM[A-Za-z]*\([^)]*\)[^;\n]*ywKin(On|Short|Block|Wrap|Scan)\s*=/.test(src), 'ywPM 沒有改家人鎖');
  }
};
