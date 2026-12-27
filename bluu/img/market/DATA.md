# 布嚕小廚房 · 食材大全

137 項食材共用同一個英文小寫 ID 和三位數目錄編號。蔬果、海藻及日常食材的模型以方便辨識的展示尺寸製作。照片與模型僅供辨識，實際品種、熟度、產地與各筆營養樣品可能不同。

## 食品成分來源與使用方式

每份成分值以可食部每 100 公克列示。乾製品、乳品、麵包等應以條目中的樣品名稱、狀態和原始編號為準。未提供的資料保留空欄，在 JSON 中為 null，畫面會顯示「未提供」。數字 0 則是原始資料列出的數值。各資料來源在樣品、檢驗、取整及計算定義上有差異。品牌包裝食品應優先查看實際包裝標示。

- 122 項選錄自衛生福利部食品藥物管理署「食品營養成分資料集」，依政府資料開放授權條款第 1 版使用。已依樣品編號擷取欄位，調整排列與顯示格式。資料集 https://data.gov.tw/dataset/8543 ，授權條款 https://data.gov.tw/license
- 13 項選錄自 U.S. Department of Agriculture, Agricultural Research Service, FoodData Central, SR Legacy (2018)。依 FDC ID 連回各筆資料。資料集 https://fdc.nal.usda.gov/download-datasets/
- 乾真昆布一項取自文部科学省「日本食品標準成分表（八訂）増補2023年」食品番号 09017，節錄並翻譯欄位。出典 https://www.mext.go.jp/a_menu/syokuhinseibun/mext_00001.html

- 大頭鰱魚頭選錄自 Jiaqi Peng, Xiaorong Lu, Ruiqi Fan, Yuanyuan Ren, Huiwu Sun, Yali Yu, Bo Cheng（2023），Analysis and Evaluation of Muscle Quality in Different Parts of the Bighead Carp (Aristichthys nobilis)，Foods 12(24), 4430，表 1。https://doi.org/10.3390/foods12244430 。依 CC BY 4.0 https://creativecommons.org/licenses/by/4.0/ 選錄、翻譯欄名，濕重百分比表示為每 100 公克肌肉的公克數。原文圖 1 標明取樣部位，App 以自製 3D 模型示意。參考臺灣魚類資料庫的外觀說明 https://fishdb.sinica.edu.tw/taxon/380999-fishdb 。

產期依地區及栽種條件而變。酸、甜、鹹、苦、鮮為風味描述，採 0 至 4 級，與營養含量無關。產地、外觀、料理、配對、保存與過敏提示屬編輯整理，僅作日常查閱。替代食材仍應核對過敏原、製程及交叉接觸資訊。食材安全和保存期限依實物包裝及當地主管機關指引。

- 魚頭項目只列鰓蓋下肌肉的粗蛋白與粗脂肪平均值，其餘 13 欄留空。另收錄 6 尾大頭鰱的鰓蓋下、眼窩與下頜三處樣品的平均值與標準差。豬大骨列的是食藥署量測的豬大骨湯。黃豆醬以米豆醬樣品作為品類參考，詳見單項註解。這些品項不可用原料重量或另一配方換算。
- 共 137 項、15 欄成分，取到 1,970 筆資料。缺值不等於零，熟食示例照片也不代表使用該份菜色計算成分。

## 圖片與模型

每張實拍相片的作者、授權及原圖在 CREDITS.md 中逐項列出。圖示和透明圖由布嚕自製的 3D 幾何模型渲染。外部相片授權不延伸至其他素材。

CSV 的「拆件數」記載「拆開看」的可選件數。「擺放順序」依畫面上從 01 起算的編號排列。JSON 的 assembly 也從 1 開始，和 Blender 頂點群組 BLUU.Portion.01 等編號對應。原始碼與 Blender 的 descent 陣列從 0 開始，使用時須加 1 才是畫面上呈現的號碼。

127 組備料含 999 個分件，部件包含器皿和配料。另 10 組以完整塑形呈現，因此分件數為 0。切片比例與數量是造型設定，並非實際份量或購買單位。
