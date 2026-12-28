// 金額保留數值型別，不把使用者的名稱當作公式。單位和篩選期間另列在說明分頁。
import {download} from '../../core/ui.mjs';
import {escapeText} from '../../fmt/chars.mjs';
import {me} from '../../core/account.mjs';
import {analyze,reportTable} from './analytics.mjs';
import {columnName,cell} from './report-kit.mjs';
import {digits} from './currencies.mjs';
import {base} from './data.mjs';
import {colName} from '../../calc/refs.mjs';

const esc=x=>escapeText(String(x??''));
const formats=['xlsx','pdf','json','pptx'];
const xlsx='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export async function reportBook(t){
  const {ledgerBook}=await import('./export-sheet.mjs');
  const matrix=[t.columns,...t.rows];
  const intro=[['CHEESE MONEY','報表說明'],['名稱',t.title],['期間',t.range],['資料筆數',t.rows.length],
    ['統計方式',t.description],...(t.warning?[['注意事項',t.warning]]:[])];
  const widths=Object.fromEntries(t.columns.map((label,i)=>[colName(i),i===0?236:i===t.columns.length-1?90:146]));
  const book=ledgerBook([
    {name:'報表',cells:matrix,widths},
    {name:'說明',cells:intro,widths:{A:150,B:530},heights:{5:68,6:68}}
  ]);
  const data=book.sheet(0);
  t.columns.forEach((label,i)=>{
    const col=colName(i);
    if(i===t.columns.length-1){
      data.format(col+'1:'+col+matrix.length,{align:'center'});
      return;
    }
    if(t.rows.some(row=>typeof row[i]==='number'))data.format(col+'1',{align:'right'});
    // 百分比已乘過 100。只改顯示小數位，保留每格可運算的六位精度。
    if(t.rows.length&&label.endsWith(' (%)'))data.format(col+'2:'+col+matrix.length,{num:'0.0'});
  });
  const sheet=book.sheet(1);
  sheet.format('A2:A'+intro.length,{b:1,bg:'#FFF8E5'});
  sheet.format('B2:B'+intro.length,{wrap:1,valign:'middle'});
  return book;
}
export function reportPage(r){
  const head=[r.name,...r.cols.map(columnName),'幣別'];
  return `<style>
    .money-print{color:#392811;font-size:10pt;font-variant-numeric:tabular-nums}
    .money-print .brand{letter-spacing:.16em;color:#81510b;font-size:8pt;font-weight:700}
    .money-print h1{margin:3mm 0 2mm;font-size:20pt}
    .money-print p{font-size:10pt;margin:0 0 3mm}
    .money-print .desc{color:#694c2f;border-top:2pt solid #efbc57;padding-top:3mm}
    .money-print table{table-layout:fixed;width:100%;border-collapse:collapse;font-size:9.5pt}
    .money-print th,.money-print td{border:0;border-bottom:.6pt solid #ded5c1;text-align:right;overflow-wrap:anywhere;padding:2.5mm 1.8mm}
    .money-print th{background:#ffefc1;color:#724510;border-top:1pt solid #e0a744}
    .money-print th:first-child,.money-print td:first-child{width:26%;text-align:left}
    .money-print tr{break-inside:avoid}
    .money-print tbody tr:nth-child(even){background:#fffcf3}
    .money-print .note{color:#884003}
  </style><section class="money-print"><div class="brand">CHEESE MONEY</div>
    <h1>${esc(r.title)}</h1><p>${esc(r.range)} · ${r.lines.length} 項</p><p class="desc">${esc(r.hint)}</p>
    ${r.warning?`<p class="note">${esc(r.warning)}</p>`:''}
    <table><thead><tr>${head.map(c=>`<th scope="col">${esc(c)}</th>`).join('')}</tr></thead><tbody>
      ${r.lines.map(l=>`<tr><td>${esc(l.label)}</td>${r.cols.map((c,i)=>{
        const n=l.values[i];
        const v=c.endsWith('$')&&typeof n==='number'&&Number.isFinite(n)?
          n.toLocaleString('zh-TW',{maximumFractionDigits:digits(l.currency)}):cell(c,n,l.currency);
        return `<td>${esc(v)}</td>`;
      }).join('')}<td>${esc(l.currency)}</td></tr>`).join('')}
    </tbody></table></section>`;
}
export async function exportResult({id,q,format,expected,owner,unit,active,theme}){
  if(!formats.includes(format))throw Error('不支援的格式');
  const verify=()=>{
    if(!active()||me.peek().id!==owner||unit!==base()||JSON.stringify(analyze(id,q))!==expected)
      throw Error('報表或權限已變動，請重新確認後再匯出。');
  };
  verify();
  const r=JSON.parse(expected);
  if(!r.lines.length)throw Error('沒有符合條件的紀錄。');
  const name=r.title+'-'+r.range;
  if(format==='pdf'){
    const {printHTML}=await import('../../fmt/print.mjs');
    verify();
    return printHTML(reportPage(r),r.title,{margin:'narrow',landscape:r.cols.length>4,verify});
  }
  const t=reportTable(r);
  if(format==='pptx'){
    const [{toPPTX,pptxType},{reportPresentation}]=await Promise.all([
      import('../../fmt/pptx-write.mjs'),import('./report-presentation.mjs')
    ]);
    verify();
    const bytes=toPPTX(reportPresentation(t,r.bar,theme),{theme});
    verify();
    download(bytes,name+'.pptx',pptxType);
  }else if(format==='xlsx'){
    const [{toXLSX},book]=await Promise.all([import('../../calc/xlsx-write.mjs'),reportBook(t)]);
    const bytes=toXLSX(book,{printSheets:[{landscape:t.columns.length>=5,repeatHeader:true},{}]});
    verify();
    download(new Blob([bytes],{type:xlsx}),name+'.xlsx');
  }else{
    verify();
    download(JSON.stringify(t,null,2),name+'.json','application/json;charset=utf-8');
  }
}
