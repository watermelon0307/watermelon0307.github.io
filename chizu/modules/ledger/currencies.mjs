// 常用幣別保留原本的名稱和符號。舊幣用於旅行舊帳，不自動假設匯率。
const priority = [['TWD','新台幣','$'],['JPY','日圓','¥'],['USD','美元','US$'],['EUR','歐元','€'],['KRW','韓元','₩'],['CNY','人民幣','CN¥'],['HKD','港幣','HK$'],['THB','泰銖','฿'],['SGD','新幣','S$'],['MYR','馬幣','RM'],['VND','越南盾','₫'],['GBP','英鎊','£'],['AUD','澳幣','A$'],['CAD','加幣','C$']];
const codes = 'AED AFN ALL AMD AOA ARS AWG AZN BAM BBD BDT BHD BIF BMD BND BOB BRL BSD BTN BWP BYN BZD CDF CHF CLP COP CRC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB FJD FKP GEL GHS GIP GMD GNF GTQ GYD HNL HTG HUF IDR ILS INR IQD IRR ISK JMD JOD KES KGS KHR KMF KPW KWD KYD KZT LAK LBP LKR LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MZN NAD NGN NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG SEK SHP SLE SOS SRD SSP STN SVC SYP SZL TJS TMT TND TOP TRY TTD TZS UAH UGX UYU UZS VES VUV WST XAF XCD XCG XDR XOF XPF YER ZAR ZMW ZWG'.split(' ');
const historical = 'ANG ATS BEF BGN BYR CUC CYP DEM EEK ESP FIM FRF GRD HRK IEP ITL LTL LUF LVL MTL NLG PTE ROL SIT SKK SLL TRL VEF ZMK ZWL'.split(' ');
const names=typeof Intl.DisplayNames==='function'?new Intl.DisplayNames(['zh-Hant-TW'],{type:'currency'}):null;
const currency=(id,old=false)=>{
  const local=names?.of(id);
  return {id,name:[local!==id?local:'',id,old?'舊幣':''].filter(Boolean).join(' '),sign:id+' ',old};
};
export const currencies=[...priority.map(([id,name,sign])=>({id,name,sign})),...codes.map(id=>currency(id)),...historical.map(id=>currency(id,true))];
export const currencyIndex=new Map(currencies.map(c=>[c.id,c]));
export const digits=cur=>/^(TWD|BIF|CLP|DJF|GNF|ISK|JPY|KMF|KRW|PYG|RWF|UGX|VND|VUV|XAF|XOF|XPF)$|^pt:/.test(cur)?0:/^(BHD|IQD|JOD|KWD|LYD|OMR|TND)$/.test(cur)?3:2;
export const rounded=(n,cur)=>{
  const scale=10**digits(cur);
  return Math.sign(n)*Math.round((Math.abs(n)+Number.EPSILON)*scale)/scale;
};
const alias={RMB:'CNY','CN¥':'CNY','JP¥':'JPY',CNH:'CNY','人民幣':'CNY','人民币':'CNY','新台幣':'TWD','新臺幣':'TWD','台幣':'TWD','NT$':'TWD',NTD:'TWD','美元':'USD','美金':'USD','US$':'USD','日圓':'JPY','日元':'JPY','港幣':'HKD','HK$':'HKD','韓元':'KRW','歐元':'EUR','€':'EUR','£':'GBP','₩':'KRW'};
export const resolveCurrency=s=>{
  const key=String(s||'').trim().normalize('NFKC').toUpperCase();
  return currencyIndex.has(key)?key:Object.hasOwn(alias,key)?alias[key]:null;
};
