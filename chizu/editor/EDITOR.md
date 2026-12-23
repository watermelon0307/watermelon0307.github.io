# 區塊編輯器：共用約定

筆記、手帳文字、任務說明、會議紀錄、創作設定都用這一套。內容格式見 `DEV.md` 第 3 節（平的陣列、行內 Markdown）。
檔案：`chizu/editor/`。樣式 `editor.css`（由 `index.mjs` 自己載入一次）。前綴 `ed-`。

```js
import { BlockEditor, BlockView, RichText, defineBlock, reviewEdit, reviewText } from '../../editor/index.mjs';
<BlockEditor blocks onChange={(blocks, { merge, label })=>…} readOnly placeholder autoFocus toolbar={'float'|'top'|'none'} noteId apiRef onLink />
   // apiRef.current：focus(id?, 'start'|'end') insert(blocks, afterId) getSelection()→{ ids, text } replace(ids, blocks) scrollTo(id) undo() redo()
<BlockView blocks compact max />            // 唯讀顯示（卡片、預覽、分享）
<RichText value onChange placeholder singleLine />   // 只有一段行內文字
defineBlock({ type, name, group, icon, keywords, make()→block, View({ block, update, api, readOnly }), toText(block), when? })    // 其他模組可以加自己的區塊
reviewEdit({ title, before, after })→Promise<blocks|null>     reviewText({ title, before, after })→Promise<string|null>          // 芝芝改內容：差異預覽，逐段接受或拒絕
```
- 打字要像一般編輯器一樣順：輸入法（注音、倉頡、拼音組字中不可以被打斷）、貼上（純文字、HTML、Markdown、圖片、檔案、網址）、跨區塊選取與刪除、Enter／Backspace／Tab 的合併與縮排、方向鍵跨區塊移動、復原。
- `/` 叫出區塊選單、`[[` 連結筆記、`#` 標籤、`@` 人物與日期；行首 `# `、`- `、`1. `、`[] `、`> `、三個反引號、`---` 直接變成對應區塊。
- 每個區塊左邊有拖曳把手（觸控長按），點一下開選單：複製、刪除、轉換、上下移、顏色、鎖定、複製連結、請芝芝改寫…；全部有鍵盤作法。
- 待辦區塊可以變成真的待辦（`taskId`），兩邊同步勾選。
- 1000 個區塊打字不卡（每個字 16ms 內）。
