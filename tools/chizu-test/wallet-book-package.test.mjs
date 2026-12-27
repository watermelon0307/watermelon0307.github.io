import test from 'node:test';
import assert from 'node:assert/strict';
import {makeBookFile,loadBookFile} from '../../chizu/modules/ledger/book-package.mjs';

const book={app:'chizu-ledger',v:1,book:{title:'兩人遠足',members:[{id:'a',name:'書'},{id:'b',name:'雨'}]},list:[{title:'小巴費用'}],gone:[]};
const pass='這是一組測試用的檔案密碼',date='2026-12-27';
const seal=(extra={})=>makeBookFile(book,date,{format:'sealed',pass,repeat:pass,...extra});
test('共同帳本的檔名、檔案內容都不公開名稱，每份獨立加密，改名後仍能讀',async()=>{
  const a=await seal(),b=await seal();
  assert.equal(a.name,'共同帳本-'+date+'.cbook');
  assert.notDeepEqual(await a.arrayBuffer(),await b.arrayBuffer());
  assert.doesNotMatch(await a.text(),/兩人遠足|小巴費用|chizu-ledger|檔案密碼/);
  const pkg=await loadBookFile(new File([a],'備份.bin'));
  assert.equal(pkg.value,undefined);
  await assert.rejects(pkg.open(''),/請先輸入/);
  await assert.rejects(pkg.open('錯誤的檔案密碼'),/密碼不對/);
  assert.deepEqual(await pkg.open(pass),book);
  const short=await loadBookFile(a.slice(0,-1));
  await assert.rejects(short.open(pass));
});
test('用戶明確選擇的 JSON 和舊交換檔都能預覽，格式錯誤不降級',async()=>{
  const f=await seal({format:'json'});
  assert.equal(f.name,'共同帳本-'+date+'.json');
  assert.deepEqual((await loadBookFile(f)).value,book);
  const old={...book};delete old.v;
  assert.deepEqual((await loadBookFile(new File(['\uFEFF',JSON.stringify(old)],'早期.json'))).value,old);
  await assert.rejects(loadBookFile(new File([f],'錯誤的檔案.cbook')),/不是共同帳本/);
  for(const j of [{...book,v:99},{app:'cheese-receipts',v:1},{}])
    await assert.rejects(loadBookFile(new Blob([JSON.stringify(j)])),/不是共同帳本/);
  await assert.rejects(loadBookFile({size:25*1024*1024}),/交換檔過大/);
});
test('不能輸出打不開的檔案，拒絕太短、未確認的密碼和過大的帳本',async()=>{
  await assert.rejects(seal({format:'wrong'}));
  await assert.rejects(seal({pass:' 1234567 '}),/至少 8 個字/);
  await assert.rejects(seal({repeat:'另一次輸入不一致'}),/密碼不同/);
  await assert.rejects(makeBookFile({...book,list:Array(20001)},date,{format:'json'}),/太大/);
});
