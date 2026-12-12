/* 新霓市・美甲小遊戲（os/neon/mini/nail.js）的規則測試——不用瀏覽器
 *   node tools/neon-test/rules.js mini-nail
 * 測的是純規則：色卡與色系、混色、甲型輪廓、款式辨認、報價、美甲燈、手藝分（做得好／普通／很差）、
 * 作品資料（編碼、解碼、大小上限）、客人的單（同一個種子每次一樣、一定做得出來、對單）、快速完成。
 * 真的用滑鼠和觸控玩一輪在瀏覽器測：node tools/neon-test/mini-nail.e2e.mjs
 */
'use strict';

module.exports = async function (t) {
  const KIT = 'os/neon/mini/kit.js', NAIL = 'os/neon/mini/nail.js';
  const ALL = [0, 1, 2, 3, 4];
  const uniq = (a) => new Set(a).size === a.length;
  const near = (a, b, e) => Math.abs(a - b) <= (e == null ? 1e-9 : e);
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const sorted = (o) => JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k]]));

  t.section('檔案的共同規則');
  t.lint(NAIL);
  {
    const src = t.read(NAIL), code = src.replace(/\/\/[^\n]*/g, '').replace(/'(?:[^'\\\n]|\\.)*'/g, "''");
    t.ok(!/\b(let|const)\s/.test(code) && !/=>/.test(code) && !/`/.test(code) && !/\bclass\s/.test(code) && !/\basync\b|\bawait\b/.test(code) && !/\?\./.test(code), 'ES5 寫法：沒有 let／const／箭頭函式／樣板字串／class／async／?.');
    t.ok(!/\bwk-/.test(src), '樣式不用 wk- 開頭（那是網站另一套樣式的名字）');
    const cls = (src.match(/'\.[a-z][\w-]*/g) || []).map((s) => s.slice(2)).filter((c) => !/^nkna(-|$)/.test(c) && !/^(nk-stage|nui-b|pri|t|f|z|g)$/.test(c));
    t.eq(cls, [], '自己的樣式都用 nkna- 開頭');
    t.ok(!/戀|約會|告白|情侶|曖昧|親密|調情|賭/.test(src), '沒有戀愛、約會、賭博之類的內容');
    t.ok(!/台幣|美金|新臺幣|USD|TWD/.test(src), '錢只有霓幣（NC）');
  }

  t.section('在沒有 document 的環境載入');
  const w = t.world({ files: ['os/neon/lib.js', KIT, NAIL] });
  const NM = w.window.NeonMini, K = NM.kit, G = NM.nail, R = G && G.R, L = w.window.NeonLib;
  t.eq(w.warns.concat(w.errors), [], '載入時沒有警告或錯誤');
  t.ok(G && typeof G.open === 'function' && R && typeof G.draw === 'function' && typeof G.drawNail === 'function', 'NeonMini.nail＝{ title, modes, open, R, draw, drawNail }');
  t.eq(K.lint('nail'), [], 'kit.lint：設定沒有問題');
  t.eq(Object.keys(G.modes), w.W.MINIS.nail, '兩個模式，順序跟世界引擎的表（NeonWorld.MINIS.nail）一樣');
  t.eq(R.MODES, Object.keys(G.modes), 'R.MODES 也是同一份');
  t.eq(G.open({ mode: 'free' }), null, '沒有畫面：open 回傳 null，不會出錯');

  t.section('兩個模式的設定');
  {
    const def = G.def.modes;
    t.eq([def.free.n, def.order.n], ['自由設計', '接客人的單'], '名稱');
    t.eq([def.free.min, def.order.min, def.free.skill, def.order.skill, def.free.work, def.order.levels], [30, 45, 'design', 'design', 'nail', 3], 'free 30 分鐘、order 45 分鐘，練的都是設計；free 會存一件 nail 作品；order 有 3 級難度');
    t.ok(!def.free.ap && !def.order.ap && !def.free.cost && !def.order.cost, '不另外扣行動力、霓幣或材料');
    t.ok(def.order.levelNames.length === 3 && def.order.lv === R.level, '難度的名字有三個，難度照 R.level');
    t.ok(['free', 'order'].every((m) => def[m].how.length === 4 && def[m].how.every((s) => typeof s === 'string' && s.length >= 10 && s.length <= 70) && def[m].sub && def[m].icon && def[m].gain.length), '每個模式：四句玩法說明、副標、圖示、會得到什麼');
    t.ok(def.free.how.join('') !== def.order.how.join(''), '兩個模式的玩法說明不一樣');
    t.eq([{ level: 1 }, { level: 3 }, { level: 9 }, { level: 0, skill: 1 }, { skill: 3 }, { skill: 4 }, { skill: 8 }, { skill: 9 }, {}, null].map((c) => R.level(c)), [1, 3, 3, 1, 1, 2, 2, 3, 1, 1], '難度：有指定就用指定的（夾在 1–3）；沒有就看技能等級');
  }

  t.section('色卡、色系、混色');
  {
    t.eq(R.PALETTE.length, 16, '色卡 16 色');
    t.ok(uniq(R.PALETTE.map((c) => c[0])) && uniq(R.PALETTE.map((c) => c[1])), '色碼和名稱都不重複');
    t.eq(R.PALETTE.map((c) => R.family(c[0])), R.PALETTE.map((c) => c[2]), '色卡上每個顏色照規則分出來的色系，就是標示的色系');
    t.eq(Object.keys(R.FAMPICK).sort(), Object.keys(R.FAMS).sort(), '十個色系都有代表色');
    t.ok(Object.keys(R.FAMPICK).every((f) => R.PALETTE[R.FAMPICK[f]][2] === f), '代表色真的是那個色系');
    t.eq(['#000000', '#FFFFFF', '#FF0000', '#00AA00', '#0000FF', '#C8C8C8', '#555555', '#333333'].map(R.family), ['black', 'white', 'red', 'green', 'blue', 'white', 'black', 'black'], '色卡以外的顏色也分得出來（灰色：亮的算白色系、暗的算黑色系）');
    t.eq([R.rgb('#FF8FB3'), R.rgb('f00'), R.rgb('不是顏色')], [[255, 143, 179], [255, 0, 0], [255, 255, 255]], 'rgb：6 碼、3 碼、看不懂就當白色');
    t.eq([R.mix('#000000', '#FFFFFF', 0.5), R.mix('#FF0000', '#0000FF', 0.5), R.mix('#FF0000', '#0000FF', 0), R.mix('#FF0000', '#0000FF', 1), R.mix('#FF0000', '#0000FF')], ['888', '808', 'f00', '00f', '808'], '混色：各一半、全是第一個、全是第二個；沒給比例就是一半');
    const D = R.blank();
    t.eq(R.colorRef(D, '#FF8FB3'), 1, '色卡上有的顏色：直接用色卡的編號，不另外記');
    const a = R.colorRef(D, '#123456'), b = R.colorRef(D, '#123456');
    t.ok(a === 16 && b === 16 && D.m.length === 1, '自己調的顏色記在設計裡，同一個顏色只記一次');
    t.eq([R.hex(D, 16), R.colorName(D, 16), R.fam(D, 16), R.colorName(D, -1), R.colorName(D, 3)], ['#113355', '自己調的藍色', 'blue', '沒上色', '莓果紅'], '自調色：色碼、名稱、色系');
    for (let i = 0; i < 40; i++) R.colorRef(D, '#' + ('00' + (i * 6 + 3).toString(16)).slice(-2) + '40' + ('00' + (255 - i * 5).toString(16)).slice(-2));
    t.eq(D.m.length, R.LIM.mix, '自調色最多留 12 個');
    const r = R.colorRef(D, '#00FF00');
    t.ok(r >= 16 && r < 16 + R.LIM.mix, '滿了之後用最接近的那一個，不會超出範圍');
  }

  t.section('甲型');
  {
    t.eq(R.SHAPES.map((s) => s.k), ['round', 'square', 'oval', 'almond', 'coffin', 'stiletto'], '六種甲型');
    t.ok(R.SHAPES.every((s) => s.len > 0.5 && s.len <= 1), '長度都在 0.5–1 之間');
    t.ok(R.SHAPES.every((s, i) => R.inside(i, 0.5, 0.5) && R.inside(i, 0.5, 0.02) && R.inside(i, 0.5, 0.98) && !R.inside(i, 0.5, -0.05) && !R.inside(i, 0.5, 1.05) && !R.inside(i, -0.05, 0.5) && !R.inside(i, 1.05, 0.5)), '每種甲型：正中間在甲面上、框外面不在');
    t.ok(!R.inside(5, 0.1, 0.05) && !R.inside(3, 0.1, 0.05) && R.inside(1, 0.1, 0.05), '指尖的角落：尖形、杏仁形沒有，方形有');
    t.ok(R.SHAPES.every((s, i) => { let ok = true; for (let v = 0; v <= 1.0001; v += 0.02) { const h = R.hw(i, v); if (!(h >= 0 && h <= 1)) ok = false; } return ok; }), '半寬永遠在 0–1 之間');
    t.ok(R.hw(5, 0.1) < R.hw(1, 0.1) && R.hw(5, 0.4) < R.hw(0, 0.4), '尖形在指尖比方形、圓形窄');
  }

  t.section('款式庫與款式辨認');
  {
    t.eq(R.STYLES.map((s) => s.n), ['純色', '漸層', '貓眼', '法式', '蝴蝶結', '珍珠', '星月', '玻璃感', '地雷系', '夢幻甜系', '自訂圖案'], '規格書的十一種款式');
    t.eq(R.styles(R.blank()), [], '空白的手看不出款式');
    R.STYLES.filter((s) => s.k !== 'custom').forEach((s) => {
      const D = R.preset(R.blank(), s.k, ALL, {});
      t.ok(R.styles(D).indexOf(s.k) >= 0 && R.painted(D) === 5, '套用「' + s.n + '」到五片：五片都上色，而且看得出是' + s.n);
      t.ok(R.neat(D) === 1 && R.size(D) < 400, '「' + s.n + '」的飾品都在甲面上，資料不大');
    });
    const one = R.blank(); R.preset(one, 'pearl', [2], {});
    t.ok(R.painted(one) === 1 && one.n[2].dc.length === 3 && R.styles(one).indexOf('pearl') >= 0, '只套一片珍珠：那一片排三顆');
    const c = R.preset(R.blank(), 'solid', ALL, { base: 8 }); c.n[1].st.push({ c: 12, w: 1, p: [10, 10, 30, 30] });
    t.ok(R.styles(c).indexOf('custom') < 0, '只有一片有手繪：還不算自訂圖案');
    c.n[2].st.push({ c: 12, w: 1, p: [10, 10] });
    t.ok(R.styles(c).indexOf('custom') >= 0, '兩片有手繪：算自訂圖案');
    const keep = R.preset(R.blank(), 'solid', ALL, { base: 3 }); R.preset(keep, 'cat', ALL, {});
    t.eq(keep.n.map((n) => n.b), [3, 3, 3, 3, 3], '已經上了底色再套款式：底色留著');
    const g = R.preset(R.blank(), 'star', ALL, { noGlit: true });
    t.ok(g.n.every((n) => n.g === 0), 'noGlit：星月不撒亮粉');
    const j = R.preset(R.blank(), 'jirai', ALL, { no3d: true });
    t.ok(!j.n.some((n) => n.dc.some((d) => R.DECALS[d.t].d3)) && R.styles(j).indexOf('jirai') >= 0, 'no3d：地雷系改用愛心，一樣看得出來');
    t.eq(R.cards(['solid', 'jirai', 'nope']).map((x) => [x.id, x.cat, x.rare]), [['nail.style.solid', '飾品', '普通'], ['nail.style.jirai', '飾品', '精緻']], '款式卡：代號 nail.style.<款式>，分類是飾品');
    t.ok(R.cards(R.STYLES.map((s) => s.k)).length === 3 && R.cards(R.STYLES.map((s) => s.k)).every((x) => x.story.length >= 8 && x.n.indexOf('美甲款式卡・') === 0), '一次最多三張，每張都有一句說明');
  }

  t.section('報價');
  {
    t.eq(R.price(R.blank()), 0, '什麼都沒做：0 NC');
    const D = R.preset(R.blank(), 'solid', ALL, { base: 1 });
    t.eq(R.price(D), 100, '五片純色：5 × 20');
    D.t = 1; t.eq(R.price(D), 110, '加亮面封層 +10');
    D.n[0].f = 3; t.eq(R.price(D), 128, '一片貓眼 +18');
    D.n[1].g = 2; t.eq(R.price(D), 138, '一片滿版亮粉 +10');
    D.n[2].dc.push({ t: 5, x: 32, y: 32, tn: 0, z: 1, r: 0 }); t.eq(R.price(D), 154, '一個蝴蝶結 +16');
    D.n[3].st.push({ c: 0, w: 0, p: [1, 1] }, { c: 0, w: 0, p: [5, 5] }); t.eq(R.price(D), 169, '一片手繪 +15（不管幾筆）');
    const b = R.blank(); b.t = 3; t.eq(R.price(b), 0, '只上封層、沒有別的：不收錢');
  }

  t.section('美甲燈');
  t.eq([null, undefined, -1, 0, 0.3, 0.549, 0.55, 0.79, 0.8, 0.9, 1, 1.01, 1.25].map((p) => R.cureQ(p).k), ['none', 'none', 'none', 'wet', 'wet', 'wet', 'tacky', 'tacky', 'good', 'good', 'good', 'over', 'over'], '沒照、還沒乾、有點黏、剛好（0.8–1.0）、照太久');
  t.eq([null, 0.3, 0.7, 0.9, 1.2].map((p) => R.cureQ(p).q), [0, 0.25, 0.6, 1, 0.7], '固化的品質分');

  t.section('手藝分：做得好、普通、很差');
  {
    const perfect = R.auto(1, 'free').D, mid = R.auto(0.6, 'free').D, bad = R.auto(0.3, 'free').D;
    const a = R.craft(perfect, { mode: 'free', cure: 0.9 }), b = R.craft(mid, { mode: 'free', cure: 0.7 }), c = R.craft(bad, { mode: 'free', cure: 0.45 }), z = R.craft(R.blank(), { mode: 'free', cure: null });
    t.eq([a.score, z.score], [100, 0], 'free：五片上色＋有設計＋封層＋固化剛好＝100；空白的手＝0');
    t.ok(a.score > b.score && b.score > c.score && c.score > z.score, 'free：好 ' + a.score + ' > 普通 ' + b.score + ' > 差 ' + c.score + ' > 沒做 ' + z.score);
    t.ok(b.score >= 55 && b.score <= 85 && c.score >= 15 && c.score <= 45, 'free：普通和差的分數在合理的範圍');
    const plain = R.preset(R.blank(), 'solid', ALL, { base: 1 }); plain.t = 1;
    t.eq(R.craft(plain, { mode: 'free', cure: 0.9 }).score, 75, 'free：五片純色＋封層＋固化剛好，沒有任何設計＝75');
    t.eq(R.craft(plain, { mode: 'free', cure: 1.2 }).score, 68, 'free：照太久少 7.5 分（四捨五入）');
    t.eq(R.craft(plain, { mode: 'free', cure: null }).score, 50, 'free：沒照燈少 25 分');
    t.eq([R.craft(plain, { mode: 'order', cure: 0.9, tidy: 1 }).score, R.craft(plain, { mode: 'order', cure: 0.9, tidy: 0 }).score, R.craft(plain, { mode: 'order', cure: 0.9, tidy: 0.5 }).score], [100, 90, 95], 'order：整理工作台佔 10 分');
    const off = clone(plain); off.t = 0;
    t.eq(R.craft(off, { mode: 'order', cure: 0.9, tidy: 1 }).score, 85, 'order：沒上封層少 15 分');
    const messy = clone(plain); for (let i = 0; i < 6; i++) messy.n[0].dc.push({ t: 0, x: 0, y: 0, tn: 0, z: 1, r: 0 });
    t.ok(R.neat(messy) === 0 && R.craft(messy, { mode: 'order', cure: 0.9, tidy: 1 }).score === 90, '飾品放在甲面外、一片擠太多：整齊度 0，少 10 分');
    t.eq(a.parts.map((p) => p[0]), ['上色', '有設計的指甲', '封層', '美甲燈'], 'free 的明細');
    t.eq(R.craft(plain, { mode: 'order', cure: 0.9, tidy: 1 }).parts.map((p) => p[0]), ['上色', '封層', '美甲燈', '整理工作台'], 'order 的明細');
  }

  t.section('作品資料：編碼、解碼、大小');
  {
    const big = R.blank();
    for (let i = 0; i < 12; i++) R.colorRef(big, '#' + ('0' + (i + 2).toString(16)).slice(-1) + '5' + ('0' + (15 - i).toString(16)).slice(-1));
    big.s = 5; big.t = 3;
    big.n.forEach((n, i) => {
      n.b = 16 + i; n.f = 1 + (i % 4); n.c = 16 + ((i + 5) % 12); n.d = i % 4; n.g = 1 + (i % 3); n.gt = i % 5;
      for (let j = 0; j < R.LIM.decals; j++) n.dc.push({ t: (i + j) % 8, x: 20 + j * 4, y: 20 + j * 5, tn: j % 5, z: j % 3, r: j % 8 });
      for (let j = 0; j < R.LIM.strokes; j++) { const p = []; for (let q = 0; q < 8; q++) p.push((j * 6 + q * 3) % 64, (i * 7 + q * 5) % 64); n.st.push({ c: 16 + ((i + j) % 12), w: j % 3, p }); }
    });
    t.eq(big.n.map((n) => R.ptsOf(n)), [80, 80, 80, 80, 80], '最滿的設計：每片 6 個飾品、10 筆、80 個點');
    const E = R.encode(big), size = JSON.stringify(E).length;
    t.ok(size <= R.LIM.data && size === R.size(big), '最滿的設計編碼後 ' + size + ' 字元，不超過 ' + R.LIM.data);
    t.eq(R.encode(R.decode(E)), E, '解碼再編碼：一模一樣');
    const back = R.decode(E);
    t.eq([back.s, back.t, R.look(back), R.price(back), R.styles(back)], [big.s, big.t, R.look(big), R.price(big), R.styles(big)], '解碼回來：甲型、封層、底色、報價、款式都一樣');
    t.eq(back.n.map((n) => [n.f, n.d, n.g, n.gt, n.dc, n.st.map((s) => [s.w, s.p])]), big.n.map((n) => [n.f, n.d, n.g, n.gt, n.dc, n.st.map((s) => [s.w, s.p])]), '解碼回來：技法、亮粉、每個飾品、每一筆都一樣');
    const r = L.works.add('nail', { n: R.title(big), data: E, score: 88 });
    t.ok(r && r.ok !== false && L.works.count('nail') === 1, '最滿的設計存得進 NeonLib.works（kind nail）');
    const got = L.works.list('nail')[0];
    t.eq(R.encode(R.decode(got.data)), E, '從作品集拿回來的資料解得開，跟原本一樣');
    // 沒用到的自調色不會存
    const lean = R.blank(); R.colorRef(lean, '#123456'); R.colorRef(lean, '#654321'); lean.n[0].b = 17;
    t.eq(R.encode(lean).m, ['642'], '只存有用到的自調色');
    t.eq(R.hex(R.decode(R.encode(lean)), R.decode(R.encode(lean)).n[0].b), '#664422', '重新編號之後顏色還是對的');
    t.eq(R.encode(R.blank()), { v: 1, s: 0, t: 0, n: ['.0c000||', '.0c000||', '.0c000||', '.0c000||', '.0c000||'] }, '空白的設計');
    // 亂七八糟的資料不會壞
    [null, undefined, 7, 'x', [], {}, { n: 'x' }, { n: [1, 2] }, { s: 99, t: -4, m: ['zzz', 5], n: ['zzzzzzzz|9999999999|!!,??', '|', '', null, 'a'] }].forEach((x, i) => {
      let D = null, err = '';
      try { D = R.decode(x); } catch (e) { err = String(e); }
      t.ok(D && D.n.length === 5 && D.s >= 0 && D.s <= 5 && D.t >= 0 && D.t <= 3 && D.n.every((n) => n.b >= -1 && n.b < 16 + D.m.length && n.f >= 0 && n.f <= 4 && Array.isArray(n.dc) && Array.isArray(n.st)) && !err, '壞掉的資料 #' + i + '：解出一份合法的設計，不會丟錯' + err);
    });
    const many = { v: 1, s: 0, t: 0, n: ['1|' + '03z41'.repeat(20) + '|' + new Array(30).fill('c1aabbccdd').join(','), '', '', '', ''] };
    const md = R.decode(many);
    t.ok(md.n[0].dc.length === R.LIM.decals && md.n[0].st.length === R.LIM.strokes, '資料裡塞太多飾品和筆畫：解碼時照上限截掉');
    t.eq(R.simplify([0, 0, 10, 0, 20, 0, 30, 0], 0.9), [0, 0, 30, 0], '筆畫簡化：一直線只留頭尾');
    t.eq(R.simplify([0, 0, 10, 10, 20, 0], 0.9), [0, 0, 10, 10, 20, 0], '筆畫簡化：轉彎的地方留著');
    t.eq([R.simplify([5, 5], 0.9), R.simplify([5, 5, 9, 9], 0.9)], [[5, 5], [5, 5, 9, 9]], '一個點、兩個點：原樣');
    const wig = []; for (let i = 0; i < 300; i++) wig.push(i % 64, Math.round(32 + 20 * Math.sin(i / 9)));
    t.ok(R.simplify(wig, 0.9).length < wig.length / 2, '畫很久的一筆：點會少一半以上');
  }

  t.section('作品的名字、旗標');
  {
    t.eq(R.title(R.blank()), '美甲設計', '空白：美甲設計');
    t.eq(R.title(R.preset(R.blank(), 'solid', ALL, { base: 8 })), '藍色純色美甲', '藍色純色');
    t.eq(R.title(R.preset(R.blank(), 'cat', ALL, {})), '紫色貓眼美甲', '紫色貓眼');
    t.eq(R.title(R.preset(R.blank(), 'jirai', ALL, {})), '地雷系美甲', '地雷系');
    t.eq(R.title(R.preset(R.blank(), 'sweet', ALL, {})), '夢幻甜系美甲', '夢幻甜系');
    const looks = R.STYLES.map((s) => R.look(R.preset(R.blank(), s.k === 'custom' ? 'solid' : s.k, ALL, {})));
    t.ok(looks.every((v) => typeof v === 'string' && v.length <= 40 && /^[a-z]+:[0-9a-f-]{15}$/.test(v)), '旗標 nail.on 的值：甲型:五片底色，不超過 40 字');
    t.eq(R.look(R.blank()), 'round:---------------', '沒上色的指甲記成 ---');
    const D = R.preset(R.blank(), 'solid', ALL, { base: 15 }); D.s = 5;
    t.eq(R.look(D), 'stiletto:222222222222222', '尖形、五片墨黑');
    t.ok(R.STYLES.every((s) => R.title(R.preset(R.blank(), s.k === 'custom' ? 'solid' : s.k, ALL, {})).length <= 24), '名字不超過 24 字');
  }

  t.section('客人的單：產生');
  {
    const SEEDS = Array.from({ length: 150 }, (_, i) => 'nail-' + i);
    let same = true, solvable = true, inBudget = true, shape = true, count = [0, 0, 0], styles = new Set(), bad = [];
    [1, 2, 3].forEach((lv) => SEEDS.forEach((s) => {
      const a = R.genOrder(K.seq(s), lv), b = R.genOrder(K.seq(s), lv), D = R.solve(a.spec), m = R.match(a.spec, D, a.spec.time * 0.6);
      if (JSON.stringify(a) !== JSON.stringify(b)) same = false;
      if (!m || !m.match) { solvable = false; if (bad.length < 4) bad.push([lv, a.spec, m && m.rows.filter((r) => !r[3])]); }
      if (!(R.price(D) > 0 && R.price(D) <= a.spec.budget && a.spec.budget % 10 === 0)) inBudget = false;
      if (!(a.who.n && a.who.face && a.who.skin >= 0 && a.who.skin < R.SKINS.length && a.why && a.want.length >= 6 && a.want.length <= 60 && a.spec.color && a.spec.style && a.spec.time === R.TIME[lv - 1] && a.lv === lv && sorted(R.normSpec(a.spec)) === sorted(a.spec))) shape = false;
      count[lv - 1] += R.needs(a.spec).length; styles.add(a.spec.style);
    }));
    t.ok(same, '同一個種子、同一個難度：每次產生一樣的客人');
    t.eq([solvable, bad], [true, []], '450 張單：照 R.solve 做，每一項都符合（不會點出做不出來的組合）');
    t.ok(inBudget, '最省的做法都在預算內，預算是 10 的倍數');
    t.ok(shape, '每張單：有名字、臉、原因、一句話的需求、顏色、款式、時間，而且 spec 是合法的');
    t.eq(count.map((c) => c / SEEDS.length), [4, 6, 7].map((n) => n), '要求的數量：難度 1 四項、難度 2 六項、難度 3 七項');
    t.eq(styles.size, 11, '十一種款式都點得到');
    t.ok(JSON.stringify(R.genOrder(K.seq('a'), 2)) !== JSON.stringify(R.genOrder(K.seq('b'), 2)), '不同的種子：不同的客人');
    t.eq(R.TIME, [150, 135, 120], '限時：150、135、120 秒');
    let distinct = true;
    [1, 2, 3].forEach((lv) => SEEDS.slice(0, 60).forEach((s) => { const bk = R.book(K.seq(s), lv); if (bk.length !== 3 || !uniq(bk.map((o) => o.who.n)) || !uniq(bk.map((o) => o.spec.style)) || !uniq(bk.map((o) => o.why)) || !uniq(bk.map((o) => o.who.face))) distinct = false; }));
    t.ok(distinct, '預約本：每次三位，名字、款式、原因、臉都不一樣');
    t.eq(JSON.stringify(R.book(K.seq('bk'), 2)), JSON.stringify(R.book(K.seq('bk'), 2)), '預約本也是同一個種子每次一樣');
  }

  t.section('客人的單：呼叫端給的');
  {
    t.eq(R.normSpec({ color: 'pink', color2: 'pink', style: 'cat', shape: 'oval', top: 'matte', avoid: '3d', accent: { finger: 9, item: 'gem' }, budget: 250.4, time: 5, junk: 1 }), { color: 'pink', style: 'cat', shape: 'oval', top: 'matte', avoid: '3d', accent: { finger: 4, item: 'gem' }, budget: 250, time: 30 }, 'normSpec：不認得的鍵丟掉、點綴色不能跟主色一樣、手指夾在 0–4、時間最少 30 秒');
    t.eq(R.normSpec({ color: 'rainbow', style: 'x', shape: 99, top: 'none', avoid: 'all', accent: 'bow', budget: -3, time: 'x' }), { accent: { finger: 3, item: 'bow' } }, 'normSpec：不對的值都丟掉；accent 只給飾品就放無名指');
    t.eq([R.normSpec(null), R.normSpec('x'), R.normSpec({ shape: 2 })], [{}, {}, { shape: 'oval' }], 'normSpec：沒給東西、甲型給編號');
    const o = R.normOrder({ who: { n: '阿澄' }, want: '想要藍色的貓眼', spec: { color: 'blue', style: 'cat' } }, K.seq('x'), 2);
    t.ok(o.who.n === '阿澄' && o.who.face && o.want === '想要藍色的貓眼' && o.spec.time === 135 && o.spec.budget >= R.price(R.solve(o.spec)) && o.given === true && o.lv === 2, 'normOrder：沒給時間照難度、沒給預算照最省的做法估');
    const e = R.normOrder(null, null, 1);
    t.ok(e.who.n === '客人' && e.spec.time === 150 && !e.spec.budget && e.want === '照你的想法做就好。' && R.match(e.spec, R.solve(e.spec), 20).n === 1, 'normOrder：什麼都沒給＝一位隨你發揮的客人（只看時間）');
    t.eq(R.wantText({ color: 'pink', style: 'french', top: 'matte' }), '想要粉色系的法式款，要霧面封層。', '需求的一句話');
    t.eq(R.wantText({ style: 'custom', color: 'blue' }), '想要藍色系、上面有手繪圖案的款式。', '自訂圖案的說法');
    t.eq(R.needs({ color: 'pink', style: 'cat', color2: 'white', accent: { finger: 3, item: 'gem' }, avoid: 'glitter', shape: 'oval', top: 'jelly', budget: 200, time: 135 }).map((n) => n.k), ['color', 'style', 'color2', 'accent', 'avoid', 'shape', 'top', 'budget', 'time'], '九種要求，順序固定');
  }

  t.section('對單');
  {
    const spec = { color: 'pink', style: 'cat', color2: 'blue', accent: { finger: 2, item: 'gem' }, avoid: 'glitter', shape: 'oval', top: 'jelly', budget: 220, time: 135 };
    const D = R.solve(spec), m = R.match(spec, D, 90);
    t.ok(m.match && m.hit === 9 && m.n === 9 && near(m.ratio, 1), '照單做：九項全中');
    t.eq(m.rows.map((r) => r[4]), ['color', 'style', 'color2', 'accent', 'avoid', 'shape', 'top', 'budget', 'time'], '每一列的鍵');
    t.ok(m.rows.every((r) => r.length === 5 && typeof r[0] === 'string' && typeof r[1] === 'string' && typeof r[2] === 'string' && r[3] === true), '每一列：[名稱, 客人要, 你做的, 對不對, 鍵]');
    const total = Object.keys(R.NEED_W).reduce((s, k) => s + R.NEED_W[k], 0);
    ['color', 'style', 'color2', 'accent', 'avoid', 'shape', 'top'].forEach((k) => {
      const sk = {}; sk[k] = 1; const m2 = R.match(spec, R.solve(spec, sk), 90), miss = m2.rows.filter((r) => !r[3]).map((r) => r[4]);
      t.ok(miss.indexOf(k) >= 0 && !m2.match, '故意不照「' + k + '」做：那一項打叉（' + miss.join('、') + '）');
      if (miss.length === 1) t.ok(near(m2.ratio, (total - R.NEED_W[k]) / total), '只錯「' + k + '」：符合比例少掉它的份量');
    });
    t.ok(!R.match(spec, D, 136).match && R.match(spec, D, 135).match && R.match(spec, D, 136).rows[8][3] === false, '超過時間：時間那一項打叉');
    t.eq(R.match(spec, D, null).n, 8, 'usedSec 是 null：不看時間（設計中即時對單用）');
    const pricey = clone(D); pricey.n.forEach((n) => { n.dc.push({ t: 5, x: 32, y: 40, tn: 0, z: 1, r: 0 }); });
    t.ok(R.price(pricey) > spec.budget && R.match(spec, pricey, 90).rows[7][3] === false, '超過預算：預算那一項打叉');
    const none = R.match(spec, R.blank(), 10);
    t.ok(none.hit === 0 && none.ratio === 0, '空白的手：一項都不算（不會因為「沒有亮粉」「沒超過預算」而得分）');
    const two = R.blank(); two.n[0].b = 1; two.n[1].b = 1; two.s = 2; two.t = 3;
    t.eq(R.match(spec, two, 10).hit, 0, '只上兩片：還不開始算');
    two.n[2].b = 1;
    t.ok(R.match(spec, two, 10).hit >= 4, '上了三片：開始算（顏色、避開、甲型、封層…）');
    t.eq(R.match({}, D, null), null, '沒有任何要求：回傳 null');
    t.ok(R.match({ color2: 'white' }, R.solve({ color: 'pink', style: 'cat' }), null).rows[0][3] === true && R.match({ color2: 'white' }, R.solve({ color: 'pink', style: 'solid' }), null).rows[0][3] === false, '點綴色：技法的第二個顏色（貓眼的白光）也算，純色就沒有');
    const dark = R.solve({ color: 'pink', style: 'solid', avoid: 'dark' }); dark.n[4].b = 9;
    t.ok(R.match({ avoid: 'dark' }, dark, null).rows[0][3] === false && R.match({ avoid: 'dark' }, R.solve({ color: 'pink', style: 'solid' }), null).rows[0][3] === true, '不要深色：有一片海軍藍就不行');
    const mixD = R.solve({ color: 'pink', style: 'solid' }), ci = R.colorRef(mixD, '#' + R.mix('#8FD0FF', '#27397A', 0.5)); mixD.n.forEach((n) => { n.b = ci; });
    t.ok(R.match({ color: 'blue' }, mixD, null).rows[0][3] === true, '自己調出來的藍色也算藍色系');
  }

  t.section('一局的分數');
  {
    const SEEDS = Array.from({ length: 60 }, (_, i) => 'sc-' + i);
    let mono = true, top = true, spread = [], worst = null;
    [1, 2, 3].forEach((lv) => SEEDS.forEach((s) => {
      const o = R.genOrder(K.seq(s), lv), sc = [1, 0.9, 0.6, 0.3, 0].map((q) => { const a = R.auto(q, 'order', o.spec, null); return R.final('order', a.D, { spec: o.spec, cure: a.cure < 0 ? null : a.cure, tidy: a.tidy, used: o.spec.time * a.used }).score; });
      if (!(sc[1] > sc[3] && sc[0] >= sc[1] && sc[1] >= sc[2] && sc[2] >= sc[3] && sc[3] >= sc[4])) { mono = false; worst = [lv, s, sc]; }
      if (sc[0] !== 100 || sc[1] < 90) top = false;
      spread.push(sc[1] - sc[3]);
    }));
    t.eq([mono, worst], [true, null], 'order：品質越高分數越高（180 張單；auto(0.9) 一定比 auto(0.3) 高）');
    t.ok(top, 'order：全部照做＝100 分，auto(0.9) 至少 90');
    t.ok(Math.min.apply(null, spread) >= 15, 'order：auto(0.9) 和 auto(0.3) 至少差 15 分（最少差 ' + Math.min.apply(null, spread) + '）');
    const fr = [1, 0.9, 0.6, 0.3, 0].map((q) => { const a = R.auto(q, 'free', null, null); return R.final('free', a.D, { cure: a.cure < 0 ? null : a.cure }).score; });
    t.ok(fr[0] === 100 && fr[1] > fr[2] && fr[2] > fr[3] && fr[3] > fr[4] && fr[4] === 0, 'free：' + fr.join(' ≥ '));
    const spec = { color: 'pink', style: 'cat', budget: 300, time: 150 }, D = R.solve(spec);
    const f = R.final('order', D, { spec, cure: 0.9, tidy: 1, used: 80 });
    t.eq([f.score, f.craft.score, f.match.match, f.price], [100, 100, true, R.price(D)], 'order：手藝 100＋全中＝100');
    const half = R.final('order', R.solve(spec, { style: 1 }), { spec, cure: 0.9, tidy: 1, used: 80 });
    t.eq(half.score, Math.round(100 * 0.45 + half.match.ratio * 100 * 0.55), 'order：分數＝手藝 45%＋符合比例 55%');
    t.ok(half.score < 100 && half.match.ratio < 1, '款式不對：分數掉下來（' + half.score + '）');
    t.eq(f.parts.slice(0, 4).map((p) => p[1].charAt(0)), ['✓', '✓', '✓', '✓'], '結算卡的明細：每一項要求打勾或打叉');
    t.ok(f.parts.length === 8 && f.parts.every((p) => p.length >= 2 && p.length <= 3), '明細：四項要求＋四項手藝');
    const loose = R.final('order', D, { spec: {}, cure: 0.9, tidy: 1, used: 10 });
    t.eq([loose.score, loose.match], [100, null], '沒有任何要求的單：只看手藝');
    t.ok(R.comment(f, { n: '小雨' }).indexOf('小雨') >= 0 && R.comment(half, { n: '小雨' }) !== R.comment(f, { n: '小雨' }), '顧客評價會提到客人的名字，對單的結果不同、評價也不同');
    t.ok(R.comment(R.final('order', D, { spec, cure: 0.3, tidy: 1, used: 80 }), null).indexOf('還沒乾') >= 0, '沒乾就交給客人：評價會提到');
    t.ok(uniq([95, 80, 60, 40, 10].map(R.freeText)), 'free 的評語分五段');
  }

  t.section('整理工作台');
  {
    t.eq(R.TIDY.items.length, 5, '五樣東西');
    t.ok(R.TIDY.items.every((it) => R.TIDY.zones.some((z) => z[0] === it[3])), '每樣東西都有該放的地方');
    t.eq([R.tidyScore({}), R.tidyScore(null), R.tidyScore({ gel: { ok: true, miss: 0 } }), R.tidyScore({ gel: { ok: true, miss: 2 } }), R.tidyScore({ gel: { ok: false, miss: 3 } })], [0, 0, 0.2, 0.1, 0], '一次放對 1、放錯過 0.5、沒收 0');
    const all = {}; R.TIDY.items.forEach((it) => { all[it[0]] = { ok: true, miss: 0 }; });
    t.eq(R.tidyScore(all), 1, '全部一次放對＝1');
  }

  t.section('控制器：沒有畫面也算得出快速完成');
  {
    const def = G.def.modes;
    const c1 = def.free.make({ mode: 'free', rnd: K.seq('q1'), level: 1, arg: {} }), q1 = c1.quick({}, 60);
    t.ok(q1.score === 60 && q1.work && q1.work.kind === 'nail' && JSON.stringify(q1.work.data).length <= R.LIM.data && R.painted(R.decode(q1.work.data)) >= 1 && q1.out.quick === true, 'free 快速完成：分數照外殼給的，存一件簡單的作品');
    t.eq(q1.fx, { flags: { 'nail.on': R.look(R.decode(q1.work.data)) } }, 'free 快速完成：旗標 nail.on 就是那件作品的樣子');
    t.ok(/^[a-z][a-z0-9_.:-]{0,47}$/i.test('nail.on') && q1.fx.flags['nail.on'].length <= 40, '旗標的鍵和值都合規定');
    const c2 = def.order.make({ mode: 'order', rnd: K.seq('q2'), level: 2, arg: {} }), q2 = c2.quick({}, 55);
    t.ok(q2.score === 55 && !q2.work && !q2.fx && q2.out.who === c2.book[0].who.n && q2.text.indexOf(c2.book[0].who.n) >= 0, 'order 快速完成：接預約本的第一位，不存作品');
    t.ok(c2.book.length === 3 && c2.S.order === null, 'order：沒給單就準備一本三位客人的預約本');
    const c3 = def.order.make({ mode: 'order', rnd: K.seq('q3'), level: 3, arg: {}, order: { who: { n: '店長' }, spec: { color: 'red', style: 'french' } } });
    t.ok(c3.book === null && c3.S.order.who.n === '店長' && c3.S.order.spec.time === 120 && c3.S.keep === false, 'order：呼叫端給了單就直接用那一張');
    const id = L.works.list('nail')[0].id, c4 = def.free.make({ mode: 'free', rnd: K.seq('q4'), level: 1, arg: { work: id } });
    t.eq(R.encode(c4.D), L.works.list('nail')[0].data, 'free：arg.work 指定一件作品，就從那一件接著改');
    const c5 = def.free.make({ mode: 'free', rnd: K.seq('q5'), level: 1, arg: { work: 'nope' } });
    t.eq(R.encode(c5.D), R.encode(R.blank()), 'free：找不到那件作品就從空白開始');
    t.eq(w.warns.concat(w.errors), [], '整個過程沒有警告或錯誤');
  }
};
