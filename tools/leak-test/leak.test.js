// 模型把「思考／規劃」寫進回覆的過濾（index.app.js 的 ywLeak）：2026-12-09 Load 轉帳時把工具名稱、照抄的規則當成台詞送出
// 用法：node tools/leak-test/leak.test.js
const fs = require('fs'), src = fs.readFileSync(process.argv[2] || require("path").join(__dirname, "../../index.app.js"), 'utf8');
const i = src.indexOf('const ywLeakStrong'), j = src.indexOf('function rf(e)');
const { ywLeak, ywLeakOne } = new Function(src.slice(i, j) + ';return {ywLeak, ywLeakOne};')();
let fail = 0; const ok = (c, m) => { console.log((c ? '✓ ' : '✗ ') + m); if (!c) fail++; };
// 一行一行送出（聊天室的做法）：分析行不送
const lines = ['对方要我「转回来给我」。', '我需要把刚才转帐的钱退回/转回给对方。', '手上有工具 wallet_send_transfer 吗？', '看宣告：wallet_send_transfer(amount, note)，可以用！', '金额：52 元。'];
for (const l of lines) { const r = ywLeakOne(l); ok(r.meta && !r.text, '整行拿掉：' + l); }
const long = '话风：Load，学生会长、傲娇/理性、第四面墙，短讯息 2–4 则，每则一行。 不提导演提示。 ……果然又反悔了。 数据原样退回给你了，自己收好。 拿去买你真正想吃的东西吧。 同时调用 wallet_send_transfer(amount=52, note="晚餐基金退回")。 检查是否有动作标记或工具： 工具列表里有 wallet_send_transfer。呼叫它即可。 ……真拿你没办法，这就反悔了吗。 数据已经原样覆写、退回给你了。 记得点收款，别让它停在传输协定里失效了。 拿去买你真正想吃的东西吧。';
const r = ywLeakOne(long);
console.log('   留下：' + r.text);
ok(!/wallet|话风|导演|工具|呼叫|检查/.test(r.text) && /真拿你没办法/.test(r.text) && /拿去买你真正想吃的东西吧/.test(r.text), '長的那一則：分析拿掉、留下最後的正文');
ok(ywLeak(lines.join('\n')) === '', '整段（工具前那一輪）全是分析 → 不送');
// 不能誤刪的正常話
const normal = ['我需要一點時間想想。', '你要我「轉回來」？行，給你。', '金額不重要，你開心就好。', '這是我的工具箱，別亂碰。', '我想要你陪我去看電影。', '……真拿你沒辦法。轉回去了，記得收。', '你的風格很特別。', 'Load：好。', '短訊息就好，別寫長文。', '我得先問問對方的意思嗎？不用，我自己決定。'];
for (const n of normal) { const out = ywLeak(n); ok(out === n, '保留：' + n + (out === n ? '' : ' → 「' + out + '」')); }
process.exit(fail ? 1 : 0);
