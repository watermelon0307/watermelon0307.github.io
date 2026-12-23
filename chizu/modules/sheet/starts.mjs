// 幾種常用的起點。每一本都是真的算式，改掉數字就能用。
import { Book } from '../../calc/sheet.mjs';
import { today, addDays, startOfMonth } from '../../core/time.mjs';

const HEAD = { b: true, bg: '#FFF1C9' }, MONEY = '#,##0', SUM = { b: true, bg: '#F6F1E8' };
function make(name, fn) { const book = new Book({ sheets: [{ name }] }), s = book.sheets[0]; fn(s, book); return book.toJSON(); }
const wide = (s, map) => { for (const [k, w] of Object.entries(map)) s.setWidth(k, w); };

const ledger = () => make('記帳', (s) => {
  const m = startOfMonth(today()), D = (n) => addDays(m, n); s.setMany('A1', [['日期', '項目', '分類', '金額', '怎麼付'], [D(0), '早餐', '吃飯', '65', '現金'], [D(0), '捷運儲值', '交通', '500', '悠遊卡'], [D(1), '全聯', '日用品', '428', '信用卡'], [D(3), '和朋友吃火鍋', '吃飯', '620', '信用卡'], [D(5), '電影', '娛樂', '310', '信用卡']]);
  s.setMany('G1', [['分類', '花了多少', '占多少'], ...['吃飯', '交通', '日用品', '娛樂', '居住', '其他'].map((k, i) => [k, `=SUMIF($C$2:$C$200, G${i + 2}, $D$2:$D$200)`, `=IF($H$8=0, 0, H${i + 2}/$H$8)`]), ['合計', '=SUM(H2:H7)', '']]);
  s.format('A1:E1', HEAD); s.format('G1:I1', HEAD); s.format('G8:I8', SUM); s.format('D1,H1:I1', { align: 'right' }); s.format('D2:D200', { num: MONEY }); s.format('H2:H8', { num: MONEY }); s.format('I2:I7', { num: '0%' }); s.format('A2:A200', { num: 'm/d', align: 'left' }); s.setRule('C2:C200', { type: 'list', source: '=$G$2:$G$7', soft: true }); s.setRule('E2:E200', { type: 'list', values: ['現金', '信用卡', '悠遊卡', '轉帳', '行動支付'], soft: true }); s.addCondition('I2:I7', { op: 'bar', color: '#F2C94C', min: 0, max: 1 }); s.freeze(1, 0); s.rows = 200; wide(s, { A: 72, B: 168, C: 92, D: 88, E: 92, F: 28, G: 88, H: 96, I: 110 });
});
const grades = () => make('成績', (s) => {
  s.setMany('A1', [['姓名', '平時', '期中', '期末', '總成績', '等第'], ...[['林小安', 88, 76, 91], ['陳阿哲', 72, 65, 70], ['王小美', 95, 90, 97], ['李大同', 58, 49, 63], ['張雨晴', 80, 84, 79]].map((r, i) => [...r, `=ROUND(B${i + 2}*B$9+C${i + 2}*C$9+D${i + 2}*D$9, 1)`, `=IFS(E${i + 2}>=90, "優", E${i + 2}>=80, "甲", E${i + 2}>=70, "乙", E${i + 2}>=60, "丙", TRUE, "丁")`]), ['平均', '=AVERAGE(B2:B6)', '=AVERAGE(C2:C6)', '=AVERAGE(D2:D6)', '=AVERAGE(E2:E6)', ''], ['', '', '', '', '', ''], ['占比', '30%', '30%', '40%', '=SUM(B9:D9)', '']]);
  s.format('A1:F1', HEAD); s.format('A7:F7', SUM); s.format('B1:E1', { align: 'right' }); s.format('B7:E7', { num: '0.0' }); s.format('B9:E9', { num: '0%' }); s.format('F1:F7', { align: 'center' }); s.addCondition('B2:E6', { op: '<', value: 60, style: { color: '#B3261E', bg: '#FBE4E0' } }); s.freeze(1, 1); wide(s, { A: 104, B: 76, C: 76, D: 76, E: 88, F: 72 });
});
const compare = () => make('比價', (s) => {
  s.setMany('A1', [['品項', '店家', '價格', '份量', '單位', '每一單位多少', '最划算'], ...[['燕麥片', '全聯', 129, 800], ['燕麥片', '好市多', 389, 3000], ['燕麥片', '網路', 99, 500]].map((r, i) => [...r, '克', `=IF(D${i + 2}="", "", C${i + 2}/D${i + 2})`, `=IF(F${i + 2}="", "", IF(F${i + 2}=MINIFS($F$2:$F$60, $A$2:$A$60, A${i + 2}), "買這個", ""))`])]);
  for (let r = 5; r <= 30; r++) { s.set(`F${r}`, `=IF(D${r}="", "", C${r}/D${r})`); s.set(`G${r}`, `=IF(F${r}="", "", IF(F${r}=MINIFS($F$2:$F$60, $A$2:$A$60, A${r}), "買這個", ""))`); }
  s.format('A1:G1', HEAD); s.format('C1:D1,F1', { align: 'right' }); s.format('F2:F60', { num: '0.000' }); s.format('C2:C60', { num: MONEY }); s.addCondition('A2:G60', { op: 'formula', formula: '=$G2="買這個"', style: { bg: '#E6F0D8', b: true } }); s.freeze(1, 0); wide(s, { A: 120, B: 96, C: 76, D: 76, E: 64, F: 120, G: 84 });
});
const trip = () => make('旅費', (s) => {
  const who = ['小安', '阿哲', '我']; s.setMany('A1', [['項目', '誰先付', '金額', '', '人', '已付', '該付', '結果'], ['高鐵', '我', '4470'], ['民宿', '小安', '5200'], ['租機車', '阿哲', '900'], ['晚餐', '我', '1380']]);
  s.setMany('E2', who.map((n, i) => [n, `=SUMIF($B$2:$B$100, E${i + 2}, $C$2:$C$100)`, `=SUM($C$2:$C$100)/COUNTA($E$2:$E$4)`, `=IF(ROUND(F${i + 2}-G${i + 2}, 0)>0, "可以收 "&ROUND(F${i + 2}-G${i + 2}, 0), IF(ROUND(F${i + 2}-G${i + 2}, 0)<0, "要給 "&ROUND(G${i + 2}-F${i + 2}, 0), "剛好"))`]));
  s.format('A1:C1', HEAD); s.format('E1:H1', HEAD); s.format('C1,F1:G1', { align: 'right' }); s.format('C2:C100', { num: MONEY }); s.format('F2:G4', { num: MONEY }); s.setRule('B2:B100', { type: 'list', source: '=$E$2:$E$4', soft: true }); s.freeze(1, 0); wide(s, { A: 140, B: 84, C: 88, D: 28, E: 84, F: 84, G: 84, H: 120 });
});
const progress = () => make('進度', (s) => {
  const T = today(); s.setMany('A1', [['要做的事', '誰做', '狀態', '開始', '截止', '完成', '還有幾天'], ['定案需求', '我', '完成', addDays(T, -9), addDays(T, -4), '100%', ''], ['畫草圖', '小安', '進行中', addDays(T, -3), addDays(T, 4), '60%', ''], ['寫程式', '阿哲', '進行中', addDays(T, -1), addDays(T, 12), '25%', ''], ['測試', '我', '還沒開始', addDays(T, 10), addDays(T, 18), '0%', '']]);
  for (let r = 2; r <= 40; r++) s.set(`G${r}`, `=IF(OR(E${r}="", F${r}=1), "", E${r}-TODAY())`); s.format('A1:G1', HEAD); s.format('D1:E1', { align: 'center' }); s.format('F1:G1', { align: 'right' }); s.format('D2:E100', { num: 'm/d', align: 'center' }); s.format('F2:F100', { num: '0%' }); s.format('G2:G100', { num: '0' }); s.setRule('C2:C100', { type: 'list', values: ['還沒開始', '進行中', '完成', '卡住'] }); s.addCondition('F2:F100', { op: 'bar', color: '#9BC07B', min: 0, max: 1 }); s.addCondition('G2:G100', { op: '<', value: 0, style: { color: '#B3261E', b: true } }); s.addCondition('C2:C100', { op: '=', value: '完成', style: { color: '#4D7030', bg: '#E6F0D8' } }); s.addCondition('C2:C100', { op: '=', value: '卡住', style: { color: '#B3261E', bg: '#FBE4E0' } }); s.freeze(1, 1); wide(s, { A: 168, B: 72, C: 96, D: 68, E: 68, F: 110, G: 84 });
});
const shifts = () => make('班表', (s) => {
  const days = ['週一', '週二', '週三', '週四', '週五', '週六', '週日']; s.setMany('A1', [['', ...days, '幾班'], ...[['小安', '早', '早', '', '晚', '晚', '', ''], ['阿哲', '晚', '', '早', '早', '', '早', ''], ['小美', '', '晚', '晚', '', '早', '', '早']].map((r, i) => [...r, `=COUNTA(B${i + 2}:H${i + 2})`]), ['早班', ...days.map((_, i) => `=COUNTIF(${String.fromCharCode(66 + i)}2:${String.fromCharCode(66 + i)}4, "早")`), ''], ['晚班', ...days.map((_, i) => `=COUNTIF(${String.fromCharCode(66 + i)}2:${String.fromCharCode(66 + i)}4, "晚")`), '']]);
  s.format('A1:I1', HEAD); s.format('A5:I6', SUM); s.format('B1:I6', { align: 'center' }); s.setRule('B2:H4', { type: 'list', values: ['早', '晚', '休'] }); s.addCondition('B2:H4', { op: '=', value: '早', style: { bg: '#FFF1C9' } }); s.addCondition('B2:H4', { op: '=', value: '晚', style: { bg: '#DCE9F2' } }); s.addCondition('B5:H6', { op: '=', value: 0, style: { color: '#B3261E', b: true } }); s.freeze(1, 1); wide(s, { A: 84, 'B:H': 68, I: 64 });
});
const quote = () => make('報價單', (s) => {
  const T = today(); s.setMany('A1', [['報價單'], ['客戶', '', '', '日期', T], ['聯絡方式', '', '', '有效到', '=E2+30'], [], ['項目', '數量', '單位', '單價', '金額'], ['網站設計', 1, '式', 35000], ['內頁排版', 6, '頁', 2500], ['每月維護', 12, '月', 1200]]);
  for (let r = 6; r <= 13; r++) s.set(`E${r}`, `=IF(OR(B${r}="", D${r}=""), "", B${r}*D${r})`);
  s.setMany('A14', [['', '', '', '小計', '=SUM(E6:E13)'], ['', '', '', '折扣', 0], ['', '', '5%', '稅', '=ROUND((E14-E15)*C16, 0)'], ['', '', '', '總計', '=E14-E15+E16'], [], ['付款方式', '訂金 30%，完成後付清'], ['訂金', '=ROUND(E17*30%, 0)']]);
  s.merge('A1:E1'); s.setHeight(1, 44); s.format('A1', { b: true, size: 18 }); s.format('A5:E5', HEAD); s.format('B5,D5:E5', { align: 'right' }); s.format('C5:C13', { align: 'center' }); s.format('D6:E13,E14:E17', { num: MONEY }); s.format('B20', { num: MONEY, align: 'left' }); s.format('C16', { num: '0%', align: 'right' }); s.format('E2:E3', { num: 'yyyy/m/d', align: 'right' }); s.format('A17:E17', SUM); wide(s, { A: 200, B: 92, C: 64, D: 96, E: 112 });
});
const cost = () => make('專案成本', (s) => {
  const items = [['設計', '人力', 24, 600], ['開發', '人力', 60, 700], ['主機', '費用', 12, 450], ['字型授權', '費用', 1, 3200], ['印刷', '費用', 200, 18]], kinds = ['人力', '費用', '外包', '交通'];
  s.setMany('A1', [['項目', '類別', '數量或時數', '單價', '預估', '實際', '差多少'], ...items]); for (let r = 2; r <= 60; r++) { s.set(`E${r}`, `=IF(OR(C${r}="", D${r}=""), "", C${r}*D${r})`); s.set(`G${r}`, `=IF(OR(E${r}="", F${r}=""), "", F${r}-E${r})`); }
  s.setMany('F2', [[15600], [38500], [5400], [3200]]);
  s.setMany('I1', [['預算', 80000], ['預估花費', '=SUM(E2:E60)'], ['已經花掉', '=SUM(F2:F60)'], ['還剩多少', '=J1-J3'], ['用掉幾成', '=IF(J1=0, 0, J3/J1)'], [], ['類別', '預估'], ...kinds.map((k, i) => [k, `=SUMIF($B$2:$B$60, I${i + 8}, $E$2:$E$60)`])]);
  s.format('A1:G1', HEAD); s.format('C1:G1,J7', { align: 'right' }); s.format('I7:J7', HEAD); s.format('I1:I5', { b: true }); s.format('D2:F60,J1:J4,J8:J11', { num: MONEY }); s.format('G2:G60', { num: '+#,##0;-#,##0;0' }); s.format('J5', { num: '0%' }); s.setRule('B2:B60', { type: 'list', source: '=$I$8:$I$11', soft: true }); s.addCondition('G2:G60', { op: 'formula', formula: '=AND(ISNUMBER($G2), $G2>0)', style: { color: '#B3261E' } }); s.addCondition('J4', { op: '<', value: 0, style: { color: '#B3261E', b: true } }); s.addCondition('J5', { op: 'bar', color: '#F2C94C', min: 0, max: 1 }); s.freeze(1, 0); wide(s, { A: 140, B: 80, C: 104, D: 80, E: 88, F: 88, G: 84, H: 28, I: 96, J: 100 });
});
export const STARTS = [{ id: 'ledger', name: '每月記帳', make: ledger }, { id: 'progress', name: '進度追蹤', make: progress }, { id: 'compare', name: '比價', make: compare }, { id: 'trip', name: '旅費分攤', make: trip }, { id: 'quote', name: '報價單', make: quote }, { id: 'cost', name: '專案成本', make: cost }, { id: 'grades', name: '成績計算', make: grades }, { id: 'shifts', name: '班表', make: shifts }];
export const startOf = (id) => STARTS.find((s) => s.id === id) || null;
