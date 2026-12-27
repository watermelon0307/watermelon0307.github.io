// 費率試算與實際交易分開，已記在帳上的手續費不重複扣。
export const costs=[
  ['api','API 與模型'],['server','伺服器'],['storage','資料庫與儲存'],['domain','網域'],
  ['tts','語音生成'],['image','圖像生成'],['model3d','3D 生成'],['license','軟體授權'],
  ['platform','平台抽成'],['creator','創作者分潤'],['art','美術與素材'],['ads','宣傳與促銷'],['returns','銷售退款'],['other','其他成本']
].map(([v,label])=>({v,label}));
export const revenues=[
  ['member','會員營收'],['coins','虹幣銷售'],['shop','商品收入'],['service','服務與委託'],['partner','平台分潤'],['other','其他收入']
].map(([v,label])=>({v,label}));
export const usage=[
  ['model','模型或服務'],['input','輸入 Token'],['output','輸出 Token'],['cache','快取 Token'],['coins','虹幣用量']
];
export const costKind = o=>costs.find(x=>x.v===o.costKind)?.v || 'other';
export function usageData(o,income=false) {
  const r={costKind:costKind(o),model:String(o.model||'').trim().slice(0,80)};
  for(const name of ['feature','tier'])r[name]=String(o[name]||'').trim().slice(0,48);
  if(income)return {costKind:revenues.find(x=>x.v===o.costKind)?.v||'other',feature:r.feature,tier:r.tier};
  for (const [k] of usage.slice(1)){
    const n=Number(o[k]||0);
    if (!Number.isSafeInteger(n)||n<0) throw Error('用量請填零或正整數');
    r[k]=n;
  }
  return r;
}
export function estimate(o) {
  const data={};
  for(const k of ['sales','api','server','other','fee','users']) {
    const n=String(o[k]??'').trim();
    if(n && !/^(?:\d+\.?\d*|\.\d+)$/.test(n)) return null;
    data[k]=Number(n);
    if(!Number.isFinite(data[k]) || data[k]>Number.MAX_SAFE_INTEGER) return null;
  }
  const {sales,api,server,other,fee,users}=data;
  if(fee>100 || !Number.isSafeInteger(users)) return null;
  const commission=sales*fee/100, total=api+server+other+commission, net=sales-total;
  return { commission,total,net,margin:sales?net*100/sales:null,perUser:users?total/users:null };
}
