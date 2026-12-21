# OC Bridge · Face Studio Pro 外部動作連線

只用電腦、iPhone 或 Android 的瀏覽器進行本機面捕時，直接開啟 [Face Studio Pro](https://watermelon0307.github.io/oc-studio/?v=6.2#face-pro-vrm)。本工具用來連接原生 ARKit、Unity、OSC 或 VMC。一般轉送程式 `oc_bridge.py` 不會存檔、開啟鏡頭或連接生成服務。選用的 `oc_camera.py` 可透過明確指令指定鏡頭或本機影片。

## 可選的桌機 MediaPipe 面捕

當瀏覽器的渲染和辨識需要爭用硬體時，可將臉部、雙手辨識移到原生程序。要追蹤全身，請在瀏覽器選「全身 → 開啟攝影機」。不需要 Tripo API 或雲端帳戶。

1. 解壓工具包，在含有 `oc_camera.py` 的資料夾開啟終端機。建議使用 64 位元 Python 3.12。首次使用先依平台安裝依賴。
2. 選擇下方一組指令。最後一行指定相機編號 0。可換成其他可用編號。若選擇本機影片，請改用 `--video "影片.mp4"`。兩個輸入互斥，沒有指定輸入將不會執行。請只處理獲得授權的影像。
3. 此模式已提供本機橋接。**無須再啟動 oc_bridge.py**。請在同機開啟「面捕 PRO → 連線」，輸入終端機列出的端點和本次連線碼。依下表選擇對應的按鈕。僅在驗證通過後讀取相機或影片，同一時間只接受一個面捕接收端。授權碼只在這次程序有效。
4. 正視畫面並校準。要在相同相機切換使用者或其他外部裝置，可在「校準」另建設定檔。工作室不會再呼叫瀏覽器鏡頭。停止接收或關閉分頁時，來源會釋放鏡頭。使用完畢請按 Ctrl+C 結束程序，使連線碼失效。
5. 這個程序只在 127.0.0.1 接收連線。可加上 `--vmc-out 39540` 以配合工作台的角色輸出。相機可用 `--width 960 --fps 30` 減少耗用。預設向相機請求 1280 像素寬、每秒 60 幀，裝置可能提供不同的規格。影片模式依片源時間播放，追不上時跳過舊幀。免安裝的瀏覽器版仍可直接使用。

| 想捕捉的動作 | 啟動指令的最後一段 | 工作台「連線」裡的按鈕 |
| --- | --- | --- |
| 臉部 | `oc_camera.py --camera 0` | 接收外部面捕 |
| 臉部與雙手 | `oc_camera.py --camera 0 --hands` | 接收桌機臉＋手 |
| 本機影片內的臉和手 | `oc_camera.py --video "演出.mp4" --hands` | 接收桌機臉＋手 |

「接收桌機臉＋手」需有能控制臉部與手腕或指節的模型。若模式不符，這個版本的工具會在開啟影像之前拒絕連線。左右手以角色本身為準，可在工作台調整鏡像。兩個辨識器並行處理同一畫面，等兩者皆完成再送出這一幀。畫面不足以量到手時傳回空陣列，若只找到手也能繼續控制手指。辨識兩手的負載高於單獨面捕。

Windows PowerShell

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-camera.txt
.\.venv\Scripts\python.exe oc_camera.py --camera 0
```

macOS 或 Linux

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements-camera.txt
.venv/bin/python oc_camera.py --camera 0
```

MediaPipe 和 OpenCV 需要相容的原生執行環境。Linux 最小安裝若缺少 libGLESv2.so.2、libGL、音訊或圖形相依庫，請先安裝發行版提供的對應套件。此程序不使用麥克風。系統詢問鏡頭或本機網路權限時，請確認來源。來源不明的 WebSocket 端點不可使用。網站若禁止連至回環位址，可在同機用 localhost 執行工作室。

#### 本機動作資料與計時

程式不傳送相機影像、臉部點位、聲音或檔案路徑。預設 `face` 訊息含頭部角度與位置、表情係數、幾何品質、特徵點數、相對取樣時間與單幀辨識耗時。只有程式明確指定 `--hands`，且同機工作台在 `input` 的 `hello` 指定 `hands: true`，才會附上雙手關節資料。雙方確認後的 `ready` 也有 `hands: true`。每隻手包含 21 組影像平面座標與 21 組三維座標，以及左右標記和該標記的信心分數。這些資料只在回環連線即時送往已驗證的接收端。角色輸出與動作檔只讀取套用到模型後的骨骼與表情，不含原始關節點。

「效能分析」的外部來源頻率代表收到資料的速度。在雙手模式，同一幀的臉和手計為一組。「外部辨識」含轉色與兩個辨識器完成的時間，不含相機曝光、影片解碼、WebSocket、渲染或螢幕延遲。來源端使用相對毫秒時間，錄製採用相鄰畫面的實際間距，降低網頁一次處理多個訊息造成的動作失真。跨程序不估算端到端延遲。

工具包附原版 [Face Landmarker float16 v1](https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task) 與 [Hand Landmarker float16 v1](https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task)。載入前逐一核對 SHA-256。授權說明見 LICENSE.mediapipe。相關文件見 Google MediaPipe [臉部](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker)與[手部](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker)指南。

## 只啟動橋接

需要 Python 3.11 以上版本。解壓縮後在含有 `oc_bridge.py` 的資料夾開啟終端機。原始碼在 `tools/oc-studio`。

macOS 或 Linux

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements-bridge.txt
.venv/bin/python oc_bridge.py --vmc-out 39540
```

Windows PowerShell

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-bridge.txt
.\.venv\Scripts\python.exe oc_bridge.py --vmc-out 39540
```

1. 保持終端機開啟。在同一部電腦的 Face Studio Pro 匯入角色，選「控制台 → 連線」。填入終端機上顯示的端點及本次連線碼。預設端點是 `ws://127.0.0.1:39541`。
2. **將角色送至 VMC 接收器**。設定接收器監聽本機 UDP 39540。勾選「允許送出角色動作」後按「連線並輸出」。現在可開啟本機鏡頭，或播放角色動作。只輸出工作室已套用的骨骼與表情權重。輸出不包含原始影像、音訊、參考圖、模型本體或特徵點。
3. **從其他裝置接收表情**。先啟動下文的 ARKit 傳送端或 OSC 來源，按「接收外部面捕」。網頁不會另開相機。接收與輸出可獨立開關。
4. 使用完畢請停止面捕、取消輸出並按 Ctrl+C 結束橋接。每次啟動重新產生連線碼。同一次執行的傳送和接收端共用這組碼。請勿貼到聊天室、網址、截圖、錄影或版本庫。

網頁預設允許本站及 localhost 來源。瀏覽器若要求本機網路權限，請先確認程式與網址是自己的。若 HTTPS 網站的本機 WebSocket 被瀏覽器封鎖，可在同機用 localhost 啟動工作室，或使用受信任的 WSS。自架站可設定 `--origin https://studio.example.org`，只填受信任的來源。原生客戶端通常不帶 Origin，也必須通過連線碼驗證。不要把橋接埠轉發到公網。

## iPhone ARKit

這是可自行編譯的 SwiftUI 傳送端原始碼。需要支援 ARFaceTrackingConfiguration 的 iPhone、iOS 16 或以上、Mac、Xcode 和有效的開發簽章。使用手機瀏覽器時採用本機 MediaPipe，無法直接存取原生 ARKit 表情。

1. 讓電腦和手機連上同一個受信任的區域網路。準備手機和電腦皆信任的 TLS 憑證，憑證的主機名稱或 IP 位址必須與網址一致。私鑰只留在橋接主機。在以下指令換成主機實際的內網 IPv4 位址與憑證路徑。
   ```sh
   .venv/bin/python oc_bridge.py --host 192.168.1.20 --cert fullchain.pem --key privkey.pem
   ```
   若憑證簽給主機名稱，請在手機和瀏覽器使用該名稱的 WSS 網址。非本機僅限私人 IPv4 網段且要求 TLS。無論 WebSocket 綁定哪個網址，OSC 仍只在橋接主機的回環介面收發。
2. 進入 `integrations` 目錄，用 [XcodeGen](https://github.com/yonaskolb/XcodeGen) 執行 `xcodegen generate` 後開啟 `OCFace.xcodeproj`。在 Signing & Capabilities 選擇自己的 Team 並改為可用的 Bundle Identifier。也可在 Xcode 建立 iPhone SwiftUI 應用程式，加入 `FaceSource.swift`，以 `FaceSourceView()` 為入口並依 `project.yml` 設定相機、本機網路用途說明及直向顯示。只保留一個 @main。
3. 在實機 Build and Run。輸入 WSS 網址和連線碼，確認裝置後按「連線並開啟前置相機」。握持直向並保持自然表情，第一幀有效臉部位置為位移原點。傳送端在本機取得 ARFaceAnchor，送出係數、相對位置和角度。追蹤中斷或進入背景會停止相機。
4. 在電腦工作台的「連線」使用相同的 WSS 端點和本次連線碼，按「接收外部面捕」。進入「校準」取得個人基準。舌頭要有裝置輸入 `tongueOut` 及模型目標才有反應。瀏覽器端的鏡像開關會變換左右。先關掉鏡像做單側動作，再依直播需要調整。
5. 原生專案需要實機測試權限、角度、方向、簽章、TLS 和效能。網頁端偵測不依賴此專案。

## Unity 接收

將 `integrations/OCAvatarReceiver.cs` 放到 Unity 2022.3 或更新的桌面專案。把元件加到同款角色的根物件，讓角色以綁定姿勢初始化。指定 Humanoid Animator，在執行期間透過自己的本機介面呼叫 `Connect(code)`，並在工作室開啟「角色輸出」。用 `Disconnect()` 中止。連線碼不能寫入場景或程式碼。Unity WebGL 不支援這個 .NET WebSocket 客戶端。

元件在 LateUpdate 套用每幀相對於初始姿勢的本地旋轉和位移，將 Three.js 右手座標轉換為 Unity 座標，並用 BlendShape 名稱比對 0 至 100 的權重。可用 `aliases` 將 VRM 表情名稱映到特定形態鍵，`strength` 調整整體強度，`positionScale` 修正模型尺寸。若另一個動畫、IK、VRM 元件也會寫入同一關節，需調整執行順序。接收範例不會自動重綁任意骨架或重建 VRM 的材質表情，請在目標 Unity 專案核對綁定姿勢和軸向。中斷或超過 0.55 秒沒有資料會還原初始狀態。

## OSC 和 VMC

可同時開啟各通道，也可省略不用的旗標。避免用相同埠號把輸出接回輸入。OSC 為本機 UDP，無連線碼，請只在可信任的電腦使用。

```sh
.venv/bin/python oc_bridge.py --osc-in 39539 --vmc-out 39540 --osc-out 39542
```

| 方向 | 路徑 | 參數 |
| --- | --- | --- |
| 輸入 | `/oc/face/<名稱>` 或 `/avatar/parameters/<名稱>` | 一個浮點權重，例如 `eyeBlinkLeft` |
| 輸入 | `/oc/angles` | 俯仰、偏航、側傾，單位為度 |
| 輸入 | `/oc/position` | 右手座標 X、Y、Z，單位為公分 |
| 輸入 | `/oc/tracked` | 送整數 0 表示失去追蹤 |
| 輸出 | `/oc/bone` | 名稱、局部 XYZ、四元數 XYZW |
| 輸出 | `/oc/expression` | 名稱、0 至 1 的權重 |
| 輸出 | `/oc/apply` | 本幀結束 |

VMC 輸入支援 `/VMC/Ext/Blend/Val`、`/VMC/Ext/Blend/Apply` 和 `/VMC/Ext/Bone/Pos` 的 Head。輸入使用 Unity 座標，頭部位置以公尺為單位。只接收頭部與表情資料。建議來源每幀傳送完整表情，放鬆時也傳零值。OSC 每批最多等候 12 毫秒。VMC 輸出包含 OK、T、Bone/Pos、Blend/Val 及 Blend/Apply。每個 UDP bundle 上限 1200 位元組，可跨多包傳送一幀。不同軟體支援的 VMC 子集和表情名稱可能不同。

## WebSocket v1

連線後六秒內傳送一個 UTF-8 JSON 物件。程式回傳 `{"type":"ready","version":1}` 後才交換資料。請把範例中的 TOKEN 換成當次的連線碼。

```json
{"type":"hello","version":1,"role":"source","token":"TOKEN"}
```

| role | 用途 |
| --- | --- |
| source | 手機或其他裝置傳送追蹤資料，每次限一個來源 |
| input | 瀏覽器接收追蹤資料 |
| output | 瀏覽器傳送套用後的角色姿勢，每次限一個輸出來源 |
| viewer | Unity 或其他用戶端接收角色姿勢 |

輸入範例中的角度依序為 X、Y、Z，旋轉順序 ZYX，位置使用相機座標公分，quality 為 0 至 1。支援 `face`、`arkit`、`osc` 和 `vmc`。係數接受 MediaPipe / ARKit lowerCamelCase。也接受 `blendShapes` 欄位和少量通用 VRM 表情別名。遮擋時請傳送 `{"type":"face","tracked":false}`。

```json
{"type":"arkit","angles":[0,0,0],"position":[0,0,0],"scores":{"eyeBlinkLeft":0,"mouthSmileRight":0},"quality":1}
```

輸出範例使用角色局部座標及 XYZW 四元數。delta 和 offset 是相對於綁定姿勢的變換。橋接程式的 time 是單調時鐘毫秒值，勿用它和其他裝置的絕對時間比較。中止時傳送 `{"type":"stopped","version":1}`。

```json
{"type":"avatar","version":1,"time":0,"bones":[{"name":"head","position":[0,0,0],"rotation":[0,0,0,1],"delta":[0,0,0,1],"offset":[0,0,0]}],"expressions":[{"name":"blinkLeft","weight":0}]}
```

工作室限制輸出頻率與佇列長度，避免積壓。每幀最多 300 個骨骼和 440 個表情，以工作室輸出選取的子集為準。WebSocket 橋接限制單訊息 256 KiB。瀏覽器會略過超大的訊息。連線結束後若角色仍然靜止，請檢查接收軟體、模型綁定、連線碼和防火牆。

## 測試

在橋接目錄執行 `.venv/bin/python -m unittest -v test_bridge`。完整專案另有 `python browser_check.py --bridge`，涵蓋接收、輸出、十步校準、取消採樣、重連和錄製動作。測試使用固定協定資料，不會開啟實體鏡頭。測試結果無法證明原生 iPhone、Unity 或第三方直播軟體的相容性。
