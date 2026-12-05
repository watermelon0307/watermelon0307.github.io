/* 輸入法資料檔的共用工具：打包成 os/ime/ 讀得懂的格式。
   檔案 = 8 位元組標記 "YWIME\x01\n\0" ＋ gzip（內容：u32 標頭長度｜標頭 JSON｜各區段，每段對齊 4 位元組）
   標頭 JSON：{ kind, v, …說明…, sections: { 名稱: [型別, 位移, 元素數] } }；型別 u8／u16／u32／str（UTF-8）。
   自己壓縮、副檔名用 .bin：不管放在哪種主機（GitHub Pages 不壓 .bin）、包進 App，下載的大小都一樣。 */
import { gzipSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

export const MAGIC = Buffer.from("YWIME\x01\n\0", "latin1");

export function pack(file, meta, sections) {
  const parts = [], table = {};
  let off = 0;
  for (const [name, data] of Object.entries(sections)) {
    let type, buf, n;
    if (typeof data === "string") { type = "str"; buf = Buffer.from(data, "utf8"); n = buf.length; }
    else if (data instanceof Uint8Array) { type = "u8"; buf = Buffer.from(data.buffer, data.byteOffset, data.byteLength); n = data.length; }
    else if (data instanceof Uint16Array) { type = "u16"; buf = Buffer.from(data.buffer, data.byteOffset, data.byteLength); n = data.length; }
    else if (data instanceof Uint32Array) { type = "u32"; buf = Buffer.from(data.buffer, data.byteOffset, data.byteLength); n = data.length; }
    else throw new Error("不支援的區段型別：" + name);
    table[name] = [type, off, n];
    const padded = Buffer.alloc(Math.ceil(buf.length / 4) * 4); buf.copy(padded);
    parts.push(padded); off += padded.length;
  }
  const head = Buffer.from(JSON.stringify(Object.assign({}, meta, { sections: table })), "utf8");
  const headPad = Buffer.alloc(Math.ceil(head.length / 4) * 4, 0x20); head.copy(headPad);
  const len = Buffer.alloc(4); len.writeUInt32LE(headPad.length);
  const raw = Buffer.concat([len, headPad, ...parts]);
  const gz = gzipSync(raw, { level: 9 });
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, Buffer.concat([MAGIC, gz]));
  return { raw: raw.length, gz: gz.length + MAGIC.length };
}

export const kb = (n) => (n / 1024).toFixed(0) + " KB";
