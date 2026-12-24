// 沒有模型時也聽得懂的說法。只放句型，不要引用畫面用的程式。
const NOT = /展覽|策展|回憶|紀念|膠囊|手帳|簡報|刪|分享|傳給|寄/;
export function findPhotos(text) {
  const t = text.trim(); if (t.length > 46 || NOT.test(t) || !/照片|相片/.test(t)) return null;
  const m = /^(?:請|幫我|麻煩|我想|想)*(?:找|搜尋|搜|看|翻|有沒有|給我|顯示|叫出)(?:一下|出)?(.*?)(?:的)?(?:照片|相片)/.exec(t) || /^(.{2,30}?)的?(?:照片|相片)(?:在哪|有哪些|呢)?[？?]?$/.exec(t); if (!m || /^(?:加|放|匯入|上傳|存|拍|新增|整理|洗|挑|選|備份|列印|印|傳|修|剪|貼|分類|補)/.test(t)) return null;
  if (/重複|一樣|相似|很像/.test(m[1]) || /^(?:清|刪|移除|壓縮|壓小|縮小|變小|轉檔|轉成|合併|去掉|編輯|裁切?|旋轉|美化)/.test(m[1])) return null;   // 找重複的、壓小的，檔案櫃和轉檔在管
  const what = m[1].replace(/^(?:我|有|那些|所有|全部)+/, '').trim(); return { args: { text: what }, score: what ? 0.9 : 0.8 };
}
export function addPhotos(text) {
  const t = text.trim(); if (t.length > 50 || NOT.test(t) || !/^(?:請|幫我|麻煩|我想|想|我要)*(?:加|放|匯入|上傳|新增|存)(?:一些|幾張|一張|新的?)?(?:照片|相片)/.test(t)) return null;
  const a = /(?:到|進)(?:相簿)?[「『"]?(.+?)[」』"]?(?:的?相簿|裡|裡面)?$/.exec(t)?.[1]?.replace(/^相冊$|^相簿$|的?相簿$/, '').trim(); return { args: a ? { album: a } : {}, score: 0.9 };
}
