# WARMTH Remote：TA 真的操作這台裝置（第一階段）

「TA 與手機」頁（設定 › TA 與手機，`os/PhoneAgent.html`）的第一個分頁。第二個分頁「餘溫裡的手機」是原本的虛擬手機（鎖機、門禁），兩邊分開。

> 2026-12-04 的狀態：網頁做法在無頭 Chromium 跑過（單元測試＋真的走一次小卡流程）。**iPhone／iPad 的 Safari、iOS App 版、Android App 版都還沒在真機上跑過**；
> Swift 這台機器編不了（沒有 swiftc），Java 只確認語法與純邏輯的單元測試（沒有 Android SDK）。第一次編得過與否看 GitHub Actions。

## 三塊東西

| 檔案 | 做什麼 |
|---|---|
| `yw-phone-tools.js`（`window.YWPhoneTools`） | 工具登記表、每個工具「這台現在能不能用」的現場偵測、權限閘門、自動停下來的規則、一步一步的執行迴圈、操作紀錄、停止所有操作 |
| `os/phone-agent.js` | 認得 `[[手機 手電筒=開]]` 這類標記、跳確認小卡、每位角色的「真機」授權、把可用工具寫進給模型的提示 |
| `os/remote-page.js` | 面板：這台裝置是什麼、快速控制、現在在做的事、工具清單、用捷徑做、操作紀錄 |
| 原生 | `WarmthDevice` 外掛多了 `controlStatus()`／`controlRun({tool, params})`：Android 在 `device/PhoneControl.java`，iOS 在 `WarmthDevicePlugin.swift` 最後一段 |

## 一步一步的迴圈

1. 角色在回覆最後加一個標記（一則最多一個）。只有被授權「真機」的角色，提示裡才會列出**這台現在真的能用**的工具。
2. 閘門依序檢查：有沒有按過停止 → 這位角色有沒有授權 → 這個工具有沒有關 → 參數對不對 → App 在不在白名單 → 這台做不做得到 → 要不要自動停下來。
3. 預設每次都跳小卡問她（敏感的、要她點一下才能做的，不能改成直接做）。
4. 真的去做，拿真的結果。`verified:false` 代表「已經交給系統或別的 App，之後看不到」。
5. 結果經聊天後端的 `phone_result` 動作交回角色（`index.html` 裡的 `ZSA`；只當成導演提示，不存成訊息、不當成她說的話）。她正在分享畫面時，連同當下畫面上的字（已遮卡號、驗證碼）。
6. 角色再決定下一步或告訴她結果。上限 8 步、5 分鐘；同一個動作失敗兩次就停。

**自動停下來交給她**：付款、驗證碼／人機驗證、密碼與私密資料、系統安全設定、年齡確認（網址、草稿內容、畫面上的字、排除名單裡的 App）。不繞過任何驗證、登入、年齡門檻。

**停止所有操作**：立刻中止；還在問她的小卡收掉；已經送出的動作收不回來，但結果不會交給角色；之後角色的動作一律擋下，直到她按「恢復」。

沒有改 `supabase/functions/llm`。

## 每個工具在哪裡做得到

| 工具 | iPhone／iPad Safari（不用安裝） | iOS App 版 | Android App 版 | Android／電腦瀏覽器 |
|---|---|---|---|---|
| device.getInfo | 可以（系統、瀏覽器、螢幕；看不到型號） | 可以（含型號） | 可以 | 可以 |
| device.getBattery | 做不到（Safari 沒有） | 可以 | 可以 | Chrome 可以 |
| app.open | 她點一下，系統問要不要打開 | 她點一下 | 直接打開 | Android Chrome 她點一下 |
| app.openPage | 新分頁（只開 https） | 可以 | 可以 | 可以 |
| screen.analyze／translate／explain | 她選一張截圖 → 預覽 → 傳送 | 螢幕廣播或截圖 | MediaProjection | 電腦可以分享視窗 |
| media.play／pause／next／previous | 只有餘溫自己的播放器 | 只有餘溫自己的播放器 | 系統媒體按鍵（別的 App 也收得到） | 餘溫自己的播放器 |
| media.setVolume | 做不到 → 用捷徑做 | 做不到 → 用捷徑做 | 系統媒體音量 | 餘溫播放器自己的音量 |
| system.vibrate | 做不到 | iPhone 可以（iPad 沒有馬達） | 可以 | Android Chrome 可以 |
| system.openSettings | 做不到 | 只有餘溫自己那一頁 | 清單裡的設定頁 | 做不到 |
| system.flashlight | 做不到 → 用捷徑做 | 可以 | 可以 | Android Chrome 看機型 |
| alarm.create | 餘溫自己的鬧鐘（餘溫開著才響）；系統鬧鐘 → 用捷徑做 | 通知提醒（不是「時鐘」的鬧鐘）；系統鬧鐘 → 用捷徑做 | 交給「時鐘」App | 餘溫自己的鬧鐘 |
| timer.start | 同上 | 同上 | 交給「時鐘」App | 餘溫自己的計時 |
| calendar.create | 行事曆檔（.ics），她按加入 | EventKit 直接寫入（第一次系統會問） | 行事曆的新增畫面，她按儲存 | .ics 下載 |
| notification.create | 要先加入主畫面並允許通知 | 可以 | 可以 | 允許通知後可以 |
| navigation.open | Apple 地圖連結 | Apple 地圖 | 地圖 App | Google 地圖連結 |
| camera.open／photo.select／file.select | 系統相機／選擇視窗 | 同左 | 同左 | 電腦沒有相機那一項 |
| message.draft | 分享選單／簡訊／郵件的草稿，她自己按送出 | 同左 | 同左 | 同左 |
| task.stop | 可以 | 可以 | 可以 | 可以 |

## iPhone「用捷徑做」

iPhone 不讓 App 或網頁設「時鐘」的鬧鐘、開系統計時器、改音量；Safari 也開不了手電筒。面板的「用『捷徑』做」列出四個捷徑的建立步驟
（餘溫鬧鐘、餘溫計時、餘溫音量、餘溫手電筒）。她建好、把「我建好了」打開之後，餘溫用官方的 `shortcuts://run-shortcut?name=…&input=text&text=…` 叫它。
**捷徑做完沒有，餘溫看不到**，結果一律寫「看不到」。步驟裡的動作名稱沒有在真機上對過，不同 iOS 版本可能不一樣。

iOS App 版另外在「捷徑」裡多了四個餘溫的動作（`WarmthIntents.swift`）：播放或暫停餘溫的音樂、用餘溫開關手電筒、幾分鐘後提醒我、用餘溫加一個行事曆活動。

## 怎麼試

- **iPhone Safari**：打開餘溫 → 設定 → TA 與手機。先看「不用安裝，現在就能用」那幾項；在「誰可以操作這台裝置」打開一位角色，請 TA「幫我導航到某某」「幫我加一個行事曆」。
- **iOS App 版**：照 [ios.md](ios.md) 用自己的 Apple ID 重簽安裝。面板會顯示「餘溫 App 版」，手電筒、震動、電量、行事曆變成可用。
- **Android App 版**：照 [android.md](android.md) 裝 APK。

## 測試

`node tools/device-test/run.js tools`（登記表、閘門、停下來的規則、迴圈；假的執行器只在測試檔裡）。
Android 純邏輯：`app/src/test/.../core/ControlArgsTest.java`。
