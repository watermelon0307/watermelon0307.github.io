// node tools/live2d/l2d-emotion.test.js —— os/l2d-emotion.js 的單元測試（純函式，不需要瀏覽器）
'use strict';
const E = require('../../os/l2d-emotion.js');
let pass = 0, fail = 0;
function ok(cond, name, extra) { if (cond) pass++; else { fail++; console.log('FAIL', name, extra !== undefined ? JSON.stringify(extra) : ''); } }
function is(text, want, name) { const r = E.emotionFromText(text); ok(r.emotion === want, (name || text) + ' → ' + want, { got: r.emotion, scores: r.scores }); return r; }

// ── 她設定表的 12 種：括號動作描寫（表格「表情」「鯨尾與呆毛動作」兩欄的寫法）
is('（鯨魚尾巴輕輕晃動）今天天氣真好。', 'happy', '尾巴晃動');
is('（眼睛彎成月牙）', 'happy', '月牙眼');
is('（閉眼叉腰）這點小事難不倒魚魚。', 'smug', '叉腰');
is('（圓眼歪頭）', 'confused', '歪頭');
is('（托腮鼓臉）這個嘛……', 'think', '托腮（鼓臉不搶）');
is('（悄悄把摸魚頁面關掉）', 'slack', '關掉摸魚頁面');
is('（偷偷瞄向旁邊）', 'slack', '偷瞄');
is('（臉頰微紅）', 'shy', '臉紅');
is('（鼓起腮幫子）', 'angry', '鼓腮幫子');
is('（鯨尾拍打地面）', 'angry', '尾巴拍地');
is('（半閉眼睛，打了個哈欠）', 'sleepy', '哈欠');
is('（抱著小飯碗）', 'eat', '抱飯碗');
is('（蚊香眼）', 'overload', '蚊香眼');
is('（瞪大眼睛）', 'bug', '瞪大眼');
is('（舉起雙手，原地跳躍）', 'done', '舉手跳');
is('（呆毛突然豎起來）', 'surprised', '呆毛突然豎起');
is('（垂下耳鰭，眼眶紅紅的）', 'sad', '垂耳含淚');
is('*歪頭* 這是什麼？', 'confused', '星號動作');
is('【打哈欠】好晚了。', 'sleepy', '方頭括號動作');
is('(認真翻閱資料)', 'think', '半形括號');

// ── 語氣詞
is('嘿嘿～', 'happy');
is('哼哼！這下知道大肥魚的厲害了吧！', 'smug');
is('唔……讓大肥魚想一想哦……', 'think');
is('欸？這是什麼？', 'confused');
is('嗚哇！', 'surprised');
is('嗚……', 'sad');
is('吧唧吧唧……魚魚正在消化知識！', 'eat');

// ── 關鍵字與她的詞庫
is('Token 來！飯盆準備好啦！', 'eat');
is('完蛋啦，一不小心又想得太複雜了。', 'overload');
is('這裡有一隻壞蟲蟲！', 'bug');
is('魚魚交作業！', 'done');
is('才、才不是因為被誇才高興的。', 'shy', '才不是（害羞贏過高興）');
is('不要搶我的飯盆！', 'angry', '護食：生氣比吃飯重');
is('好睏……晚安。', 'sleepy');
is('對不起，這次失敗了。', 'sad');

// ── 表情符號、標點
is('收到 🎉', 'done');
is('🤔', 'think');
is('真的嗎？！', 'surprised', '？！');

// ── 沒有線索：回 null，不硬猜
{
  const r = E.emotionFromText('明天下午三點開會。');
  ok(r.emotion === null && r.intensity === 0 && r.cues.length === 0, '沒有線索回 null', r);
  ok(E.emotionFromText('').emotion === null && E.emotionFromText(null).emotion === null, '空字串、null 不會出錯');
}

// ── 括號權重最高：動作描寫贏過句子裡的關鍵字
is('（鼓起腮幫子）好開心。', 'angry', '括號贏過關鍵字');
// ── 明確標記最優先
{
  const r = is('[[表情 shy]] 哼哼！完成啦！', 'shy', '[[表情 …]] 標記');
  ok(r.intensity === 1, '標記的強度是 1');
  is('[[face:難過]] 嘿嘿', 'sad', '標記吃中文別名');
}
// ── 強度：0.5～1，線索越多越強
{
  const a = E.emotionFromText('嘿嘿'), b = E.emotionFromText('（尾巴快速搖擺）嘿嘿～好開心！！！');
  ok(a.intensity >= 0.5 && a.intensity <= 1 && b.intensity <= 1, '強度在 0.5～1', [a.intensity, b.intensity]);
  ok(b.intensity > a.intensity, '線索多的比較強', [a.intensity, b.intensity]);
}
// ── available：角色做不出來的情緒不回
{
  const r = E.emotionFromText('（蚊香眼）嘿嘿', { available: ['neutral', 'happy', 'sad'] });
  ok(r.emotion === 'happy', 'available 過濾', r);
}
// ── cues 有記錄依據
{
  const r = E.emotionFromText('（呆毛突然豎起來）欸？！摸、摸魚？');
  ok(r.cues.some(c => c.type === 'action') && r.cues.some(c => c.type === 'interjection' || c.type === 'word'), 'cues 記下每條線索', r.cues);
}

// ── 別名
ok(E.resolve('normal') === 'neutral' && E.resolve('awkward') === 'shy' && E.resolve('開心') === 'happy' && E.resolve('HAPPY') === 'happy', 'resolve 別名');
ok(E.resolve('不存在的') === 'neutral' && E.resolve('') === 'neutral' && E.resolve(null) === 'neutral', 'resolve 認不得回 neutral');
ok(E.resolve('shy', ['neutral', 'happy']) === 'neutral', 'resolve 尊重 available');
ok(E.EMOTIONS.length === 15 && E.EMOTIONS.every(e => E.LABELS[e]), '15 種情緒都有中文名');

// ── spoken：拿掉舞台指示
ok(E.spoken('（呆毛豎起）你好 *歪頭* 呀[[表情 happy]]') === '你好 呀', 'spoken 拿掉括號與標記', E.spoken('（呆毛豎起）你好 *歪頭* 呀[[表情 happy]]'));

// ── 她的五句試音台詞：整句的主情緒
{
  const S = [
    ['唔……讓大肥魚想一想哦……咦？等等，魚魚好像又把簡單的問題想得太複雜了！', ['think', 'overload']],
    ['嘿嘿～剛才吃了好多白飯，小腦袋現在轉得可快啦！這次一定能把那些偷偷藏起來的壞蟲蟲全部找出來！', ['happy', 'eat', 'bug']],
    ['欸？！摸、摸魚？才沒有呢！魚魚只是稍微看了一下有趣的影片……好嘛好嘛，現在就回去工作！', ['slack', 'surprised']],
    ['哼哼～完成啦！這可是大肥魚認認真真檢查過的成果哦！唔……不過第三個地方好像還可以再改進一下，讓魚魚再看看！', ['smug', 'done']],
    ['咕嚕咕嚕……今天也是一條努力學習新知識的藍色大肥魚！', ['eat', 'happy']]
  ];
  S.forEach(([t, wants], i) => { const r = E.emotionFromText(t); ok(wants.indexOf(r.emotion) >= 0, '試音台詞 ' + (i + 1), { got: r.emotion, scores: r.scores }); });
  // 分句：第四句前半得意／完成，後半轉成思考
  const seg = E.emotionSegments(S[3][0]);
  ok(seg.length >= 2, '第四句會分段', seg.map(s => s.emotion));
  ok(['smug', 'done'].indexOf(seg[0].emotion) >= 0, '第四句開頭是得意或完成', seg[0]);
  ok(seg[seg.length - 1].emotion === 'think', '第四句結尾轉成思考', seg[seg.length - 1]);
  // 分段的位置接得起來，總長等於說出口的字數
  const total = E.spoken(S[3][0]).length;
  ok(seg[0].start === 0 && seg[seg.length - 1].end === total && seg.every((s, i) => i === 0 || s.start === seg[i - 1].end), '分段位置連續', seg.map(s => [s.start, s.end]));
  // 第一句：先思考，後面發現自己想太多
  const s1 = E.emotionSegments(S[0][0]);
  ok(s1[0].emotion === 'think' && s1[s1.length - 1].emotion === 'overload', '第一句：思考 → 過載', s1.map(s => s.emotion));
}
// ── 分句：沒有線索的句子沿用前一句；全部沒有線索時是 null
{
  const seg = E.emotionSegments('嘿嘿～今天天氣真好。我們去散步吧。');
  ok(seg.length === 2 && seg[0].emotion === 'happy' && seg[1].emotion === 'happy', '沿用前一句', seg.map(s => s.emotion));
  const none = E.emotionSegments('明天下午三點開會。記得帶筆電。');
  ok(none.every(s => s.emotion === null), '都沒有線索是 null', none.map(s => s.emotion));
  ok(E.emotionSegments('').length === 0, '空字串回空陣列');
  const br = E.emotionSegments('（歪頭。想了想）這樣嗎？');
  ok(br.length === 1 && br[0].emotion === 'confused', '括號裡有句號不會被切開', br);
}

// ── 收尾（評審第二輪）：她原文的簡體括號動作、否定句、白飯不要句句觸發、嘴硬
is('（呆毛突然竖起来）', 'surprised', '簡體：呆毛突然竖起来');
is('（认真翻阅资料）', 'think', '簡體：认真翻阅资料');
is('（悄悄把摸鱼页面关掉）', 'slack', '簡體：悄悄把摸鱼页面关掉');
is('（鲸鱼尾巴轻轻晃动）', 'happy', '簡體：鲸鱼尾巴轻轻晃动');
is('（抱着小饭碗）', 'eat', '簡體：抱着小饭碗');
is('完蛋啦，小脑袋塞满大米啦！', 'overload', '簡體關鍵字');
is('這段程式碼沒有 bug，放心。', null, '否定：沒有 bug');
is('这段代码没有bug', null, '否定（簡體）：没有bug');
is('今天沒有不開心喔', null, '否定：沒有不開心（不硬猜）');
is('我們等一下再一起看看這個地方的寫法，好不好呢', null, '「等一下再」不是摸魚');
is('你吃飯了嗎？', null, '只提到吃飯：不換表情');
is('嘿嘿～剛才吃了好多白飯！', 'happy', '白飯只算一點點，笑聲贏');
is('才沒有吃白飯不幹活！', 'angry', '嘴硬（沒有 pout 的角色退成生氣）');
is('大肥魚才不肥呢！這叫知識儲備！', 'angry', '招牌狡辯');
{
  const av = ['neutral', 'happy', 'angry', 'eat', 'pout', 'shy'];
  ok(E.emotionFromText('才沒有吃白飯不幹活！', { available: av }).emotion === 'pout', '有 pout 的角色：嘴硬是鼓臉');
  ok(E.emotionFromText('大肥魚才不肥呢！這叫知識儲備！', { available: av }).emotion === 'pout', '有 pout：招牌狡辯鼓臉');
  ok(E.emotionFromText('才、才不是因為被誇才高興的。', { available: av }).emotion === 'shy', '結巴的才、才不是仍是害羞');
}
is('嗚哇！不小心把大米吃光了！', 'surprised', '吃光大米：驚訝');
is('欸嘿……乾飯時間不算摸魚吧？', 'happy', '欸嘿（乾飯、不算摸魚次之）');
// 規則表裡每個有簡體寫法的字都進了對照表（漏了就認不得那個字的簡體）
{
  const fs = require('fs'), path = require('path');
  const hp = path.join(__dirname, '../../yw-hans.js');
  if (fs.existsSync(hp)) {
    const h = fs.readFileSync(hp, 'utf8'), A = Array.from(/var A = '([^']*)'/.exec(h)[1]), B = Array.from(/var B = '([^']*)'/.exec(h)[1]);
    const src = fs.readFileSync(path.join(__dirname, '../../os/l2d-emotion.js'), 'utf8');
    const rules = src.slice(src.indexOf('var ACTIONS = ['), src.indexOf('ACTIONS = wlist('));
    const miss = [];
    A.forEach((c, i) => { if (c !== '睏' && B[i] !== c && rules.indexOf(c) >= 0 && E._t2s[c] !== B[i]) miss.push(c); });
    ok(!miss.length, '繁簡對照表沒有漏字', miss.join(''));
  }
}

console.log(pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
