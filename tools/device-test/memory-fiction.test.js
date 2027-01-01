'use strict';
// 角色與記憶修正（12/14）：虛構不納入記憶、重複檢查、敏感資訊不進摘要
// 直接執行 index.app.js 裡的判斷函式（不是比對文案），改了邏輯測試就會抓到。
const fs = require('fs');
const path = require('path');
const vm = require('node:vm');

module.exports = function (t) {
  const src = ['index.app.js','yw-memory-routes.mjs'].map(file=>fs.readFileSync(path.join(t.root,file),'utf8')).join('\n');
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
    t.ok(src.includes('.filter((ywT) => ywT.name === "search_memory" ? !ywIso : ywT.name !== "remember" || !ywNoMemWhy(e, t.id))'), '虛構與靜默時不給「記下來」工具');
    t.ok(src.includes('conv?.type === "story") return 0;'), '故事對話的整理工作直接略過');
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
    // Exercise the production transaction against SQLite. A stub for every
    // SELECT cannot detect a partial trigger update or a cross-owner join.
    const { DatabaseSync } = require('node:sqlite');
    const raw = new DatabaseSync(':memory:');
    const db = {
      tx(f) {
        raw.exec('BEGIN');
        try { const r = f(); raw.exec('COMMIT'); return r; }
        catch (err) { raw.exec('ROLLBACK'); throw err; }
      },
      run(q, ...args) { raw.prepare(q).run(...args); },
      get(q, ...args) { return raw.prepare(q).get(...args); },
      all(q, ...args) { return raw.prepare(q).all(...args); }
    };
    raw.exec(`CREATE TABLE memories(id TEXT PRIMARY KEY, character_id TEXT, content TEXT, source_message_id TEXT, superseded_by TEXT, retracted_at INTEGER);
      CREATE TABLE messages(id TEXT PRIMARY KEY, conversation_id TEXT, meta TEXT);
      CREATE TABLE conversations(id TEXT PRIMARY KEY, type TEXT, members TEXT);
      INSERT INTO conversations VALUES('c1','direct','["a"]'),('c2','direct','["b"]'),('c3','group','["a","b"]');
      INSERT INTO messages VALUES('m1','c1','{"quote":1}'),('m2','c1','{"noMem":5}'),('other','c2','{}'),('shared','c3','{}');
      INSERT INTO memories VALUES('new','a','新內容','m1',NULL,NULL),('old','a','舊內容','m2','new',1),
        ('dedup','a','新內容','m1','old',1),('missing','a','新內容','gone','new',1),
        ('bad','a','新內容','other','old',1),('both','a','新內容','shared','old',1),
        ('foreign','b','別人的','other','new',1),('peer','b','同一來源','shared',NULL,NULL);
      CREATE TRIGGER hold BEFORE UPDATE OF meta ON messages WHEN OLD.id='shared' BEGIN SELECT RAISE(IGNORE); END;`);
    const start=src.indexOf('CREATE TABLE IF NOT EXISTS memory_inputs (');
    raw.exec(src.slice(start,src.indexOf('`);',start)));
    const purged = [], notifications = [];
    const probe = {
      ywPMForget: (e, owner, texts) => purged.push([owner, ...texts.sort()]),
      YWVecMem: { forget: () => notifications.push('index') }
    };
    const env = { db, now: () => new Date(1000), bus: { publish: () => notifications.push('event') } };
    vm.runInNewContext(['ywMemForgetSrc','ywMemHard','l$'].map(fn).join('\n') + '\nthis.remove=ywMemHard;this.archive=l$;', probe);
    const meta = id => JSON.parse(db.get('SELECT meta FROM messages WHERE id=?', id).meta);
    try {
      let failed = false;
      try { probe.remove(env, 'new', 'a'); } catch { failed = true; }
      t.ok(failed && !meta('m1').noMem && db.get('SELECT count(*) n FROM memories').n === 8, '只要有一則出處標記被略過，所有記憶版本和訊息一起回復');
      t.eq(notifications, [], '回復時不能先清理向量或發出通知');
      raw.exec('DROP TRIGGER hold');
      purged.length = 0;
      const result = probe.remove(env, 'new', 'a');
      t.eq(result.ids.sort(), ['bad','both','dedup','missing','new','old'], '回傳連帶刪除的每個記憶版本，同來源不漏刪');
      t.eq(db.all('SELECT id FROM memories ORDER BY id').map(x => x.id), ['foreign','peer'], '版本和群聊來源不會連帶刪除其他角色的記憶');
      t.eq(purged, [['a','新內容','舊內容']], '足跡處理新舊版本，各處理一次');
      t.eq(meta('m1'), {quote:1,noMem:1000,forgot:true}, '出處訊息標成不納入記憶，原本的資料留著');
      t.eq(meta('m2'), {noMem:5}, '已經不納入記憶的不重寫');
      t.eq(meta('other'), {}, '跨角色來源不修改');
      t.eq(meta('shared'), {noMem:1000,forgot:true}, '同一則群聊來源也不再納入記憶');
      const {byOwner,refresh} = result.cleanup;
      t.eq([...byOwner.get('a').messages].sort(), ['gone','m1','m2','other','shared'], '來源去重，缺失或跨角色只清理本角色殘留向量');
      t.eq([...byOwner.get('b').messages], ['shared'], '同群角色只需清理共用的訊息向量');
      t.eq([...byOwner.get('b').memories], ['peer'], '同來源的其他記憶退出索引');
      t.eq([...refresh].sort(), ['c1','c3'], '提交後每個有更新的聊天室只會刷新一次');
      probe.archive(env,'peer');
      t.eq(db.get("SELECT retracted_at FROM memories WHERE id='peer'").retracted_at,1000,'一般封存更新封存時間');
      t.ok(/const hard=c\.req\.query\("hard"\)==="1";[\s\S]{0,250}if\(hard\)removal=ywMemHard\([^;]+;\s*else l\$\(/.test(src),'只有明確要求永久刪除時才清除出處');
    } finally {
      raw.close();
    }
  }
  t.section('人設與世界書');
  {
    t.ok(src.includes('和上面的身分、性格、說話方式衝突時以這裡為準，但最前面的核心規則與安全規則永遠優先'), '完整人設不能蓋過核心與安全規則');
    t.ok(src.includes('的完整人設（和上面的描述衝突時以這裡為準；核心規則與安全規則永遠優先）'), '群聊的完整人設也一樣');
    t.ok(!src.includes('if (!A.crisis && !A.ywVisit && r === "chat") try {'), '世界書不再只限聊天模式');
  }
};
