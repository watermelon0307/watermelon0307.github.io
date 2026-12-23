// Word 檔的入口：讀在 docx-read.mjs、寫在 docx-write.mjs。
export { docxToBlocks, DocxError } from './docx-read.mjs';
export { blocksToDocx, docxAssets, docxImageOk } from './docx-write.mjs';
