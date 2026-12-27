import test from 'node:test';
import assert from 'node:assert/strict';
import {drives,filesAt,obtain,downloadLink} from '../../chizu/connect/cloud-catalog.mjs';

const [g,m,d]=drives;
test('Drive 資料夾、原生文件轉檔和帳單格式過濾',async()=>{
  const drive=async(path,args)=>({files:[
    {name:'資料夾',id:'folder',mimeType:'application/vnd.google-apps.folder'},
    {name:'試算表',id:'sheet',mimeType:'application/vnd.google-apps.spreadsheet'},
    {name:'活動.csv',id:'download',mimeType:'text/csv',size:25100000},
    {name:'文字',id:'text',mimeType:'application/vnd.google-apps.document'},
    {name:'沒有格式.exe',id:'bad'}],nextPageToken:'next'});
  const items=await filesAt(g,drive,{},'bill');
  assert.deepEqual(items.map(x=>x.title),['資料夾','試算表.xlsx','下一頁']);
  assert.equal((await filesAt(g,drive))[2].title,'文字.docx');
  await filesAt(g,async(_,q)=>{assert.ok(q.q.includes("'folder' in parents"));return {};},items[0]);
  const file=await obtain(g,async(path,q,options)=>{
    assert.equal(path,'/sheet/export');assert.ok(options.raw);assert.match(q.mimeType,/spreadsheetml/);
    return new Blob(['test']);
  },items[1]);
  assert.equal(file.name,'試算表.xlsx');
});
test('OneDrive 分頁和下載會檢查服務來源，網址不能夾帶帳密或指向其他服務',async()=>{
  const root=await filesAt(m,async()=>({value:[{name:'活動.pdf',id:'a',size:100}],
    '@odata.nextLink':'https://graph.microsoft.com/v1.0/me/drive/root/children?$skiptoken=next'}));
  assert.equal(root[1].more,'next');
  const first=await filesAt(m,async()=>({'@odata.nextLink':'https://example.org/?$skiptoken=not-microsoft'}));
  assert.equal(first.length,0);
  for(const link of ['https://sharepoint.com.fake.example/n','https://org:secret@files.sharepoint.com/u',
    'http://org.sharepoint.com/f','https://example.it/u','https://a.dropboxusercontent.com/d'])
    assert.throws(()=>downloadLink(link,'microsoft'));
  const next='https://tenant.sharepoint.com/download/u';
  const get=()=>({id:'a',name:'活動.pdf','@microsoft.graph.downloadUrl':next});
  const file=await obtain(m,get,root[0],(url,other)=>{assert.equal(url,next);assert.equal(other,undefined);return new Blob(['content']);});
  assert.equal(file.type,'application/pdf');
  await assert.rejects(()=>obtain(m,get,{...root[0],id:'changed'},()=>{}));
});
test('Dropbox 只在使用者按下後以檔案 ID 取得暫時連結，路徑不在請求內容',async()=>{
  const row={name:'圖片.jpg',id:'id:g1',size:1050,'.tag':'file'};
  const [file]=await filesAt(d,async(path,q,opts)=>{
    assert.equal(path,'list_folder');assert.equal(opts.post.recursive,false);
    return {entries:[row]};
  });
  const result=await obtain(d,(path,q,opts)=>{
    assert.equal(path,'get_temporary_link');assert.equal(opts.post.path,'id:g1');
    return {metadata:row,link:'https://dl.dropboxusercontent.com/temp'};
  },file,()=>new Blob(['photo']));
  assert.equal(result.type,'image/jpeg');
});
