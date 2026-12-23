# 區塊編輯器：共用約定

筆記、手帳文字、任務說明、會議紀錄、創作設定都用這一套。內容格式見 `DEV.md` 第 3 節（平的陣列、行內 Markdown）。
檔案：`chizu/editor/`。樣式 `editor.css`（由 `index.mjs` 自己載入一次）。前綴 `ed-`。

```js
import { BlockEditor, BlockView, RichText, defineBlock, reviewEdit, reviewText } from '../../editor/index.mjs';
<BlockEditor blocks onChange={(blocks, { merge, label })=>…} readOnly placeholder autoFocus toolbar={'float'|'top'|'none'} noteId apiRef onLink />
   // apiRef.current：focus(id?, 'start'|'end') insert(blocks, afterId) getSelection()→{ ids, text } replace(ids, blocks) scrollTo(id) undo() redo()
<BlockView blocks compact max />            // 唯讀顯示（卡片、預覽、分享）
<RichText value onChange placeholder singleLine />   // 只有一段行內文字
defineBlock({ type, name, group, icon, keywords, text, make()→欄位, View({ block, update, api, readOnly, selected }), toText(block), menu?, turnInto?, from?, variants?, when? })    // 其他模組可以加自己的區塊；完整說明在 registry.mjs 開頭
reviewEdit({ title, before, after })→Promise<blocks|null>     reviewText({ title, before, after })→Promise<string|null>          // 芝芝改內容：差異預覽，逐段接受或拒絕
```
- 打字要像一般編輯器一樣順：輸入法（注音、倉頡、拼音組字中不可以被打斷）、貼上（純文字、HTML、Markdown、圖片、檔案、網址）、跨區塊選取與刪除、Enter／Backspace／Tab 的合併與縮排、方向鍵跨區塊移動、復原。
- `/` 叫出區塊選單、`[[` 連結筆記、`#` 標籤、`@` 人物與日期；行首 `# `、`- `、`1. `、`[] `、`> `、三個反引號、`---` 直接變成對應區塊。
- 每個區塊左邊有拖曳把手（觸控長按），點一下開選單：複製、刪除、轉換、上下移、顏色、鎖定、複製連結、請芝芝改寫…；全部有鍵盤作法。
- 待辦區塊可以變成真的待辦（`taskId`），兩邊同步勾選。
- 1000 個區塊打字不卡（每個字 16ms 內）。

## 寫一個特殊區塊（editor/blocks/）

`editor/index.mjs` 會載入 `editor/blocks/index.mjs`，在那裡 `import` 各個區塊檔，每個檔自己呼叫 `defineBlock`（從 `../registry.mjs` 拿）。

- `View` 是一般的 Preact 元件，放在 `contenteditable=false` 的框裡，裡面可以有自己的輸入框、`RichText`、甚至另一個 `BlockEditor`（分欄）；裡面的按鍵、貼上、選取外層編輯器都不會碰。
- `update(patch, { merge, label })` 改這一塊的欄位；`api` 另外有：
  `noteId readOnly blocks() block(id) update(id, patch, opts) insert(blocks, afterId, { focus }) replace(ids, blocks) remove(ids) selectBlocks(ids) focus(id, 'start'|'end') leave(id, 'up'|'down') scrollTo(id) toggleFold(id) openLink(連結, 事件) outline() stats() undo() redo()`
  `leave(id, 'down')`：在自己的輸入框裡按方向鍵到底、或 ⌘Enter 時呼叫，游標會到下一塊（沒有就新增一段）。
- `selected`：整塊被選取時是 true（外框由編輯器畫，自己不用畫）。
- 要在編輯器外面畫行內文字，用 `<Inline content />`（從 `../inline-view.mjs`），粗體、顏色、連結的樣子和編輯器裡一樣。
