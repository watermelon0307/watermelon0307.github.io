// 圖表元件。全部是 Preact 元件，把資料丟進去就能畫；主題、日夜、字級、寬度變了會自己重畫，樣式檔也會自己掛上。
//
//   import { html } from '../core/lib.mjs';
//   import { LineChart } from '../charts/index.mjs';                 // 只用一兩種時可以直接拿單檔：'../charts/stat.mjs'
//   html`<${LineChart} title="體重" unit="公斤" data=${[{ date: '2026-12-01', value: 65.2 }, { date: '2026-12-02', value: 65 }]} target=${64} />`
//
// ─── 資料怎麼給 ───────────────────────────────────────────────
// A. 有橫軸的圖（LineChart BarChart StackedArea RadarChart）認得這幾種：
//      [{ date:'2026-12-01', 收入:100, 支出:80 }, …]                   物件列：橫軸欄自動認（日期、名稱、分類…），其餘數字欄各是一組
//      同上，加 x="date" y="收入"；或 series=${[{ key:'收入', name, color, dash, muted }]}   自己指定；x、y、key 也可以是函式 row => 值
//      [['月份','收入','支出'], ['2026-01', 100, 80], …]               表格，第一列是標題
//      { labels:['一月','二月'], series:[{ name:'收入', values:[1, 2] }] }　[3, 5, 8]　{ 房租:14500, 吃飯:8420 }
// B. 一個名稱配一個數字的圖（DonutChart Treemap Funnel）：[{ name, value }]、{ 名稱: 數字 }、[['名稱', 數字]]（第一列是欄名也可以），或物件列＋x、y 指定欄位（不給就用第一個文字欄和第一個數字欄）。同名的自動加總。
// 數字可以是文字：'1,200'、'NT$ 300'、'1.2萬'、'35%'、全形都認得。null、空字串、看不懂的＝缺值：線會斷開、長條留空格，不會當成 0。
// 日期認得 '2026-12-24'、'2026/12/24'、'2026年12月24日'、'2026-12'、'2026-W52'、'2026-Q4'、'2026'、ISO 時間、Date、'HH:mm'，會照真正的間隔排。
// 同一天有好幾筆會合併，圖下面會寫明是合計或平均（agg 可改：sum avg max min median last count）。
// every="day"（week month quarter year）：應該每天都有的紀錄，沒有的日子補成缺值。xType="category"：日期當成一般名稱，等距排。
// 資料庫的一列一列紀錄先用 groupRows(rows, { x, y, agg, split, bucket, limit, sort }) 彙總，結果直接攤開：<${BarChart} ...${groupRows(…)} />。
//
// ─── 每張圖都有的屬性（Sparkline ProgressRing StatTile MiniDay 除外）─────
//   title subtitle note          標題、副標、圖下面的補充說明
//   unit                         單位，例如 '元'、'公斤'
//   format                       'number'（預設，一萬以上寫成 1.2 萬）'percent'（資料是 0–1）'duration'（資料是分鐘）'money'，
//                                或 { type, digits, currency:'TWD' }，或 (值, 'value'|'short'|'axis') => 字串
//   height textSize              圖面高度（預設依寬度決定）；字級 's' 12、'm' 13、'l' 18（簡報用）或數字，會再乘上全站字級
//   onPick(datum, event)         點一下、輕點、或鍵盤 Enter。datum 內容見各圖；有給 onPick 游標才會變成手指
//   hidden onHide                一開始隱藏哪幾組 ['收入']；圖例被點時回報目前隱藏的 id
//   loading error empty          載入中（有舊資料會先淡掉、不清空）；錯誤 '說明' 或 { title, text, onRetry }；空狀態 '標題' 或 { title, hint, action:{ label, onClick } }
//   view="table"                 一開始就看表格；table=${false} 不給切換；legend=${false} 不要圖例；bare 整個標題列都不要；tools 標題列右邊多放的按鈕
//   texture animate              色塊疊斜紋（或全站 chartPrefs.value = { texture:true }）；animate=${false} 不要進場動畫
//   tone="light"|"dark"          強制用淺色或深色的色盤（平常不用給，會看底色決定）
//   class style
// 操作（全部一樣）：滑鼠滑過；手機按住 0.2 秒後拖曳，或輕點；鍵盤 ← → ↑ ↓、Home End、PageUp PageDown、Enter、Esc；圖例點一下隱藏、連點兩下只看這個。
// 顏色：不給就照順序用八色色盤（第 9 組起併成「其他」）。要指定就給 'cheese taro matcha strawberry sea caramel mint cocoa' 其中一個名字、'var(--cat-work)' 或色碼。
//       整站想換色盤：在外層設 --chart-1 到 --chart-8。圖表底色不是 --surface 時設 --chart-surface，線邊的留白才會對。
//
// ─── 各圖 ────────────────────────────────────────────────────
// LineChart   看變化。area（單線從 0 起算時自動鋪淡色）smooth=${false} connect（跨過缺值連起來）points zero min max xName xUnit
//             target=${64} 或 { value, label }、avg（畫平均線）、refs=${[{ value, label }]}、band=${{ from, to, label:'理想範圍' }}；valueLabels="none" 不寫線末數字
//             onPick → { index, x, label, values:{ 組id: 數字 }, rows:[原始列] }（Bar、StackedArea、Radar 相同）
// BarChart    比大小。名稱放不下會自動改橫的；direction="vertical"|"horizontal" 指定。stacked 堆疊、stacked="percent" 占比；負數自動換色並往下
//             sort="desc"|"asc" limit=${8}（其餘併成「其他」）highlight="週五"（或陣列；其餘退成淡色）colorOf=${(datum) => 顏色} negative="same" valueLabels="all"|"max"|"none"；也有 target avg refs min max
// StackedArea 總量與組成一起看。percent 改看占比；有負數會說明畫不出來
// DonutChart  各占多少。max=${6} 其餘併成「其他」；sort="none" 照給的順序；center 省略＝合計，或 '文字'、{ value, label }、false；list=${false} 不要旁邊的清單
//             onPick → { id, name, value, share, rows }
// Heatmap     日曆：data=${[{ date, value }]} 或 { '2026-12-24': 3 }；year=${2026}（或 from、to；省略＝最近一年）today weekStart=${7}（週日開頭）stats=${false} 不寫「幾天有紀錄」（填 0 的日子不算）
//             矩陣：data=${{ rows:['一','二'], cols:['早','晚'], values:[[1,2],[3,4]] }}、表格、一列好幾個數字欄（groupRows 加 split 的結果）、或一筆一格的列＋x、y、value；rows、cols 可指定順序
//             共用：color thresholds=${[0, 30, 60]}（每階下界）max diverging=${{ mid:0 }}（兩邊各一色）valueName。onPick → { date, value, rows } 或 { row, col, value }
// RadarChart  幾個面向一起比，最多 4 組。max=${100} 共同滿分；或每一列自己帶 max 欄位（單位不同也能放一起）。不到 3 個面向改畫長條
// ScatterChart 兩個數字的關係。x y size group label（欄位名或函式）xName yName xFormat xUnit sizeName sizeFormat sizeUnit trend（畫趨勢線並用一句話說明）colors=${{ 分類: 顏色 }}
//             也收 [[x, y, 大小, 分類, 名稱]]。超過 1,500 點改用畫布。onPick → { index, x, y, size, group, label, row, same:[同位置的列] }
// Treemap     項目很多時看份量。data 可以有 children（或給 group="分類" 欄位）分兩層，點分類會放大；max=${40} drill=${false}。onPick → { id, name, value, share, group }
// Funnel      每一步剩多少。data 照步驟順序。onPick → { name, value, keep（比上一步）, whole（比第一步）, lost }
// Sankey      從哪裡來、到哪裡去。links=${[{ from, to, value, color? }]} nodes=${[{ id, name, color }]}（可省略）。繞回去的線不畫，會說明。onPick → { kind:'node'|'link', … }
// Gauge       一個數字落在哪一段。value min=${0} max bands=${[{ to:6, tone:'ok'|'warn'|'bad'|'info', label:'剛剛好' }, …]} target color label
// Sparkline   只看走勢的小線。values=${[…]}（或 data＋y）width=${96}|"fill" height=${28} type="bar" color area target label（報讀用）last=${false} 不要末端圓點
// ProgressRing value max=${1} size=${72} thickness color label center（內容或 false）；rings=${[{ name, value, max, color }]} 同心最多 4 圈。超過 100% 會疊第二圈
// StatTile    數字＋變化＋走勢。label value unit format previous versus="上週"（或 delta=${0.12}、{ value, label, format:'number' }）good="down"（少才是好事；'' 不分好壞）
//             trend=${[…]} trendType="bar" target（進度條）icon hint size="s"|"l" onClick loading。value 是 null 會顯示「還沒有資料」
// StatRow     一排數字磚，放不下自動換行：<${StatRow} min=${148}><${StatTile} …/>…</>
// WheelChart  一天 24 小時：0 點在正上方、順時針走，每段行程是圓環上的一段（淡底加色條），做完的變淡並打勾，空著的留底色，細線指著現在。
//             items=${[{ id, start:'09:30', end:'11:00', title, color, done, icon? }]}
//             時間也收 ISO、Date、第幾分鐘；跨午夜可以；沒有 end 畫成邊上的小圓點；重疊的自動分內外層。color 可直接給 'var(--cat-work)'，粉彩會自動配一道看得清楚的色條。
//             now 省略＝跟著時鐘走；看別天給 now=${false}；或指定 '14:20'。sleep=${{ start:'23:30', end:'07:00' }} 睡覺不算空著。selected=${id} list=${false} summary=${false}
//             onPick → 那一筆 item 原物件；點到空的時段是 { kind:'free', start:'13:00', end:'14:30', minutes:90 }
// MiniDay     一天的縮圖（月曆格用）：items size=${40} sleep label
//
// ─── 讓程式挑圖 ─────────────────────────────────────────────
// autoChart(rows, fields) → [{ chart, name, icon, title, why, score, props }]，最推薦的在前；沒資料回傳 []。
//   fields 可省略；給的話 [{ key|id|name, name, type, unit, format, options }]，type 用資料庫的欄位型態（number money percent duration date select multi_select status checkbox text …）
// <${AutoChart} rows=${rows} fields=${fields} chart="donut" onChart=${(type) => 存起來} />　畫最推薦的那種，右上角可以換；switcher=${false} 不給換
// <${Chart} type="bar" data=${…} title="…" />　用名字畫圖，給筆記的 chart 區塊（chartType、data）用：html`<${Chart} type=${b.chartType} data=${b.data} />`
//   data 除了資料本身，也可以把設定一起存：{ rows:[…], x, y, title, unit, … }。type 見 CHART_TYPES（[{ type, name, icon, hint }]），'pie' 'column' 'heatmap' 這些別名和中文名也認得
//
// ─── 存成圖片 ───────────────────────────────────────────────
// el 是圖表或包著它的元素（現在要顯示在畫面上）。選項：background（省略＝目前底色，'transparent' 透明）padding=16
//   await chartToSVG(el, { fonts }) → SVG 字串（用到的字型會包進去；fonts:false 不包）
//   await chartToPNG(el, { scale=2 }) → image/png 的 Blob　　await downloadChart(el, { name, type:'png'|'svg' })
//   外框的標題與圖例會一起存，按鈕和提示不會；不想存的東西加 data-cht-skip。

export { LineChart } from './line.mjs';
export { BarChart } from './bar.mjs';
export { StackedArea } from './area.mjs';
export { DonutChart } from './donut.mjs';
export { Heatmap } from './heatmap.mjs';
export { RadarChart } from './radar.mjs';
export { ScatterChart } from './scatter.mjs';
export { Sparkline } from './spark.mjs';
export { ProgressRing } from './ring.mjs';
export { Gauge } from './gauge.mjs';
export { Treemap } from './treemap.mjs';
export { Funnel } from './funnel.mjs';
export { Sankey } from './sankey.mjs';
export { StatTile, StatRow } from './stat.mjs';
export { WheelChart, MiniDay } from './wheel.mjs';
export { AutoChart, Chart, chartType } from './auto.mjs';
export { autoChart, CHART_TYPES } from './suggest.mjs';
export { groupRows } from './data.mjs';
export { chartPrefs } from './frame.mjs';
export { chartToSVG, chartToPNG, downloadChart } from './export.mjs';
// 其他畫面要寫出跟圖表一致的數字時用
export { shortNumber, fullNumber, percent, duration, toNumber } from './format.mjs';
