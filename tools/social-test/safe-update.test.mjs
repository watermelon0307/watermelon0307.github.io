// 正式站的連線開著 safeupdate：函式裡沒有 WHERE 的 UPDATE／DELETE 會整個失敗（"UPDATE requires a WHERE clause"），
// 本機與 CI 的 PostgreSQL 沒有這個限制，所以跑得過不代表上線會動。這裡直接讀 SQL 找出來。
// 另一個差別是文字規則：正式站是 ICU en-US，本機與 CI 是 C。正式站的 \d 也認全形數字（接著轉成數字就出錯），
// \m \M \y \w 把中文字和英文字母當成同一個字（「看abc.com看」抓不到連結）。一律寫明 [0-9]、(?<![a-z0-9_])、(?![a-z0-9_])。
import { strict as assert } from 'node:assert'
import { readdirSync, readFileSync } from 'node:fs'

const DIR = new URL('../../supabase/migrations/', import.meta.url), FROM = '20270403'   // 更早的已經在正式站跑著

/** 去掉註解、把字串挖空（長度不變，行號才對得上）；execute 裡的敘述另外收集，一樣要檢查 */
function clean(sql) {
  let out = '', texts = [], i = 0
  while (i < sql.length) {
    if (sql.startsWith('--', i)) { const e = sql.indexOf('\n', i); const to = e < 0 ? sql.length : e; out += ' '.repeat(to - i); i = to; continue }
    if (sql[i] === "'") {
      let j = i + 1
      while (j < sql.length) { if (sql[j] === "'" && sql[j + 1] === "'") { j += 2; continue } if (sql[j] === "'") break; j++ }
      const text = sql.slice(i + 1, j); if (/^\s*(update|delete\s+from)\s/i.test(text)) texts.push([i, text.replaceAll("''", "'")])
      out += "'" + text.replace(/[^\n]/g, ' ') + "'"; i = j + 1; continue
    }
    out += sql[i++]
  }
  return [out, texts]
}

/** 沒有 WHERE 的敘述：[位置, 敘述] */
export function loose(sql) {
  const [s, texts] = clean(sql), bad = []
  for (const m of s.matchAll(/\b(update|delete\s+from)\s+(?:only\s+)?[a-z_0-9."%]+(?:\s+(?:as\s+)?(?!set\b|where\b|using\b|returning\b)[a-z_][a-z_0-9]*)?\s*(set\b|where\b|using\b|returning\b|;|\)|$)/gi)) {
    const kind = m[1].toLowerCase(), before = s.slice(Math.max(0, m.index - 24), m.index)
    if (kind === 'update' && m[2].toLowerCase() !== 'set') continue                       // for update、before update on …
    if (/\b(do|or|before|after|instead\s+of)\s*$/i.test(before)) continue                    // on conflict do update、觸發器
    let depth = 0, j = m.index, has = false
    for (; j < s.length; j++) {
      if (s[j] === '(') depth++
      else if (s[j] === ')') { if (--depth < 0) break }
      else if (s[j] === ';' && !depth) break
      else if (!depth && /^where\b/i.test(s.slice(j, j + 6)) && !/[\w$]/.test(s[j - 1])) has = true
    }
    if (!has) bad.push([m.index, s.slice(m.index, j).replace(/\s+/g, ' ').trim().slice(0, 140)])
  }
  for (const [at, text] of texts) if (loose(text).length) bad.push([at, text.slice(0, 140)])
  return bad
}

// 先確定自己抓得到
assert.equal(loose('begin update public.a set n = 1; end').length, 1)
assert.equal(loose('begin delete from public.a; end').length, 1)
assert.equal(loose('with x as (delete from public.a returning id) select 1 from x where true;').length, 1, '包在 with 裡的也算')
assert.equal(loose('update public.a x set n = (select 1 from public.b where id = 3);').length, 1, '子查詢裡的 where 不算')
assert.equal(loose("execute 'delete from public.a';").length, 1, '組出來的敘述也算')
assert.equal(loose('update public.a x set n = b.n from public.b b where b.id = x.id; delete from public.a using public.b where true;').length, 0)
assert.equal(loose('insert into public.a values (1) on conflict (id) do update set n = 1; select 1 from public.a for update;').length, 0)
assert.equal(loose('create trigger t after insert or update or delete on public.a for each row execute function public.f(); -- delete from public.a;').length, 0)
assert.equal(loose("raise exception 'update set';").length, 0)

/** 在正式站和本機意思不同的寫法：[位置, 寫法] */
export const uneven = (sql) => [...sql.replace(/--[^\n]*/g, (x) => ' '.repeat(x.length)).matchAll(/\\[dDwWmMyY]|\[\[:(?:digit|alnum|alpha|upper|lower|word):\]\]/g)].map((m) => [m.index, m[0]])
assert.deepEqual(uneven("select a ~ '^\\d+$' or b ~ '\\.com\\M'; -- \\w").map((x) => x[1]), ['\\d', '\\M'])
assert.deepEqual(uneven("select a ~ '^[0-9]+\\.[[:space:]]\\s$'"), [])

let files = 0
for (const f of readdirSync(DIR).filter((x) => x.endsWith('.sql') && x >= FROM).sort()) {
  const sql = readFileSync(new URL(f, DIR), 'utf8'), bad = loose(sql); files++
  assert.deepEqual(bad.map(([at, s]) => sql.slice(0, at).split('\n').length + ' 行：' + s), [], f + ' 有沒寫條件的 UPDATE／DELETE，正式站會擋下來')
  assert.deepEqual(uneven(sql).map(([at, x]) => sql.slice(0, at).split('\n').length + ' 行：' + x), [], f + ' 的文字比對在正式站意思不同，改寫成 [0-9]、(?<![a-z0-9_])、(?![a-z0-9_])')
}
console.log('✓ ' + files + ' 支資料庫更新：每一個 UPDATE／DELETE 都有條件（正式站開著 safeupdate），文字比對在正式站意思一樣')
