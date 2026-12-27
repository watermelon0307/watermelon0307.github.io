// 工具只整理本機紀錄，不能從銀行付款、向其他帳戶匯款或變更外部服務。
const s=(title,values)=>({type:'string',title,...(values&&{enum:values})});
const n=title=>({type:'number',title});
const flag=title=>({type:'boolean',title});
const value=n('金額'),title=s('名稱'),id=s('紀錄 ID 或完整名稱'),on=s('日期 YYYY-MM-DD'),due=s('到期日 YYYY-MM-DD');
const currency=s('三字母幣別代碼'),account=s('完整帳戶名稱或 ID'),note=s('備註'),tag=s('標籤');
const share={type:'object',required:['goal','amount'],properties:{goal:s('存錢目標'),amount:value}};
const rows=[
  ['new_wallet','建立本機帳戶','create',['account'],'只建立記帳用帳戶，不連接銀行。',['title','type'],{title,currency,type:s('類型',['cash','bank','card','epay','save','fx','transit','giftcard']),balance:n('起始餘額'),expires:due}],
  ['new_book','開個人帳本','create',['lbook'],'建立獨立的個人帳本，預設把自己的收支算進總覽。',['title'],{title,currency,budget:n('預算'),count:flag('計入個人收支'),cycle:s('週期',['month','week','all'])}],
  ['new_goal','建立存錢目標','create',['fund'],'依指定金額和目標日期建立存錢罐，不會移動帳戶餘額。',['title','goal'],{title,goal:n('目標金額'),initial:n('已存金額'),due}],
  ['goal_target','調整存錢目標','update',['fund'],'更新目標總額或期限，不動存取紀錄。',['id'],{id,goal:n('新目標金額'),due}],
  ['divide_savings','分配多個存錢目標','update',['fund'],'把指定金額分配至多個目標，或從多個目標取出。總數必須相符。',['parts','amount'],{amount:value,withdraw:flag('取出'),parts:{type:'array',title:'分配',items:share}}],
  ['new_envelope','新增信封預算','create',['envelope'],'設定每日、每週、每月、年度或跨期額度，可限定標籤。',['title','amount','period'],{title,amount:value,period:s('週期',['day','week','month','year','all']),tag,alert:n('提醒百分比')}],
  ['shift_envelope','移動信封額度','update',['envelope'],'同週期預算互相調整，維持總額。',['from','to','amount'],{from:s('移出信封'),to:s('移入信封'),amount:value}],
  ['budget_reserve','設定預算保留額','update',['budget'],'調整本月必要支出保留、固定支出預留和結轉。',['reserve'],{reserve:n('保留金額'),keepFixed:flag('預留待扣費用'),carry:flag('延續上月餘額'),alert:n('提醒百分比')}],
  ['record_loan','登記借入或借出','create',['expense','account'],'只記錄已發生的借還款。金額使用指定帳戶的幣別，款項不列入日常收支。',['person','direction','amount','account'],{person:s('對方'),direction:s('方向',['borrow','lend']),amount:value,account,date:on,due,note}],
  ['repay_loan','登記還款','update',['expense','account'],'只記錄已完成的還款或收回借款，支援部分還款。',['id','amount','account'],{id,amount:value,account,date:on,note}],
  ['new_claim','記錄報銷申請','update',['expense'],'只對未分攤的個人支出建立報銷追蹤。id 來自查收支。',['id','amount'],{id,amount:value,recipient:s('報銷對象'),due,note}],
  ['claim_sent','標記報銷已提交','update',['expense'],'在本機標記已自行送出的申請，沒有傳送功能。',['id'],{id}],
  ['accept_claim','登記收到報銷款','update',['expense','account'],'對原支出做部分或完整沖銷。只登記已收到的金額。',['id','amount','account'],{id,amount:value,account,date:on,note}],
  ['use_subscription','記錄訂閱使用','update',['sub'],'標記今天使用過訂閱，一天最多一次。',['id'],{id}],
  ['subscription_fee','變更訂閱價格','update',['sub'],'更新下一次的費率，保留歷史價格，不改過去扣款。',['id','amount'],{id,amount:value}],
  ['subscription_notice','調整續費提醒','update',['sub'],'設定本機的續費或試用到期前幾天提醒。',['id','days'],{id,days:n('提前天數，當日為 0，關閉為 -1')}],
  ['subscription_end','登記已取消的訂閱','update',['sub'],'只在使用者確認已自行取消時記錄，不會代為取消外部服務。',['id','confirmed'],{id,confirmed:flag('使用者明說已自行取消'),until:s('可使用至 YYYY-MM-DD'),note}],
  ['subscription_resume','恢復本機訂閱追蹤','update',['sub'],'將已取消的本機紀錄恢復為手動確認，不會開通服務或自動扣款。',['id'],{id}],
  ['expense_tag','加入交易標籤','update',['expense'],'在原有標籤後加入新標籤，保留手帳及憑證。',['id','tag'],{id,tag}],
  ['project_usage','登記模型用量','update',['expense'],'針對一筆既有消費記錄模型、Token 與虹幣的實際用量。重填的欄位會覆蓋原值。',['id','model'],{id,model:s('模型'),input:n('輸入'),output:n('輸出'),cache:n('快取'),coins:n('虹幣')}],
  ['profit_estimate','專案損益試算','read',[],'依指定的營收、成本和平台百分比試算未稅結餘與每位會員成本，不改帳本。',['sales','api','server','other','fee'],{sales:n('營收'),api:n('API 費用'),server:n('伺服器成本'),other:n('其他成本'),fee:n('平台抽成百分比'),users:n('會員數')}],
  ['journal_entry','新增交易手帳心得','update',['moneyday','expense'],'為本人交易新增心得、地點與心情，不覆蓋既有內容。',['id','text'],{id,text:s('心得'),mood:s('心情'),place:s('自願填寫的地點')}]
];
export const actionTools=rows.map(([name,title,perm,kinds,desc,required,properties])=>({
  name:'finance_'+name,title,perm,kinds,area:'money',icon:'wallet',desc,keywords:title,
  params:{type:'object',required,properties},
  ...(perm!=='read'&&{always:true,async preview(a,c){return (await import('./actions.mjs')).preview(name,a,c);}}),
  async run(a,c){return (await import('./actions.mjs')).execute(name,a,c);}
}));
