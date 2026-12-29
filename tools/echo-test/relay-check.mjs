// Opt-in, bounded, hosted acceptance for our own Pages and Realtime projects.
// Never joins a user's room or obtains a user token, microphone or real profile.
import { createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import assert from 'node:assert/strict';
const site = 'https://watermelon0307.github.io';
if (process.env.ECHO_HOSTED_AUDIO !== '1') {
  console.log('SKIP hosted check (requires explicit ECHO_HOSTED_AUDIO=1)');
  process.exit(0);
}
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({
  executablePath:
    process.env.CHROMIUM_PATH || (existsSync('/usr/bin/chromium') ? '/usr/bin/chromium' : undefined),
});
const context = await browser.newContext({ serviceWorkers: 'block', permissions: [] });
const page = await context.newPage();
const show = ({ kind, width, samples, elapsed, total }) => {
  const sorted = samples.slice().sort((a, b) => a - b);
  const q = (f) => sorted[Math.ceil(sorted.length * f) - 1];
  assert.equal(samples.length, total, 'Incomplete delivery, no further stages');
  console.log(
    kind +
      ' · ' +
      width +
      ' concurrent · ' +
      total +
      '/' +
      total +
      ' · p50 ' +
      q(0.5).toFixed(1) +
      ' ms · p95 ' +
      q(0.95).toFixed(1) +
      ' ms · max ' +
      q(1).toFixed(1) +
      ' ms · elapsed ' +
      elapsed.toFixed(1) +
      ' ms',
  );
  assert.ok(q(0.95) < 1200 && q(1) < 2000, 'Slow stage, no further load');
};
try {
  const res = await page.goto(site + '/os/Social.html', { waitUntil: 'load', timeout: 15000 });
  assert.equal(res.status(), 200);
  assert.equal(new URL(page.url()).origin, site);
  await page.addScriptTag({ url: site + '/yowen-auth-config.js' });
  for (const width of [1, 2, 4]) {
    const result = await page.evaluate(async (width) => {
      const samples = [],
        start = performance.now();
      for (const path of ['/os/Social.html', '/os/social/echo.mjs', '/os/social/echo-voice.mjs']) {
        await Promise.all(
          Array.from({ length: width }, async () => {
            const stamp = performance.now();
            const reply = await fetch(path, {
              cache: 'no-store',
              credentials: 'omit',
              redirect: 'error',
              signal: AbortSignal.timeout(2500),
            });
            if (reply.status !== 200 || (await reply.arrayBuffer()).byteLength < 512)
              throw Error('Pages check stopped');
            const elapsed = performance.now() - stamp;
            if (elapsed > 2000) throw Error('Pages delay limit');
            samples.push(elapsed);
          }),
        );
        await new Promise((r) => setTimeout(r, 350));
      }
      return { kind: 'Pages GET', width, samples, total: width * 3, elapsed: performance.now() - start };
    }, width);
    show(result);
  }
  for (const width of [1, 2]) {
    const result = await page.evaluate(async (width) => {
      const { newSeat, openSession } = await import('/os/social/echo-keys.mjs');
      const config = window.YOWEN_AUTH_CONFIG;
      if (
        config?.supabaseUrl !== 'https://lsgxrixqabdtlabjqyuz.supabase.co' ||
        !config?.supabasePublishableKey?.startsWith('sb_publishable_')
      )
        throw Error('Unexpected project');
      const address = new URL('wss://lsgxrixqabdtlabjqyuz.supabase.co/realtime/v1/websocket');
      address.searchParams.set('vsn', '1.0.0');
      address.searchParams.set('apikey', config.supabasePublishableKey);
      const samples = [],
        sockets = [],
        senders = [];
      const frames = 24,
        total = width * frames * 2;
      const pace = (ms) => new Promise((r) => setTimeout(r, ms));
      let failure,
        done = false;
      function guard(ok) {
        if (!ok || failure) throw Error('WSS stage stopped');
      }
      function add(keys, own, other) {
        const s = new WebSocket(address);
        sockets.push(s);
        let ref = 0,
          rx = Promise.resolve(),
          ready = false;
        function write(event, payload) {
          guard(!done && s.readyState === WebSocket.OPEN && s.bufferedAmount < 8192);
          s.send(JSON.stringify({ topic: keys.topic, event, payload, ref: String(++ref) }));
        }
        s.onopen = () =>
          write('phx_join', {
            config: { private: false, broadcast: { ack: false, self: false }, presence: { enabled: false } },
          });
        s.onclose = s.onerror = () => {
          if (!done) failure = true;
        };
        s.onmessage = (e) => {
          rx = rx
            .then(async () => {
              const msg = JSON.parse(e.data);
              guard(msg.topic === keys.topic);
              if (msg.event === 'phx_reply' && msg.ref === '1') {
                guard(msg.payload?.status === 'ok');
                ready = true;
                return;
              }
              if (msg.event === 'system') {
                guard(msg.payload?.status !== 'error');
                return;
              }
              guard(ready && msg.event === 'broadcast' && msg.payload.event === 'echo');
              const pkt = msg.payload.payload;
              const data = await keys.open(pkt);
              const record = other.get(pkt.seq);
              guard(
                record && record.data.length === data.length && record.data.every((v, i) => v === data[i]),
              );
              other.delete(pkt.seq);
              const elapsed = performance.now() - record.stamp;
              guard(elapsed < 2000);
              samples.push(elapsed);
            })
            .catch(() => {
              failure = true;
            });
        };
        senders.push({
          ready: () => ready,
          send: async () => {
            guard(ready && own.size < 12);
            const stamp = performance.now();
            const data = crypto.getRandomValues(new Uint8Array(961));
            data[0] = 2;
            const payload = await keys.seal(data);
            own.set(payload.seq, { data, stamp });
            write('broadcast', { type: 'broadcast', event: 'echo', payload });
          },
        });
      }
      try {
        for (let i = 0; i < width; i++) {
          const [a, b] = await Promise.all([newSeat(), newSeat()]);
          const state = { room: crypto.randomUUID(), topic: 'daily' };
          const nonce = crypto.randomUUID();
          const one = await openSession(a, { ...state, first: true, key: b.pub });
          const two = await openSession(b, { ...state, first: false, key: a.pub });
          const l = new Map(),
            r = new Map();
          add(await one.audio(nonce), l, r);
          add(await two.audio(nonce), r, l);
        }
        const deadline = performance.now() + 8000;
        while (!senders.every((s) => s.ready())) {
          guard(performance.now() < deadline);
          await pace(25);
        }
        const start = performance.now();
        for (let i = 0; i < frames; i++) {
          guard(!failure);
          await Promise.all(senders.map((s) => s.send()));
          await pace(120);
        }
        const drain = performance.now() + 2000;
        while (samples.length !== total && performance.now() < drain) {
          guard(!failure);
          await pace(15);
        }
        guard(!failure);
        return {
          kind: 'WSS pairs, encrypted frames',
          width,
          samples,
          elapsed: performance.now() - start,
          total,
        };
      } finally {
        done = true;
        for (const s of sockets) s.close();
      }
    }, width);
    show(result);
  }
  console.log(
    'PASS · 21 Pages requests · 144 validated 961-byte encrypted frames · 3 ephemeral pairs · 0 real accounts',
  );
} finally {
  await browser.close();
}
