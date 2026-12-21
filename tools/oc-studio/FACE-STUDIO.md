# Face Studio Pro 使用與綁定手冊

## 三種起點

| 想做的事 | 從這裡開始 |
| --- | --- |
| 匯入自己的 VRM | [角色編輯](https://watermelon0307.github.io/oc-studio/?v=6.2.1#vrm) → 改用單檔選取 → 面捕 PRO |
| 試臉部、眼睛、眉毛、下顎和嘴型 | [直接開啟星芋 VRM](https://watermelon0307.github.io/oc-studio/?v=6.2.1#face-pro-vrm) → 開啟攝影機 → 個人校準 |
| 試全身和手指並下載含動作的 GLB | [星芋巡演版](https://watermelon0307.github.io/oc-studio/?v=6.2.1#precision-demo) → 全身 → 開啟攝影機 → 錄動作 → 完成 |

進入《餘溫》後，也可以從「聊天室 → 角色資料卡 → 形象」右上角的「OC 3D」開啟工作室。已儲存的角色可點「我的 VRM」模型名稱下方的「面捕 PRO」直接載入，無須重新選檔。這個連結只適用於同一個瀏覽器和目前身分。從網址進入只會載入工作室或範例。請在自己的裝置上決定是否開啟相機。

在主畫面啟動的獨立網頁及包含新版工作室的《餘溫》App，工作室會在「形象」頁內開啟。左上角「返回形象」可回到原角色。切到其他畫面會暫停渲染及關閉攝影機，回來後需手動重新開啟。錄製時請先按「完成」並儲存版本或下載 VRMA。離開工作室前，請先儲存想保留的編輯。

原生 App 使用系統選單儲存模型、VRMA 和照片。在 iPhone 上可選「儲存到檔案」，Android 的可用目的地視裝置和已安裝的檔案管理工具而定。下載會在 App 的快取目錄建立暫存副本。取消儲存時會要求刪除副本。完成後預留五分鐘讓系統讀檔，再要求刪除。若提前強制關閉 App，仍可能留有快取。請勿在系統選單中選擇不信任的收件人或服務。

## VRM 在手機選檔時是灰色

1. 先把原作者匯出的 .vrm 存到「檔案」App 的「我的 iPhone」或「我的 iPad」。使用雲碟時請等下載完成。
2. 用 Safari 或 Chrome 開啟上方「角色編輯」。點「改用單檔選取」挑選模型。手機上按頂部「PRO」就可以開啟面捕。創作頁的圖片欄位只會顯示圖片。
3. 檔案選擇器不設副檔名或 MIME 白名單。選取後在本機讀取檔頭並檢查格式。選檔錯誤或內容不完整，可以重新選取同名檔。更名為 .vrm 不會建立 VRM 骨架或表情。
4. 若檔案仍顯示灰色，請在「檔案」長按已下載的模型，選「壓縮」。回工作室或「我的 VRM」選產生的 ZIP。只解開其中一個 .vrm，無需改檔名。壓縮檔和解開後的 VRM 各上限 300 MiB，最多 512 個項目。支援沒有加密、只含一個 VRM 的一般 ZIP。多個 VRM、加密或其他壓縮格式請先自行解壓。
5. 檔案過大或系統記憶體不足可能會導致載入失敗。請保留原檔，在建模工具另存較小貼圖的版本。規格不完整的模型可能需要由原作者重新匯出。

## 模型支援表

| 檔案 | 讀取與綁定 | 可攜輸出 |
| --- | --- | --- |
| VRM 0.x | three-vrm 轉換舊版 BlendShape 與人形架構，修正朝向，保留原檔 | 原始 VRM、當前姿勢的 OBJ、新增動作的 VRMA |
| VRM 1.0 | Expression Manager、人形骨骼、附帶的 Spring Bone 與節點約束 | 同上 |
| GLB / glTF 2.0 | 讀取 Morph Target、骨骼與動畫，可將另外選取的 .bin 和圖片在本機封裝 | GLB、內嵌 GLTF、姿勢 OBJ |
| FBX | Three.js FBXLoader 在本機讀取，再轉成工作室 GLB。可使用成功轉出的形態鍵和關節 | 轉換後 GLB、GLTF 或 OBJ。原始檔請自行保留 |
| VRMA 1.0 | 先載入 VRM，選「動作 → 匯入 VRMA」。使用第一段動畫，支援線性或逐格來源，最長 180 秒、檔案 32 MiB 內 | 時間軸中的工作室動作可再下載為 VRMA |

本機模型與配套資源每組上限 300 MiB、512 個檔案。請使用一個模型和唯一檔名的貼圖及 .bin。模型不會自行讀取磁碟路徑或下載外部資源。複雜 FBX 材質、第三方外掛、特殊壓縮貼圖、骨架約束及缺失的外部資源不一定能保留。伺服器生成的 GLB 和「我的 VRM」另有儲存限制。請先確認使用權。

### 骨骼與表情

在「模型」檢查關節、形態數、已綁定及未綁定名稱。相容性依模型實際資料和目前設定產生。共用標示表示單一表情控制兩側。只有單個 `blink` 的模型無法獨立眨眼。沒有任何形態鍵、表情或可用骨骼的模型只能預覽。模型不會自動新增肌肉、權重、髮束、可換裝網格或布料碰撞體。

* 建議以 VRM 1.0 規範的人形 T 姿勢為基準。GLB 和 FBX 請正面朝 +Z、上方為 +Y，正確綁定蒙皮，骨骼名稱可使用 VRM 或常見 Mixamo 命名。名稱重複或非標準關節請手動指定。
* 臉部骨骼支援 head、neck、leftEye、rightEye、jaw、chest、leftShoulder、rightShoulder。支援日中英常用別名。可在「映射」手動校正或關閉。校準無法修復反向的骨骼局部軸。
* 建議面部採用 ARKit / MediaPipe 的 lowerCamelCase 名稱，例如 `eyeBlinkLeft`、`eyeBlinkRight`、`browOuterUpLeft`、`jawOpen`、`mouthPucker`、`cheekPuff`、`mouthSmileRight`。權重以 0 到 1 為範圍。VRM 預設表情包含 blinkLeft、blinkRight、aa、ih、ou、ee、oh、happy 等。每個需要獨立控制的通道應有不同的變形目標。
* 原生自訂形態與 VRM 預設共用同一網格槽時，優先採用更細的自訂通道。保留預設供手動指定與熱鍵。覆蓋規則由 three-vrm 處理，未註冊的眼球、下顎或裸形態鍵另外套用 overrideBlink、overrideLookAt 及 overrideMouth。每側眼球有專用視線形態時避免重複套用骨骼。
* 手掌使用 leftHand / rightHand。手指依「拇、食、中、無名、小指」對應，每指三節，左右指角色自身的左右。前臂與上臂必須有能追溯的父子關係，才可啟用手臂跟隨和預設動作。全身模式的 hips、spine、chest、UpperLeg、LowerLeg 和 Foot 等可在「設定」檢查與指定。
* 一般骨架的髮束、裙襬和配飾依現有骨骼名稱與父關節旋轉作阻尼慣性。VRM 依模型本身的 Spring Bone 運作。無綁定或周邊碰撞規格不完整的模型仍可能穿模。

## 追蹤、校準與映射

1. 使用 HTTPS 或 localhost，確保瀏覽器支援 WebGL 2、WebAssembly 和攝影機。手機使用頂部「PRO」，再按「控制台」選擇頁面。桌機可拖曳控制台左邊緣或用左右鍵調整寬度，切成浮動面板後拖動標題。
2. 先選「鏡頭」的裝置、解析度與運算方式。預設優先前鏡頭，要求 1080p、60 fps，實際設定由裝置決定。初次開啟會載入同網站的 MediaPipe 模型。每個推論工作只處理最新可用畫面，慢速裝置會略過影格。GPU 建立失敗時回退 CPU。缺少離屏 WebGL 時可回退主執行緒。
3. 按「開啟攝影機」。預設看見特徵點與表情讀數。點小眼睛可以開關鏡頭預覽。隱藏預覽並不會關閉相機，請按「停止」釋放鏡頭。選「臉＋手」時將雙手留在臉旁。全身模式需讓肩、肘、髖、膝和腳踝入鏡。光線均勻、避免遮擋並減少背光會有幫助。
4. 「校準」會依序檢查光線、記錄中性表情、頭部範圍、雙眼開合、視線、眉毛、下顎、微笑與複合嘴型、確認模型對應並儲存。中性基準採樣 1.5 秒，其餘活動採樣各 5 秒，每次至少 6 個有效影格。可重試或略過。最後按「完成並儲存」。快速「校準」只更新中性基準。
5. 設定依原檔內容、攝影機與使用者區分。若裝置未提供識別碼會使用前後鏡頭別名。外部來源有獨立群組，接不同手機可建立不同使用者。更換模型檔案可能改變內容指紋。設定檔 JSON 只允許同模型使用，匯出不含裝置 ID。外部連線碼不儲存。
6. 在「映射」指定模型的輸出和對應動作。可調輸入與輸出上下限、靈敏度、反轉、偏移、死區、閾值、額外平滑與響應曲線。角度以度、位移以公分、形態以權重表示。視窗下方可觀察所選通道近 5 秒的映射前後讀數。改動輸出綁定請先停止追蹤。
7. 沒有鏡頭時可在「鏡頭 → 手動測試」檢查變形。手動數值與預設手臂動畫不會算入追蹤資料，也不會自動啟動面捕。

Face Landmarker 在一張臉上輸出 478 個三維點、52 個分類係數（含 _neutral）和 4×4 變換矩陣。並非每個模型都有 52 個可動表情。網路攝影機的頭部位移以雙眼間距和視角估算，並非量測絕對距離。舌頭需有提供 tongueOut 的外部來源及模型目標。眼球位置結合虹膜與表情係數。入鏡品質是可見率和雙眼解析度的幾何指標，無法代替醫學量測或身分判定。

雙手每隻 21 點，全身使用 33 點 Pose Landmarker。全身模式以姿勢結果推算臉部與手部裁切區，實際表情和手指仍由各自模型辨識。身體動作受單一鏡頭的深度、遮擋和模型軸向限制。肩膀自然連動可使用模擬，只有啟用姿勢追蹤才有全身量測。全身模板沒有腳底鎖定或接觸地板求解。

## 可選的桌機面捕

辨識和渲染爭用資源時，可讓桌機執行 [OC Camera](BRIDGE.md) 讀取指定相機或有權使用的影片。只追臉選「連線 → 接收外部面捕」。若要同時辨識雙手，啟動程式時加上 `--hands`，在同機工作台選「接收桌機臉＋手」。透過連線碼和模式檢查後才讀取影像。面部點位、聲音、相機影像留在來源端。只有雙手模式額外傳遞每手 21 個關節點至本機工作台。全身姿勢請使用瀏覽器模式。

## 演出和保存

* 「表情」可測試目前模型的形態，設定數字熱鍵的切換或按住行為。聲音優先權可選面捕、語音或混合。可匯入已有權限的 AI 合成語音或一般音檔。無口型時間軸時使用本機音量與頻帶近似，無法保證音素準確。若合成服務能匯出口型，請以秒為單位匯入如下的 JSON 陣列。時間、母音、強度由音訊創作者提供。
  ```json
  [{"start":0.2,"end":0.4,"vowel":"A","weight":0.85},{"start":0.44,"end":0.6,"vowel":"O","weight":0.7}]
  ```
* 「動作」可播放模型內嵌片段，或依現有上臂、前臂和手掌建立四秒循環預設，再疊加面捕。按「錄動作」只保留角色動作，最長 30 秒，上限每秒 60 組姿勢。不補造追蹤影格。畫面顯示實際記錄的影格數。需要至少兩個有效影格且跨度達 0.25 秒。期間可選「取消」，資料足夠後才會顯示可用的「完成」。按「完成」會停止鏡頭並回放。離開前請先完成片段並儲存新版本。
* 「定格」只保留當下動作。「停止」還原動捕前的角色姿勢。進入背景、離開動捕、打開工作室對話框會停止相機，尚未完成的片段不會自動存檔。清除網站資料會移除本機版本和個人設定。
* VRM 在「動作」或角色編輯的時間軸選定一段工作室動作，按「下載 VRMA」。檔案只含動畫資料，需另外載入相容角色。VRMA 不支援除髖部以外的局部平移，左右眼球旋轉以 LookAt 合併。依規範保留可用的自訂表情，其他軟體或模型缺少同名目標時會略過。VRMA 進入工作室後會轉為可回放的線性關鍵影格，過密的取樣會重採樣。另存本機版本可保留原本的獨立通道。
* 在「輸出」選擇場景、透明、綠幕或藍幕，切到純角色畫面供合適的 OBS 來源擷取。Esc 或點擊右上方離開。透明效果依擷取器而定。工作台不會直接對外開台。詳見[外部動作介面](BRIDGE.md)。

## 資料流與模組

| 程式位置 | 職責 |
| --- | --- |
| oc-studio/face-input.js、face-worker.js、tools/oc-studio/face-engine.js | 攝影機生命週期、工作執行緒、MediaPipe 模型和回退 |
| oc-studio/pro/providers.ts、engine.ts | TrackingProvider、WebSocket、FaceTrackingEngine 與輸出管理 |
| oc-studio/pro/signal-processor.ts、oc-studio/steady.js | SignalProcessor、自適應 One Euro Filter、位置與注視估計、失去追蹤時的短暫保持和回正 |
| oc-studio/pro/calibration.ts、profiles.ts | CalibrationManager、採樣範圍和本機個人設定 |
| oc-studio/pro/parameter-mapper.ts、mapping.js | ParameterMapper、數值響應、骨骼和形態對應 |
| oc-studio/pro/expressions.ts、lip-sync.ts | ExpressionMixer、LipSyncEngine、表情衝突和語音優先權 |
| tools/oc-studio/pro/avatar.ts、physics.ts、vrm-expressions.ts | AvatarController、Quaternion Slerp、PhysicsController、VRM 覆寫與重複綁定 |
| tools/oc-studio/body-pose.js、hand-pose.js、precision-crop.js | 四肢與關節旋轉、雙手、局部裁切 |
| tools/oc-studio/takes.js、pro/gestures.ts、pro/vrma.ts | 姿勢記錄、手臂預設、VRM Animation 1.0 |
| oc-studio/pro/performance.ts、performance-view.js | PerformanceMonitor、量測、曲線與 JSON 報告 |

工作室只在裝置內處理攝影機畫面。沒有錄音要求，不使用使用者影像做訓練，不把影像、特徵點、音檔傳給 Tripo 或工作室後端。主動啟用橋接會依所選方向交換係數或已套用的角色動作。桌機雙手模式另透過本機回環連線傳遞手部關節點。本機會保留經確認的動作版本及校準設定。設定檔和動作可以反映個人的演出，匯出時請自行決定分享對象。

## 效能與驗證

「鏡頭 → 效能分析」會分析最近 30 秒，支援重新計時與下載 JSON。渲染數字是實際提交角色畫面的頻率，面捕數字是收到該偵測結果的頻率。處理延遲從送出相機影格到提交下一張角色畫面，未包含相機曝光、擷取前的排隊、顯示掃描或直播傳輸。P95 表示 95% 的樣本在該耗時以內。報告不含裝置 ID、個人設定、人物座標、外部連線碼或來源檔名。

60 FPS 與 50 ms 以內是開發目標。低速裝置可改用省電畫質、關閉特寫、降低鏡頭解析度、單獨啟用臉部或切換 CPU / GPU。自動畫質會依渲染狀況調整解析度，內建巡演角色可暫用簡化的三角形索引。照片與模型匯出仍使用原始網格。

在 `tools/oc-studio` 依照 [README](README.md) 安裝開發套件。建議 Node 24、Python 3.12 和新版 Chromium。以下測試只使用自己的素材、工作室原創模型或明確指定的本機測試影片。

```sh
npm run typecheck
node --test *.test.mjs
python browser_check.py --pro
python -m pip install -r requirements-bridge.txt
python -m unittest -v test_bridge
python browser_check.py --bridge
OC_TEST_VIDEO=/path/to/portrait.y4m OC_TEST_REPORT=performance.json python browser_check.py --benchmark
```

效能測試需指定一段含清晰正臉的 YUV4MPEG2 影片。必要時用 FFmpeg 將自己有權使用的影片轉為 `ffmpeg -i own-video.mp4 -vf "scale=800:-2,fps=30" -pix_fmt yuv420p portrait.y4m`。Chromium 會將測試影片作為唯一影像來源，透過實際的 getUserMedia、MediaPipe、Worker 和 WebGL 渲染取得數據。這項測試不連接實體鏡頭、不量測真人精度。可選擇 `OC_TEST_SECONDS=30`、`OC_TEST_GPU=1`、`OC_TEST_FAST=1`。Linux 圖形環境可使用 `OC_TEST_X11=1`。另有標準臉部與手部的實際推論測試，詳見 README。
