// 這些是物流商的公開查詢表單。目的地只能來自清單，不插入單號、姓名或任何查詢值。
import {validDate} from '../ledger/checks.mjs';
import {today,addDays,diffDays} from '../../core/time.mjs';
import {delivery,track} from './model.mjs';

const routes=[
  ['seven','7-ELEVEN 交貨便','https://eservice.7-11.com.tw/',/7[ \-]?(?:eleven|11)\b|交貨便|統一超商/i],
  ['family','全家店到店','https://fmec.famiport.com.tw/FP_Entrance/QueryBox',/全家(?:店到店|便利商店|取件|物流|包裹)?|family[ -]?mart|famiport/i],
  ['post','中華郵政','https://postserv.post.gov.tw/pstmail/main_mail.html',/中華郵政|中華郵局|台灣郵局|臺灣郵局|郵局|i郵箱|chunghwa post/i],
  ['blackcat','黑貓宅急便','https://www.t-cat.com.tw/inquire/traceContinus.aspx',/黑貓|黑猫|t-cat/i],
  ['ecan','台灣宅配通','https://www.e-can.com.tw/search_Goods.aspx',/宅配通|e-can/i],
  ['sf','順豐速運','https://www.sf-express.com/chn/sc/waybill',/順豐|顺丰|\bsf[ -]?express\b/i],
  ['zto','中通快遞','https://www.zto.com/check',/中通(?:快[遞递]|物流)?|\bzto\b/i],
  ['jpost','日本郵便','https://trackings.post.japanpost.jp/services/srv/search/',/日本郵便|ゆうパック|japan post/i],
  ['yamato','ヤマト運輸','https://toi.kuronekoyamato.co.jp/cgi-bin/tneko?type=1',/ヤマト運輸|クロネコ|yamato transport/i],
  ['dhl','DHL','https://www.dhl.com/tw-zh/home/tracking.html',/\bdhl\b/i],
  ['fedex','FedEx','https://www.fedex.com/zh-tw/tracking.html',/\bfed[ -]?ex\b|聯邦快遞|联邦快递/i],
  ['ups','UPS','https://wwwapps.ups.com/track?loc=zh_TW',/\bups\b|優比速/i]
];
export const couriers=Object.freeze(routes.map(([id,name,url])=>Object.freeze({id,name,url})));
const normalized=s=>String(s||'').normalize('NFKC').trim().replace(/[\u200b-\u200f\u202a-\u202e\ufeff]/g,'');
function known(text){
  return routes.flatMap(([,,,pattern],i)=>pattern.test(text)?[couriers[i]]:[]);
}
export function findCourier(name){
  const label=normalized(name);
  if(!label||label.length>40||/[:/@]/.test(label))return null;
  const list=known(label);
  return list.length===1?list[0]:null;
}

// 日期沒有年份時，選最近的一次。避免十二月收到的一月取件通知落在年初。
const pad=x=>String(+x).padStart(2,'0');
function asDate(m,now){
  if(m[4])return addDays(now,/明/.test(m[4])?1:/後|后/.test(m[4])?2:0);
  const y=+now.slice(0,4);
  const years=m[1]?[+m[1]]:[y,y+1,y-1];
  const candidates=years.map(yr=>yr+'-'+pad(m[2])+'-'+pad(m[3])).filter(validDate);
  const date=candidates.sort((a,b)=>Math.abs(diffDays(now,a))-Math.abs(diffDays(now,b)))[0];
  return date&&Math.abs(diffDays(now,date))<=183?date:null;
}
function deadline(text,now,ready){
  const found=new Set();
  for(const m of text.matchAll(/(?:(?:(\d{4})[-./年])?(\d{1,2})[-./月](\d{1,2})(?:日|號|号)?(?!\d)|((?:今|明|後|后)(?:天|日)))/g)){
    if(m.index&&/\d/.test(text[m.index-1]))continue;
    const left=text.slice(Math.max(0,m.index-21),m.index);
    const right=text.slice(m.index+m[0].length,m.index+m[0].length+19);
    const relevant=ready?
      /(?:取件|取貨|取货|領取|领取|保管|自提|截止|最晚|請於|请于|請在|请在|取件期限|請至|请至|請務必於|pick ?up by|collect by)[^。，,\n\d]{0,7}$/i.test(left)||
       /^(?:\s*\d{1,2}:\d\d)?\s*(?:之?前|以前|まで)[^，。\n]{0,7}(?:取|領|领|到店|受取)/.test(right):
      /(?:預計|预计|預定|预计到达|預定到貨|到貨日|送達日|お届け予定|expected|delivery by|eta)[^。，,\n\d]{0,12}$/i.test(left)||
       /^\s*(?:送達|到貨|送达|到达|到店|配達予定)/.test(right);
    if(relevant)found.add(asDate(m,now));
  }
  return {date:found.size===1?[...found][0]:null,unclear:found.size>1||found.has(null)};
}
function stage(text){
  if(/勿取件|取消配送|無法投遞|投遞失敗|配送異常|派送失败|派送失敗|配送失败|取件失敗|尚未送達|尚未到貨|未签收|未簽收|未送達|未送达|not (?:yet )?delivered|failed delivery|不在のため|持ち戻り/i.test(text))return null;
  if(/已退回|退件完成|已退件|(?:包裹|貨件)退回寄件人|returned to sender|差出人に返送/i.test(text))return '退回';
  if(/已取消|已撤銷|配送取消|shipment cancel[l]?ed/i.test(text))return '取消';
  if(/(?:快遞員|快递员|貨運|物流商|courier)\s*(?:已取件|已收件|picked up)/i.test(text))return '配送中';
  if(/已取件|已領取|已领取|取件完成|已簽收|已签收|取貨完成|本人收件|配達完了|お届け済み|\b(?:picked up|has been delivered|was delivered)\b/i.test(text))return '已收件';
  if(/待取件|可(?:以)?取[件貨货]|(?:已|現已)(?:送|抵)?(?:達|达|到)(?:指定)?(?:超商|門市|门店|取件|自提|店|驛站|驿站|站點)|取件期限|前(?:至[^。，\n]{0,14})?(?:取件|取貨|領取|取货|领取)|請到店|ready for (?:pick[ -]?up|collection)|受取可能/i.test(text))return '待取件';
  if(/已送達|已送达|已投遞成功|投递成功|已交付|delivered to (?:you|your address)/i.test(text))return '已收件';
  if(/已出貨|已发货|運送中|已攬收|已揽收|派送中|配送中|已寄出|貨件已寄|寄送中|in transit|out for delivery|has shipped|発送済|配達中/i.test(text))return '配送中';
  if(/待出貨|尚未出貨|等待發貨|待发货|preparing to ship|出荷準備/i.test(text))return '待出貨';
  return null;
}
const suffix=s=>normalized(s).replace(/[^A-Za-z0-9]/g,'').toUpperCase().slice(-4);
function tails(text){
  const all=new Set();
  const pattern=/(?:運單|运单|貨件|寄件|快遞|快递|包裹|物流|托運|託運|查詢|配送|追蹤|包裹查詢|宅配)(?:單|单)?(?:編號|编号|號碼?|号码?|代碼|末碼|尾號|尾号)(?:末碼|尾號|尾号)?|tracking\s*(?:no\.?|number|#)|お問い合わせ伝票番号/gi;
  for(const mark of text.matchAll(pattern)){
    const token=text.slice(mark.index+mark[0].length).match(/^[ \t:#*•·-]{0,10}([a-z0-9-]{4,45})(?![a-z0-9-])/i)?.[1];
    const clean=token?.replaceAll('-','');
    if(!clean||!/\d/.test(clean)||clean.length<4)continue;
    if(clean.length>=8||/末碼|尾號|尾号/.test(mark[0]))
      all.add(suffix(clean));
  }
  return [...all];
}
export function parseParcel(input,current={},now=today()){
  const raw=normalized(input);
  if(!raw||raw.length>4096||!validDate(now))return {problem:'請貼上一則物流通知。'};
  const text=raw.replace(/(?:[a-z][\w+-]{1,20}:\/\/|www\.)[^\s，。]+/gi,' ');
  const names=known(text),numbers=tails(text);
  if(names.length>1||numbers.length>1)return {problem:'有多個物流商或單號，請一次貼一件。'};
  const carrier=names[0],number=numbers[0],saved=findCourier(current.carrier);
  if(number&&current.number&&suffix(current.number)!==number)
    return {problem:'單號末碼不同，請核對包裹。'};
  if(saved&&carrier&&saved.id!==carrier.id)
    return {problem:'物流商不同，請核對包裹。'};
  const state=stage(text);
  if(!state)return {problem:'這則通知的進度不明，請手動更新。'};
  if(current.state&&current.state!==state&&(!track(current.state)||delivery.indexOf(state)<delivery.indexOf(current.state)))
    return {problem:'通知比現有進度早或包裹已結束，請手動核對。'};
  const next={state};
  if(!current.carrier&&carrier)next.carrier=carrier.name;
  if(!current.number&&number)next.number=number;
  const ready=state==='待取件';
  const result=track(state)?deadline(text,now,ready):{};
  if(result.date)next.eta=result.date;
  else if(!track(state)||ready!==(current.state==='待取件'))next.eta=null;
  return {next,carrier:carrier?.name||null,number:number||null,unclear:!!result.unclear,
    matched:!!(number&&current.number),past:!!result.date&&result.date<now};
}
