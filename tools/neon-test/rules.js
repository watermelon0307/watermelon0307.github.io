/* 新霓市・規則測試執行器——不用瀏覽器、不碰網路（Node vm＋假本體 fakehost.js）
 *
 *   node tools/neon-test/rules.js            跑 tools/neon-test/rules/ 裡全部的 *.test.js
 *   node tools/neon-test/rules.js world      只跑檔名含 world 的（可以給好幾個）
 *   node tools/neon-test/rules.js -v         每一段都列出來
 *
 * 一個測試檔：module.exports = async function (t) { … }
 *   t.section(名稱)                 之後的檢查都算在這一段（失敗時會印出來）
 *   t.ok(條件, 說明) / t.eq(實際, 應該, 說明)      eq 比的是 JSON 字串
 *   t.throws(fn, 說明)              fn 應該丟錯
 *   t.fake                          = require('./fakehost.js')；t.fake.makeWorld({ coin, day, dist, loc, age, skills… }) 做一個假的新霓市
 *   t.world(opts)                   = t.fake.makeWorld(opts) 之後載好 os/neon/world.js（opts.files 可以再列要載的檔案）
 *   t.read(相對路徑)                讀倉庫裡的檔案（字串）
 *   t.simp(文字)                    回傳文字裡常見的簡體字（陣列；空的才對）
 *   t.lint(相對路徑)                原始碼的共同規則：'use strict'、沒有整行 =======、沒有簡體字（各算一項檢查）
 *   t.root                          倉庫根目錄
 * 沒接住的錯誤（unhandledRejection／uncaughtException）算在當時那個測試檔的失敗裡。有失敗就以非 0 結束。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const fake = require('./fakehost.js');

const ROOT = path.join(__dirname, '../..');
const DIR = path.join(__dirname, 'rules');
const args = process.argv.slice(2);
const verbose = args.includes('-v');
const filters = args.filter((a) => a[0] !== '-');
const files = (fs.existsSync(DIR) ? fs.readdirSync(DIR) : []).filter((f) => /\.test\.js$/.test(f)).sort()
  .filter((f) => !filters.length || filters.some((k) => f.includes(k)));
const TIMEOUT = 120000;   // 單一測試檔最多跑這麼久（毫秒）

// 常見的簡體字（台灣繁體中文裡不會出現的字形；兩邊通用的字不列，例如「老么」的么、「晒衣服」的晒）
const SIMP = '这们个来时说对过还为发会经样点进现开关买卖门问间东车话让给从电视厅创边写见觉读认识选择单钱币账务员体动态应该吗亲爱师无报纸级练习库节约饭团鸡鲜坏维换装饰颜层专长绘画乐语园艺设计线图灯记录书馆历产网页众实尽听机处订议请谁谢题调证据结档钟钢谱鸣华兴学尔气广场张闭头风飞鱼鸟马龙战绝红绿蓝银铁讯详丢弃价饮贝费资赛岁岛带帮归当总惊护担损数断旧显权条极标欢汉汤沟灵热爷独猫环疗监盘码确礼离积称竞笔简篮纪纯绍缘职联胜脑脸苏药营虽补观规览许论评词译误谈负贡财责败货质贴赞赶轻较辆达运远违连迟递遗邮锁错键镜闪闲闻阅队阳阴阵际陆陈险随隐难雾领频顾饼驱验骑麦黄齐龟块够购贵双号与业丽举义乌乡亚亿仅传伤伦伟侧储儿兑兰养冻净减凤击则刚剧劝办励劳势区医协压县参变叙吓启响围圆圣坚垫墙声壳备复夹夺奋奖妈妇娱孙宁宝审宪宫宽宾寻导尘尝屿岗峡帅帐帜庄庆废异弯弹强径忆忧怀恋恳恶悬惯愤懒戏执扩扫扬抚抢拟拥挡挥捞掷搁摄摆摇撑敌旷晓晕暂术杀杂杨构枪柜栏树桥梦检楼横欧毁毕汇泪泼洁浅测济浏涂涛润涨渐渔湾湿满滤滨滩潜澜灭灾炉烂烛烟烦烧牺状犹狮献猎玛琐畅痒疯瘾皱盐盖矿砖础硕祸秃稳窃窍窜窝竖筹筛签篱类紧纠纤纲纳纵纷纹纺组细织终绑绒绕络统绣续绩绪绳绵综缓编缩罗罚罢羡翘耸聪肃肠肤肿胀胁胶腾舰舱艰艳芦苍荐荣莲获萝萧蒋蔷虏虑虾蚀蚁蚂蛮衔衬袄袜袭觅触誉讥讨训讲讳讶访诈诉诊试诗诚诞询诬诱诸课谅谊谋谎谐谓谜谣谦谨谬贞贤贩贪贫贯贱贷贸贺贼赁赋赌赏赐赔赖赚赠赢赵趋跃践踊躯轨转轮软轰载辅辈辉输辞辩辽迁迈适逊逻邓邻郑酝酱酿释钉针钓钙钞钥钦钩钮钻铃铅铜铝铺链销锅锐锤锦镇闯闷闹阀阁阶隶雏霉静韩顶项顺须顽顿预颇颗额飘饥饱饲饺饿馈馒驳驴驶驻驾骂骄骗骚骤鲁鲸鸥鸦鸭鸽鹅鹤鹰齿龄';
const SIMP_SET = new Set(SIMP);
function simp(str) { const out = new Set(); for (const ch of String(str || '')) if (SIMP_SET.has(ch)) out.add(ch); return [...out]; }

function makeT(file) {
  const st = { pass: 0, fail: 0, failures: [], section: '' };
  const where = () => (st.section ? '〔' + st.section + '〕' : '');
  const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
  const t = {
    st, file, root: ROOT, fake, read, simp,
    section(n) { st.section = String(n); if (verbose) console.log('  · ' + n); },
    ok(c, msg) { if (c) st.pass++; else { st.fail++; st.failures.push(where() + ' ' + msg); } return !!c; },
    eq(a, b, msg) { const x = JSON.stringify(a), y = JSON.stringify(b); if (x === y) { st.pass++; return true; } st.fail++; st.failures.push(where() + ' ' + msg + '\n      實際：' + x + '\n      應該：' + y); return false; },
    throws(fn, msg) { let threw = false; try { fn(); } catch (e) { threw = true; } return t.ok(threw, msg); },
    world(opts) { const w = fake.makeWorld(Object.assign({}, opts, { files: null })); w.load('os/neon/world.js'); ((opts && opts.files) || []).forEach((f) => w.load(f)); return w; },
    lint(rel) {
      const src = read(rel), body = src.replace(/const SIMP = '[^']*';/, '');
      t.ok(/'use strict'/.test(src), rel + ' 有 \'use strict\'');
      t.ok(!src.split(/\r?\n/).some((l) => l === '======='), rel + ' 沒有整行 ======= 的行');
      t.eq(simp(body), [], rel + ' 沒有簡體字');
    }
  };
  return t;
}

(async () => {
  let fail = 0, pass = 0, cur = null;
  const stray = (kind) => (e) => { const msg = kind + '：' + ((e && e.stack) || e); if (cur) { cur.st.fail++; cur.st.failures.push(msg); } else { fail++; console.log('    ' + msg); } };
  process.on('unhandledRejection', stray('沒接住的 Promise 錯誤'));
  process.on('uncaughtException', stray('沒接住的錯誤'));
  if (!files.length) { console.log('沒有找到測試檔' + (filters.length ? '（檔名含：' + filters.join('、') + '）' : '') + '：' + path.relative(ROOT, DIR) + '/*.test.js'); process.exit(1); }
  for (const f of files) {
    const t = makeT(f); cur = t;
    let timer = null;
    try {
      const fn = require(path.join(DIR, f));
      if (typeof fn !== 'function') throw new Error('測試檔要寫成 module.exports = async function (t) { … }');
      await Promise.race([Promise.resolve(fn(t)), new Promise((_, no) => { timer = setTimeout(() => no(new Error('超過 ' + TIMEOUT / 1000 + ' 秒沒有結束')), TIMEOUT); })]);
    } catch (e) { t.st.fail++; t.st.failures.push('測試檔丟錯：' + ((e && e.stack) || e)); }
    clearTimeout(timer);
    await new Promise((r) => setTimeout(r, 0));   // 讓剛才排進去的微任務跑完，沒接住的錯誤才算得到這個檔案頭上
    pass += t.st.pass; fail += t.st.fail;
    console.log((t.st.fail ? '✗ ' : '✓ ') + f + '  ' + t.st.pass + ' 過' + (t.st.fail ? '、' + t.st.fail + ' 失敗' : ''));
    t.st.failures.forEach((x) => console.log('    ' + x));
  }
  cur = null;
  console.log('\n共 ' + pass + ' 過、' + fail + ' 失敗');
  process.exit(fail ? 1 : 0);
})();
