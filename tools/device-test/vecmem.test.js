/* 向量記憶（os/vecmem.js）的本機退路：沒有網路、沒有你的 AI 也要能憑「意思相近」找回舊事。
   這裡只測純計算（本機向量、餘弦相似度、排序＋門檻＋去重），資料都是測試自己編的。
   瀏覽器裡的整段流程（建索引、搜尋、真的塞進系統提示、刪除連動）在 tools/vec-test/vecmem.e2e.mjs。 */
'use strict';
const path = require('path');

module.exports = async function (t) {
  const V = require(path.join(t.root, 'os/vecmem.js'));
  const sim = (a, b) => V.cos(V.embedLocal(a), V.embedLocal(b));

  t.section('本機向量：長度固定、已經正規化');
  {
    const v = V.embedLocal('我家的貓咪叫麻糬');
    t.eq(v.length, V.D, '長度是固定的 ' + V.D);
    t.ok(Math.abs(V.cos(v, v) - 1) < 1e-5, '自己和自己的相似度是 1');
    t.eq(V.cos(V.embedLocal(''), v), 0, '空字串和什麼都不像');
  }

  t.section('意思相近但字不同：同義的常見詞會被認成同一件事');
  {
    const pairs = [
      ['我家的貓咪麻糬最近都不太吃飯', '你的喵星人還好嗎'],
      ['下禮拜就是期末考了，我好緊張', '考試準備得怎麼樣'],
      ['今天心情很差，一直想哭', '你最近是不是不太開心'],
      ['我最喜歡喝拿鐵，每天早上都要一杯', '要不要去咖啡廳'],
      ['下個月三號是我生日', '你的慶生要怎麼過'],
      ['我昨天整晚失眠到四點', '你最近睡得好嗎'],
      ['上班被老闆罵了好煩', '工作還順利嗎']
    ];
    pairs.forEach(([a, b]) => { const s = sim(a, b); t.ok(s > V.TL, '「' + a + '」≈「' + b + '」（' + s.toFixed(3) + '）'); });
    // 上一層的概念：說「寵物」也想得起「貓咪」，說「天氣」也想得起「下大雨」
    [['你的寵物還好嗎', '我家的貓咪麻糬最近都不太吃飯，好擔心'], ['今天天氣預報說會很熱', '外面下大雨']].forEach(([a, b]) => { const s = sim(a, b); t.ok(s > V.TL, '上一層：「' + a + '」≈「' + b + '」（' + s.toFixed(3) + '）'); });
  }

  t.section('部分重疊也找得到');
  {
    const s = sim('期末報告寫不完', '報告寫完了沒');
    t.ok(s > V.TL, '「期末報告寫不完」≈「報告寫完了沒」（' + s.toFixed(3) + '）');
    const e = sim('我在追 stranger things 第四季', 'strangerthings 好看嗎');
    t.ok(e > V.TL, '英文片名部分重疊（' + e.toFixed(3) + '）');
  }

  t.section('不相干的不會硬湊（在門檻以下）');
  {
    const neg = [
      ['我家的貓咪麻糬最近都不太吃飯', '考試準備得怎麼樣'],
      ['下禮拜就是期末考了，我好緊張', '要不要去咖啡廳'],
      ['下個月三號是我生日', '工作還順利嗎'],
      ['今天天氣很好', '你的喵星人還好嗎'],
      ['今天好無聊喔，你在幹嘛', '考試準備得怎麼樣'],
      ['晚安', '你的慶生要怎麼過']
    ];
    neg.forEach(([a, b]) => { const s = sim(a, b); t.ok(s < V.TL, '「' + a + '」≠「' + b + '」（' + s.toFixed(3) + '）'); });
    const s = sim('我一點都不開心', '今天好開心喔');
    t.ok(s < 0.3, '「不開心」不會被當成「開心」（' + s.toFixed(3) + '）');
  }

  t.section('搜尋：一堆舊事裡，意思相近的排最前面；門檻、去重、上限');
  {
    const day = 864e5, now = Date.now();
    const rows = [
      ['mem', 'm1', '對方養了一隻橘貓，叫麻糬', 200],
      ['msg', 'a1', '麻糬今天把我的耳機線咬斷了啦', 150],
      ['mem', 'm2', '對方下個月要考期末考', 90],
      ['mem', 'm3', '對方最喜歡喝冰拿鐵', 300],
      ['msg', 'a2', '我今天加班到十點，老闆一直改需求', 60],
      ['msg', 'a3', '我今天加班到十點，老闆一直改需求！', 59],   // 幾乎一樣的一句：只留一條
      ['msg', 'a4', '昨天晚上下大雨，我忘了帶傘', 30],
      ['msg', 'a5', '你今天吃什麼', 5],
      ['msg', 'a6', '晚安晚安', 2]
    ].map(([type, id, text, d]) => ({ k: 'c|' + type + '|' + id, type, id, text, at: now - d * day, imp: 3, lv: V.embedLocal(text) }));
    const find = (q, o = {}) => V.rankRecs(rows, Object.assign({ lq: V.mix(q, o.recent || ''), limit: 4 }, o)).map((h) => h.r.id);
    const cat = find('你的喵星人最近還好嗎');
    t.ok(cat[0] === 'm1' || cat[0] === 'a1', '問「喵星人」：最前面是麻糬那幾條（' + cat.join(',') + '）');
    t.ok(cat.indexOf('m2') < 0 && cat.indexOf('a4') < 0, '問貓不會扯到考試、下雨（' + cat.join(',') + '）');
    const work = find('工作還順利嗎');
    t.ok(work[0] === 'a2' || work[0] === 'a3', '問工作：找到加班那句（' + work.join(',') + '）');
    t.ok(!(work.indexOf('a2') >= 0 && work.indexOf('a3') >= 0), '幾乎一樣的兩句只留一條（' + work.join(',') + '）');
    t.ok(find('要不要去咖啡廳坐坐')[0] === 'm3', '問咖啡廳：想起最喜歡冰拿鐵');
    t.ok(find('明天要考試了好緊張')[0] === 'm2', '說要考試：想起期末考');
    t.eq(find('哈哈哈哈'), [], '沒有意思相近的：一條都不給');
    t.ok(find('你的喵星人還好嗎', { exclude: { m1: 1 } }).indexOf('m1') < 0, '排除清單裡的（已經在最近對話裡的）不會再給');
    t.ok(find('你的喵星人還好嗎', { types: ['mem'] }).every((id) => /^m/.test(id)), '可以只找記憶條目');
    t.ok(find('你的喵星人還好嗎', { limit: 1 }).length === 1, '有上限');
    t.ok(find('那雨傘呢', { recent: '昨天晚上的大雨好可怕' })[0] === 'a4', '查詢會帶上最近幾句（這句很短時靠前文）');
  }
};
