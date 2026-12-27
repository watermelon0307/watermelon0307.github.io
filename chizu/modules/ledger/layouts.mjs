// 只比對檔案內的欄名。品牌表示相容的匯出表格，無法據此判斷帳戶或來源真偽。
const key=x=>String(x??'').trim().normalize('NFKC').toLowerCase().replace(/[_\s]+/g,' ');
const bank={sign:'signed'}, dmy={...bank,order:'dmy'}, mdy={...bank,order:'mdy'};
const eu={...dmy,decimalComma:true};
const basics=(label,date,title,amount,config=bank,extra={})=>({label,match:{date,title,amount,...extra},...config});
const dual=(label,date,title,debit,credit,config={},extra={})=>({label,match:{date,title,debit,credit,...extra},...config});
export const layouts=[
  {label:'微信支付',match:{date:'交易时间',title:'商品',shop:'交易对方',type:'收/支',amount:['金额(元)','金额'],reference:'交易单号'},currency:'CNY'},
  {label:'支付寶',match:{date:'交易时间',shop:'交易对方',title:'商品说明',type:'收/支',amount:['金额','金额(元)']},currency:'CNY'},
  {label:'微信支付・繁體欄位',match:{date:'交易時間',title:'商品',shop:'交易對方',type:'收/支',amount:['金額(元)','金額'],reference:'交易單號'},currency:'CNY'},
  {label:'支付寶・繁體欄位',match:{date:'交易時間',title:'商品說明',shop:'交易對方',type:'收/支',amount:'金額'},currency:'CNY'},
  basics('LINE Pay 相容明細','交易日期',['商店名稱','商店名'],'交易金額',{currency:'TWD'}, {reference:['交易序號','交易編號']}),
  basics('LINE Pay 日文明細','決済日時','加盟店名','決済金額',{currency:'JPY'},{reference:'決済番号'}),
  basics('Apple Card 明細','Transaction Date','Description','Amount (USD)',{order:'mdy',currency:'USD',card:true},{shop:'Merchant',type:'Type'}),
  dual('PayPay 明細','取引日','取引先','出金金額(円)','入金金額(円)',{currency:'JPY',ignore:['currency','rate']},{reference:'取引番号'}),
  basics('PayPal 交易報表','Date','Name','Gross',{...mdy,signedType:true},{currency:'Currency',reference:'Transaction ID'}),
  basics('PayPal 中文報表','日期','姓名',['總額','毛額'],{...bank,signedType:true},{currency:'幣別',reference:'交易 ID'}),
  basics('淘寶訂單','订单创建时间','宝贝标题',['买家实际支付金额','实付金额'],{currency:'CNY'}, {reference:'订单编号'}),
  basics('蝦皮訂單','訂單成立日期',['商品名稱','產品名稱'],['買家支付總金額','訂單總金額','買家付款總金額'],{}, {reference:'訂單編號'}),
  basics('Amazon 訂單','Order Date',['Title','Product Name'],['Item Total','Total Charged','Total Owed'],{order:'mdy'}, {reference:'Order ID'}),
  basics('Amazon 退貨','Refund Date',['Title','Product Name'],['Refund Amount','Refund Total'],{order:'mdy',refund:true}, {reference:'Order ID'}),
  dual('YNAB 帳戶紀錄','Date','Payee','Outflow','Inflow',{order:'mdy',skipTransfer:true},{account:'Account',note:'Memo'}),
  basics('Revolut 明細','Started Date','Description','Amount',{...bank,signedType:true},{currency:'Currency',type:'Type'}),
  basics('Wise 明細','Date','Description','Amount',dmy,{currency:'Currency',reference:['TransferWise ID','Wise ID']}),
  basics('Monzo 明細','Date','Name','Amount',{...dmy,signedType:true},{time:'Time',reference:'Transaction ID',currency:'Currency',cat:'Category'}),
  basics('英國銀行月結單','Transaction Date','Transaction Description','Amount',dmy,{type:'Transaction Type'}),
  dual('英國銀行借貸欄','Transaction Date','Transaction Description','Debit Amount','Credit Amount',{order:'dmy'}),
  dual('支出與存入','Date','Description','Paid Out','Paid In',{order:'dmy'}),
  dual('現金流入與流出','Date','Description','Money Out','Money In',{order:'dmy'}),
  dual('銀行提存明細','Date','Description','Withdrawals','Deposits',{order:'mdy'}),
  dual('信用卡收付欄','Transaction Date','Description','Debit','Credit',{order:'mdy'},{cat:'Category'}),
  basics('美式過帳明細','Posting Date','Description','Amount',{...mdy,signedType:true},{type:'Type'}),
  basics('英文信用卡月結單','Date','Merchant','Amount',{order:'mdy',card:true},{cat:'Category'}),
  basics('支票帳戶明細','Date','Description','Amount',mdy,{reference:'Check Number'}),
  basics('金融機構通用明細','Effective Date','Transaction Description','Transaction Amount',bank),
  basics('臺灣電子發票明細',['發票日期','開立時間'],['賣方名稱','營業人名稱'],['總金額','發票金額'],{currency:'TWD'},{invoice:'發票號碼'}),
  basics('臺灣信用卡消費明細','消費日',['特店名稱','消費說明'],['臺幣金額','台幣金額','新臺幣金額'],{currency:'TWD',card:true,ignore:['currency','rate']}),
  basics('雙幣卡原幣明細','消費日期','特店名稱','原幣金額',{card:true},{currency:'原始幣別'}),
  dual('郵政劃撥明細','交易日期','摘要','提款金額','存款金額',{currency:'TWD'}),
  dual('臺幣活存明細','交易日','交易摘要','支出金額','存入金額',{currency:'TWD'}),
  dual('港幣往來明細','交易日期','交易詳情','提取','存入',{currency:'HKD',order:'dmy'}),
  dual('銀行流水','交易日期','交易摘要','支出金额','收入金额',{currency:'CNY'}),
  dual('銀行借貸明細','记账日期','摘要','借方发生额','贷方发生额',{currency:'CNY'}),
  basics('人民幣交易清單','交易日期','对方户名','交易金额',{...bank,currency:'CNY'},{note:'摘要'}),
  dual('日本普通預金','取引日','摘要','お引出し金額','お預入れ金額',{currency:'JPY'}),
  dual('日本銀行入出金','日付','内容','支出金額','入金金額',{currency:'JPY'}),
  basics('日本信用卡明細','ご利用日','ご利用店名','ご利用金額',{card:true,currency:'JPY'}),
  dual('韓文銀行明細','거래일시','거래내용','출금액','입금액',{currency:'KRW'}),
  basics('德文銀行明細','Buchungstag','Verwendungszweck','Betrag',eu,{currency:['Währung','Waehrung']}),
  dual('法文借貸欄','Date','Libellé','Débit','Crédit',eu),
  basics('法文銀行明細','Date opération','Libellé','Montant',eu),
  basics('西文銀行明細','Fecha','Concepto','Importe',eu),
  basics('葡文銀行明細','Data','Descrição','Valor',eu),
  basics('義大利文銀行明細','Data contabile','Descrizione','Importo',eu),
  basics('荷蘭文銀行明細','Datum','Omschrijving','Bedrag',eu),
  basics('波蘭文銀行明細','Data operacji','Opis operacji','Kwota',eu),
  basics('瑞典文銀行明細','Bokföringsdag','Text','Belopp',eu),
  basics('捷克文銀行明細','Datum','Popis','Částka',eu),
  basics('記帳軟體通用明細','Date','Payee','Amount',bank,{cat:'Category',currency:'Currency'}),
  basics('起司錢包','日期','名稱','金額',{}, {currency:'幣別',type:'類型',cat:'分類',shop:'店家',account:'帳戶',note:'備註'})
];
export function layoutOf(head){
  const keys=head.map(key);
  for(const layout of layouts){
    const fields={};
    for(const [k,value] of Object.entries(layout.match)){
      const i=[].concat(value).map(x=>keys.indexOf(key(x))).find(i=>i>=0);
      if(i==null)break;
      fields[k]=i;
    }
    if(Object.keys(fields).length===Object.keys(layout.match).length){
      const {match,...rest}=layout;
      return {...rest,fields};
    }
  }
  return null;
}
