// 在背景拆書：大本的 TXT、圖多的 EPUB 要好幾秒，不能讓畫面卡住。
import { makePack } from './pack.mjs';
self.onmessage = async ({ data }) => {
  try { self.postMessage({ pack: await makePack(new Uint8Array(await data.blob.arrayBuffer()), data) }); }
  catch (e) { self.postMessage({ error: /[\u4e00-\u9fff]/.test(e?.message) ? e.message : '這本書讀不出來，檔案可能壞了。' }); }
};
