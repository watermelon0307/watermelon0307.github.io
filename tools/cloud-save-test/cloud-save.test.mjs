// 雲端存檔：金鑰只留在這台（yw-cloud-save.js 的 EXCL／SECRET、lsExport、lsApply）
// 從 yw-cloud-save.js 原樣切出那幾個函式，放進 vm 用假的 localStorage 跑，不是另外寫一份。
// 用法：node tools/cloud-save-test/cloud-save.test.mjs [要測的檔案，預設 yw-cloud-save.js]
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const file = process.argv[2] ? path.resolve(process.argv[2]) : path.join(ROOT, 'yw-cloud-save.js');
const src = fs.readFileSync(file, 'utf8');

function cut(re, name) { const m = src.match(re); if (!m) throw new Error('在 ' + file + ' 找不到 ' + name); return m[0]; }
const vault = fs.readFileSync(path.join(ROOT,'os/mcp-vault.js'),'utf8');
const inspect = vault.match(/^  function inspectUrl\(raw\) \{[\s\S]*?^  \}$/m)?.[0];
assert.ok(inspect,'承接實際憑證庫的網址規則');
const parts = [
  inspect, 'W.WMCPVault = {inspectUrl};',
  cut(/^ {2}const EXCL = .*$/m, 'EXCL'),
  cut(/^ {2}const SHARED_FALLBACK = .*$/m, 'SHARED_FALLBACK'),
  (src.match(/^ {2}const SECRET = \{[\s\S]*?^ {2}\};$/m) || ['const SECRET = {};'])[0],
  cut(/^ {2}function isShared\(k\)[\s\S]*?^ {2}function lsApply\(o\) \{[\s\S]*?^ {2}\}$/m, 'isShared … lsApply'),
];

function make(init, failSet = () => false) {
  const store = new Map(Object.entries(init || {}));
  const localStorage = {
    get length() { return store.size; },
    key(i) { return [...store.keys()][i] ?? null; },
    getItem(k) { return store.has(k) ? store.get(k) : null; },
    setItem(k, v) { if (failSet(k, v)) throw new Error("quota"); store.set(k, String(v)); },
    removeItem(k) { store.delete(k); },
  };
  const ctx = vm.createContext({ localStorage, W: {}, JSON, Object, Map, Array, String, URL, URLSearchParams });
  vm.runInContext(parts.join('\n') + `
    function mkErr(code) { return Object.assign(new Error(code), {code}); }
    function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
    function lsSet(k, v) { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } }
    function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }
    this.api = { lsExport: lsExport, lsApply: lsApply };`, ctx);
  return { store, ...ctx.api, localStorage, W:ctx.W, withVault(){
    delete ctx.W.WMCPVault;
    ctx.window=ctx.W
    ctx.W.addEventListener=()=>{}
    ctx.TextEncoder=TextEncoder
    ctx.TextDecoder=TextDecoder
    vm.runInContext(vault,ctx)
    return ctx.W.WMCPVault
  } };
}
const J = JSON.stringify;
const P = (s) => JSON.parse(s);

{
  const offered='warmth.hint.chat.offered.v1',dismissed='warmth.hint.chat.v1';
  const local=make({[offered]:'1',[dismissed]:'120'});
  assert.deepEqual({...local.lsExport()},{[dismissed]:'120'});
  const undo=local.lsApply({[offered]:'0',[dismissed]:'300'});
  assert.equal(local.store.get(offered),'1');
  assert.equal(local.store.get(dismissed),'300');
  undo();
  assert.equal(local.store.get(offered),'1');
  assert.equal(local.store.get(dismissed),'120');
  const fresh=make({});
  fresh.lsApply({[offered]:'1'});
  assert.equal(fresh.store.has(offered),false);
  console.log('✓ 首頁聊天提示只在這台裝置記錄曝光，使用者明確關閉的設定仍能同步');
}

{
  const key='warmth.workspace.v1', bak=key+'.bak';
  const pin={type:'todo',ref:'one',at:123}, second={type:'note',ref:'two',at:456};
  const source={v:1,pins:[{...pin,private:'foreign pin'},second],scratch:'foreign memo',
    layout:{hidden:['files']},unknown:{text:'foreign field'},updatedAt:789};
  const sourceExtras={[bak]:'foreign backup',[key+'.draft']:'foreign draft','warmth.workspace.v2':'future',
    ['acct:u-other:'+key]:'other account',['idn:other:'+key]:'other profile'};
  const legacy={[key]:J(source),...sourceExtras};
  const a=make(legacy);
  const portable={[key]:J({v:1,pins:[pin,second]})};
  assert.deepEqual({...a.lsExport()},portable);
  a.store.set(key,J({...source,scratch:'edit',updatedAt:999,layout:{hidden:[]}}));
  assert.deepEqual({...a.lsExport()},portable);
  const own={v:1,pins:[{...pin,at:44,private:'local only'}],scratch:'local memo',
    layout:{hidden:['mood']},unknown:{text:'local field'},updatedAt:100};
  const b=make({[key]:J(own),[bak]:'my backup'});
  const undo=b.lsApply(legacy);
  const merged={...own,pins:[{...pin,private:'local only'},second]};
  assert.deepEqual(P(b.store.get(key)),merged);
  assert.deepEqual({...b.lsExport()},portable);
  assert.equal(b.store.get(bak),'my backup');
  assert.equal(b.store.size,2);
  undo();
  assert.equal(b.store.get(key),J(own));
  b.lsApply({});
  assert.equal(b.store.get(key),J(own));
  const scratchOnly={[key]:J({...source,pins:[]})};
  assert.deepEqual({...make(scratchOnly).lsExport()},{});
  b.lsApply(scratchOnly);
  assert.equal(b.store.get(key),J(own));
  const cleared={[key]:J({v:1,pins:[]})};
  b.lsApply(cleared);
  assert.deepEqual(P(b.store.get(key)),{...own,pins:[],pinsCleared:true});
  assert.deepEqual({...b.lsExport()},cleared);
  const roll=b.lsApply(portable);
  assert.equal(P(b.store.get(key)).pinsCleared,undefined);
  b.store.set(key,J({...P(b.store.get(key)),scratch:'local change'}));
  roll();
  assert.deepEqual(P(b.store.get(key)),{...own,pins:[],pinsCleared:true,scratch:'local change'});
  console.log('✓ 首次只寫隨手記或隱藏區塊不會清空別台的釘選，主動取消最後一項可以同步');
  const fresh=make({});
  fresh.lsApply(legacy);
  assert.equal(fresh.store.size,1);
  assert.deepEqual(P(fresh.store.get(key)),{v:1,pins:[pin,second],scratch:'',layout:{hidden:[]},updatedAt:0});
  console.log('✓ 工作空間只同步釘選。舊資料的隨手記、排版、備份與額外欄位不進入另一台裝置');

  const broken=['{bad','null',J({...source,v:2}),J({v:1}),J({v:1,pins:[null]}),
    J({v:1,pins:[pin,pin]}),J({v:1,pins:[{...pin,ref:52}]}),J({v:1,pins:[{...pin,type:'other'}]}),
    J({v:1,pins:Array.from({length:25},(_,i)=>({...pin,ref:String(i)}))})];
  for(const value of broken){
    const local=make({[key]:value,[bak]:'earlier'});
    assert.deepEqual({...local.lsExport()},{});
    local.lsApply(legacy);
    assert.equal(local.store.get(key),value);
    assert.equal(local.store.get(bak),'earlier');
    const peer=make({[key]:J(own)});
    peer.lsApply({[key]:value});
    assert.equal(peer.store.get(key),J(own));
  }
  const alias=make({[key]:J({v:1,pins:[{...pin,at:'not a time'}]})});
  assert.deepEqual(P(alias.lsExport()[key]),{v:1,pins:[{type:pin.type,ref:pin.ref}]});
  console.log('✓ 損壞、未支援、重複或超量釘選不覆蓋本機存檔，釘選時間只能是數字');

  for(const initial of [undefined,J(own)]){
    const device=make(initial?{[key]:initial}:{});
    const rollback=device.lsApply({[key]:J({v:1,pins:[second]})});
    const newer={...P(device.store.get(key)),scratch:'edited during restore',layout:{hidden:['todos']}};
    device.store.set(key,J(newer));
    rollback();
    assert.deepEqual(P(device.store.get(key)),{...newer,pins:initial?own.pins:[]});
  }
  for(const current of [null,'{bad',J({...own,pins:[second]})]){
    const device=make({[key]:J(own)});
    const rollback=device.lsApply(legacy);
    if(current===null) device.store.delete(key); else device.store.set(key,current);
    rollback();
    assert.equal(device.store.get(key)??null,current);
  }
  const fault=make({'warmth.theme':'original',[key]:J(own)});
  const retry=fault.lsApply({'warmth.theme':'incoming',...portable});
  const get=fault.localStorage.getItem;
  fault.localStorage.getItem=k=>{ if(k===key)throw Error('read failed'); return get(k); };
  assert.throws(retry,e=>e.code==='SAVE_LOCAL');
  assert.equal(fault.store.get('warmth.theme'),'original');
  const quota=make({[key]:J(own)},k=>k==='warmth.theme');
  assert.throws(()=>quota.lsApply({...legacy,'warmth.theme':'test'}));
  assert.equal(quota.store.get(key),J(own));
  console.log('✓ 還原中斷會撤回剛套用的釘選，保留期間新增的隨手記、排版和其他分頁的釘選變更');
}

// 這台：填過金鑰的設定＋一般設定＋共用的登入狀態
const SECRETS = ['sk-mcp-AAA', 'AIzaFAKEocrKEY', 'music-secret-0123456789', 'ncm-pass-XYZ', 'sk-mcp-BBB', 'sing-pass-0123456789'];
const mine = {
  'warmth.membership.v1': J({userId:'one',ownApi:true}),
  'warmth.connect.servers': J([{ id: 'a', name: 'A', url: 'https://a.example/mcp', auth: 'sk-mcp-AAA', on: true }, { id: 'b', name: 'B', url: 'https://b.example/mcp', on: false }, null]),
  'warmth.ocr': J({ v: 2, when: 'tap', mode: 'key', key: 'AIzaFAKEocrKEY', engine: 'vision', model: '', local: true, server: '' }),
  'warmth.ncm.cloud': J({ base: 'https://music.example', token: 'music-secret-0123456789' }),
  'warmth.ncm.auth': 'ncm-pass-XYZ',
  'warmth.sing.server': J({ url: 'https://pc.example.ts.net/sing', token: 'sing-pass-0123456789' }),
  'warmth.theme': 'star-glass',
  'yowen_supabase_auth_v1': '{"access_token":"jwt"}',
};

// 1. 上傳的內容不含任何金鑰；設定本身還在
{
  const d = make(mine), out = d.lsExport(), text = J(out);
  for (const s of SECRETS) assert.ok(!text.includes(s), '上傳的存檔不該有金鑰：' + s);
  assert.equal(out['warmth.theme'], 'star-glass', '一般設定照樣上傳');
  assert.ok(!('warmth.ncm.auth' in out), '網易雲登入通行證整個不上傳');
  assert.ok(!('yowen_supabase_auth_v1' in out), '登入狀態本來就不上傳（共用的 key）');
  assert.equal(out['warmth.membership.v1'],undefined);
  assert.deepEqual(P(out['warmth.connect.servers']), [{ id: 'a', name: 'A', url: 'https://a.example/mcp', on: true }, { id: 'b', name: 'B', url: 'https://b.example/mcp', on: false }, null], 'MCP Server 清單照樣同步，只拿掉 auth');
  assert.deepEqual(P(out['warmth.ocr']), { v: 2, when: 'tap', mode: 'key', engine: 'vision', model: '', local: true, server: '' }, '讀字設定照樣同步，只拿掉 key');
  assert.deepEqual(P(out['warmth.ncm.cloud']), { base: 'https://music.example' }, '雲端播放器網址照樣同步，只拿掉 token');
  assert.deepEqual(P(out['warmth.sing.server']), { url: 'https://pc.example.ts.net/sing' }, '唱歌服務網址照樣同步，只拿掉服務密碼');
  assert.equal(d.store.get('warmth.ocr'), mine['warmth.ocr'], '上傳不會改到這台的值');
}

// 2. 取回別台（新版）的存檔：設定換成雲端的，金鑰保留這台的
{
  const d = make(mine);
  d.lsApply({
    'warmth.connect.servers': J([{ id: 'a', name: 'A2', url: 'https://a.example/mcp', on: false }, { id: 'c', name: 'C', url: 'https://c.example/mcp', on: true }]),
    'warmth.ocr': J({ v: 2, when: 'need', mode: 'auto', engine: 'vision', model: '', local: true, server: '' }),
    'warmth.ncm.cloud': J({ base: 'https://music2.example' }),
    'warmth.sing.server': J({ url: 'https://pc2.example.ts.net/sing' }),
    'warmth.theme': 'paper',
  });
  assert.deepEqual(P(d.store.get('warmth.connect.servers')), [{ id: 'a', name: 'A2', url: 'https://a.example/mcp', on: false, auth: 'sk-mcp-AAA' }, { id: 'c', name: 'C', url: 'https://c.example/mcp', on: false }], 'MCP：照 id 補回這台的 auth；別台刪掉的 b 跟著刪，新的 c 沒有金鑰（要重新填）');
  assert.equal(P(d.store.get('warmth.ocr')).key, 'AIzaFAKEocrKEY', '讀字金鑰保留這台的');
  assert.equal(P(d.store.get('warmth.ocr')).when, 'need', '讀字設定換成雲端的');
  assert.deepEqual(P(d.store.get('warmth.ncm.cloud')), { base: 'https://music2.example' }, '播放器改連另一台主機，不轉交本機金鑰');
  assert.equal(d.store.get('warmth.ncm.auth'), 'ncm-pass-XYZ', '網易雲通行證不受取回影響');
  assert.deepEqual(P(d.store.get('warmth.sing.server')), { url: 'https://pc2.example.ts.net/sing' }, '唱歌服務改連另一台主機，不轉交本機密碼');
  assert.equal(d.store.get('warmth.theme'), 'paper');
  // 取回之後馬上再算一次上傳內容：要跟雲端那份一樣（不會因為補回金鑰就以為這台又改了）
  const again = d.lsExport();
  assert.deepEqual(P(again['warmth.connect.servers']), [{ id: 'a', name: 'A2', url: 'https://a.example/mcp', on: false }, { id: 'c', name: 'C', url: 'https://c.example/mcp', on: false }]);
  assert.deepEqual(P(again['warmth.ncm.cloud']), { base: 'https://music2.example' });
}

// 3. 取回舊版上傳、還帶著金鑰的存檔：雲端的金鑰一律不用；這台沒有就留空
{
  const d = make({ 'warmth.theme': 'x' });
  d.lsApply({
    'warmth.connect.servers': J([{ id: 'a', url: 'https://a.example/mcp', auth: 'sk-mcp-BBB' }]),
    'warmth.ocr': J({ mode: 'key', key: 'AIzaFAKEocrKEY' }),
    'warmth.ncm.cloud': J({ base: 'https://music.example', token: 'music-secret-0123456789' }),
    'warmth.ncm.auth': 'ncm-pass-XYZ',
  });
  const text = J(Object.fromEntries(d.store));
  for (const s of SECRETS) assert.ok(!text.includes(s), '雲端的金鑰不寫進這台：' + s);
  assert.deepEqual(P(d.store.get('warmth.connect.servers')), [{ id: 'a', url: 'https://a.example/mcp' }]);
  assert.ok(!d.store.has('warmth.ncm.auth'));
  // 這台自己有金鑰時，用這台的，不用雲端舊的那把
  const e = make(mine);
  e.lsApply({ 'warmth.connect.servers': J([{ id: 'a', url: 'https://a.example/mcp', auth: 'sk-mcp-BBB' }]) });
  assert.equal(P(e.store.get('warmth.connect.servers'))[0].auth, 'sk-mcp-AAA');
}

// 3b. HTTP 工具：定義跟著走、金鑰不走；定義在別台被改過時，不沿用這台給過角色的自動授權（綁在 connectionId 上）
{
  const row = (o) => ({ id: 'h', name: 'H', url: 'https://h.example/', transport: 'rest', via: 'direct', authType: 'header', authName: 'X-Token', rest: [{ name: 'get_a', method: 'GET', template: '/a' }], on: true, ...o });
  const d = make({ ...mine, 'warmth.connect.servers': J([row({ auth: 'sk-mcp-AAA', connectionId: 'c1', tools: [{ name: 'get_a' }] })]) });
  const up = P(d.lsExport()['warmth.connect.servers']);
  assert.deepEqual(up, [row()]);
  d.lsApply({ 'warmth.connect.servers': J([row()]) });
  assert.deepEqual([P(d.store.get('warmth.connect.servers'))[0].auth, P(d.store.get('warmth.connect.servers'))[0].connectionId], ['sk-mcp-AAA', 'c1']);
  d.lsApply({ 'warmth.connect.servers': J([row({ rest: [{ name: 'get_a', method: 'GET', template: '/b' }] })]) });
  assert.deepEqual([P(d.store.get('warmth.connect.servers'))[0].auth, P(d.store.get('warmth.connect.servers'))[0].connectionId], ['sk-mcp-AAA', undefined]);
  d.lsApply({ 'warmth.connect.servers': J([row({ authName: 'X-Other' })]) });
  assert.equal(P(d.store.get('warmth.connect.servers'))[0].auth, undefined, '金鑰要放的位置變了就要重填');
}

// 4. 雲端那份沒有這個設定＝別台刪了：這台跟著刪（原本的規則）；網易雲通行證不動
{
  const d = make(mine);
  d.lsApply({ 'warmth.theme': 'star-glass' });
  assert.ok(!d.store.has('warmth.connect.servers'));
  assert.ok(!d.store.has('warmth.ocr'));
  assert.equal(d.store.get('warmth.ncm.auth'), 'ncm-pass-XYZ');
  assert.equal(d.store.get('yowen_supabase_auth_v1'), mine['yowen_supabase_auth_v1'], '共用的登入狀態不受影響');
}

// 舊頁面離線更新中，尚未載入憑證模組。不能把空清單當成使用者刪除伺服器。
{
  const key='warmth.connect.servers';
  for (const raw of [key,'warmth.local.mcp-account.owner.'+key]) {
    const d=make({[raw]:'[]'});
    delete d.W.WMCPVault;
    assert.throws(()=>d.lsExport(),e=>e.code==='SAVE_LOCAL');
    assert.throws(()=>d.lsApply({}),e=>e.code==='SAVE_LOCAL');
    assert.equal(d.store.get(raw),'[]');
  }
  const d=make({'warmth.notes':'stay'});
  delete d.W.WMCPVault;
  assert.throws(()=>d.lsApply({[key]:'[]'}),e=>e.code==='SAVE_LOCAL');
  assert.equal(d.store.get('warmth.notes'),'stay');
}

// 5. 壞掉的值：不上傳、也不拿來蓋掉這台的
{
  const d = make({ 'warmth.ocr': '{broken', 'warmth.connect.servers': J({ not: 'a list' }) });
  const out = d.lsExport();
  assert.ok(!('warmth.ocr' in out) && !('warmth.connect.servers' in out), '解不開、格式不對的設定不上傳');
  const e = make(mine);
  e.lsApply({ 'warmth.ocr': '{broken', 'warmth.connect.servers': J(mine['warmth.connect.servers']), 'warmth.ncm.cloud': J({ base: 'https://music.example' }) });
  assert.equal(e.store.get('warmth.ocr'), mine['warmth.ocr'], '雲端那份壞了：保留這台的');
}

// 6. MCP 的網址金鑰和工作階段都只留在本機。舊存檔帶來的值也不採用。
{
  const key = 'warmth.connect.servers';
  const base = 'https://mcp.didichuxing.com/mcp-servers?key=';
  const local = { id: 'didi', url: base + 'my%2Bkey%26a%3Db', session: 'local-session', via: 'relay', name: '滴滴' };
  const other = { id: 'other', url: 'https://user:pass@maps.example/mcp?AK=A&lang=zh&%61k=B&ak=C&API_KEY=D&access_token=E#token=F', auth: 'local-auth' };
  const d = make({ [key]: J([local, other]) });
  const out = d.lsExport();
  assert.deepEqual(P(out[key]), [
    { id: 'didi', url: base, via: 'relay', name: '滴滴' },
    { id: 'other', url: 'https://maps.example/mcp?AK=&lang=zh&ak=&ak=&API_KEY=&access_token=' },
  ]);
  assert.deepEqual(P(d.store.get(key)), [local, other], '上傳不改本機網址');
  d.lsApply(out);
  assert.deepEqual(P(d.store.get(key)), [local, other], '相同端點沿用本機原始網址與工作階段');
  assert.equal(d.lsExport()[key], out[key], '遮蔽後的雲端存檔穩定不變');

  const older = { [key]: J([{ ...local, name: '出行', url: base + 'remote-key', auth: 'remote-auth', session: 'remote-session' }]) };
  d.lsApply(older);
  assert.deepEqual(P(d.store.get(key)), [{ ...local, name: '出行' }]);
  const fresh = make();
  fresh.lsApply(older);
  assert.deepEqual(P(fresh.store.get(key)), [{ id: 'didi', url: base, via: 'relay', name: '出行' }]);
}

// 7. 換了 id、主機、路徑、一般參數或傳輸方式，都不能沿用原憑證。
{
  const key = 'warmth.connect.servers';
  const s = { id: 'service', url: 'https://server.example/mcp?tenant=a&key=', via: 'direct', transport: 'http' };
  for (const changed of [
    { id: 'different' }, { url: 'https://other.example/mcp?tenant=a&key=' },
    { url: 'https://server.example/other?tenant=a&key=' }, { url: 'https://server.example/mcp?tenant=b&key=' },
    { via: 'relay' }, { transport: 'sse' }, { protocol: 'auto' }, { marketId: 'other' },
  ]) {
    const d = make({ [key]: J([{ ...s, url: s.url + 'local-key', auth: 'local-auth', session: 'local-session' }]) });
    const update = { ...s, ...changed };
    d.lsApply({ [key]: J([{ ...update, url: update.url + 'remote-key', auth: 'remote-auth', session: 'remote-session' }]) });
    assert.deepEqual(P(d.store.get(key)), [update]);
  }
}

// 音樂與唱歌支援公開網址同步。只有同一個端點可取回原機憑證。
for (const [key, field] of [['warmth.ncm.cloud', 'base'], ['warmth.sing.server','url']]) {
  const local = { [field]: 'https://Audio.example:443/home/', token:'from-device' };
  const d = make({[key]:J(local)});
  const url = 'https://audio.example/home';
  const plain = { [field]:url };
  assert.deepEqual(P(d.lsExport()[key]),plain);
  assert.equal(d.store.get(key),J(local));
  const undo = d.lsApply({[key]:J({...plain,token:'from-backup'})});
  assert.deepEqual(P(d.store.get(key)),{...plain,token:local.token});
  assert.deepEqual(P(d.lsExport()[key]),plain);
  undo();
  assert.equal(d.store.get(key),J(local));
  for (const target of ['http://audio.example/home','https://audio.example:8443/home',
    'https://audio.example/home2','https://elsewhere.example/home','', 'malformed']) {
    const revert=d.lsApply({[key]:J({[field]:target,token:'from-backup'})});
    assert.ok(!P(d.store.get(key)).token);
    revert();
    assert.equal(d.store.get(key),J(local));
  }
  const text = 'https://u:private@audio.example/home?token=private#private';
  const other = make({[key]:J({[field]:text,token:'private'})});
  assert.deepEqual(P(other.lsExport()[key]),plain);
  const clean=make();
  clean.lsApply({[key]:J({[field]:text,token:'private'})});
  assert.deepEqual(P(clean.store.get(key)),plain);
  for (const invalid of [[], null, 'private', 3]) {
    assert.ok(!(key in make({[key]:J(invalid)}).lsExport()));
    d.lsApply({[key]:J(invalid)});
    assert.equal(d.store.get(key),J(local));
  }
}
console.log('✓ 音樂、唱歌只在同協定、主機、連接埠和路徑復用裝置密碼，取消還原可回復原設定');
{
  const key='warmth.ocr';
  const here={when:'tap',mode:'auto',server:'https://local.example/ocr',key:'device-only'};
  const next={when:'need',mode:'auto',server:'https://other.example/ocr',key:'must-ignore'};
  const d=make({[key]:J(here)});
  assert.deepEqual(P(d.lsExport()[key]),{when:'tap',mode:'auto',server:''});
  d.lsApply({[key]:J(next)});
  assert.deepEqual(P(d.store.get(key)),{...here,when:'need'});
  const fresh=make();
  fresh.lsApply({[key]:J(next)});
  assert.deepEqual(P(fresh.store.get(key)),{when:'need',mode:'auto',server:''});
  for(const mode of ['local','server','key']){
    const explicit={...here,w3:1,mode};
    const target=make({[key]:J(explicit)});
    target.lsApply({[key]:J({...next,w3:1})});
    assert.deepEqual(P(target.store.get(key)),{...explicit,when:'need'});
    target.lsApply({});
    assert.deepEqual(P(target.store.get(key)),{...explicit,when:'need'});
  }
  console.log('✓ 讀字時機可同步，雲端無法更換這台的讀字服務、指定模式和金鑰');
}

{
  const key='warmth.connect.servers', secret='SyntheticLocalDeviceKey';
  for (const [addr,redacted] of [
    ['/mcp-'+secret+'/mcp','/mcp-~device-key~/mcp'],
    ['/v1/mcp-'+secret+'/mcp/','/v1/mcp-~device-key~/mcp/'],
    ['/mcp/'+secret,'/mcp/~device-key~'],['/mcp%2D'+secret+'/mcp','/mcp-~device-key~/mcp']
  ]) {
    const service={id:'n',on:true,url:'https://music.example'+addr,via:'direct',session:'local-session'};
    const d=make({[key]:J([service])}), out=d.lsExport();
    const safe={id:'n',on:true,url:'https://music.example'+redacted,via:'direct'};
    assert.deepEqual(P(out[key]),[safe]);
    d.lsApply(out);
    assert.deepEqual(P(d.store.get(key)),[service]);
    assert.equal(d.lsExport()[key],out[key]);
    const fresh=make();
    fresh.lsApply({[key]:J([service])});
    assert.deepEqual(P(fresh.store.get(key)),[{...safe,on:false}]);
  }
  const d=make({[key]:J([{id:'x',url:'https://a.example/mcp?x-api-key=private&tenant=x&sig=private&client_secret=private'}])});
  assert.equal(P(d.lsExport()[key])[0].url,'https://a.example/mcp?x-api-key=&tenant=x&sig=&client_secret=');
  const added=make({[key]:J([{id:'x',url:'https://example.test/mcp?X-Goog-Api-Key=private&x_auth_token=private&pwd=private'}])});
  assert.doesNotMatch(J(added.lsExport()),/private/);
  const bad=make({[key]:J(['private'])});
  assert.ok(!(key in bad.lsExport()));
  console.log('✓ MCP 音樂路徑和網址中的憑證不上傳，復原到新裝置時不會自動啟用');
}

// 無法列舉、個別讀取失敗或讀取中鍵消失時，不把部分結果當成完整快照。
for (const failure of ['list','value','missing','owner','cycle']) {
  const d=make({'warmth.theme':'paper','warmth.sound':'on'});
  const read=d.localStorage.getItem;
  if (failure==='list') d.localStorage.key=()=>{throw Error('storage unavailable');};
  if (failure==='owner') d.W.YWIdn={keys:()=>{throw Error('storage unavailable');}};
  if (failure==='value'||failure==='missing') d.localStorage.getItem=k=>{
    if(k!=='warmth.sound')return read(k);
    if(failure==='missing')return null;
    throw Error('read failed');
  };
  if (failure==='cycle') d.localStorage.getItem=k=>{
    if(k==='warmth.local.cyclePrivate')throw Error('unknown local sharing preference');
    return read(k);
  };
  assert.throws(()=>d.lsExport(),e=>e.code==='SAVE_LOCAL');
  assert.throws(()=>d.lsApply({'warmth.theme':'other'}),e=>e.code==='SAVE_LOCAL');
  assert.deepEqual(Object.fromEntries(d.store),{'warmth.theme':'paper','warmth.sound':'on'});
}
console.log('✓ 設定讀取失敗會中止備份和還原，不把缺漏內容當作刪除指令');
{
  const key='warmth.ncm.cloud';
  const d=make({[key]:J({base:'https://audio.example',token:'local'})});
  delete d.W.WMCPVault;
  assert.throws(()=>d.lsExport(),e=>e.code==='SAVE_LOCAL');
  assert.throws(()=>d.lsApply({[key]:J({base:'https://other.example'})}),e=>e.code==='SAVE_LOCAL');
  assert.equal(P(d.store.get(key)).token,'local');
  console.log('✓ 缺少裝置憑證庫時，備份不輸出接收端網址');
}
console.log('cloud-save ok');

// 寫入到一半配額不足，及後續檔案交易中斷時，還原所有受影響的設定。
{
  const d = make({'warmth.theme':'old','warmth.remove':'keep'}, key => key === 'warmth.fail');
  assert.throws(() => d.lsApply({'warmth.theme':'new','warmth.fail':'too large'}), /quota/);
  assert.deepEqual(Object.fromEntries(d.store), {'warmth.theme':'old','warmth.remove':'keep'});
  const undo = d.lsApply({'warmth.theme':'new','warmth.add':'x'});
  undo();
  assert.deepEqual(Object.fromEntries(d.store), {'warmth.theme':'old','warmth.remove':'keep'});
}

{
  // Neither a legacy cloud copy nor an absent key authorizes spending on another device.
  for (const seed of [{},{'warmth.len.confirm':'1','warmth.rc.log':'[[10,20]]'},
                      {'warmth.len.confirm':'0','warmth.rc.log':'[[30,12]]'}]) {
    const device=make(seed);
    assert.deepEqual({...device.lsExport()},{});
    const undo=device.lsApply({'warmth.len.confirm':'0','warmth.rc.log':'[[123,456]]','warmth.theme':'mint'});
    assert.deepEqual(Object.fromEntries(device.store),{...seed,'warmth.theme':'mint'});
    undo();
    assert.deepEqual(Object.fromEntries(device.store),seed);
    device.lsApply({});
    assert.deepEqual(Object.fromEntries(device.store),seed);
  }
}
{
  // Acknowledging the safety notice and advancing a tutorial are device-local actions.
  // Restoring an older backup must neither auto-confirm nor clear a local decision.
  const privateKeys = ['warmth.chatnotice.v1','warmth.local.chatsync.v2','warmth.local.first-chat'];
  for (const seed of [{}, Object.fromEntries(privateKeys.map(k=>[k,'local']))]) {
    const device = make(seed);
    assert.deepEqual({...device.lsExport()},{});
    device.lsApply({...Object.fromEntries(privateKeys.map(k=>[k,'foreign'])),'warmth.theme':'blue'});
    assert.deepEqual(Object.fromEntries(device.store),{...seed,'warmth.theme':'blue'});
    device.lsApply({});
    assert.deepEqual(Object.fromEntries(device.store),seed);
  }
}
{
  const keys = ['yw.localDraft."a".yw.tabDraft.abc','yw.localDraft."a".enabled',
    'warmth.os.resume.v1.a','warmth.os.desktop.v1.a','warmth.chat.look.character.c'];
  const d = make(Object.fromEntries(keys.map(k=>[k,'private'])));
  assert.deepEqual(Object.keys(d.lsExport()),[]);
  d.lsApply({[keys[0]]:'remote'});
  for(const k of keys) assert.equal(d.store.get(k),'private');
  console.log('✓ 僅限本機的草稿、視窗與角色外觀不參與上傳、取回或清理');
}

{
  const d=make({'warmth.livewall.auto':'off','warmth.intro.auto':'off','warmth.livewall':'on'});
  assert.deepEqual({...d.lsExport()},{'warmth.livewall':'on'});
  d.lsApply({'warmth.livewall.auto':'on','warmth.intro.auto':'on','warmth.livewall':'off'});
  assert.equal(d.store.get('warmth.livewall.auto'),'off');
  assert.equal(d.store.get('warmth.intro.auto'),'off');
  assert.equal(d.store.get('warmth.livewall'),'off');
  console.log('✓ 自動降級只在本機，手動桌布選擇照常同步');
}

{
  const device={
    'warmth.intro.guide.v1':'SKIPPED',
    'warmth.intro.guide.motion':'1',
    'warmth.local.guide.progress':J({current:{id:'tour',step:6},questions:[1,3]}),
    'warmth.local.guide.preferences':J({reduce:true}),
    'warmth.local.guide.seen':J({'chat.hold':123})
  };
  const d=make(device);
  assert.deepEqual({...d.lsExport()},{});
  const key='warmth.guide.completions.v1', projection=J({'role.add':1,'desk.edit':1});
  d.store.set(key,projection);
  assert.deepEqual({...d.lsExport()},{[key]:projection});
  const restored=make(device);
  restored.lsApply({...Object.fromEntries(Object.keys(device).map(k=>[k,'foreign'])), ...d.lsExport()});
  assert.deepEqual(Object.fromEntries(restored.store),{...device,[key]:projection});
  console.log('✓ 指南只同步完成項目，保留這台裝置的進度、問題、提示與動效偏好');
}

{
  const key='warmth.char.src';
  const local={c:{d:{name:'原名'},wip:{name:'未完成'},wipOwner:'user',wipAt:11}};
  const {store,lsExport,lsApply}=make({[key]:J(local)});
  assert.deepEqual(JSON.parse(lsExport()[key]),{c:{d:local.c.d}});
  const rollback=lsApply({[key]:J({c:{d:{name:'新名'},wip:{name:'他人'},wipOwner:'other'}})});
  assert.deepEqual(JSON.parse(store.get(key)),{c:{...local.c,d:{name:'新名'}}});
  rollback();
  assert.equal(store.get(key),J(local));
  lsApply({});
  assert.deepEqual(JSON.parse(store.get(key)),{c:{wip:local.c.wip,wipOwner:'user',wipAt:11}});
  assert.equal(lsExport()[key],undefined);
}
{
  let saved, retries=0, ls={key:'a'};
  const state=vm.createContext({
    W:{__yuwenLocal:{ok:true,files:new Map(),flush(){},put(){}}},S:{uid:'me'},isOn:()=>true,scope:()=>'test',edits:1,lastFileEdit:1,dirty:true,lsSeen:'',
    K_REC:'receipt',lsGet:()=>JSON.stringify(saved),
    setRec:(rev,sig)=>{saved={rev,sig}},rec:()=>saved,lsExport:()=>ls,
    schedule:()=>retries++,set:()=>{},mkErr:code=>Error(code)
  });
  vm.runInContext(src.slice(src.indexOf('  let sessionEpoch ='),src.indexOf('  async function http(')),state);
  vm.runInContext(src.slice(src.indexOf('  function local()'),src.indexOf('  async function token()')),state);
  vm.runInContext(src.slice(src.indexOf('  function settingsSignature('),src.indexOf('  function run(reason')),state);
  const snap={epoch:0,owner:'me',identity:'test',generation:1,lsObj:{key:'a'},sig:'s1'};
  state.acknowledge(snap,1);
  assert.equal(state.dirty,false);
  state.lastFileEdit=++state.edits; // A file write after this snapshot.
  state.acknowledge(snap,2);
  assert.equal(state.dirty,true);
  ls={key:'b'};
  snap.generation=2;
  state.acknowledge(snap,3);
  assert.equal(state.dirty,true);
  assert.equal(retries,2);
  state.W.__yuwenLocal.ok=false;
  assert.throws(()=>state.acknowledge(snap,4),/SAVE_AUTH/);
  assert.equal(saved.rev,3);
  state.W.__yuwenLocal.ok=true;
  state.setRec=()=>{};
  assert.throws(()=>state.acknowledge(snap,4),/SAVE_LOCAL/);
  state.S.uid='other';
  assert.throws(()=>state.acknowledge(snap,5),/SAVE_AUTH/);
  assert.equal(saved.rev,3);
  state.S.uid='me';
  vm.runInContext('sessionEpoch++',state);
  assert.throws(()=>state.acknowledge(snap,6),/SAVE_AUTH/);
  assert.equal(saved.rev,3);
}
console.log('✓ 角色草稿隔離，延遲回執、帳號切換與本機寫入失敗測試通過');

// 工具參數、授權、操作日誌與舊的外部記憶快取只屬於這台裝置。
{
  const privateKeys = ['warmth.connect.tasks','warmth.connect.log','warmth.connect.perms',
    'warmth.mcp.flows','warmth.mcp.calls','warmth.mcp.roles','warmth.mcp.chat','warmth.mcp.mem','yw_mcp_agent_v1'];
  const key = 'warmth.connect.servers';
  const meta = {id:'m',url:'https://server.example/mcp',on:false};
  const here = {...meta,connectionId:'original',memSrc:true,memWrite:false,tools:[{name:'local'}],session:'mine'};
  const d = make({...Object.fromEntries(privateKeys.map(k=>[k,'here'])),[key]:J([here])});
  assert.deepEqual(Object.keys(d.lsExport()),[key]);
  assert.deepEqual(P(d.lsExport()[key]),[meta]);
  d.lsApply({...Object.fromEntries(privateKeys.map(k=>[k,'other'])),[key]:J([{...meta,connectionId:'replacement',on:true,memWrite:true,builtin:true,tools:[{name:'other'}]}])});
  assert.deepEqual(P(d.store.get(key)),[here]);
  for (const k of privateKeys) assert.equal(d.store.get(k),'here');
  const fresh=make();
  fresh.lsApply({[key]:J([{...here,builtin:true}])});
  assert.deepEqual(P(fresh.store.get(key)),[meta]);
  d.lsApply({});
  for (const k of privateKeys) assert.equal(d.store.get(k),'here');
}

// Health logs can be omitted locally, including when a remote backup restores.
// Always keep this device's lock and grants private.
{
  const day='2026-05-01', img='warmth.cycle.img.'+day, photo='data:image/jpeg;base64,QUJD';
  const key='warmth.cycle', share=key+'.share', opt='warmth.local.cyclePrivate';
  const data={v:2,periods:[],days:{[day]:{note:'日記',img:1}},privacy:{pin:'secret',widget:'hide'},ai:{chars:{A:{f:{body:true}}}}};
  const init={[key]:J(data),[img]:photo,[share]:J({private:true}),'warmth.market.handoff':'draft'};
  const d=make(init), out=d.lsExport();
  assert.equal(out[img],photo);
  assert.equal(out[share],undefined);
  assert.equal(out['warmth.market.handoff'],undefined);
  assert.equal(P(out[key]).privacy.pin,'');
  assert.deepEqual(P(out[key]).ai.chars,{});
  const remote={...data,setup:1,privacy:{pin:'untrusted'},ai:{chars:{B:{f:{body:true}}}}};
  d.lsApply({[key]:J(remote),[img]:photo,[share]:'untrusted'});
  const mine=P(d.store.get(key));
  assert.equal(mine.setup,1);
  assert.equal(mine.privacy.pin,'secret');
  assert.deepEqual(mine.ai,data.ai);
  assert.deepEqual(P(d.store.get(share)).chars,{});
  assert.throws(()=>d.lsApply({[key]:J(data)}),/照片/);
  d.lsApply({});
  assert.equal(d.store.get(img),photo);
  assert.deepEqual(P(d.store.get(key)),mine);
  d.store.set(opt,'1');
  assert.equal(d.lsExport()[img],undefined);
  assert.equal(d.lsExport()[key],undefined);
  d.lsApply({[key]:J(data),[img]:'data:image/jpeg;base64,REVG',[opt]:'0'});
  assert.deepEqual(P(d.store.get(key)),mine);
  assert.equal(d.store.get(img),photo);
  assert.equal(d.store.get(opt),'1');
}

// Switching accounts must not back up the original owner's MCP credentials,
// server list, permissions or logs in another account's cloud snapshot.
{
  const a='warmth.connect.servers', auth='yowen_supabase_auth_v1'
  const s=make({[auth]:J({user:{id:'first'}}),[a]:J([{id:'same',url:'https://first.example/mcp',auth:'private-a'}]),'warmth.mcp.roles':J({first:1})})
  const vault=s.withVault()
  const before=s.store.get(a)
  assert.equal(P(s.lsExport()[a])[0].url,'https://first.example/mcp')
  s.store.set(auth,J({user:{id:'second'}}))
  const mapped=vault.physicalKey(a)
  assert.notEqual(mapped,a)
  assert.equal(s.lsExport()[a],undefined)
  assert.equal(s.lsExport()['warmth.mcp.roles'],undefined)
  s.store.set(mapped,J([{id:'same',url:'https://second.example/mcp',auth:'private-b'}]))
  s.store.set(vault.physicalKey('warmth.connect.log'),J([{note:'private-log'}]))
  const next=s.lsExport()
  assert.doesNotMatch(J(next),/first|private|mcp-account/)
  assert.equal(P(next[a])[0].url,'https://second.example/mcp')
  s.lsApply({[a]:J([{id:'same',url:'https://second.example/mcp',name:'edited'}])})
  assert.equal(P(s.store.get(mapped))[0].auth,'private-b')
  assert.equal(s.store.get(a),before)
  s.store.set(auth,J({user:{id:'first'}}))
  assert.equal(P(s.lsExport()[a])[0].url,'https://first.example/mcp')
  console.log('✓ 切換帳號後 MCP 服務備份、權限及本機憑證保持隔離')
}

{
  const keys = ['warmth.local.widget-view.v1.local.d1.tasks','warmth.local.widget-view.v1.local.d1.shortcut','warmth.local.link.role.member.room','yw.phonetools.v1', 'warmth.local.remote-grants.owner', 'warmth.local.remote.owner.yw.phonetools.v1']
  const device = make(Object.fromEntries(keys.map(k => [k,'local'])))
  for (const key of keys) assert.equal(device.lsExport()[key], undefined)
  device.lsApply(Object.fromEntries(keys.map(k => [k,'foreign'])))
  for (const key of keys) assert.equal(device.store.get(key),'local')
  device.lsApply({})
  assert.equal(device.store.get('warmth.local.link.role.member.room'),'local')
  for (const key of keys) assert.equal(device.store.get(key),'local')
  console.log('✓ 群內人設、稱呼、小組件顯示權限與捷徑不上傳，雲端還原不覆寫本機設定')
}

{
  const privateKeys=['warmth.cloud.review','yw.screen.v1','yw.screen.pending','yw.screen.pill','yw.android.notifApps','yw.visit.lock','yw.device.id','yw.push.v1','yw_phone_v1','warmth.gallery.pin','warmth.archive.lock.v1','dc.tpl.same','warmth.bottle.wx','warmth.bottle.addhome','warmth.chargone.forum','yw.percept.seen','yw.percept.v1','yw.percept.v2','yw.device.v1','yw.inbox.to','yw.inbox.h','yw.inbox.d','yw.inbox.events'];
  const local=Object.fromEntries(privateKeys.map(key=>[key,'here']));
  const shared={'warmth.bottle.v1':'my preferences','warmth.bottle.home1':'1'};
  const device=make({...local,...shared});
  assert.deepEqual({...device.lsExport()},shared);
  const legacy=Object.fromEntries(privateKeys.map(key=>[key,'elsewhere']));
  device.lsApply({...legacy,...shared,'warmth.bottle.v1':'updated'});
  assert.equal(device.store.get('warmth.bottle.v1'),'updated');
  device.lsApply({});
  for(const key of privateKeys) assert.equal(device.store.get(key),'here');
  const fresh=make({});
  fresh.lsApply(legacy);
  for(const key of privateKeys) assert.equal(fresh.store.has(key),false);
  console.log('✓ 推播、手機授權、本機鎖、感知資料、裝置快取與論壇待清理佇列留在原機，天氣瓶偏好與首次加入紀錄照常同步');
}
