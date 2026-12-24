// 沒有模型時也聽得懂「芝芝戴貝雷帽」「叫芝芝去睡覺」「關掉桌寵」。開機就載入，所以只有規則和名稱，不載入任何圖。
export const HAT_WORDS = { 起司帽: 'plain', 原味帽: 'plain', 藍紋: 'blue', 草莓: 'berry', 抹茶: 'matcha', 融化起司: 'melt', 融化: 'melt', 貝雷帽: 'beret', 睡帽: 'nightcap', 聖誕帽: 'santa', 聖誕: 'santa', 新年帽: 'newyear', 新年: 'newyear', 柚子: 'pomelo' };
export const OUTFIT_WORDS = { 圍巾: 'scarf', 蝴蝶結: 'bow', 水手: 'sailor', 領巾: 'bib', 毛衣: 'sweater', 圍裙: 'apron', 吊帶褲: 'overalls', 斗篷: 'cape' };
export const COAT_WORDS = { 奶油色: 'cream', 奶油毛: 'cream', 焦糖: 'caramel', 芝麻: 'sesame', 三花: 'calico', 可可: 'cocoa' };
export const STATE_WORDS = { 睡覺: 'rest', 睡一下: 'rest', 休息: 'rest', 看書: 'read', 讀書: 'read', 閱讀: 'read', 工作: 'work', 吃起司: 'cheese', 吃東西: 'cheese', 聽歌: 'music', 聽音樂: 'music', 畫畫: 'create', 揮手: 'wave', 打招呼: 'wave', 跳一下: 'happy', 開心: 'happy' };
const find = (map, s) => Object.keys(map).sort((a, b) => b.length - a.length).find((k) => s.includes(k)), WHO = /芝芝|桌寵|小貓|貓咪/;
export function matchMascot(text) {
  const s = String(text || '').replace(/[\s，。！!、]/g, ''); if (!s || s.length > 32) return null; const a = {}; let score = 0; const who = WHO.test(s), pet = /桌寵|桌面寵物/.test(s);
  if (/(關掉|關閉|收起|收掉|隱藏|不要顯示)(芝芝)?(桌寵|桌面寵物|小貓)|(桌寵|桌面寵物)(關掉|關閉|收起來|先關)|(叫|讓|請)?(芝芝|小貓)(回房間|退下|收起來)/.test(s)) return { args: { show: false }, score: 0.94 };
  if (/(打開|開啟|顯示|放出|叫出)(芝芝)?(桌寵|桌面寵物|小貓)|(叫|讓|請)?(芝芝|桌寵|小貓)(出來|過來陪|來桌面|到桌面|放到桌面)/.test(s)) { a.show = true; score = 0.92; }
  const hat = find(HAT_WORDS, s), fit = find(OUTFIT_WORDS, s), coat = find(COAT_WORDS, s), act = find(STATE_WORDS, s);
  if (hat && (/戴/.test(s) || (who && /帽/.test(s)))) { a.hat = HAT_WORDS[hat]; score = 0.93; } else if (who && /(拿掉|脫掉|不要戴|不戴)帽/.test(s)) { a.hat = 'none'; score = 0.92; }
  if (fit && who && /穿|圍|換|戴|繫|披/.test(s)) { a.outfit = OUTFIT_WORDS[fit]; score = 0.93; } else if (who && /(脫掉|不要穿|拿掉)(衣服|圍巾|毛衣|斗篷|圍裙)/.test(s)) { a.outfit = 'none'; score = 0.92; }
  if (coat && who && /毛色|變成|換成|花色/.test(s)) { a.coat = COAT_WORDS[coat]; score = 0.92; }
  if (act && new RegExp(`(叫|讓|請)(芝芝|桌寵|小貓|貓咪)(先|去|來)?${act}|桌寵(先|去)?${act}`).test(s)) { a.state = STATE_WORDS[act]; score = 0.9; }
  // 「芝芝去睡覺」是叫牠去睡；「芝芝提醒我去睡覺」「我要去睡覺」不是。叫起來也一樣，牠要真的在才算
  if (act && !a.state && new RegExp(`^(芝芝|桌寵)(先|快|去|來|可以|該|乖乖)*(${act})(一下|一會兒?|吧|了|囉|喔|啦)*$`).test(s)) { a.state = STATE_WORDS[act]; score = 0.95; }
  if (/^(叫醒(芝芝|桌寵|小貓)|(叫|讓|請|把)?(芝芝|桌寵|小貓)(快|可以|該)*(叫醒|叫起來|起來|起床|醒來|醒醒|醒一醒|不要(再)?睡|別(再)?睡)(吧|了|囉|喔|啦)*)$/.test(s)) { a.state = 'idle'; score = 0.95; }
  if (pet && /(大一點|變大|放大)/.test(s)) { a.size = 'l'; score = 0.92; } else if (pet && /(小一點|變小|縮小)/.test(s)) { a.size = 's'; score = 0.92; }
  if (pet && /不要(再)?(走|亂跑|動)|安靜/.test(s)) { a.nature = 'quiet'; score = 0.92; }
  return Object.keys(a).length ? { args: a, score } : null;
}
