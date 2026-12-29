// Isolated PostgreSQL profiles only. By default WebSockets are also local:
// explicitly opt in to run JUST the encrypted audio on the deployed WSS relay.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync, readFileSync, mkdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { fixture } from '../social-test/database.mjs';
const pw = createRequire(import.meta.url)('playwright');
const base = process.env.LOCAL_WEB_URL || 'http://127.0.0.1:53555';
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
const shots = process.env.ECHO_SHOTS;
if (shots) mkdirSync(shots, { recursive: true });
const remote = process.env.ECHO_HOSTED_AUDIO === '1';
const actual = readFileSync(new URL('../../yowen-auth-config.js', import.meta.url), 'utf8');
const supabaseUrl = remote ? /supabaseUrl:\s*"([^"]+)"/.exec(actual)[1] : 'https://echo-fixture.supabase.co';
const supabasePublishableKey = remote
  ? /supabasePublishableKey:\s*"([^"]+)"/.exec(actual)[1]
  : 'sb_publishable_fixture';
if (remote) assert.equal(supabaseUrl, 'https://lsgxrixqabdtlabjqyuz.supabase.co');
const { a, b, c, run, rpc, drop } = fixture();
const pool = randomUUID(),
  browsers = [],
  errors = [],
  wire = [],
  channels = new Map();
const V = process.env.ECHO_RECEIVER || 'chromium';
const btn = (p, n) => p.getByRole('button', { name: n, exact: true }).first();
const click = (p, n) => btn(p, n).click();
const visible = (p, n) => p.getByText(n, { exact: true }).first().waitFor();
const dlg = (p) => p.locator('dialog');
const shot = async (p, name) => {
  if (!shots) return;
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(260);
  await p.screenshot({ path: shots + '/' + name + '.png' });
};
const voiceCount = (p) =>
  p.evaluate(() => ({
    opened: window.metrics.opened,
    active: window.metrics.active(),
    packets: window.metrics.packets,
    loud: window.metrics.loud,
  }));
const details = (code) =>
  code.replace(/[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}/gi, '[test-id]').slice(0, 215);
async function launch(user, browserName, dim = false) {
  const exe =
    browserName === 'chromium'
      ? process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined)
      : pw[browserName].executablePath();
  const engine = await pw[browserName].launch({
    executablePath: exe,
    ...(browserName === 'chromium'
      ? {
          args: [
            '--use-fake-device-for-media-stream',
            '--use-fake-ui-for-media-stream',
            '--autoplay-policy=no-user-gesture-required',
          ],
        }
      : {}),
  });
  browsers.push(engine);
  const p = await engine.newPage({
    viewport: dim ? { width: 390, height: 844 } : { width: 412, height: 875 },
    locale: 'zh-TW',
    serviceWorkers: 'block',
  });
  p.setDefaultTimeout(14300);
  p.on('pageerror', (e) => errors.push(details(e.message)));
  p.on('console', (m) => {
    if (m.type() === 'error' && !m.text().includes('Viewport argument key "interactive-widget"'))
      errors.push(details(m.text()));
  });
  await p.addInitScript(
    ({ uid, nickname, supabaseUrl, supabasePublishableKey, dim, engine }) => {
      localStorage.setItem('yowen_session', JSON.stringify({ id: uid }));
      if (dim) localStorage.setItem('warmth.ui.tone', 'night');
      window.YowenID = {
        session: () => ({ id: uid, nick: nickname }),
        accessToken: async () => 'local-only',
        mode: 'supabase',
      };
      window.YOWEN_AUTH_CONFIG = { supabaseUrl, supabasePublishableKey };
      Object.defineProperty(window, 'RTCPeerConnection', {
        value: class {
          constructor() {
            throw new Error('Unexpected direct peer connection');
          }
        },
      });
      const all = [];
      const m = (window.metrics = {
        opened: 0,
        packets: 0,
        loud: 0,
        active: () => all.filter((t) => t.readyState === 'live').length,
      });
      {
        const orig = navigator.mediaDevices?.getUserMedia?.bind(navigator.mediaDevices);
        const fakeMedia = async (args) => {
          if (args.video !== false || !args.audio) throw Error('A voice call must request audio only');
          m.opened++;
          let stream;
          if (engine === 'chromium') {
            stream = await orig(args); // Chromium launches with its own fake mic
          } else {
            const ctx = new AudioContext();
            await ctx.resume();
            const destiny = ctx.createMediaStreamDestination(),
              tone = ctx.createOscillator();
            tone.frequency.value = 393;
            tone.connect(destiny);
            tone.start();
            stream = destiny.stream;
          }
          all.push(...stream.getTracks());
          return stream;
        };
        Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia: fakeMedia } });
      }
      if (window.AudioBufferSourceNode) {
        const original = AudioBufferSourceNode.prototype.start;
        AudioBufferSourceNode.prototype.start = function (...args) {
          if (this.buffer?.sampleRate === 8000 && this.buffer.length === 960) {
            m.packets++;
            if (this.buffer.getChannelData(0).some((v) => Math.abs(v) > 0.01)) m.loud++;
          }
          return original.apply(this, args);
        };
      }
    },
    { uid: user.uid, nickname: user.nickname, supabaseUrl, supabasePublishableKey, dim, engine: browserName },
  );
  await p.route('**/*', async (route) => {
    const req = route.request();
    const url = req.url();
    if (url.startsWith(base + '/') && req.method() === 'GET') return route.continue();
    if (!url.startsWith(supabaseUrl + '/rest/v1/rpc/warmth_link_')) return route.abort();
    const fn = url.split('warmth_link_').pop();
    if (!/^[a-z_]+$/.test(fn)) return route.abort();
    const headers = {
      'Access-Control-Allow-Origin': base,
      'Access-Control-Allow-Headers': 'Authorization,Content-Type,apikey',
      'Access-Control-Allow-Methods': 'POST,OPTIONS',
    };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    assert.equal(req.method(), 'POST');
    const args = req.postDataJSON();
    if (fn === 'echo') wire.push(JSON.stringify(args));
    try {
      const json = rpc(user.uid, fn, args);
      await route.fulfill({ json, headers });
    } catch (e) {
      const message = String(e.stderr || e)
        .split('ERROR:')
        .pop()
        .split('\n')[0]
        .trim();
      if (!message.includes('Target page') && !message.includes('Route is already handled'))
        errors.push(fn + ': ' + details(message));
      await route.fulfill({ status: 400, json: { message }, headers }).catch(() => {});
    }
  });
  if (!remote)
    await p.routeWebSocket('**/*', (socket) => {
      let pool;
      socket.onMessage((raw) => {
        const msg = JSON.parse(raw);
        if (msg.event === 'phx_join') {
          assert.equal(msg.payload.config.presence.enabled, false);
          assert.match(msg.topic, /^realtime:warmth-echo-v1-[A-Za-z0-9_-]{43}$/);
          pool = channels.get(msg.topic) || new Set();
          pool.add(socket);
          channels.set(msg.topic, pool);
          socket.send(
            JSON.stringify({ topic: msg.topic, ref: msg.ref, event: 'phx_reply', payload: { status: 'ok' } }),
          );
        } else if (msg.event === 'broadcast') {
          assert.match(msg.payload.payload.box, /^E1\./);
          for (const other of pool) if (other !== socket) other.send(raw);
        }
      });
      socket.onClose(() => pool?.delete(socket));
    });
  p.on('websocket', (ws) => ws.on('framesent', ({ payload }) => wire.push(String(payload))));
  await p.goto(base + '/os/Social.html');
  await btn(p, '匿名交流').waitFor();
  return p;
}
let A, B;
try {
  A = await launch(a, 'chromium');
  B = await launch(b, V, true);
  await click(A, '匿名交流');
  await A.getByText(/帳號尚未取得有效/).waitFor();
  await shot(A, 'permission');
  assert.equal(await btn(A, '開始配對').count(), 0);
  await click(A, '申請群組核驗');
  await btn(A, '撤回核驗申請').waitFor();
  assert.equal(await btn(A, '開始配對').count(), 0);
  await click(A, '撤回核驗申請');
  await btn(A, '申請群組核驗').waitFor();
  assert.equal(run('select count(*) from warmth_echo.requests'), '0');
  await click(A, '關閉');
  run(
    'insert into warmth_echo.members(person,cohort,band,voice,expires) values ' +
      [a, b].map((u) => "('" + u.id + "','" + pool + "','18+',true,now()+interval '1 hour')").join(','),
  );
  for (const p of [A, B]) {
    await click(p, '匿名交流');
    await click(dlg(p), '創作');
    await btn(dlg(p), '開始配對').waitFor();
    await p.waitForFunction(
      () => {
        const chosen = document.querySelector('.echo-choices .selected');
        const primary = document.querySelector('.echo .primary');
        if (!chosen || !primary) return false;
        const a = getComputedStyle(chosen),
          b = getComputedStyle(primary);
        return (
          a.color === b.color &&
          a.backgroundImage === b.backgroundImage &&
          a.backgroundColor === b.backgroundColor
        );
      },
      null,
      { timeout: 2400 },
    );
  }
  await shot(A, 'topics');
  await shot(B, 'topics-night');
  await click(A, '開始配對');
  await visible(A, '取消配對');
  await shot(A, 'waiting');
  await click(B, '開始配對');
  const title = (p) => p.getByPlaceholder('輸入加密訊息');
  await Promise.all([title(A).waitFor(), title(B).waitFor()]);
  for (const p of [A, B]) {
    const screen = await dlg(p).innerText();
    assert(
      !screen.includes(a.nickname) &&
        !screen.includes(b.nickname) &&
        !screen.includes(a.id) &&
        !screen.includes(b.uid),
    );
    assert.equal(await p.locator('.echo').evaluate((el) => el.scrollWidth > el.clientWidth + 1), false);
  }
  const code = await A.locator('.echo-details code').textContent();
  assert.equal(code, await B.locator('.echo-details code').textContent());
  await title(A).fill('請加 LINE 1234567');
  await click(A, '傳送');
  assert.equal(run('select count(*) from warmth_echo.packets'), '0');
  await title(A).fill('最近在畫海邊的貓。');
  await click(A, '傳送');
  await visible(B, '最近在畫海邊的貓。');
  await title(B).fill('想試試水彩嗎？');
  await click(B, '傳送');
  await visible(A, '想試試水彩嗎？');
  await shot(A, 'conversation');
  await shot(B, 'conversation-night');
  assert(!JSON.stringify(wire).includes('海邊的貓'));
  assert(!run('select box from warmth_echo.packets').includes('水彩'));
  console.log(
    'PASS two separate sessions, closed enrollment, same-topic match, peer name hidden, matching safety codes, private text and local filtering',
  );
  await click(A, '邀請語音');
  await visible(B, '接聽');
  await shot(B, 'answer');
  assert.equal((await voiceCount(A)).opened, 0);
  assert.equal((await voiceCount(B)).opened, 0);
  await click(B, '拒絕');
  await btn(A, '邀請語音').waitFor();
  assert.equal((await voiceCount(A)).opened, 0);
  await click(B, '邀請語音');
  await visible(A, '接聽');
  await click(A, '接聽');
  await Promise.all([visible(A, '加密通話中'), visible(B, '加密通話中')]);
  for (const p of [A, B])
    await p.waitForFunction(() => window.metrics.packets >= 5 && window.metrics.loud > 0, null, {
      timeout: 13000,
    });
  for (const p of [A, B]) assert.equal((await voiceCount(p)).active, 1);
  await shot(A, 'voice');
  await click(A, '靜音');
  await visible(A, '開啟麥克風');
  await A.waitForTimeout(600);
  const silent = (await voiceCount(B)).packets;
  await A.waitForTimeout(550);
  assert.equal((await voiceCount(B)).packets, silent);
  await click(A, '開啟麥克風');
  await B.waitForFunction((before) => window.metrics.packets > before, silent);
  await click(A, '掛斷');
  await btn(B, '邀請語音').waitFor();
  assert.equal((await voiceCount(A)).active, 0);
  assert.equal((await voiceCount(B)).active, 0);
  const media = wire.filter((v) => v.includes('"broadcast"') && v.includes('"seq"'));
  if (remote) assert(media.length >= 6);
  assert(
    !wire.some((s) =>
      [a.id, b.id, a.uid, b.uid, a.nickname, b.nickname, code, '海邊的貓', '水彩', '1234567'].some((v) =>
        s.includes(v),
      ),
    ),
  );
  for (const p of [A, B])
    assert.doesNotMatch(
      await p.evaluate(() => JSON.stringify([localStorage, sessionStorage])),
      /海邊的貓|水彩|E1\./,
    );
  console.log(
    'PASS ' +
      (remote ? 'hosted Realtime' : 'local simulated relay') +
      ' · Chromium → ' +
      V +
      ' · opt-in, rejection, no early mic, real AudioWorklet capture, encrypted audio both ways, mute and hangup',
  );
  if (remote) await click(B, '結束交流');
  else {
    await click(A, '邀請語音');
    await visible(B, '接聽');
    await click(B, '接聽');
    await Promise.all([visible(A, '加密通話中'), visible(B, '加密通話中')]);
    assert.equal((await voiceCount(B)).active, 1);
    await B.evaluate(() => document.dispatchEvent(new Event('wos:hidden')));
    await B.locator('dialog').waitFor({ state: 'hidden' });
    assert.equal((await voiceCount(B)).active, 0);
    console.log('PASS active microphone stops immediately on app switch');
  }
  await visible(A, '交流已結束');
  assert.equal((await voiceCount(A)).active, 0);
  await click(A, '檢舉');
  await click(A, '騷擾或不當要求');
  await visible(A, '已檢舉並封鎖');
  assert.equal(run('select count(*) from warmth_friend_reports'), '1');
  assert.equal(run('select count(*) from warmth_echo.packets'), '0');
  assert.equal(run('select count(*) from warmth_echo.rooms'), '0');
  assert.equal(run('select count(*) from warmth_echo.blocks'), '1');
  await click(A, '完成');
  if (remote) await click(B, '關閉');
  rpc(a.uid, 'request', { p_code: c.code });
  rpc(c.uid, 'request', { p_code: a.code });
  const C = await launch(c, 'chromium');
  await A.reload();
  await click(A, '我的好友');
  await click(A, c.nickname);
  await click(A, '加密私聊');
  await click(A, '邀請加密私聊');
  await visible(A, '收回邀請');
  await C.evaluate(() => window.dispatchEvent(new Event('online')));
  await click(C, a.nickname + ' 的加密私聊邀請');
  await click(C, '接受加密邀請');
  await title(C).fill('只有這次會話看得到。');
  await click(C, '傳送');
  await visible(A, '只有這次會話看得到。');
  await A.evaluate(() => document.dispatchEvent(new Event('wos:hidden')));
  await A.locator('dialog').waitFor({ state: 'hidden' });
  await visible(C, '交流已結束');
  assert(!wire.some((s) => s.includes('只有這次會話')));
  assert.deepEqual(errors, []);
  console.log(
    'PASS post-exit report + block, purge, named friend invite and encrypted chat, foreground-only cleanup',
  );
} catch (e) {
  console.error('UI errors', errors.slice(0, 4));
  for (const p of [A, B])
    if (p) {
      console.error(
        details(
          await dlg(p)
            .innerText({ timeout: 1200 })
            .catch(() => ''),
        ),
        await voiceCount(p).catch(() => ''),
      );
    }
  console.error(details(e.message));
  process.exitCode = 1;
} finally {
  await Promise.all(browsers.map((b) => b.close()));
  drop();
}
