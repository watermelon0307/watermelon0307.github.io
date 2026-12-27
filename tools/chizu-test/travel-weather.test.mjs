import {test} from 'node:test';
import assert from 'node:assert/strict';
import {places,citySearch,forecast,inTrip,suggestionsFor} from '../../chizu/modules/travel/weather-model.mjs';
const trip={from:'2026-12-31',to:'2027-01-01'};
const data=()=>({timezone:'Asia/Taipei',daily:{
  time:['2026-12-30','2026-12-31','2027-01-01','2027-01-02'],
  weather_code:[85,1,95,65],temperature_2m_min:[0,17,14,8],temperature_2m_max:[9,31,18,15],
  precipitation_probability_max:[85,0,78,97],uv_index_max:[null,7.2,4,0],wind_speed_10m_max:[20,0,41,19]
}});
test('同名城市不自動推斷，城市座標取到小數點後兩位，過濾越界、空值和重複地點',()=>{
  const city={name:' 嘉義 ',latitude:23.4741,longitude:120.4479,country:'台灣'};
  assert.deepEqual(places({results:[city,{...city,longitude:120.4481},null,{...city,latitude:null},{...city,longitude:181}]}),
    [{name:'嘉義',lat:23.47,lon:120.45,area:'台灣',key:'23.47,120.45'}]);
  assert.equal(places({results:[city,{...city,longitude:-60}]}).length,2);
  assert.equal(citySearch('    New    York '),'New York');
  assert.equal(citySearch('長'.repeat(90)).length,80);
});
test('跨年只取旅程重疊的日期，行李建議不會用到其他天的雪或最低氣溫',()=>{
  const {zone,days}=forecast(data());
  assert.equal(zone,'Asia/Taipei');
  const list=inTrip(days,trip);
  assert.deepEqual(list.map(x=>[x.label,x.rain]),[['晴時多雲',0],['雷雨',78]]);
  const kit=suggestionsFor(list,[{title:'雨傘'}]);
  assert.deepEqual(kit.map(x=>x.title),['雨具','薄外套','防曬用品','水壺','防風外套']);
  assert.deepEqual(kit.filter(x=>x.exists).map(x=>x.title),['雨具']);
  assert.equal(kit[0].date,'2027-01-01');
  assert.deepEqual(suggestionsFor(inTrip(days,{from:'2027-01-03',to:'2027-01-08'})),[]);
});
test('缺溫度或降雨機率不能補零，錯誤時區、錯誤日期和不連續預報都不解讀',()=>{
  const x=data();
  x.daily.weather_code[0]=73;
  x.daily.precipitation_probability_max[1]=null;
  x.daily.temperature_2m_max[1]=80;
  x.daily.temperature_2m_min[2]=37;
  x.daily.precipitation_probability_max[3]=103;
  const {days}=forecast(x);
  assert.equal(days[0].label,'下雪');
  assert.equal(days[1].rain,null);
  assert.equal(days[1].high,null);
  assert.equal(days[2].low,null);
  assert.equal(days[3].rain,null);
  assert.throws(()=>forecast({...x,timezone:'A'}),/不完整/);
  x.daily.time[1]='2027-01-02';
  assert.throws(()=>forecast(x),/日期/);
  x.daily.time[1]='2026-02-30';
  assert.throws(()=>forecast(x),/日期/);
  assert.throws(()=>forecast({timezone:'Asia/Taipei',daily:{time:['2027-01-01']}}),/沒有可用/);
});
