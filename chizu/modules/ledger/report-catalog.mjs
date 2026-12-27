// 報表名稱、口徑和所需資料只定義一次。首頁、工具選單和匯出共用。
export const periods=[
  ['month','本月'],['last','上月'],['today','今天'],['yesterday','昨天'],['week','本週'],
  ['lastWeek','上週'],['sevenDays','近 7 天'],['thirtyDays','近 30 天'],['halfYear','近半年'],
  ['year','今年'],['lastYear','去年'],['rolling','近一年'],['all','全部'],['custom','自訂日期']
].map(([v,label])=>({v,label}));
const recurring=['sub'], goals=['fund'], budget=['budget','expense'],
  accounts=['account','expense'], goods=['possession','expense'], journal=['expense','moneyday'];
export const families=[
  ['cycle','收支趨勢','chart-column',[
    ['daily','每日收支','逐日對照收入、支出與結餘。'],
    ['weekly','每週現金流','依設定的每週第一天歸組，只計入所選區間。','halfYear'],
    ['monthly','逐月結餘','按帳務月比較，含退款與報銷。','halfYear'],
    ['quarter','季度收支','依日曆年度的季別計算收入和支出。','year'],
    ['annual','歷年回顧','比較各曆年的淨收入和儲蓄率。','all'],
    ['weekday','星期消費習慣','比較各星期的消費日數、次數與平均每筆金額。','thirtyDays'],
    ['hours','消費時段','按記帳時間分組，沒填時間的交易另列。'],
    ['surplus','每月儲蓄率','結餘除以收入。當月無收入時不推算比率。','rolling'],
    ['max_days','支出最高的日子','依當日淨支出排序，查看當天的交易。'],
    ['sources','收入來源','只計真實收入，不包含轉帳、退款和報銷。','year']
  ]],
  ['spend','消費去向','chart-pie',[
    ['categories','支出分類占比','按大類分組。占比以各分類的正淨支出總和為分母。'],
    ['paths','子分類明細','展開三層分類，追蹤各細項支出。'],
    ['shops','常去的商家','按消費次數排名，退款抵銷金額但不新增消費次數。'],
    ['payment','付款方式','按帳戶類型比較消費。轉帳不重複列入。','month',accounts],
    ['wallets','錢包使用頻率','依付款帳戶查看筆數與個人份額。','month',accounts],
    ['tags','標籤分析','每個標籤分開統計，多標籤的交易會在各組出現。'],
    ['needs','必要支出與彈性支出','比較交易或分類的必要支出設定。'],
    ['regular','固定與單次支出','已連結週期扣款的支出與其他交易。'],
    ['large','單次大額支出','未連結固定扣款的支出，依原始個人負擔額排序。'],
    ['repeat_buy','回購價格變化','比對同名、同幣別的首筆和最近一筆原始成交金額。','rolling'],
    ['forex','外幣消費','各幣別的原幣支出和換算後支出。缺匯率的金額不換算。'],
    ['location','消費地點','只依手帳中自己填寫的地點統計。','month',journal],
    ['mood','心情與花費','依每筆手帳的心情標記分組。','month',journal]
  ]],
  ['review','核對與歸檔','receipt',[
    ['refunds','退款明細','依退回日期列出退款，另計報銷。'],
    ['claims','報銷進度','核對待提交、已提交、部分收款與已結案的支出。','now'],
    ['receipts','發票與收據','查看有發票號碼或已附收據的交易。'],
    ['missing','缺少憑證','找出沒有發票號碼和收據的支出。'],
    ['duplicates','疑似重複交易','同發票或同日、同額、同名的交易。只標記，不自動刪除。'],
    ['unusual','異常支出提示','至少五筆可換算的支出，找出超過中位數三倍的交易。'],
    ['rates','待補匯率','列出無法換算至主要幣別的項目。','all'],
    ['uncategorized','待整理分類','列出空白、找不到或歸入其他的交易。'],
    ['transfers','帳戶間移轉','只列一般轉帳，排除借還款、結清和餘額校正。','month',accounts],
    ['journal','消費手帳索引','依日期查看寫下心得或留有相片的交易。','year',journal]
  ]],
  ['plan','預算與存錢','piggy-bank',[
    ['limits','月度預算','檢視本月額度、使用和餘額，總預算及各分類分開計算。','now',budget],
    ['risk','預算提醒','接近自己設定的提醒門檻或已超額的預算。','now',budget],
    ['carry','預算結轉','比較原始額度、上月可用結轉與本月可用額度。','now',budget],
    ['reserve','固定與必要支出預留','從預算餘額扣除設定的保留額和選擇預留的待扣款。','now',[...budget,'sub']],
    ['forecast','月底支出預估','用最近三個月有紀錄的每日浮動支出、剩餘天數和已知固定扣款估算。','now',[...budget,'sub']],
    ['envelopes','信封預算','比較今日、本週、本月與專案信封各自的餘額。','now',['envelope','expense']],
    ['goals','存錢目標進度','整理存入淨額、目標和進度。存錢紀錄不會重複增減資產。','now',goals],
    ['target_dates','目標期限','依期限排列未完成的目標，按剩餘月數估算每月差額。','now',goals],
    ['saving_log','存入與取出','依目標比較期間的存入、取出與淨變動。','year',goals]
  ]],
  ['services','訂閱與分期','repeat',[
    ['renewals','續費日曆','未來 30 天的訂閱扣款日期和自己的分攤費用。','now',recurring],
    ['sub_year','年度訂閱費','比較有效訂閱折算的月費和年費，以個人份額估算。','now',recurring],
    ['trials','試用到期','依預計首次收費日排序，顯示試用後的個人費用。','now',recurring],
    ['inactive','久未使用的服務','距離最後一次手動記錄使用已滿 30 天的訂閱。','now',recurring],
    ['sub_prices','訂閱調價','比較最近一次歷史價格與現價。幣別改變時分別顯示。','now',recurring],
    ['overlap','疑似重複訂閱','忽略名稱中的月繳、年繳與空格，比對同名有效服務。','now',recurring],
    ['cancelled','已取消的訂閱','只看本機取消紀錄和剩餘使用期限。','now',recurring],
    ['family','家庭共享費用','列出每次扣款、分攤人數與個人負擔。','now',recurring],
    ['installments','分期餘款','查看期數、已繳及未繳金額。','now',['sub','expense']],
    ['due','待確認固定收支','列出已到期、尚未記帳的週期收支。','now',recurring]
  ]],
  ['assets','資產與帳本','wallet',[
    ['balances','各帳戶餘額','以原幣列出帳面餘額，停用帳戶和點數另計。','now',accounts],
    ['points','點數與效期','點數與實際貨幣分開列示。','now',accounts],
    ['cards','信用卡繳款','上期未繳及本期新增款項。','now',accounts],
    ['debts','應收與應付','借出與借入分開，僅列尚未結清的金額。','now',accounts],
    ['snapshots','資產變動','比較手動建立的快照和同幣別最近一筆的差額。','all',['assetshot','account']],
    ['books','帳本比較','各帳本以整本及原幣計算，含未併入個人收支的帳本。','month',['lbook','expense']],
    ['split','分帳代墊','逐筆比較自己付出的金額和應分攤的部分。','month',['expense','lbook']],
    ['projects','專案損益','依專案分組比較收入、成本和未稅結餘。'],
    ['costs','專案成本組成','將已標記成本的交易按服務用途分組。'],
    ['models','模型與 API 成本','按已登記的模型或服務比較實際費用。'],
    ['tokens','Token 用量','輸入、輸出與快取分列，退款不重複計量。'],
    ['coins','虹幣與實際成本','以已註記的用量及成本計算單位成本，與虹幣餘額分開。']
  ]],
  ['goods','物品與購物','package',[
    ['unit','規格與單價','以同名、相同計量單位及幣別比較購買價格。','now',goods],
    ['usage','物品使用成本','按登記次數計算單次使用成本。','now',goods],
    ['warranty','有效保固','依到期日排序，查看剩餘天數。','now',goods],
    ['returns','退貨期限','列出仍在退貨期限內的物品。','now',goods],
    ['pending','待收退款','彙整已申請或處理中的退款，列出原購買價。','now',goods],
    ['wishes','購物冷靜清單','按重新考慮的日期整理願望與預計售價。','now',goods],
    ['resale','二手出售','按出售日比較登記的原購價與售出價。','year',goods]
  ]]
];
export const templates=families.flatMap(([family,group,icon,items])=>items.map(
  ([id,title,hint,period='month',kinds=['expense']])=>({id,title,hint,period,kinds,family,group,icon})
));
export const templateOf=id=>templates.find(t=>t.id===id);

export const reportTools=templates.map(t=>({
  name:'finance_'+t.id,title:'查'+t.title,area:'money',icon:t.icon,perm:'read',kinds:t.kinds,
  keywords:t.group+' '+t.title+' 報表',desc:t.hint+' 僅讀取已授權的個人資料。',
  params:{type:'object',properties:t.period==='now'?{}:{
    period:{type:'string',title:'期間',enum:periods.map(p=>p.v),default:t.period},
    from:{type:'string',title:'自訂開始日 YYYY-MM-DD'},to:{type:'string',title:'自訂結束日 YYYY-MM-DD'}
  }},
  async run(args){return (await import('./analytics.mjs')).forAssistant(t.id,args);}
}));
