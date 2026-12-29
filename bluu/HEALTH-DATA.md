# 布嚕健康 · 醫療聯絡簿與藥袋標示

2026-12-27 整理。資料包包含 34 份公開來源的下載網址和 SHA-256 核對值，見 `data/health-sources.json`。醫療聯絡簿將院所的原始名稱與地址留在裝置內，可使用原文、部分常用中文地名、繁簡字形和日文字形搜尋。區域、類別及部分科別另有布嚕整理的中文檢索標籤。中文名稱僅供查找，請以院所原文為準。

| 來源範圍 | 名冊資料日期 | 資料列 | 收錄機構電話的列數 |
| --- | --- | ---: | ---: |
| 中國台灣 22 縣市 | 2025-12-31 | 24,600 | 24,062 |
| 韓國 HIRA | 2026-09-30 | 79,899 | 76,366 |
| 美國 50 州、華盛頓特區及 5 領地 | 2026-10-26、12-26 | 23,561 | 23,538 |
| 日本 47 都道府縣 · 地方電話名冊 | 2026-12-01 | 162,172 | 160,918 |
| 日本 47 都道府縣 · 醫療情報網科別 | 2026-12-01 | 143,657 | 僅採用與電話名冊唯一配對的電話 |
| 中國 31 個省級地區 · FCDO 選錄 | 2026-12-21 | 256 | 231 |

資料列可能重疊，同址可能有不同服務或機構。電話如缺區碼、分機或使用本地專線，請先向院方核對。收錄與否未反映評價、語言、急診能力、保險或服務資格。無法據此確認是否仍有營業、是否可以預約或提供何種治療。搜尋不使用網路。只有主動點擊外部網站才會離開布嚕，連結不附搜尋內容或個人紀錄。名冊與手動聯絡人分開保存，先選擇一筆、確認欄位，再儲存。名冊不會自動替換既有資料、建立提醒或辦理掛號。

## 中國台灣

衛生福利部醫事司 2025 醫療機構與人員基本資料 20251231 版<br>
https://dep.mohw.gov.tw/DOMA/cp-4926-54415-106.html<br>
https://www.mohw.gov.tw/cp-81-155-1.html

只取機構代碼、名稱、電話、行政區、地址與科別。同一識別組的 115 個重複列合併顯示。可至健保署查核特約狀態。

衛生福利部食品藥物管理署 2026 全部藥品許可證資料集 20261222 版<br>
https://data.gov.tw/dataset/9122

此開放資料依政府資料開放授權條款 (Open Government Data License) 進行公眾釋出，使用者於遵守本條款各項規定之前提下，得利用之。<br>
政府資料開放授權條款 https://data.gov.tw/license

藥袋標示為中國台灣資料，按 2026-12-27 篩出 17,289 筆許可證及製劑名稱。排除已註銷、到期、列有管制級別和部分其他項目。只供對照完整名稱或許可證字號。許可證日期與產品包裝效期不同。本資料版沒有可用的國際條碼欄值，掃碼只搜尋使用者已登記的包裝。離線文字辨識結果均需核對。程式不判讀藥丸外觀，不開藥、不自動改劑量、不自動確認服藥。

## 韓國

출처　건강보험심사평가원_전국 병의원 및 약국 현황_20260930<br>
韓國健康保險審查評價院 HIRA · 2026 年 9 月底資料，2026-10-20 更新。<br>
https://www.data.go.kr/data/15051059/fileData.do<br>
공공누리 제1유형 · 출처표시 https://www.kogl.or.kr/info/licenseType1.do

取醫院、診所及公共衛生機構資料，對應診療科別。院所加密碼僅用於交叉核對來源，不附在名冊內。沿用資料列中的原始地區標記。光州與全羅南道另有合併標記。中文地名和科別由布嚕整理。

## 美國

U.S. Centers for Medicare & Medicaid Services · Hospital General Information，識別碼 xubh-q36u，5,435 筆，含醫院類別、機構編號、電話及地址。<br>
https://data.cms.gov/provider-data/dataset/xubh-q36u<br>
https://data.cms.gov/about

U.S. Health Resources and Services Administration · Health Center Program Service Delivery and Look-Alike Sites，2026-12-26 資料檔。選取 18,126 筆使用中據點。排除標為避難或保密的部分場所、非使用中或不符地區的列。校園、行動及季節性服務可能有服務對象或時段限制。<br>
https://data.hrsa.gov/data/download<br>
https://findahealthcenter.hrsa.gov/

上述聯邦公開資料為布嚕擷取並重新編排。原始機關未為產品背書。

## 日本

出典　厚生労働省「医療情報ネットのオープンデータ」及び地方厚生（支）局の医療機関一覧（2026年12月1日時点）を加工して作成。<br>
https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/kenkou_iryou/iryou/newpage_43373.html<br>
公共データ利用規約（第1.0版） https://www.digital.go.jp/resources/open_data/public_data_license_v1.0

電話名冊使用北海道、東北、關東信越、東海北陸、近畿、中國四國、四國、九州共八個地方厚生（支）局的醫科、牙科名冊。診療科別來自醫療情報網的醫院、診所及牙科診所。地區、牙科屬性、名稱和地址經字寬、空格及地址序號等格式整理後完全對應，且於雙方名冊皆唯一時才連結。共 66,824 筆符合。其他列保留在各自的來源查找，不以相似名稱猜電話。地方代碼及全國醫療情報網機構 ID 不能互換。兩份名冊筆數不可直接相加。網址只保留具適用格式的原表 HTTPS 連結，不代表連結現在可用。

## 中國

© Crown copyright 2026 · Foreign, Commonwealth & Development Office, List of medical facilities in China，更新於 2026-12-21。<br>
Contains public sector information licensed under the Open Government Licence v3.0.<br>
https://www.gov.uk/government/publications/list-of-hospitals-in-china/list-of-medical-facilities-in-china<br>
https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/

英國外交、聯邦及發展事務部供旅行參考的院所選錄。抽取中英文名稱、地址、機構聯絡號碼與部分分類。地址依原表，主要為英文。略去缺少電話和地址的兩筆、個人行動電話及無法確定用途的號碼。不含完整的全國醫療院所名冊。執業證照資訊可透過中國國家政務服務平台另查。

https://app.gjzwfw.gov.cn/jmopen/webapp/html5/zwfwunitsearch/index.html

## 名稱比對

Character mappings adapted for BLUU on 2026-12-27 from OpenCC by BYVoid and contributors, distributed via opencc-python-reimplemented 0.1.7 by Yichen Huang and contributors. Apache License 2.0, included in `data/Apache-2.0.txt` and the single-file version. The search index uses a modified single-character mapping with the first candidate, reversed Japanese variants and additional aliases. It does not replace original institution names.

https://github.com/BYVoid/OpenCC<br>
https://github.com/yichen0831/opencc-python

### 1.2 搜尋索引

- 日本兩份名冊沿用原有資料與合併規則。同一地區只要有任一筆列出某科別，就在該地區的位元表做記號。選科別時先略過無此科別的分區，再依名冊、院名、電話等條件逐列比對。表中沒有個人查詢，也不表示院所現在提供該項服務。
- 重建日本名冊時一併產生這張表。網站版把表移到按需載入的搜尋程式，沿用原本的大型名冊。缺少索引的舊資料包仍能逐區查找。
- 公開資料的院名、地址等欄位使用整段 Unicode 正規化後，再重用單字的轉換結果。搜尋字詞不寫入這份快取。
- `node qa/clinic-index.cjs` 逐一比對 47 地區及 1,911 個科別，核對五地公開欄位與舊版名稱轉換是否相同。需驗證升級時可執行 `python3 qa/view-upgrade.py 舊版網站根目錄 新版網站根目錄`。

## 重建與驗證

需 Python 3.11 以上、openpyxl、lxml、beautifulsoup4 及 opencc-python-reimplemented 0.1.7。下載對應日期原始檔到專案外 `../input`。網站可能替換舊版，請比對清單的 SHA-256。工具只接受對應欄位的原始檔。來源版本如有變更，請先另行核對日期、欄序、地區、電話角色與授權，再編譯。

```sh
python tools/health-index.py ../input/clinics.ods ../input/9122.csv 2026-12-27
python tools/health-cn.py ../input/fcdo.htm
(cd ../input && python ../bluu/tools/health-jp-phones.py)
python tools/clinic-atlas.py ../input
python tools/health-variants.py ../input/libs/opencc/dictionary
node qa/health-index.cjs
node qa/clinic-index.cjs
```


## 就醫溝通與所在地救護電話

2026-12-27 核對。下列是人已在當地、使用當地電話時的救護求助號碼。布嚕依使用者選擇顯示地區，不會定位、代為撥打或通知救護服務。官方說明連結需要網路，號碼和文字則隨單檔保存。

| 地區 | 救護電話 | 官方說明 |
| --- | --- | --- |
| 中國台灣 | 119 | [內政部消防署](https://www.nfa.gov.tw/cht/?code=list&ids=66) |
| 韓國 | 119 | [首爾市政府](https://world.seoul.go.kr/service/living/medical-facilities/) |
| 美國 | 911 | [National 911 Program](https://www.911.gov/calling-911/) |
| 日本 | 119 | [總務省消防廳救護車利用指引](https://www.fdma.go.jp/publication/portal/items/portal001_pamphiet_english.pdf#page=2) |
| 中國 | 120 | [濟南市政府](https://www.jinan.gov.cn/col/col118356/art/2026/art_0c3c7739bb5449858ae3354840994e9f.html) |

就醫溝通卡提供 27 句固定用語與繁體中文對照，不會自動讀取檔案、翻譯個人病歷或送出訊息。內容未經醫療口譯員逐句審核，重要資訊請由合資格口譯人員協助確認。網頁關閉時無法作為系統急救工具。


## 官方院所查詢

2026-12-27 整理以下公開入口。院所名冊的封存版本與這些網站各自更新。網站只在使用者點選時開啟，連結固定且不傳送私人查詢詞或位置。外部網站可能要求定位、驗證或登入，存取範圍及可用性依網站規定。未實際登入、撥號或掛號。

- 中國台灣　[健保特約醫事機構](https://info.nhi.gov.tw/INAE1000/INAE1000S01?formType=2) · [醫事查詢系統](https://ma.mohw.gov.tw/masearch/)
- 韓國　[HIRA 醫院與藥局](https://www.hira.or.kr/ra/hosp/getHealthMap.do?pgmid=HIRAA030002010000) · [E-GEN 急診](https://www.e-gen.or.kr/egen/search_emergency_room.do) · [E-GEN 醫院](https://www.e-gen.or.kr/egen/search_hospital.do)
- 美國　[Medicare](https://www.medicare.gov/care-compare/) · [HRSA 健康中心](https://findahealthcenter.hrsa.gov/) · [NPPES NPI](https://npiregistry.cms.hhs.gov/)。NPI 識別碼不證明執業資格。
- 日本　[醫療情報網](https://www.iryou.teikyouseido.mhlw.go.jp/znk-web/juminkanja/S2300/initialize) · [日本政府觀光局應急指南](https://www.jnto.go.jp/emergency/chc/mi_guide.html)
- 中國　[醫療機構執業證照](https://app.gjzwfw.gov.cn/jmopen/webapp/html5/zwfwunitsearch/index.html) · [異地定點醫療機構](https://app.gjzwfw.gov.cn/jmopen/webapp/html5/ydddyljgcx/index.html)

下列 33 個地方參考入口依省級地區分組，部分僅收錄一座城市、某種專科或某年度資料，四川與廣西提供當地衛健委網站首頁。表列舊名單只供核對線索，請勿當作目前仍可接診或有醫保資格的證明。沒有將這些網頁併入離線名冊。

| 地方 | 公開入口 | 範圍 |
| --- | --- | --- |
| 安徽 | [六安市政府](https://www.luan.gov.cn/mslyfw/ylws/yljg/ddyljg/10185375.html) | 市直醫院地址與聯絡電話 |
| 北京 | [北京市衛健委](https://wjw.beijing.gov.cn/bmfw_20143/ylfw/yljgdzdt/) | 三級醫療機構地圖 |
| 重慶 | [重慶市衛健委](https://wsjkw.cq.gov.cn/zwgk_242/wsjklymsxx/ylws_266434/yzgl_266435/ymjzd/zzb.html) | 公立醫院查詢 |
| 福建 | [福建省衛健委](https://wjw.fujian.gov.cn/jggk/jbyfkzj/zsdwgk/) | 下屬機構，含省級機關醫院 |
| 甘肅 | [甘肅政務服務網](https://zwfw.gansu.gov.cn/szgs/bszn/index.do?taskCode=11620000013897961A2622023036000&taskHandleItem=11620000013897961A262202303600001) | 醫療機構執業登記查詢辦理指南 |
| 廣東 | [深圳市衛健委](https://wjw.sz.gov.cn/bmfw/wycx/qsyljgmccx/index.html) | 全市醫療機構名稱查詢 |
| 廣東 | [廣州市衛健委](https://wjw.gz.gov.cn/fwcx/yycx/) | 醫療衛生機構檢索平台 |
| 廣西 | [廣西自治區衛健委](https://wsjkw.gxzf.gov.cn/) | 官方首頁與政務服務 |
| 貴州 | [貴州省人社廳](https://rst.guizhou.gov.cn/zwgk/zdlyxx/sbxx/202310/P020231026563981843219.pdf#page=1) | 協議機構清單（2023 年 PDF） |
| 海南 | [海南省衛健委](https://wst.hainan.gov.cn/swjw/ggfw/ylwsjg/index.html) | 分市醫療衛生機構資料，部分為 2022 年 |
| 河北 | [河北省衛健委](https://wsjkw.hebei.gov.cn/zsjg/305.jhtml) | 直屬機構，含兒童醫院 |
| 黑龍江 | [黑龍江政務服務網](https://www.zwfw.hlj.gov.cn/tsfw/zhywfwzq/index.html) | 綜合醫衛服務專區，選「機構查詢」 |
| 河南 | [河南省政務服務網](https://app.gjzwfw.gov.cn/jmopen/webapp/html5/hnyljgcxpcd/index.html) | 醫療機構查詢 |
| 湖北 | [湖北省衛健委](https://wjw.hubei.gov.cn/bsfw/bmcxfw/snyljgcx/) | 醫療機構查詢 |
| 湖南 | [湖南省衛健委](https://wjw.hunan.gov.cn/wjw/bsfw/ggfw/yljgcx/list_yljgcxy.html) | 省本級發證醫療機構查詢，院名至少四個字 |
| 內蒙古 | [內蒙古自治區衛健委](https://wjw.nmg.gov.cn/dataservice/wjw/query.action?code=10001) | 三級醫療機構 |
| 江蘇 | [江蘇省衛健委](https://wjw.jiangsu.gov.cn/art/2023/5/16/art_57228_10893867.html) | 全省三級中醫院名單（2023 年） |
| 江西 | [南昌市政府](https://www.nc.gov.cn/ncszf/ylwsa/202104/2818fa0880804ede82634d0aaafeec15.shtml) | 市本級醫療機構分佈及地址（2021 年） |
| 吉林 | [吉林省衛健委](https://wsjkw.jl.gov.cn/xglj/wzgdw/) | 直屬單位，含省人民醫院及省腫瘤醫院 |
| 遼寧 | [遼寧省衛健委](https://wsjk.ln.gov.cn/wsjk/index/syxwxx/sjdwdt/08D1335CD2044677BDB0CA1674BDE1F2/index.shtml) | 省直公立醫療機構名錄 |
| 寧夏 | [銀川市政府](https://www.yinchuan.gov.cn/xxgk/bmxxgkml/ycsylbzj/xxgkml_38315/bmwj_38322/202602/W020260212617708641178.pdf#page=1) | 醫保機構名單與地址（2026 年 PDF） |
| 青海 | [青海省醫保局](https://ybj.qinghai.gov.cn/20260319/e9822156573d404a81b5b31a610a574e/c.html) | 2026 年度省本級定點醫療機構公告 |
| 陝西 | [陝西政務服務網](https://zwfw.shaanxi.gov.cn/sx/convenience/convenientService) | 便民服務，選「定點醫藥機構查詢」 |
| 山東 | [濟南市衛健委](https://jnmhc.jinan.gov.cn/col/col27958/index.html) | 醫療機構查詢及執業有效期 |
| 上海 | [上海市政府](https://english.shanghai.gov.cn/en-Hospitals/index.html) | 醫院資訊，英文版 Hospitals |
| 上海 | [上海市政府](https://english.shanghai.gov.cn/en-IntlMedicalServices/) | 國際醫療服務，英文版 International Medical Services |
| 山西 | [山西省衛健委](https://wjw.shanxi.gov.cn/ztzl/yljgxxgk/xxbjfwzs/) | 委直機構公開資訊 |
| 四川 | [四川省衛健委](https://wsjkw.sc.gov.cn/) | 官方首頁與政務服務 |
| 天津 | [天津市政府](https://www.tj.gov.cn/zwgk/ggqsydwxxgk/ylws/yy/) | 公共企事業單位醫院名錄 |
| 西藏 | [西藏自治區衛健委](https://wjw.xizang.gov.cn/ztzl/informations/) | 機構、醫師與護士查詢入口 |
| 新疆 | [新疆自治區衛健委](https://wjw.xinjiang.gov.cn/hfpc/ylyshscx/nav_list.shtml) | 機構登記與人員執業查詢 |
| 雲南 | [玉溪市政府](https://m.yuxi.gov.cn/u/cms/yxszfxxgk/202402/07155142u4in.pdf#page=1) | 定點機構統計（2024 年 PDF） |
| 浙江 | [浙江省政府雲](https://zjjcmspublic.oss-cn-hangzhou-zwynet-d01-a.internet.cloud.zj.gov.cn/jcms_files/jcms1/web3190/site/attach/0/ed0f3641f16d42f5bd7a71dad7f46b73.pdf#page=1) | 跨區就醫直接結算門診住院雙開通機構（2024 年底 PDF） |

院所名片依使用者勾選的欄位在本機建立。私密聯絡名稱、個人筆記、看診紀錄、識別碼、網站及附件不會自動傳入通訊錄。檔案採用 UTF-8 vCard 3.0，未額外加密。未測試個別廠牌的匯入或雲端同步。請核對國碼與地區碼後再使用。
