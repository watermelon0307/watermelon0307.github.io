'use strict';
// 角色與記憶修正（12/14）：虛構不納入記憶、重複檢查、敏感資訊不進摘要
// 直接執行 index.app.js 裡的判斷函式（不是比對文案），改了邏輯測試就會抓到。
const fs = require('fs');
const path = require('path');
const vm = require('node:vm');

module.exports = function (t) {
  const src = fs.readFileSync(path.join(t.root, 'index.app.js'), 'utf8');
  const fn = (name) => {
    const start = src.indexOf('function ' + name + '(');
    const end = src.indexOf('\n}', start);
    if (start < 0 || end < 0) throw new Error('找不到 ' + name);
    return src.slice(start, end + 2);
  };
  const sensAt = src.indexOf('const ywSens = /');
  const sensLine = src.slice(sensAt, src.indexOf('\n', sensAt));
  const names = ['ywVisitNorm', 'ywVisitLoop', 'ywRepSaid', 'ywRepHit', 'ywRepeatNote', 'ywSensHold', 'ywSensCut', 'ywNoMemWhy'];
  const ctx = { prefs: { sensitive: true } };
  vm.runInNewContext(sensLine.replace('const ywSens', 'var ywSens') + '\n' + names.map(fn).join('\n') +
    '\nfunction ywMP() { return prefs; }\nthis.F = { ' + names.join(', ') + ' };', ctx);
  const F = ctx.F;

  t.section('虛構的對話不納入記憶');
  {
    const conv = (type, settings) => ({ db: { get: () => ({ type, settings: JSON.stringify(settings) }) } });
    t.eq(F.ywNoMemWhy(conv('direct', {}), 'c'), '', '一般私聊照常整理記憶');
    t.eq(F.ywNoMemWhy(conv('direct', { mode: 'chat' }), 'c'), '', '明寫聊天模式也照常');
    t.eq(F.ywNoMemWhy(conv('direct', { mode: 'novel' }), 'c'), 'fiction', '小說模式是虛構');
    t.eq(F.ywNoMemWhy(conv('story', {}), 'c'), 'fiction', '故事對話是虛構');
    t.eq(F.ywNoMemWhy(conv('direct', { mode: 'face' }), 'c'), '', '面對面（約會）不算虛構');
    t.eq(F.ywNoMemWhy(conv('direct', { quiet: true, mode: 'novel' }), 'c'), 'quiet', '靜默模式優先標成 quiet');
    t.eq(F.ywNoMemWhy({ db: { get: () => null } }, 'c'), '', '找不到對話時不擋');
    t.ok(/ywNM && \(A = \{ \.\.\.A, meta: \{ \.\.\.A\.meta \?\? \{\}, noMem: e\.now\(\)\.getTime\(\), \[ywNM\]: true \} \}\)/.test(src), '新訊息照原因標上不納入記憶');
    t.ok(src.includes('if (ywNoMemWhy(I, C)) {'), '虛構與靜默的這一輪不累計整理次數');
    t.ok(src.includes('.filter((ywT) => ywT.name !== "remember" || !ywNoMemWhy(e, t.id))'), '虛構與靜默時不給「記下來」工具');
    t.ok(src.includes('Xn(e.db, A)?.type === "story") return 0;'), '故事對話的整理工作直接略過');
  }

  t.section('私聊回覆的重複檢查');
  {
    const said = (lines) => lines.map((content) => ({ sender: 'c1', kind: 'text', content, meta: {} }));
    const line = '今天的晚霞真的好漂亮，我一直看到天黑才回家';
    const d = said(['早安', line, '嗯嗯', '你吃飯了嗎？記得要吃熱的東西', line + '！']);
    const note = F.ywRepeatNote(d, 'c1');
    t.ok(note.includes('你最近有幾句和之前說過的幾乎一樣') && note.includes('晚霞'), '最近一句和更早的幾乎一樣：提醒換個說法');
    t.eq(F.ywRepeatNote(said(['嗯嗯', '好啦', '嗯嗯', '好啦', '嗯嗯']), 'c1'), '', '短句、口頭禪重複不算');
    t.eq(F.ywRepeatNote(said(['今天下班好累，想早點睡', '你明天要記得帶傘出門喔', '我剛剛看完那部電影，結局好意外']), 'c1'), '', '不同的話不提醒');
    t.eq(F.ywRepeatNote([...d.slice(0, 4), { sender: 'c1', kind: 'text', content: line, meta: { recalled: true } }], 'c1'), '', '收回的訊息不算');
    t.eq(F.ywRepeatNote(d.map((m) => ({ ...m, sender: 'c2' })), 'c1'), '', '只看這位角色自己說的');
    const rs = F.ywRepSaid(d, 'c1');
    t.ok(F.ywRepHit(rs, '欸\n今天的晚霞真的好漂亮，我一直看到天黑才回家呢'), '嚴格模式：新回覆裡有一行幾乎一樣就算重複');
    t.ok(!F.ywRepHit(rs, '明天要不要一起去河堤散步？聽說那邊的櫻花開了'), '嚴格模式：新的話不算');
    t.ok(F.ywVisitLoop(['abcdefgh'], 'abcdefgh') && !F.ywVisitLoop(['abcdefgh', '1', '2', '3', '4'], 'abcdefgh'), '串門的重複判斷照舊只看最近 4 句');
    t.ok(src.includes('ywBadOf(ywR).length < ywBad.length'), '重寫後的版本問題比較少才換上');
    t.eq(require(path.join(t.root, 'yw-mind.js')).pm.checkNote(['repeat']), '和你最近說過的話幾乎一樣', '重寫提示說得出是重複');
  }

  t.section('敏感資訊不進摘要（「敏感資訊需要同意」開著時）');
  {
    const e = {};
    const s = '我們聊了週末要去爬山。對方說最近在吃藥，有點累。後來約好下週見面！';
    t.eq(F.ywSensCut(e, 'c1', s), '我們聊了週末要去爬山。後來約好下週見面！', '提到健康的那句拿掉，其他留著');
    t.eq(F.ywSensCut(e, 'c1', '今天聊了貓和晚餐。'), '今天聊了貓和晚餐。', '沒有敏感內容不動');
    t.ok(F.ywSensHold(e, 'c1', '對方的月薪是多少'), '未完的事提到財務：先不記');
    ctx.prefs.sensitive = false;
    t.eq(F.ywSensCut(e, 'c1', s), s, '關掉這個設定就照原本整理');
    t.ok(!F.ywSensHold(e, 'c1', '對方的月薪是多少'), '關掉時未完的事照記');
    ctx.prefs.sensitive = true;
    t.eq(F.ywSensCut(e, 'c1', null), null, '沒有摘要時不出錯');
    t.ok(src.includes('(p.thread = C ? p.thread : ywSensCut(e, t, p.thread))'), '危機的那一段不刪（安全的延續）');
    t.ok(src.includes('u && (C || !ywSensHold(e, t, u.content)) && Um('), '未完的事照設定處理，危機時照記');
  }

  t.section('忘記一條記憶，出處訊息也不再被想起');
  {
    const run = (rows) => {
      const meta = {}, sql = [], forgot = [], scoped = [], refreshed = [];
      const c2 = { e: null, globalThis: { YWVecMem: { forget: (type,id,owner) => { forgot.push(type + ':' + id); if (owner) scoped.push([id,owner]); } } }, st: (x, d) => { try { return JSON.parse(x); } catch { return d; } }, console };
      vm.runInNewContext(fn('ywMemForgetSrc') + '\nthis.f = ywMemForgetSrc;', c2);
      const e = { now: () => new Date(1000), bus: { publish: (x) => refreshed.push(x.scope) }, db: {
        get: (q, id) => rows[id] ? { conversation_id: 'c1', meta: rows[id] } : null,
        run: (q, m, id) => { sql.push(q); meta[id] = JSON.parse(m); },
      } };
      c2.f(e, ['m1', 'm1', null, 'm2', 'gone'], 'role1');
      return { meta, sql, forgot, scoped, refreshed };
    };
    const r = run({ m1: '{"quote":1}', m2: '{"noMem":5}' });
    t.eq(r.forgot, ['msg:m1', 'msg:m2', 'msg:gone'], '向量記憶裡的出處訊息都刪掉（同一則只刪一次）');
    t.eq(r.scoped, [['gone','role1']], '出處不存在或非角色可見，只清理本角色殘留向量');
    t.ok(r.meta.m1 && r.meta.m1.noMem === 1000 && r.meta.m1.forgot === true && r.meta.m1.quote === 1, '出處訊息標成不納入記憶，原本的資料留著');
    t.ok(!r.meta.m2, '已經不納入記憶的不重寫');
    t.eq(r.refreshed, ['conversation:c1'], '聊天室重新整理一次');
    // 執行真正的刪除流程，核對所有版本的來源及角色範圍，不綁定區域變數的名稱。
    const removed = [], sources = [], purged = [];
    const probe = {
      ywPMForget: (e, owner, texts) => purged.push([owner, ...texts]),
      ywMemForgetSrc: (e, ids) => sources.push([...ids])
    };
    vm.runInNewContext(fn('ywMemHard') + '\nthis.remove = ywMemHard;', probe);
    const db = {
      tx: f => f(),
      all(sql, ...args) {
        t.eq(args, ['new', 'a', 'a'], '目前與歷史版本都限定同一角色');
        t.ok(/source_message_id/.test(sql), '一併讀取出處');
        return [
          {id:'new', content:'新內容', source_message_id:'m1'},
          {id:'old', content:'舊內容', source_message_id:'m2'}
        ];
      },
      run(sql, id, owner) { if (/DELETE FROM memories/.test(sql)) removed.push([id, owner]); }
    };
    t.eq([...probe.remove({db}, 'new', 'a')], ['new','old'], '回傳連帶刪除的記憶編號');
    t.eq(removed, [['new','a'],['old','a']], '刪除版本時核對擁有者');
    t.eq(purged, [['a','新內容','舊內容']], '足跡移除兩種版本的內容');
    t.eq(sources, [['m1','m2']], '永久刪除連帶處理每一版的出處訊息');
    const archive = {};
    vm.runInNewContext(fn('l$') + '\nthis.archive = l$;', archive);
    const archived = [];
    archive.archive({ now: () => new Date(1000), db: { run: (sql,...args) => archived.push([sql,...args]) } }, 'new');
    t.eq(archived, [['UPDATE memories SET retracted_at = ? WHERE id = ?',1000,'new']], '一般封存只更新封存時間');
    t.ok(/query\("hard"\) === "1"\)[^;]*ywMemHard\([^;]+;\s*else l\$\(/.test(src), '只有明確要求永久刪除時才清除出處');
  }

  t.section('人設與世界書');
  {
    t.ok(src.includes('和上面的身分、性格、說話方式衝突時以這裡為準，但最前面的核心規則與安全規則永遠優先'), '完整人設不能蓋過核心與安全規則');
    t.ok(src.includes('的完整人設（和上面的描述衝突時以這裡為準；核心規則與安全規則永遠優先）'), '群聊的完整人設也一樣');
    t.ok(!src.includes('if (!A.crisis && !A.ywVisit && r === "chat") try {'), '世界書不再只限聊天模式');
  }
};
