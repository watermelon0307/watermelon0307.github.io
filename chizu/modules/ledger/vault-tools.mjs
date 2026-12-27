// 同一份口徑供財務工作台及工具調用。只回傳文字和匯總，不附原始資料列或付款識別碼。
const terms={all:'我的訂單',open:'待收貨訂單',unpaid:'待付款訂單',service:'售後訂單',cancelled:'已取消訂單'};
const days={type:'integer',title:'往後幾天',minimum:1,maximum:365,default:30};
const inputs=[
  ['cash_projection','預估流動餘額','依現有現金、銀行、外幣及電子支付紀錄與已知費用推算，不含點數。',['account','expense','sub'],{days},a=>`未來 ${a.days||30} 天現金流`],
  ['payments_due','查待繳固定費用','列出已到期與即將到期的固定支出及續費日期，不會扣款。',['sub'],{days},a=>`未來 ${a.days||30} 天待繳帳單`],
  ['order_status','查訂單進度','依本機已登記的付款和收貨進度查詢，不向物流服務發出請求。',['moneyorder','expense'],{
    status:{type:'string',title:'訂單狀態',enum:Object.keys(terms),default:'all'}
  },a=>terms[a.status||'all']],
  ['card_bills','查卡費與還款日','摘要已登記的帳單、當期待還金額、未出帳與還款日。',['account','expense'],{},()=> '信用卡還款日與待還金額'],
  ['net_position','查各類資產淨額','只彙總授權的個人資料，排除共用、隱藏、未補匯率及點數。',['account','expense'],{},()=> '淨資產']
];
export const vaultTools=inputs.map(([name,title,desc,kinds,properties,phrase])=>({
  name:'finance_'+name,title,desc,icon:'wallet',perm:'read',area:'money',keywords:title,
  params:{type:'object',properties,additionalProperties:false},
  async run(a={}){
    if(a.days!=null&&(!Number.isInteger(a.days)||a.days<1||a.days>365))throw Error('請指定 1 至 365 天。');
    if(a.status!=null&&!Object.hasOwn(terms,a.status))throw Error('請選擇有效的訂單狀態。');
    const {report,reportText}=await import('./reports.mjs'),r=report(phrase(a),{ai:true});
    return {message:reportText(r).slice(0,4000),data:{期間:r.range,摘要:r.heading,明細:r.links.slice(0,30).map(x=>[x.title,x.sub,x.value])},
      open:r.open};
  }
}));
