// 新畫布的起點。每一種都是能直接改字就用的版面，字是提示不是範例資料。make() 每次回一份新的文件。
import { build, tone } from './make.mjs';
import { toDoc, mindDoc, readText } from './diagram/index.mjs';

export const GROUPS = [['idea', '想法'], ['chart', '流程與圖'], ['plan', '規劃'], ['story', '故事與畫面']];
const S = (group, id, name, icon, make, more) => ({ group, id, name, icon, make, ...more });
const chart = (text) => () => toDoc(readText(text));
const INK2 = { color: 'ink-2' };

function affinity() {
  const b = build();
  b.text('大家說了什麼', 0, 0, { size: 28, bold: true });
  [['常常卡住的地方', 'strawberry'], ['現在怎麼解決', 'sea'], ['希望有的', 'matcha'], ['意外的發現', 'cheese']].forEach(([title, t], i) => b.frame(title, i * 372, 64, 348, 320, () => { for (let k = 0; k < 4; k++) b.sticky(k ? '' : '一張寫一件事', 20 + (k % 2) * 160, 52 + Math.floor(k / 2) * 126, t, 148, 114); }));
  return b.doc();
}
function mood() {
  const b = build();
  b.text('這個作品的感覺', 0, 0, { size: 30, bold: true });
  b.picture(0, 64, 380, 480, '主要的畫面'); b.picture(396, 64, 280, 232, '質感'); b.picture(396, 312, 280, 232, '光線'); b.picture(692, 64, 300, 312, '細節');
  [['cheese', '主色'], ['caramel', '輔色'], ['sea', '點綴'], ['cocoa', '深色']].forEach(([c, name], i) => { b.add('shape', 692 + i * 77, 392, 69, 69, { shape: 'ellipse', text: '' }, { fill: c, stroke: c, strokeWidth: 0 }); b.text(name, 692 + i * 77 + 20, 468, { size: 14, ...INK2 }); });
  b.text('字的樣子', 692, 506, { size: 28, font: 'hand' });
  ['安靜', '溫暖', '手作感'].forEach((w, i) => b.shape('pill', w, 1016, 64 + i * 58, 120, 44, { fill: 'surface', stroke: 'line' }));
  b.sticky('不要的感覺：', 1016, 250, 'strawberry', 170, 126);
  return b.doc();
}
function swot() {
  const b = build(), names = [['優勢', '我們本來就擅長', 'matcha'], ['劣勢', '目前比較弱', 'strawberry'], ['機會', '外面有利的變化', 'sea'], ['威脅', '外面不利的變化', 'caramel']];
  b.text('有幫助', 200, 0, { size: 16, ...INK2 }); b.text('有阻礙', 632, 0, { size: 16, ...INK2 }); b.text('內部', -52, 170, { size: 16, ...INK2 }); b.text('外部', -52, 486, { size: 16, ...INK2 });
  names.forEach(([title, hint, t], i) => b.frame(title, (i % 2) * 436, 36 + Math.floor(i / 2) * 316, 420, 300, () => { b.sticky(hint, 20, 52, t, 180, 108); b.sticky('', 216, 52, t, 180, 108); b.sticky('', 20, 172, t, 180, 108); }, { fill: t + '-soft', stroke: t }));
  b.nodes.filter((n) => n.type === 'sticky').forEach((n) => { n.style.fill = 'surface'; });
  return b.doc();
}
function matrix() {
  const b = build();
  [['馬上做', 'matcha', 0, 0], ['排進計畫', 'cheese', 1, 0], ['有空再做', 'sea', 0, 1], ['先不要', 'gray', 1, 1]].forEach(([title, t, x, y]) => { b.add('shape', x * 372, y * 300, 360, 288, { shape: 'round', text: title }, { fill: t + '-soft', stroke: 'none', strokeWidth: 0, align: 'left', valign: 'top', bold: true, fontSize: 17 }); });
  b.line([-24, 600], [-24, -16], { kind: 'straight', color: 'ink-2', width: 2 }); b.line([-24, 612], [744, 612], { kind: 'straight', color: 'ink-2', width: 2 });
  b.text('效果大', -88, -10, INK2); b.text('效果小', -88, 566, INK2); b.text('輕鬆', 0, 624, INK2); b.text('費力', 700, 624, INK2);
  b.sticky('把點子貼到對的格子', 24, 64, 'cheese', 150, 110); b.sticky('', 196, 128, 'cheese', 150, 110); b.sticky('', 396, 84, 'cheese', 150, 110);
  return b.doc();
}
function fishbone() {
  const b = build(), y = 300, head = b.shape('round', '要解決的\n問題', 1040, y - 56, 176, 112, { ...tone('strawberry'), bold: true, fontSize: 18 });
  b.line([0, y], { node: head, side: 'left' }, { kind: 'straight', color: 'ink-2', width: 4, arrow: 'none' });
  [['人', 'cheese'], ['方法', 'sea'], ['工具', 'matcha'], ['材料', 'taro'], ['環境', 'caramel'], ['數據', 'cocoa']].forEach(([name, t], i) => {
    const up = i < 3, k = i % 3, x = 120 + k * 310, end = up ? 28 : 572, tip = x + 190;
    const cat = b.shape('pill', name, x - 60, up ? 0 : 556, 120, 44, { ...tone(t), bold: true });
    b.line({ node: cat, side: up ? 'bottom' : 'top' }, [tip, y], { kind: 'straight', color: t, width: 2.5, arrow: 'none' });
    for (const j of [0, 1]) { const p = (j + 1) / 3, cx = x + (tip - x) * p, cy = end + (y - end) * p + (up ? 12 : -12); b.line([cx - 112, cy], [cx, cy], { kind: 'straight', color: 'ink-3', arrow: 'none' }); b.text(j ? '為什麼' : '可能的原因', cx - 108, cy - 24, { size: 14, ...INK2 }); }
  });
  return b.doc();
}
function compare() {
  const b = build();
  b.text('要選哪一個', 0, 0, { size: 28, bold: true });
  b.add('table', 0, 60, 760, 280, { header: true, side: true, rows: [['', '選項一', '選項二', '選項三'], ['價格', '', '', ''], ['好用嗎', '', '', ''], ['要多久', '', '', ''], ['最擔心的事', '', '', '']] });
  b.sticky('決定：\n因為：', 0, 372, 'matcha', 320, 120); b.sticky('還要再確認的：', 340, 372, 'cheese', 420, 120);
  return b.doc();
}
function concept() {
  const b = build(), c = b.shape('ellipse', '核心概念', 330, 210, 170, 170, { ...tone('cheese'), bold: true, fontSize: 18 });
  const spot = [['定義', 'sea', 20, 0, '是什麼'], ['例子', 'matcha', 640, 0, '例如'], ['相反的', 'strawberry', 700, 250, '不同於'], ['組成', 'taro', 620, 500, '包含'], ['用在哪裡', 'caramel', 60, 500, '用來'], ['來源', 'cocoa', -60, 250, '來自']];
  for (const [name, t, x, y, label] of spot) { const id = b.box(name, x, y, 170, 88, t); b.line(c, id, { label, color: t }); }
  return b.doc();
}

function lanes() {
  const b = build(), id = b.add('shape', 0, 0, 1000, 450, { shape: 'lane', dir: 'row', text: '客人\n店家\n倉庫' }, { fill: 'surface', stroke: 'line' });
  b.in(id, () => {
    const a = b.shape('pill', '下訂單', 74, 50, 120, 50), c = b.shape('round', '確認訂單', 74, 200, 130, 50), d = b.shape('diamond', '有庫存嗎？', 282, 175, 150, 100), e = b.shape('round', '撿貨、包裝', 292, 350, 130, 50), f = b.shape('round', '寄出', 500, 350, 120, 50), g = b.shape('round', '通知客人', 500, 200, 130, 50), h = b.shape('pill', '收到貨', 800, 50, 120, 50);
    const go = (x, y, label) => b.line(x, y, { kind: 'elbow', label });
    go(a, c); go(c, d); go(d, e, '有'); go(d, g, '沒有'); go(e, f); go(f, h); go(g, h);
  });
  return b.doc();
}
function architecture() {
  const b = build(), app = b.icon('smartphone', '手機 App', 0, 60, 'cheese'), web = b.icon('monitor', '網頁', 0, 220, 'cheese'), cdn = b.icon('globe', '內容快取', 200, 220, 'sea');
  let gate, auth, api, job, db, cache, store, mail;
  b.frame('服務', 380, 0, 380, 400, () => { gate = b.icon('router', '入口', 24, 150, 'sea'); auth = b.icon('shield', '登入驗證', 236, 48, 'taro'); api = b.icon('server', '主要服務', 236, 160, 'matcha'); job = b.icon('cpu', '背景工作', 236, 276, 'matcha'); });
  b.frame('資料', 840, 0, 180, 400, () => { db = b.icon('database', '資料庫', 38, 48, 'caramel'); cache = b.icon('zap', '快取', 38, 160, 'caramel'); store = b.icon('hard-drive', '檔案', 38, 276, 'caramel'); });
  mail = b.icon('mail', '寄信服務', 616, 460, 'strawberry');
  const go = (x, y, label = '', more) => b.line(x, y, { kind: 'elbow', label, ...more });
  go(app, gate, 'HTTPS'); go(web, cdn); go(cdn, gate); go(gate, auth); go(gate, api); go(api, db); go(api, cache); go(job, store); go(api, job, '排程', { dash: 'dash' }); go(job, mail);
  return b.doc();
}
function er() {
  const doc = toDoc(readText('classDiagram\n direction LR\n class 會員 {\n +id 編號\n +name 姓名\n +email 信箱\n }\n class 訂單 {\n +id 編號\n +member_id 會員\n +status 狀態\n }\n class 明細 {\n +order_id 訂單\n +product_id 商品\n +qty 數量\n }\n class 商品 {\n +id 編號\n +name 名稱\n +price 價格\n }\n 會員 "1" --> "多" 訂單 : 下單\n 訂單 "1" --> "多" 明細 : 包含\n 商品 "1" --> "多" 明細 : 被買'));
  const tones = ['sea', 'cheese', 'matcha', 'taro'];
  doc.nodes.forEach((n, i) => { n.data.text = n.data.text.replace(/\+/g, '').replace(/\n---\n$/, ''); n.style = { ...n.style, ...tone(tones[i]) }; });
  // 資料表之間：一邊是一條短線（一），一邊是爪子（很多）
  doc.edges.forEach((e) => { Object.assign(e, { headStart: 'bar', headEnd: 'crow', label: e.text, card: undefined, kind: 'elbow' }); delete e.card; });
  return doc;
}
function wires() {
  const b = build(), bar = (x, y, w, h = 12, fill = 'line') => b.add('shape', x, y, w, h, { shape: 'pill', text: '' }, { fill, stroke: 'none', strokeWidth: 0 }), screens = [];
  [['首頁', 0], ['內容', 380], ['完成', 760]].forEach(([name, x], k) => {
    b.text(name, x, -40, { size: 18, bold: true });
    screens.push(b.device('phone', x, 0, () => {
      bar(30, 60, 120, 18, 'ink-3');
      if (k === 0) { b.picture(30, 96, 240, 150, '主視覺'); for (let i = 0; i < 3; i++) { b.add('shape', 30, 266 + i * 78, 240, 66, { shape: 'round', text: '' }, tone()); bar(48, 284 + i * 78, 130); bar(48, 304 + i * 78, 90, 8, 'line-2'); } }
      if (k === 1) { b.picture(30, 96, 240, 220, '圖片'); [200, 230, 180, 210].forEach((w, i) => bar(30, 340 + i * 26, w)); }
      if (k === 2) { b.add('shape', 105, 200, 90, 90, { shape: 'ellipse', text: '好' }, { ...tone('matcha'), fontSize: 24 }); bar(75, 320, 150, 14, 'ink-3'); bar(95, 346, 110); }
      if (k) b.shape('pill', k === 1 ? '主要按鈕' : '回首頁', 30, 530, 240, 50, { fill: 'accent', stroke: 'none', strokeWidth: 0, bold: true });
    }));
  });
  b.line(screens[0], screens[1], { label: '點一張' }); b.line(screens[1], screens[2], { label: '按按鈕' });
  return b.doc();
}

function kanban() {
  const b = build();
  [['想做', 'gray', ['先寫下所有想到的']], ['這週', 'cheese', ['最多放三件', '']], ['進行中', 'sea', ['一次一件']], ['完成', 'matcha', ['']]].forEach(([title, t, cards], i) => b.frame(title, i * 296, 0, 280, 520, () => cards.forEach((c, k) => b.add('shape', 16, 52 + k * 92, 248, 80, { shape: 'round', text: c }, { fill: 'surface', stroke: 'line', align: 'left', valign: 'top' })), { fill: t + '-soft', stroke: t }));
  return b.doc();
}
function timeline() {
  const b = build(); b.line([0, 200], [1180, 200], { kind: 'straight', color: 'ink-3', width: 3 });
  [['開始', '現在', 'cheese'], ['第一個成果', '第 2 週', 'sea'], ['給別人看', '第 4 週', 'taro'], ['修改', '第 6 週', 'caramel'], ['完成', '第 8 週', 'matcha']].forEach(([name, when, t], i) => {
    const x = 90 + i * 230, up = i % 2 === 0, dot = b.add('shape', x - 9, 191, 18, 18, { shape: 'ellipse', text: '' }, { fill: t, stroke: 'surface', strokeWidth: 3 }), card = b.box(name, x - 84, up ? 40 : 284, 168, 76, t, { bold: true });
    b.line({ node: card, side: up ? 'bottom' : 'top' }, { node: dot, side: up ? 'top' : 'bottom' }, { kind: 'straight', color: t, arrow: 'none' }); b.text(when, x - 26, up ? 222 : 160, { size: 14, ...INK2 });
  });
  return b.doc();
}
function roadmap() {
  const b = build(), W = 250;
  ['第一季', '第二季', '第三季', '第四季'].forEach((q, i) => { b.add('shape', 130 + i * W, 0, W - 10, 40, { shape: 'round', text: q }, { fill: 'surface-2', stroke: 'none', strokeWidth: 0, bold: true }); if (i) b.line([125 + i * W, 52], [125 + i * W, 420], { kind: 'straight', arrow: 'none', dash: 'dash', color: 'line' }); });
  [['功能', 'cheese', [[0, 1.4, '先做這個'], [1.5, 1, '接著']]], ['設計', 'taro', [[0, 0.9, '研究'], [1, 2, '新的樣子']]], ['推廣', 'sea', [[2, 1.8, '讓更多人知道']]], ['內部', 'matcha', [[0.5, 1.2, '整理流程'], [3, 0.9, '年度回顧']]]].forEach(([name, t, bars], r) => { const y = 60 + r * 92; b.text(name, 0, y + 24, { size: 16, bold: true }); for (const [from, len, label] of bars) b.shape('pill', label, 130 + from * W, y + 10, len * W - 12, 48, tone(t)); });
  return b.doc();
}
function journey() {
  const b = build(), W = 214, steps = ['知道', '比較', '開始用', '習慣', '推薦'], mood = [60, 88, 96, 34, 18], dots = [];
  steps.forEach((s, i) => b.shape('pill', s, 110 + i * W, 0, W - 14, 46, { ...tone('cheese'), bold: true }));
  [['做什麼', 66, 'sea'], ['想什麼', 176, 'taro']].forEach(([name, y, t]) => { b.text(name, 0, y + 36, { size: 16, bold: true }); steps.forEach((_, i) => b.box(i ? '' : name === '做什麼' ? '他做了什麼動作' : '心裡在想什麼', 110 + i * W, y, W - 14, 96, t)); });
  b.text('心情', 0, 340, { size: 16, bold: true }); b.add('shape', 110, 290, W * 5 - 14, 130, { shape: 'round', text: '' }, { fill: 'surface-2', stroke: 'none', strokeWidth: 0 });
  steps.forEach((_, i) => dots.push(b.add('shape', 110 + i * W + W / 2 - 16, 290 + mood[i], 18, 18, { shape: 'ellipse', text: '' }, { fill: 'strawberry', stroke: 'surface', strokeWidth: 3 }))); dots.slice(1).forEach((d, i) => b.line({ node: dots[i], side: 'right' }, { node: d, side: 'left' }, { color: 'strawberry', width: 3, arrow: 'none' }));
  b.text('可以更好', 0, 472, { size: 16, bold: true }); steps.forEach((_, i) => b.sticky(i ? '' : '這裡可以改什麼', 110 + i * W, 436, 'matcha', W - 14, 100));
  return b.doc();
}
function business() {
  const b = build(), W = 230, cell = (title, hint, x, y, w, h, t) => b.frame(title, x * W, y, w * W - 10, h, () => b.sticky(hint, 14, 48, t, w * W - 38, 92));
  cell('合作夥伴', '誰幫我們做', 0, 0, 1, 380, 'sea'); cell('關鍵活動', '一定要做的事', 1, 0, 1, 185, 'sea'); cell('關鍵資源', '一定要有的東西', 1, 195, 1, 185, 'sea'); cell('價值主張', '幫誰解決什麼', 2, 0, 1, 380, 'cheese');
  cell('顧客關係', '怎麼維持', 3, 0, 1, 185, 'strawberry'); cell('通路', '在哪裡遇到他們', 3, 195, 1, 185, 'strawberry'); cell('目標客群', '最想服務的人', 4, 0, 1, 380, 'strawberry'); cell('成本', '錢花在哪裡', 0, 390, 2.5, 185, 'gray'); cell('收入', '錢從哪裡來', 2.5, 390, 2.5, 185, 'matcha');
  return b.doc();
}
function retro() {
  const b = build();
  [['做得好的', 'matcha', '下次也要這樣'], ['可以更好的', 'strawberry', '說事情，不說人'], ['下次試試', 'cheese', '一次改一件']].forEach(([title, t, hint], i) => b.frame(title, i * 356, 0, 340, 400, () => { for (let k = 0; k < 4; k++) b.sticky(k ? '' : hint, 18 + (k % 2) * 156, 52 + Math.floor(k / 2) * 124, t, 146, 112); }));
  b.frame('決定要做的', 0, 420, 1052, 170, () => b.sticky('誰、做什麼、什麼時候前', 18, 48, 'sea', 300, 100));
  return b.doc();
}
function week() {
  const b = build();
  b.text('這週最重要的一件事：', 0, 0, { size: 20, bold: true });
  ['週一', '週二', '週三', '週四', '週五', '週六', '週日'].forEach((d, i) => b.frame(d, i * 184, 48, 172, 420, () => { if (i === 0) b.sticky('早上先做難的', 11, 48, 'cheese', 150, 92); if (i === 5) b.sticky('留白', 11, 48, 'matcha', 150, 92); }, { fill: i > 4 ? 'matcha-soft' : 'surface', stroke: 'line' }));
  return b.doc();
}
function meeting() {
  const b = build();
  b.frame('今天要談的', 0, 0, 280, 560, () => ['開場', '主要討論', '決定', '下一步'].forEach((t, i) => b.add('shape', 16, 50 + i * 76, 248, 64, { shape: 'round', text: t }, { fill: 'surface-2', stroke: 'none', strokeWidth: 0, align: 'left' })));
  b.frame('討論區', 296, 0, 620, 560, () => { b.sticky('想到就貼上來', 24, 56, 'cheese'); b.sticky('', 190, 56, 'cheese'); b.sticky('', 356, 56, 'sea'); });
  b.frame('決定了', 932, 0, 300, 272, () => b.sticky('一句話寫清楚', 16, 50, 'matcha', 268, 90)); b.frame('要做的事', 932, 288, 300, 272, () => b.sticky('誰・做什麼・期限', 16, 50, 'strawberry', 268, 90));
  return b.doc();
}

function storyboard() {
  const b = build();
  b.text('片名', 0, 0, { size: 28, bold: true });
  ['開場：在哪裡、什麼時候', '主角出現', '發生了什麼', '他怎麼反應', '結果', '最後一個畫面'].forEach((t, i) => b.shot(t, 3, (i % 3) * 304, 60 + Math.floor(i / 3) * 260));
  return b.doc();
}
function people() {
  const b = build(), who = (text, x, y, t, s = 116) => b.shape('ellipse', text, x, y, s, s, { ...tone(t), bold: true }), me = who('主角', 340, 200, 'cheese', 150);
  [['好朋友', 60, 20, 'matcha', '一起長大', 'both'], ['家人', 660, 20, 'sea', '擔心他', 'end'], ['對手', 700, 380, 'strawberry', '互相較勁', 'both'], ['老師', 40, 380, 'taro', '教他', 'end'], ['神祕的人', 365, 470, 'cocoa', '有祕密', 'end']].forEach(([name, x, y, t, label, arrow], i) => { const id = who(name, x, y, t); b.line(i === 1 || i === 3 || i === 4 ? id : me, i === 1 || i === 3 || i === 4 ? me : id, { label, arrow, color: t, width: 2.25, ...(i === 4 ? { dash: 'dash' } : {}) }); });
  return b.doc();
}
function plot() {
  const b = build(), pts = [['平常的日子', 0, 330, 'gray'], ['出事了', 210, 270, 'cheese'], ['試著解決', 420, 180, 'sea'], ['最糟的時候', 640, 340, 'strawberry'], ['拚了', 860, 60, 'caramel'], ['新的日常', 1080, 200, 'matcha']];
  ['第一幕', '第二幕', '第三幕'].forEach((t, i) => { b.text(t, [60, 480, 950][i], -50, { size: 18, bold: true, ...INK2 }); if (i) b.line([[0, 320, 760][i], -40], [[0, 320, 760][i], 500], { kind: 'straight', arrow: 'none', dash: 'dash', color: 'line' }); });
  const dots = pts.map(([name, x, y, t]) => { const d = b.add('shape', x + 60, y, 22, 22, { shape: 'ellipse', text: '' }, { fill: t, stroke: 'surface', strokeWidth: 3 }); b.sticky(name, x, y + 36, t, 146, 84); return d; });
  dots.slice(1).forEach((d, i) => b.line({ node: dots[i], side: 'right' }, { node: d, side: 'left' }, { color: 'caramel', width: 4, arrow: 'none' }));
  return b.doc();
}

export const STARTS = [
  S('idea', 'mind', '心智圖', 'tree-structure', () => mindDoc({ text: '中心主題', children: [{ text: '是什麼', children: [{ text: '重點' }, { text: '例子' }] }, { text: '為什麼', children: [{ text: '原因' }] }, { text: '怎麼做', children: [{ text: '第一步' }, { text: '第二步' }] }, { text: '還不知道的', children: [{ text: '要問誰' }] }] })),
  S('idea', 'affinity', '想法分組', 'sticky-note', affinity), S('idea', 'mood', '情緒板', 'images', mood), S('idea', 'swot', 'SWOT 分析', 'grid-2x2', swot), S('idea', 'matrix', '先做哪一件', 'move', matrix),
  S('idea', 'fishbone', '找原因（魚骨圖）', 'fish', fishbone), S('idea', 'compare', '比較表', 'table', compare), S('idea', 'concept', '概念圖', 'waypoints', concept),
  S('chart', 'flow', '流程圖', 'workflow', chart('開始 → 收到需求 → 說得清楚嗎？ 清楚 → 動手做 : 不清楚 → 再問一次\n再問一次 → 收到需求\n動手做 → 檢查 ? 沒問題 → 完成 : 要改 → 動手做'), { mode: 'flow' }),
  S('chart', 'lanes', '分工流程（泳道）', 'rows-3', lanes), S('chart', 'arch', '系統架構', 'server', architecture),
  S('chart', 'class', 'UML 類別圖', 'box', chart('classDiagram\n class 使用者 {\n +名字\n +信箱\n +登入()\n }\n class 訂單 {\n +編號\n +日期\n +總價()\n }\n class 商品 {\n +名稱\n +價格\n }\n class 付款 {\n <<介面>>\n +付錢()\n }\n class 信用卡 {\n +卡號末四碼\n +付錢()\n }\n class 轉帳 {\n +帳號\n +付錢()\n }\n 使用者 "1" --> "多" 訂單 : 下單\n 訂單 o-- "多" 商品 : 包含\n 訂單 ..> 付款 : 使用\n 付款 <|.. 信用卡\n 付款 <|.. 轉帳')),
  S('chart', 'sequence', 'UML 循序圖', 'arrow-right-left', chart('sequenceDiagram\n actor 使用者\n participant 網頁\n participant 服務\n participant 資料庫\n 使用者->>網頁: 按下登入\n 網頁->>服務: 帳號、密碼\n 服務->>資料庫: 找這個人\n 資料庫-->>服務: 資料\n alt 密碼正確\n 服務-->>網頁: 登入成功\n 網頁-->>使用者: 進到首頁\n else 不正確\n 服務-->>網頁: 說明哪裡錯\n end')),
  S('chart', 'state', 'UML 狀態圖', 'circle-dot', chart('stateDiagram-v2\n [*] --> 草稿\n 草稿 --> 審核中 : 送出\n 審核中 --> 草稿 : 退回\n 審核中 --> 已發布 : 通過\n 已發布 --> 已下架 : 過期\n 已下架 --> 已發布 : 重新上架\n 已下架 --> [*]')),
  S('chart', 'er', '資料表關係（ER）', 'database', er), S('chart', 'wires', '畫面草圖', 'smartphone', wires),
  S('plan', 'kanban', '看板式規劃', 'square-kanban', kanban), S('plan', 'timeline', '時間軸', 'milestone', timeline), S('plan', 'roadmap', '路線圖', 'map', roadmap), S('plan', 'journey', '使用者旅程', 'route', journey),
  S('plan', 'business', '商業模式', 'layout-grid', business), S('plan', 'retro', '回顧', 'history', retro), S('plan', 'week', '一週計畫', 'calendar-days', week), S('plan', 'meeting', '會議白板', 'presentation', meeting),
  S('story', 'storyboard', '分鏡', 'clapperboard', storyboard), S('story', 'people', '角色關係', 'users', people), S('story', 'plot', '故事曲線', 'activity', plot)
];
export const startOf = (id) => STARTS.find((s) => s.id === id) || null;
