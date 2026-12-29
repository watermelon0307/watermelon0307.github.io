import assert from 'node:assert/strict';
import test from 'node:test';
import {
  normalizeLines, itemText, alreadyDone, scheduleLabel, writingText, writingTool, commandLines
} from '../../chizu/ai/writing.mjs';

test('明確的筆記、日記與備忘錄標題會保留整段原文和縮排', () => {
  const cases = [
    ['create_note', '筆記', ['筆記', '笔记', 'Note', 'NOTE', 'ノート', '노트']],
    ['write_journal', '日記', ['日記', '日记', 'Journal', '일기']],
    ['add_memo', '備忘錄', ['備忘錄', '备忘录', 'memo', 'メモ', '메모']]
  ];
  for (const [tool, label, names] of cases) for (const name of names) {
    const content = '：東京旅行\r\n  交通 150 元\r\n\r\n  14:10 會議\u2028Event: Dinner\u2029- [x] 回信';
    const note = name + content;
    assert.equal(writingText(note), label + content);
    assert.equal(writingTool(note), tool);
    const [first, second, ...other] = commandLines('待辦：寫信\n- ' + note);
    assert.equal(first, '待辦：寫信');
    assert.equal(itemText(second), normalizeLines(note));
    assert.equal(writingTool(itemText(second)), tool);
    assert.deepEqual(other, []);
  }
  assert.deepEqual(commandLines('幫我寫日記：\n  昨天午餐 120 元\n放晴了'), ['幫我寫日記：\n  昨天午餐 120 元\n放晴了']);
});

test('外語指令僅限明確標籤，避免把問句和日期當作新增事項', () => {
  for (const label of ['Task', 'TASK', 'タスク', '할 일', '待辦事項', '任務', '待办']) {
    assert.deepEqual(scheduleLabel(label + ': 回電'), { kind:'task', text:'回電' });
  }
  for (const label of ['Event', '予定', '일정', '日程', '活動']) {
    assert.deepEqual(scheduleLabel('1. ' + label + '：15:00 集合'), { kind:'event', text:'15:00 集合' });
  }
  for (const ordinary of ['Note that it costs $56', 'Event planning tips?', 'Task management', 'Memoirs: quotes', '予定を教えて', '노트 보기', '2026.12.25 15:30']) {
    assert.equal(writingTool(ordinary), null);
    assert.equal(scheduleLabel(ordinary), null);
    assert.equal(writingText(ordinary), ordinary);
  }
  assert.equal(scheduleLabel('Task: 優先\nEvent: 15:00 運動'), null);
});

test('清單符號與勾選狀態不會改寫負數金額', () => {
  assert.equal(alreadyDone('- [x] 已付款 150 元'), true);
  assert.equal(alreadyDone('3) [✓] 報告'), true);
  assert.deepEqual(scheduleLabel('- [ ] 訪談'), {kind:'task',text:'訪談'});
  for (const n of ['- 150 元','- $30','-３００', '- ¥10']) assert.equal(itemText(n), n);
  assert.equal(itemText('1、 飲料 90 元'),'飲料 90 元');
});
