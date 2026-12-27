// Public labels only. Reading this module does not load any preview or application code.
const names={
  money:["起司錢包","起司钱包","チーズ財布","치즈 지갑","Cheese Wallet"],
  addMoney:["記一筆","记一笔","記録","기록","Add entry"],
  moneyBills:["帳單","账单","明細","내역","Entries"],
  moneySubs:["訂閱","订阅","定期支払い","구독","Subscriptions"],
  moneyFund:["存錢罐","存钱罐","貯金箱","저금통","Savings"],
  moneyBudget:["預算","预算","予算","예산","Budget"],
  moneyTools:["芝芝小組件","芝芝小组件","ウィジェット","위젯","Widgets"],
  clock:["時鐘","时钟","時計","시계","Clock"],
  month:["月曆","月历","月間カレンダー","월간 달력","Month"],
  tasks:["待辦","待办","タスク","할 일","Tasks"],
  agenda:["七天行程","七天行程","7日間の予定","7일 일정","Next 7 days"],
  files:["近期文件","近期文件","最近の文書","최근 문서","Recent files"],
  table:["戰役存檔","战役存档","キャンペーンのセーブ","캠페인 저장본","Campaign saves"],
  stage:["劇本","剧本","台本","대본","Scripts"],
  receipts:["活動紀錄","活动纪录","アクティビティ","활동 기록","Activity"],
  shortcut:["主畫面捷徑","主画面捷径","ホームへのショートカット","홈 바로가기","Home shortcut"],
  s:["小","小","小","소","Small"],
  m:["中","中","中","중","Medium"],
  l:["大","大","大","대","Large"]
};
export function widgetTitle(key,lang){
  const index=['zh-Hant','zh-Hans','ja','ko','en'].indexOf(lang);
  return Object.hasOwn(names,key)?names[key][Math.max(index,0)]:key;
}
