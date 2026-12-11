/* 餘溫跑團大廳 —— AI 主持人（os/trpg-gm.js）
 *
 * 只負責「組提示詞」和「讀回覆」，不呼叫網路（呼叫由 trpg.js 走 POST /api/ai/design，用使用者自己的 AI 與額度）。
 *   system(mod, sess)     主持人的系統提示：規則、安全設定、劇透政策、輸出格式（模組的劇透只放在這裡，不會出現在玩家畫面）
 *   prompt(mod, sess, act) 這一輪：目前場景（含 GM 筆記）、已找到的線索、隊伍狀態、最近的紀錄、玩家的行動
 *   parse(text, mod, sess) 把 AI 的回覆讀成 { narration, party, npc, check, clues, scene, effects, choices, ending }；
 *                          不合法的 id 一律丟掉，AI 回覆不是 JSON 也能把整段當成旁白
 *   improv(opts) / parseModule(text) 即興冒險：請 AI 寫一份同格式的模組，再交給 TRPGModules.clean 檢查
 *
 * 骰子永遠由程式擲（trpg-rules.js），AI 只能「要求檢定」，不能自己決定點數。
 */
(function (G) {
  'use strict';
  var R = G.TRPGRules || (typeof require === 'function' ? require('./trpg-rules.js') : null); // eslint-disable-line no-undef

  var STYLES = {
    gentle: '溫柔細膩：多描寫氣味、光線、角色的心情；失敗也溫柔地推進故事。',
    strict: '嚴謹公正：照規則走，線索要靠調查得到，不放水但會給提示。',
    drama: '戲劇張力：節奏快、場面大，NPC 情緒鮮明，關鍵時刻製造懸念。',
    funny: '輕鬆幽默：保持模組氣氛的前提下，讓角色互動有趣、偶爾吐槽。'
  };
  var SAFE = { blood: '血腥描寫', bug: '蟲', choke: '窒息', loss: '親人過世', stalk: '跟蹤騷擾', selfharm: '自傷', horror: '強烈驚嚇', abuse: '虐待' };

  function cut(s, n) { s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n) + '…' : s; }
  function attrLine(c) { var a = c.attrs || {}; return R.ATTRS.map(function (x) { var v = a[x.id] || 0; return x.zh + (v >= 0 ? '+' : '') + v; }).join(' '); }

  function system(mod, sess) {
    var o = sess.opts || {}, rules = mod.system === 'generic' ? 'generic' : 'warmth';
    var L = [];
    L.push('你是「餘溫跑團大廳」的 AI 主持人（GM），正在用繁體中文主持 TRPG 模組《' + mod.title + '》。');
    L.push('主持風格：' + (STYLES[o.style] || STYLES.gentle));
    if (rules === 'warmth') {
      L.push('【規則：餘溫規則】需要判定時，不要自己決定成敗，而是在 check 欄位要求檢定（屬性 body 體魄／grace 靈巧／wit 洞察／heart 共感）。程式會擲 2d6＋屬性：10 以上「如願」、7～9「代價」（成功但要付出代價或取捨）、6 以下「波折」（壞事發生但故事繼續，不要卡關）。拿到檢定結果後再描寫後果。');
      L.push('只有結果不確定、而且有趣的行動才需要檢定；一般行動直接描寫。一次最多一個檢定。');
    } else {
      L.push('【規則：通用】由你自己判斷結果；真的需要運氣時才在 check 要求檢定。');
    }
    L.push('【劇透政策】下面的真相、NPC 祕密、GM 筆記只給你看。玩家沒有查到之前，不要說出來，也不要暗示得太明顯；用場景描寫和 NPC 反應引導。');
    L.push('【模組真相】' + cut(mod.truth, 2400));
    if (mod.npcs.length) L.push('【NPC】\n' + mod.npcs.map(function (n) { return '- ' + n.id + '｜' + n.name + '（' + n.role + '）外觀：' + cut(n.look, 80) + '；說話：' + cut(n.voice, 50) + '；祕密：' + cut(n.secret, 160); }).join('\n'));
    if (mod.clues.length) L.push('【線索一覽（id｜名稱｜內容）】玩家真的查到時，把 id 放進 clues。\n' + mod.clues.map(function (c) { return '- ' + c.id + '｜' + c.name + '｜' + cut(c.text, 120); }).join('\n'));
    L.push('【場景】\n' + mod.scenes.map(function (s) { return '- ' + s.id + '｜' + s.name + (s.end ? '（最終場景）' : '') + (s.exits && s.exits.length ? '；可前往：' + s.exits.map(function (x) { return x.to; }).join('、') : ''); }).join('\n'));
    L.push('【結局】\n' + mod.endings.map(function (e) { return '- ' + e.id + '｜' + e.name + '（' + e.kind + '）' + cut(e.text, 140); }).join('\n'));
    var party = sess.party || [];
    L.push('【隊伍】\n' + party.map(function (c) {
      return '- ' + c.name + (c.kind === 'ai' ? '（AI 隊友，由你扮演）' : '（玩家）') + '｜' + (c.title || '冒險者') + '｜' + attrLine(c) + (c.tags && c.tags.length ? '｜特長：' + c.tags.join('、') : '') +
        (c.persona ? '｜個性：' + cut(c.persona, 80) : '') + (c.kind === 'ai' && c.goal ? '｜私人目標（不要直接說出）：' + cut(c.goal, 80) : '') + (c.kind === 'ai' && c.secret ? '｜祕密（時機對了才透露）：' + cut(c.secret, 80) : '');
    }).join('\n'));
    if (o.watch) L.push('【全 AI 演出】這一團沒有真人玩家，所有隊員都由你扮演；每一輪讓隊員自己決定行動，推進故事。');
    var lines = (o.lines || []).map(function (k) { return SAFE[k] || k; }), veils = (o.veils || []).map(function (k) { return SAFE[k] || k; });
    L.push('【安全設定】絕對不要出現：' + (lines.length ? lines.join('、') : '（玩家沒有特別設定）') + '。要淡化帶過、不細寫：' + (veils.length ? veils.join('、') : '（無）') + '。不寫性內容、不寫對未成年的任何不當描寫。玩家按下「X 卡」時，立刻跳過那段內容、換個方向，不追問原因。');
    L.push('【輸出格式】只輸出一個 JSON 物件，不要有任何其他文字：\n' +
      '{"narration":"旁白（第二人稱，300 字以內，可以分段）","party":[{"name":"AI 隊友名字","say":"台詞","act":"動作"}],"npc":[{"id":"NPC id","say":"台詞"}],' +
      '"check":null 或 {"who":"角色名字","attr":"body|grace|wit|heart","why":"為什麼要檢定（一句話）","mod":0},' +
      '"clues":["這一輪玩家真的查到的線索 id"],"scene":null 或 "要切換到的場景 id","effects":[{"who":"角色名字","hp":-1,"mind":0}],' +
      '"choices":["2～4 個建議行動（玩家也可以自由輸入）"],"ending":null 或 "結局 id（只有在最終場景、故事真的結束時）",' +
      '"erosion":0（畫面上黑暗／霧氣的變化，-30～30；沒有變化就給 0）,"lose":[]（被黑暗吞沒、再也去不了的場景 id；平常給空陣列）}');
    L.push('party 只放 AI 隊友（不要替玩家說話或決定玩家的行動）；npc 只放這一輪有開口的；沒有就給空陣列。');
    return L.join('\n\n');
  }

  function sceneOf(mod, id) { return mod.scenes.filter(function (s) { return s.id === id; })[0] || mod.scenes[0]; }

  function prompt(mod, sess, act) {
    var sc = sceneOf(mod, sess.scene), L = [];
    L.push('【目前場景】' + sc.id + '｜' + sc.name + '\n描寫：' + cut(sc.read, 600) + (sc.gm ? '\nGM 筆記：' + cut(sc.gm, 500) : '') +
      (sc.spots && sc.spots.length ? '\n可調查：' + sc.spots.map(function (p) { return p.label + (p.check ? '（需要' + R.ATTR_ZH[p.check.attr] + '檢定）' : '') + (p.clue || (p.check && p.check.full && p.check.full.clue) ? '→ 線索 ' + (p.clue || p.check.full.clue) : ''); }).join('；') : '') +
      (sc.finale ? '\n結局條件：' + sc.finale.map(function (f) { return f.label + ' → ' + f.ending + (f.need && f.need.length ? '（需要 ' + f.need.join('、') + '）' : ''); }).join('；') : ''));
    var found = sess.clues || [];
    L.push('【已找到的線索】' + (found.length ? found.join('、') : '還沒有'));
    if (sess.ero || (sess.lost && sess.lost.length)) L.push('【畫面】黑暗／霧氣 ' + (sess.ero || 0) + '/100' + (sess.lost && sess.lost.length ? '；已經被吞沒、去不了的場景：' + sess.lost.join('、') : ''));
    L.push('【隊伍狀態】' + (sess.party || []).map(function (c) { return c.name + ' 體力 ' + c.hpNow + '/' + c.hp + '、心神 ' + c.mindNow + '/' + c.mind + '、餘溫 ' + c.warmth; }).join('；'));
    var log = (sess.log || []).filter(function (x) { return x.k !== 'sys'; }).slice(-14);
    if (log.length) L.push('【最近發生的事】\n' + log.map(function (x) { return (x.who ? x.who + '：' : '') + cut(x.text, 220); }).join('\n'));
    L.push('【這一輪】' + act);
    L.push('請照輸出格式回一個 JSON。');
    return L.join('\n\n');
  }

  /** 從回覆裡挖出第一個完整的 JSON 物件（容忍 ```json 包裝、前後多餘文字） */
  function extractJSON(text) {
    var s = String(text || ''), i = s.indexOf('{');
    while (i >= 0) {
      var depth = 0, inStr = false, esc = false;
      for (var j = i; j < s.length; j++) {
        var ch = s[j];
        if (inStr) { if (esc) esc = false; else if (ch === '\\') esc = true; else if (ch === '"') inStr = false; continue; }
        if (ch === '"') inStr = true; else if (ch === '{') depth++; else if (ch === '}') { depth--; if (!depth) { try { return JSON.parse(s.slice(i, j + 1)); } catch (e) { break; } } }
      }
      i = s.indexOf('{', i + 1);
    }
    return null;
  }
  function str(v, n) { return String(v == null ? '' : v).trim().slice(0, n); }

  function parse(text, mod, sess) {
    var o = extractJSON(text), out = { narration: '', party: [], npc: [], check: null, clues: [], scene: null, effects: [], choices: [], ending: null, erosion: 0, lose: [], raw: !o };
    if (!o) {
      var t = String(text || ''), cut = /"narration"\s*:\s*"((?:[^"\\]|\\.)*)/.exec(t);
      // 回覆被截斷（JSON 沒寫完）：救回已經寫好的旁白，不要把半截 JSON 秀給玩家
      if (cut) { var nar = cut[1].replace(/\\$/, ''); try { nar = JSON.parse('"' + nar + '"'); } catch (e) { nar = nar.replace(/\\n/g, '\n').replace(/\\"/g, '"'); } out.narration = str(nar, 1500); if (out.narration && !/[。！？…」』）.!?]$/.test(out.narration)) out.narration += '……'; out.cut = true; }
      else if (/^\s*(```[a-z]*\s*)?\{/.test(t)) { out.narration = ''; out.cut = true; }
      else out.narration = str(t.replace(/```[a-z]*|```/g, ''), 1500);
      if (!out.narration && out.cut) out.narration = '（主持人的回覆斷掉了，請再說一次你想做什麼。）';
      return out;
    }
    out.narration = str(o.narration || o.text || '', 1500);
    var names = (sess.party || []).map(function (c) { return c.name; }), aiNames = (sess.party || []).filter(function (c) { return c.kind === 'ai'; }).map(function (c) { return c.name; });
    (Array.isArray(o.party) ? o.party : []).slice(0, 6).forEach(function (p) { if (p && aiNames.indexOf(p.name) >= 0 && (p.say || p.act)) out.party.push({ name: p.name, say: str(p.say, 300), act: str(p.act, 200) }); });
    var npcIds = mod.npcs.map(function (n) { return n.id; });
    (Array.isArray(o.npc) ? o.npc : []).slice(0, 6).forEach(function (p) {
      if (!p || !p.say) return;
      var id = npcIds.indexOf(p.id) >= 0 ? p.id : (mod.npcs.filter(function (n) { return n.name === p.id || n.name === p.name; })[0] || {}).id;
      if (id) out.npc.push({ id: id, say: str(p.say, 300) });
    });
    if (o.check && typeof o.check === 'object' && R.ATTR_ZH[o.check.attr]) {
      var who = names.indexOf(o.check.who) >= 0 ? o.check.who : (names[0] || '');
      out.check = { who: who, attr: o.check.attr, why: str(o.check.why, 120), mod: Math.max(-2, Math.min(2, Math.round(+o.check.mod) || 0)) };
    }
    var clueIds = mod.clues.map(function (c) { return c.id; });
    (Array.isArray(o.clues) ? o.clues : []).forEach(function (c) { if (clueIds.indexOf(c) >= 0 && out.clues.indexOf(c) < 0 && (sess.clues || []).indexOf(c) < 0) out.clues.push(c); });
    var sceneIds = mod.scenes.map(function (s) { return s.id; });
    if (o.scene && sceneIds.indexOf(o.scene) >= 0 && o.scene !== sess.scene && (sess.lost || []).indexOf(o.scene) < 0) out.scene = o.scene;
    (Array.isArray(o.effects) ? o.effects : []).slice(0, 6).forEach(function (e) {
      if (!e || names.indexOf(e.who) < 0) return;
      var hp = Math.max(-4, Math.min(4, Math.round(+e.hp) || 0)), mind = Math.max(-4, Math.min(4, Math.round(+e.mind) || 0));
      if (hp || mind) out.effects.push({ who: e.who, hp: hp, mind: mind });
    });
    out.choices = (Array.isArray(o.choices) ? o.choices : []).map(function (c) { return str(c, 60); }).filter(Boolean).slice(0, 4);
    var endIds = mod.endings.map(function (e) { return e.id; }), cur = sceneOf(mod, out.scene || sess.scene);
    if (o.ending && endIds.indexOf(o.ending) >= 0 && cur && cur.end) out.ending = o.ending;
    out.erosion = Math.max(-30, Math.min(30, Math.round(+o.erosion) || 0));
    // 不能把「現在所在的場景」或「要切換過去的場景」或結局場景吞掉，否則會卡關
    out.lose = (Array.isArray(o.lose) ? o.lose : []).filter(function (id, i, a) { var sc = sceneIds.indexOf(id) >= 0 && sceneOf(mod, id); return sc && !sc.end && id !== sess.scene && id !== out.scene && a.indexOf(id) === i && (sess.lost || []).indexOf(id) < 0; }).slice(0, 3);
    if (!out.narration && !out.party.length && !out.npc.length) out.narration = '（主持人想了一下……）';
    return out;
  }

  // ───────── 即興冒險：請 AI 寫一份模組 ─────────
  var GENRES = ['奇幻', '懸疑', '童話', '校園怪談', '蒸氣龐克', '科幻', '武俠', '日常溫馨', '輕恐怖', '冒險尋寶'];
  function improv(o) {
    o = o || {};
    var sys = '你是 TRPG 模組作家，用繁體中文寫原創的短篇跑團模組。不要模仿或引用任何現有作品、角色或商標。全年齡、不寫性內容、不寫血腥細節。只輸出 JSON。';
    var p = '請寫一份原創模組，條件：\n類型：' + (o.genre || '奇幻') + '\n氣氛：' + (o.tone || '溫柔、有一點神祕') + '\n長度：' + (o.minutes || 45) + ' 分鐘左右、' + (o.scenes || 4) + ' 個場景\n玩家人數：1～4\n' + (o.idea ? '玩家的點子：' + cut(o.idea, 200) + '\n' : '') +
      '\n格式（只輸出這個 JSON）：\n{"title":"","blurb":"給玩家看的簡介（不劇透）","hook":"開場朗讀","tone":"","genre":[""],"warn":[""],"cover":{"hue":0-359,"motif":"book|clock|key|moon|rose|teacup|gear|candle|star|sword"},' +
      '"truth":"完整真相（給主持人）","npcs":[{"id":"n1","name":"","role":"","look":"","voice":"","secret":""}],"clues":[{"id":"c1","name":"","text":""}],' +
      '"scenes":[{"id":"s1","name":"","art":"library|archive|clocktower|study|storm|garden|tea|maze|clock|forest|city|cave|sea|night|train|platform|window","mood":"night|day|fog|red|warm|dark（車廂、月台、車窗才用得到）","motif":"","read":"場景描寫","gm":"GM 筆記","npcs":["n1"],' +
      '"spots":[{"id":"p1","label":"可調查的地方","text":"直接得到的描寫","clue":"c1"},{"id":"p2","label":"","check":{"attr":"body|grace|wit|heart","why":"","full":{"text":"","clue":"c2"},"cost":{"text":"","clue":"c2","mind":-1},"miss":{"text":"","hp":-1}}}],' +
      '"exits":[{"label":"","to":"s2","need":[]}]}],\n"endings":[{"id":"e1","name":"","kind":"best|normal|bad","text":""}]}\n' +
      '規則：最後一個場景要有 "end":true 和 "finale":[{"label":"選項","ending":"e1","need":["需要的線索 id"],"hint":"條件不夠時的提示"}]，至少一個不需要線索的選項；每個非最終場景都要有 exits；線索 6～9 條、結局 2～3 個。';
    return { system: sys, prompt: p };
  }
  function parseModule(text) { return extractJSON(text); }

  /** AI 主持的開場：朗讀完模組開頭之後，主持人接著開口（一開始就看得出是 AI 在主持） */
  var OPENING = '【開場】冒險剛開始，玩家已經看完開場朗讀和這一幕的描寫。請主持人接著開場：用 150 字以內點出一兩個可以注意的細節（不要重複已經朗讀過的句子），' +
    '讓每位 AI 隊友各用一句話打招呼或反應，在場的 NPC 可以先說一句話。最後給 3 個玩家可以做的選擇。不要替玩家角色做決定，不要給線索、不要換場景。';
  var API = { OPENING: OPENING, STYLES: STYLES, SAFE: SAFE, GENRES: GENRES, system: system, prompt: prompt, parse: parse, extractJSON: extractJSON, improv: improv, parseModule: parseModule, sceneOf: sceneOf };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else G.TRPGGM = API;
})(typeof window !== 'undefined' ? window : this);
