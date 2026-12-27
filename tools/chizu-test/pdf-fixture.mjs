// 使用程式產生的測試文件。第二頁故意按欄而非按列繪製，不含真實銀行資料。
// 字型沒有內嵌 ToUnicode，讀取中文時必須透過本機 CMap。
const encoded=text=>Array.from(text,ch=>ch.charCodeAt(0).toString(16).padStart(4,'0')).join('');
const txt=(x,y,text,font='F1')=>{
  const value=font==='F1'?'('+text+')':'<'+encoded(text)+'>';
  return 'BT /'+font+' 11 Tf 1 0 0 1 '+x+' '+y+' Tm '+value+' Tj ET';
};
const sample=[
  txt(40,747,'日常儲蓄帳戶','F2'),
  txt(40,700,'交易日期','F2'),txt(164,700,'摘要','F2'),txt(307,700,'支出','F2'),
  txt(399,700,'存入','F2'),txt(493,700,'餘額','F2'),
  txt(40,672,'2026/12/02'),txt(164,672,'車票','F2'),txt(300,672,'145.00'),txt(485,672,'2,415.00'),
  txt(40,648,'2026/12/03'),txt(164,648,'零用錢','F2'),txt(390,648,'500.00'),txt(485,648,'2,915.00'),
  txt(40,624,'2026/12/04'),txt(164,624,'待核對','F2'),txt(300,624,'35.00'),txt(390,624,'120.00'),txt(485,624,'3,000.00')
].join('\n');
const more=[
  txt(40,739,'日常儲蓄帳戶','F2'),
  txt(40,700,'Date'),txt(40,672,'2026/12/06'),txt(40,648,'2026/12/07'),
  txt(164,700,'Description'),txt(164,672,'Book Shop'),txt(164,648,'Refund'),
  txt(330,700,'Amount'),txt(334,672,'-129.00'),txt(334,648,'+24.00'),
  txt(480,700,'Balance'),txt(485,672,'2,871.00'),txt(485,648,'2,895.00')
].join('\n');
const picture='0.9 0.6 0.3 rg 130 450 350 230 re f\n0.2 0.3 0.2 rg 165 530 130 11 re f';
export function billPDF(){
  const objects=[
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [6 0 R 8 0 R 10 0 R] /Count 3 >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Font /Subtype /Type0 /BaseFont /MSung-Light /Encoding /UniCNS-UTF16-H /DescendantFonts [5 0 R] >>',
    '<< /Type /Font /Subtype /CIDFontType0 /BaseFont /MSung-Light /CIDSystemInfo << /Registry (Adobe) /Ordering (CNS1) /Supplement 7 >> /DW 1000 >>'
  ];
  for(const page of [sample,more,picture]){
    objects.push('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents '+(objects.length+2)+' 0 R >>',
      '<< /Length '+page.length+' >>\nstream\n'+page+'\nendstream');
  }
  let raw='%PDF-1.7\n',table='xref\n0 '+(objects.length+1)+'\n0000000000 65535 f \n';
  for(const [i,obj] of objects.entries()){
    table+=String(raw.length).padStart(10,'0')+' 00000 n \n';
    raw+=(i+1)+' 0 obj\n'+obj+'\nendobj\n';
  }
  return Buffer.from(raw+table+'trailer\n<< /Size '+(objects.length+1)+' /Root 1 0 R >>\nstartxref\n'+raw.length+'\n%%EOF\n','ascii');
}
