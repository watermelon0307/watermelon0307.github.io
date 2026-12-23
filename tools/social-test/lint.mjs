// 好友系統的靜態檢查：引用的圖示、元件、畫面、RPC 名字和參數都要真的存在；文案與樣式的規則；資料庫函式的權限有沒有收好。
//   node tools/social-test/lint.mjs                     全部
//   node tools/social-test/lint.mjs os/den os/social/friend.mjs supabase/migrations/20270321_warmth_link_den.sql
// 「✗」一定要修；「!」看過、確定是故意的就留著（那一行加註解 lint-ok 就不再報）。
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, relative, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
const REPO = join(new URL('./', import.meta.url).pathname, '../..'), args = process.argv.slice(2);
const AREA = ['os/social', 'os/mini', 'os/profile', 'os/moments', 'os/den', 'os/link'], MIG = join(REPO, 'supabase/migrations'), OURS = /^202703(1[1-9]|2\d|3\d)_warmth_link_\w+\.sql$/;
const walk = (d) => (existsSync(d) ? readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; }) : []);
const every = [...AREA.flatMap((d) => walk(join(REPO, d))), ...readdirSync(MIG).filter((f) => OURS.test(f)).map((f) => join(MIG, f))].filter((f) => /\.(mjs|css|sql)$/.test(f));
const want = args.length ? every.filter((f) => args.some((a) => { const p = resolve(REPO, a); return f === p || f.startsWith(p + '/'); })) : every;
const text = new Map(), read = (f) => { if (!text.has(f)) text.set(f, existsSync(f) ? readFileSync(f, 'utf8') : null); return text.get(f); };
let bad = 0, warn = 0; const no = (f, i, m) => { bad++; console.log('✗ ' + relative(REPO, f) + (i ? ':' + i : '') + ' ' + m); }, hm = (f, i, m) => { warn++; console.log('! ' + relative(REPO, f) + (i ? ':' + i : '') + ' ' + m); };
const lineAt = (s, i) => s.slice(0, i).split('\n').length, okay = (s, n) => /lint-ok/.test(s.split('\n')[n - 1] || '');
/** 拿掉註解與字串以外的東西時要用：把註解換成一樣長的空白 */
const bare = (s) => s.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/(^|[^:'"`\\])\/\/[^\n]*/g, (m, a) => a + ' '.repeat(m.length - a.length));

// ---------- 事實：圖示、匯出、畫面、RPC ----------
const ICONS = new Set([...read(join(REPO, 'os/social/icons.mjs')).matchAll(/^\s*'?([a-z][\w-]*)'?:\s*'/gm)].map((m) => m[1]));
const GO = new Set([...read(join(REPO, 'os/social/go.mjs')).matchAll(/^\s{2}(\w+): \(\) => import/gm)].map((m) => m[1]));
const exportsOf = (f, seen = new Set()) => {
  const s = read(f); if (s == null || seen.has(f)) return null; seen.add(f); const src = bare(s), out = new Set();
  for (const m of src.matchAll(/export\s+(?:async\s+)?(?:function\*?|class|const|let|var)\s+(\w+)/g)) out.add(m[1]);
  for (const m of src.matchAll(/export\s+(?:const|let|var)\s+\{([^}]*)\}/g)) m[1].split(',').forEach((x) => out.add(x.split(':').at(-1).split('=')[0].trim()));
  for (const m of src.matchAll(/^export\s+(?:const|let|var)\s+(.+)$/gm)) for (const x of m[1].matchAll(/,\s*(\w+)\s*=(?!=|>)/g)) out.add(x[1]);
  for (const m of src.matchAll(/export\s*\{([^}]*)\}/g)) m[1].split(',').forEach((x) => { const t = x.trim().split(/\s+as\s+/).at(-1); if (t) out.add(t); });
  for (const m of src.matchAll(/export\s*\*\s*as\s+(\w+)/g)) out.add(m[1]);
  for (const m of src.matchAll(/export\s*\*\s*from\s*'([^']+)'/g)) (exportsOf(resolve(dirname(f), m[1]), seen) || []).forEach((x) => out.add(x));
  if (/export\s+default/.test(src)) out.add('default'); return out;
};
const FN = new Map();   // warmth_link_<name> → 每個版本的參數名字
for (const f of readdirSync(MIG).filter((x) => x.endsWith('.sql')).sort()) for (const m of read(join(MIG, f)).matchAll(/create or replace function\s+public\.(\w+)\s*\(([\s\S]*?)\)\s*(?:returns|language)/gi)) { const names = m[2].replace(/--[^\n]*/g, '').replace(/default\s+'(?:[^']|'')*'/gi, '').split(',').map((x) => x.trim().split(/\s+/)[0]).filter((x) => /^p_|^mid|^t$|^rid/.test(x)); (FN.get(m[1]) || FN.set(m[1], []).get(m[1])).push(new Set(names)); }

// ---------- 文案 ----------
// 只在簡體出現的字（常見的）。介面文字一律繁體，簡體由 i18n 轉
const HANS = '们这个说时会对开关门问间东车长发见观视觉学习爱听读写过还让从众书贝贵买卖头实现样么没几动务员図边达迟远连进选请谁谢认识计设试话语调论证词译课质费资账货购赛运输转轮软轻载较辑输铁银错键镜长闭闻阅阳阴队阶际陈险难雾电灵静页项顺须顾预领频题颜额风飞饭饮馆驱验骑惊鱼鸟鸡麦黄齐龙仅优伤传体余侧倾储儿兑兴养兽内册农冲决况冻净减凤击划则刚创删别办协单却历压厅厌厨县参双变叶号吓启吗呕员听响哟唤啰团园围国图圆圣场坏块坚坛坟坠垒垦垫塑墙声处备复够夹夺奋奖妆妇妈娱婴孙宁宝审宠宽宾寝将尔尝尽层屉届属岁岛峡崭币帅师帐带帮库应废张弥弯弹强归当录彻征径忆忧怀态怜总恋恳恶恼悦悬惯愤愿戏战户执扩扫扬扰抚抛抢护报担拟拢拥拨择挂挡挣挤挥捞损换据掷';
const TRAD_OK = new Set([...'个么発図只后里面制系于'].concat([...'仅別內冊減將嘗儘層屆屬歲島帥師帶幫庫應廢張彌彎彈強歸當錄徹徑憶憂懷態憐總戀懇惡惱悅懸慣憤願戲戰戶執擴掃揚擾撫拋搶護報擔擬攏擁撥擇掛擋掙擠揮撈損換據擲']));
const HANSSET = new Set([...HANS].filter((c) => !TRAD_OK.has(c) && !'体余听别双叶号声处备孙宁宽寝层届征当复夹娱审将尔并库录归帅帐强弥恋恶恼悦户执报拥择挂挡换据涂団塑墙员響'.includes(c)));
const strings = (src) => [...src.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)].map((m) => [m[1] ?? m[2] ?? m[3], m.index]);

for (const f of want) {
  const s = read(f), src = bare(s), rel = relative(REPO, f);
  if (f.endsWith('.mjs')) {
    const chk = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' }); if (chk.status) { no(f, 0, '語法錯誤：' + chk.stderr.split('\n').slice(0, 5).join(' ').slice(0, 300)); continue; }
    // 匯入
    for (const m of src.matchAll(/import\s+(?:(\w+)\s*,?\s*)?(?:\{([^}]*)\}|\*\s+as\s+(\w+))?\s*from\s*'([^']+)'/g)) {
      const at = lineAt(s, m.index); if (!m[4].startsWith('.')) { no(f, at, '不能匯入套件：' + m[4]); continue; }
      const to = resolve(dirname(f), m[4]), ex = exportsOf(to); if (!ex) { no(f, at, '匯入的檔案不存在：' + m[4]); continue; }
      if (m[1] && !ex.has('default')) no(f, at, m[4] + ' 沒有 default 匯出');
      for (const x of (m[2] || '').split(',').map((x) => x.trim().split(/\s+as\s+/)[0]).filter(Boolean)) if (!ex.has(x)) no(f, at, m[4] + ' 沒有匯出 ' + x);
      const local = [m[1], m[3], ...(m[2] || '').split(',').map((x) => x.trim().split(/\s+as\s+/).at(-1))].filter(Boolean), rest = src.slice(0, m.index) + src.slice(m.index + m[0].length); for (const x of local) if (!new RegExp('(^|[^\\w$.])' + x.replace('$', '\\$') + '(?![\\w$])').test(rest)) hm(f, at, '匯入了但沒用到：' + x);
    }
    for (const m of src.matchAll(/import\(\s*'([^']+)'\s*\)/g)) { if (!m[1].startsWith('.') || okay(s, lineAt(s, m.index))) continue; if (read(resolve(dirname(f), m[1])) == null) (/go\.mjs$|apps\.mjs$/.test(f) ? hm : no)(f, lineAt(s, m.index), '動態匯入的檔案不存在：' + m[1]); }
    // 圖示、畫面
    if (!/icons\.mjs$/.test(f)) for (const m of src.matchAll(/(?:\bicon\(\s*|\bicon:\s*|\biconBtn\(\s*|\bglyph:\s*)'([\w-]+)'/g)) if (!ICONS.has(m[1])) no(f, lineAt(s, m.index), '沒有這個圖示：' + m[1]);
    for (const m of src.matchAll(/\bgo\(\s*[\w.?]+\s*,\s*'(\w+)'/g)) if (!GO.has(m[1])) no(f, lineAt(s, m.index), 'go.mjs 沒有登記這個畫面：' + m[1]);
    // RPC：名字、參數
    for (const m of src.matchAll(/\brpc\(\s*'([a-z_0-9]+)'\s*(,\s*\{)?/g)) {
      const at = lineAt(s, m.index), vers = FN.get('warmth_link_' + m[1]) || FN.get(m[1]); if (!vers) { no(f, at, '資料庫沒有 warmth_link_' + m[1]); continue; }
      if (!m[2]) continue; let i = m.index + m[0].length, d = 1; const from = i; for (; i < src.length && d; i++) { if ('{[('.includes(src[i])) d++; else if ('}])'.includes(src[i])) d--; }
      let body = src.slice(from, i - 1), flat = '', k = 0; for (const c of body) { if ('{[('.includes(c)) k++; if (!k) flat += c; if ('}])'.includes(c)) k--; }
      const keys = [...flat.replace(/'(?:[^'\\]|\\.)*'/g, "''").matchAll(/(?:^|,)\s*(p_\w+)\s*(?=[:,]|$)/g)].map((x) => x[1]); if (/\.\.\./.test(flat)) continue;
      if (!vers.some((v) => keys.every((x) => v.has(x)))) no(f, at, 'warmth_link_' + m[1] + ' 沒有這些參數：' + keys.filter((x) => !vers.some((v) => v.has(x))).join(', ') + '（有：' + [...new Set(vers.flatMap((v) => [...v]))].join(', ') + '）');
    }
    // 禁止
    for (const m of src.matchAll(/\b(innerHTML|outerHTML|insertAdjacentHTML|document\.write|new Function|eval)\b/g)) if (!okay(s, lineAt(s, m.index))) no(f, lineAt(s, m.index), '不准拼 HTML、執行字串：' + m[1]);
    if (!/kit\.mjs$/.test(f)) for (const m of src.matchAll(/(^|[^.\w])(alert|confirm|prompt)\(/g)) if (!okay(s, lineAt(s, m.index))) no(f, lineAt(s, m.index), '不要用瀏覽器內建的 ' + m[2] + '()，用 stage.confirm／ask');
    if (!/net\.mjs$|media\.mjs$/.test(f)) for (const m of src.matchAll(/\b(localStorage|sessionStorage)\b/g)) if (!okay(s, lineAt(s, m.index))) hm(f, lineAt(s, m.index), '直接用 ' + m[1] + '：朋友的內容用 cache()、設定用 prefs');
    for (const m of src.matchAll(/\bsetInterval\(/g)) if (!okay(s, lineAt(s, m.index))) hm(f, lineAt(s, m.index), 'setInterval：畫面關掉、被蓋住要停；能用 watch()／setTimeout 就不要用');
    // 文案
    for (const [t, i] of strings(src)) {
      if (!/[\u4e00-\u9fff]/.test(t)) continue; const at = lineAt(s, i); if (okay(s, at)) continue;
      if (/！/.test(t)) no(f, at, '介面文字不用驚嘆號：' + t.slice(0, 40)); if (/ · |・/.test(t)) hm(f, at, '說明不要用「·」串起來：' + t.slice(0, 40)); if (/「[^」]*」[^」]*「[^」]*」[^」]*「/.test(t)) hm(f, at, '引號太多：' + t.slice(0, 40));
      const hans = [...t].filter((c) => HANSSET.has(c)); if (hans.length) no(f, at, '簡體字「' + [...new Set(hans)].join('') + '」：' + t.slice(0, 40)); if (/[,;!?](?=[\u4e00-\u9fff])|(?<=[\u4e00-\u9fff])[,;!?]/.test(t)) hm(f, at, '中文之間用全形標點：' + t.slice(0, 40)); if (/您/.test(t)) hm(f, at, '用「你」：' + t.slice(0, 40)); if (/—{1,2}/.test(t)) hm(f, at, '少用破折號：' + t.slice(0, 40));
    }
  } else if (f.endsWith('.css')) {
    const css = s.replace(/\/\*[\s\S]*?\*\//g, (m) => (/lint-ok/.test(m) ? m : m.replace(/[^\n]/g, ' ')));
    if ((css.match(/\{/g) || []).length !== (css.match(/\}/g) || []).length) no(f, 0, '大括號數目對不上');
    css.split('\n').forEach((l, i) => {
      if (/lint-ok/.test(l)) return; const at = i + 1;
      if (/:active/.test(l)) no(f, at, '不要自己寫 :active（bridge.js 已經有按壓）'); if (/transition:[^;]*\ball\b/.test(l)) no(f, at, '不要 transition: all');
      for (const m of l.matchAll(/(?:font-size:\s*|font:[^;]*?\s)(\d+(?:\.\d+)?)px/g)) if (+m[1] < 11) no(f, at, '字小於 11px：' + m[1]);
      if (!/^\s*\.t\d|kit\.css/.test(l) && !/kit\.css$/.test(f) && /#[0-9a-f]{3,8}\b|rgba?\(/i.test(l.replace(/var\([^)]*\)/g, '')) && !/--[\w-]+:/.test(l)) hm(f, at, '寫死的顏色（內容美術可以，介面不行）：' + l.trim().slice(0, 90));
      if (/backdrop-filter|will-change|[^-]filter:/.test(l)) hm(f, at, '模糊、濾鏡只給固定不動的少數幾層：' + l.trim().slice(0, 90)); if (/infinite/.test(l)) hm(f, at, '一直在跑的動畫：' + l.trim().slice(0, 90)); if (/hover/.test(l) && !/@media/.test(l) && !/@media \(hover: hover\)[^}]*\{[^@]*$/.test(css.split('\n').slice(Math.max(0, i - 12), i).join('\n'))) hm(f, at, ':hover 要包在 @media (hover: hover)');
    });
  } else if (f.endsWith('.sql')) {
    const sql = s.replace(/--[^\n]*/g, (m) => ' '.repeat(m.length)), made = new Set([...sql.matchAll(/create or replace function\s+public\.(\w+)/gi)].map((m) => m[1])), tables = new Set([...sql.matchAll(/create table if not exists\s+public\.(\w+)/gi)].map((m) => m[1]));
    if (!/^\s*begin;/m.test(sql) || !/commit;\s*$/.test(sql)) no(f, 0, '要包在 begin; … commit; 裡'); if (!/set local lock_timeout/.test(sql)) no(f, 0, '少了 set local lock_timeout'); if (!/notify pgrst, 'reload schema'/.test(sql)) no(f, 0, "少了 notify pgrst, 'reload schema'");
    const tail = sql.slice(Math.max(0, sql.lastIndexOf('revoke all on function') - 6000)); for (const x of made) if (!new RegExp("'" + x + "'").test(tail) && !new RegExp('revoke all on function public\\.' + x + '\\b').test(sql)) no(f, 0, '函式沒有列在最後的權限段（會變成任何人都能呼叫）：' + x);
    for (const t of tables) if (!new RegExp("'" + t + "'").test(tail) && !new RegExp('alter table public\\.' + t + ' enable row level security').test(sql)) no(f, 0, '資料表沒有開 RLS、收回權限：' + t);
    for (const m of sql.matchAll(/create or replace function\s+public\.(\w+)[\s\S]*?\bas\s+\$/gi)) { if (!/set search_path\s*=\s*''/i.test(m[0])) no(f, lineAt(s, m.index), m[1] + " 少了 set search_path = ''"); if (!/security definer/i.test(m[0]) && !/immutable|returns trigger/i.test(m[0])) hm(f, lineAt(s, m.index), m[1] + ' 不是 security definer'); }
    for (const m of sql.matchAll(/raise exception '([^']*)'/g)) if (!/^LINK_[A-Z_]+: \S/.test(m[1])) no(f, lineAt(s, m.index), '錯誤要寫成 LINK_XXX: 中文說明：' + m[1].slice(0, 40)); else if (/！/.test(m[1])) no(f, lineAt(s, m.index), '不用驚嘆號：' + m[1]);
    for (const m of sql.matchAll(/\b(from|join|update|into|delete from)\s+(warmth_\w+)/gi)) no(f, lineAt(s, m.index), '表名要加 public.：' + m[2]);
  }
}
console.log((bad ? '\n' + bad + ' 個要修' : '\n沒有要修的') + (warn ? '，' + warn + ' 個要看一下' : '') + '（' + want.length + ' 個檔案）'); process.exit(bad ? 1 : 0);
