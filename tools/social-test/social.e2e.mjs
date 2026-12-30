// Serve repository root on localhost before running. With SOCIAL_PG=1 the
// browser calls the real local SQL functions via a test-only RPC adapter.
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import assert from 'node:assert/strict';
import { fixture } from './database.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const base = process.env.LOCAL_WEB_URL || 'http://127.0.0.1:53555';
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
});
const errors = [];
const btn = (p, name) => p.getByRole('button', { name, exact: true });
const click = (p, name) => btn(p, name).first().click();
const visible = async (p, text) => p.getByText(text, { exact: true }).first().waitFor();
const fill = (p, q, v) => p.getByPlaceholder(q).fill(v);
async function page() {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: 'zh-TW' });
  p.setDefaultTimeout(4000);
  p.on('pageerror', (e) => errors.push(e.message));
  await p.route('**/*', (r) =>
    r
      .request()
      .url()
      .startsWith(base + '/')
      ? r.continue()
      : r.abort(),
  );
  return p;
}
const path = base + '/os/Social.html';
let db;
try {
  const p = await page();
  let dictionaryRequests = 0;
  p.on('request', (r) => {
    if (r.url().endsWith('/finder/readings.json')) dictionaryRequests++;
  });
  await p.goto(path);
  const dlg = p.locator('dialog');
  await visible(p, '本機示範');
  for (const [width, height] of [
    [320, 640],
    [375, 812],
    [390, 844],
    [768, 1024],
    [915, 700],
    [1101, 800],
    [1366, 900],
    [1600, 900],
  ]) {
    await p.setViewportSize({ width, height });
    assert.deepEqual(
      await p
        .locator('#social,#sidebar,#workspace,main,.shortcut,.category,header')
        .evaluateAll((xs) =>
          xs
            .filter((x) => x.scrollWidth > x.clientWidth + 1)
            .map((x) => [innerWidth, x.tagName, x.id, x.className, x.scrollWidth, x.clientWidth]),
        ),
      [],
    );
  }
  await p.setViewportSize({ width: 390, height: 844 });
  assert.deepEqual(await p.locator('.total').allTextContents(), ['128', '24', '36', '5', '8']);
  const missing = await page();
  await missing.route('**/avatars/duheng.webp', (r) => r.abort());
  await missing.goto(path);
  const mio = missing.getByRole('button', { name: 'Mio', exact: true }).first();
  await mio.locator('.avatar').filter({ hasText: 'M' }).waitFor();
  assert.equal(await mio.locator('.presence').count(), 1);
  await missing.close();
  const query = p.getByRole('searchbox');
  assert.equal(dictionaryRequests, 0);
  await query.fill('小川');
  await visible(p, '小川');
  assert.equal(dictionaryRequests, 0);
  await query.fill('xiaochuan');
  await click(p, '小川');
  assert.equal(dictionaryRequests, 1);
  await click(dlg, '好友備註');
  await fill(dlg, '備註暱稱', '川川');
  await fill(dlg, '標籤，以空格分隔', '鋼琴');
  await click(dlg, '儲存');
  await click(dlg, '關閉');
  await query.fill('鋼琴');
  await click(p, '川川');
  await click(dlg, '好友空間');
  await fill(dlg, '輸入要分享的內容', '帶畫筆');
  await click(dlg, '新增');
  await click(dlg, '完成待辦');
  await visible(dlg, '帶畫筆');
  assert.equal(await dlg.locator('s').count(), 1);
  await click(dlg, '關閉');
  await query.fill('');
  await click(p, '好友申請');
  await click(dlg, '接受');
  await click(dlg, '忽略');
  await click(dlg, '關閉');
  assert.equal(await p.locator('.total').first().textContent(), '129');
  await click(p, '添加好友');
  await click(dlg, '流螢');
  await fill(dlg, '驗證訊息', '你好');
  await click(dlg, '送出申請');
  await click(p, '好友申請');
  await visible(dlg, '你好');
  await click(dlg, '收回');
  await click(dlg, '關閉');
  await click(p, '管理好友分組');
  await click(dlg, '新增分組');
  await fill(dlg, '分組名稱', '同好會');
  await click(dlg, '圖示 星星');
  await click(dlg, '色彩 藤紫');
  await click(dlg, 'Mio');
  await click(dlg, '完成');
  await click(dlg, '上移 同好會');
  assert.equal(await btn(dlg, '同好會').locator('.tile[data-glyph="star"][data-tint="3"]').count(), 1);
  await click(dlg, '關閉');
  await click(p, '自訂分組');
  await click(p, '同好會');
  await click(dlg, 'Mio');
  await click(dlg, '發送消息');
  await fill(dlg, '輸入訊息', '<b>晚安</b>');
  await click(dlg, '發送');
  await visible(dlg, '<b>晚安</b>');
  await click(dlg, '關閉');
  await click(p, '消息');
  await click(p, '動漫研究社');
  await fill(dlg, '輸入訊息', '月');
  await click(dlg, '表情');
  await click(dlg, '🌙');
  await click(dlg, '群組主頁');
  await click(dlg, '群公告');
  await fill(dlg, '公告內容', '週末讀書會');
  await click(dlg, '儲存公告');
  await visible(dlg, '週末讀書會');
  await click(dlg, '新增文字文件');
  await fill(dlg, '文件名稱', '閱讀清單');
  await fill(dlg, '文件內容', '<b>散文</b>');
  await click(dlg, '儲存文件');
  await visible(dlg, '<b>散文</b>');
  await click(dlg, '閱讀清單');
  await fill(dlg, '文件內容', '短篇小說');
  await click(dlg, '儲存文件');
  await visible(dlg, '短篇小說');
  await click(dlg, '返回');
  assert.equal(await dlg.getByPlaceholder('輸入訊息').inputValue(), '月🌙');
  await click(dlg, '群組主頁');
  await click(dlg, '閱讀清單');
  await click(dlg, '移除文件');
  await click(dlg, '確認移除');
  await visible(dlg, '建立第一份文件');
  await click(dlg, '關閉');
  await click(p, '匿名信箱');
  await visible(dlg, '匿名信箱 · 範例留言');
  await click(dlg, '關閉');
  assert.equal(await btn(p, '匿名信箱').locator('.badge').count(), 0);
  await click(p.locator('.tabs'), '好友');
  await visible(p, '<b>晚安</b>');
  await click(p.locator('nav'), '好友');
  await click(p, '匿名交流');
  await fill(dlg, '寫下一段心情，不要留下個人資訊', '今天有彩虹');
  await click(dlg, '投遞漂流瓶');
  await visible(dlg, '今天有彩虹');
  await p.reload();
  await click(p, '匿名交流');
  assert.doesNotMatch(await dlg.innerText(), /今天有彩虹/);
  await click(dlg, '關閉');
  await visible(p, '川川');
  await click(p, '動態');
  await fill(p, '分享生活中的片刻', '雨後散步');
  await click(p, '發布');
  await visible(p, '雨後散步');
  await click(p, '喜歡');
  await click(p, '留言');
  await fill(dlg, '寫下留言', '下次一起');
  await click(dlg, '留言');
  await visible(dlg, '下次一起');
  await click(dlg, '關閉');
  await click(p, '我的');
  await click(p, '我的狀態');
  await click(dlg, '學習中');
  await visible(p.locator('main'), '學習中');
  await click(p.locator('nav'), '好友');
  await click(p, '冬眠');
  await click(dlg, '封鎖');
  await click(dlg, '封鎖');
  assert.equal(await p.locator('.favorite').count(), 2);
  await click(p, '更多選項');
  await click(dlg, '封鎖名單');
  await click(dlg, '冬眠');
  await click(dlg, '關閉');
  console.log(
    'PASS layouts, search, notes, groups, requests, messages, space, echo, feed, status, block & persistence',
  );
  if (process.env.SOCIAL_PG === '1') {
    db = fixture();
    const { a, b, rpc } = db;
    rpc(a.uid, 'privacy', { p_options: { presence: 'online' } });
    rpc(b.uid, 'request', { p_code: a.code, p_note: '你好朝日' });
    const live = await page();
    await live.addInitScript(({ uid, nickname }) => {
      localStorage.setItem('yowen_session', JSON.stringify({ id: uid }));
      window.YowenID = {
        session: () => ({ id: uid, nick: nickname }),
        accessToken: async () => 'local',
        mode: 'supabase',
        provider: () => ({
          watchFriends(cb) {
            const onHint = (e) => cb(e.detail);
            window.addEventListener('test:hint', onHint);
            return () => window.removeEventListener('test:hint', onHint);
          },
        }),
      };
      window.YOWEN_AUTH_CONFIG = { supabaseUrl: location.origin };
    }, a);
    await live.route('**/rest/v1/rpc/warmth_link_*', async (r) => {
      const name = r.request().url().split('warmth_link_').pop();
      try {
        const json = rpc(a.uid, name, r.request().postDataJSON());
        await r.fulfill({ json });
      } catch (e) {
        const message = String(e.stderr || e)
          .split('ERROR:')
          .pop()
          .split('\n')[0]
          .trim();
        errors.push(name + ' ' + message);
        await r.fulfill({ status: 400, json: { message } });
      }
    });
    await live.goto(path);
    const d = live.locator('dialog');
    const hint = (topic) =>
      live.evaluate((t) => window.dispatchEvent(new CustomEvent('test:hint', { detail: t })), topic);
    await live.locator('.shortcut .badge').waitFor();
    assert.doesNotMatch(await live.locator('#social').innerText(), /本機示範|Mio/);
    await click(live, '好友申請');
    await click(d, '接受');
    await visible(d, '沒有待處理的申請');
    await click(d, '關閉');
    await click(live, '我的好友');
    await click(live, '夕陽');
    await click(d, '特別關注');
    await click(d, '好友空間');
    await click(d, '邀請好友開啟');
    await visible(d, '已邀請好友。等待對方同意後才能分享。');
    const invitation = rpc(b.uid, 'social_space', { p_friend: a.id });
    rpc(b.uid, 'social_space', { p_friend: a.id, p_action: 'join', p_version: invitation.version });
    await hint('social');
    await fill(d, '輸入要分享的內容', '新的一天');
    await click(d, '分享');
    await visible(d, '新的一天');
    const fromB = rpc(b.uid, 'social_space', { p_friend: a.id });
    assert.equal(fromB.items[0].text, '新的一天');
    await fill(d, '輸入要分享的內容', '還沒送出');
    rpc(b.uid, 'social_space', {
      p_friend: a.id,
      p_action: 'add',
      p_kind: 'note',
      p_body: '早安',
      p_version: fromB.version,
    });
    await hint('social');
    await visible(d, '早安');
    assert.equal(await d.getByPlaceholder('輸入要分享的內容').inputValue(), '還沒送出');
    rpc(b.uid, 'preferences', { p_friend: a.id, p_options: { messages: false } });
    await hint('list');
    await visible(d, '目前的好友關係或隱私設定不允許存取內容。');
    assert.doesNotMatch(await d.innerText(), /早安|新的一天/);
    assert.equal(await d.locator('input').count(), 0);
    rpc(b.uid, 'preferences', { p_friend: a.id, p_options: { messages: true } });
    await click(d, '返回');
    await click(d, '好友備註');
    await fill(d, '備註暱稱', '日落');
    await fill(d, '備忘錄', '私人備忘測試');
    await click(d, '儲存');
    await visible(d, '日落');
    assert.equal(rpc(a.uid, 'friends').friends[0].remark, '日落');
    await click(d, '關閉');
    await click(live, '更多選項');
    await click(d, '跨裝置同步');
    await click(d, '上傳目前設定');
    await click(d, '確認上傳');
    await visible(live, '已儲存到雲端');
    assert.deepEqual(rpc(a.uid, 'social_directory').stars, [b.id]);
    const local = await live.evaluate(
      (uid) => localStorage.getItem('warmth.local.social.v1.link.' + uid),
      a.uid,
    );
    assert.match(local, /私人備忘測試/);
    assert.doesNotMatch(local, /新的一天/);
    assert.doesNotMatch(JSON.stringify(rpc(a.uid, 'social_directory')), /私人備忘測試/);
    await click(live, '取消特別關注 日落');
    await click(live, '更多選項');
    await click(d, '跨裝置同步');
    await click(d, '載入雲端設定');
    await click(d, '確認載入');
    await live.locator('.favorite').waitFor();
    await click(live, '添加好友');
    await click(d, '邀請好友');
    const url = await d.getByPlaceholder('專屬邀請連結').inputValue();
    assert.equal(url, path + '#invite=' + a.code);
    const guest = await page();
    await guest.goto(url);
    await visible(guest, '收到好友邀請');
    assert.equal(await guest.getByPlaceholder('好友碼').inputValue(), a.code);
    assert.equal(guest.url(), path);
    await click(d, '關閉');
    await click(live, '我的');
    await click(live.locator('main'), '我的狀態');
    await click(d, '工作中');
    await click(d, '選擇可見好友');
    await click(d, '日落');
    await click(d, '完成');
    await visible(live.locator('main'), '工作中');
    assert.equal(rpc(b.uid, 'social_roster').statuses[a.id], '工作中');
    await click(live.locator('main'), '我的狀態');
    await click(d, '停止分享');
    await visible(live.locator('main'), '在線');
    assert.equal(rpc(b.uid, 'social_roster').statuses[a.id], '在線');
    await click(live, '動態');
    await fill(live, '今天想分享什麼？', '今天的日記');
    await click(live, '發布');
    await visible(live, '今天的日記');
    assert.deepEqual(rpc(b.uid, 'social_feed').posts, []);
    await fill(live, '今天想分享什麼？', '週末去看展嗎');
    await click(live, '選擇分享對象');
    await click(d, '日落');
    await click(d, '完成');
    await click(live, '發布');
    await visible(live, '週末去看展嗎');
    const shared = rpc(b.uid, 'social_feed').posts[0];
    assert.equal(shared.text, '週末去看展嗎');
    rpc(b.uid, 'social_feed', { p_action: 'comment', p_post: shared.id, p_body: '好呀' });
    await click(live, '重新整理動態');
    await visible(live, '好呀');
    await click(live, '回覆');
    await fill(live, '留言給夕陽', '週六早上');
    rpc(b.uid, 'social_feed', { p_action: 'comment', p_post: shared.id, p_body: '幾點呢？' });
    await hint('social-feed');
    await visible(live, '幾點呢？');
    assert.equal(await live.getByPlaceholder('留言給夕陽').inputValue(), '週六早上');
    assert.equal(
      await live.getByPlaceholder('留言給夕陽').evaluate((e) => e === document.activeElement),
      true,
    );
    await click(live, '送出');
    await visible(live, '週六早上');
    await click(live, '分享對象');
    await click(d, '收回分享');
    await click(d, '確認');
    await live.locator('dialog').waitFor({ state: 'hidden' });
    assert.deepEqual(rpc(b.uid, 'social_feed').posts, []);
    const temp = rpc(b.uid, 'social_feed', { p_action: 'publish', p_viewers: [a.id], p_body: '即將撤回' });
    await hint('social-feed');
    await visible(live, '即將撤回');
    rpc(b.uid, 'social_feed', { p_action: 'delete', p_post: temp.id });
    await hint('social-feed');
    await live.getByText('即將撤回', { exact: true }).waitFor({ state: 'detached' });
    await live.evaluate(() => document.dispatchEvent(new CustomEvent('yowen:logout')));
    await visible(live, '帳號已變更，請重新開啟好友中心。');
    assert.doesNotMatch(await live.locator('body').innerText(), /日落|夕陽|新的一天|今天的日記|週末去看展嗎/);
    console.log(
      'PASS browser → Link RPC → local PostgreSQL, real friend approval, consent, content, remark and sign-out',
    );
  }
  assert.deepEqual(errors, []);
} catch (e) {
  console.error(errors);
  throw e;
} finally {
  await browser.close();
  db?.drop();
}
