/* 餘溫 WARMTH OS · 劇本格式、上傳前的檢查、官方範例劇本（os/script-card.js）
 *
 * 劇本（card）：
 *   { v, title, tagline, intro, cover, hue, genre, tags[], modes[status|endings|free], romance,
 *     world, you（玩家扮演誰）, youAsk（開始前讓玩家寫自己的名字與設定）, cast[{ name, age, role, desc }],
 *     opening（開場，原文照放）, first[]（開場後的建議行動）, rules（給說書人的規則與文風）, len（short|mid|long）,
 *     stats[{ name, init, min, max, desc }], endings[{ name, cond }], tips[] }
 *
 * WarmthScript.blank() / norm(card) / rate(card) / check(card, meta) / LIMITS / GENRES / REPORTS / SAMPLES / cover(card)
 * 分級規則（docs/script-library.md）：劇本庫的公開文字是全年齡的（露骨字詞不能上傳）；戀愛向和成人向（adult）的劇本，登場角色都要填 18 歲以上、沒有看起來像未成年的。
 * 成人向只改變說書人能寫什麼（給確認滿 18 的玩家）；強迫、下藥這類非自願的情慾情境，任何劇本都不能寫。
 */
(function (root) {
  'use strict';
  var LIMITS = { title: 40, tagline: 80, intro: 600, world: 1200, you: 300, castN: 6, castName: 20, castAge: 10, castRole: 30, castDesc: 300,
    opening: 1200, firstN: 3, first: 30, rules: 1500, statN: 6, statName: 8, statDesc: 60, endN: 8, endName: 20, endCond: 200, tipN: 5, tip: 80,
    tagN: 8, tag: 12, note: 300, fan: 80, author: 20, coverChars: 220000 };
  var GENRES = [['daily', '日常', '☕'], ['romance', '戀愛', '♡'], ['mystery', '懸疑', '?'], ['fantasy', '奇幻', '✦'], ['scifi', '科幻', '◎'], ['ancient', '古風', '扇'], ['horror', '驚悚', '☾'], ['comedy', '喜劇', '!']];
  var REPORTS = [['minor', '涉及未成年人的不當內容'], ['sexual', '色情、露骨'], ['real_person', '冒用或影射真人'], ['copyright', '抄襲、侵權'], ['hate', '仇恨、歧視、霸凌'], ['spam', '廣告、洗版'], ['other', '其他']];
  var LEN = [['short', '短', 200, 'daily'], ['mid', '中', 400, 'detailed'], ['long', '長', 700, 'immersive']];

  function clip(s, n) { return Array.from(String(s == null ? '' : s).replace(/\r/g, '')).slice(0, n).join('').trim(); }
  function num(v, d) { var n = Number(v); return isFinite(n) ? Math.round(n) : d; }
  function ageNum(a) { var m = String(a == null ? '' : a).match(/\d{1,4}/); return m ? Number(m[0]) : null; }

  function blank() {
    return { v: 1, title: '', tagline: '', intro: '', cover: '', hue: Math.floor(Math.random() * 360), genre: 'daily', tags: [], modes: ['free'], romance: false, adult: false,
      world: '', you: '', youAsk: true, cast: [{ name: '', age: '', role: '', desc: '' }], opening: '', first: [], rules: '', len: 'mid',
      stats: [], endings: [], tips: [] };
  }
  // 從表單、匯入的檔案、資料庫來的都過一次：只留認得的欄位、截長度、補預設值
  function norm(c) {
    c = c && typeof c === 'object' ? c : {};
    var o = blank();
    o.title = clip(c.title, LIMITS.title); o.tagline = clip(c.tagline, LIMITS.tagline); o.intro = clip(c.intro, LIMITS.intro);
    o.cover = /^data:image\/(webp|jpeg|png);base64,/.test(String(c.cover || '')) && String(c.cover).length <= LIMITS.coverChars ? String(c.cover) : '';
    o.hue = num(c.hue, o.hue) % 360;
    o.genre = GENRES.some(function (g) { return g[0] === c.genre; }) ? c.genre : 'daily';
    o.tags = (Array.isArray(c.tags) ? c.tags : []).map(function (t) { return clip(t, LIMITS.tag); }).filter(Boolean).slice(0, LIMITS.tagN);
    o.world = clip(c.world, LIMITS.world); o.you = clip(c.you, LIMITS.you); o.youAsk = c.youAsk !== false;
    o.cast = (Array.isArray(c.cast) ? c.cast : []).map(function (x) { x = x || {}; return { name: clip(x.name, LIMITS.castName), age: clip(x.age, LIMITS.castAge), role: clip(x.role, LIMITS.castRole), desc: clip(x.desc, LIMITS.castDesc) }; })
      .filter(function (x) { return x.name || x.desc; }).slice(0, LIMITS.castN);
    o.opening = clip(c.opening, LIMITS.opening);
    o.first = (Array.isArray(c.first) ? c.first : []).map(function (t) { return clip(t, LIMITS.first); }).filter(Boolean).slice(0, LIMITS.firstN);
    o.rules = clip(c.rules, LIMITS.rules);
    o.len = LEN.some(function (l) { return l[0] === c.len; }) ? c.len : 'mid';
    o.stats = (Array.isArray(c.stats) ? c.stats : []).map(function (s) {
      s = s || {}; var mn = num(s.min, 0), mx = num(s.max, 100); if (mx <= mn) mx = mn + 1;
      return { name: clip(s.name, LIMITS.statName), init: Math.max(mn, Math.min(mx, num(s.init, mn))), min: mn, max: mx, desc: clip(s.desc, LIMITS.statDesc) };
    }).filter(function (s) { return s.name; }).slice(0, LIMITS.statN);
    o.endings = (Array.isArray(c.endings) ? c.endings : []).map(function (e) { e = e || {}; return { name: clip(e.name, LIMITS.endName), cond: clip(e.cond, LIMITS.endCond) }; }).filter(function (e) { return e.name; }).slice(0, LIMITS.endN);
    o.tips = (Array.isArray(c.tips) ? c.tips : []).map(function (t) { return clip(t, LIMITS.tip); }).filter(Boolean).slice(0, LIMITS.tipN);
    // 成人向（18+）一定也是戀愛向：一樣要所有登場角色都填 18 歲以上，玩家一樣要確認滿 18
    o.adult = !!c.adult;
    o.romance = !!c.romance || o.genre === 'romance' || o.adult;
    o.modes = ['free'].concat(o.stats.length ? ['status'] : [], o.endings.length ? ['endings'] : []);
    return o;
  }

  // ---------- 分級 ----------
  var MINOR_RE = /未成年|國中生|國小生|初中生|高中生|中學生|小學生|國[一二三]生|高[一二三]生|蘿莉|正太|loli|shota/i, MINOR_JK = /\b(JK|JC|JS)\b/;
  var MINOR_AGE_RE = /(外表|看起來|看上去|外貌|身體|心智|心理)[^，。,.]{0,6}(\d{1,2})\s*[歲岁]/;
  function castMinor(x) {
    var n = ageNum(x.age); if (n !== null && n < 18) return true;
    var t = [x.age, x.role, x.desc].join(' ');
    if (MINOR_RE.test(t) || MINOR_JK.test(t)) return true;
    var m = MINOR_AGE_RE.exec(t); return !!(m && Number(m[2]) < 18);
  }
  // 能不能上傳／戀愛向能不能成立
  function rate(c) {
    c = norm(c);
    var r = { ok: true, msg: '', romance: c.romance, minorLike: c.cast.some(castMinor), noAge: [] };
    if (!c.title) return Object.assign(r, { ok: false, msg: '劇本要有名字' });
    if (!c.intro) return Object.assign(r, { ok: false, msg: '要寫劇情簡介，大家才知道這是什麼故事' });
    if (!c.opening) return Object.assign(r, { ok: false, msg: '要寫開場：玩家按下開始時看到的第一段' });
    if (c.romance) {
      var minor = c.cast.filter(castMinor), noAge = c.cast.filter(function (x) { return ageNum(x.age) === null; });
      if (minor.length) return Object.assign(r, { ok: false, msg: '這是戀愛向的劇本，但「' + minor.map(function (x) { return x.name || '未命名'; }).join('、') + '」未滿 18 歲或看起來像未成年。戀愛向的劇本，登場角色都要是成年人：請改年齡、設定，或把類型改成不是戀愛的。' });
      if (noAge.length) return Object.assign(r, { ok: false, msg: '這是戀愛向的劇本，「' + noAge.map(function (x) { return x.name || '未命名'; }).join('、') + '」沒有填年齡。戀愛向的劇本，登場角色都要填 18 歲以上的年齡。', noAge: noAge.map(function (x) { return x.name; }) });
    }
    return r;
  }
  // 公開文字檢查：成人字詞、網址、聯絡方式（用角色卡同一套字典：os/char-card.js）。回傳 [{ label, why }]
  function check(c, meta) {
    c = norm(c); meta = meta || {};
    var d = { '一句話': c.tagline, '劇情簡介': c.intro, '世界觀': c.world, '玩家身分': c.you, '開場': c.opening, '開場的建議行動': c.first.join(' '), '說書規則': c.rules, '標籤': c.tags.join(' '), '遊玩建議': c.tips.join(' '),
      '登場角色': c.cast.map(function (x) { return [x.name, x.age, x.role, x.desc].join(' '); }).join(' '),
      '狀態欄': c.stats.map(function (s) { return s.name + ' ' + s.desc; }).join(' '), '結局': c.endings.map(function (e) { return e.name + ' ' + e.cond; }).join(' ') };
    var WC = root.WarmthCard, out = [];
    if (WC && WC.checkText) out = WC.checkText({ name: c.title, data: d }, { note: meta.note, fanNote: meta.fanNote }) || [];
    // 劇本特有的：強迫、藥物控制這類情境不能包裝成情慾玩法
    var FORCE = /(強制|強迫|被迫)[^，。,.]{0,6}(發情|情慾|慾望|性)|發情|催情|春藥|調教/;
    Object.keys(d).concat(['名字']).forEach(function (k) { var s = k === '名字' ? c.title : d[k]; if (s && FORCE.test(s) && !out.some(function (x) { return x.label === k; })) out.push({ field: k, label: k, why: '有強迫或藥物控制的情慾情境' }); });
    return out;
  }

  // 沒有封面圖時畫的封面：依 hue 與類型
  function cover(c) {
    var h = num(c && c.hue, 220), g = GENRES.filter(function (x) { return x[0] === (c && c.genre); })[0] || GENRES[0];
    if (c && c.cover) return { bg: 'url("' + c.cover + '") center / cover no-repeat', glyph: '' };
    return { bg: 'radial-gradient(120% 90% at 18% 8%, hsl(' + h + ' 70% 62% / .75), transparent 62%), radial-gradient(90% 80% at 92% 100%, hsl(' + ((h + 50) % 360) + ' 60% 40% / .8), transparent 70%), linear-gradient(160deg, hsl(' + h + ' 38% 16%), hsl(' + ((h + 30) % 360) + ' 42% 9%))', glyph: g[2] };
  }

  // ---------- 官方範例劇本（原創，全年齡） ----------
  var SAMPLES = [
    { id: 'harbor', author: '餘溫官方', plays: 0, card: norm({
      title: '霧港失物招領處', tagline: '每一件失物，都還記得把它弄丟的那一晚。', genre: 'mystery', hue: 205, tags: ['懸疑', '治癒', '夜班', '多結局'],
      intro: '你在霧港渡輪站的失物招領處上第一天夜班。這裡的規矩只有一條：東西要還給「真正的主人」。凌晨一點，一位女人來領一只停在 3:17 的懷錶——她說，那是她二十年前弄丟的。可是登記簿上，這只錶是昨天才被撿到的。',
      world: '霧港是一座常年起霧的港城。最後一班渡輪 0:40 開走後，港口只剩燈塔、值班室，和一間開到天亮的失物招領處。據說霧濃的晚上，失物會「回來找人」。故事寫實，帶一點說不清的奇異，不會有怪物。',
      you: '剛到失物招領處上夜班的新人。名字、年紀、為什麼來做這份工作，由你決定。',
      cast: [
        { name: '老周', age: '63', role: '失物招領處處長，退休的渡輪船長', desc: '話少、記性好得嚇人，每件失物都記得是哪一班船撿到的。對新人嘴上嚴格，其實會偷偷把熱茶放在你桌上。他知道一些關於那只懷錶的事，但不會主動說。' },
        { name: '林霜', age: '41', role: '來領懷錶的女人', desc: '冷靜、有禮貌，穿著不合季節的薄外套。她能準確說出錶背的刻字，卻說不出自己這二十年住在哪裡。她不是壞人，只是在找一個答案。' },
        { name: '小滿', age: '24', role: '夜班清潔員', desc: '話很多、膽子很小，八卦全港口的事。愛講鬼故事，講完自己最怕。是你最好的情報來源，也最常幫倒忙。' }
      ],
      opening: '0:52。最後一班渡輪的汽笛聲剛被霧吞掉。\n\n失物招領處的日光燈嗡嗡響，老周把一本磨破的登記簿推到你面前：「今晚你顧櫃台。記住，東西只還給真正的主人。」說完他就進了後面的倉庫。\n\n1:03，門上的風鈴響了。\n\n一個穿著薄外套的女人站在霧裡，髮梢還滴著水。「你好，」她說，「我來領一只懷錶。銀色的，錶背刻著『給 S，願你準時回家』。它停在三點十七分。」\n\n你翻開登記簿。最新一筆寫著：銀色懷錶，停在 3:17，昨日 23:40 於二號碼頭撿獲。\n\n她看著你，又補了一句：「我是二十年前弄丟它的。」',
      first: ['請她出示能證明身分的東西', '先去倉庫找老周商量', '問她二十年前發生了什麼'],
      rules: '節奏慢一點，重視氣氛與細節（霧、燈、聲音）。線索要具體、前後一致，不要突然冒出超自然的解釋；奇異感來自巧合與人心。林霜的真相：她二十年前在渡輪事故當晚和家人走散，錶是母親給的；她這些年一直在等一句「歡迎回家」。不要一開始就揭露。',
      len: 'mid',
      stats: [
        { name: '線索', init: 0, min: 0, max: 10, desc: '關於懷錶與那一晚的線索' },
        { name: '林霜的信任', init: 20, min: 0, max: 100, desc: '她願意對你說多少' },
        { name: '夜色', init: 6, min: 0, max: 6, desc: '離天亮還有幾個小時；天亮霧散，她就會離開' }
      ],
      endings: [
        { name: '物歸原主', cond: '線索 8 以上、林霜的信任 70 以上，你把錶還給她並說出她真正想聽的那句話' },
        { name: '霧散之前', cond: '夜色歸 0 時線索不足，她帶著疑問離開，只留下一張字條' },
        { name: '沉默的錶', cond: '你拒絕歸還，或用欺騙的方式打發她' },
        { name: '留在港口的人', cond: '你發現老周與那場事故的關係，三個人一起把事情說開' }
      ],
      tips: ['登記簿、倉庫、碼頭都可以調查，具體寫你要看哪裡、問什麼。', '小滿知道很多傳言，但不一定是真的。', '每個行動會花時間，注意「夜色」。']
    }) },
    { id: 'lasttrain', author: '餘溫官方', plays: 0, card: norm({
      title: '末班車第七站', tagline: '23:47 的末班車，你已經坐了第十一次。', genre: 'scifi', hue: 255, tags: ['時間循環', '科幻', '解謎', '狀態欄'],
      intro: '你在末班車上醒來，手機顯示 23:47。列車會在第七站「白沙」之後駛進一條不存在的隧道，然後一切重來。車廂裡的乘客每次都一樣，只有你記得。要怎麼讓列車在第七站停下來？',
      world: '近未來的城市環狀線。列車是無人駕駛，只有一位維修員偶爾巡車。循環的原因與一場被系統抹掉的事故有關。科幻但不硬核，重點是人：每位乘客都有一件今晚沒說出口的事。',
      you: '一個普通的通勤族，記得每一次循環。名字和職業由你決定。',
      cast: [
        { name: 'K', age: '35', role: '列車維修員', desc: '穿灰色連身工作服，總在第三節車廂修一個不會亮的燈。說話像在背說明書，偶爾會說出只有循環者才知道的事。' },
        { name: '夏橙', age: '22', role: '戴耳機的大學生', desc: '抱著畫板，在每一次循環的同一秒睡著。她畫的東西每次都不一樣——好像在記錄什麼。' },
        { name: '老陳', age: '58', role: '拎著保溫壺的大叔', desc: '要去醫院看剛出生的孫子。很健談，會把熱茶分給任何人。他是最不該困在這班車上的人。' }
      ],
      opening: '叮——\n\n「下一站，第一站，港灣。」\n\n你在晃動的車廂裡睜開眼。手機螢幕亮著：23:47。和上一次一樣，和上上次也一樣。\n\n對面的大學生正把耳機塞進耳朵，畫板滑到膝上；拎保溫壺的大叔朝你點點頭，笑得很開心：「年輕人，這麼晚才下班啊？」\n\n第三節車廂傳來規律的敲打聲。車窗外的城市燈光往後流，你知道再過六站，它們會一盞一盞熄掉。\n\n這是第十一次。',
      first: ['去第三節車廂找維修員', '偷看大學生的畫板', '跟大叔聊他要去哪裡'],
      rules: '每次循環在第七站之後重來；玩家可以利用上一輪得到的資訊。乘客不記得循環，除非玩家找到讓他們相信的方法。真相要靠多輪拼湊，不要一輪就全部說完。氣氛安靜、帶點溫柔與緊張。',
      len: 'mid',
      stats: [
        { name: '循環', init: 11, min: 1, max: 30, desc: '這是第幾次' },
        { name: '真相碎片', init: 0, min: 0, max: 6, desc: '湊齊就知道列車為什麼停不下來' },
        { name: '理智', init: 80, min: 0, max: 100, desc: '太低時你開始分不清哪一輪是哪一輪' }
      ],
      endings: [
        { name: '列車停靠白沙', cond: '真相碎片 6，並讓三位乘客都在第七站前做出選擇' },
        { name: '你也睡著了', cond: '理智歸 0' },
        { name: '最後一位乘客', cond: '你選擇留下來，讓其他人下車' }
      ],
      tips: ['同一個問題，換一個時間點問，答案會不同。', '可以寫「我直接回到上一輪的某個時刻」來推進。']
    }) },
    { id: 'magicshop', author: '餘溫官方', plays: 0, card: norm({
      title: '魔法道具店今天也很忙', tagline: '新店員守則第一條：不要讓掃把自己去送貨。', genre: 'comedy', hue: 32, tags: ['奇幻', '喜劇', '經營', '多結局'],
      intro: '你被雇到王都巷尾的「月桂魔法道具店」當店員。店長是個天才但很懶的魔女，貨架上每一件道具都有一點小毛病，客人也一個比一個難搞。撐過七天試用期，你就能拿到正式店員的徽章——前提是店還在。',
      world: '劍與魔法的王都，冒險者公會、騎士團、魔法學會都在城裡。魔法道具很常見，但便宜的那種常常不太聽話。輕鬆好笑的日常冒險，不會有人真的受重傷。',
      you: '新來的店員。會不會魔法、從哪裡來、為什麼需要這份工作，由你決定。',
      cast: [
        { name: '艾琳', age: '28', role: '店長，魔女', desc: '做道具的天才，管店的白痴。一天睡十四小時，醒著的時候在研究「讓咖啡自己泡好」的魔法。對你很信任，信任到把所有麻煩都丟給你。' },
        { name: '布魯', age: '', role: '會說話的掃把', desc: '自稱店裡資歷最深的員工。毒舌、愛面子、很想被誇獎。會偷偷幫你，但絕不承認。' },
        { name: '葛倫', age: '31', role: '騎士團副團長，常客', desc: '一本正經、不擅長拒絕人。每次都來退貨，每次都被說服買更多。' }
      ],
      opening: '試用期第一天，早上八點。\n\n「月桂魔法道具店」的門牌歪了一半。你推開門，迎接你的是一把掃把——它正自己在掃地，掃得很用力，還在抱怨。\n\n「又是新人？上一個撐了三天。」掃把停下來打量你，「我是布魯。店長還在睡，別叫她，會被變成青蛙。」\n\n二樓傳來一聲巨響，接著是店長艾琳含糊的聲音：「……新店員嗎？櫃台下面有圍裙……今天有一筆大訂單……騎士團要的……我、我再睡五分鐘……」\n\n門鈴響了。穿著全套盔甲的騎士站在門口，手裡拎著一個正在冒紫煙的盒子。\n\n「我要退貨。」他說。',
      first: ['先問騎士盒子裡是什麼', '衝上二樓叫醒店長', '請布魯告訴你大訂單的內容'],
      rules: '喜劇節奏：每一段至少一個好笑的意外或吐槽，但要接得住玩家的行動。道具的毛病要有創意又合理。每天結束時簡短結算營業額。七天後試用期結束。',
      len: 'mid',
      stats: [
        { name: '營業額', init: 0, min: 0, max: 9999, desc: '金幣' },
        { name: '店長的信任', init: 30, min: 0, max: 100, desc: '艾琳有多放心把店交給你' },
        { name: '混亂', init: 10, min: 0, max: 100, desc: '店裡的混亂程度，100 就……爆了' },
        { name: '天數', init: 1, min: 1, max: 7, desc: '試用期第幾天' }
      ],
      endings: [
        { name: '年度最佳店員', cond: '第七天結束時營業額 3000 以上、店長的信任 80 以上' },
        { name: '店被炸飛了', cond: '混亂達到 100' },
        { name: '我才是店長', cond: '店長的信任 100，艾琳決定把店交給你，自己去旅行' },
        { name: '布魯的徒弟', cond: '你跟布魯的關係好到它願意教你掃把的祕密' }
      ],
      tips: ['道具可以拿來解決客人的麻煩，也可能製造更多麻煩。', '狀態欄的「混亂」漲太快就收斂一點。']
    }) }
  ];

  root.WarmthScript = { LIMITS: LIMITS, GENRES: GENRES, REPORTS: REPORTS, LEN: LEN, blank: blank, norm: norm, rate: rate, check: check, cover: cover, ageNum: ageNum, SAMPLES: SAMPLES };
})(typeof window !== 'undefined' ? window : this);
