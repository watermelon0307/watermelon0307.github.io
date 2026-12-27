import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalize, selectWorks, media } from '../../chizu/modules/collection/model.mjs';

const day = '2026-12-26';
const work = (patch = {}) => normalize(null, { title: ' 小島 ', ...patch }, day);
test('進度到終點自動完成，保留原完成日，倒回後清掉日期', () => {
  const first = work({ media: 'anime', total: 10, progress: 9 });
  assert.equal(first.title, '小島');
  assert.equal(first.props.status, 'active');
  const last = normalize(first, { progress: 10 }, day);
  assert.equal(last.props.status, 'done');
  assert.equal(last.props.finished, day);
  assert.equal(normalize(last, { rating: 5 }, '2026-12-27').props.finished, day);
  const back = normalize(last, { progress: 7 }, day);
  assert.equal(back.props.status, 'active');
  assert.equal(back.props.finished, null);
  assert.equal(last.props.progress, 10);
});
test('總數未知時可累進，補上總數與手動標為完成', () => {
  const o = work({ progress: 36 });
  assert.equal(o.props.status, 'active');
  assert.equal(normalize(o, { total: 36 }, day).props.status, 'done');
  assert.equal(normalize(o, { total: 40, status: 'done' }, day).props.progress, 40);
  assert.equal(normalize(o, { status: 'paused' }, day).props.progress, 36);
  assert.equal(normalize(o, { status: 'plan' }, day).props.progress, 0);
  assert.equal(work({ media: 'game', status: 'done' }).props.progress, 100);
  for (const m of media) assert.equal(work({ media: m.v }).icon, m.icon);
});
test('空白、超出範圍或不合法的作品不寫入', () => {
  for (const patch of [{ title: '  ' }, { progress: -1 }, { total: 1.5 }, { rating: 6 }, { media: 'unknown' },
    { status: 'unknown' }, { progress: 11, total: 10 }, { media: 'game', progress: 101 }]) {
    assert.throws(() => work(patch));
  }
});
test('複合搜尋、篩選與排序不改動原清單', () => {
  const a = work({ title: 'A', review: '關於夏天', tags: ['旅行'], creator: 'Alex', rating: 2, favorite: true });
  const b = work({ title: 'B', media: 'anime', rating: 5, status: 'done' });
  const rows = [a, b];
  assert.deepEqual(selectWorks(rows, { query: 'alex 夏天 旅行', favorite: true }), [a]);
  assert.deepEqual(selectWorks(rows, { media: 'anime', status: 'done' }), [b]);
  assert.deepEqual(selectWorks(rows, { sort: 'rating' }), [b, a]);
  assert.deepEqual(rows, [a, b]);
});
test('重新開始，標籤去重，最愛篩選與自訂欄位', () => {
  const done = work({ status: 'done', total: 12, tags: [' #書單', '書單', '  '], favorite: true });
  assert.deepEqual(done.tags, ['書單']);
  done.props.extra = '保留';
  const restart = normalize(done, { status: 'active' }, day);
  assert.equal(restart.props.progress, 0);
  assert.equal(restart.props.finished, null);
  assert.equal(restart.props.extra, '保留');
  assert.deepEqual(selectWorks([done], { favorite: false }), []);
});
