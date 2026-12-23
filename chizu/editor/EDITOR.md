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

## 檔案
`index` 對外；`editor` 一個編輯器（`Editor` 是控制中心，`BlockEditor` 是畫面）；`surface` 打字引擎（一個 contenteditable，鍵盤、輸入法、貼上、復原）；`model`、`inline` 純函式（區塊與行內文字的運算，Node 可測）；`dom` 內容 ↔ 節點；`rows` 每種文字區塊；`blocks/*` 其他區塊，用到才載入；`layer` 斜線選單與連結；`bar` 工具列；`handle` 把手與拖放；`blockmenu` 區塊選單；`ai` 請芝芝改寫；`review` 差異預覽；`paste` 剪貼簿與檔案；`rich` 單行輸入；`highlight`、`diagram`、`mesh` 上色、流程圖、3D 檔。
其他匯出：`Inline`（行內文字）、`TYPES`、`applyDiff`、`filesToBlocks`、`readClipboard`、`rewrite(ed, ids, { title, how })`、`stream({ title, prompt, system })→文字|null`（邊寫邊看、可以停）、`tidyText`（只改標點）、`highlight(code, lang)`、`findByTitle`、`suggestLinks`。

改這裡的時候：`node --test tools/chizu-test/editor-model.test.mjs tools/chizu-test/editor.test.mjs`。
- 打字中不重畫正在打的那一段：`Text` 只在內容和畫面不一樣時才動節點。要從外面改那一段的內容，用 `ed.update` 或 `ed.edit`，不要直接改 DOM。
- 剪貼簿、拖放的資料要在事件裡同步讀完，`await` 之後就空了。
- 新區塊如果一加進來就要打開輸入框，用 `justAdded(b.id)`（`ctx.mjs`）；需要自己處理鍵盤的輸入框加 `data-ed`。
