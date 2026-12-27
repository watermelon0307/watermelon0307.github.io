import assert from 'node:assert/strict';
import {test} from 'node:test';
import {dateSpans,withoutDates} from '../../chizu/modules/ledger/date-words.mjs';

const T='2027-01-01';
test('補記日期採最近的已過月日，有指定年份則保留未來或過去日期',()=>{
  for(const [raw,expected] of [
    ['12/31','2026-12-31'],['2027/12/31','2027-12-31'],['2028-2-29','2028-02-29'],
    ['2026.12.04','2026-12-04'],['去年十二月三十一日','2026-12-31'],['上個月20日','2026-12-20'],
    ['二〇二六年十二月一日','2026-12-01'],['今年１２月３日','2027-12-03'],['下月七號','2027-02-07'],
    ['上週五','2026-12-25'],['本周一','2026-12-28'],['上個禮拜日','2026-12-27'],
    ['前晚','2026-12-30'],['民國115年2月3日','2026-02-03'],['115/10/31','2026-10-31'],
    ['2026/2/29',null],['２０２６－１３－９',null],['115年6月31日',null],['上個月32日',null]
  ]){
    const text=`冰箱貼 ${raw} 35元`;
    const spans=dateSpans(text,T);
    assert.deepEqual(spans.map(x=>x.date),[expected],text);
    assert.equal(withoutDates(text,spans).replace(/\s+/g,' '),'冰箱貼 35元');
  }
});
test('日期與店名、數量、小數金額不混用，不吞前後的商品名稱',()=>{
  for(const t of ['7-11 文具 110','襪子 1/2 打 180','咖啡 1.50 美元','月卡 30 天 150','12月35元','6個月 1200']){
    assert.equal(dateSpans(t,T).length,0,t);
  }
  const text='車票12月8日80、2026/12/09書籍 55、11月16日 咖啡 25.40';
  const spans=dateSpans(text,T);
  assert.deepEqual(spans.map(x=>x.date),['2026-12-08','2026-12-09','2026-11-16']);
  assert.equal(withoutDates(text,spans,'').trim(),'車票80、書籍 55、 咖啡 25.40');
});
