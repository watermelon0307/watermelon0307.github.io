# 餘溫 OC Studio 3D

工作室入口為 `/oc-studio/`，也能從《餘溫》的「形象」頁右上角立方體開啟。介面使用繁體中文。正式站由 Supabase 代接 Tripo，亦可自行部署 FastAPI 後端。

## 正式站 Tripo 連線

[線上工作室](https://watermelon0307.github.io/oc-studio/) 由 GitHub Pages 提供。在正式網域，生成請求會送至本專案的 Supabase Edge Function `oc-studio`。此函式只接 Tripo API v3，其他引擎可用下方的 FastAPI 版本。未取得工作室授權時，匯入、預覽、本機版本和匯出仍可使用。

1. 在 [Tripo 開發者控制台](https://developers.tripo3d.ai/en/keys) 取得 API 金鑰，設定供應商用量上限並確認可用點數。
2. 在[專案 Edge Functions Secrets](https://supabase.com/dashboard/project/lsgxrixqabdtlabjqyuz/functions/secrets) 設定 `TRIPO_API_KEY` 及 `OC_STUDIO_ACCESS_CODE`。後者必須是獨立的隨機存取碼，建議密碼管理器產生 32 位英數字。禁止將任一憑證貼到聊天、Git、工作流程記錄或前端程式。
3. 點「生成設定」旁的服務狀態，或從「生成任務」開啟服務設定，再按「重新檢查」。只需在「工作室存取碼」輸入第二個值。登入會以 Tripo 的 [GET /v3/account/balance](https://developers.tripo3d.ai/en/docs/account) 驗證帳戶，這一步不建立模型。只有持有存取碼的人能查詢餘額或操作任務。關閉分頁或點「中斷連接」可移除這個瀏覽器分頁的存取碼。
4. 選擇單張立繪、三視圖或四個視角。確認送出後，瀏覽器將去除照片中繼資料的 PNG 副本上傳至私有資產庫與 Tripo，最長邊 2048 像素、每張不超過 8 MiB。伺服器只保留實際送出的版本，原始檔請另外留存。Tripo 依實際 API 用量計費，虹幣欄位僅供試算。
5. 在「生成任務」查看階段、點數和 Tripo 回報的進度，完成後開啟或下載 GLB。部件分離會生成未貼圖網格，不能搭配骨骼。專業版使用 20K 面智慧重拓撲與雙足綁定。取消只停止後續步驟，已交給 Tripo 的工作可能繼續計費。

### 維運與限制

* 這是單人工作室。取得工作室存取碼者可使用該 Tripo 帳戶的點數、檢視及刪除該工作室全部資產。請勿將存取碼交給公開訪客。換碼不影響既有資料。切換擁有者前應先處理舊資產。
* [服務狀態](https://lsgxrixqabdtlabjqyuz.supabase.co/functions/v1/oc-studio/status) 只公開服務可用性。設定生效後須看到 `connection` 為 `verified`、`access` 和 `cloud` 皆為 true，再透過工作室存取碼登入。登入與帳戶可用不保證特定模型權限、點數充足或生成品質。
* 函式使用 Supabase 管理的資料庫連線與儲存憑證。首次通過工作室授權時建立獨立 schema `warmth_oc_studio` 與私有 Bucket `warmth-oc-studio`。任務資料表啟用 RLS，禁止匿名或一般前端角色直接讀寫。GLB 通過結構檢查後才列為完成，最大 150 MiB。請備份資料並追蹤儲存空間及流量。刪除工作室任務不會清除供應商紀錄。
* 同時最多三個活動任務。Edge Function 使用有限時間的背景處理，Tripo 會繼續執行已送出的階段。離開頁面較久時，後續階段或下載可能要等再次登入才續跑。請在 [Tripo 的七天保留期](https://developers.tripo3d.ai/en/docs/task-query) 內回來保存結果。提交結果不明時會停止自動送出，先到 Tripo 確認帳單再手動重試。
* 變更後端時，在「後端部署（Supabase）」工作流程中只指定 `functions=oc-studio` 及 `migrations=skip`。預設來源限定 `https://watermelon0307.github.io`。其他網域需調整 `oc-studio/gateway.js` 與後端 `OC_STUDIO_ORIGIN`。不要將個人憑證放進兩者。
* 在專案根目錄使用 `deno test --node-modules-dir=none --allow-env --allow-read tools/oc-studio/edge_test.ts` 執行離線測試。若另提供 `TEST_DATABASE_URL` 指向本機 127.0.0.1 的一次性空白 PostgreSQL，並預先建立 anon 及 authenticated 角色，加入 `--allow-net=127.0.0.1` 可執行資料庫整合測試。不要使用正式資料庫。

## 在自己的電腦執行

在專案根目錄執行下列指令。已附上瀏覽器需要的程式碼、解碼器與圖片，啟動時不需要 npm。

```sh
cd tools/oc-studio
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m uvicorn server:app --host 127.0.0.1 --port 8130 --workers 1
```

使用 Python 3.12。Windows PowerShell 可改用 `py -3.12 -m venv .venv`，並以 `.venv\Scripts\python.exe` 取代後續的 `python`。在支援 WebGL 2 的瀏覽器開啟 [本機工作室](http://127.0.0.1:8130/oc-studio/)。請透過 HTTP 開啟，瀏覽器通常會阻擋以 file 協定直接載入的 ES 模組。

沒有金鑰時仍可操作下列流程。

1. 選擇單張立繪、三視圖或四視角。點「使用範例」可載入「夜羽」。預設的正、側、背面是三張獨立立繪，不能自由旋轉。
2. 點擊、拖曳或貼上 PNG、JPEG 或 WebP，單張最多 12 MiB、2,400 萬像素，寬高至少 32 像素。上傳欄位順序為正、左、背、右。送出前圖片留在瀏覽器。可查看尺寸與主色，對純色背景做邊界相連去背，或還原原圖。這項分析不辨識臉部語意。
3. 在「角色編輯」匯入自帶貼圖的 GLB 2.0 或 VRM，最大 150 MiB。拖曳自由旋轉、平移、縮放，右側特寫可以上下移動，滾輪可調整特寫距離。頭部取景依骨骼或模型高度估算。
4. 編輯已有網格的顯示、色彩、不透明度，以及材質支援的粗糙度和金屬度。檔案有提供才會出現形態鍵、骨骼與動畫時間軸。VRM 可讀取內附表情與彈簧骨骼。動畫可能覆寫手動骨骼姿勢。
5. 「儲存新版本」把原始檔和編輯參數存入本機 IndexedDB。「我的資產」可開啟舊版本再次編輯，或刪除個別版本。未儲存的變更會在重載頁面或換模型時遺失。清除網站資料會移除本機版本，重要資產請另存原檔及編輯版。
6. GLB 可匯出原始檔、編輯後 GLB、內嵌資料的 GLTF 或當前姿勢的 OBJ 幾何。編輯版以 Three.js 重建，第三方擴充和特殊材質可能無法保留。VRM 提供原檔與 OBJ。三渲二預覽、線框、描邊、場景燈光不會烘焙進模型。按「拍攝」可下載含場景或透明背景的 PNG。
7. 同一網站、瀏覽器與餘溫身分下，可開啟「我的 VRM」，或將外部 VRM 原檔加入餘溫形象庫。到餘溫「形象」頁選擇角色並綁定。不同網域的 IndexedDB 無法共用。

### 取景和場景

* 在預覽下方切換立繪視角。載入模型後可自由拖曳旋轉或切換正、左、背、右四個視角。按 C 切換全身與特寫、0 重設視角、F 進出專注模式、P 拍攝。
* 在右欄選擇「月夜」、「夕景」、「雪湖」或「攝影棚」。直接點色票會切換到攝影棚。光照預設會影響立繪濾鏡或模型的實際燈光。光源角度對立繪只調整背景光。
* 手機底部可展開創作或編輯工具。點「場景設定」切換面部特寫、光照及背景，操作中仍可在上方調整視角。平板直向可透過畫面上方的「場景設定」切換側欄。
* 照片會定格拍攝時的姿勢。選「包含場景」會保留當時啟用的背景、網格、陰影及展示台。選「透明背景」只保留角色圖層，未去背的立繪仍會保留原有底圖。照片不含工具列。場景及相機設定只在目前工作階段有效。

## 攝影機面捕

可[用星芋試面捕](https://watermelon0307.github.io/oc-studio/#capture-demo)，或從[面捕入口](https://watermelon0307.github.io/oc-studio/#capture)選擇自己的 GLB、VRM 或本機資產。開啟連結只會載入工作區。面捕不需登入、虹幣或 Tripo。

1. 在 HTTPS 或 localhost 用支援 WebGL 2、WebAssembly 和攝影機的瀏覽器開啟工作室。載入角色後點預覽區的「面捕」，再按「開啟攝影機」。只要求影像權限。按眼睛圖示可選擇顯示自己的本機預覽。
2. 讓一張臉完整入鏡，放鬆表情看向前方，看到「追蹤中」後按「校準」。鏡像會交換左右表情和轉頭方向。可調整表情強度，手機用「設定」和「監看」切換。找不到臉時模型會逐漸回復，重新入鏡即可繼續。
3. 「停止」會關閉攝影機並還原編輯狀態。「定格表情」會關閉攝影機、切回靜止並把表情和頭部角度留在編輯器。可再調整滑桿、拍攝或儲存新版本。需要帶著表情下載 GLB 時，匯出格式請選 GLB 編輯版。VRM 只可另存本機版本、取回未修改的原檔，或輸出當前姿勢的 OBJ。
4. 支援 VRM 表情預設、未被預設綁定的獨立形態鍵、ARKit 名稱和常見的眨眼、笑容與母音別名。名稱對不上時，停止追蹤後展開「自訂表情對應」，選擇模型表情和連動動作，再重新開啟攝影機。儲存新版本會一併保存對應。模型自身的表情覆寫規則、二元表情和骨架軸向會影響效果。
5. 立繪或靜態網格不能直接做表情。只有頭部骨骼時可以轉頭。面捕不會替模型建立缺少的臉部網格、骨骼或形態鍵，也不會錄製動畫片段或辨識身分。

影像在瀏覽器處理，不會傳至工作室後端或生成服務。鏡頭畫面、分析點位和校準基準不寫入本機版本。切換分頁、離開面捕、開啟對話框或拍照時會釋放鏡頭。PNG 只使用模型畫面和所選場景圖層。若相機遭拒，請在系統和瀏覽器確認網站權限後再按一次「開啟攝影機」。

使用 [MediaPipe Face Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker) 的單臉 VIDEO 模式。首次授權後從同網站讀取約 15 MB 的辨識資源，依裝置選一組 WASM。支援背景執行緒的裝置以 Worker 執行，無法使用離屏 WebGL 時以較低頻率在主執行緒處理。同一時間只分析一格。部署需保留 `oc-studio/vendor/face/`、`face-engine.min.js`、`face-worker.js` 和原始授權。自架伺服器須能用 `application/wasm` 傳送 WASM。變更版本前請核對套件隱私條款、模型、授權及瀏覽器實際網路請求。

## 自架 FastAPI 生成服務

管理員在伺服器上提供環境變數後重啟服務。工作室存取碼與供應商 API 金鑰是不同憑證。禁止把金鑰、存取碼、SQLite 或上傳資料放進靜態網站、Git 或前端設定。

| 變數 | 說明 |
| --- | --- |
| OC_STUDIO_USERS | JSON 物件，以穩定使用者 ID 對應獨立的隨機存取碼，每碼至少 24 字元。空值時請省略此變數，預設拒絕所有私有 API |
| OC_STUDIO_DATA | 預設為家目錄下的 .oc-studio。需可寫、持久化且位於網站專案之外 |
| OC_STUDIO_ORIGIN | 跨網域部署時設定唯一可信任的前端來源，須包含協定且不含路徑或結尾斜線 |
| TRIPO_API_KEY | Tripo v3 伺服器金鑰 |
| TRIPO_API_BASE_URL | 預設 https://openapi.tripo3d.ai ，不含 /v3 |
| TRIPO_MODEL | 預設 v3.1-20260211 |
| MESHY_API_KEY | Meshy v2 伺服器金鑰 |
| MESHY_API_BASE_URL | 預設 https://api.meshy.ai ，不含 /openapi/v2 |
| MESHY_MODEL | 預設 meshy-7.5 |
| HUNYUAN_API_BASE_URL | 可選，指向自行維護的 Hunyuan3D-2 api_server.py 根網址。限受信任私有服務 |
| HUNYUAN_API_KEY | 可選，供反向代理驗證使用 |

例如在本機 Bash 使用以下指令建立單人工作室。供應商金鑰用隱藏輸入讀取，不會寫在命令列參數中。部署環境請透過秘密管理服務注入長期存取碼，沿用同一使用者 ID 可在輪換存取碼後繼續讀取資產。

```sh
export OC_STUDIO_USERS="$(python -c 'import secrets,json;print(json.dumps({"owner":secrets.token_urlsafe(32)}))')"
python -c 'import json,os;print(json.loads(os.environ["OC_STUDIO_USERS"])["owner"])'
read -rsp 'Tripo API key ' TRIPO_API_KEY
export TRIPO_API_KEY
python -m uvicorn server:app --host 127.0.0.1 --port 8130 --workers 1
```

在工作室底部點服務狀態，輸入剛才印出的隨機工作室存取碼。此碼僅存於該分頁的 sessionStorage，可手動中斷連接。前端的「已設定」僅表示後端存在必要設定，無法保證供應商帳戶餘額、權限、金鑰或模型版本有效。

若要改用另一個獨立後端，請把 `oc-studio/gateway.js` 的 gateway 改為自己可信任的完整 HTTPS API 前綴，例如 `https://api.example.org/api/oc`，並設定 OC_STUDIO_ORIGIN。若由 FastAPI 同源提供前端則維持預設。

### 支援範圍

| 服務 | 能力與限制 |
| --- | --- |
| [Tripo](https://pypi.org/project/tripo3d/1.0.1/) | 依官方 Python SDK 1.0.1 的 v3 協議實作。單圖、三視圖、四視角、單圖補視角、PBR、生成部件、專業版重拓撲、雙足骨骼。特殊參數組合仍依供應商與版本限制 |
| [Meshy](https://docs.meshy.ai/en/api/v2/image-to-3d) | v2 單圖及多圖，貼圖、重建網格、GLB、選擇 FBX 時額外保存供應商 FBX 原檔。請在任務明細下載 FBX |
| [Hunyuan3D-2](https://github.com/Tencent-Hunyuan/Hunyuan3D-2/blob/main/api_server.py) | 自架單圖與貼圖，使用 /send 及 /status/{uid}，沒有實際百分比時只顯示階段。部署前請確認所在地、授權與模型使用條款 |

套餐依使用者提供的數字試算，虹幣及人民幣換算只用來規劃。沒有連接錢包、扣款或退款。實際供應商點數獨立記錄於任務歷史中。基本版及高清版面數為目標上限，專業版已含骨骼，不會重複計價。旗艦、大師、工作室版與 8K 貼圖僅能試算。沒有自動製作完整 VRM、AI 捏臉、通用換裝、局部重生成、布料模擬或遊戲級品質保證。

### 資料、任務與部署

* 服務使用單一 Uvicorn 程序及 SQLite 持久化佇列，每人同時最多三個活動任務。每個遠端步驟保留 ID、狀態和供應商回報的點數。只有成功驗證並保存模型後才列為完成。檔案檢查涵蓋 GLB 結構與要求的部件、骨骼資料，無法判定美術品質、五官或穿模。
* 只有確認送出才會上傳所選參考圖。伺服器保留收到的圖片、尺寸、主色、雜湊、選項、任務歷史和模型。若已在前端去背，收到的是去背版本。轉交供應商前會去除 EXIF、縮至最多 2048 像素長邊並轉 PNG。
* 查詢或下載暫時失敗會退避重試。已知遠端 ID 時重試沿用 ID。送出後若回應遺失，不會自動重複提交付費操作。此時先到供應商核對再決定是否手動重試。工作室取消只停止本地後續處理，不能保證取消已經送出的供應商請求或退費。
* 任務明細可下載原圖和生成模型，或刪除伺服器上的整項任務與紀錄。刪除不會清除供應商或其他本機版本。請依隱私需求另訂備份、保留期限、服務條款與清理政策。
* 本版適合受信任的小型工作室。對外服務請使用 HTTPS、限制請求大小和頻率、限制出站網路、設定服務商消費上限、隔離檔案儲存、備份 SQLite 和模型並監控磁碟容量。此處的存取碼權限與《餘溫》的 Supabase 帳號分開管理。

## 維護與測試

```sh
cd tools/oc-studio
python -m unittest -v
npm ci
npm run build
node --test face-rig.test.mjs
python -m pip install playwright
python -m playwright install chromium
python browser_check.py
python browser_check.py --face
```

面捕測試會啟動隔離的本機測試站，用畫布媒體串流檢查權限拒絕、取消、找不到臉、關閉鏡頭和自訂對應，不會存取真實攝影機。要驗證實際辨識、校準、重新入鏡及定格後的 GLB 權重，可在測試環境取用 [MediaPipe 的微笑測試圖](https://storage.googleapis.com/mediapipe-assets/portrait.jpg)，不必將人像加入專案。

```sh
portrait=$(mktemp)
curl -fsSL https://storage.googleapis.com/mediapipe-assets/portrait.jpg -o "$portrait"
OC_TEST_PORTRAIT="$portrait" python browser_check.py --face
rm "$portrait"
```

辨識程式的來源為 `face-engine.js`，建置時會驗證已附的模型檔並複製固定版本的執行檔。星芋是手工定義的獨立範例模型，可另執行 `node companion.mjs` 重建 `oc-studio/art/star.glb`。

後端協議測試使用測試專用的 HTTP 傳輸，瀏覽器測試使用測試專用 GLB 與 VRM。它們不會發起付費生成。正式程式沒有示假成功的服務。前端開發原始碼在 oc-studio/，Three.js 來源在本目錄 renderer.js。修改介面模組、渲染器或圖示後，在本目錄執行 `npm run build` 並一併更新 `studio.min.js`、`renderer.min.js` 與 `icons.svg`。介面與 Three.js 分開打包，開啟模型時才載入渲染器。`gateway.js` 保持獨立，僅放公開端點。第三方授權見 oc-studio/licenses.txt。

## 可選的自架 CPU 幾何草稿

此選項使用開源 [TripoSR](https://github.com/VAST-AI-Research/TripoSR) 做真實單圖推論，與 Tripo 商業 API 分開。只有管理員安裝並啟用才會出現。模型約 1.68 GB，另需 PyTorch、工作空間與記憶體。本工作區以 4 顆 CPU、16 GiB 記憶體測試。請預留至少數 GB 磁碟，首次下載依連線而定。安裝時需連接 PyTorch、PyPI、GitHub 與 Hugging Face。推論在伺服器本機執行。

在 tools/oc-studio 下、主程式虛擬環境啟用時，以 Linux 和 Python 3.12 執行下列指令。請用新的專用目錄，安裝程式會在其中解開並調整固定版本的上游程式碼。

```sh
export TRIPOSR_HOME="$HOME/.oc-studio-triposr"
python -m venv "$TRIPOSR_HOME/venv"
"$TRIPOSR_HOME/venv/bin/python" -m pip install torch==2.8.0+cpu --index-url https://download.pytorch.org/whl/cpu
"$TRIPOSR_HOME/venv/bin/python" -m pip install -r cpu/requirements.txt
python cpu/setup_model.py "$TRIPOSR_HOME"
python -m uvicorn server:app --host 127.0.0.1 --port 8130 --workers 1
```

仍需依上方說明設定 OC_STUDIO_USERS，無須供應商金鑰。選「TripoSR 草稿」，使用透明背景的單張參考圖。工作室只回報程序真正到達的階段。CPU 推論依序執行，單次可能需要數分鐘。可從「生成任務」檢視或下載草稿。這些輸出只有頂點色，未製作 UV 貼圖或骨骼。細髮、手部和臉部容易失真，並可能殘留不連通的表面。未通過人工精修的草稿不會列為完成角色。

安裝器校驗上游原始碼、設定和權重的 SHA-256，保留上游授權，在獨立目錄將等值面擷取改為 scikit-image，停用未用到的去背套件與線上查詢。工作室進一步移除小碎片並做 Taubin 平滑。模型權重、原始碼與依賴的使用須遵循各自授權，未隨網站散布。
