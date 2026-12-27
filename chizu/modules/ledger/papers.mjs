// 一份版面和紙色同時用在手帳、預覽與輸出的圖片。座標以 820 單位的內頁寬度計。
export const papers=[
  ['oat','燕麥奶','#fffaf1','#382f28','#855c35','#eed8bb'],
  ['mint','薄荷茶','#f0faf5','#193d33','#14614f','#b3e1cc'],
  ['leaf','橄欖葉','#f2f6e8','#263f26','#42633e','#d1e1b1'],
  ['pearl','珍珠白','#fdfdfc','#33333a','#555963','#dfe3e6'],
  ['lake','湖水藍','#edf7fa','#153747','#27657c','#b5dcea'],
  ['sky','雨後晴空','#f2f6fe','#233451','#3b6093','#c3d4f6'],
  ['lilac','丁香紫','#f8f4fd','#3e3052','#73518f','#e2d4f4'],
  ['rose','玫瑰露','#fff5f7','#4e2837','#94465f','#f2cdd9'],
  ['fruit','杏桃橙','#fff6ed','#492f20','#9a471c','#f4d5b6'],
  ['sun','朝陽黃','#fffae3','#423619','#785d19','#f4df96'],
  ['ink','夜墨色','#182023','#f8f5ed','#b9d9d2','#334b4a'],
  ['sea','深海藍','#172539','#f1f6ff','#aad0fb','#344c6b']
].map(([id,name,bg,ink,tone,leaf])=>({id,name,bg,ink,tone,leaf}));
export const layouts=[
  ['list','日常清單','sans-serif',1,480],
  ['grid','雙欄拼貼','sans-serif',2,380],
  ['ticket','票根紀錄','monospace',1,560],
  ['film','底片相冊','sans-serif',3,240],
  ['postcard','旅行明信片','serif',2,340],
  ['letter','手寫信箋','serif',1,500],
  ['cover','封面故事','serif',3,246],
  ['pair','拍立得','sans-serif',2,415],
  ['strip','橫幅剪貼','sans-serif',1,280],
  ['stamps','郵票收藏','serif',4,200]
].map(([id,name,font,cols,height])=>({id,name,font,cols,height}));
export const paperOf=id=>papers.find(x=>x.id===id)||papers[0];
export const layoutOf=id=>layouts.find(x=>x.id===id)||layouts[0];
export function galleryFor(style,count){
  const {cols,height}=layoutOf(style);
  const cells=[];
  let y=0,i=0;
  if(count&&(style==='cover'||style==='postcard')){
    const h=style==='cover'?560:440;
    cells.push({x:0,y,w:820,h});i++;y+=h+20;
  }
  while(i<count){
    const w=(820-(cols-1)*20)/cols;
    for(let j=0;j<cols&&i<count;j++,i++)cells.push({x:j*(w+20),y,w,h:height});
    y+=height+20;
  }
  return {cells,height:y};
}
export function paperStyle(paper,style){
  const p=paperOf(paper),s=layoutOf(style);
  return {'--pg':p.bg,'--pg-text':p.ink,'--pg-accent':p.tone,'--pg-mark':p.leaf,'--pg-font':s.font};
}
export const walletShapes=[
  ['default','柔圓'],['compact','小圓角'],['print','印刷'],['line','細線'],['frame','邊框'],
  ['plain','留白'],['shadow','紙卡'],['round','圓潤'],['folder','頁籤']
].map(([id,name])=>({id,name}));
