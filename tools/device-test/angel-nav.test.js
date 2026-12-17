/* ANGEL.NET 2 導覽（N3）：分頁結構、深連結的解析與驗證、代號檢查、新文案。
   直接讀 os/angel/an-main.js、an-core.js、an-people.js 的原始碼，用 vm 跑其中的純函式；不開瀏覽器（瀏覽器那一半在 tools/perf-test/angel.mjs）。 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

module.exports = async function (t) {
  const read = (f) => fs.readFileSync(path.join(t.root, f), 'utf8');
  const main = read('os/angel/an-main.js'), core = read('os/angel/an-core.js'), people = read('os/angel/an-people.js');

  t.section('ANGEL.NET 分頁：五個固定分頁，「直播」要有子頁登記才出現');
  {
    const m = main.match(/  var TABS = \[[\s\S]*?\]\];\n/);
    t.ok(m, '找到 TABS');
    const ctx = { IC: new Proxy({}, { get: (o, k) => String(k) }) };
    vm.runInNewContext(m[0] + 'this.TABS = TABS;', ctx);
    t.eq(ctx.TABS.map((x) => x[1]).join('／'), '動態／追蹤／社群／直播／事件／帳號', '分頁順序');
    const live = ctx.TABS.find((x) => x[0] === 'live');
    t.eq(live[3].map((x) => x[1]).join('・'), '直播・電台・深夜故事', '直播的子頁');
    t.ok(ctx.TABS.filter((x) => !x[3]).length === 5, '只有「直播」帶子頁，其他五個照舊');
    t.ok(/function shownTabs\(\) \{ return TABS\.filter\(function \(t\) \{ var l = subsOf\(t\); return !l \|\| l\.length; \}\); \}/.test(main), '沒有登記子頁的分頁不畫（不放還沒做的按鈕）');
  }

  t.section('深連結 linkFrom：?u=／?c=／?r=，和開著時的 an:open');
  {
    const m = main.match(/  \/\/ <an-link>\n([\s\S]*?)  \/\/ <\/an-link>\n/);
    t.ok(m, '找到 linkFrom');
    const ctx = { URLSearchParams };
    vm.runInNewContext(m[1] + 'this.linkFrom = linkFrom;', ctx);
    const L = (search, raw, owner, now) => JSON.parse(JSON.stringify(ctx.linkFrom(search, raw, owner || '', now || 1e12)));
    t.eq(L('?u=c_a'), { kind: 'account', id: 'c_a' }, '?u= 打開帳號');
    t.eq(L('?u=me'), { kind: 'account', id: 'me' }, '?u=me 是我的空間');
    t.eq(L('?c=cm_photo'), { kind: 'community', id: 'cm_photo' }, '?c= 打開社群');
    t.eq(L('?r=room_1'), { kind: 'room', id: 'room_1' }, '?r= 保留給直播間');
    t.eq(L('?u=%E7%99%BD%E6%A5%8A'), { kind: 'account', id: '白楊' }, '角色 id 不限英數');
    t.eq(L('?u=%20c_a%20'), { kind: 'account', id: 'c_a' }, '頭尾空白去掉');
    for (const bad of ['?u=', '?u=%3Cscript%3E', '?u=a%20b', '?u=' + 'x'.repeat(121), '?c=a%0Ab', '?u=a%22b', "?u=a'b", '?u=a%5Cb'])
      t.eq(L(bad).bad, true, '代號不合格 → bad（' + bad.slice(0, 24) + '）');
    t.eq(L('?u=c_a&c=cm_x'), { kind: 'account', id: 'c_a' }, '同時帶好幾個，帳號優先，只開一個');
    t.eq(L('?tab=x'), null, '沒有深連結參數');
    t.eq(L('', JSON.stringify({ account: 'c_b' })), { kind: 'account', id: 'c_b' }, 'an:open 舊格式 { account }（TA 的手機）照收');
    t.eq(L('', JSON.stringify({ community: 'cm_x' })), { kind: 'community', id: 'cm_x' }, 'an:open { community }');
    const worldLink = extra => L('',JSON.stringify({world:'ev_city_2026-12-8',owner:'alice',t:1e12,...extra}),'alice');
    t.eq(worldLink({}),{kind:'world',id:'ev_city_2026-12-8'},'世界事件只能由當前帳號前往');
    for (const bad of [{world:'not-a-city'},{world:'ev_city_2026-12-8/extra'},{owner:'bob'},{t:1e12-600001},{owner:undefined},{t:undefined}])
      t.eq(worldLink(bad),null,'拒絕失效的世界事件連結 '+JSON.stringify(bad));
    const link = extra => L('', JSON.stringify({ community:'cm_x',owner:'alice',t:1e12,...extra }), 'alice');
    t.eq(link({event:'ev_1'}), {kind:'community',id:'cm_x',event:'ev_1'},'行事曆帶到指定活動');
    t.eq(link({book:'bk_1',chapter:2}), {kind:'community',id:'cm_x',book:'bk_1',chapter:2}, '讀書會連到指定章節');
    for(const extra of [{event:'bad id'},{event:'x>',book:'<'},{book:'b',chapter:-1},{book:'b',chapter:1.5},{event:'ev_1',owner:undefined},{event:'ev_1',t:undefined}])
      t.eq(link(extra),{kind:'community',id:'cm_x'},'無效或缺少驗證的定位值只開社團 '+JSON.stringify(extra));
    t.eq(link({owner:'bob',event:'ev_1'}),null,'活動捷徑不跨帳號');
    t.eq(link({t:1e12-600001,event:'ev_1'}),null,'捷徑超過十分鐘失效');
    t.eq(L('', JSON.stringify({ room: 'r1' })), { kind: 'room', id: 'r1' }, 'an:open { room }');
    t.eq(L('', JSON.stringify({ account: 'c_b', owner: 'u1' }), 'u1'), { kind: 'account', id: 'c_b' }, 'owner 對得上才開');
    t.eq(L('', JSON.stringify({ account: 'c_b', owner: 'u1' }), 'u2'), null, '換了登入帳號：不開');
    t.eq(L('', JSON.stringify({ account: 'c_b', t: 1e12 - 5000 })), { kind: 'account', id: 'c_b' }, '剛寫的照開');
    t.eq(L('', JSON.stringify({ account: 'c_b', t: 1e12 - 11 * 60000 })), null, '超過 10 分鐘的不開');
    t.eq(L('', JSON.stringify({ account: 'c_b', t: 'x' })), null, '時間不是數字：不開');
    t.eq(L('', JSON.stringify({ account: 42 })).bad, true, '代號不是字串 → bad');
    t.eq(L('', '{oops'), null, '壞掉的 JSON：不開');
    t.eq(L('', JSON.stringify({ other: 1 })), null, '不認得的內容：不開');
    t.eq(L('?u=c_a', JSON.stringify({ account: 'c_b' })), { kind: 'account', id: 'c_a' }, '網址優先');
  }

  t.section('代號檢查 AN.cleanId 和 linkFrom 同一套');
  {
    const m = core.match(/  AN\.cleanId = function \(v\) \{[\s\S]*?\n  \};\n/);
    t.ok(m, '找到 AN.cleanId');
    const ctx = { AN: {} };
    vm.runInNewContext(m[0], ctx);
    const lm = main.match(/  \/\/ <an-link>\n([\s\S]*?)  \/\/ <\/an-link>\n/);
    const c2 = { URLSearchParams };
    vm.runInNewContext(lm[1] + 'this.linkFrom = linkFrom;', c2);
    const ids = ['me', 'c_a', '白楊', ' x ', '', 'a b', '<x>', 'x'.repeat(120), 'x'.repeat(121), 'a"b', 'a\\b', 'id:1.2-3@x'];
    t.ok(ids.every((id) => {
      const a = ctx.AN.cleanId(id), l = c2.linkFrom('?u=' + encodeURIComponent(id), '', '', 0);
      return a ? l.id === a : l.bad === true;
    }), '每個代號兩邊的結果一致');
    t.eq(ctx.AN.cleanId(null), '', '不是字串 → 空');
  }

  t.section('入口與文案');
  {
    t.ok(/AN\.on\('me', function \(\) \{ AN\.openProfile\('me'\); \}\);/.test(people), '頂部頭像（data-a="me"）打開我的空間');
    t.ok(/row\(me, '我的空間/.test(people), '「帳號」第一列是我的空間');
    const html = read('os/Angel.html');
    t.ok(/id="anme" data-a="me" aria-label="我的空間"/.test(html), 'Angel.html 頂部有我的空間的頭像按鈕');
    const strip = (s) => s.replace(/其他/g, '');
    const quoted = (s) => (s.match(/'[^'\n]*'/g) || []).join('\n');
    t.ok(![main, core, people].some((s) => /[他她]/.test(strip(quoted(s)))), '畫面上的字沒有他／她');
    t.ok(/AN\.gone = function/.test(core) && /e\.kind === 'missing'\) \{ box\.innerHTML = AN\.gone\('account'\)/.test(people) && /AN\.gone\('community'\)/.test(people), '找不到帳號、社群時照實說');
    t.ok(/直播還沒開放/.test(main), '?r= 在直播上線前照實說還沒開放');
  }
};
