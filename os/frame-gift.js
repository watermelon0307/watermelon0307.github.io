/* 新手禮包送的兩個動態頭像框（畫好的，不用自己調）
   設定格式和頭像框工坊一樣（FrameKit），欄位寫滿，所以不用先載 frame-core 也能存進「裝備」。
   商城 →「我的物品」可以直接戴上或拿下；戴上之後聊天、朋友圈、個人頁的頭像都會套上。 */
(function () {
  'use strict';
  function base(o) {
    return {
      v: 1, name: o.name, series: 'gift', src: o.sku,
      shape: o.shape, pal: o.pal, mat: o.mat,
      pat: { id: 'none', col: 'b', scale: 1, op: 0.45 },
      orn: [],
      glow: o.glow, hl: o.hl,
      decos: [],
      fx: o.fx,
      text: { on: false, v: '', font: 'round', size: 0.5, col: 'c', pos: 'bottom', sp: 0.12 },
      anim: { L: o.L, still: false },
      av: { z: 1, x: 0, y: 0 },
      layers: { glow: 1, back: 1, avatar: 1, frame: 1, orn: 1, hl: 1, front: 1, fx: 1, text: 1 }
    };
  }
  function fx(id, spd, n, amp, col) {
    return { id: id, spd: spd, n: n, amp: amp, dir: 1, delay: 0, dur: null, loop: 'loop', when: 'always', col: col || 'c' };
  }

  var LIST = [
    {
      sku: 'frame-halo', name: '月暈流光', desc: '香檳金的環，光會繞著走一圈，邊緣呼吸般亮起來',
      cfg: base({
        sku: 'frame-halo', name: '月暈流光', L: 4.5,
        shape: { id: 'circle', R: 176, w: 19, round: 0.35, seed: 7, path: '', pts: null },
        pal: { a: '#F0D79C', b: '#FFF8E8', c: '#C0922F', grad: 'conic', ang: 118 },
        mat: { id: 'glass', rough: 0.2, op: 0.95, refl: 0.62, refr: 0.28, glow: 0.24, tex: 0.16, thick: 0.68 },
        glow: { col: 'a', str: 0.6, size: 0.66 },
        hl: { str: 0.72, ang: -128 },
        fx: [fx('ringflow', 0.75, 0.5, 0.62, 'b'), fx('edgeglow', 0.6, 0.5, 0.5, 'a'), fx('breath', 0.5, 0.5, 0.3)]
      })
    },
    {
      sku: 'frame-stardust', name: '星塵環', desc: '夜藍的水晶環，細碎的星塵繞著轉，偶爾閃一下',
      cfg: base({
        sku: 'frame-stardust', name: '星塵環', L: 6,
        shape: { id: 'circle', R: 176, w: 16, round: 0.35, seed: 21, path: '', pts: null },
        pal: { a: '#9DBCF5', b: '#F1F5FF', c: '#6B57C8', grad: 'radial', ang: 135 },
        mat: { id: 'crystal', rough: 0.14, op: 0.94, refl: 0.7, refr: 0.42, glow: 0.3, tex: 0.12, thick: 0.6 },
        glow: { col: 'c', str: 0.55, size: 0.72 },
        hl: { str: 0.66, ang: -140 },
        fx: [fx('stardust', 0.7, 0.6, 0.55, 'b'), fx('twinkle', 0.9, 0.45, 0.5, 'b'), fx('edgeglow', 0.5, 0.5, 0.42, 'a')]
      })
    }
  ];
  var BY = {}; LIST.forEach(function (x) { BY[x.sku] = x; });

  var EQK = 'warmth.frames.equip';
  function equipped() { try { var o = JSON.parse(localStorage.getItem(EQK) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }

  window.FrameGift = {
    list: LIST,
    get: function (sku) { return BY[sku] || null; },
    // 現在戴的是哪一個禮包頭像框（沒有就 null；自己做的框不算）
    wearing: function () { var m = equipped().me; return m && m.src && BY[m.src] ? m.src : null; },
    wear: function (sku) {
      var g = BY[sku]; if (!g) return false;
      var o = equipped(); if (!o.chars) o.chars = {};
      o.me = JSON.parse(JSON.stringify(g.cfg)); o.at = Date.now();
      try { localStorage.setItem(EQK, JSON.stringify(o)); return true; } catch (e) { return false; }
    },
    off: function () {
      var o = equipped(); delete o.me; o.at = Date.now();
      try { localStorage.setItem(EQK, JSON.stringify(o)); return true; } catch (e) { return false; }
    }
  };
})();
