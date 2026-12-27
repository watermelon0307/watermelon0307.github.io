// 年度刊物的數字全部從本機統計帶入，模型只可以提供各段標題與短文。
import { escapeText } from '../../fmt/chars.mjs';

const E=x=>escapeText(String(x??''));
function safe(value,n){
  if(typeof value!=='string'||!value.trim()||value.length>n||/[\u0000-\u001f\u007f<>]|https?:|[\d０-９$€¥￥]/i.test(value))return '';
  return value.trim();
}
export function editorial(x,months){
  const title=safe(x?.title,32),intro=safe(x?.intro,180);
  if(!title||!intro||!Array.isArray(x?.pages))throw Error('這次的標題或文章格式不符，保留原稿。');
  const notes={};
  for(const entry of x.pages){
    const m=months.find(m=>m.month===entry?.month);
    const text=safe(entry?.copy,96);
    if(!m||!text||Object.hasOwn(notes,m.month))throw Error('這次的月份或短文不完整，保留原稿。');
    notes[m.month]=text;
  }
  if(x.pages.length!==months.length)throw Error('月份不齊，請保留原稿或自行編輯。');
  return {title,intro,notes};
}

export const stockEdition=data=>{
  const top=data.top[0];
  return {title:'日子的小小總和',intro:`${data.days} 天的記錄，留下 ${data.count} 筆收支。${top?'這段時間，支出最多的是'+top.label+'。':''}`,
    notes:Object.fromEntries(data.months.map(x=>[x.month,`記了 ${x.days} 天${x.top?'，以'+x.top+'支出最多':''}。`]))};
};

const inks={leaf:['#164e44','#e5f1e9','#c4dfcf'],dusk:['#453955','#ece7f3','#d4c6e0'],tea:['#793924','#f6e7dd','#edc6ad']};
export function magazineHTML(data,copy,theme='leaf'){
  const [ink,wash,accent]=inks[Object.hasOwn(inks,theme)?theme:'leaf'];
  const money=n=>E(data.currency)+' '+E(n.toLocaleString('zh-TW',{maximumFractionDigits:4}));
  const peak=Math.max(...data.months.map(x=>Math.abs(x.spent)),1);
  const metric=(label,n)=>`<div><small>${E(label)}</small><strong>${money(n)}</strong></div>`;
  const bars=Array.from({length:12},(_,i)=>{
    const x=data.months.find(m=>Number(m.month.slice(-2))===i+1);
    const h=x?Math.round(Math.abs(x.spent)*90/peak):0;
    return `<div>${x?`<b style="height:${Math.max(h,2)}%;opacity:${x.spent<0?'.4':'1'}"></b>`:'<span>–</span>'}<small>${i+1}</small></div>`;
  }).join('');
  const rank=data.top.map((x,i)=>`<li><i>0${i+1}</i><span>${E(x.label)}</span><b>${money(x.spent)}</b></li>`).join('');
  const issues=data.months.map(x=>`<article>
    <small>${E(x.month.slice(-2))} 月　/　${E(x.count)} 筆</small>
    <h3>${money(x.spent)}</h3>
    <div>收入　${money(x.income)}</div>
    <p>${E(copy.notes[x.month])}</p>
  </article>`).join('');
  return `<!doctype html><html lang="zh-Hant"><head><meta charset="UTF-8">
    <meta name="viewport" content="width=device-width,initial-scale=1">
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
    <title>${E(data.year)} · ${E(copy.title)}</title>
    <style>*{box-sizing:border-box}html{--ink:${ink};--wash:${wash};--accent:${accent};background:#f4f2eb}
      body{font:15px/1.7 system-ui,sans-serif;max-width:820px;margin:auto;color:var(--ink);background:#fffefa;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
      header,section,footer{padding:clamp(20px,5vw,48px)}
      header{background:var(--wash);border-top:7px solid var(--ink)}
      .rubric{display:flex;justify-content:space-between;align-items:baseline;border-bottom:1px solid var(--ink);padding-bottom:12px;letter-spacing:2px}
      .year{font:italic clamp(64px,18vw,148px)/1.08 Georgia,serif;margin:28px 0 0;letter-spacing:-.04em}
      h1,h2,h3{margin:0;font-family:Georgia,"Noto Serif TC",serif;line-height:1.3}
      h1{font-size:clamp(26px,6vw,42px);margin:8px 0 14px}h2{font-size:22px}h3{margin:10px 0 5px;font-size:22px}
      p{white-space:pre-line;margin:6px 0 0}small{font-size:12px}
      .stats,.list{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(170px,100%),1fr));gap:12px}
      .stats{border-top:1px solid var(--ink);padding-top:18px;margin-top:22px}.stats strong{display:block;font-size:19px}
      .plot{height:125px;display:flex;gap:4px;margin:14px 0 10px}.plot div{flex:1;display:flex;flex-direction:column;justify-content:end;text-align:center}.plot b{background:var(--ink);border-radius:4px 4px 0 0}
      ul{padding:0;margin:20px 0 0}li{display:flex;gap:10px;align-items:center;border-top:1px solid var(--accent);padding:8px 0}li span{flex:1}li b{text-align:right;max-width:50%}
      .list{grid-template-columns:repeat(auto-fit,minmax(min(214px,100%),1fr));margin-top:16px}
      article{padding:16px;border-radius:15px;background:var(--wash);break-inside:avoid}
      article div{font-size:13px}article p{border-top:1px solid var(--accent);padding-top:10px;font-size:14px}
      footer{border-top:1px solid var(--ink);font-size:12px}
      @media print{html,body{background:white}body{print-color-adjust:exact;-webkit-print-color-adjust:exact}header,section,footer{padding:15px}.year{font-size:80px}.chapters{break-before:page}.list{grid-template-columns:1fr 1fr}}
    </style></head><body>
    <header><div class="rubric"><small>CHIZHI MONEY</small><small>年度消費手帳</small></div>
    <div class="year">${E(data.year)}</div><h1>${E(copy.title)}</h1><p>${E(copy.intro)}</p>
    <div class="stats">${metric('收入',data.income)}${metric('支出',data.spent)}${metric('結餘',data.balance)}</div></header>
    <section><h2>各月支出</h2><div class="plot">${bars}</div><small>依支出絕對值繪製。淡色為退款多於支出，橫線表示沒有紀錄。</small>
    ${rank?`<ul>${rank}</ul>`:''}</section>
    <section class="chapters"><h2>月記</h2><div class="list">${issues}</div></section>
    <footer>${E(data.from)} – ${E(data.to)}　/　${E(data.currency)} · 個人可見收支，已扣除退款，略去帳戶間轉帳及私密與多人資料。
    ${data.missing?'缺匯率的 '+E(data.missing)+' 筆未計入金額。':''}</footer></body></html>`;
}
