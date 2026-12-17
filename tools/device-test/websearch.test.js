'use strict';
// 聯網搜索（12/17）：什麼時候算「你要 TA 查」、查什麼
// 截圖的問題：貼上的分享文字（「复制这段内容，打开微信搜索…」）被當成「幫我搜」，整段拿去搜。
// 直接執行 index.app.js 裡的判斷函式（不是比對文案），改了邏輯測試就會抓到。
const fs = require('fs');
const path = require('path');
const vm = require('node:vm');

module.exports = function (t) {
  const src = fs.readFileSync(path.join(t.root, 'index.app.js'), 'utf8');
  const fn = (name) => {
    const start = src.indexOf('\nfunction ' + name + '(');
    const end = src.indexOf('\n}', start + 1);
    if (start < 0 || end < 0) throw new Error('找不到 ' + name);
    return src.slice(start, end + 2);
  };
  const line = (head) => {
    const at = src.indexOf(head);
    if (at < 0) throw new Error('找不到 ' + head);
    return src.slice(at, src.indexOf('\n', at));
  };
  const names = ['ywShareText', 'ywClauseStart', 'ywSearchAt', 'ywSearchTarget', 'ywWantSearch', 'ywSearchQuery', 'ywNeedSearch', 'ywAutoQuery'];
  const ctx = {};
  vm.runInNewContext(line('const ywSearchVerb = /').replace('const ywSearchVerb', 'var ywSearchVerb') + '\n' + names.map(fn).join('\n') +
    '\nthis.F = { ' + names.join(', ') + ' };', ctx);
  const F = ctx.F;

  t.section('貼上的分享文字不是要 TA 查');
  const shares = [
    '【美团外卖】我在美团外卖帮你砍价，复制这段内容，打开微信搜索「美团外卖」小程序即可帮砍',
    '【小红书】这家店好好吃 https://xhslink.com/abc 复制本条信息，打开【小红书】App查看精彩内容！',
    '9.99 复制打开抖音，看看【某某的作品】今天的晚餐 https://v.douyin.com/xxx',
    '￥AbCd123￥ 复制这条口令，打开淘宝即可查看',
    '#小程序://餘溫/abc 點開就能看',
    '打開微信搜索「餘溫」就找得到',
  ];
  for (const s of shares) {
    t.eq(F.ywWantSearch(s), false, '分享文字不觸發搜尋：' + s.slice(0, 20));
    t.eq(F.ywNeedSearch(s), null, '分享文字也不自動查：' + s.slice(0, 20));
  }

  t.section('你自己查過、或只是提到搜尋，不算');
  const no = [
    '我剛剛上網查了一下，好像明天會下雨',
    '我再查查看好了',
    '你覺得哪個搜尋引擎比較好用',
    '你幫我檢查一下作業有沒有錯字',
    '我用google翻譯看了',
    '在微信里搜索一下就有',
    '我搜索過了，沒找到',
    '我去查資料',
    // 沒有要查的東西：只是問 TA 會不會搜
    '你可以搜索嗎',
    '你知道怎麼搜索嗎',
    '那就搜一下吧',
  ];
  for (const s of no) t.eq(F.ywWantSearch(s), false, '不算要查：' + s);

  t.section('對 TA 說的請求才算，查的是你要的東西');
  const yes = [
    ['幫我查一下明天上海的天氣', '明天上海的天氣'],
    ['你搜一下周杰倫最新的專輯叫什麼', '周杰倫最新的專輯叫什麼'],
    ['周杰倫最新專輯，你幫我查一下', '周杰倫最新專輯'],
    ['周杰倫最新專輯你幫我查一下好不好', '周杰倫最新專輯'],
    ['可以帮我上网查查这家店几点关门吗', '这家店几点关门'],
    ['搜索 Taylor Swift 新歌', 'Taylor Swift 新歌'],
    ['百度一下北京到上海的高铁票价', '北京到上海的高铁票价'],
    ['我想查一下最近有什麼電影上映', '最近有什麼電影上映'],
    ['我晚點要出門。你幫我搜一下附近有沒有藥局', '附近有沒有藥局'],
    // 口語「帮我查下…」：「下午」的下要留著，「查下明天」的下不是要查的字
    ['帮我查下午的天气', '下午的天气'],
    ['帮我查下明天天气', '明天天气'],
    ['去搜一下沙丘', '沙丘'],
    ['幫我搜索周杰倫', '周杰倫'],
    ['你幫我上網查一下颱風', '颱風'],
  ];
  for (const [s, q] of yes) {
    t.eq(F.ywWantSearch(s), true, '要查：' + s);
    t.eq(F.ywSearchQuery(s), q, '查的關鍵字：' + s);
  }
  t.eq(F.ywWantSearch('今天的新闻有什么'), true, '簡體「今天的新闻」也算');
  t.eq(F.ywWantSearch('最新消息是什麼'), true, '「最新消息」照舊算');

  t.section('自動判斷沒有被改壞');
  t.eq(F.ywNeedSearch('沙丘第三部什麼時候上映？'), 'auto', '問上映日期 → 自己去查');
  t.eq(F.ywNeedSearch('幫我搜一下沙丘第三部'), 'ask', '明說要查 → ask');
  t.eq(F.ywNeedSearch('你今天過得怎麼樣？'), null, '問 TA 自己的事不查');
};
