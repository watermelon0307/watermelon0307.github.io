// 新霓市・物品目錄（背包、商店、冰箱、料理、小遊戲共用同一份；不要各自再定義一套）
// 背包本身存在新霓市存檔的 inv：{ 物品代號: 數量 }，只能透過 NeonHost.apply({ inv: { 代號: 增減 } }) 改。
// 價格單位是 NC（霓幣，遊戲內虛擬貨幣，不能兌換、不連動真實金錢或餘溫的虹幣）。
// 模組要加自己的東西（例如做好的吐司）用 NeonCatalog.add('toast.xxx', {...})，代號請用「模組名.」開頭。
(function () {
  'use strict';
  // 各區物價倍率（企劃書：霓虹中心 1.80、舊巷 0.85、星港 1.50、瀾核 1.35、灰線 0.65、海堤 1.25）
  var MULT = { core: 1.8, alley: 0.85, port: 1.5, academy: 1.35, green: 0.65, sea: 1.25 };
  // cat：食材 麵包 醬料 配料 飲料 茶飲材料 便當熟食 零食 日用品 禮物
  // use：吃喝或使用時的效果（交給 NeonHost.apply 檢查）；min：花幾分鐘；keep：放幾天會過期（0＝不會）
  var I = {
    // —— 麵包（烤吐司）——
    'bread.white': { n: '白吐司', cat: '麵包', p: 18, keep: 4, use: { food: 14, min: 5 } },
    'bread.wheat': { n: '全麥吐司', cat: '麵包', p: 22, keep: 4, use: { food: 15, min: 5 } },
    'bread.brioche': { n: '布里歐', cat: '麵包', p: 30, keep: 3, use: { food: 16, mood: 2, min: 5 } },
    'bread.thick': { n: '厚切吐司', cat: '麵包', p: 26, keep: 3, use: { food: 18, min: 5 } },
    'bread.croissant': { n: '可頌', cat: '麵包', p: 28, keep: 2, use: { food: 14, mood: 2, min: 5 } },
    // —— 醬料 ——
    'spread.butter': { n: '奶油', cat: '醬料', p: 35, keep: 20 },
    'spread.strawberry': { n: '草莓果醬', cat: '醬料', p: 40, keep: 30 },
    'spread.blueberry': { n: '藍莓果醬', cat: '醬料', p: 40, keep: 30 },
    'spread.choco': { n: '巧克力醬', cat: '醬料', p: 45, keep: 30 },
    'spread.honey': { n: '蜂蜜', cat: '醬料', p: 50, keep: 60 },
    'spread.savory': { n: '鹹味醬料', cat: '醬料', p: 38, keep: 20 },
    // —— 配料／食材 ——
    'top.strawberry': { n: '草莓', cat: '配料', p: 30, keep: 3, use: { food: 4, mood: 2, min: 2 } },
    'top.blueberry': { n: '藍莓', cat: '配料', p: 30, keep: 3, use: { food: 3, mood: 2, min: 2 } },
    'top.banana': { n: '香蕉', cat: '配料', p: 12, keep: 4, use: { food: 6, min: 2 } },
    'top.cheese': { n: '芝士片', cat: '配料', p: 24, keep: 10 },
    'top.egg': { n: '雞蛋', cat: '食材', p: 8, keep: 10 },
    'top.tomato': { n: '番茄', cat: '食材', p: 10, keep: 5 },
    'top.choco': { n: '巧克力碎', cat: '配料', p: 20, keep: 60 },
    'food.rice': { n: '白米', cat: '食材', p: 60, keep: 0 },
    'food.veg': { n: '青菜', cat: '食材', p: 20, keep: 3 },
    'food.meat': { n: '雞腿肉', cat: '食材', p: 55, keep: 3 },
    'food.noodle': { n: '烏龍麵', cat: '食材', p: 25, keep: 7 },
    'food.tofu': { n: '豆腐', cat: '食材', p: 15, keep: 3 },
    // —— 茶飲材料（奶茶店、海景咖啡館、自己家的飲料機）——
    'tea.jasmine': { n: '茉莉綠茶', cat: '茶飲材料', p: 20, keep: 60 },
    'tea.oolong': { n: '蜜桃烏龍', cat: '茶飲材料', p: 24, keep: 60 },
    'tea.butterfly': { n: '蝶豆花茶', cat: '茶飲材料', p: 26, keep: 60 },
    'tea.berry': { n: '草莓果茶', cat: '茶飲材料', p: 26, keep: 30 },
    'tea.black': { n: '紅茶', cat: '茶飲材料', p: 18, keep: 60 },
    'tea.coffee': { n: '咖啡豆', cat: '茶飲材料', p: 60, keep: 60 },
    'milk.fresh': { n: '鮮奶', cat: '茶飲材料', p: 28, keep: 5 },
    'milk.oat': { n: '燕麥奶', cat: '茶飲材料', p: 34, keep: 10 },
    'add.coconut': { n: '椰果', cat: '茶飲材料', p: 15, keep: 20 },
    'add.pearl': { n: '珍珠', cat: '茶飲材料', p: 15, keep: 5 },
    'add.agar': { n: '寒天', cat: '茶飲材料', p: 15, keep: 10 },
    'add.berry': { n: '草莓果粒', cat: '茶飲材料', p: 18, keep: 5 },
    // —— 便利商店 ——
    'cvs.water': { n: '礦泉水', cat: '飲料', p: 12, keep: 0, use: { en: 2, min: 2 } },
    'cvs.tea': { n: '瓶裝綠茶', cat: '飲料', p: 22, keep: 0, use: { en: 2, mood: 1, min: 3 } },
    'cvs.coffee': { n: '冷萃咖啡', cat: '飲料', p: 35, keep: 0, use: { en: 8, min: 3 } },
    'cvs.milktea': { n: '瓶裝奶茶', cat: '飲料', p: 28, keep: 0, use: { en: 3, mood: 3, min: 3 } },
    'cvs.juice': { n: '蜜桃果汁', cat: '飲料', p: 26, keep: 0, use: { en: 2, mood: 2, min: 3 } },
    'cvs.bento': { n: '番茄蛋包飯便當', cat: '便當熟食', p: 65, keep: 1, use: { food: 38, min: 15 } },
    'cvs.onigiri': { n: '鮭魚飯糰', cat: '便當熟食', p: 30, keep: 1, use: { food: 18, min: 5 } },
    'cvs.sandwich': { n: '火腿三明治', cat: '便當熟食', p: 40, keep: 1, use: { food: 22, min: 5 } },
    'cvs.noodle': { n: '泡麵', cat: '便當熟食', p: 28, keep: 0, use: { food: 24, min: 10 } },
    'cvs.oden': { n: '關東煮', cat: '便當熟食', p: 45, keep: 0, use: { food: 20, mood: 3, min: 10 } },
    'cvs.pudding': { n: '焦糖布丁', cat: '零食', p: 32, keep: 3, use: { food: 6, mood: 5, min: 3 } },
    'cvs.chips': { n: '洋芋片', cat: '零食', p: 30, keep: 0, use: { food: 8, mood: 3, min: 5 } },
    'cvs.icecream': { n: '香草冰淇淋', cat: '零食', p: 38, keep: 0, use: { food: 6, mood: 6, min: 5 } },
    'cvs.candy': { n: '水果糖', cat: '零食', p: 15, keep: 0, use: { mood: 2, min: 1 } },
    // —— 日用品 ——
    'daily.detergent': { n: '洗衣精', cat: '日用品', p: 85, keep: 0 },
    'daily.tissue': { n: '面紙', cat: '日用品', p: 25, keep: 0 },
    'daily.toothbrush': { n: '牙刷', cat: '日用品', p: 30, keep: 0 },
    'daily.shampoo': { n: '洗髮精', cat: '日用品', p: 120, keep: 0 },
    'daily.trashbag': { n: '垃圾袋', cat: '日用品', p: 40, keep: 0 },
    'daily.battery': { n: '電池', cat: '日用品', p: 45, keep: 0 },
    'daily.umbrella': { n: '透明雨傘', cat: '日用品', p: 90, keep: 0 },
    'daily.sheet': { n: '新床單', cat: '日用品', p: 280, keep: 0 },
    // —— 禮物 ——
    'gift.flower': { n: '小花束', cat: '禮物', p: 180, keep: 4 },
    'gift.cookie': { n: '手工餅乾禮盒', cat: '禮物', p: 150, keep: 10 },
    'gift.plush': { n: '小熊玩偶', cat: '禮物', p: 260, keep: 0 },
    'gift.card': { n: '手寫卡片', cat: '禮物', p: 20, keep: 0 }
  };
  Object.keys(I).forEach(function (k) { I[k].id = k; });
  var C = {
    v: 1,
    MULT: MULT,
    items: I,
    get: function (id) { return I[id] || null; },
    name: function (id) { return I[id] ? I[id].n : ''; },
    // 在某一區買的價格（照物價倍率，取整數）
    price: function (id, dist) { var it = I[id]; if (!it) return 0; return Math.max(1, Math.round(it.p * (MULT[dist] || 1))); },
    list: function (cat) { return Object.keys(I).map(function (k) { return I[k]; }).filter(function (x) { return !cat || x.cat === cat; }); },
    // 模組加自己的物品：代號要「模組名.」開頭、不能蓋掉已經有的
    add: function (id, def) {
      if (!/^[a-z0-9]+\.[a-z0-9_.-]{1,40}$/i.test(String(id || '')) || I[id] || !def || !def.n) return false;
      I[id] = { id: id, n: String(def.n).slice(0, 24), cat: String(def.cat || '其他').slice(0, 8), p: Math.max(0, Math.round(def.p || 0)), keep: Math.max(0, def.keep | 0), use: def.use || null, desc: String(def.desc || '').slice(0, 140) };
      return true;
    }
  };
  window.NeonCatalog = C;
})();
