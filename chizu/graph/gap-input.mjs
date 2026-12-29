// 比對前與送入背景執行緒前都截到同一長度，避免傳送演算法用不到的全文。
export const gapTextLimit = size => Math.max(100, Math.min(1500, Math.floor(400000 / size)));
