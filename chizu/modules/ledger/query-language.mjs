// 只替換查帳用語。先隔離引號、店名與標籤，避免「12月訂閱」被當成月份、訂閱指令。
import {fold} from '../../text/hans.mjs';
import {lookupRequest} from './wallet-request.mjs';

const literals=/「[^」]*」|『[^』]*』|"[^"]*"|“[^”]*”|‘[^’]*’|#[^\s,，。；;「」#?!]+/gu;
export const clause=s=>s.replace(literals,' ');
const indexText=s=>fold(String(s??'').normalize('NFKC')).toLowerCase().replace(/账/g,'帐');
export const queryKey=s=>indexText(s).replace(/\s/g,'');
export function omitName(text,title){
  if(!title)return text;
  const key=indexText(text),name=indexText(title);
  const i=key.indexOf(name);
  return i<0?text:text.slice(0,i)+' '+text.slice(i+name.length);
}
const traditional=new Map();
for(const c of '帳這個剛買過開時費銷額錢現總淨產戶銀餘項目還沒單貨獲沒確認處復報記訂閱複續圖關鍵詞籤別類據發價歷來幫請查統計筆問應誰歸壓轉試引對匯還賬該款繳轉鐘醫療飲護學習遊戲娛樂獎贈預測雲維範圍優幾讓於據購儲張顆當壹傳臨將異顯專為觀個裡預與結證點號車險務領錄種從進實找級換週銷補錶'){
  const key=fold(c);
  if(key!==c&&!traditional.has(key))traditional.set(key,c);
}
// 只會用來辨識語法，不寫回個人資料。
function chinese(s){
  return s.replace(/[\u3400-\u9fff]/g,c=>traditional.get(c)||c)
    .replace(/[账賬]/g,'帳').replace(/重復/g,'重複')
    .replace(/上個星期/g,'上星期').replace(/這個星期/g,'這星期')
    .replace(/項目開發/g,'專案開發').replace(/(這個|該)項目/g,'$1專案')
    .replace(/人工智能/g,'人工智慧').replace(/數字服務/g,'數位服務');
}

const months='jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
const monthName=/\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\.?(?:\s+(\d{1,2})(?:st|nd|rd|th)?)?(?:,?\s+((?:19|20|21)\d{2}))?\b/gi;
function english(s){
  const replace=(re,t)=>{s=s.replace(re,t);};
  replace(/\b(?:used? up|finished using)\b/gi,'用完');
  replace(/\b(?:repeat purchases?|repurchases?|bought again)\b/gi,'回購');
  replace(/\b(?:daily cost|cost per day)\b/gi,'日均成本');
  replace(monthName,(_,m,d,y)=>(y?y+'年':'')+(months.indexOf(m.slice(0,3).toLowerCase())+1)+'月'+(d?d+'日':''));
  replace(/\b(?:last|past|previous)\s+(\d+)\s+(days?|weeks?|months?|years?)\b/gi,(_,n,t)=>
    '近'+n+({d:'天',w:'週',m:'個月',y:'年'})[t[0].toLowerCase()]);
  replace(/\bnext\s+(\d+)\s+days?\b/gi,'未來$1天');
  replace(/\b(?:last|previous)\s+month\b/gi,'上月');
  replace(/\b(?:this|current)\s+month\b/gi,'本月');
  replace(/\bnext\s+month\b/gi,'下月');
  replace(/\b(?:last|previous)\s+week\b/gi,'上週');
  replace(/\b(?:this|current)\s+week\b/gi,'本週');
  replace(/\b(?:last|previous)\s+year\b/gi,'去年');
  replace(/\b(?:this|current)\s+year\b/gi,'今年');
  replace(/\b(?:past|in a)\s+year\b/gi,'一年');
  replace(/\b(?:to|through|until)\s*(?=\d|\btoday\b)/gi,'至');
  replace(/\bno more than\b/gi,'至多');
  replace(/\bno less than\b/gi,'至少');
  replace(/\b(?:over|more than|above|greater than)\s*(?=[¥$\d]|NT\$|US\$|CN¥)/gi,'超過');
  replace(/\b(?:under|less than|below)\s*(?=[¥$\d]|NT\$|US\$|CN¥)/gi,'少於');
  replace(/\bbetween\s*((?:NT\$|US\$|CN¥|[$¥])?[\d.,]+)\s+and\s+/gi,'單筆$1至');
  replace(/\bat least\b/gi,'至少');
  replace(/\b(?:at most|up to)\b/gi,'至多');
  replace(/\b(?:by|per|each)\s+(?:stores?|merchants?|shops?|vendors?)\b/gi,'按商家');
  replace(/\b(?:by|per|each)\s+(?:payment method|account|wallet|card)s?\b/gi,'按帳戶');
  replace(/\b(?:by|per|each)\s+categor(?:y|ies)\b/gi,'按分類');
  replace(/\b(?:(?:by|per|each)\s+day|daily)\b/gi,'按日');
  replace(/\b(?:(?:by|per|each)\s+week|weekly)\b/gi,'按週');
  replace(/\b(?:(?:by|per|each)\s+month|monthly)\b/gi,'按月');
  replace(/\b(?:at|from|store|shop|merchant|vendor)\s*(?=「)/gi,'商家');
  replace(/\b(?:book|ledger)\s*(?=「)/gi,'帳本');
  replace(/\b(?:account|wallet|card)\s*(?=「)/gi,'帳戶');
  replace(/\bcategory\s*(?=「)/gi,'分類');
  replace(/\btag\s*(?=「)/gi,'標籤');
  replace(/\b(?:keyword|find|containing)\s*(?=「)/gi,'關鍵字');
  replace(/\b(?:net worth|net assets?|total assets?|my assets?|account balances?)\b/gi,'淨資產');
  replace(/\b(?:cash\s*flow|projected balance|balance forecast)\b/gi,'現金流');
  replace(/\bcredit card (?:bills?|balances?|payments?|statements?|debt)\b/gi,'信用卡帳單');
  replace(/\b(?:(?:pending|missing|outstanding|unpaid) refunds?|refunds? (?:are )?(?:still )?(?:pending|due|outstanding))\b/gi,'待退款');
  replace(/\b(?:bills? (?:are )?(?:due|unpaid)|(?:unpaid|due|upcoming) bills?)\b/gi,'待繳帳單');
  replace(/\b(?:pending (?:review|entries|transactions?|bills?)|awaiting (?:confirmation|review)|to review|need review)\b/gi,'待確認');
  replace(/\bunpaid\b/gi,'未付');
  replace(/\b(?:annual|yearly)\s+(?:reports?|reviews?|summar(?:y|ies))\b/gi,'年度報告');
  replace(/\b(?:last (?:purchase )?price|price history|last (?:paid|pay|buy|bought))\b/gi,'上次買');
  replace(/\b(?:savings? (?:jars?|goals?)|piggy banks?|funds?)\b/gi,'基金');
  replace(/\b(?:expense claims?|reimbursements?)\b/gi,'報銷');
  replace(/\b(?:debts?|owed|owe|outstanding balances?)\b/gi,'借還');
  replace(/\b(?:all time|so far|to date)\b/gi,'至今');
  return s.replace(/\b[a-z]+\b/gi,w=>englishWords.get(w.toLowerCase())||w);
}
const englishWords=new Map();
for(const line of [
  '昨天 yesterday','今天 today','即將 soon upcoming','重複交易 duplicates duplicate','異常 unusual anomalous',
  '支出 spend spent spending purchases costs expenses expense outgoings','收入 income earnings earned','最多 top most highest',
  '收支 transactions breakdown summary totals cashbook','退款 refunds refund','發票 receipts receipt invoices invoice',
  '訂閱 subscription subscriptions renewals','預算 budget budgets','訂單 orders order','優惠券 coupons coupon vouchers',
  '未 outstanding pending','專案 projects project','帳戶 accounts','商家 merchants stores','修改分類 recategorize reclassify',
  '餐飲 dining meals food restaurants','日用 groceries','飲料點心 drinks snacks','交通 transit transport transportation',
  '購物 shopping','學習 education tuition','娛樂 entertainment','醫療 healthcare','居家 housing','衣服 clothing clothes',
  '旅行 travel trip','薪水 salary','零用 allowance','寵物 pets','植物 plants'
]){
  const [t,...words]=line.split(' ');
  for(const word of words)englishWords.set(word,t);
}

function japanese(s){
  s=s.replace(/使い切った|使い切り/g,'用完').replace(/再購入|リピート購入/g,'回購').replace(/1日あたりの?(?:費用|コスト)/g,'日均成本');
  return s.replace(/(?:直近|過去)\s*(\d+)\s*(日間?|週間?|か月|ヶ月|年)/g,(_,n,u)=>
    '近'+n+(u[0]==='日'?'天':u[0]==='週'?'週':u==='年'?'年':'個月'))
    .replace(/年(間)?レポート/g,'年度報告').replace(/先月/g,'上月').replace(/来月/g,'下月').replace(/今月/g,'本月')
    .replace(/先週/g,'上週').replace(/今週/g,'本週').replace(/昨年/g,'去年').replace(/この1年/g,'一年')
    .replace(/(\d日)から/g,'$1至').replace(/今後\s*(\d+)\s*日/g,'未來$1天')
    .replace(/(もうすぐ|間もなく|まもなく|近日)/g,'即將').replace(/最も|一番/g,'最多')
    .replace(/店舗別|店別|お店別|店ごと|加盟店別/g,'按商家').replace(/支払(?:い)?方法別|口座別/g,'按帳戶')
    .replace(/カテゴリ[ー]?別/g,'按分類').replace(/週別|週ごと/g,'按週')
    .replace(/月別|月ごと/g,'按月').replace(/日別|日ごと/g,'按日')
    .replace(/口座残高|純資産|総資産/g,'淨資產').replace(/クレジットカード(?:の)?(?:請求|支払|未払)/g,'信用卡帳單')
    .replace(/キャッシュフロー/g,'現金流').replace(/未払いの?請求/g,'待繳帳單')
    .replace(/未確認|要確認/g,'待確認').replace(/重複(?:した|する)?(?:取引|記録)?/g,'重複交易')
    .replace(/未返金|返金待ち|返金されていな/g,'待退款').replace(/返金/g,'退款').replace(/注文/g,'訂單').replace(/支払っていない/g,'未付').replace(/予算/g,'預算')
    .replace(/経費精算|立替精算/g,'報銷').replace(/貸し借り/g,'借還').replace(/クーポン/g,'優惠券')
    .replace(/サブスク(?:リプション)?|定期購入/g,'訂閱').replace(/領収書|レシート/g,'發票')
    .replace(/貯金箱|貯金|積立/g,'基金').replace(/プロジェクト/g,'專案')
    .replace(/前回(?:の購入価格|買った)?|購入履歴/g,'上次買').replace(/分類を変更|カテゴリ[ー]?を変更/g,'修改分類')
    .replace(/家計簿/g,'帳本').replace(/口座/g,'帳戶').replace(/店舗|お店/g,'商家')
    .replace(/カテゴリ[ー]?/g,'分類').replace(/タグ/g,'標籤').replace(/キーワード/g,'關鍵字')
    .replace(/食費|外食/g,'餐飲').replace(/交通費/g,'交通').replace(/日用品/g,'日用').replace(/服飾|衣類|洋服/g,'衣服')
    .replace(/買い物/g,'購物').replace(/給与|給料/g,'薪水').replace(/使った|使いました|使って|出費|支払い/g,'支出')
    .replace(/(\d(?:[\d.,]*))円/g,'$1元');
}
function korean(s){
  s=s.replace(/다\s*쓴|소진한/g,'用完').replace(/재구매/g,'回購').replace(/하루\s*비용/g,'日均成本');
  return s.replace(/(?:지난|최근)\s*(\d+)\s*(일|주|개월|년)/g,(_,n,u)=>
    '近'+n+({일:'天',주:'週',개월:'個月',년:'年'})[u])
    .replace(/향후\s*(\d+)\s*일/g,'未來$1天')
    .replace(/(\d+)\s*년/g,'$1年').replace(/(\d+)\s*월/g,'$1月').replace(/(\d+)\s*일/g,'$1日')
    .replace(/日부터/g,'日至').replace(/지난\s*달|저번\s*달/g,'上月').replace(/이번\s*달/g,'本月').replace(/다음\s*달/g,'下月')
    .replace(/지난\s*주/g,'上週').replace(/이번\s*주/g,'本週').replace(/작년|지난해/g,'去年').replace(/올해/g,'今年')
    .replace(/어제/g,'昨天').replace(/오늘/g,'今天').replace(/가장\s*많이|제일\s*많이/g,'最多').replace(/곧|다가오는/g,'即將')
    .replace(/가맹점별|매장별|상점별|판매처별/g,'按商家').replace(/계좌별|결제\s*수단별/g,'按帳戶')
    .replace(/카테고리별|분류별/g,'按分類').replace(/일별/g,'按日').replace(/주별/g,'按週').replace(/월별/g,'按月')
    .replace(/계좌\s*잔액|순자산|총자산/g,'淨資產').replace(/카드\s*(?:청구|대금)/g,'信用卡帳單')
    .replace(/현금\s*흐름/g,'現金流').replace(/미납/g,'待繳').replace(/미확인|확인\s*대기/g,'待確認')
    .replace(/중복(?:된)?\s*(?:거래|기록|내역)?/g,'重複交易').replace(/미환불|환불\s*대기|환불받지\s*못/g,'待退款')
    .replace(/환불/g,'退款').replace(/주문/g,'訂單').replace(/결제 전/g,'未付').replace(/정산 대기/g,'待報銷').replace(/정산/g,'報銷').replace(/빌린\s*돈/g,'借入')
    .replace(/쿠폰/g,'優惠券').replace(/구독/g,'訂閱').replace(/영수증/g,'發票').replace(/저축|저금통|기금/g,'基金')
    .replace(/프로젝트/g,'專案').replace(/예산/g,'預算').replace(/연간\s*보고서/g,'年度報告').replace(/지난번|구매\s*가격/g,'上次買')
    .replace(/카테고리\s*변경|분류\s*변경/g,'修改分類')
    .replace(/가계부|장부/g,'帳本').replace(/계좌/g,'帳戶').replace(/가맹점|매장|상점/g,'商家').replace(/분류|카테고리/g,'分類')
    .replace(/태그/g,'標籤').replace(/키워드/g,'關鍵字').replace(/식비|외식/g,'餐飲').replace(/교통비/g,'交通')
    .replace(/옷|의류/g,'衣服').replace(/쇼핑/g,'購物').replace(/월급/g,'薪水').replace(/여행/g,'旅行')
    .replace(/지출|쓴\s*돈|소비|썼|사용한/g,'支出').replace(/수입|수익/g,'收入')
    .replace(/(\d)\s*원/g,'$1元').replace(/이상/g,'以上').replace(/이하/g,'以下');
}
export function queryText(value){
  const source=String(value??'').slice(0,180).normalize('NFKC').trim();
  // 保留名稱的大小寫、空格及問號，不將保護字元本身解讀為輸入。
  const saved=[];
  let text=source.replace(/[\ue000-\ue0ff]/g,' ').replace(literals,token=>{
    const mark=String.fromCharCode(0xe000+saved.push(token)-1);
    return token.startsWith('#')?mark:'「'+mark+'」';
  }).replace(/[?。!]/g,'');
  if(/[A-Za-z]/.test(text))text=english(text);
  if(/[ぁ-んァ-ン]|先月|昨年|口座|来月|食費|月別|日別|今月|今年|先週|今週|予算|年間|未払|重複取引|領収書|交通費|純資産/.test(text))text=japanese(text);
  if(/[가-힣]/.test(text))text=korean(text);
  return chinese(text).replace(/[\ue000-\ue0ff]/g,c=>{
    const v=saved[c.charCodeAt(0)-0xe000];
    return v.startsWith('#')?v:v.slice(1,-1);
  });
}

// 問有沒有記帳時只篩期間，不能拿「記帳」當作商品名稱。
export const entriesQuestion = text => /^(?:芝芝[，,]?)?(?:請問|請|幫我查(?:一下)?|我想問)?我?(?:今天|今日|昨天|昨日|本月|上個?月|這個?月|本週|這週|上週)我?(?:有沒有記帳(?:了)?|(?:有|沒)?記帳(?:了)?[嗎吗])$/.test(text.replace(/\s/g,''));
export const vaultQuestion = text => /^(?:芝芝[，,]?)?(?:請問|請|幫我查(?:一下)?|查詢|查看)?(?:我的?)?小金[庫库](?:裡面?|里)?(?:目前|現在)?(?:還|總共|一共|共)?(?:有|剩下?|剩餘|的?餘額|淨資產)(?:是)?多少(?:錢)?$/.test(text.replace(/\s/g,''));

// 查詢在錢包裡顯示。用同一套語言規則辨認問題，避開一般知識問答、付款提醒以及商家名稱。
export function walletQuestion(original) {
  const source = original.trim();
  if (!source || source.length > 180 || /[\r\n\u2028\u2029]/.test(source)) return false;
  const text = clause(queryText(source));
  if (/^(?:請|请)?(?:幫我|帮我)?(?:查帳|查收支|查交易)/.test(text)) return true;
  if (entriesQuestion(text) || vaultQuestion(text)) return true;
  if (/有哪些(?:種類|類型|優缺點|好處|壞處|功能|服務)|有什麼(?:不同|差別|用)|比較好|怎樣|哪個好|^(?:what is (?:a|an)|why (?:does|do)|how to)\b/i.test(text)) return false;
  if (/如何(?:使用|設定|理財|記帳|開戶|取消|申請)|(?:是什麼|是什麼意思|是甚麼)$|什麼是|怎麼|為什麼|解釋|原理|介紹|推薦|教我|提醒|記得|別忘|想買|打算|如果|預計|(?:建立|新增|取消|刪除)(?:一筆)?(?:交易|訂閱|記帳|帳單|預算)/.test(text) &&
      !/花最多|花在哪/.test(text)) return false;
  if (/(?:改|修改|調整|重新).{0,22}(?:記帳|交易|消費|支出).{0,8}分類|(?:交易|記帳).{0,6}重新分類/.test(text)) return true;
  if (lookupRequest(text) && /(?:[0-9]+\s*(?:元|塊|块)|[$¥]\s*\d)/.test(text)) return true;
  if (/薪[水資]|月薪/.test(text) && /今天|今日|昨天|昨日|本月|上個?月|這個?月|今年|去年|我的/.test(text) &&
      /多少|幾筆|查詢|列出/.test(text) && !/預計|估計|將來|明天|下個?月|會收到|能拿/.test(text)) return true;
  if (!/帳單|交易|記帳|帳本|訂閱|扣款|待繳|待還|待確認|費用|退款|發票|收據|報銷|付款|支出|消費|花了|花費|花多少|花最多|花在哪|收入|開銷|預算|淨資產|總資產|我的資產|餘額|存錢罐|儲蓄罐|基金|現金流|訂單|優惠券|還款|款項|報價|期望價|日均成本|降價|物品用完|上次買|之前買|買了?哪些|買了?什麼|專案成本/.test(text)) return false;
  return /查(?:看|詢|一下|找)?|列出|整理|統計|找出|產生|生成|報表|回顧|多少|哪些|哪裡|花最多|花在哪|幾筆|還沒|未收到|待處理|何時|多久|快到期|現金流如何|買了?什麼|重複記帳|按(?:月|日|分類|商家|帳戶|付款方式)|單筆.*(?:以上|以下)|有沒有|上次買/.test(text) ||
    /\b(?:how much|which|when (?:is|are|will)|show (?:me|my)|list my|find my)\b|いくら|いつ|どの|얼마|언제|어떤/i.test(text);
}
