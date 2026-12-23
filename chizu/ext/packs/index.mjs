// 第一方外掛的目錄。逛商店時只讀這一份，點進去才下載那個外掛；測試會核對這裡和外掛自己的說明書一樣。
export const PACKS = [
  { id: 'pomodoro-stats', name: '番茄統計', version: '1.0.0', icon: 'timer', kinds: ['widget'], file: 'pomodoro-stats.js', desc: '這週每天專注了多久，哪個時段最順。' },
  { id: 'daily-poem', name: '每日一首', version: '1.0.0', icon: 'feather', kinds: ['widget'], file: 'daily-poem.js', desc: '每天一首短詩，喜歡的收進筆記。' },
  { id: 'almanac', name: '農民曆', version: '1.0.0', icon: 'scroll-text', kinds: ['widget', 'calendar'], file: 'almanac.js', desc: '農曆、干支、節氣、沖煞，還有拜拜的日子。' },
  { id: 'moon-phase', name: '月相', version: '1.0.0', icon: 'moon', kinds: ['widget', 'calendar'], file: 'moon-phase.js', desc: '今晚的月亮長什麼樣子，也可以放進日曆。' },
  { id: 'fx-rate', name: '匯率', version: '1.0.0', icon: 'banknote', kinds: ['widget'], file: 'fx-rate.js', desc: '常用外幣換多少台幣，金額可以自己改。' },
  { id: 'year-progress', name: '今年過了多少', version: '1.0.0', icon: 'hourglass', kinds: ['widget'], file: 'year-progress.js', desc: '一天一格，看得到今年還剩多少。' },
  { id: 'typing-practice', name: '鍵盤練習', version: '1.0.0', icon: 'keyboard', kinds: ['widget'], file: 'typing-practice.js', desc: '一次一句，看得到速度和正確率。英文、中文、數字都有。' },
  { id: 'week-line', name: '這週一句話', version: '1.0.0', icon: 'quote', kinds: ['widget'], file: 'week-line.js', desc: '看看這週完成了什麼，請芝芝寫一句給你。' },
  { id: 'mermaid-charts', name: 'Mermaid 圖表', version: '1.0.0', icon: 'chart-gantt', kinds: ['block'], file: 'mermaid-charts.js', desc: '用幾行文字畫圓餅圖、甘特圖和時間軸。流程圖和心智圖用內建的「圖表」區塊。' },
  { id: 'base-convert', name: '進位換算', version: '1.0.0', icon: 'binary', kinds: ['block'], file: 'base-convert.js', desc: '在筆記裡換算二、八、十、十六進位，改哪一格都可以。' },
  { id: 'csv-import', name: 'CSV 匯入器', version: '1.0.0', icon: 'sheet', kinds: ['importer'], file: 'csv-import.js', desc: '把試算表變成待辦、書籤、聯絡人或收支，欄位自己對。' },
  { id: 'opml-outline', name: 'OPML 大綱', version: '1.0.0', icon: 'list-tree', kinds: ['importer', 'exporter'], file: 'opml-outline.js', desc: '筆記的標題和清單存成 OPML，給心智圖和大綱軟體用；也能讀回來。' },
  { id: 'open-data', name: '公開資料表', version: '1.0.0', icon: 'table-properties', kinds: ['source'], file: 'open-data.js', desc: '填一個 CSV 或 JSON 的網址，讀進來變成資料庫，之後按一下就更新。' },
  { id: 'text-tools', name: '文字小幫手', version: '1.0.0', icon: 'text-cursor-input', kinds: ['flow'], file: 'text-tools.js', desc: '自動化裡多三個節點：挑出網址和電話、整理文字、算字數。' },
  { id: 'mandala', name: '曼陀羅九宮格', version: '1.0.0', icon: 'grid-3x3', kinds: ['canvas'], file: 'mandala.js', desc: '一個目標拆成八個方向，每個方向再想八件事。' },
  { id: 'four-seasons', name: '四季', version: '1.0.0', icon: 'sprout', kinds: ['theme'], file: 'four-seasons.json', desc: '初春、盛夏、深秋、初雪，跟著日子換顏色。' },
  { id: 'hat-box', name: '帽子盒', version: '1.0.0', icon: 'party-popper', kinds: ['mascot'], file: 'hat-box.json', desc: '毛線帽、雨帽、花圈、派對帽、學士帽，給芝芝換著戴。' },
  { id: 'study-skills', name: '讀書技能包', version: '1.0.0', icon: 'graduation-cap', kinds: ['skill'], file: 'study-skills.json', desc: '四個讀書用的技能：用白話講懂、考前計畫、單字造句、讀完問自己。' },
  { id: 'weekend-kit', name: '週末小幫手', version: '1.0.0', icon: 'sun', kinds: ['flow', 'template'], file: 'weekend-kit.json', desc: '週五提醒你看一眼要買什麼，附一張週末計畫。' },
  { id: 'fandom-kit', name: '二次元工具箱', version: '1.0.0', icon: 'clapperboard', kinds: ['template'], file: 'fandom-kit.json', desc: '追番紀錄、OC 設定頁、日文學習助手，三份模板。' },
  { id: 'english-ui', name: 'English 介面', version: '1.0.0', icon: 'languages', kinds: ['language'], file: 'english-ui.json', desc: '選單、按鈕和常用的字換成英文，共 393 個詞。長的說明還是中文。' },
  { id: 'deepwiki', name: 'DeepWiki', version: '1.0.0', icon: 'book-marked', kinds: ['mcp'], file: 'deepwiki.json', desc: '問公開的 GitHub 專案在做什麼、怎麼用。' }
];
export const packOf = (id) => PACKS.find((p) => p.id === id) || null;
/** 下載第一方外掛的檔案內容 */
export async function packBytes(id) {
  const p = packOf(id); if (!p) throw new Error('芝芝商店裡沒有這個外掛'); let r; try { r = await fetch(new URL('./' + p.file, import.meta.url)); } catch { throw new Error('現在沒有網路，連上之後再試一次。已經裝好的外掛不受影響。'); }
  if (!r.ok) throw new Error('這個外掛暫時拿不到，等一下再試'); return new Uint8Array(await r.arrayBuffer());
}
