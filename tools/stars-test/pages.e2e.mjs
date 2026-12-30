// Local, offline-capable guest routes only. Media fixtures are a site icon
// and silent PCM, never a camera, recording, song or public API call.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const pw = createRequire(import.meta.url)('playwright');
const engine = process.env.ECHO_RECEIVER || 'chromium';
const origin = process.env.LOCAL_WEB_URL || 'http://127.0.0.1:53555';
assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/);
const browser = await pw[engine].launch(
  engine === 'chromium' ? { executablePath: process.env.CHROMIUM_PATH } : {},
);
const p = await browser.newPage({
  serviceWorkers: 'block',
  viewport: { width: 390, height: 844 },
  locale: 'zh-TW',
});
// WebKit private stores may support ArrayBuffer but reject Blob records.
// Exercise that path in Chromium too, including an audio track spanning parts.
const bytesOnly = process.env.STAR_BYTES_ONLY === '1';
if (bytesOnly) {
  await p.addInitScript(() => {
    const insert = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (value, ...args) {
      if (this.name === 'media' && value.blob instanceof Blob)
        throw new DOMException('Binary storage only', 'DataCloneError');
      return insert.call(this, value, ...args);
    };
  });
}
const errors = [];
const calls = [];
p.on('pageerror', (e) => errors.push(e.message));
p.on('websocket', () => errors.push('unexpected websocket'));
p.setDefaultTimeout(6500);
p.on('request', (req) => {
  const u = new URL(req.url());
  if (!['blob:', 'data:'].includes(u.protocol) && (u.origin !== origin || req.method() !== 'GET'))
    calls.push(u.origin);
});
const btn = (name, root = p) => root.getByRole('button', { name, exact: true }).first();
const click = (name, root) => btn(name, root).click();
const dialog = p.locator('dialog[open]');
const visible = (t) => p.getByText(t, { exact: true }).first().waitFor();
const choose = async (name, files) => {
  const f = p.waitForEvent('filechooser');
  await click(name);
  await (await f).setFiles(files);
};
const image = readFileSync(new URL('../../icons/icon-96.png', import.meta.url));
function silence() {
  const b = Buffer.alloc(44 + 16000 * (bytesOnly ? 146 : 4));
  b.write('RIFF');
  b.writeUInt32LE(b.length - 8, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(8000, 24);
  b.writeUInt32LE(16000, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(b.length - 44, 40);
  return b;
}
async function fit() {
  await p.waitForTimeout(240);
  const issues = await p.evaluate(() =>
    [
      ...document.querySelectorAll(
        '#workspace,main,.st-content,.st-week,.st-tools,.st-profile-look,.st-playlist,dialog[open] .inside,.st-my-labels, .st-stage-top, .st-segments,.tg-compact',
      ),
    ]
      .filter((n) => n.scrollWidth > n.clientWidth + 2)
      .map((n) => n.className || n.id),
  );
  assert.deepEqual(issues, []);
  assert.equal(await p.getByText('暫時無法開啟').count(), 0);
}
try {
  await p.goto(origin + '/os/Social.html#angel');
  await click('我的');
  await click('調整興趣 動漫');
  await visible('編輯興趣');
  await click('套用變更', dialog);
  await click('興趣分類 · 遊戲');
  await p.locator('#workspace').evaluate((w) => (w.scrollTop = 660));
  await p.locator('.tg-compact').waitFor();
  await fit();
  await click('我的興趣', p.locator('.tg-compact'));
  await btn('收合我的興趣').waitFor();
  await click('完成');
  await click('相冊');
  await choose('加入照片', { name: '風景.png', mimeType: 'image/png', buffer: image });
  await click('查看 風景');
  await p.waitForFunction(() => document.querySelector('dialog img')?.naturalWidth > 0);
  await click('關閉', dialog);
  await click('管理歌單');
  await choose(
    '加入音樂',
    [1, 2].map((n) => ({ name: 'silence-' + n + '.wav', mimeType: 'audio/wav', buffer: silence() })),
  );
  await visible('2 首 · 僅此裝置');
  await fit();
  if (engine === 'chromium') {
    await click('播放或暫停 silence-2');
    await p.waitForFunction(() => {
      const a = document.querySelector('audio');
      return a && !a.paused && a.currentTime > 0;
    });
    await click('播放或暫停 silence-2');
    assert(await p.locator('audio').evaluate((a) => a.paused));
  }
  await click('關閉', dialog);
  await p.reload();
  await click('我的');
  await click('管理歌單');
  await visible('2 首 · 僅此裝置');
  await click('移除 silence-1');
  await click('移除音樂');
  await visible('1 首 · 僅此裝置');
  await click('移除 silence-2');
  await click('移除音樂');
  await visible('選取自己有權使用的音訊，僅在這台裝置播放。');
  await click('關閉', dialog);
  await click('相冊');
  await click('查看 風景');
  await click('移除照片');
  await click('確認移除');
  await visible('還沒有照片');
  assert.equal(
    await p.evaluate(
      () =>
        new Promise((resolve, reject) => {
          const req = indexedDB.open('warmth.angel.keepsakes');
          req.onerror = () => reject(req.error);
          req.onsuccess = () => {
            const tx = req.result.transaction('media');
            const count = tx.objectStore('media').count();
            tx.oncomplete = () => {
              req.result.close();
              resolve(count.result);
            };
            tx.onabort = () => reject(tx.error);
          };
        }),
    ),
    0,
    'all media and any split files must be gone',
  );
  await click('收藏');
  await visible('沒有收藏的內容');
  await click('留言');
  await visible('尚未收到提問');
  await click('主頁動態');
  await fit();
  console.log(
    'PASS',
    engine,
    'direct profile edit, pinned controls, photos, local playlist, reload and removal',
  );
  await click('探索');
  const search = p.locator('main').getByRole('searchbox');
  await search.fill('Japanese');
  await click('日語', p.locator('.st-clickable'));
  await visible('多語小書桌');
  await click('探索');
  await search.fill('南洋青瓷速寫');
  await click('建立專屬標籤');
  assert.equal(await dialog.getByRole('textbox').inputValue(), '南洋青瓷速寫');
  await click('關閉', dialog);
  await click('返回');
  await click('二次元研究所');
  await click('加入星球');
  await btn('已加入').waitFor();
  await click('活動');
  await visible('活動日曆');
  await click('成員');
  await visible('登入後使用成員名單');
  await click('語音房');
  await visible('登入後使用真人語音房間');
  await click('動態');
  await btn('聊天室').waitFor();
  await fit();
  await click('消息');
  for (const [tab, n] of [
    ['好友', 2],
    ['群聊', 2],
    ['AI 角色', 1],
    ['全部', 6],
  ]) {
    await click(tab, p.locator('.st-segments'));
    assert.equal(await p.locator('main .room').count(), n);
  }
  await search.fill('ｍＩＯ');
  assert.equal(await p.locator('main .room').count(), 1);
  await click('通知中心');
  await click('系統通知');
  await btn('興趣設定').waitFor();
  await click('活動通知');
  await btn('活動日曆').waitFor();
  await click('社交通知');
  await btn('好友申請').waitFor();
  await fit();
  await click('首頁');
  await click('語音房間');
  await visible('本機示範 · 無音訊');
  await click('下麥');
  await click('上麥');
  await click('取消靜音');
  await click('聊天');
  await dialog.getByRole('textbox').fill('畫室裡有一扇窗');
  await click('加入本機示範');
  await visible('畫室裡有一扇窗');
  await fit();
  // A paginated board must retain earlier controls and any votes/saves.
  // Use the guest fixture only, with deterministic distinct timestamps.
  await p.evaluate(() => {
    const key = Object.keys(localStorage).find((k) => k.endsWith('.stars.1'));
    const data = JSON.parse(localStorage.getItem(key));
    const example = data.posts.find((post) => post.id === 's1');
    data.posts = Array.from({ length: 43 }, (_, i) => ({
      ...example,
      id: 'fixture' + i,
      text: '第 ' + (i + 1) + ' 則',
      created: new Date(Date.now() - i * 60000).toISOString(),
    }));
    localStorage.setItem(key, JSON.stringify(data));
  });
  await p.reload();
  await click('首頁');
  await click('動態廣場');
  const entries = p.locator('.st-feed-entry');
  await entries.nth(19).waitFor({ state: 'attached' });
  const first = entries.first();
  await click('收藏', first);
  await btn('取消收藏', first).waitFor();
  const oldCard = await first.elementHandle();
  for (const n of [40, 43]) {
    await click('載入更早內容');
    await entries.nth(n - 1).waitFor({ state: 'attached' });
    assert.equal(await entries.count(), n);
    assert.equal(await oldCard.evaluate((node) => node.isConnected), true);
  }
  assert.equal(await btn('載入更早內容').count(), 0);
  await entries.last().scrollIntoViewIfNeeded();
  await visible('第 43 則');
  await first.scrollIntoViewIfNeeded();
  await btn('取消收藏', first).waitFor();
  await oldCard.dispose();
  await fit();
  assert.deepEqual(errors, []);
  assert.deepEqual(calls, []);
  console.log(
    'PASS',
    engine,
    'explore to topic, create from search, four community tabs, filters, inbox search, notices, silent stage and retained feed cards',
  );
} finally {
  await browser.close();
}
