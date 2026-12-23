// 共享筆記（一）：兩個人同時寫同一頁，誰的字都不會不見；打勾、衝突、游標、選字中、復原。
import { account, befriend, open, sleep, done } from './kit.mjs';
import { until, check, put } from './m2-seed.mjs';
const a = await account('予安'), b = await account('阿原'), room = await befriend(a, b);
await Promise.all([open(a), open(b)]);
const url = (item) => 'Mini.html#room=' + room + '&app=notes' + (item ? '&item=' + item : ''), F = (x) => x.frame('Mini.html'), top = (x, sel) => F(x).locator('.so-view:not([inert])').last().locator(sel);
const go = async (x, u) => { await x.nav(u); for (let i = 0; i < 60 && !F(x); i++) await sleep(100); };
const item = async (id) => (await a.rpc('mini_get', { p_ids: [id] })).items[0], all = async () => (await a.rpc('mini', { p_room: room, p_app: 'notes', p_since: 0 })).items.filter((x) => x.kind === 'page');
const saved = async (id, what, ok) => { for (let i = 0; i < 80; i++) { const x = await item(id); if (ok(x)) return x; await sleep(150); } throw new Error('沒有存進去：' + what + '\n' + (await item(id)).body); };
const type = (x, s) => x.p.keyboard.type(s, { delay: 8 }), key = (x, k) => x.p.keyboard.press(k);

// 1. 甲從空白開始寫：標題、快捷記號、清單、打勾、引用
await go(a, url()); await until(F(a), '空的目次', () => document.querySelectorAll('.notes-toc.blank .notes-row').length === 5);
await F(a).locator('.so-foot .so-btn').click(); await F(a).locator('.notes-forms button').first().click(); await until(F(a), '標題拿到焦點', () => document.activeElement?.classList.contains('notes-title'));
await type(a, '冬天的旅行'); await key(a, 'Enter'); await type(a, '出發前先看這一頁。'); await key(a, 'Enter'); await type(a, '## 要帶的'); await key(a, 'Enter'); await type(a, '- 護照'); await key(a, 'Enter'); await type(a, '外套'); await key(a, 'Enter'); await key(a, 'Enter'); await type(a, '[] 換錢'); await key(a, 'Enter'); await type(a, '訂房'); await key(a, 'Enter'); await key(a, 'Enter'); await type(a, '> 慢慢走就好'); await key(a, 'Enter'); await key(a, 'Enter'); await type(a, '最後一段。');
let id; for (let i = 0; i < 60 && !id; i++) { id = (await all()).find((x) => x.title === '冬天的旅行')?.id; await sleep(120); } check(id, '新的一頁存在伺服器上，標題對');
const first = '出發前先看這一頁。\n\n## 要帶的\n\n- 護照\n- 外套\n\n- [ ] 換錢\n- [ ] 訂房\n\n> 慢慢走就好\n\n最後一段。'; await saved(id, '第一次寫的內容', (x) => x.body === first); check(true, '打字的快捷記號變成對的 Markdown');

// 2. 乙打開來看：排好版，打勾馬上存；甲那邊自己變，正在打字的地方不動
await go(b, url()); await until(F(b), '乙看到這一頁', () => [...document.querySelectorAll('.notes-row b')].some((x) => x.textContent === '冬天的旅行')); await F(b).locator('.notes-row', { hasText: '冬天的旅行' }).click();
await until(F(b), '乙的書頁', () => document.querySelector('.notes-leaf blockquote')?.textContent === '慢慢走就好' && document.querySelectorAll('.notes-leaf .notes-box').length === 2);
await until(F(b), '乙看到甲在寫哪裡', () => document.querySelectorAll('.notes-here').length === 1, null, 12000); check(true, '別人的筆停在正在寫的那一段');
await top(b, '.notes-box').first().click(); await saved(id, '乙打的勾', (x) => /- \[x\] 換錢/.test(x.body));
await until(F(a), '甲的編輯畫面也打勾了', () => document.querySelector('.notes-box[aria-checked="true"]')); check(await F(a).evaluate(() => document.activeElement?.value === '最後一段。' && document.activeElement.selectionStart === 5), '甲正在打的那一段和游標都沒動');

// 3. 兩個人同時寫：不同段、同一段的不同地方
await top(b, '.so-foot .so-btn').click(); await until(F(b), '乙開始編輯', () => document.querySelectorAll('.notes-b').length >= 8);
await F(b).locator('.notes-b').first().click(); await key(b, 'End'); await sleep(100);
await Promise.all([(async () => { await type(a, '甲在這裡接著寫了一整句話，'); await sleep(500); await type(a, '然後又寫了一句。'); })(), (async () => { await type(b, '乙同時在上面補充，'); await sleep(300); await type(b, '記得帶護照影本。'); })()]);
await saved(id, '兩個人同時寫的都在', (x) => x.body.includes('最後一段。甲在這裡接著寫了一整句話，然後又寫了一句。') && x.body.includes('出發前先看這一頁。乙同時在上面補充，記得帶護照影本。')); check(true, '同時寫不同段：兩邊的字都在');
await F(b).locator('.notes-b').last().click(); await key(b, 'Home'); await sleep(150); await Promise.all([type(b, '【乙】'), type(a, '【甲】')]);
await saved(id, '同一段的頭和尾', (x) => /【乙】最後一段。.*然後又寫了一句。【甲】/.test(x.body)); check(true, '同時寫同一段的頭和尾：合在一起');
await until(F(a), '甲的畫面看得到乙的字', () => document.activeElement?.value?.startsWith('【乙】')); check(await F(a).evaluate(() => { const t = document.activeElement; return t.selectionStart === t.value.length; }), '甲的游標還在自己剛打完的地方');

// 4. 真的改到同一句：兩個版本都留著，挑一個就好
{ const x = await item(id), line = x.body.split('\n').find((l) => l.startsWith('出發前')); await F(a).locator('.notes-b').first().click(); await key(a, 'Control+a'); await put(b, room, 'notes', 'page', { body: x.body.replace(line, '整句換成乙的說法。') }, id, x.ver); await type(a, '整句換成甲的講法。'); }
await saved(id, '衝突的兩句都在', (x) => x.body.includes('整句換成乙的說法。') && x.body.includes('整句換成甲的講法。') && x.body.includes('<<<<<<< 阿原')); await until(F(b), '乙也看到兩個版本', () => document.querySelector('.notes-fork')); check(true, '改到同一句：兩個版本都留著');
await F(b).locator('.notes-fork .slip').nth(1).locator('button').click(); await saved(id, '挑好了', (x) => x.body.includes('整句換成甲的講法。') && !x.body.includes('<<<<<<<') && !x.body.includes('乙的說法')); await until(F(a), '甲那邊也收起來了', () => !document.querySelector('.notes-fork')); check(true, '挑了一個，兩邊都換好');

// 5. 選字中（注音）不會被打斷；復原只退自己的
const ime = await a.ctx.newCDPSession(a.p); await F(a).locator('.notes-b').last().click(); await key(a, 'Control+End'); await ime.send('Input.imeSetComposition', { text: 'ㄋㄧˇ', selectionStart: 3, selectionEnd: 3 });
{ const x = await item(id); await put(b, room, 'notes', 'page', { body: x.body + '\n\n乙在甲選字的時候加了一段。' }, id, x.ver); } await sleep(1200);
check(await F(a).evaluate(() => document.activeElement?.value.endsWith('ㄋㄧˇ')), '選字中的字沒有被別人的修改洗掉'); await ime.send('Input.insertText', { text: '你' });
await saved(id, '選完的字和乙加的那段', (x) => /【甲】你/.test(x.body) && x.body.includes('乙在甲選字的時候加了一段。') && !/[ㄅ-ㄩ]/.test(x.body)); check(true, '選完字，兩邊的都存了');
await sleep(1300); await key(a, 'Control+End'); await type(a, '這句不要了'); await saved(id, '甲多打的', (x) => x.body.includes('這句不要了')); await key(a, 'Control+z'); await saved(id, '復原', (x) => !x.body.includes('這句不要了') && x.body.includes('乙在甲選字的時候加了一段。') && x.body.includes('【乙】')); check(true, '復原只拿掉自己的，乙寫的都還在');

// 6. 離開編輯：標題、內文一樣；離線寫的先留在這台，連上再送
await top(a, '.so-tb').click(); await until(F(a), '回到閱讀', () => document.querySelector('.notes-leaf:not(.write) h1')?.textContent === '冬天的旅行' && !document.querySelector('.notes-ta'));
await a.ctx.setOffline(true); await top(a, '.so-foot .so-btn').click(); await F(a).locator('.notes-title').click(); await key(a, 'End'); await type(a, '（改名）'); await until(F(a), '說明沒有網路', () => document.querySelector('.so-view:last-of-type .so-bar small, .notes-editing .so-bar small')?.textContent.includes('先存在這台'), null, 12000); check((await item(id)).title === '冬天的旅行', '沒有網路的時候先留在這台');
await a.ctx.setOffline(false); await saved(id, '連上網路之後', (x) => x.title === '冬天的旅行（改名）'); await until(F(b), '乙的標題也換了', () => document.querySelector('.notes-title')?.value === '冬天的旅行（改名）'); check(true, '連上網路自己送出去，乙也看到了');
check(!a.errors.length && !b.errors.length, '沒有錯誤 ' + [...a.errors, ...b.errors].join('；')); await done();
