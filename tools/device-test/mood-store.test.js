/* 心情日曆的存檔（os/mood-store.js，2026-12-17）：不碰瀏覽器，在 vm 裡用假的 localStorage 跑真的檔案
   存得進去、讀得回來；還沒到的日子不能先記；滿了不默默丟掉舊的；讀不懂的整份另存 .bak、讀不懂的某幾天和不認得的欄位原樣留著；
   存不進去（空間不足）時說原因、原本的資料不動；TA 的模擬心情只從狀態快照來，取當天最後一筆。 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('node:vm');

module.exports = async function (t) {
  const src = fs.readFileSync(path.join(t.root, 'os/mood-store.js'), 'utf8');
  function load(opt = {}) {
    const m = new Map(opt.init || []);
    const events={},meter={parses:0};
    const win = { addEventListener(name,fn){ events[name]=fn; } };
    const ls = {
      getItem: (k) => { if(opt.blockRead)throw new Error('Storage unavailable');return m.has(k) ? m.get(k) : null; },
      setItem: (k, v) => { if (opt.full) throw new Error('QuotaExceededError'); if(!opt.ignore && !(opt.noBackup&&k.includes('.bak')))m.set(k, String(v)); },
      removeItem: (k) => m.delete(k)
    };
    win.WarmthState = opt.engine || undefined;
    const codec={stringify:JSON.stringify,parse(text){meter.parses++;return JSON.parse(text);}};
    const ctx = vm.createContext({ window: win, localStorage: ls, Date, JSON:codec, Object, Math, Number, String, Array, Promise, isFinite });
    vm.runInContext(src, ctx, { filename: 'os/mood-store.js' });
    return { S: win.YWMoodStore, m, win, meter, events };
  }
  const now = new Date(), Y = now.getFullYear(), M = now.getMonth(), D = now.getDate();
  const p2 = (n) => String(n).padStart(2, '0'), key = (y, m, d) => y + '-' + p2(m + 1) + '-' + p2(d);
  const KEY = 'warmth.mood.v1';

  t.section('先完整讀取，再改動指定日期');
  {
    const k = key(Y,M,D), prior = '2023-04-19';
    const untouched = { mood: 2, note: '原來的字'.repeat(120), labels: ['舊版'], custom: 7 };
    const sample = note => JSON.stringify({ v: 1, days: { [k]: { mood: 3, note, at: 5, lock: true }, [prior]: untouched } });
    const input = sample('月亮'), changed = sample('朝陽');
    const opt = { init: [[KEY,input]] };
    const {S,m,win,meter,events}=load(opt);
    const day=S.get(Y,M,D);
    for(let i=0;i<20;i++){
      S.month(Y,M)[D].note='暫時資料';
      S.get(Y,M,D).note='已改';
      S.status();
    }
    t.eq(S.get(Y,M,D).note,'月亮','回傳副本，外部改動不汙染暫存');
    t.eq(meter.parses,1,'相同原始存檔只解碼一次');
    events.pagehide?.({});
    S.status();
    t.eq(meter.parses,2,'離開頁面即釋放解析結果');
    m.set(KEY,changed);
    t.eq(S.get(Y,M,D).note,'朝陽','相同長度、相同時間戳的更新也立即生效');
    t.eq(S.set(Y,M,D,{mood:1},day).code,'changed','另一頁修改後不直接覆蓋');
    t.eq(S.remove(Y,M,D,day).code,'changed','刪除前核對原來那一筆');
    t.eq(S.set(Y,M,D,{mood:1},null).code,'changed','不能覆蓋別頁剛建立的日期');
    t.eq(m.get(KEY),changed,'衝突不寫入');
    opt.blockRead=true;
    t.eq(S.get(Y,M,D),null,'讀取失敗不回傳舊快取');
    t.eq(S.set(Y,M,D,{mood:4}).code,'storage','讀取受阻不把空資料當作新檔');
    t.eq(S.remove(Y,M,D).ok,false,'讀取受阻不宣稱刪除成功');
    t.eq(m.get(KEY),changed,'讀取受阻仍保留全部日期');
    opt.blockRead=false;
    m.set(KEY,changed);
    win.YWIdn={isCurrent:()=>false};
    t.eq(S.get(Y,M,D),null,'身分已切換不回傳日記');
    t.eq(S.set(Y,M,D,{mood:4}).ok,false,'舊分頁不能寫入另一身分');
    t.eq(m.get(KEY),changed,'保留原身分的資料');
    win.YWIdn={isCurrent:()=>true};
    opt.full=true;
    t.eq(S.set(Y,M,D,{mood:4}).ok,false,'容量用盡不報成功');
    t.eq(S.get(Y,M,D).note,'朝陽','失敗後不殘留未提交的暫存');
    opt.full=false;
    opt.ignore=true;
    t.eq(S.remove(Y,M,D).ok,false,'瀏覽器忽略修改時不宣稱已刪除');
    opt.ignore=false;
    const current=S.get(Y,M,D);
    t.ok(S.set(Y,M,D,{mood:4,note:'新文字'},current).ok,'重新讀取後可明確儲存');
    t.eq(JSON.parse(m.get(KEY)).days[prior],untouched,'不改寫其他天的原文、長度及擴充欄位');
    const other='{"v":2,"days":{"2021-01-01":{"mood":6}}}';
    m.set(KEY,other);
    t.eq(S.set(Y,M,D,{mood:4}).ok,false,'不降版覆蓋較新的格式');
    t.eq(m.get(KEY),other,'新版資料原樣保留');
  }
  t.section('兩份壞檔都保留，備份失敗停止寫入');
  {
    const opt={init:[[KEY,'{first']]};
    const {S,m}=load(opt);
    t.ok(S.set(Y,M,D,{mood:1}).ok,'先存第一份壞檔');
    m.set(KEY,'{second');
    t.ok(S.set(Y,M,D,{mood:0}).ok,'同一分頁可以另存新遇到的壞檔');
    t.eq(m.get(KEY+'.bak'),'{first','之前的備份原封不動');
    t.eq(m.get(KEY+'.bak.2'),'{second','第二次損毀時也先另存');
    m.set(KEY,'{third');
    opt.noBackup=true;
    t.eq(S.set(Y,M,D,{mood:0}).ok,false,'備份未落盤不宣稱存好了');
    t.eq(m.get(KEY),'{third','備份無法寫入時保留原檔');
  }

  t.section('存、讀、刪');
  {
    const { S, m } = load();
    t.eq(S.month(Y, M), {}, '沒有紀錄就是空的（沒有亂數歷史）');
    const r = S.set(Y, M, D, { mood: 3, note: '  想你  ', lock: true });
    t.ok(r.ok, '今天記得進去');
    t.eq(S.get(Y, M, D) && [S.get(Y, M, D).mood, S.get(Y, M, D).note, S.get(Y, M, D).lock], [3, '想你', true], '讀得回來（前後空白拿掉）');
    t.eq(Object.keys(S.month(Y, M)), [String(D)], 'month() 以日為鍵');
    t.eq(JSON.parse(m.get(KEY)).v, 1, '格式 v:1');
    t.eq(S.set(Y + 1, M, 1, { mood: 1 }).code, 'future', '還沒到的日子不能先記');
    t.eq(S.set(Y, M, D, { mood: 8 }).code, 'bad', '沒有這個心情就不存');
    t.eq(S.set(Y, 1, 30, { mood: 1 }).code, 'bad', '沒有這一天就不存');
    t.ok(S.remove(Y, M, D).ok && !S.get(Y, M, D), '刪得掉');
    let n = 0; const off = S.on(() => n++);
    S.set(Y, M, D, { mood: 0 }); off(); S.set(Y, M, D, { mood: 1 });
    t.eq(n, 1, '改了會通知，取消之後不再通知');
  }

  t.section('上限：滿了照實說，不默默丟掉');
  {
    const days = {}, first = new Date(Y, M, D - 1500);
    for (let i = 0, d = new Date(first); i < 1500; i++, d.setDate(d.getDate() + 1)) days[key(d.getFullYear(), d.getMonth(), d.getDate())] = { mood: i % 8, note: '', lock: false, at: 1 };
    const { S, m } = load({ init: [[KEY, JSON.stringify({ v: 1, days })]] });
    const st = S.status();
    t.eq([st.count, st.max, st.full, st.near], [1500, 1500, true, true], '狀態：滿了');
    const r = S.set(Y, M, D, { mood: 1 });
    t.eq(r.code, 'cap', '新的一天記不進去');
    t.ok(/最多存 1500 天/.test(r.text), '說清楚原因：' + r.text);
    const after = JSON.parse(m.get(KEY)).days;
    t.ok(Object.keys(after).length === 1500 && after[key(first.getFullYear(), first.getMonth(), first.getDate())], '最舊的那一天還在');
    const y = new Date(Y, M, D - 1);
    t.ok(S.set(y.getFullYear(), y.getMonth(), y.getDate(), { mood: 2 }).ok, '已經有的日子照樣可以改');
  }

  t.section('讀不懂的資料不丟');
  {
    const { S, m } = load({ init: [[KEY, '{broken']] });
    t.ok(S.set(Y, M, D, { mood: 0 }).ok, '還是記得進去');
    t.eq(m.get(KEY + '.bak'), '{broken', '整份另存成 .bak（不截斷）');
    const big = 'x'.repeat(500000);
    const b = load({ init: [[KEY, big]] });
    b.S.set(Y, M, D, { mood: 0 });
    t.eq(b.m.get(KEY + '.bak').length, 500000, '很大的也整份另存');
    // Always use two distinct past dates, including on the first of a month.
    const day = key(2024, 1, 28), other = key(2024, 1, 29);
    const c = load({ init: [[KEY, JSON.stringify({ v: 1, future: { a: 1 }, days: { [day]: { mood: 9, note: '新版的心情' }, [other]: { mood: 1, note: '', lock: false, at: 1, tags: ['海'] }, junk: 5 } })]] });
    t.eq(Object.keys(c.S.month(2024, 1)), ['29'], '讀不懂的那天不顯示，閏日仍可見');
    t.ok(c.S.set(2024, 1, 29, { mood: 2 }).ok, '可以修改閏日');
    const o = JSON.parse(c.m.get(KEY));
    t.eq(o.future, { a: 1 }, '不認得的最上層欄位留著');
    t.ok(o.days.junk === 5, '讀不懂的鍵留著');
    t.eq(o.days[other].tags, ['海'], '不認得的欄位留著');
    t.eq(o.days[day], { mood: 9, note: '新版的心情' }, '讀不懂的那一天原樣留著');
    t.ok(c.S.set(2024, 1, 28, { mood: 0 }).ok, '可以修改閏日前一天');
    t.eq(JSON.parse(c.m.get(KEY)).replaced[day], { mood: 9, note: '新版的心情' }, '在那天重新記：舊的收進 replaced，不默默蓋掉');
    t.ok(!c.m.has(KEY + '.bak'), '整份讀得懂時不另存 .bak');
  }

  t.section('存不進去：說原因、原本的不動');
  {
    const init = JSON.stringify({ v: 1, days: { [key(Y, M, D)]: { mood: 4, note: '', lock: false, at: 1 } } });
    const { S, m } = load({ init: [[KEY, init]], full: true });
    const r = S.set(Y, M, D, { mood: 1 });
    t.eq(r.code, 'storage', '空間不足');
    t.ok(/空間不足/.test(r.text), r.text);
    t.eq(m.get(KEY), init, '原本的資料一個字都沒變');
  }

  t.section('TA 的模擬心情：狀態快照，當天最後一筆、基礎情緒最高的一項');
  {
    const DEFS = ['delight', 'sadness', 'anger', 'surprise', 'serenity'].map((k, i) => ({ key: k, zh: ['喜悅', '悲傷', '憤怒', '驚訝', '平靜'][i], c: '#00000' + i, i }));
    const BY = {}; DEFS.forEach((d) => { BY[d.key] = d; });
    const v = (k) => { const a = Array(24).fill(10); a[BY[k].i] = 70; return a; };
    const at = (d, h) => new Date(Y, M, d, h).getTime();
    const rows = [{ cid: 'a', at: at(2, 9), v: v('sadness') }, { cid: 'a', at: at(2, 22), v: v('delight') }, { cid: 'b', at: at(3, 9), v: v('anger') }, { cid: 'a', at: at(4, 9), v: [] }];
    let asked = null;
    const engine = { BY, readHistory: (cid, from, to) => { asked = [cid, from, to]; return Promise.resolve(rows.filter((r) => r.cid === cid)); } };
    const { S } = load({ engine });
    const r = await S.sim.days('a', Y, M);
    t.eq(asked, ['a', new Date(Y, M, 1).getTime(), new Date(Y, M + 1, 1).getTime() - 1], '只讀這個月');
    t.eq(r.ok && Object.keys(r.days), ['2'], '只有存了快照的日子');
    t.eq(r.days[2] && [r.days[2].key, r.days[2].zh, r.days[2].v, r.days[2].at], ['delight', '喜悅', 70, at(2, 22)], '當天最後一筆');
    const bad = load({ engine: { BY, readHistory: () => Promise.reject(new Error('IndexedDB 不能用')) } });
    t.eq(await bad.S.sim.days('a', Y, M), { ok: false, why: 'store' }, '讀不到快照（私密瀏覽等）跟「沒有快照」分開');
    t.eq(await load().S.sim.days('a', Y, M), { ok: false, why: 'engine' }, '沒有狀態引擎');
    t.eq(await S.sim.days('', Y, M), { ok: false, why: 'none' }, '沒有角色');
  }
};
