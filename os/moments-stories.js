/* 朋友圈及 ANGEL.NET 共用本機限時動態與相簿樣式。 */
(function () {
  'use strict';
  const backgrounds = {
    rain: 'repeating-linear-gradient(100deg, rgba(255,255,255,0) 0 13px, rgba(200,220,255,.16) 13px 14px), radial-gradient(55% 45% at 70% 30%, rgba(255,201,138,.55), rgba(255,201,138,0) 70%), radial-gradient(40% 30% at 25% 75%, rgba(111,180,255,.35), rgba(111,180,255,0) 70%), linear-gradient(160deg, #1D2B55, #0B1230)',
    cone: 'radial-gradient(22% 18% at 50% 34%, #FFF3E2 0 60%, rgba(255,243,226,0) 64%), radial-gradient(20% 16% at 40% 26%, #FFC1D2 0 60%, rgba(255,193,210,0) 64%), radial-gradient(20% 16% at 60% 26%, #C9E8D8 0 60%, rgba(201,232,216,0) 64%), linear-gradient(170deg, #F6D7B8, #E2A076)',
    plan: 'linear-gradient(rgba(255,255,255,.13) 1px, rgba(255,255,255,0) 1px) 0 0 / 14px 14px, linear-gradient(90deg, rgba(255,255,255,.13) 1px, rgba(255,255,255,0) 1px) 0 0 / 14px 14px, radial-gradient(50% 40% at 60% 40%, rgba(160,210,255,.35), rgba(160,210,255,0) 70%), linear-gradient(160deg, #2F5C9E, #1B3767)',
    night: 'radial-gradient(30% 22% at 30% 70%, rgba(255,201,138,.7), rgba(255,201,138,0) 70%), radial-gradient(26% 20% at 75% 40%, rgba(111,180,255,.6), rgba(111,180,255,0) 70%), radial-gradient(18% 14% at 55% 82%, rgba(255,150,200,.5), rgba(255,150,200,0) 70%), linear-gradient(180deg, #0E1638, #241B4A)',
    tea: 'radial-gradient(26% 26% at 50% 54%, #B97F4E 0 55%, #F3E3CF 57% 68%, rgba(243,227,207,0) 70%), linear-gradient(160deg, #EADBC8, #C9AE8C)',
    sky: 'radial-gradient(40% 25% at 70% 80%, rgba(255,230,190,.9), rgba(255,230,190,0) 70%), linear-gradient(180deg, #7FA8DE 0%, #E9B8B4 68%, #F8DDBF 100%)',
    neon: 'linear-gradient(90deg, rgba(255,95,210,0) 0 30%, rgba(255,95,210,.55) 31% 33%, rgba(255,95,210,0) 34%), linear-gradient(90deg, rgba(95,255,224,0) 0 64%, rgba(95,255,224,.5) 65% 66.5%, rgba(95,255,224,0) 67.5%), radial-gradient(60% 40% at 50% 100%, rgba(255,95,210,.35), rgba(255,95,210,0) 70%), linear-gradient(180deg, #120A2A, #2A1240)',
    vinyl: 'radial-gradient(circle at 50% 50%, #F4D8E8 0 7%, #121218 7.5% 9%, #1E1E26 9.5% 44%, rgba(30,30,38,0) 44.5%), repeating-radial-gradient(circle at 50% 50%, rgba(255,255,255,.04) 0 1px, rgba(0,0,0,0) 1px 3px), linear-gradient(135deg, #5C6FB8, #2A2450)',
    studio: 'radial-gradient(30% 25% at 70% 30%, rgba(255,90,120,.6), rgba(255,90,120,0) 70%), linear-gradient(rgba(255,255,255,.05) 2px, rgba(0,0,0,0) 2px) 0 0 / 100% 12px, linear-gradient(160deg, #1A1430, #0A0818)',
    harbor: 'linear-gradient(180deg, rgba(0,0,0,0) 62%, rgba(255,201,138,.35) 62.5%, rgba(255,201,138,0) 70%), repeating-linear-gradient(0deg, rgba(255,255,255,.05) 0 2px, rgba(0,0,0,0) 2px 6px), linear-gradient(180deg, #2B3A66 0%, #6A6A9A 60%, #1A2440 61%, #0E1630 100%)',
    food: 'radial-gradient(34% 30% at 50% 52%, #F6E6C8 0 50%, #E8B080 52% 60%, rgba(232,176,128,0) 62%), radial-gradient(10% 8% at 44% 46%, #D85A3A 0 60%, rgba(216,90,58,0) 64%), radial-gradient(8% 7% at 58% 54%, #7FA060 0 60%, rgba(127,160,96,0) 64%), linear-gradient(160deg, #3A2A22, #1E1612)',
    outfit: 'radial-gradient(9% 7% at 50% 18%, #F2D6C2 0 70%, rgba(242,214,194,0) 74%), linear-gradient(180deg, rgba(0,0,0,0) 26%, #D8C2A0 26.5% 66%, rgba(0,0,0,0) 66.5%) 50% 0 / 34% 100% no-repeat, linear-gradient(180deg, rgba(0,0,0,0) 66%, #A8203A 66.5% 80%, rgba(0,0,0,0) 80.5%) 50% 0 / 22% 100% no-repeat, linear-gradient(160deg, #EAD8E2, #B8A0C0)',
    concert: 'radial-gradient(20% 50% at 30% 0%, rgba(255,240,200,.55), rgba(255,240,200,0) 70%), radial-gradient(20% 50% at 70% 0%, rgba(200,200,255,.5), rgba(200,200,255,0) 70%), radial-gradient(60% 20% at 50% 100%, rgba(255,120,180,.4), rgba(255,120,180,0) 70%), linear-gradient(180deg, #0E0A1E, #2A1440)',
    snow: 'radial-gradient(1.5px 1.5px at 20% 30%, #fff, rgba(255,255,255,0)), radial-gradient(1.5px 1.5px at 60% 20%, #fff, rgba(255,255,255,0)), radial-gradient(2px 2px at 80% 60%, #fff, rgba(255,255,255,0)), radial-gradient(1.5px 1.5px at 35% 75%, #fff, rgba(255,255,255,0)), linear-gradient(180deg, #8AB0D8, #DDEBF6)',
    home: 'radial-gradient(30% 24% at 50% 56%, #F8E8C8 0 50%, #D89858 52% 58%, rgba(216,152,88,0) 60%), radial-gradient(16% 12% at 38% 50%, #E8C858 0 60%, rgba(232,200,88,0) 64%), linear-gradient(160deg, #F2E6D6, #D8C0A4)'
  };
  const names = { rain: '雨夜門把', cone: '三球冰淇淋', plan: '平面圖', night: '城市夜景', tea: '熱可可', sky: '清晨天色', neon: '霓虹街', vinyl: '黑膠', studio: '錄音間', harbor: '舊港黃昏', food: '今日套餐', outfit: '試裝', concert: '舞台燈', snow: '初雪', home: '家常菜' };

  function expiresAt(post) {
    if (!Number.isFinite(post.at) || !Number.isFinite(post.exp)) return 0;
    return Math.min(post.exp, post.at + 86400000);
  }
  function isCurrent(post, now) {
    return post.t !== 'story' || (post.at <= now && now < expiresAt(post));
  }

  function publicItems(now) {
    let data;
    try { data = JSON.parse(localStorage.getItem('warmth.moments') || 'null'); }
    catch { return []; }
    if (!Array.isArray(data?.posts)) return [];
    const items = [];
    for (const post of data.posts) {
      if (!post || (post.angelStory !== true && !post.srv) || post.t !== 'story' || post.by !== 'me' || post.vis !== 0 || post.removing ||
          (post.visK && post.visK !== 'all') || !Array.isArray(post.hide) || post.hide.length) continue;
      if (!isCurrent(post, now)) continue;
      const images = [];
      for (const image of (Array.isArray(post.imgs) ? post.imgs : []).slice(0, 9)) {
        const src = image?.d || image?.url || image?.up;
        if (typeof src === 'string' && (/^data:image\/(?:png|jpe?g|webp|gif);base64,[a-z0-9+/=]+$/i.test(src) || /^\/uploads\/[\w.-]+$/.test(src))) images.push({ src });
        else if (Object.hasOwn(backgrounds, image?.k)) images.push({ preset: image.k });
      }
      const content = typeof post.text === 'string' ? post.text : '';
      if (content || images.length) items.push({ id: 'moment-story-' + post.id, content, images, seen: true, createdAt: post.at, expiresAt: expiresAt(post) });
    }
    return items;
  }
  window.WarmthMomentsStories = { backgrounds, names, publicItems, expiresAt, isCurrent };
})();
