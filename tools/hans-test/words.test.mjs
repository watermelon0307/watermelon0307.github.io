// 簡體用語轉換（yw-hans.js 的 WORDS）：台灣說法換成大陸說法，而且不能換錯。
// 用法：node tools/hans-test/words.test.mjs
import fs from 'fs'; import vm from 'vm'; import path from 'path'; import { fileURLToPath } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ctx = { localStorage: { getItem: () => '' }, document: { body: null, addEventListener() {}, documentElement: {} }, MutationObserver: class { observe() {} }, console, addEventListener() {} };
ctx.window = ctx; ctx.top = {}; vm.createContext(ctx); vm.runInContext(fs.readFileSync(path.join(ROOT, 'yw-hans.js'), 'utf8'), ctx);
const conv = ctx.YWHans.conv;
const CASES = [
  // 該換的
  ['春枝阿嬤說：妳好喔！', '春枝奶奶说：你好哦！'],
  ['滷肉飯阿嬤', '卤肉饭奶奶'], ['回收阿伯', '回收大爷'], ['頭家娘', '老板娘'],
  ['略過', '跳过'], ['第三月台', '第三站台'], ['便利商店', '便利店'], ['十公尺外', '十米外'], ['一公分七針', '一厘米七针'],
  ['帳號、結帳', '账号、结账'], ['語音訊息', '语音消息'], ['接收電視訊號', '接收电视信号'], ['回覆', '回复'], ['螢幕', '屏幕'],
  ['公車站、公車', '公交站、公交车'], ['程式碼、程式', '代码、程序'], ['設定鬧鐘', '设置闹钟'], ['影片', '视频'], ['很著名', '很著名'],
  ['已經是简体的阿嬷', '已经是简体的奶奶'],
  // 不能換錯的
  ['帳篷、蚊帳', '帐篷、蚊帐'], ['方程式', '方程式'], ['遊戲設定', '游戏设定'], ['角色設定', '角色设定'], ['電影片段', '电影片段'],
  ['鳳梨酥', '凤梨酥'], ['公分母', '公分母'], ['很機車', '很机车'], ['格瓦斯', '格瓦斯'], ['額外送你', '额外送你'],
  ['留著名字', '留着名字'], ['直播主題', '直播主题'], ['辨識度', '辨识度'], ['另一個資料庫', '另一个数据库'], ['室內用', '室内用'],
  ['中國小生意', '中国小生意'], ['蛤蜊', '蛤蜊'], ['阿伯拉罕', '阿伯拉罕'], ['投資訊息', '投资消息'],
];
let fail = 0;
for (const [a, want] of CASES) { const got = conv(a), again = conv(got); if (got !== want || again !== got) { fail++; console.log('✗ ' + a + ' → ' + got + (got !== want ? '（應該是 ' + want + '）' : '') + (again !== got ? '（再轉一次變成 ' + again + '）' : '')); } }
console.log((fail ? '✗' : '✓') + ' 簡體用語：' + (CASES.length - fail) + '／' + CASES.length + ' 通過');
process.exit(fail ? 1 : 0);
