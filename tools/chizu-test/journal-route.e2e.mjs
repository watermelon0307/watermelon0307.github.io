// 模組可以延後載入。日記／手帳的寫入目的地不該由登錄順序決定。
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

await withBrowser(async ({ open }) => {
  const page = await open({ size: 'phone', path: '/chizu/index.html#/notes' });
  await page.waitForSelector('.nt, .nt-page');
  const result = await page.evaluate(async () => {
    const [{ tools, setOn }, { plan }, { today, addDays }] = await Promise.all(
      ['core/registry', 'ai/rules', 'core/time'].map(p => import('/chizu/' + p + '.mjs'))
    );
    const ask = async text => {
      const [hit] = await plan(text);
      return hit ? [hit.tool.name, hit.args] : null;
    };
    const outputs = [];
    for (const name of ['write_journal', 'open_daily_note']) {
      const tool = tools.get(name);
      if (!tool) throw Error('尚未登錄 ' + name);
      tools.delete(name);
      tools.set(name, tool);
      outputs.push(await Promise.all([
        '今天的日記：昨天去看海', '今天的筆記：昨天去看海', '把昨天的照片寫進前天的手帳',
        '打開日記', '明天的日記：今天先準備', '昨天的手帳：前天放假', '打開每日筆記'
      ].map(ask)));
    }
    const lines = await plan('今天的日記：昨日的清單\n\n明天九點去買筆記本');
    const multiline = lines.map(h => [h.tool.name, h.args.text]);
    setOn('journal', false);
    const { Session } = await import('/chizu/ai/agent.mjs');
    const session = new Session({ save: false });
    const reply = await session.send('今天的日記：' + '內容'.repeat(60));
    const disabled = await ask('今天的日記：晚上去散步');
    setOn('notes', false);
    const noNote = await ask('今天的筆記：晚上去散步');
    return { outputs, multiline, disabled, noNote, reply: reply.parts.map(p => p.text).join(''), status: reply.state, now: today(), yesterday: addDays(today(), -1), before: addDays(today(), -2),
      tomorrow: addDays(today(), 1) };
  });
  for (const [entry, note, tail, open, future, past, daily] of result.outputs) {
    assert.deepEqual(entry, ['write_journal', { text: '昨天去看海' }]);
    assert.deepEqual(note, ['open_daily_note', { date: '今天', text: '昨天去看海' }]);
    assert.deepEqual(tail, ['write_journal', { text: '昨天的照片', date: result.before }]);
    assert.deepEqual(open, ['read_journal', { date: result.now }]);
    assert.deepEqual(future, ['write_journal', { text: '今天先準備', date: result.tomorrow }]);
    assert.deepEqual(past, ['write_journal', { text: '前天放假', date: result.yesterday }]);
    assert.deepEqual(daily, ['open_daily_note', {}]);
  }
  assert.deepEqual(result.multiline, [['write_journal', '昨日的清單\n\n明天九點去買筆記本']]);
  assert.equal(result.disabled, null);
  assert.equal(result.noNote, null);
  assert.match(result.reply, /手帳.*未啟用/);
  assert.equal(result.status, 'done');
});
console.log('journal routing ok');
