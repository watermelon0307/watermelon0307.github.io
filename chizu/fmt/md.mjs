// Markdown ⇄ 區塊的入口。讀在 md-read.mjs、寫在 md-write.mjs。
//
//   mdToBlocks(md, opts) → { frontmatter, title, blocks, warnings, frontmatterText }
//     opts.vault.resolve(名稱, { embed }) → { kind:'note', id } 或 { kind:'file', blobId | url }：把 ![[嵌入]] 接到真的物件
//     opts.keepTitle：第一個大標題留在內文，不拿去當標題
//     opts.title：標題另外給了。第一個大標題和它一樣才拿掉，不一樣就留在內文
//     opts.tex：把 \( … \)、\[ … \] 也當數學（AI 的回答常這樣寫；一般的 Markdown 檔不要開，那是括號的跳脫寫法）
//   blocksToMd(note, opts) → string
//     note：{ title, blocks, frontmatter? }、筆記物件，或區塊陣列
//     opts.flavor：'chizu'（預設，完整保留）｜'obsidian'（顏色、底線寫成 HTML，別的軟體也看得到）｜'plain'（貼給別人看：沒有註解、代號、屬性區）
//     opts.asset(blobId, 區塊) → 附件的路徑；opts.nameOf(id) → 筆記名稱；opts.frontmatter／title：false 就不寫
export { mdToBlocks, splitFrontmatter, splitRow, PAGE_WIDTH } from './md-read.mjs';
export { blocksToMd, noteFrontmatter, frontmatterText } from './md-write.mjs';
