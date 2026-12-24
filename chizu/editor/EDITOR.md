# 區塊編輯器：共用約定

筆記、手帳文字、任務說明、會議紀錄、創作設定都用這一套。內容格式見 `DEV.md` 第 3 節（平的陣列、行內 Markdown）。
檔案：`chizu/editor/`。樣式 `editor.css`（由 `index.mjs` 自己載入一次）。前綴 `ed-`。

```js
import { BlockEditor, BlockView, RichText, defineBlock, reviewEdit, reviewText } from '../../editor/index.mjs';
<BlockEditor blocks onChange={(blocks, { merge, label })=>…} readOnly checkable placeholder autoFocus toolbar={'float'|'top'|'none'} noteId apiRef onLink onLeave label tail />
   // 存檔照抄 info：store.update(id, { blocks }, info)，連續打字才會併成同一步復原。不同的筆記給不同的 key
   // checkable：唯讀時能不能勾選（預設可以，一樣走 onChange）　onLeave('up'|'down')：在最前面按 ↑、Backspace，或最後面按 ↓（回 true 表示你接手了，例如把游標放回標題）
   // onLink({ type:'wiki'|'blockref'|'mention'|'tag'|'link', target?, href?, tag?, object? }, 事件)：回 true 表示你處理了，不然照平常打開
   // tail：最後一塊下面可以點的空白高度（預設 72，toolbar='none' 是 0）　label：給螢幕閱讀器的名稱
   // apiRef.current：focus(id?, 'start'|'end') blur() insert(blocks, afterId, { focus }) getSelection()→{ ids, text } replace(ids, blocks) remove(ids) scrollTo(id)
   //   undo() redo() find(文字?) ask('rewrite'|'proof'|'summary'|'next'|'tasks'…) outline() stats() viewItems()→放進頁面「更多」的選單項目（尋找、打字機模式、專注模式）
   //   insert 的 afterId：不給＝游標那一塊後面，null＝最前面。網址帶 ?b=區塊id 時，頁面自己呼叫 scrollTo(id)
   //   ask('free', '要求')：請芝芝照這句話改選起來的那幾塊（先 selectBlocks([id])），回 Promise，使用者接受才是 true
   // 下面四個讓頁面在段落旁邊加自己的東西（筆記的批註就是這樣接的，見 notes/page/remarks.mjs）；分欄裡面的編輯器會跟著用外面這一份：
   //   marks：Map(區塊id → 數字)，那一塊右邊出現小記號　onMark(區塊id, 元素, api)：點了記號
   //   onNote({ id, quote, at, api })：給了就有「批註」（選字的工具列、手機的格式列、區塊選單）；要回傳打開的那一層 popover(at, …)
   //   blockItems(ids, api)→選單項目：接在區塊選單的「鎖定」後面
<BlockView blocks compact max />            // 唯讀顯示（卡片、預覽、分享）
<RichText value onChange={(value, info)=>…} placeholder singleLine readOnly onEnter onEscape onLeave />   // 只有一段行內文字
<Inline content />                          // 唯讀顯示一段行內 Markdown；整張卡片可以點時加 plain，裡面的連結就不搶
outlineOf(blocks)→大綱　statsOf(blocks)→{ words, chars, blocks, tasks, done, minutes }
defineBlock({ type, name, group, icon, keywords, text, make()→欄位, View({ block, update, api, readOnly, selected }), toText(block), menu?, turnInto?, from?, variants?, when?, still? })    // 其他模組可以加自己的區塊；完整說明在 registry.mjs 開頭
// still(block, 整則的區塊) → 一般區塊的陣列：連到別的東西的「活的」區塊（試算表、簡報、小應用）離開芝芝時要變成什麼；沒寫的，匯出就是空白。匯出、分享、列印、快照都先過 editor/still.mjs 的 stillBlocks(blocks)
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
- 新增之後游標會進到裡面第一個輸入框；想指定哪一個就加 `data-enter`。自己有長按、拖曳手勢的元素加 `data-live`，手指長按才不會變成搬移。
- `selected`：整塊被選取時是 true（外框由編輯器畫，自己不用畫）。
- 要在編輯器外面畫行內文字，用 `<Inline content />`（從 `../inline-view.mjs`），粗體、顏色、連結的樣子和編輯器裡一樣。

### 區塊共用的零件（editor/blocks/kit.mjs）
- `Box`：每一塊的外框，工具列放在 `tools`，滑過或選到才出現；焦點在按鈕、畫布上時也接得到復原和 Esc。
- `Tool`、`More`：工具列上的一顆、更多選單。`Fill`：空的時候那一條，選檔、拍照、貼網址、拖進來都在裡面。`Caption` 說明、`Grow` 自己長高的輸入框、`HeightGrip` 拖著調高。
- `useHeavy(名稱, load, near)` 配 `useNear(ref)`：重的程式捲到附近才載入。載入中用 `Wait`，錯誤用 `Trouble`，沒網路用 `Offline`。
- 樣式都在 `editor/blocks.css`，前綴 `eb-`。特殊區塊自己接的鍵盤、貼上不會傳到外層編輯器，要離開就叫 `leaveKeys` 或 `api.leave`。

## 在編輯器外面顯示（editor/view.mjs）
`<${BlockView} blocks noteId onLink />` 是完整的樣子，特殊區塊用同一個 `View`（`readOnly`），捲到附近才載入。
`<${BlockView} blocks compact max={160} />` 給卡片和清單用：圖表、公式、3D 換成很輕的縮影（`view-mini.mjs`），不載入重的程式。`max` 是最高幾像素，超過就淡掉；40 以下當成最多幾塊。

## 改內容之前先給人看（editor/review.mjs）
`await reviewEdit({ title, before, after, ok })` 給區塊陣列，`await reviewText({ title, before, after })` 給純文字。每段可以選「用這個」或「保留原本」，回傳合好的結果；按「不改了」回 `null`，內容一樣也回 `null`。它不會自己存，拿到結果再寫回去。`title` 寫成「改寫：這一段」會拆成標題與小字。

## 鍵盤
⌘ 在 Windows 是 Ctrl。`⌘B I U` 粗斜底、`⌘E` 程式碼、`⌘⇧X` 刪除線、`⌘⇧H` 螢光、`⌘K` 連結（有選字時；沒選字是全站搜尋）、`⌘⌥0–6` 內文與標題、`⌘⇧7 8 9` 編號、項目、核取、`⌘Enter` 勾選或收合、`⌘/` 區塊選單、`⌘D` 複製一份、`⌘⇧↑↓` 搬移、`⌘F` 尋找、`⌘A` 先選一塊再選全部、`⌘⇧V` 叫出剪貼簿面板（按 Shift+Enter 只貼文字；剪貼簿關掉或把它的快捷鍵拿掉時，這組鍵直接只貼文字）、`Esc` 選取整塊（再按一次離開編輯器）。

## 檔案
`surface.mjs` 編輯面（內容、選取、重畫）；`model.mjs` 區塊陣列的編輯動作與 `inline.mjs` 行內文字（都不碰畫面，可以在 Node 測）；`dom.mjs` 內容↔DOM；`history.mjs` 復原；`input` 打字與輸入法、`keys` 鍵盤、`pointer` 滑鼠、`clipboard` 剪貼簿、`handle`＋`drag` 把手與搬移、`popups` 打字叫出的小選單、`panels` 區塊選單與面板、`toolbar` 工具列、`find` 尋找、`ask` 請芝芝、`tasks` 轉成待辦與名稱同步、`open`＋`links` 連結。
測試：`node --test tools/chizu-test/editor-core*.test.mjs`；`tools/chizu-test/editor-lab.mjs` 可以在任何測試裡放一個編輯器。

手機：長按一塊會提起來（移動就搬、放開出選單），接著點別塊就一起選，按「完成」離開；鍵盤上方那一條在選了字、選了整塊時會換成對應的按鈕。
放在面板（`sheet`）裡時，Esc 與 Tab 先給編輯器用（根節點的 `data-own-keys`，由 `core/ui/overlay.mjs` 認得），離開編輯器後再按 Esc 才關面板。

輸入法組字時不要動 DOM：所有改動都走 `surface.apply` 或 `setRuns`，它們知道什麼時候可以畫。
