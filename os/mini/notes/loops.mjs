// 上下層的東西（筆記的頁、檔案庫的抽屜）繞成一圈的時候怎麼解開。不碰畫面，兩個小程式都用。
/** 兩個人同時把對方的東西搬進自己底下，會繞成一圈，誰都看不到：找出來從編號最小的那個剪開。回傳要改成放在最外層的編號 */
export function loops(all) {
  const by = new Map(all.map((x) => [x.id, x])), done = new Set(), cut = new Set();
  for (const x of all) { const path = []; let n = x; while (n && !done.has(n.id) && !path.includes(n.id)) { path.push(n.id); n = by.get(n.parent); } if (n && !done.has(n.id)) cut.add(path.slice(path.indexOf(n.id)).sort()[0]); path.forEach((id) => done.add(id)); }
  return cut;
}
