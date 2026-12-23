// 函式登記表。每個函式一列：[名稱, 參數, 說明, 範例, 範例結果, 參數型態, 實作, 選項]
//
// 參數型態一個字母一個參數，後面可加 ?（可省略）*（零個以上）+（一個以上），(xy)+ 是成對重複：
//   n 數字　i 整數　s 文字　b 是非　d 日期　v 任何單一值 —— 這幾種遇到一整個範圍會自動逐格計算
//   g 範圍（一定拿到 Grid）　a 原樣（單值或 Grid）　l 函式　x 不先計算（交給 lazy 函式自己決定）
// 選項：alias 別名、ctx 需要計算環境（第一個參數）、errs 自己處理錯誤值、lazy 收到的是還沒算的節點、volatile 每次都要重算、filter 隱藏或篩選列之後要重算
export const REGISTRY = new Map();
export const FUNCTIONS = [];
export const GROUPS = ['數學', '統計', '條件彙總', '邏輯', '文字', '日期', '查找', '動態陣列', '財務', '資訊'];

export function define(group, list) {
  for (const [name, args, desc, example, result, spec, fn, opts = {}] of list) {
    const def = { name, group, fn, ...readSpec(spec), errs: !!opts.errs, ctx: !!opts.ctx, lazy: !!opts.lazy, volatile: !!opts.volatile, dynamic: !!opts.dynamic, filter: !!opts.filter, args };
    REGISTRY.set(name, def);
    for (const other of opts.alias || []) REGISTRY.set(other, def);
    FUNCTIONS.push({ name, group, args, desc, example, result, ...(opts.alias ? { alias: opts.alias } : {}) });
  }
}

function readSpec(spec) {
  const fixed = [], loop = /\(([a-z]+)\)([+*])/.exec(spec), head = loop ? spec.slice(0, loop.index) : spec;
  let rest = loop ? [...loop[1]] : null, min = 0;
  for (const [, type, mark] of head.matchAll(/([a-z])([?*+])?/g)) {
    if (mark === '*' || mark === '+') { rest = [type]; if (mark === '+') min++; continue; }
    fixed.push(type);
    if (!mark) min++;
  }
  if (loop && loop[2] === '+') min += rest.length;
  return { fixed, rest, min, max: rest ? Infinity : fixed.length };
}

export const typeAt = (def, i) => (i < def.fixed.length ? def.fixed[i] : def.rest[(i - def.fixed.length) % def.rest.length]);

/** 匯入檔會帶 _xlfn.、_xlws. 這類前綴，去掉就是平常的名字。 */
export const cleanName = (name) => name.toUpperCase().replace(/^(?:_XLFN\.|_XLWS\.|_XLUDF\.)+/, '');
export const findFunction = (name) => REGISTRY.get(name) || REGISTRY.get(cleanName(name)) || null;

const SPOKEN = {
  加總: 'SUM', 總和: 'SUM', 合計: 'SUM', 求和: 'SUM', 平均: 'AVERAGE', 平均值: 'AVERAGE', 如果: 'IF', 計數: 'COUNT', 個數: 'COUNT', 最大: 'MAX', 最大值: 'MAX', 最小: 'MIN', 最小值: 'MIN',
  四捨五入: 'ROUND', 今天: 'TODAY', 現在: 'NOW', 查找: 'VLOOKUP', 查詢: 'XLOOKUP', 篩選: 'FILTER', 排序: 'SORT', 不重複: 'UNIQUE', 取代: 'SUBSTITUTE', 絕對值: 'ABS', 根號: 'SQRT', 次方: 'POWER', 中位數: 'MEDIAN',
  AVG: 'AVERAGE', MEAN: 'AVERAGE', LENGTH: 'LEN', SUBSTR: 'MID', SUBSTRING: 'MID', UCASE: 'UPPER', LCASE: 'LOWER', CEIL: 'CEILING', LOOKUPX: 'XLOOKUP', IIF: 'IF', TOTAL: 'SUM', NVL: 'IFNA', LOG2: 'LOG', DIVIDE: 'QUOTIENT', RANDOM: 'RAND', TODATE: 'DATEVALUE', FORMAT: 'TEXT'
};

/** 打錯函式名時，猜使用者想要哪一個。 */
export function suggestName(name) {
  const key = cleanName(name);
  if (SPOKEN[key] && SPOKEN[key] !== key) return SPOKEN[key];
  let best = null, score = key.length <= 4 ? 1.5 : 2.5;
  for (const other of REGISTRY.keys()) {
    if (Math.abs(other.length - key.length) >= score) continue;
    const d = distance(key, other);
    if (d < score) { score = d; best = other; }
  }
  return best;
}

/** 編輯距離；相鄰兩字對調只算一次，VLOKOUP 才會猜到 VLOOKUP。 */
function distance(a, b) {
  const rows = [Array.from({ length: b.length + 1 }, (_, j) => j)];
  for (let i = 1; i <= a.length; i++) {
    const line = [i];
    for (let j = 1; j <= b.length; j++) {
      line[j] = Math.min(rows[i - 1][j] + 1, line[j - 1] + 1, rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) line[j] = Math.min(line[j], rows[i - 2][j - 2] + 1);
    }
    rows.push(line);
  }
  return rows[a.length][b.length];
}
