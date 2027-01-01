/* ANGEL FM 電台（F1：yw-angel-room.js 檔尾的「電台」一段＋index.app.js 的 /api/an/rooms/:id/fm…＋os/angel/an-fm.js）：用 Node 內建的 SQLite 跑真的資料庫。
   - 遷移：具名步驟 an:mig:fm 只建 an_shows；rollbackStep('fm') 只刪 an_shows，房間和別的表一筆不少；整個回滾也清得掉
   - 節目：每一段都有 gen 和 basis；歌只能是候選清單裡的（編號不對、提到清單外的《歌名》那段不收）；沒有模型／假模型一段都不寫
   - 軟刪除後可以復原；上限（每天、兩集間隔、歌單、同時一個）照實說；暫停、關掉模型、安靜時段、主持人睡覺或被靜音都不呼叫模型
   - 原始碼：路由、計費參數、畫面登記「電台」子頁、退出即停、朗讀帶 prev、沒有他／她 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

module.exports = async function (t) {
  const roomRoutes = require('./angel-routes')(t.root, 'room');
  let Sqlite = null;
  try { Sqlite = require('node:sqlite'); } catch (e) { Sqlite = null; }
  if (!Sqlite || !Sqlite.DatabaseSync) { t.section('ANGEL FM（這版 Node 沒有 node:sqlite，略過）'); t.ok(true, '略過'); return; }
  const angelSrc = fs.readFileSync(path.join(t.root, 'yw-angel.js'), 'utf8');
  const roomSrc = fs.readFileSync(path.join(t.root, 'yw-angel-room.js'), 'utf8');
  const A = require(path.join(t.root, 'yw-angel.js'));
  const R = require(path.join(t.root, 'yw-angel-room.js'));

  function isolated(withRoom = true) {
    const ctx = vm.createContext({ console, setTimeout, clearTimeout, AbortController, Promise });
    vm.runInContext(angelSrc, ctx, { filename: 'yw-angel.js' });
    if (withRoom) vm.runInContext(roomSrc, ctx, { filename: 'yw-angel-room.js' });
    return { A: ctx.YWAngel, R: ctx.YWAngelRoom };
  }
  function wrap(raw) {
    return {
      raw,
      all: (s, ...a) => raw.prepare(s).all(...a),
      get: (s, ...a) => raw.prepare(s).get(...a),
      run: (s, ...a) => { raw.prepare(s).run(...a); },
      tx: (f) => f(),
      getSetting(k, d) { const r = raw.prepare('SELECT value FROM settings WHERE key = ?').get(k); return r ? JSON.parse(r.value) : d; },
      setSetting(k, v) { raw.prepare('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, JSON.stringify(v)); }
    };
  }
  function mkRaw() {
    const raw = new Sqlite.DatabaseSync(':memory:');
    raw.exec('CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);');
    return raw;
  }
  const tables = (db) => db.all("SELECT name FROM sqlite_master WHERE type = 'table' AND name LIKE 'an_%' ORDER BY name").map((r) => r.name);
  const cnt = (db, sql, ...a) => Number(db.get(sql, ...a).n);

  t.section('遷移：具名步驟 an:mig:fm 只建 an_shows；只回滾這一步時房間和其他表都不動');
  {
    const { A: X, R: Y } = isolated();
    const db = wrap(mkRaw());
    X.migrate(db);
    t.ok(tables(db).includes('an_shows') && db.getSetting('an:mig:fm', null), 'an_shows 建好、記下 an:mig:fm');
    t.ok(X.TABLES.includes('an_shows'), 'an_shows 列在 YWAngel.TABLES（沒載入電台時回滾、匯出也找得到）');
    t.eq(X.migrations(db).map((m) => m.name), ['base', 'clubs', 'events', 'books', 'attendance', 'world', 'comment_counts', 'rooms', 'fm'], '步驟順序含出席、世界事件、留言統計、房間和電台');
    t.eq(Y.FM_STEP.tables, ['an_shows'], '這一步只有一張表');
    db.run("INSERT INTO an_rooms(id, kind, host, title, created_at) VALUES('rm1','radio','me','留著',1)");
    db.run("INSERT INTO an_posts(id, author, kind, text, gen, basis, vis, created_at) VALUES('p1','me','post','我的貼文','user','{}','public',1)");
    db.run("INSERT INTO an_shows(id, room, host, title, created_at) VALUES('sh1','rm1','c_a','第一集',1)");
    db.setSetting('an:cfg', { freq: 'high' });
    const ex = X.exportAll(db);
    t.ok(Array.isArray(ex.an_shows) && ex.an_shows.length === 1 && ex.migrations.includes('fm'), '回滾前先匯出：exportAll 帶 an_shows 和步驟紀錄');
    const r = X.rollbackStep(db, 'fm');
    t.eq(r.dropped, ['an_shows'], 'rollbackStep(fm) 只 DROP an_shows');
    t.ok(!tables(db).includes('an_shows') && tables(db).includes('an_rooms') && tables(db).includes('an_room_msgs'), '房間的兩張表還在');
    t.eq([cnt(db, 'SELECT COUNT(*) n FROM an_rooms'), cnt(db, 'SELECT COUNT(*) n FROM an_posts')], [1, 1], '房間、貼文一筆不少');
    t.eq(db.getSetting('an:mig:fm', null), null, 'an:mig:fm 刪了');
    t.ok(db.getSetting('an:mig:rooms', null) && db.getSetting('an:cfg', {}).freq === 'high', '其他步驟紀錄和設定都還在');
    X.migrate(wrap(db.raw));
    t.ok(tables(db).includes('an_shows'), '程式還在的話，下次用到會重新建立（空的）');
    X.rollback(db);
    t.eq(tables(db), [], '整個回滾：an_* 都刪了（含 an_shows）');
    const { A: Z } = isolated(false), db2 = wrap(mkRaw());
    isolated().A.migrate(db2); Z.rollback(db2);
    t.ok(!tables(db2).includes('an_shows'), '沒載入電台的程式回滾，也會刪掉 an_shows（TABLES 裡有）');
  }

  // ---------- 電台 ----------
  let T = new Date(2026, 11, 17, 21, 0, 0).getTime(), day = 17;
  function mkFm(o = {}) {
    T = new Date(2026, 11, day++, 21, 0, 0).getTime();
    let n = 0;
    const db = wrap(mkRaw()), calls = [], asked = [];
    A.migrate(db);
    const acc = (id, name, mine, ai, kind) => db.run('INSERT INTO an_accounts(id, kind, name, handle, ai, mine, created_at, updated_at) VALUES(?,?,?,?,?,?,1,1)', id, kind || 'char', name, id.replace(/\W/g, ''), ai, mine);
    acc('me', '小雨', 0, 0, 'me'); acc('c_a', '江嶼', 1, 1); acc('npc:lin', '林叔', 0, 1, 'npc');
    db.run("UPDATE an_accounts SET bio = '攝影師｜安靜', tag = '你的角色' WHERE id = 'c_a'");
    const L = {
      reply: o.reply || (() => '{}'),
      llm: o.llm === undefined ? { name: 'test', model: 'm1', stream: async (a) => { calls.push(a); if (L.during) await L.during(a); return typeof L.reply === 'function' ? L.reply(a) : L.reply; } } : o.llm,
      songs: [{ title: '晴天', artist: '周杰倫', from: 'listen' }, { title: '夜曲', artist: '', from: 'phone' }]
    };
    const D = {
      db, now: () => T, id: (p) => p + (++n).toString(36).padStart(4, '0'), crisis: (s) => (/不想活/.test(s) ? 'self' : ''),
      llmFor: (id) => { asked.push(id); return L.llm ? { llm: L.llm, route: { mode: 'own', provider: 'P', model: 'm1', bound: false } } : { llm: null, route: null, why: L.why || 'no-model' }; },
      songsFor: (id) => (id === 'c_a' ? L.songs : []),
      schedule: async (id) => (id === 'c_a' ? '在暗房沖洗底片（工作室）' : null),
      awake: (a) => !(a && a.sleep === 'always'),
      bad: (s) => /不雅/.test(s), userText: (s) => String(s).replace(/https?:\/\/\S+/g, '（連結）'), me: () => ({ name: '小雨', call: '小雨' })
    };
    // 這組資料明確授權行程和音樂來源。關閉、撤回及手機鎖另有跨層測試。
    D.allowed=()=>true;
    A.setCfg(db,{soul:true,library:true});
    const st = R.create(D, { kind: 'radio', title: '深夜暗房電台', host: 'c_a', topic: '底片和老歌' });
    return { D, db, calls, asked, L, id: st.id };
  }
  const show = (title, ...segs) => JSON.stringify({ title, segs: segs.map(([text, song]) => ({ text, song: song || 0 })) });
  const shows = (db, id) => db.all('SELECT * FROM an_shows WHERE room = ?', id);
  const later = () => { T += R.FM.gap + 1000; };
  t.section('原創配樂特輯 · 預覽、一次確認與個人電台範圍');
  {
    const prepare=()=>{
      const self=mkFm();
      self.D.current=()=>true;
      self.D.voice=()=>({name:'江嶼',tone:'惜字如金',stamp:'PRIVATE_SOURCE'});
      self.D.canGenerate=()=>true;
      self.L.reply=JSON.stringify({title:'閘口外的晨光',lines:['快門停在水面的倒影，風從石階走過。','月光在小路盡頭畫了一個圈。','把畫面留給下一張底片。']});
      return self;
    };
    const job={v:1,op:'preview',format:'walk',topic:'看一座橋',tracks:['pool','orbit']};
    const send=(m,args)=>R.fmSpecial(m.D,m.id,args);
    const approve=(m,r)=>send(m,{v:1,op:'make',token:r.token});
    const m=prepare(),{D,db,id,calls}=m;
    let sources=0;
    D.me=D.schedule=D.songsFor=D.allowed=()=>{sources++;return null;};
    const st=await send(m);
    t.ok(Object.keys(st.scores).length===9&&st.host==='江嶼'&&!st.why,'只向本人開放可用角色、九首原創曲和特輯格式');
    for(const data of [{format:'unknown'},{tracks:[]},{tracks:['pool','pool']},{tracks:['orbit','signal','garden','sunrise']},
      {tracks:['__proto__']},{tracks:['https://example.invalid']},{topic:'風'.repeat(61)},{topic:'不雅'},
      {topic:'聯繫 mail@example.invalid'},{topic:'電話０９１２３４５６７８'},{topic:'\u202e口信'},{topic:'https://example.invalid'},{actor:'me'},{tools:[]}])
      t.ok((await send(m,{...job,...data})).status===400,'拒絕額外欄位、無效選曲或主題');
    t.ok((await send(m,{...job,topic:'不想活'})).crisis,'有安全疑慮先回傳協助資訊，不請角色作節目');
    const review=await send(m,job),parallel=await send(m,job);
    t.ok(review.token&&review.preview?.host?.name==='江嶼'&&review.preview.topic===job.topic&&
      review.preview.model.model==='m1'&&calls.length===0&&shows(db,id).length===0,'確認前只有內容與模型摘要，不生成、不扣次數');
    t.ok(review.preview.host.tone==='惜字如金'&&!JSON.stringify(review).includes('PRIVATE_SOURCE'),'可以核對語氣，不附上本機比對的設定字串');
    t.ok((await send(m,{op:'make',v:1,token:review.token,topic:'替換'})).status===400,'確認時不可夾帶其他主題');
    const r=await approve(m,review);
    t.ok(r.show?.gen==='ai'&&r.show.host.id==='c_a'&&r.show.kind==='special'&&r.day.used===1,'使用角色身分製作一集，計入共同上限');
    t.eq(r.show?.segs?.map(s=>s.song?.score||''),['pool','orbit',''],'照核對曲序配樂，最後一句收尾不換曲');
    t.ok(calls.length===1&&sources===0&&/攝影師/.test(calls[0].system)&&/潮池倒影/.test(calls[0].system)&&
      /惜字如金/.test(calls[0].system)&&!/PRIVATE_SOURCE|小雨|暗房|底片和老歌|晴天|夜曲/.test(calls[0].system)&&calls[0].ywK===A.BILL_K,'只附上公開角色介紹、題材與選曲，沿用計費，不讀私人來源');
    t.ok(review.preview.cues.length===2&&review.preview.cues.every(cue=>calls[0].system.includes(cue)),'先核對這兩首的編曲提示，沒有傳送未選曲目');
    const raw=shows(db,id)[0];
    t.ok(raw&&JSON.parse(raw.segs).every(g=>g.caption&&!g.text&&!g.song),'舊版無法把特輯當成朗讀或外部點歌請求');
    t.eq(R.fmEpisode(D,id,raw.id).segs,r.show.segs,'重讀同一份字幕和曲序');
    later();
    t.ok((await approve(m,review)).status===409&&(await approve(m,parallel)).status===409&&calls.length===1,'超過冷卻時間，舊預覽與已確認頁面仍不會再消耗模型');
    const stale=await send(m,job);
    db.run("UPDATE an_accounts SET style='新說話方式' WHERE id='c_a'");
    t.ok((await approve(m,stale)).status===409&&calls.length===1,'核對後改語氣要重看摘要');
    const other=prepare();
    const discarded=await send(other,job);
    other.D.current=()=>false;
    t.ok((await approve(other,discarded)).status===409&&!other.calls.length,'切換身分不能使用之前的預覽');
    for(const change of ['pause','profile','close','cap','block','provider','tone','activity','sync','depart']){
      const a=prepare(),ticket=await send(a,job);
      a.L.during=()=>{
        if(change==='pause')A.setCfg(a.db,{ai:false});
        if(change==='profile')a.db.run("UPDATE an_accounts SET bio='角色資料更動' WHERE id='c_a'");
        if(change==='close')a.db.run("UPDATE an_rooms SET state='closed'");
        if(change==='cap')a.db.setSetting('an:fm.cfg',{dayCap:0});
        if(change==='block')a.db.run("UPDATE an_accounts SET active=0 WHERE id='c_a'");
        if(change==='tone')a.D.voice=()=>({name:'江嶼',tone:'換語氣'});
        if(change==='depart')a.D.voice=()=>null;
        if(change==='activity')a.D.canGenerate=()=>false;
        if(change==='sync')a.db.setSetting('an:castDirty',true);
        if(change==='provider')a.D.llmFor=()=>({llm:a.L.llm,route:{mode:'own',provider:'new',model:'m1'}});
      };
      const result=await approve(a,ticket);
      t.ok(!result.made&&a.calls.length===1&&shows(a.db,a.id).length===0,'寫作中條件改變，結果不得入庫 '+change);
    }
    for(const [format,tracks,lines] of [
      ['workshop',['garden'],['一筆畫出窗外的樹影。','把葉子的白留給陽光。']],
      ['image',['signal','paper','orbit'],['潮水從岩縫吹起。','橋上飛過一道紙影。','遠處浮著一顆碎星。','河流最後停在了紙上。']]]){
      const self=prepare(),p=await send(self,{...job,format,tracks,topic:''});
      self.L.reply=JSON.stringify({title:'紙上行舟',lines});
      const done=await approve(self,p);
      t.eq(done.show?.segs?.map(g=>g.song?.score||''),[...tracks,''],'換一種編排，曲序與收尾仍然一一對應 '+format);
    }
    const temp=prepare(),once=await send(temp,job),now=Date.now();
    const saveNow=Date.now;
    try{
      Date.now=()=>now+600001;
      t.ok((await approve(temp,once)).status===409&&!temp.calls.length,'確認逾時要重新核對，沒有自動重試');
    }finally{Date.now=saveNow;}
    const block=prepare(),ticket=await send(block,job);
    block.D.canGenerate=()=>false;
    t.ok((await approve(block,ticket)).status===409&&!block.calls.length,'總開關停用時不調用模型');
    const alt=prepare();
    alt.D.llmFor=()=>({llm:alt.L.llm,route:{mode:'own',provider:'備用',honoured:false,model:'m2'}});
    const moved=await send(alt,job);
    t.ok(moved.preview.model.fallback&&moved.preview.model.provider==='備用','指定模型失效時提供實際路由和替代提示');
    alt.D.llmFor=()=>({llm:alt.L.llm,route:{mode:'official',provider:'備用',honoured:false,model:'m2'}});
    t.ok((await approve(alt,moved)).status===409&&!alt.calls.length,'確認後的服務類別變更必須先重新核對');
    const conflict=prepare(),one=await send(conflict,job),two=await send(conflict,job);
    const race=await Promise.all([approve(conflict,one),approve(conflict,one),approve(conflict,two)]);
    t.ok(race.filter(x=>x.made).length===1&&conflict.calls.length===1&&shows(conflict.db,conflict.id).length===1,'同時確認三次只呼叫一次，保留一集');
    const abstract=prepare();
    abstract.L.reply=JSON.stringify({title:'紙船',lines:['橋是未乾的藍。','一陣淡黃的風。','水上漂著紙船。']});
    const badExercise=await approve(abstract,await send(abstract,{...job,format:'workshop'}));
    t.ok(!badExercise.made&&!shows(abstract.db,abstract.id).length,'靈感練習缺少創作動作時不當作成功節目');
    const redacted=prepare();
    redacted.db.run("UPDATE an_accounts SET bio='mail@example.invalid' WHERE id='c_a'");
    const check=await send(redacted,job);
    t.ok(check.preview.host.bio===''&&!JSON.stringify(check).includes('example.invalid'),'含聯絡資料的簡介不列入核對稿');
    for(const response of [{lines:['一句就結束。']},
      {title:'聯絡我',lines:['信箱 mail@example.invalid','夜裡升起一輪明月。','天邊透出一線光。']},
      {title:'未完',lines:['第一段\u202e逆向字','夜裡升起一輪明月。','天邊透出一線光。']},{title:'標題',lines:['聽見帆船駛過。','夜裡升起一輪明月。','天邊透出一線光。'],url:'外部曲目'},
      {title:'一',lines:['不雅的內容','夜裡升起一輪明月。','天邊透出一線光。']},{title:'二',lines:['帆船駛過橋面。','天邊透出一線光。','天邊透出一線光！']},{title:'三',lines:['《未選歌曲》','夜裡升起一輪明月。','天邊透出一線光。']}]){
      const bad=prepare();
      bad.L.reply=JSON.stringify(response);
      const result=await approve(bad,await send(bad,job));
      t.ok(!result.made&&bad.calls.length===1&&shows(bad.db,bad.id).length===0,'不合格內容不留半集，不使用預設稿');
    }
  }

  t.section('沒有模型（沒設定、示範用的假模型、新手教學角色）：一段都不寫，照實說原因，不算次數');
  {
    const { D, db, calls, id } = mkFm({ llm: null });
    const s0 = R.fmStatus(D, id);
    t.ok(s0.ready === false && s0.why === 'no-model' && s0.notice.title === '還沒有可用的模型' && s0.notice.acts.includes('ai'), '狀態：ready false、no-model、按鈕去 AI 設定');
    const r = await R.fmAir(D, id, {});
    t.ok(r.why === 'no-model' && r.made === 0 && shows(db, id).length === 0 && calls.length === 0, '按「播一集」：0 集、0 次呼叫（沒有範本稿）');
    t.eq([r.calls, r.day.used], [0, 0], '沒有呼叫就不算次數');
    const mk = mkFm({ llm: { name: 'mock', model: 'mock', stream: async () => show('範本', ['範本稿']) } });
    t.ok((await R.fmAir(mk.D, mk.id, {})).why === 'no-model' && shows(mk.db, mk.id).length === 0, 'mock 模型：一樣算沒有模型');
    const sb = mkFm({ llm: null }); sb.L.why = 'sandbox';
    t.eq((await R.fmAir(sb.D, sb.id, {})).why, 'sandbox', '新手教學角色：照實說只用示範內容');
  }

  t.section('播一集：每一段都有 gen 和 basis；歌只能是候選清單裡的；計費用 ANGEL 的常數、主持人自己的模型');
  {
    const { D, db, calls, asked, L, id } = mkFm();
    t.ok(R.fmPick(D, id, { song: { ncm: 186016, title: '晴天', artist: '周杰倫' } }).ok, '（準備）歌單加一首網易雲的歌');
    R.fmPick(D, id, { song: { ncm: 33894312, title: '情非得已', artist: '庾澄慶' } });
    const st = R.fmStatus(D, id);
    t.eq([st.cands.total, st.cands.by.pick, st.cands.by.listen, st.cands.by.phone], [3, 2, 0, 1], '候選歌：歌單 2 首；一起聽過的《晴天》同名只留歌單那首；TA 手機 1 首');
    L.reply = show('暗房裡的老歌',
      ['晚安，這裡是深夜暗房電台，我剛從暗房出來。'],
      ['先放一首你加進來的《情非得已》。', 1],
      ['這一首放不出來的', 9],
      ['接著是《不存在的歌》，很好聽。', 0],
      ['再來是 TA 手機裡今天在聽的《夜曲》。', 3],
      ['同一首再放一次', 1],
      ['今晚就到這裡，晚安。']);
    const r = await R.fmAir(D, id, { ask: '想聽暗房的事 https://x.y/z' });
    t.eq(r.made, 1, '寫成一集');
    const row = shows(db, id)[0], segs = JSON.parse(row.segs);
    t.eq(segs.length, 4, '收 4 段：編號 9 不在清單、提到清單外的《不存在的歌》、重複的 1 號都不收');
    t.ok(segs.every((g) => g.gen === 'ai' && g.basis && Array.isArray(g.basis.facts) && g.basis.facts.length > 0 && g.who === 'c_a'), '每一段 gen=ai、basis.facts 不是空的、who 是主持人');
    t.ok(segs.every((g) => typeof g.text === 'string' && 'song' in g), '段落格式 { who, text, song, gen, basis }');
    const sg = segs.filter((g) => g.song);
    t.eq(sg.map((g) => [g.song.title, g.song.ncm, g.song.from]), [['情非得已', 33894312, 'pick'], ['夜曲', null, 'phone']], '歌只來自候選清單：歌單的帶網易雲 id、TA 手機的只有歌名（放之前才找）');
    t.ok(sg[0].basis.facts[0] === '這首歌：你加進這個電台的歌' && sg[1].basis.facts[0] === '這首歌：TA 手機裡今天的歌單（AI 挑的）', '放歌那段的根據寫出歌從哪裡來');
    t.ok(segs[0].basis.facts.includes('電台：深夜暗房電台') && segs[0].basis.facts.includes('作息：在暗房沖洗底片（工作室）') && segs[0].basis.facts.includes('你的聽眾留言'), '主持段落的根據：電台、作息、你的留言');
    t.ok(row.gen === 'ai' && JSON.parse(row.basis).facts.length > 0 && JSON.parse(row.basis).songs.length === 2 && row.title === '暗房裡的老歌', '整集也是 gen=ai、有 basis（用了哪些歌）');
    t.ok(r.show.segs.every((g) => g.genLabel === 'AI 生成' && /^根據：/.test(g.basis)) && r.show.segs[1].song.fromLabel === '你加進這個電台的歌', '回傳給畫面的每一段標「AI 生成」＋「根據：…」，歌附來源');
    const a = calls[0];
    t.ok(a.purpose === 'task' && a.ywK === A.BILL_K && a.ywK === 'angel' && a.tag === 'angel_fm' && !a.mock, '計費：purpose task、ywK = YWAngel.BILL_K（angel）、tag angel_fm、不帶 mock');
    t.eq(asked.slice(-1), ['c_a'], '用主持人自己的模型（llmFor 帶主持人 id）');
    t.ok(a.system.includes('1. 《情非得已》— 庾澄慶（你加進這個電台的歌）') && a.system.includes('2. 《晴天》— 周杰倫') && a.system.includes('3. 《夜曲》（TA 手機裡今天的歌單（AI 挑的））') && a.system.includes('清單外的歌不要提'), '提示詞：列出候選歌和來源，清單外的歌不要提');
    t.ok(a.system.includes('適合所有年齡') && a.system.includes('不談戀愛、親密、性') && a.system.includes('不要自稱真人') && a.system.includes('不要編創作背景'), '提示詞：全年齡、不談戀愛、不自稱真人、不編歌的背景');
    t.ok(a.system.includes('（連結）') && !a.system.includes('https://x.y'), '你的留言先過 userText（網址不進提示詞）');
    t.eq([r.calls, r.day.used, r.day.cap], [1, 1, R.FM.dayCap], '這一台 1 次、今天 1/' + R.FM.dayCap);
    t.ok(r.route && r.route.mode === 'own' && JSON.parse(row.route).model === 'm1', '記下用的是哪個模型（route）');
    const st2 = R.fmStatus(D, id);
    t.ok(st2.shows.length === 1 && st2.count === 1 && st2.shows[0].id === row.id, '節目單有這一集');
    t.ok(R.fmPlayed(D, row.id).ok && db.get('SELECT played_at FROM an_shows WHERE id = ?', row.id).played_at === T, '開始聽時記下 played_at');
  }

  t.section('軟刪除後可以復原（資料留在資料庫，匯出帶得走）');
  {
    const { D, db, L, id } = mkFm();
    L.reply = show('第一集', ['開場白，晚上好。'], ['結尾，晚安。']);
    const r = await R.fmAir(D, id, {});
    const sid = r.show.id;
    t.ok(R.fmDelete(D, sid, true).deleted === true, '刪除');
    t.ok(db.get('SELECT deleted_at FROM an_shows WHERE id = ?', sid).deleted_at === T, '軟刪除：資料還在、記下 deleted_at');
    let st = R.fmStatus(D, id);
    t.ok(st.shows.length === 0 && st.trash === 1 && st.count === 0, '節目單沒有它、「最近刪除」1 集');
    t.eq(R.fmStatus(D, id, { deleted: '1' }).shows.map((x) => [x.id, x.deleted]), [[sid, true]], '最近刪除列得出來');
    t.ok(A.exportAll(db).an_shows.some((x) => x.id === sid), '刪掉的也在匯出裡');
    t.eq(R.fmPlayed(D, sid).status, 409, '刪掉的不能再記播放');
    t.ok(R.fmDelete(D, sid, false).deleted === false, '復原');
    st = R.fmStatus(D, id);
    t.ok(st.shows.length === 1 && st.shows[0].id === sid && st.trash === 0 && JSON.parse(db.get('SELECT segs FROM an_shows WHERE id = ?', sid).segs).length === 2, '復原後回到節目單，內容一段不少');
    t.eq(R.fmDelete(D, 'sh_nope', true), null, '找不到的那一集：null（路由回 404）');
    const npc = R.create(D, { kind: 'radio', title: '林叔的電台', host: 'npc:lin' }, { by: 'sys' });
    db.run("INSERT INTO an_shows(id, room, host, title, created_at) VALUES('sh_npc', ?, 'npc:lin', '別人的', 1)", npc.id);
    t.eq(R.fmDelete(D, 'sh_npc', true).status, 403, '不是你或你的角色主持的電台：不能刪');
  }

  t.section('上限：每天幾次、兩集間隔、同時一個、每天 0＝關掉、隔天歸零');
  {
    const { D, db, calls, L, id } = mkFm();
    L.reply = show('一集', ['開場白，晚上好。'], ['結尾，晚安。']);
    t.eq(R.setFmCfg(D, { dayCap: 2 }).dayCap, 2, '每天上限設成 2');
    t.eq(R.setFmCfg(D, { dayCap: 21 }).status, 400, '超過 ' + R.FM.dayMax + '：400');
    t.eq(R.setFmCfg(D, { dayCap: 1.5 }).status, 400, '不是整數：400');
    t.eq((await R.fmAir(D, id, {})).made, 1, '第 1 次');
    const g = await R.fmAir(D, id, {});
    t.ok(g.why === 'gap' && g.wait > 0 && g.wait <= R.FM.gap && g.next === T + g.wait && calls.length === 1, '兩集之間至少隔 ' + (R.FM.gap / 1000) + ' 秒：回 gap＋wait，不呼叫模型');
    later();
    t.eq((await R.fmAir(D, id, {})).made, 1, '第 2 次');
    later();
    const c = await R.fmAir(D, id, {});
    t.ok(c.why === 'day-cap' && c.notice.title === '今天電台的生成用完了' && c.notice.acts.includes('fm') && calls.length === 2, '今天用完：停止、照實說、按鈕調整每天上限');
    R.setFmCfg(D, { dayCap: 0 });
    t.eq((await R.fmAir(D, id, {})).why, 'fm-off', '每天 0＝不做新節目');
    R.setFmCfg(D, { dayCap: 2 });
    T += 864e5;
    t.eq((await R.fmAir(D, id, {})).made, 1, '隔天歸零');
    later();
    let release;
    L.during = () => new Promise((ok) => { release = ok; });
    const p1 = R.fmAir(D, id, {});
    await new Promise((ok) => setTimeout(ok, 5));
    const p2 = await R.fmAir(D, id, {});
    t.eq(p2.why, 'busy', '同一台同時只寫一集（busy）');
    release(); L.during = null;
    t.eq((await p1).made, 1, '前一集照樣寫完');
    t.eq(db.getSetting('an:fm.st', {}).calls, 2, '次數記在 an:fm.st（今天 2 次）');
  }

  t.section('暫停、關掉模型、安靜時段、主持人睡覺或被靜音、停播、你當主持人：都不呼叫模型，照實說');
  {
    const cases = [
      ['paused', (D) => A.setCfg(D.db, { freq: 'off' })],
      ['paused-all', (D) => { A.setCfg(D.db, { freq: 'off' }); D.db.setSetting('yw:pauseAll', { at: 1 }); }],
      ['ai-off', (D) => A.setCfg(D.db, { ai: false })],
      ['quiet', (D) => A.setCfg(D.db, { quiet: { on: true, from: '20:00', to: '23:00' } })],
      ['host-asleep', (D) => D.db.run("UPDATE an_accounts SET habit = ? WHERE id = 'c_a'", JSON.stringify({ sleep: 'always' }))],
      ['host-muted', (D) => D.db.run("INSERT INTO an_blocks(target, kind, created_at) VALUES('c_a','mute',1)")],
      ['closed', (D, id) => R.close(D, id)]
    ];
    for (const [why, set] of cases) {
      const { D, calls, id } = mkFm();
      try { set(D, id); } catch (e) { t.ok(false, why + ' 準備失敗：' + e.message); continue; }
      const r = await R.fmAir(D, id, {});
      t.ok(r.why === why && r.made === 0 && calls.length === 0, why + '：不呼叫模型', r.why);
      if (why !== 'closed') t.ok(r.notice && r.notice.kind === why && r.notice.text.length > 4, why + '：有照實說的說明');
    }
    const { D, calls } = mkFm();
    const mine = R.create(D, { kind: 'radio', title: '我的電台' });
    const r = await R.fmAir(D, mine.id, {});
    t.ok(r.why === 'no-host' && calls.length === 0 && /你的角色主持/.test(r.notice.title), '你自己當主持人：沒有人可以寫，照實說');
    const live = R.create(D, { kind: 'live', title: '直播' });
    t.eq(R.fmStatus(D, live.id).error, '這不是電台', '別種房間：這不是電台');
  }

  t.section('模型出錯、格式不對、全被擋、你離開了：一段都不存，照實說');
  {
    const { D, db, L, id } = mkFm();
    L.reply = () => { throw Object.assign(new Error('quota'), { status: 402, ywWhy: 'quota' }); };
    const r = await R.fmAir(D, id, {});
    t.ok(r.why === 'held' && r.notice && r.notice.title === '電台的節目沒有做成' && shows(db, id).length === 0, '模型出錯：held、照實說、0 集');
    later();
    L.reply = '這不是 JSON';
    const f = await R.fmAir(D, id, { force: true });
    t.ok(f.why === 'held' && f.fail.kind === 'format' && shows(db, id).length === 0, '格式不對：照實說、0 集');
    later();
    L.reply = show('全被擋', ['不雅的話'], ['也是不雅'], ['《亂編的歌》真好聽']);
    const b = await R.fmAir(D, id, { force: true });
    t.ok(b.why === 'rejected' && b.notice.acts.includes('retry') && shows(db, id).length === 0, '全部被擋（不適合、清單外的歌）：rejected、0 集');
    later();
    const ctl = new AbortController();
    L.reply = async () => { ctl.abort(); return show('寫到一半', ['開場', 0], ['結尾', 0]); };
    const c = await R.fmAir(D, id, { signal: ctl.signal });
    t.ok(c.why === 'cancelled' && shows(db, id).length === 0 && !JSON.parse(db.get('SELECT cfg FROM an_rooms WHERE id = ?', id).cfg).fm.fail, '你離開了（請求取消）：不存、不記成失敗');
    later();
    L.reply = show('暫停後', ['開場白，晚上好。'], ['結尾，晚安。']);
    L.during = async () => { A.setCfg(db, { freq: 'off' }); };
    const p = await R.fmAir(D, id, { force: true });
    t.ok(p.made === 0 && p.why === 'paused' && shows(db, id).length === 0, '寫的期間你按了暫停：一段都不存');
    L.during = null;
    const cr = mkFm();
    const x = await R.fmAir(cr.D, cr.id, { ask: '我不想活了' });
    t.ok(x.why === 'crisis' && x.crisis === 'self' && cr.calls.length === 0, '很難受的留言：不交給模型（路由附專線）');
  }

  t.section('歌單：只收網易雲的歌（有 id）、上限照實說、可以拿掉；只有你或你的角色主持的電台能改');
  {
    const { D, id } = mkFm();
    t.eq(R.fmPick(D, id, { song: { title: '沒有 id 的歌' } }).status, 400, '沒有網易雲 id：不收');
    t.eq(R.fmPick(D, id, { song: { ncm: 5, title: '' } }).status, 400, '沒有歌名：不收');
    for (let i = 1; i <= R.FM.picks; i++) R.fmPick(D, id, { song: { ncm: i, title: '歌 ' + i } });
    const full = R.fmPick(D, id, { song: { ncm: 999, title: '第 31 首' } });
    t.ok(full.status === 409 && /最多 30 首/.test(full.error), '滿 30 首：409，照實說先拿掉一首');
    t.eq(R.fmPick(D, id, { song: { ncm: 3 }, on: false }).picks.length, R.FM.picks - 1, '拿掉一首');
    t.eq(R.fmPick(D, id, { song: { ncm: 2, title: '歌 2' } }).picks.filter((p) => p.ncm === 2).length, 1, '同一首不會加兩次');
    R.join(D, id, 'me');
    t.ok(R.fmStatus(D, id).picks.length === R.FM.picks - 1, '加入、離開房間時歌單不會被洗掉（cfgOf 保留 fm）');
    const npc = R.create(D, { kind: 'radio', title: '林叔的電台', host: 'npc:lin' }, { by: 'sys' });
    t.eq(R.fmPick(D, npc.id, { song: { ncm: 1, title: 'x' } }).status, 403, '別人的電台：403');
  }

  t.section('路由、模型的路、用量標籤、畫面（an-fm.js）：退出即停、朗讀帶 prev、沒有假歌、沒有他／她');
  {
    const app = fs.readFileSync(path.join(t.root, 'index.app.js'), 'utf8');
    const b = app.indexOf('function ywAnRoomApp('), end = app.indexOf('/* ===================== ANGEL.NET 2 結束');
    const blk = app.slice(b, end);
    for (const r of ['t.get("/api/an/fm/cfg"', 't.post("/api/an/fm/cfg"', 't.get("/api/an/rooms/:id/fm"', 't.post("/api/an/rooms/:id/fm"', 't.post("/api/an/rooms/:id/fm/picks"', 't.delete("/api/an/fm/shows/:sid"', 't.post("/api/an/fm/shows/:sid/restore"', 't.post("/api/an/fm/shows/:sid/played"']) t.ok(blk.includes(r), '路由 ' + r);
    t.ok(/const fm = \(D\) => \(live\(D\), D\.songsFor = \(id\) => ywAnFmSongs\(A, id\), D\)/.test(roomRoutes.source), '電台用和直播同一條模型的路（ywAnLiveLlm），候選歌由 ywAnFmSongs 給');
    t.ok(roomRoutes.post('rooms/:id/fm').includes('signal: c.req.raw.signal') && /R\.fmAir\(fm\(D\), id, \{ ask: /.test(roomRoutes.post('rooms/:id/fm')), '你離開時請求取消會傳下去');
    const fs0 = app.slice(app.indexOf('function ywAnFmSongs('), b);
    t.ok(fs0.length > 200 && /d\.src === "ai"/.test(fs0) && /listenHist/.test(fs0) && !/\.llm\b|Rt\(|INSERT|UPDATE/.test(fs0), 'ywAnFmSongs 只讀：一起聽聽過的、TA 手機裡模型真的寫成的歌單；不叫模型、不建聊天室、不寫資料');
    t.ok(/SyA\.angel_fm = "ANGEL FM 電台"/.test(app), '用量頁有「ANGEL FM 電台」的名稱');
    const fm = roomSrc.slice(roomSrc.indexOf('// 電台（F1）：ANGEL FM'), roomSrc.indexOf('讀書會（K3）：書目') > 0 ? roomSrc.indexOf('讀書會（K3）：書目') : undefined);   // 讀書會（K3）接在電台後面，切到它為止
    t.ok(fm.length > 2000 && !/Math\.random|templates|say\(D, /.test(fm), '電台這一段沒有範本句、沒有亂數、不寫進聊天訊息');
    t.ok(!/[他她]/.test((fm.match(/'[^'\n]*'/g) || []).join('')), '電台的文字沒有他／她');
    const ui = fs.readFileSync(path.join(t.root, 'os/angel/an-fm.js'), 'utf8'), html = fs.readFileSync(path.join(t.root, 'os/Angel.html'), 'utf8');
    t.ok(/AN\.addSub\('live', 'fm', SUB\)/.test(ui), '登記「直播」分頁的「電台」子頁');
    const at = (s) => html.indexOf(s);
    t.ok(['ncm-client.js', 'angel/an-room.js', 'angel/an-library.js', 'angel/an-fm.js', 'angel/an-main.js']
      .map(src => at('<script src="' + src)).every((pos, i, all) => pos >= 0 && (!i || pos > all[i - 1])), 'Angel.html：ncm-client.js、an-room.js、an-library.js 之後、an-main.js 之前載入 an-fm.js');
    const halt = ui.slice(ui.indexOf('function halt('), ui.indexOf('function stopAll('));
    t.ok(/clearTimeout\(c\.timer\)/.test(halt) && /c\.ctl\.abort\(\)/.test(halt) && /\.pause\(\)/.test(halt) && /speechSynthesis/.test(halt), '停：清計時、取消請求、停聲音和系統朗讀');
    const stop = ui.slice(ui.indexOf('function stopAll('), ui.indexOf('function check('));
    t.ok(/airCtl\.abort\(\)/.test(stop) && /removeAttribute\('src'\)/.test(stop) && /revokeObjectURL/.test(stop), '離開：寫到一半的節目也取消、放掉音檔');
    for (const ev of ['visibilitychange', 'wos:shown', 'wos:hidden', 'wos:covered', 'wos:uncovered']) t.ok(ui.includes("'" + ev + "'"), '跟著 ' + ev + ' 停或接著播');
    t.ok(/window\.addEventListener\('pagehide', function \(e\) \{ [^}]*stopAll\('leave'\); \}\)/.test(ui) && /AN\.room\.stopAll = function \(why\) \{ liveStop\(why\); stopAll\(why\); [^}]*closeAlbum\(\); \}/.test(ui), 'pagehide、換分頁（包住 AN.room.stopAll）都停');
    t.ok(!/setInterval/.test(ui), '沒有 setInterval');
    const chk = ui.slice(ui.indexOf('function check('), ui.indexOf('function liveOn('));
    t.ok(/if \(!liveOn\(\)\) AN\.sheetEl\.classList\.toggle\('an-lv-full'/.test(chk) && /if \(liveOn\(\)\) AN\.room\.stopAll\('leave'\)/.test(ui), '全高抽屜的樣式：直播間開著時電台不碰（兩邊互改會一直觸發），開電台先離開直播間');
    t.ok(/'\/api\/tts'/.test(ui) && /prev: prev/.test(ui) && /characterId: hid/.test(ui), '朗讀走 /api/tts、帶主持人和上一段 prev');
    t.ok(/YWNcmClient/.test(ui) && /C\.songUrl\(id\)/.test(ui) && /不換別首/.test(ui) && !/\.mp3['"]/.test(ui), '歌用網易雲用戶端；放不了只給歌名＋「在網易雲打開」，不換別首、沒有替代音檔');
    for (const k of ['angel', 'fm', 'pause', 'ai', 'retry', 'quota', 'ledger', 'topup', 'login']) t.ok(new RegExp('\\b' + k + ": \\['").test(ui), 'notice 的按鈕代號 ' + k + ' 有對應的動作');
    t.ok(!/[他她]/.test((ui.match(/'[^'\n]*'/g) || []).join('').replace(/其他/g, '')), '畫面上的字沒有他／她');
    const room = fs.readFileSync(path.join(t.root, 'os/angel/an-room.js'), 'utf8');
    t.ok(/r\.room\.kind === 'radio' && AN\.fm && AN\.fm\.open\) \{ cur = null; AN\.fm\.open\(id, true\); return; \}/.test(room), '深連結 ?r= 指到電台：交給電台打開');
  }
  // ---------- 深夜故事（F2）：fmStory、/api/an/rooms/:id/fm/story、an-fm.js 的念故事／睡眠定時、yw-voice-out.js 的 speakLong ----------
  t.section('深夜故事：只在你按的時候寫、主持人自己的模型、計費 angel、存成一集（kind story）、每段最多 600 字、gen ai＋根據');
  {
    const { D, db, calls, asked, L, id } = mkFm();
    const para = (k) => '第' + k + '段，夜裡的書店還亮著一盞燈，雨慢慢小了，店裡的貓在櫃台上打了個呵欠，紙頁翻動的聲音很輕很輕。'.repeat(4);
    const paras = Array.from({ length: 14 }, (_, k) => para(k + 1));
    L.reply = JSON.stringify({ title: '「雨夜的書店」', paras });
    const r = await R.fmStory(D, id, { theme: '下雨的書店 https://x.y/z', len: 'l' });
    t.eq(r.made, 1, '寫成一個故事');
    t.eq(calls.length, 1, '一次模型呼叫');
    const a = calls[0];
    t.ok(a.purpose === 'task' && a.ywK === A.BILL_K && a.ywK === 'angel' && a.tag === 'angel_fm' && a.maxTokens === R.STORY.lens.l[2], '計費：ywK = YWAngel.BILL_K（angel）、用量標籤同電台、長的故事 maxTokens ' + R.STORY.lens.l[2]);
    t.eq(asked.slice(-1), ['c_a'], '用主持人自己的模型');
    t.ok(a.system.includes('睡前的深夜故事') && a.system.includes('不談戀愛、親密、性') && a.system.includes('不寫恐怖、血腥、暴力、死亡、自傷') && a.system.includes('不要編你們的共同回憶') && a.system.includes('「下雨的書店 （連結）」') && !a.system.includes('https://x.y'), '提示詞：睡前、不談戀愛、不寫恐怖死亡自傷、不編共同回憶；你的主題先過 userText');
    t.ok(a.system.includes('大約 3000 字') && a.system.includes('不要超過 3200 字'), '提示詞寫長度（長：約 3000 字、最多 3200 字）');
    const row = shows(db, id)[0], segs = JSON.parse(row.segs), b = JSON.parse(row.basis);
    t.ok(row.gen === 'ai' && b.kind === 'story' && b.len === 'l' && b.chars > 2500 && b.chars <= 3200 && row.ask === '下雨的書店 （連結）' && row.title === '雨夜的書店', '整個故事 gen=ai、basis.kind story、字數 ' + b.chars + '（最多 3200）、記著你想聽的主題');
    t.ok(segs.length >= 5 && segs.every((g) => Array.from(g.text).length <= R.STORY.seg && g.gen === 'ai' && g.who === 'c_a' && g.song === null && g.basis.facts.length > 0), '合併成 ' + segs.length + ' 段、每段最多 600 字（朗讀一段送一次）、每段 gen=ai＋根據、沒有歌');
    t.ok(segs[0].basis.facts[0].indexOf('虛構故事') >= 0 && segs[0].basis.facts.includes('你想聽的：下雨的書店 （連結）') && segs[0].basis.facts.includes('作息：在暗房沖洗底片（工作室）'), '根據：虛構故事、你想聽的、主持人的作息');
    t.ok(r.show.kind === 'story' && r.show.chars === b.chars && r.show.segs.every((g) => g.genLabel === 'AI 生成'), '回給畫面的：kind story、字數、每段「AI 生成」');
    const st = R.fmStatus(D, id);
    t.ok(st.shows.length === 1 && st.shows[0].kind === 'story' && st.day.used === 1, '節目單有這個故事（kind story），今天用了 1 次（和電台共用）');
    const g2 = await R.fmAir(D, id, {});
    t.ok(g2.why === 'gap' && calls.length === 1, '和電台共用兩集間隔：剛寫完故事不能馬上播一集');
    later();
    L.reply = show('一集', ['開場白，晚上好。'], ['結尾，晚安。']);
    t.ok((await R.fmAir(D, id, {})).made === 1 && R.fmStatus(D, id).shows.find((x) => x.kind === 'radio'), '電台節目照樣是 kind radio');
    t.ok(A.exportAll(db).an_shows.length === 2, '故事也在匯出裡（an_shows）');
    t.ok(R.fmDelete(D, r.show.id, true).deleted && R.fmDelete(D, r.show.id, false).deleted === false, '故事一樣是軟刪除、可以復原');
  }

  t.section('深夜故事：不寫的時候照實說、很難受的主題不交給模型、內容不適合整個不存、離開就不存');
  {
    const n0 = mkFm({ llm: null });
    const x0 = await R.fmStory(n0.D, n0.id, {});
    t.ok(x0.why === 'no-model' && x0.kind === 'story' && n0.calls.length === 0 && shows(n0.db, n0.id).length === 0, '沒有模型：0 次呼叫、沒有範本故事');
    const cr = mkFm();
    const x1 = await R.fmStory(cr.D, cr.id, { theme: '我不想活了' });
    t.ok(x1.why === 'crisis' && x1.crisis === 'self' && cr.calls.length === 0 && /不會交給 AI 寫成故事/.test(x1.notice.text), '很難受的主題：不交給模型（路由附專線）');
    const sl = mkFm();
    sl.D.db.run("UPDATE an_accounts SET habit = ? WHERE id = 'c_a'", JSON.stringify({ sleep: 'always' }));
    const x2 = await R.fmStory(sl.D, sl.id, {});
    t.ok(x2.why === 'host-asleep' && sl.calls.length === 0 && /醒著的時候先請 TA 寫好/.test(x2.notice.text), '主持人在睡覺：不寫，說明可以先請 TA 寫好');
    const pa = mkFm(); A.setCfg(pa.D.db, { freq: 'off' }); pa.D.db.setSetting('yw:pauseAll', { at: 1 });
    t.ok((await R.fmStory(pa.D, pa.id, {})).why === 'paused-all' && pa.calls.length === 0, '暫停所有自主活動：不寫');
    const cp = mkFm(); R.setFmCfg(cp.D, { dayCap: 0 });
    t.ok((await R.fmStory(cp.D, cp.id, {})).why === 'fm-off' && cp.calls.length === 0, '電台每天上限 0：故事也不寫（共用上限）');
    const bd = mkFm();
    bd.L.reply = JSON.stringify({ title: '有一段不行', paras: ['很長的開頭，夜裡安安靜靜的，窗外的雨一直下。'.repeat(6), '這一段有不雅的話'.repeat(3), '結尾，晚安。'.repeat(10)] });
    const x3 = await R.fmStory(bd.D, bd.id, {});
    t.ok(x3.why === 'rejected' && shows(bd.db, bd.id).length === 0 && x3.notice.acts.includes('retry'), '有一段內容不適合（D.bad）：整個故事不存，照實說＋再試一次');
    later();
    bd.L.reply = JSON.stringify({ title: '有一段很難受', paras: ['開頭，夜裡安安靜靜的。'.repeat(10), '我不想活了'] });
    t.ok((await R.fmStory(bd.D, bd.id, { force: true })).why === 'rejected' && shows(bd.db, bd.id).length === 0, '故事裡有讓人擔心的內容（D.crisis）：整個不存');
    later();
    bd.L.reply = JSON.stringify({ title: '太短', paras: ['晚安。'] });
    t.eq((await R.fmStory(bd.D, bd.id, { force: true })).why, 'rejected', '太短（不到 ' + R.STORY.min + ' 字）：不存');
    later();
    bd.L.reply = '不是 JSON';
    const x4 = await R.fmStory(bd.D, bd.id, { force: true });
    t.ok(x4.why === 'held' && x4.fail.kind === 'format' && shows(bd.db, bd.id).length === 0, '格式不對：照實說、0 個');
    later();
    const ctl = new AbortController();
    bd.L.reply = async () => { ctl.abort(); return JSON.stringify({ title: '寫到一半', paras: ['開頭，夜裡安安靜靜的。'.repeat(30)] }); };
    const x5 = await R.fmStory(bd.D, bd.id, { force: true, signal: ctl.signal });
    t.ok(x5.why === 'cancelled' && shows(bd.db, bd.id).length === 0, '你離開了／睡眠定時到了（請求取消）：寫好的也不存');
    const s0 = mkFm();
    s0.L.reply = JSON.stringify({ title: '短的', paras: ['夜裡安安靜靜的，雨一直下，書店的燈還亮著。'.repeat(40)] });
    const x6 = await R.fmStory(s0.D, s0.id, { len: 'x' });
    const b6 = JSON.parse(shows(s0.db, s0.id)[0].basis);
    t.ok(x6.made === 1 && b6.len === 'm' && b6.chars <= R.STORY.lens.m[1] && s0.calls[0].maxTokens === R.STORY.lens.m[2], '不認得的長度當成中（最多 ' + R.STORY.lens.m[1] + ' 字）；超過的截在句子結束的地方');
  }

  t.section('深夜故事：路由、念故事（分段、帶 prev、念之前看費用）、睡眠定時、背景音（原始碼）');
  {
    const app = fs.readFileSync(path.join(t.root, 'index.app.js'), 'utf8');
    const blk = app.slice(app.indexOf('function ywAnRoomApp('), app.indexOf('/* ===================== ANGEL.NET 2 結束'));
    t.ok(blk.includes('t.post("/api/an/rooms/:id/fm/story"') && /R\.fmStory\(fm\(D\), id, \{ theme: /.test(roomRoutes.post('rooms/:id/fm/story')) && /fmStory[\s\S]{0,400}signal: c\.req\.raw\.signal/.test(roomRoutes.post('rooms/:id/fm/story')), '路由 POST /api/an/rooms/:id/fm/story：同電台的模型路、請求取消傳下去');
    const story = roomSrc.slice(roomSrc.indexOf('// 深夜故事（F2）'), roomSrc.indexOf('讀書會（K3）：書目') > 0 ? roomSrc.indexOf('讀書會（K3）：書目') : undefined);   // 讀書會（K3）接在後面，切到它為止
    t.ok(story.length > 2000 && !/Math\.random|templates|say\(D, /.test(story) && !/[他她]/.test((story.match(/'[^'\n]*'/g) || []).join('')), '故事這一段：沒有範本、沒有亂數、文字沒有他／她');
    t.ok(!/\.age\b|年齡|未成年/.test(story.replace(/年齡為條件的門檻/g, '')), '沒有新增任何以角色年齡為條件的門檻');
    const vo = fs.readFileSync(path.join(t.root, 'yw-voice-out.js'), 'utf8');
    t.ok(/body\.prev = pv\.slice\(-240\)/.test(vo) && /speakLong: speakLong/.test(vo) && /parts: parts/.test(vo), 'yw-voice-out.js：speak 帶 prev 給 /api/tts；speakLong、parts 放在 YWVoiceOut 上');
    const Media = function () {}; Media.prototype = { play() {}, pause() {}, load() {} };
    const ctx = vm.createContext({ document: { addEventListener() {}, createElement() { return {}; }, readyState: 'loading' }, navigator: { userAgent: '', platform: '' }, HTMLMediaElement: Media,
      btoa: (x) => Buffer.from(x, 'binary').toString('base64'), addEventListener() {}, setTimeout, clearTimeout, console, location: { href: 'http://x/', search: '' } });
    ctx.window = ctx; ctx.top = ctx; ctx.YWSay = require(path.join(t.root, 'yw-say.js'));
    let P = null;
    try { vm.runInContext(vo, ctx, { filename: 'yw-voice-out.js' }); P = ctx.YWVoiceOut && ctx.YWVoiceOut.parts; } catch (e) { P = null; }
    if (P) {
      const long = '夜裡的書店還亮著一盞燈（輕聲），雨慢慢小了。'.repeat(150), ps = P(long, 600);
      t.ok(ps.length >= 5 && ps.every((x) => Array.from(x).length <= 600) && ps.every((x) => /。$/.test(x)) && !ps.join('').includes('輕聲'), 'parts：' + Array.from(long).length + ' 字切成 ' + ps.length + ' 段、每段最多 600 字、切在句子結束、舞台指示拿掉');
    } else t.ok(false, 'yw-voice-out.js 在 vm 裡載不進來（YWVoiceOut.parts 不見了）');
    const ui = fs.readFileSync(path.join(t.root, 'os/angel/an-fm.js'), 'utf8');
    t.ok(/VO\.speakLong\(\{ text: g\.text, prev: prev, characterId: hid, owner: window \}\)/.test(ui), '念故事：外殼的 speakLong、帶上一段 prev、owner 是這一頁（外殼收起就停）');
    const halt = ui.slice(ui.indexOf('function halt('), ui.indexOf('function stopAll('));
    t.ok(/c\.vo\.stop\(\)/.test(halt) && /bgOff\(c\)/.test(halt), '停：念到一半的故事、背景音一起停');
    const stop = ui.slice(ui.indexOf('function stopAll('), ui.indexOf('function check('));
    t.ok(/clearTimeout\(c\.sleepT\)/.test(stop), '離開：睡眠定時一起清掉');
    const se = ui.slice(ui.indexOf('function sleepEnd('), ui.indexOf("AN.on('fm-night'"));
    t.ok(/airCtl\.abort\(\)/.test(se) && /clearPlayer\(c\)/.test(se) && /bgOff\(c, T\.fade\)/.test(se), '睡眠定時到了：寫到一半的故事取消、播放器清掉、背景音淡出');
    t.ok(/知道費用了，用 TA 的聲音念/.test(ui) && /虹幣/.test(ui) && /voiceLeft/.test(ui) && /今天剩的字數/.test(ui) && /改用系統朗讀（免費）/.test(ui), '念之前的費用抽屜：虹幣、今天剩的字數、改用系統朗讀（免費）');
    t.ok(/timelab-sound\.js\?v=20261209e/.test(ui) && !/setInterval/.test(ui), '背景音沿用時光研究所的 TLSound（同一個網址）；沒有 setInterval');
    t.ok(!/[他她]/.test((ui.match(/'[^'\n]*'/g) || []).join('').replace(/其他/g, '')), '畫面上的字沒有他／她');
    const off = fs.readFileSync(path.join(t.root, 'yw-official.js'), 'utf8');
    t.ok(/x-warmth-voice-left/.test(off.slice(off.indexOf('function watchVoice('))) && /voiceLeft: voiceLeft/.test(off), 'yw-official.js：記下官方語音今天剩的字數（只讀回應標頭）');
  }

  // ======================================================================
  // 音樂房（F3）：在電台裡和 2～4 位你的角色一起聽（yw-angel-room.js 的 band*、index.app.js 的 /api/an/rooms/:id/band…、an-fm.js 檔尾）
  // ======================================================================
  function mkBand(o = {}) {
    T = new Date(2026, 11, day++, 21, 0, 0).getTime();
    let n = 0;
    const db = wrap(mkRaw()), calls = [], logs = [];
    A.migrate(db);
    const acc = (id, name, mine, ai, kind) => db.run('INSERT INTO an_accounts(id, kind, name, handle, ai, mine, created_at, updated_at) VALUES(?,?,?,?,?,?,1,1)', id, kind || 'char', name, id.replace(/\W/g, ''), ai, mine);
    acc('me', '小雨', 0, 0, 'me'); acc('c_a', '江嶼', 1, 1); acc('c_b', '夏棠', 1, 1); acc('c_c', '林深', 1, 1); acc('c_d', '沈硯', 1, 1); acc('c_e', '白露', 1, 1); acc('npc:lin', '林叔', 0, 1, 'npc');
    const LINES = { c_a: ['暗房的紅燈下聽這首剛剛好', '底片晾乾的時候最適合放慢歌', '鼓點一下一下像快門'], c_b: ['副歌那段我會跟著哼', '想起夏天騎車經過海邊', '吉他的聲音好乾淨'], c_c: ['這個前奏很像下雨前的空氣', '安靜的夜裡更聽得清楚貝斯', '整首聽完心慢下來了'], c_d: ['適合寫字的時候聽'], c_e: ['好想再放一次'] };
    const L = { n: {}, reply: {}, models: { c_a: 'mA', c_b: 'mB', c_c: 'mC', c_d: 'mD', c_e: 'mE' }, during: null, none: o.none || {} };
    const llmOf = (id) => ({ name: 'test', model: L.models[id], stream: async (a) => { calls.push({ who: id, model: L.models[id], a }); if (L.during) await L.during(a, id); const r = L.reply[id] !== undefined ? L.reply[id] : L.reply['*']; return typeof r === 'function' ? r(a, id) : r !== undefined ? r : JSON.stringify({ text: LINES[id][(L.n[id] = (L.n[id] || 0) + 1) % LINES[id].length] }); } });
    const D = {
      db, now: () => T, id: (p) => p + (++n).toString(36).padStart(4, '0'), crisis: (s) => (/不想活/.test(s) ? 'self' : ''),
      llmFor: (id) => (L.none[id] === 'mock' ? { llm: { name: 'mock', stream: async () => '{"text":"範本"}' }, route: null } : L.none[id] ? { llm: null, route: null, why: L.none[id] } : { llm: llmOf(id), route: { mode: 'own', provider: 'P', model: L.models[id], bound: true } }),
      songsFor: (id) => (id === 'c_b' ? [{ title: '晴天', artist: '', from: 'listen' }] : []),
      listenLog: (cid, E) => { logs.push({ cid, ...E }); return { ok: true }; },
      schedule: async () => null, awake: (a) => !(a && a.sleep === 'always'),
      bad: (s) => /不雅/.test(s), userText: (s) => String(s).replace(/https?:\/\/\S+/g, '（連結）'), me: () => ({ name: '小雨', call: '小雨' })
    };
    const st = R.create(D, { kind: 'radio', title: '深夜暗房電台', host: 'c_a', topic: '底片和老歌' });
    R.fmPick(D, st.id, { song: { ncm: 186016, title: '晴天', artist: '周杰倫' } });
    R.fmPick(D, st.id, { song: { ncm: 33894312, title: '情非得已', artist: '庾澄慶' } });
    return { D, db, calls, logs, L, id: st.id };
  }
  const bandMsgs = (db, id) => db.all("SELECT * FROM an_room_msgs WHERE room = ? AND kind = 'msg' AND gen = 'ai' ORDER BY created_at, id", id);
  const bandStep = (D, id, ncm, pos, x = {}) => R.bandStep(D, id, { song: { ncm }, pos, dur: 240, visible: true, ...x });
  const gapB = () => { T += R.BAND.gap + 1000; };

  t.section('音樂房（F3）：開始一起聽只收 2～4 位你的角色；睡覺、封鎖、靜音、不是你的角色都照實說；停播的電台不能開始');
  {
    const { D, db, id } = mkBand();
    const s0 = R.bandStatus(D, id);
    t.ok(s0.session.on === false && s0.mine.length === 5 && s0.mine.every((a) => a.ok && a.talk) && s0.queue.length === 2, '狀態：還沒開始、可以選你的 5 位角色、歌單 2 首（不呼叫模型）');
    t.ok(s0.mine.find((a) => a.id === 'c_a').host, '主持人標出來');
    t.eq(R.bandStart(D, id, { cast: ['c_a'] }).status, 400, '只選 1 位：400');
    t.eq(R.bandStart(D, id, { cast: ['c_a', 'c_b', 'c_c', 'c_d', 'c_e'] }).status, 400, '選 5 位：400');
    t.eq(R.bandStart(D, id, { cast: ['c_a', 'npc:lin'] }).status, 409, '不是你的角色：409');
    db.run("INSERT INTO an_blocks(target, kind, created_at) VALUES('c_d','mute',1)");
    const mu = R.bandStart(D, id, { cast: ['c_a', 'c_d'] });
    t.ok(mu.status === 409 && /沈硯被你靜音/.test(mu.error), '靜音的角色：409，照實說', mu.error);
    db.run("UPDATE an_accounts SET habit = ? WHERE id = 'c_e'", JSON.stringify({ sleep: 'always' }));
    const sl = R.bandStart(D, id, { cast: ['c_a', 'c_e'] });
    t.ok(sl.status === 409 && /睡覺/.test(sl.error), '在睡覺的角色：409，照實說', sl.error);
    const st1 = R.bandStatus(D, id);
    t.ok(st1.mine.find((a) => a.id === 'c_d').ok === false && /靜音/.test(st1.mine.find((a) => a.id === 'c_d').why) && /睡覺/.test(st1.mine.find((a) => a.id === 'c_e').why), '可以選的名單標出靜音、在睡覺（不能選）');
    const ok3 = R.bandStart(D, id, { cast: ['c_a', 'c_b', 'c_c'] });
    t.ok(ok3.started && ok3.session.on && ok3.session.cast.map((a) => a.id).join() === 'c_a,c_b,c_c', '3 位角色：開始一起聽');
    const room = R.get(D, id).room;
    t.ok(['c_b', 'c_c', 'me'].every((k) => room.here.some((p) => p.id === k)), '三位和你都在在場名單裡（理由「和你一起聽」）');
    t.eq(bandMsgs(db, id).length, 0, '開始時不寫任何一句（沒有開場範本）');
    const cl = mkBand(); R.close(cl.D, cl.id);
    t.eq(R.bandStart(cl.D, cl.id, { cast: ['c_a', 'c_b'] }).status, 409, '停播的電台：409');
  }

  t.section('音樂房（F3）：3 位角色，每首歌每位最多 1 句、整首最多 3 句；各用自己的模型；每句 gen=ai＋根據（歌名、歌手、一起聽的有誰）；計費 ANGEL 的常數');
  {
    const { D, db, calls, id } = mkBand();
    R.bandStart(D, id, { cast: ['c_a', 'c_b', 'c_c'] });
    const early = await bandStep(D, id, 186016, 3);
    t.ok(early.made === 1, '第一句（播到 3 秒，畫面看得見）');
    const r2 = await bandStep(D, id, 186016, 15);
    t.ok(r2.why === 'gap' && r2.wait > 0 && calls.length === 1, '兩句之間不到間隔：gap＋wait，不呼叫模型');
    gapB(); const r3 = await bandStep(D, id, 186016, 40);
    gapB(); const r4 = await bandStep(D, id, 186016, 65);
    gapB(); const r5 = await bandStep(D, id, 186016, 90);
    t.ok(r3.made === 1 && r4.made === 1 && r5.why === 'song-done' && /最多 3 句/.test(r5.notice.text), '第 2、3 句寫成；第 4 次：這首說完了（song-done）', [r3.why, r4.why, r5.why]);
    const m1 = bandMsgs(db, id);
    t.eq(m1.length, 3, '這首一共 3 句（不超過上限）');
    t.eq(m1.map((m) => m.author).sort(), ['c_a', 'c_b', 'c_c'], '每位各 1 句（輪流）');
    t.eq(calls.map((c) => c.who + ':' + c.model).join(), 'c_a:mA,c_b:mB,c_c:mC', '每一句用說話那位自己的模型（D.llmFor(TA)）');
    t.ok(calls.every((c) => c.a.ywK === A.BILL_K && c.a.ywK === 'angel' && c.a.tag === 'angel_band' && c.a.purpose === 'task' && !c.a.mock && c.a.signal), '計費：ywK＝YWAngel.BILL_K（angel）、tag angel_band、帶 signal、不帶 mock');
    t.ok(m1.every((m) => { const b = JSON.parse(m.basis); return m.gen === 'ai' && b.facts.some((f) => /正在放：《晴天》— 周杰倫/.test(f)) && b.facts.some((f) => /一起聽的：你、江嶼、夏棠、林深/.test(f)); }), '每一句 gen=ai，根據寫正在放的歌、歌手、一起聽的有誰');
    t.ok(JSON.parse(m1.find((m) => m.author === 'c_b').basis).facts.some((f) => /在「一起聽」聽過這首/.test(f)), '夏棠以前和你一起聽過《晴天》：根據裡照實寫');
    const sys = calls[1].a.system;
    t.ok(/正在放：《晴天》— 周杰倫/.test(sys) && /一起聽的：使用者、江嶼、夏棠、林深/.test(sys) && /江嶼：/.test(sys) && /只能提正在放的這首/.test(sys) && /適合所有年齡/.test(sys), '提示：正在放的歌、一起聽的人、剛才別人說的話、只提這首、全年齡', sys.slice(0, 300));
    t.eq(R.get(D, id).msgs.filter((m) => m.gen === 'ai').every((m) => m.genLabel === 'AI 生成' && /^根據：/.test(m.basis)), true, '畫面拿到的每一則：「AI 生成」＋「根據：…」');
    // 換下一首：重新算
    gapB(); const n1 = await bandStep(D, id, 33894312, 12);
    t.ok(n1.made === 1 && n1.session.song.title === '情非得已' && n1.session.song.said === 1, '換到下一首：這首重新算（1/3）');
    t.eq(calls[3].who, 'c_a', '下一首由最久沒說話的先（江嶼）');
    t.eq(R.bandStatus(D, id).day.used, 4, '今天用了 4 次');
  }

  t.section('音樂房（F3）：只放歌單裡的網易雲歌曲；看不見、只記聽到哪裡都不呼叫模型；暫停、關掉模型、安靜時段、上限、沒有模型、睡著都照實說');
  {
    const { D, db, calls, L, id } = mkBand();
    t.eq((await bandStep(D, id, 186016, 20)).status, 409, '還沒開始：409');
    R.bandStart(D, id, { cast: ['c_a', 'c_b'] });
    t.eq((await bandStep(D, id, 999, 20)).status, 400, '不在歌單裡的歌：400（只放歌單裡的網易雲歌曲）');
    const h = await R.bandStep(D, id, { song: { ncm: 186016 }, pos: 30, visible: false });
    t.ok(h.why === 'hidden' && calls.length === 0 && h.session.played.length === 0, '看不見（visible 不是 true）：不呼叫、不記');
    const only = await bandStep(D, id, 186016, 30, { only: 'heard' });
    t.ok(only.heard && calls.length === 0 && only.session.played.length === 1, '只記聽到哪裡（only:heard）：不呼叫模型，記成真的放過');
    const short = mkBand(); R.bandStart(short.D, short.id, { cast: ['c_a', 'c_b'] });
    await R.bandStep(short.D, short.id, { song: { ncm: 186016 }, pos: 3, visible: true, only: 'heard' });
    t.eq(R.bandStatus(short.D, short.id).session.played.length, 0, '播不到 10 秒的不算放過');
    A.setCfg(db, { freq: 'off' });
    const p1 = await bandStep(D, id, 186016, 40);
    t.ok(p1.why === 'paused' && p1.notice.acts.includes('angel') && calls.length === 0, '生成暫停：paused、不呼叫');
    db.setSetting('yw:pauseAll', { at: 1 });
    t.eq((await bandStep(D, id, 186016, 41)).why, 'paused-all', '暫停所有自主活動：paused-all（按鈕到「誰可以主動找你」）');
    db.setSetting('yw:pauseAll', null); A.setCfg(db, { freq: 'normal', ai: false });
    t.eq((await bandStep(D, id, 186016, 42)).why, 'ai-off', '關掉模型：ai-off');
    A.setCfg(db, { ai: true, quiet: { on: true, from: '20:00', to: '23:00' } });
    const q = await bandStep(D, id, 186016, 43);
    t.ok(q.why === 'quiet' && /20:00–23:00/.test(q.notice.text), '安靜時段：quiet，寫出時段');
    A.setCfg(db, { quiet: { on: false } });
    t.eq(R.setBandCfg(D, { dayCap: 200 }).status, 400, '每天上限不合格：400');
    R.setBandCfg(D, { dayCap: 0 });
    const off = await bandStep(D, id, 186016, 44);
    t.ok(off.why === 'band-off' && off.notice.acts.includes('band') && calls.length === 0, '每天上限 0：band-off＋「調整每天上限」');
    R.setBandCfg(D, { dayCap: 1 });
    t.eq((await bandStep(D, id, 186016, 45)).made, 1, '上限 1：第一句寫成');
    gapB();
    const dc = await bandStep(D, id, 186016, 70);
    t.ok(dc.why === 'day-cap' && calls.length === 1, '今天用完：day-cap、不再呼叫');
    T += 864e5; R.setBandCfg(D, { dayCap: 30 });
    t.eq(R.bandStatus(D, id).day.used, 0, '隔天歸零');
    const nm = mkBand({ none: { c_a: 'no-model', c_b: 'mock' } });
    R.bandStart(nm.D, nm.id, { cast: ['c_a', 'c_b'] });
    t.ok(R.bandStatus(nm.D, nm.id).why === 'no-model' && R.bandStatus(nm.D, nm.id).session.cast.every((a) => !a.talk && /還沒有可用的模型/.test(a.why)), '沒有模型、示範用的假模型：狀態照實說，每位標「還沒有可用的模型」');
    const r0 = await bandStep(nm.D, nm.id, 186016, 20);
    t.ok(r0.why === 'no-model' && nm.calls.length === 0 && bandMsgs(nm.db, nm.id).length === 0, '沒有模型：0 句、0 次呼叫（沒有範本句）');
    t.eq(R.bandStatus(nm.D, nm.id).day.used, 0, '沒有呼叫就不算次數');
    const one = mkBand({ none: { c_b: 'no-model' } });
    R.bandStart(one.D, one.id, { cast: ['c_a', 'c_b'] });
    await bandStep(one.D, one.id, 186016, 20); T += R.BAND.gap + 1000;
    const r1 = await bandStep(one.D, one.id, 186016, 50);
    t.ok(r1.why === 'no-model' && one.calls.length === 1 && one.calls[0].who === 'c_a', '只有一位有模型：那位說完，另一位不替 TA 說話');
    const zz = mkBand();
    R.bandStart(zz.D, zz.id, { cast: ['c_a', 'c_b'] });
    zz.db.run("UPDATE an_accounts SET habit = ? WHERE id IN ('c_a','c_b')", JSON.stringify({ sleep: 'always' }));
    const az = await bandStep(zz.D, zz.id, 186016, 20);
    t.ok(az.why === 'asleep' && zz.calls.length === 0, '一起聽的角色都睡了：asleep、不呼叫');
    const bl = mkBand();
    R.bandStart(bl.D, bl.id, { cast: ['c_a', 'c_b'] });
    bl.db.run("INSERT INTO an_blocks(target, kind, created_at) VALUES('c_a','mute',1)");
    R.mute(bl.D, bl.id, 'c_b', true);
    const sb = await bandStep(bl.D, bl.id, 186016, 20);
    t.ok(sb.why === 'silent' && bl.calls.length === 0, '靜音的、在這裡被禁言的：都不說話（silent）');
  }

  t.section('音樂房（F3）：驗收、失敗、寫到一半離開或暫停、很難受的話');
  {
    const { D, db, calls, L, id } = mkBand();
    R.bandStart(D, id, { cast: ['c_a', 'c_b', 'c_c'] });
    L.reply['*'] = JSON.stringify({ text: '這首讓我想到《七里香》' });
    const st = await bandStep(D, id, 186016, 20);
    t.ok(st.why === 'rejected' && bandMsgs(db, id).length === 0 && st.notice.acts.includes('retry'), '提到別首歌：不收（rejected）');
    gapB(); L.reply['*'] = '不雅的話';
    t.eq((await bandStep(D, id, 186016, 45)).why, 'rejected', '不適合的內容：不收');
    gapB(); L.reply['*'] = '晴天的前奏一出來，我就想把窗戶打開';
    const plain = await bandStep(D, id, 186016, 70);
    t.ok(plain.made === 1 && bandMsgs(db, id)[0].text === '晴天的前奏一出來，我就想把窗戶打開', '模型回了一句純文字（沒包 JSON）：照收');
    gapB(); L.reply['*'] = '{"lines":[1]}';
    const fmt = await bandStep(D, id, 33894312, 20);
    t.ok(fmt.why === 'held' && fmt.notice.title === '角色這句沒有說成', '格式不對：held，照實說');
    gapB(); L.reply['*'] = async () => { throw Object.assign(new Error('額度用完了'), { status: 402 }); };
    const q402 = await bandStep(D, id, 33894312, 45);
    t.ok(q402.why === 'held' && q402.fail && q402.fail.kind, '模型出錯：held，用 ANGEL 的 failOf 分類', q402.fail);
    gapB(); delete L.reply['*'];
    const ctl = new AbortController();
    L.during = async () => { ctl.abort(); };
    const ab = await bandStep(D, id, 33894312, 70, { signal: ctl.signal, force: true });
    const n0 = bandMsgs(db, id).length;
    t.ok(ab.why === 'cancelled' && n0 === 1, '寫到一半你離開了（請求取消）：一句都不存', ab.why);
    gapB();
    L.during = async () => { A.setCfg(db, { freq: 'off' }); };
    const pz = await bandStep(D, id, 33894312, 95, { force: true });
    t.ok(pz.why === 'paused' && bandMsgs(db, id).length === n0, '寫的期間你按了暫停：不存');
    A.setCfg(db, { freq: 'normal' }); gapB();
    L.during = async () => { R.bandEnd(D, id, {}); };
    const en = await bandStep(D, id, 33894312, 120, { force: true });
    t.ok(en.status === 409 && bandMsgs(db, id).length === n0, '寫的期間結束了這一段：不存（409）');
    L.during = null;
    const cr = mkBand();
    R.bandStart(cr.D, cr.id, { cast: ['c_a', 'c_b'] });
    R.say(cr.D, cr.id, { text: '我不想活了' });
    const cx = await bandStep(cr.D, cr.id, 186016, 20);
    t.ok(cx.why === 'crisis' && cr.calls.length === 0, '你剛說了讓人擔心的話：角色不接話（crisis）');
    const ur = mkBand();
    R.bandStart(ur.D, ur.id, { cast: ['c_a', 'c_b'] });
    R.say(ur.D, ur.id, { text: '這首好適合下雨天 https://evil.example/x' });
    await bandStep(ur.D, ur.id, 186016, 20);
    t.ok(/這首好適合下雨天 （連結）/.test(ur.calls[0].a.system) && !/evil\.example/.test(ur.calls[0].a.system), '你在房間說的話帶進提示前先過 userText（網址換成「（連結）」）');
  }

  t.section('音樂房（F3）：結束時每位角色各寫一筆一起聽的紀錄，只有真的放過的歌；沒放過就不寫；上一段沒結束，開新的一段時先寫成紀錄');
  {
    const { D, db, logs, id } = mkBand();
    R.bandStart(D, id, { cast: ['c_a', 'c_b', 'c_c'] });
    await bandStep(D, id, 186016, 30); gapB();
    await bandStep(D, id, 186016, 90, { only: 'heard' });
    R.say(D, id, { text: '這首我也喜歡' });
    await R.bandStep(D, id, { song: { ncm: 33894312 }, pos: 4, visible: true, only: 'heard' });   // 只放了 4 秒就換掉
    const e = R.bandEnd(D, id, { song: { ncm: 33894312 }, pos: 5 });
    t.eq(logs.length, 3, '3 位角色各寫一筆');
    t.eq(logs.map((l) => l.cid).sort(), ['c_a', 'c_b', 'c_c'], '每位一筆，不重複');
    t.ok(logs.every((l) => l.songs.length === 1 && l.songs[0] === '晴天'), '只寫真的放過的歌（《情非得已》只放了 5 秒，不算）', logs.map((l) => l.songs));
    t.ok(logs.every((l) => l.minutes === 2 && /深夜暗房電台/.test(l.where) && l.with.length === 2 && !l.with.includes(db.get("SELECT name FROM an_accounts WHERE id = ?", l.cid).name)), '分鐘數照聽到的秒數算、寫在哪裡一起聽、一起的還有誰（不含自己）', logs[0]);
    const la = logs.find((l) => l.cid === 'c_a');
    t.ok(la.chat.some((x) => x.k === 'me' && x.t === '這首我也喜歡') && la.chat.filter((x) => x.k === 'them').length === 1, '聊天：你說的話＋這位角色自己說的那句');
    t.ok(e.logged.length === 3 && e.songs.join() === '晴天' && !R.bandStatus(D, id).session.on, '回報寫了誰、這一段結束');
    t.ok(!R.get(D, id).room.here.some((p) => p.id === 'c_b' || p.id === 'me'), '結束後一起聽的角色和你離開在場名單');
    t.ok(R.bandEnd(D, id, {}).duplicate && logs.length === 3, '再按一次結束：不重寫');
    const z = mkBand();
    R.bandStart(z.D, z.id, { cast: ['c_a', 'c_b'] });
    const ez = R.bandEnd(z.D, z.id, {});
    t.ok(z.logs.length === 0 && ez.logged.length === 0 && ez.skipped.every((x) => x.why === 'none'), '一首都沒放過：不寫紀錄，照實回 none');
    const pv = mkBand();
    R.bandStart(pv.D, pv.id, { cast: ['c_a', 'c_b'] });
    await R.bandStep(pv.D, pv.id, { song: { ncm: 186016 }, pos: 60, visible: true, only: 'heard' });
    const again = R.bandStart(pv.D, pv.id, { cast: ['c_b', 'c_c'] });
    t.ok(pv.logs.length === 2 && again.prev && again.prev.logged.length === 2 && again.session.cast.map((a) => a.id).join() === 'c_b,c_c', '上一段沒結束就開新的一段：先把上一段寫成紀錄');
    const bk = mkBand();
    R.bandStart(bk.D, bk.id, { cast: ['c_a', 'c_b'] });
    await R.bandStep(bk.D, bk.id, { song: { ncm: 186016 }, pos: 60, visible: true, only: 'heard' });
    bk.db.run("INSERT INTO an_blocks(target, kind, created_at) VALUES('c_b','block',1)");
    const eb = R.bandEnd(bk.D, bk.id, {});
    t.ok(bk.logs.length === 1 && eb.skipped.some((x) => x.id === 'c_b' && x.why === 'gone'), '一起聽的期間封鎖了：那位不寫紀錄');
    t.ok(R.fmStatus(bk.D, bk.id).picks.length === 2, '一起聽之後電台的歌單還在（cfgOf 保留 band、fm）');
  }

  t.section('原創合聽：核對曲序、當次授權、私聊隔離、只記錄確實聽過的歌');
  {
    const ensemble=()=>{
      const room=mkBand(),{D,id,db}=room;
      const opts={v:1,op:'review',cast:['c_a','c_b'],tracks:['pool','rain'],limit:3,remember:false};
      D.current=()=>true;
      D.voice=who=>({name:db.get('SELECT name FROM an_accounts WHERE id=?',who).name,tone:'常用疊字',stamp:'機密'});
      D.canGenerate=()=>true;
      let songs=0;
      D.songsFor=()=>{songs++;return []};
      const preview=(extra={})=>R.bandOriginal(D,id,{...opts,...extra});
      const start=token=>R.bandOriginal(D,id,{v:1,op:'start',token});
      const play=(extra={})=>{
        const next=preview(extra);
        const result=start(next.token);
        t.ok(result.started&&next.token,'從核對開始合聽');
        T+=48e3;
        const ref=result.session.original.ref,permit=result.permit;
        return {...result,ref,step:(score='pool',o={})=>R.bandStep(D,id,{ref,permit,song:{score},visible:true,pos:12,...o}),
          end:(o={})=>R.bandEnd(D,id,{ref,...o})};
      };
      return {...room,preview,start,play,songs:()=>songs};
    };
    const e=ensemble(),{id,D,calls,db,L}=e;
    t.eq(R.bandStatus(D,id).originals.length,9,'共用九首原創曲');
    for(const invalid of [{v:2},{limit:-1},{limit:5},{limit:1.5},{remember:1},{chat:'X'},{cast:['c_a','c_a']},
        {tracks:['rain','rain']},{tracks:[]},{tracks:['constructor']},{tracks:['1']},{tracks:['pool',{ncm:1}]}])
      t.eq(e.preview(invalid).status,400,'僅接受核對欄位及不同的原創曲');
    t.eq(e.preview({cast:['c_a','npc:lin']}).status,409,'不能選陌生帳號');
    t.eq(e.preview({cast:['c_a','me']}).status,409,'不能以本人發言');
    const old=e.preview();
    t.ok(old.token&&old.members[0].profile.tone==='常用疊字'&&old.members[0].model.model==='mA'&&
      !JSON.stringify(old).includes('機密')&&!calls.length,'無推論預覽，保留語氣、曲序與實際模型');
    L.models.c_a='another';
    t.eq(e.start(old.token).status,409,'換過模型需重新核對');
    L.models.c_a='mA';
    t.eq(e.start(old.token).status,409,'確認只用一次');
    const p=e.play();
    t.ok(p.permit&&p.queue.map(x=>x.score).join()==='pool,rain'&&!JSON.stringify(p.session).includes(p.permit),'只有開始回傳當次授權，原曲不走外部歌單');
    t.eq(e.preview().status,409,'不重開、不結束別場');
    t.eq(R.bandStart(D,id,{cast:['c_a','c_b']}).status,409,'舊介面不會覆蓋進行中的原創場次');
    t.eq((await p.step('paper')).status,400,'未選的歌不能交給模型');
    t.eq((await p.step('rain',{pos:51})).status,400,'不能超過曲長');
    t.eq((await p.step('pool',{pos:42})).why,'ending','最後幾秒不再派新短評');
    t.eq((await p.step('pool',{pos:1})).why,'early','開始十秒內不生成');
    t.eq((await p.step('pool',{visible:false})).why,'hidden','背景不生成');
    t.eq((await p.step('pool',{permit:'not-confirmed'})).why,'review','從存檔無法延續生成授權');
    t.eq((await p.step('pool',{song:{ncm:186016}})).status,400,'外部歌單不混入合聽');
    t.eq((await p.step('pool',{ref:'other'})).status,409,'舊場次不能操作');
    t.eq(calls.length,0,'尚未呼叫模型');
    R.say(D,id,{author:'me',text:'私密留言'});
    const first=await p.step();
    t.ok(first.made===1&&first.msg.genLabel==='AI 生成'&&first.session.song.score==='pool','採用一次當前角色的短評');
    const sys=calls[0].a.system;
    t.ok(calls[0].a.ywDistinct&&/常用疊字/.test(sys)&&/潮池倒影/.test(sys)&&/緩慢浮起/.test(sys)&&
      !/小雨|私密留言|深夜暗房|夏棠|機密/.test(sys)&&!e.songs(),'不帶收聽歷史、房名、使用者資料、房間私訊或不同成員的個資');
    t.eq((await p.step()).why,'gap','兩句之間要有間隔');
    gapB();const second=await p.step();
    t.ok(second.made===1&&calls[1].who==='c_b'&&calls[1].a.system.includes(first.msg.text),'只接同首已發表的短評');
    gapB();const third=await p.step('rain');
    t.ok(third.made===1&&!calls[2].a.system.includes(first.msg.text),'換曲不帶前首發言');
    gapB();t.eq((await p.step('pool')).why,'song-done','回播也不重置每角色上限');
    t.eq((await p.step('rain')).why,'budget','受當場預算限制');
    t.eq(p.end({ref:'other'}).status,409,'延遲結束不能關掉當前場次');
    t.eq(p.end().songs,['潮池倒影','雨巷散步'],'總結是實際放過的曲目');
    t.ok(!e.logs.length&&!R.bandStatus(D,id).session.played.length&&e.songs()===0,'未勾選不寫入記憶或歷史，結束後清除場次');
    const solo=ensemble(),quiet=solo.play({limit:0,remember:true});
    t.ok(!quiet.permit&&(await quiet.step()).why==='budget','不開啟生成，只記音樂');
    await quiet.step('rain',{pos:5,only:'heard'});
    t.eq(quiet.end().logged.length,2,'授權留下兩位角色的合聽紀錄');
    t.ok(!solo.calls.length&&solo.logs.every(m=>m.origin==='angel-fm'&&!m.chat.length&&!m.with&&m.songs.join()==='潮池倒影'),'只保留播放過十秒的曲名、來源及時間');
    t.ok(quiet.end().duplicate&&solo.logs.length===2,'結束重試不會重複記錄');
    const restore=ensemble();
    restore.D.bandIdentity=()=>1;
    const begun=restore.play({limit:0,remember:true});
    await begun.step('rain',{only:'heard'});
    restore.D.bandIdentity=()=>2;
    t.ok(!begun.end().logged.length&&!restore.logs.length,'相同 ID 的新角色不能繼承舊場次');
    for(const change of ['account','role','model','cap','end','blocked','pause']){
      const r=ensemble(),s=r.play();
      r.L.during=async()=>{
        if(change==='account')r.D.current=()=>false;
        if(change==='role')r.D.voice=()=>null;
        if(change==='model')r.L.models.c_a='other';
        if(change==='cap')R.setBandCfg(r.D,{dayCap:0});
        if(change==='end')s.end();
        if(change==='blocked')r.db.run("INSERT INTO an_blocks(target,kind,created_at) VALUES('c_a','block',1)");
        if(change==='pause')r.D.canGenerate=()=>false;
      };
      const line=await s.step();
      t.ok(!line.made&&r.calls.length===1&&!bandMsgs(r.db,r.id).length,'生成中變更即丟棄 '+change);
    }
  }

  t.section('音樂房（F3）：路由、ywListenLogDo 和 /api/listen/log 同一個、畫面（離開就停、只在歌在放時問、沒有 setInterval、沒有他／她）');
  {
    const app = fs.readFileSync(path.join(t.root, 'index.app.js'), 'utf8');
    const blk = app.slice(app.indexOf('function ywAnRoomApp('), app.indexOf('/* ===================== ANGEL.NET 2 結束'));
    for (const r of ['t.get("/api/an/band/cfg"', 't.post("/api/an/band/cfg"', 't.get("/api/an/rooms/:id/band"', 't.post("/api/an/rooms/:id/band"', 't.post("/api/an/rooms/:id/band/step"', 't.post("/api/an/rooms/:id/band/end"']) t.ok(blk.includes(r), '路由 ' + r);
    t.ok(/const band = \(D\) => \(fm\(D\), D\.listenLog = /.test(roomRoutes.source) && /ywListenLogDo\(A, d, E\)/.test(roomRoutes.source), '音樂房用電台同一條模型的路（每位角色 D.llmFor），結束時走 ywListenLogDo');
    const sr = roomRoutes.post('rooms/:id/band/step');
    t.ok(/R\.bandStep\(band\(D\), id, \{/.test(sr) && /signal: c\.req\.raw\.signal/.test(sr), '你離開時請求取消會傳下去');
    const lr = app.slice(app.indexOf('i.post("/api/listen/log"'), app.indexOf('i.post("/api/characters/:id/block-write"'));
    t.ok(/return c\.json\(ywListenLogDo\(A, d, E\)\)/.test(lr) && lr.length < 600, '/api/listen/log 改成呼叫 ywListenLogDo（同一套寫法，一起聽照舊）');
    const fn = app.slice(app.indexOf('function ywListenLogDo('), app.indexOf('function ywListenCtx('));
    t.ok(/source: "listen"/.test(fn) && /listenHist/.test(fn) && /meta: \{ listenLog: true \}/.test(fn) && !/\.llm\b/.test(fn), 'ywListenLogDo：寫聊天室一行、listenHist、記憶 source listen；不呼叫模型');
    t.ok(/SyA\.angel_band = "ANGEL FM 音樂房"/.test(app), '用量頁有「ANGEL FM 音樂房」的名稱');
    const bs = roomSrc.slice(roomSrc.indexOf('// 音樂房（F3）：在電台'));
    t.ok(bs.length > 3000 && !/Math\.random|templates/.test(bs), '音樂房這一段沒有範本句、沒有亂數');
    t.ok(!/[他她]/.test((bs.match(/'[^'\n]*'/g) || []).join('')), '音樂房的文字沒有他／她');
    const ui = fs.readFileSync(path.join(t.root, 'os/angel/an-fm.js'), 'utf8'), bu = ui.slice(ui.indexOf('ANGEL FM · 音樂房（F3'));
    t.ok(bu.length > 3000 && /AN\.band = \{/.test(bu) && /data-a="band-open"/.test(ui), '畫面：電台頁有「和角色一起聽」，音樂房在 an-fm.js 檔尾');
    t.ok(!/setInterval/.test(bu) && /addEventListener\('timeupdate', onTime\)/.test(bu) && /a\.paused \|\| !x\.playing/.test(bu), '只靠 audio 的 timeupdate 問：歌停了就不會再問，沒有 setInterval');
    const halt = bu.slice(bu.indexOf('function halt('), bu.indexOf('function leave('));
    t.ok(/x\.req\.abort\(\)/.test(halt) && /x\.ctl\.abort\(\)/.test(halt) && /a\.pause\(\)/.test(halt) && /clearTimeout/.test(halt), '停：取消說話的請求和網易雲的請求、停聲音、清計時');
    const lv = bu.slice(bu.indexOf('function leave('), bu.indexOf('function check('));
    t.ok(/removeAttribute\('src'\)/.test(lv) && /\/band\/end/.test(lv), '離開：放掉音檔、送「結束」（每位角色寫紀錄）');
    for (const ev of ['visibilitychange', 'wos:shown', 'wos:hidden', 'wos:covered', 'wos:uncovered']) t.ok(bu.includes("'" + ev + "'"), '音樂房跟著 ' + ev + ' 停或接著放');
    t.ok(/window\.addEventListener\('pagehide', leave\)/.test(bu) && /AN\.room\.stopAll = function \(why\) \{ prevStop\(why\); if \(why === 'tab' \|\| why === 'leave'\) leave\(\); \}/.test(bu), 'pagehide、換分頁都離開');
    t.ok(/YWNcmClient/.test(bu) && /C\.playurl\(so\.ncm/.test(bu) && /不換別首/.test(bu) && !/\.mp3['"]/.test(bu), '歌用網易雲用戶端放歌單裡的歌；放不了照實說，不換別首、沒有替代音檔');
    for (const k of ['angel', 'band', 'pause', 'ai', 'retry']) t.ok(new RegExp('\\b' + k + ": \\['").test(bu), 'notice 的按鈕代號 ' + k + ' 有對應的動作');
    t.ok(!/[他她]/.test((bu.match(/'[^'\n]*'/g) || []).join('').replace(/其他/g, '')), '音樂房畫面上的字沒有他／她');
  }
};
