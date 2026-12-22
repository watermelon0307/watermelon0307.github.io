import assert from 'node:assert/strict'
import { formatBook, readBook, selectBook } from '../../os/link-book.mjs'
import { reconcileBook } from '../../os/link-book-panel.mjs'
import { selectBook as edge } from '../../supabase/functions/llm/link-book.mjs'

const intro = '每週六下午兩點集合。'
const topics = [
  { keys: ['社刊', '雜誌'], body: '這一期的名字叫「藍帆」。' },
  { keys: ['插畫', '海報'], body: '畫展主題是潮池。' },
  { keys: ['AI', 'C++'], body: '把積木拿給小禾。' },
  { keys: ['美術組'], body: '畫展主題是潮池。' },
  { keys: ['[.*?]'], body: '符號按字面理解。' },
  { keys: ['研究社'], body: intro },
]
const format = (base, topics) => ({
  book: formatBook(base, topics),
  book_schema: 1,
  book_parts: { base, topics },
})
const pair = (base, ...topics) => ({ base, topics })
const [one, two, three] = topics
const start = pair('A', one)
assert.deepEqual(reconcileBook(start, pair('B', one), pair('A', one, two)), pair('B', one, two))
assert.deepEqual(reconcileBook(start, pair('A', one, two), pair('A', one, three)), pair('A', one, three, two))
assert.deepEqual(reconcileBook(start, pair('A', one, two), pair('A', one, two)), pair('A', one, two))
assert.equal(reconcileBook(start, pair('B', one), pair('C', one)), null)
assert.equal(reconcileBook(start, pair('A'), pair('A', two)), null)
assert.equal(
  reconcileBook(start, pair('A', one, ...Array(7).fill(two)), pair('A', one, ...Array(7).fill(three))),
  null,
)
assert.equal(reconcileBook(start, pair('B'.repeat(1490), one), pair('A', one, two)), null)
assert.equal(
  reconcileBook(
    start,
    pair('A', one, { keys: ['aI'], body: '甲' }),
    pair('A', one, { keys: ['ＡＩ', '別名'], body: '乙' }),
  ),
  null,
)
assert.deepEqual(start, pair('A', one))
const book = format(intro, topics),
  initial = JSON.stringify(book)
const plain = '【話題｜社刊】\n這些是以前寫的普通文字。'
for (const select of [selectBook, edge]) {
  assert.equal(select({ book: plain }, '這週做什麼？').text, plain)
  assert.equal(select({}, '社刊').text, '')
  assert.equal(select(book, '我們去買點心').text, intro)
  assert.equal(select(book, '去CHAIR那邊').text, intro)
  assert.equal(select(book, '想了解ａｉ模型').text, intro + '\n\n【AI】\n把積木拿給小禾。')
  assert.equal(select(book, '來學c++').matches.length, 1)
  assert.equal(select(book, '[.*?]').matches.length, 1)
  assert.equal(select(book, '社', '刊').matches.length, 0)
  assert.equal(select(book, '海報插畫和美術組').matches[1].repeated, true)
  assert.equal(select(book, '海報插畫和美術組').text.split('畫展主題').length, 2)
  assert.equal(select(book, '研究社').text, intro)
  assert.equal(
    select(book, '雜誌', '海報').text,
    intro + '\n\n【雜誌】\n' + topics[0].body + '\n\n【海報】\n' + topics[1].body,
  )
  for (const [n, k] of [
    [300, 0],
    [298, 1],
  ]) {
    assert.equal(select(book, '🙂'.repeat(n) + '社刊').matches.length, k)
    assert.equal(select(book, '字', '🙂'.repeat(n - 240) + '海報').matches.length, k)
  }
  assert.equal(
    select({ ...book, lines: [{ text: '插畫' }], owner_tie: '海報', persona: '插畫' }, '你呢？').text,
    intro,
  )
  assert.equal(select(format('', [topics[0]]), '插畫').text, '')
  assert.equal(select({ book: '🙂'.repeat(1500) }, '').used, 1500)
  assert.throws(() => select({ ...book, book: '不一致' }, '社刊'), /不一致/)
  const longBook = format(
    intro,
    Array.from({ length: 8 }, (_, i) => ({ keys: ['第' + i + '組'], body: '備忘' + i + '。'.repeat(162) })),
  )
  const focus = select(longBook, '請第3組到台前。')
  assert.equal(focus.matches.length, 1)
  assert.ok(focus.used < focus.total / 6)
  assert.equal(focus.used, Array.from(focus.text).length)
  assert.equal(focus.total, Array.from(longBook.book).length)
  assert(!focus.text.includes('備忘2'))
  console.log(
    '✓',
    select === edge ? 'Edge' : 'Web',
    'one of eight topics',
    focus.total,
    '→',
    focus.used,
    'code points',
  )
}
assert.equal(JSON.stringify(book), initial)
assert.deepEqual(readBook({ book: plain }), { base: plain, topics: [] })
for (const keys of [
  [],
  ['ＡＩ', 'ai'],
  ['x,y'],
  ['x、y'],
  ['x\u0086y'],
  ['x\u202ey'],
  [null],
  ['  '],
  Array(7).fill('X'),
  ['🙂'.repeat(25)],
]) {
  assert.throws(() => formatBook('', [{ keys, body: 'test' }]))
}
assert.throws(() => formatBook('🙂'.repeat(1500), [topics[0]]), /1500/)
assert.throws(() => formatBook('', Array(9).fill(topics[0])), /8/)
console.log('✓ Literal names, aliases, full-width text, quote limits, no other speaker data, no mutation')
