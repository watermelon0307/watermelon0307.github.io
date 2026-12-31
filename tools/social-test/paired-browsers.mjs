// Isolated PostgreSQL profiles only. By default WebSockets are also local:
// explicitly opt in to run JUST the encrypted audio on the deployed WSS relay.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { existsSync, readFileSync, mkdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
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
export function pairedBrowsers({ rpc }, { stars = false } = {}) {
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
          provider: async () => ({
            watchFriends(cb) {
              const onHint = (event) => cb(event.detail);
              window.addEventListener('test:hint', onHint);
              return () => window.removeEventListener('test:hint', onHint);
            },
          }),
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
      {
        uid: user.uid,
        nickname: user.nickname,
        supabaseUrl,
        supabasePublishableKey,
        dim,
        engine: browserName,
      },
    );
    await p.route('**/*', async (route) => {
      const req = route.request();
      const url = req.url();
      // WebKit also intercepts local object URLs used for audio previews.
      // They never reach a network origin. Keep the same loopback boundary.
      if ((url.startsWith(base + '/') || url.startsWith('blob:' + base + '/')) && req.method() === 'GET')
        return route.continue();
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
            assert.match(msg.topic, /^realtime:warmth-(?:echo-v1-[A-Za-z0-9_-]{43}|stage-v1-[a-f0-9-]{36})$/);
            pool = channels.get(msg.topic) || new Set();
            pool.add(socket);
            channels.set(msg.topic, pool);
            socket.send(
              JSON.stringify({
                topic: msg.topic,
                ref: msg.ref,
                event: 'phx_reply',
                payload: { status: 'ok' },
              }),
            );
          } else if (msg.event === 'heartbeat') {
            socket.send(
              JSON.stringify({
                topic: msg.topic,
                ref: msg.ref,
                event: 'phx_reply',
                payload: { status: 'ok' },
              }),
            );
          } else if (msg.event === 'broadcast') {
            if (msg.payload.event === 'voice') {
              assert(msg.topic.startsWith('realtime:warmth-stage-v1-'));
              const parts = Object.values(msg.payload.payload.packets);
              assert(parts.length > 0 && parts.length < 16);
              for (const p of parts) assert.match(p.box, /^E1\./);
              wire.push(raw);
            } else if (msg.payload.event === 'refresh') assert.deepEqual(msg.payload.payload, {});
            else assert.match(msg.payload.payload.box, /^E1\./);
            for (const other of pool) if (other !== socket) other.send(raw);
          }
        });
        socket.onClose(() => pool?.delete(socket));
      });
    p.on('websocket', (ws) => ws.on('framesent', ({ payload }) => wire.push(String(payload))));
    await p.goto(base + '/os/Social.html' + (stars ? '#angel' : ''));
    if (stars) await p.locator('.st-hero').waitFor();
    else await btn(p, '匿名交流').waitFor();
    return p;
  }
  return {
    pool,
    browsers,
    errors,
    wire,
    V,
    btn,
    click,
    visible,
    dlg,
    shot,
    voiceCount,
    details,
    launch,
    remote,
  };
}
