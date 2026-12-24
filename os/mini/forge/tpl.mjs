// 現成的小程式。這裡只放名字和標籤，程式碼在 tpl/<key>.mjs，要用的時候才載入。
// 每一個都是一份完整的 HTML，只用 window.mini（約定在 ../forge.mjs 的檔頭），拿到聊天室裡就能改。
// 寫這些的規矩：使用者打的字一律用 textContent 放進畫面；動了就存、別人那邊跟著動；空的時候說得出下一步要按什麼。
export const TPL = [
  ['lots', '抽籤', '選項放進籤筒，搖一支出來', 't1'], ['split', '分帳', '記下誰先付，算好誰給誰', 't2'], ['days', '倒數日', '下一個重要的日子還有幾天', 't3'],
  ['duty', '值日轉盤', '洗碗、倒垃圾，今天輪到誰', 't6'], ['dice', '骰子計分', '擲骰子，順便記每個人幾分', 't7'], ['wheel', '轉盤', '決定不了的時候轉一下', 't5'],
  ['digits', '1A2B 猜數字', '同一題，看誰猜得比較少次', 't4'], ['stamps', '集點卡', '一起做到幾次就去吃好的', 't3'], ['drinks', '飲料單', '各點各的，一次唸給店員聽', 't0'], ['where', '到哪了', '約好的那天，看大家到哪裡', 't2']
].map(([key, name, about, tone]) => ({ key, name, about, tone, art: key }));
export const find = (key) => TPL.find((t) => t.key === key) || null;
/** 完整的程式碼與試玩用的內容 */
export const load = async (key) => (await import('./tpl/' + key + '.mjs')).default;
