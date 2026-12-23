// Excel 檔（.xlsx）的讀寫。
//
//   const data = fromXLSX(new Uint8Array(await file.arrayBuffer()));   // { sheets, names, warnings }
//   const book = new Book(data);
//   const bytes = toXLSX(book);                                        // Uint8Array，可以直接存成檔案
export { fromXLSX, ImportError } from './xlsx-read.mjs';
export { toXLSX } from './xlsx-write.mjs';
