# warmth-food 工具（外賣 AI 助手）

程式在 `os/eats-ai.js` 的 `TOOLS`。App 裡的「AI 選餐助手」用的就是這一組函式；照 MCP 工具的樣子整理（名字、說明、參數 JSON Schema），
在外賣頁面上可以這樣用：

```js
WarmthEatsTools.list();                       // [{ name, description, inputSchema }, …]
WarmthEatsTools.call('recommend_meal', { budget: 150, avoid: ['milk'] });
```

目前只在外賣頁面（`os/Eats.html`）裡面能用，還沒有接成獨立的 MCP 伺服器，也沒有開放給外部呼叫。

## 回傳格式

- 成功：`{ ok: true, data }`
- 不做或做不到：`{ ok: false, reason, message }`。`reason` 是下面其中一個：

| reason | 意思 |
|---|---|
| `needs_user_confirmation` | 這件事要使用者自己在畫面上按（付款、取消訂單）。AI 不會替使用者做 |
| `not_connected` | 帶了 `real: true`：餘溫還沒有任何現實外賣平台的下單授權 |
| `not_found` / `empty_cart` / `other_restaurant` / `not_eaten` / `rejected` | 找不到東西、購物車是空的、購物車是別家的、還沒吃過、沒存成功 |
| `unknown_tool` / `error` | 沒有這個工具、程式出錯 |

## 規則

1. **付款一定由使用者確認。** `confirm_order` 一律回 `needs_user_confirmation`，不扣款；要付款只能由使用者在結帳頁自己按「付款」。
2. **取消也由使用者確認。** `cancel_order` 只回傳取消條件，真正取消要在訂單頁由使用者按。
3. **不碰現實平台。** 任何工具帶 `real: true` 都回 `not_connected`。現實外賣只在「我的 → 現實外賣」列出各地區官方網站，
   使用者自己去那邊點餐付款；網址不帶任何參數，不分享地址或其他資料。商家 API 不等於替消費者下單的 API，之後要正式合作才會接。
4. **虹幣不能買現實商品。** 虹幣只用在新霓市的虛擬外賣。
5. **偏好只用使用者自己給的。** `recommend_meal` 的口味、不吃的東西、預算，來自參數或使用者在助手裡自己設定的飲食偏好（`warmth.eats.diet`）。
6. 過敏原是依菜名與描述推算的提示，**不是**醫療或成分保證；畫面上有註明是推算的。

## 工具一覽

| 工具 | 做什麼 | 參數 | 會改資料嗎 |
|---|---|---|---|
| `search_restaurants` | 搜尋新霓市的虛擬餐廳 | `q`、`category`、`real` | 否 |
| `get_menu` | 一家餐廳的完整菜單 | `restaurant_id`（必填） | 否 |
| `get_food_details` | 料理描述、客製選項、過敏原提示、價格、是否供應 | `item_id`（必填） | 否 |
| `recommend_meal` | 依口味、預算、不吃的東西推薦（同一家最多 2 道） | `like[]`、`avoid[]`（milk/egg/gluten/soy/nut/seafood/sesame）、`words[]`、`budget`、`category`、`n` | 否 |
| `compare_prices` | 比較總價，由便宜到貴 | `item_ids[]`、`qty` | 否 |
| `add_to_cart` | 放進虛擬購物車（不付款） | `item_id`（必填）、`qty`、`note`、`replace_restaurant` | 購物車 |
| `update_cart` | 改某一行數量（0＝拿掉） | `line_id`、`qty`（必填） | 購物車 |
| `get_delivery_quote` | 虛擬配送的預計時間與運費 | `real` | 否 |
| `prepare_order` | 整理成待確認訂單，回 `awaiting_user_confirmation` 與 `next: open_checkout` | `real` | 否 |
| `confirm_order` | 一律回 `needs_user_confirmation` | `real` | 否 |
| `track_order` | 虛擬訂單狀態與預計送達 | `order_id`（不給就看進行中的第一張） | 否 |
| `cancel_order` | 回傳取消條件，要使用者確認 | `order_id`（必填） | 否 |
| `virtual_delivery` | 新霓市的行政區、外送員、配送方式 | 無 | 否 |
| `save_food_diary` | 替吃過的料理評分、寫短評 | `item_id`（必填）、`stars`、`note` | 美食日記 |

價格單位都是虹幣（`currency: 'rainbow_coin'`），回傳的餐點都帶 `virtual: true`。
