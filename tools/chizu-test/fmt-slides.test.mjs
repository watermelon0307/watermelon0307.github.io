import test from 'node:test';
import assert from 'node:assert/strict';
import {zip,unzip,toText} from '../../chizu/fmt/zip.mjs';
import {outline,design,deckThemes} from '../../chizu/fmt/deck.mjs';
import {pptxToText,readSlides} from '../../chizu/fmt/pptx-read.mjs';
import {toPPTX} from '../../chizu/fmt/pptx-write.mjs';
import {reportPresentation} from '../../chizu/modules/ledger/report-presentation.mjs';
import {readFile} from '../../chizu/modules/chat/files.mjs';
import {drives,filesAt} from '../../chizu/connect/cloud-catalog.mjs';

const source='# 給下次出遊的筆記\n小鎮\n## 買票時別忘了保留購買證明\n旅館 <訂房> & 交通費\n早班車\n## 看山\n氣象紀錄';
const draft=outline(source);
draft[1].layout='split';draft[2].layout='quote';
const doc=toPPTX(design(draft));

test('工作室簡報文字和向量物件都能編輯，含跨行標題與特殊字元',async()=>{
  const files=unzip(doc);
  const xml=toText(files['ppt/slides/slide1.xml']);
  assert.match(xml,/<a:cubicBezTo>/);
  assert.match(xml,/<p:txBody>/);
  assert.ok(Object.keys(files).every(k=>!/(media|oleObject|vba)/.test(k)));
  const rows=readSlides(doc);
  assert.equal(rows.length,3);
  assert.equal(rows[1].title,draft[1].title);
  assert.equal(rows[1].body,'旅館 <訂房> & 交通費\n早班車');
  assert.equal(rows[2].body,'氣象紀錄');
  const out=await readFile(new File([doc],'筆記.PPTX'));
  assert.equal(out.text,pptxToText(doc));
  assert.doesNotMatch(out.text,/CHIZU STUDIO/);
  const remote=await filesAt(drives[0],async()=>({files:[
    {name:'講義',id:'slides',mimeType:'application/vnd.google-apps.presentation'},
    {name:'回顧.pptx',id:'deck',mimeType:'application/octet-stream'}
  ]}));
  assert.deepEqual(remote.map(f=>f.title),['講義.pptx','回顧.pptx']);
});
test('依播放順序讀表格；忽略隱藏物件、隱藏頁、註解、外部關聯及未列入的舊頁',()=>{
  const files=unzip(doc);
  const main='ppt/presentation.xml',page='ppt/slides/slide3.xml';
  files[main]=toText(files[main]).replace('rId2','tmp').replace('rId4','rId2').replace('tmp','rId4')
    .replace(/<(\/?)p:/g,'<$1pr:').replace('xmlns:p=','xmlns:pr=');
  files['ppt/slides/slide2.xml']=toText(files['ppt/slides/slide2.xml']).replace('<p:sld ','<p:sld show="0" ');
  const body='秘密';
  const tx='<a:p><a:r><a:t>交通</a:t></a:r></a:p>';
  const table=`<p:graphicFrame><a:graphic><a:graphicData><a:tbl><a:tr>
    <a:tc><a:txBody>${tx}</a:txBody></a:tc><a:tc><a:txBody>${tx.replace('交通','45')}</a:txBody></a:tc>
    </a:tr></a:tbl></a:graphicData></a:graphic></p:graphicFrame>`;
  files[page]=toText(files[page]).replace('</p:spTree>',`${table}<p:grpSp><p:nvGrpSpPr><p:cNvPr hidden="1"/></p:nvGrpSpPr>
    <p:sp><p:txBody>${tx.replace('交通',body)}</p:txBody></p:sp></p:grpSp></p:spTree>`);
  files['ppt/notesSlides/notesSlide1.xml']=`<a:t>${body}</a:t>`;
  files['ppt/slides/slide17.xml']=files[page].replace('看山',body);
  const rows=readSlides(zip(files));
  assert.deepEqual(rows.map(s=>s.title),['看山','給下次出遊的筆記']);
  assert.match(rows[0].body,/交通 \| 45/);
  assert.doesNotMatch(JSON.stringify(rows),/秘密|早班車/);
  const rels='ppt/_rels/presentation.xml.rels';
  files[rels]=toText(files[rels]).replace('Id="rId4"','Id="rId4" TargetMode="External"');
  assert.throws(()=>readSlides(zip(files)),/索引/);
});
test('分頁保留尾端文字，超限與無效簡報有明確提示',()=>{
  const text='風'.repeat(600)+'最後一行';
  for(const p of deckThemes){
    const pages=design([{title:'長文',layout:'split',body:text}],{theme:p.id});
    assert.ok(pages.length>1);
    assert.equal(readSlides(toPPTX(pages,{theme:p.id})).map(s=>s.body).join('').replace(/\n/g,''),text);
    for(const page of pages)for(const s of page.shapes){
      assert.ok(s.x>=0&&s.y>=0&&s.x+s.w<=1281&&s.y+s.h<=721,s.text);
    }
  }
  assert.throws(()=>outline('文'.repeat(60001)),/太長/);
  assert.throws(()=>readSlides(zip({'other.xml':'<z/>'})),/索引/);
  assert.throws(()=>readSlides(new Uint8Array(27*1024*1024)),/25 MB/);
});
test('簡報使用率以百分比顯示一位小數，排行不誤標貨幣，原金額與匯出值不變',()=>{
  const t={title:'月度預算',range:'2026-12',columns:['分類','支出','使用率 (%)','幣別'],
    rows:[['購物',1250.25,75.142857,'CNY'],['餐飲',1680.08,92.361111,'CNY']]};
  const pages=readSlides(toPPTX(reportPresentation(t,1)));
  assert.equal(pages[1].title,'使用率 (%)');
  assert.match(pages[1].body,/0–100%/);
  assert.doesNotMatch(pages[1].body,/CNY/);
  assert.match(pages[1].body,/92\.4[\s\S]*75\.1/);
  assert.match(pages[2].body,/1,250\.25[\s\S]*75\.1/);
  assert.doesNotMatch(pages.map(p=>p.body).join(''),/75\.142857|92\.361111/);
  assert.equal(t.rows[0][2],75.142857);
});
test('簡報使用率與畫面一致，未用完保留空白，超額完整顯示，金額依最高值比較',()=>{
  function bars(top,bar=1){
    const t={title:'月度預算',range:'2026-12',columns:['分類','支出','使用率 (%)','幣別'],
      rows:[['購物',50,50,'CNY'],['餐飲',200,top,'CNY']]};
    const slides=reportPresentation(t,bar);
    const [track1,fill1,track2,fill2]=slides[1].shapes.filter(s=>s.kind==='rect'&&s.h===22);
    const body=readSlides(toPPTX(slides))[1].body;
    return {fractions:[fill1.w/track1.w,fill2.w/track2.w],body};
  }
  assert.deepEqual(bars(75).fractions,[.75,.5]);
  assert.deepEqual(bars(100).fractions,[1,.5]);
  const over=bars(125);
  assert.deepEqual(over.fractions,[1,.4]);
  assert.match(over.body,/0–125%/);
  const money=bars(75,0);
  assert.deepEqual(money.fractions,[1,.25]);
  assert.doesNotMatch(money.body,/%/);
});
test('報表不混排不同貨幣，分頁涵蓋所有列與數字，太大的表不省略',()=>{
  const t={title:'支出',range:'2026-01',columns:['商家','支出','幣別'],
    rows:Array.from({length:100},(_,i)=>['商店'+i,i+1,'CNY'])};
  const deck=reportPresentation(t,0,'rose');
  const pages=readSlides(toPPTX(deck,{theme:'rose'}));
  assert.ok(pages.length>=16);
  assert.match(pages[1].body,/商店99/);
  assert.match(pages.at(-1).body,/商店99/);
  assert.equal(pages.slice(2).map(s=>s.body).join('').match(/商店/g).length,100);
  assert.equal((pages[2].body.match(/CNY/g)||[]).length,1);
  assert.equal(reportPresentation({...t,rows:t.rows.slice(0,7)},0).length,3);
  const few=readSlides(toPPTX(reportPresentation({...t,rows:t.rows.slice(0,8)},0)));
  assert.equal(few.length,4);
  assert.equal(few.at(-1).body.match(/商店/g).length,4);
  t.rows[0][2]='TWD';
  assert.equal(reportPresentation(t,0).length,pages.length-1);
  t.rows[0][0]='字'.repeat(4000);
  assert.throws(()=>reportPresentation(t,0),/Excel/);
});
