import test from 'node:test'
import assert from 'node:assert/strict'
import { transform, csv } from '../../../os/flow/transforms.mjs'
import { safeData } from '../../../os/flow/graph.mjs'
test('CSV escaped multiline, tab and BOM; columns stay strings until explicitly converted', () => {
  const data = csv('\uFEFF名稱,時數,內容\r\n閱讀,10,"海,岸"\r\n數學,2,"練習""題\n1"\r\n')
  assert.equal(data[1].內容, '練習"題\n1')
  assert.equal(csv('一\t二\nA\tB', '\t')[0].二, 'B')
  assert.equal(data[1].時數, '2')
  assert.equal(transform('filter', { field: '時數', op: 'gt', right: 6 }, data)[0].名稱, '閱讀')
  assert.deepEqual(
    transform('sort', { field: '時數', numeric: true, direction: 'asc' }, data).map((i) => i.時數),
    ['2', '10'],
  )
  for (const [operation, expected] of Object.entries({ count: 2, sum: 12, average: 6, min: 2, max: 10 })) {
    assert.equal(transform('aggregate', { field: '時數', operation }, data), expected)
  }
  assert.equal(
    transform('formatTime', { zone: 'Asia/Taipei' }, '2026-01-01T08:00+08:00').iso,
    '2026-01-01T00:00:00.000Z',
  )
})
test('data transforms reject malformed input, ambiguous timestamps, unsafe keys and runaway arrays', () => {
  for (const text of [
    '',
    'key,key',
    'a,b\na',
    'a,b\na,"b',
    '__proto__\nX',
    'a"\n""',
    'a\n' + '1\n'.repeat(2001),
  ])
    assert.throws(() => csv(text))
  assert.throws(() => safeData(csv('password\nnot-used')))
  assert.throws(() => transform('switch', { cases: ['a', 'a'] }, 'a'))
  assert.throws(() => transform('aggregate', { field: 'x', operation: 'average' }, [{}]))
  assert.throws(() => transform('sort', { field: 'constructor', direction: 'asc', numeric: false }, [{}]))
  assert.throws(() => transform('formatTime', { zone: 'UTC' }, '2026-01-01T00:00'))
})
