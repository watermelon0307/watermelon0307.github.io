// 匯入別家的 CSV：每一家一段真實的表頭與寫法。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readTable, toItems, splitNew, writeCsv } from '../../chizu/modules/vault/import-csv.mjs';
const read = (text) => { const t = readTable(text); return { ...t, ...toItems(t, t.map) }; };
const brief = (it) => [it.type, it.title, it.f.user, it.f.pass, it.f.url];

test('Chrome：密碼原樣留著，Android 的 App 也有名字', () => {
  const r = read('name,url,username,password,note\r\naccounts.google.com,https://accounts.google.com/signin,mei@example.com," p,a""ss ",家裡用\r\n,,,,\r\n,android://abc==@com.spotify.music/,mei,007,\r\n');
  assert.deepEqual([r.source, r.sure, r.blank], ['Chrome', true, 1]); assert.deepEqual(r.items.map(brief), [['login', 'accounts.google.com', 'mei@example.com', ' p,a"ss ', 'https://accounts.google.com/signin'], ['login', 'com.spotify.music', 'mei', '007', '']]); assert.equal(r.items[0].note, '家裡用');
});
test('Apple 密碼（Safari）：帶著兩步驟驗證', () => {
  const r = read('Title,URL,Username,Password,Notes,OTPAuth\nGitHub (mei),https://github.com/,mei,x1,,otpauth://totp/GitHub:mei?secret=JBSWY3DPEHPK3PXP&issuer=GitHub\nA,https://a.tw/,b,c,,讀不懂的東西\n');
  assert.equal(r.source, 'Apple 密碼'); assert.match(r.items[0].f.otp, /^otpauth:.*JBSWY3DPEHPK3PXP/); assert.deepEqual([r.items[1].f.otp, r.items[1].custom[0].value, r.items[1].custom[0].secret], [undefined, '讀不懂的東西', true]);
});
test('1Password：標籤與常用', () => {
  const r = read('Title,Url,Username,Password,OTPAuth,Favorite,Archived,Tags,Notes\n網銀,https://bank.tw,mei,pw,,true,false,銀行;重要,\nX,x.tw,a,b,,false,false,,\n');
  assert.equal(r.source, '1Password'); assert.deepEqual([r.items[0].tags, r.items[0].fav, r.items[1].fav], [['銀行', '重要'], true, false]);
});
test('Bitwarden：筆記、多個網址、自訂欄位', () => {
  const r = read('folder,favorite,type,name,notes,fields,reprompt,login_uri,login_username,login_password,login_totp\n工作,1,login,公司,,"PIN: 8899\n提示: 小狗: 名字",0,"https://a.com,https://b.com",mei,pw,JBSWY3DPEHPK3PXP\n,,note,保險箱,"第一行\n第二行",,0,,,,\n');
  assert.equal(r.source, 'Bitwarden'); const [a, b] = r.items; assert.deepEqual(brief(a), ['login', '公司', 'mei', 'pw', 'https://a.com']); assert.deepEqual(a.custom.map((c) => [c.label, c.value]), [['網址 2', 'https://b.com'], ['PIN', '8899'], ['提示', '小狗: 名字']]); assert.deepEqual([b.type, b.title, b.f.body], ['note', '保險箱', '第一行\n第二行']);
});
test('Firefox：沒有名稱就用網站；改密碼的時間也留著', () => {
  const r = read('"url","username","password","httpRealm","formActionOrigin","guid","timeCreated","timeLastUsed","timePasswordChanged"\n"https://www.shop.tw","mei","pw",,"https://www.shop.tw","{1}","1600000000000","1700000000000","1650000000000"\n');
  assert.equal(r.source, 'Firefox'); assert.deepEqual([r.items[0].title, r.items[0].passAt], ['shop.tw', '2022-04-15T05:20:00.000Z']);
});
test('不認得的表頭不亂猜，指好欄位就能讀', () => {
  const t = readTable('服務,登入,通行碼\n圖書館,mei,abc\n'); assert.equal(t.sure, false); assert.deepEqual(brief(toItems(t, { title: 0, user: 1, pass: 2 }).items[0]), ['login', '圖書館', 'mei', 'abc', '']);
});
test('匯出再匯入一樣；完全相同的不重複加', () => {
  const a = read('name,url,username,password,note\n一,https://a.tw,u,"=1+1, ""x""","兩行\n備註"\n二,https://b.tw,v,p2,\n').items, back = read(writeCsv(a)).items; assert.deepEqual(back.map((x) => [...brief(x), x.note]), a.map((x) => [...brief(x), x.note]));
  const s = splitNew([...back, { ...back[0], f: { ...back[0].f, pass: '新的' } }], a); assert.deepEqual([s.same, s.fresh.length], [2, 1]);
});
