import test from 'node:test';
import assert from 'node:assert/strict';
import { historyPages } from '../../chizu/modules/chat/search.mjs';
import {
  alreadyDone, commandLines, itemText, scheduleLabel, writingText, writingTool
} from '../../chizu/ai/writing.mjs';

test('逐頁搜尋不會預先讀完上千筆命中，翻頁不重讀，歷史標題清單不碰訊息', () => {
  let visits = 0;
  const messages = Array.from({length:1000},(_,i)=>({id:i,get text(){visits++;return 'Chizu ' + i;}}));
  const chats = [{title:'芝芝',messages}];
  assert.deepEqual(historyPages(chats,'',false)(60),{rows:[{c:chats[0]}],more:false});
  assert.equal(visits,0);
  const read = historyPages(chats,'chizu',false);
  const first = read(60);
  assert.equal(first.more,true);
  assert.equal(first.rows.length,60);
  assert.equal(visits,61);
  assert.equal(read(120).rows.at(-1).m.id,119);
  assert.equal(visits,121);
  assert.equal(read(1000).more,false);
  assert.equal(visits,1000);
  assert.equal(read(60).more,true);
  assert.equal(visits,1000);
});

test('同段對話優先列出訊息，以標題補缺。只看收藏時忽略普通訊息與標題', () => {
  const a = {title:'Memory', messages:[{id:'u', text:'Memory'},{id:'a',saved:true,parts:[{text:'My '},{message:'Memory'}]}]};
  const b = {title:'memory list', messages:[]};
  const all = historyPages([a,b],'memory',false)(10);
  assert.deepEqual(all.rows.map(x=>[x.c.title,x.m?.id]),[['Memory','u'],['Memory','a'],['memory list',undefined]]);
  const saved = historyPages([a,b],'memory',true)(60);
  assert.equal(saved.rows.length,1);
  assert.equal(saved.rows[0].m.id,'a');
  assert.equal(saved.rows[0].value.slice(saved.rows[0].index),'Memory');
  assert.equal(historyPages([a,b],'',true)(60).rows.length,1);
  const newer = {...a, messages:[{...a.messages[0],text:'已修改'}]};
  assert.equal(historyPages([newer],'已修改',false)(1).rows[0].m.text,'已修改');
});

test('歷史搜尋跨繁簡、全半形與重音，保留原文標示位置，標題不算收藏', () => {
  const a = { title:'週末開銷', messages:[{id:'msg',saved:true,text:'🧀İ 倉庫的ＡＩ　筆記與帳單，Café'}] };
  const b = { title:'週末帳單', messages:[] };
  for (const [q, raw] of [['ai 笔记','ＡＩ　筆記'],['账单','帳單'],['CAFE','Café'],['倉庫','倉庫']]) {
    const {rows} = historyPages([a,b], q, true)(10);
    assert.equal(rows.length,1);
    assert.equal(rows[0].value.slice(rows[0].index,rows[0].index+q.length),raw,q);
  }
  const page = historyPages([a,b], '周末账单',false)(1);
  assert.equal(page.rows[0].c,b);
  assert.equal(page.rows[0].index,0);
});

test('條列的編號、縮排、簡體標題及段落各自保留原始內容', () => {
  const raw='• 待辦 取書\r\n1. 日程 看展\u20282. 笔记：下星期\r\n\r\n  预算 180 元\u2029- [ ] 不要執行';
  const lines=commandLines(raw);
  assert.deepEqual(lines,['• 待辦 取書','1. 日程 看展','2. 笔记：下星期\n\n  预算 180 元\n- [ ] 不要執行']);
  assert.deepEqual(scheduleLabel(lines[0]),{kind:'task',text:'取書'});
  assert.deepEqual(scheduleLabel(lines[1]),{kind:'event',text:'看展'});
  assert.equal(writingTool(itemText(lines[2])),'create_note');
  assert.equal(writingText(itemText(lines[2])),'筆記：下星期\n\n  预算 180 元\n- [ ] 不要執行');
  assert.equal(scheduleLabel(lines[2]),null);
  assert.equal(writingTool('日记：今天花了 200 元'),'write_journal');
  assert.equal(writingTool('备忘录：明天下午兩點'),'add_memo');
  assert.equal(writingTool('今天要去買筆記本嗎？'),null);
});

test('跳過已完成的核取方塊，不把負數、小數、編號中的數量當成清單符號', () => {
  for (const line of ['- [x] 取貨','+ [X] 取貨','[✓] 取貨','3. [x] 取貨']) assert.equal(alreadyDone(line),true);
  assert.deepEqual(scheduleLabel('- [ ] 取貨'),{kind:'task',text:'取貨'});
  for(const line of ['- 120 元','- $50','-120','1.5 元','2026.12','12.12 買書'])assert.equal(itemText(line),line);
  assert.equal(itemText('3. 讀書會'),'讀書會');
});
