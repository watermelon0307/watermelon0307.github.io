// 只有數值欄可計算。日期、尾端像時間的編號、= 開頭的店名一律保留原字串，方便再次匯入。
import {Book} from '../../calc/book.mjs';
import {rawOf} from '../../calc/input.mjs';
import {colName} from '../../calc/refs.mjs';

export function ledgerBook(sheets) {
  const book=new Book({sheets:sheets.map(({cells,heights,...spec})=>({
    freeze:{rows:1,cols:1},...spec,heights:{1:36,...heights},
    // Book 會把二維陣列中的字串當成鍵盤輸入，可能轉成數字、日期或算式。
    // 先用輸入層的文字前綴，連空白、全形符號、原本的單引號也能原樣保留。
    cells:cells.map(row=>row.map(v=>typeof v==='string'&&v!==''?"'"+v:rawOf(v)))
  }))});
  sheets.forEach(({cells},i)=>{
    const last=colName(cells[0].length-1);
    book.sheet(i).format('A1:'+last+'1',{b:1,color:'#613B13',bg:'#FFE59C',valign:'middle',border:{b:'thin #DAA357'}});
  });
  return book;
}
