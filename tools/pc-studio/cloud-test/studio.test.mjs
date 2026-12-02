// 雲端信箱（supabase/functions/studio/index.ts）的測試：用 fake-supabase.mjs 跑真的函式程式。
//   node --experimental-strip-types --test tools/pc-studio/cloud-test/studio.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { start } from './fake-supabase.mjs';

const SONG = Buffer.alloc(300 * 1024, 7), REF = Buffer.alloc(40 * 1024, 3);
const MIX = Buffer.alloc(120 * 1024, 1), VOC = Buffer.alloc(60 * 1024, 2), INST = Buffer.alloc(90 * 1024, 4);

async function setup(o) {
  const f = await start({ port: 0, accessTtl: 40 * 86400, ...o });   // 測試會把時鐘撥快幾天：登入先放長一點
  const me = f.session('me@example.com').access_token, other = f.session('other@example.com').access_token;
  async function call(method, path, { token = me, body, origin } = {}) {
    const h = { apikey: f.publishable };
    if (token) h.Authorization = 'Bearer ' + token;
    if (body !== undefined) h['Content-Type'] = 'application/json';
    if (origin) h.Origin = origin;
    const r = await fetch(f.fn + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    const t = await r.text();
    let j = null; try { j = t ? JSON.parse(t) : null; } catch { j = t; }
    return { status: r.status, j, h: r.headers };
  }
  const put = (url, buf, type = 'audio/mpeg') => fetch(url, { method: 'PUT', headers: { apikey: f.publishable, 'content-type': type, 'x-upsert': 'true' }, body: buf });
  const state = async () => (await fetch(f.url + '/__test/state')).json();
  const clock = (ms) => fetch(f.url + '/__test/clock', { method: 'POST', body: JSON.stringify({ offsetMs: ms }) });
  const pc = { id: 'pc-test-1', name: 'DESKTOP-ABC', version: '2.0.0', gpu: { name: 'NVIDIA GeForce RTX 4070', vramMB: 12282 }, ready: true, rvc: [] };
  async function newJob(extra = {}, token = me) {
    const c = await call('POST', '/jobs', { token, body: { private: true, title: '晴天（練習）', charId: 'c1', charName: '韓瑞俊', mode: 'preview', semitones: -12, song: { name: 'song.mp3', size: SONG.length, type: 'audio/mpeg' }, ref: { name: 'ref.mp3', size: REF.length, type: 'audio/mpeg' }, ...extra } });
    assert.equal(c.status, 201, JSON.stringify(c.j));
    assert.equal((await put(c.j.upload.song, SONG)).status, 200);
    if (c.j.upload.ref) assert.equal((await put(c.j.upload.ref, REF)).status, 200);
    const q = await call('POST', '/jobs/' + c.j.job.id + '/queue', { token });
    assert.equal(q.status, 200); assert.equal(q.j.job.status, 'queued');
    return c.j.job.id;
  }
  async function finish(id, parts = { mix: MIX, vocals: VOC, inst: INST }) {
    const u = await call('POST', '/pc/jobs/' + id + '/upload', { body: { pc, parts: Object.fromEntries(Object.entries(parts).map(([k, v]) => [k, { size: v.length }])) } });
    assert.equal(u.status, 200, JSON.stringify(u.j));
    for (const [k, v] of Object.entries(parts)) assert.equal((await put(u.j.upload[k], v, 'audio/mp4')).status, 200);
    return call('POST', '/pc/jobs/' + id + '/done', { body: { pc, result: { seconds: 30.0, semitonesUsed: -12, note: '原唱約 220 Hz', engine: 'seedvc', pcName: pc.name } } });
  }
  return { f, me, other, call, put, state, clock, pc, newJob, finish };
}

test('還沒架好：沒有表時老實說要跑 setup.sql；有表就自己建私人 bucket', async () => {
  const a = await setup({ tables: false });
  try {
    let r = await a.call('GET', '/', { token: '' });
    assert.equal(r.status, 200); assert.equal(r.j.ready, false); assert.equal(r.j.code, 'no_table'); assert.match(r.j.error, /setup\.sql/);
    r = await a.call('GET', '/status');
    assert.equal(r.status, 503); assert.equal(r.j.code, 'no_table');
    await fetch(a.f.url + '/__test/tables', { method: 'POST', body: JSON.stringify({ on: true }) });
    r = await a.call('GET', '/', { token: '' });
    assert.equal(r.j.ready, true);
    assert.equal((await a.state()).bucket, true, 'bucket 自動建好');
  } finally { await a.f.close(); }
});

test('登入、CORS', async () => {
  const a = await setup();
  try {
    assert.equal((await a.call('GET', '/status', { token: '' })).status, 401);
    const bad = await a.call('GET', '/status', { token: 'not-a-token' });
    assert.equal(bad.status, 401); assert.equal(bad.j.code, 'auth');
    let r = await fetch(a.f.fn + '/status', { method: 'OPTIONS', headers: { Origin: 'https://watermelon0307.github.io', 'Access-Control-Request-Method': 'GET' } });
    assert.equal(r.status, 204); assert.equal(r.headers.get('access-control-allow-origin'), 'https://watermelon0307.github.io');
    r = await fetch(a.f.fn + '/status', { method: 'OPTIONS', headers: { Origin: 'https://evil.example', 'Access-Control-Request-Method': 'GET' } });
    assert.equal(r.headers.get('access-control-allow-origin'), null);
    const ok = await a.call('GET', '/status', { origin: 'http://127.0.0.1:9011' });
    assert.equal(ok.status, 200); assert.equal(ok.h.get('access-control-allow-origin'), 'http://127.0.0.1:9011');
    assert.deepEqual(ok.j.pcs, []); assert.deepEqual(ok.j.jobs, []); assert.equal(ok.j.limits.keepDays, 7);
  } finally { await a.f.close(); }
});

test('送出前的檢查：只供個人聆聽、大小、參考音、排隊上限', async () => {
  const a = await setup();
  try {
    const base = { title: 'x', song: { name: 'a.mp3', size: 1000, type: 'audio/mpeg' }, ref: { name: 'r.mp3', size: 100 } };
    let r = await a.call('POST', '/jobs', { body: base });
    assert.equal(r.status, 400); assert.equal(r.j.code, 'private');
    r = await a.call('POST', '/jobs', { body: { ...base, private: true, song: { name: 'a.wav', size: 51 * 1024 * 1024 } } });
    assert.equal(r.status, 413);
    r = await a.call('POST', '/jobs', { body: { ...base, private: true, ref: null } });
    assert.equal(r.j.code, 'no_ref');
    r = await a.call('POST', '/jobs', { body: { ...base, private: true, semitones: 13 } });
    assert.equal(r.j.code, 'bad_semitones');
    r = await a.call('POST', '/jobs', { body: { ...base, private: true, engine: 'rvc', ref: null } });
    assert.equal(r.j.code, 'rvc_missing');
    // 檔案沒傳完不能排隊
    r = await a.call('POST', '/jobs', { body: { ...base, private: true } });
    assert.equal(r.status, 201);
    const q = await a.call('POST', '/jobs/' + r.j.job.id + '/queue');
    assert.equal(q.status, 409); assert.equal(q.j.code, 'upload_missing');
    for (let i = 0; i < 11; i++) assert.equal((await a.call('POST', '/jobs', { body: { ...base, private: true } })).status, 201);
    r = await a.call('POST', '/jobs', { body: { ...base, private: true } });
    assert.equal(r.status, 429); assert.equal(r.j.code, 'queue_full');
  } finally { await a.f.close(); }
});

test('整條：iPhone 放工作 → 電腦心跳、拿走、回報進度、放回結果 → iPhone 下載、刪掉（檔案跟著清）', async () => {
  const a = await setup();
  try {
    const id = await a.newJob();
    let s = await a.call('GET', '/status');
    assert.equal(s.j.jobs.length, 1); assert.equal(s.j.jobs[0].status, 'queued'); assert.equal(s.j.jobs[0].opts.charName, '韓瑞俊');
    assert.equal(s.j.pcs.length, 0, '電腦還沒來過');
    assert.ok(!JSON.stringify(s.j).includes('/song.'), '不把檔案路徑給 iPhone');
    // 電腦只打招呼
    let p = await a.call('POST', '/pc/poll', { body: { pc: a.pc, want: false, active: [] } });
    assert.equal(p.status, 200); assert.equal(p.j.job, null);
    s = await a.call('GET', '/status');
    assert.equal(s.j.pcs[0].online, true); assert.equal(s.j.pcs[0].name, 'DESKTOP-ABC'); assert.equal(s.j.pcs[0].info.gpu.name, 'NVIDIA GeForce RTX 4070');
    // 電腦拿工作
    p = await a.call('POST', '/pc/poll', { body: { pc: a.pc, want: true, active: [] } });
    assert.equal(p.j.job.id, id); assert.equal(p.j.job.opts.semitones, -12); assert.equal(p.j.job.status, 'running');
    const song = Buffer.from(await (await fetch(p.j.inputs.song)).arrayBuffer());
    const ref = Buffer.from(await (await fetch(p.j.inputs.ref)).arrayBuffer());
    assert.ok(song.equals(SONG)); assert.ok(ref.equals(REF));
    assert.equal(p.j.names.song, 'song.mp3');
    const p2 = await a.call('POST', '/pc/poll', { body: { pc: a.pc, want: true, active: [id] } });
    assert.equal(p2.j.job, null, '同一個工作不會給兩次');
    // 進度
    const pr = await a.call('POST', '/pc/jobs/' + id + '/progress', { body: { pc: a.pc, progress: { stage: 'convert', frac: 0.4, eta: 50, stages: [{ key: 'separate', state: 'done', sec: 12 }] } } });
    assert.equal(pr.j.canceled, false);
    let g = await a.call('GET', '/jobs/' + id);
    assert.equal(g.j.job.progress.stage, 'convert'); assert.equal(g.j.job.progress.frac, 0.4); assert.equal(g.j.downloads, undefined);
    // 別台電腦不能冒充回報
    const fake = await a.call('POST', '/pc/jobs/' + id + '/progress', { body: { pc: { id: 'pc-other' }, progress: {} } });
    assert.equal(fake.j.canceled, true);
    // 結果
    const d = await a.finish(id);
    assert.equal(d.status, 200, JSON.stringify(d.j)); assert.equal(d.j.job.status, 'done'); assert.equal(d.j.job.result.sizes.mix, MIX.length);
    let st = await a.state();
    assert.deepEqual(st.objects.map((o) => o.path.split('/').pop()).sort(), ['inst.m4a', 'mix.m4a', 'vocals.m4a'], '做完就刪掉歌檔和參考音');
    g = await a.call('GET', '/jobs/' + id);
    assert.ok(g.j.downloads.mix && g.j.downloads.vocals && g.j.downloads.inst);
    const mix = Buffer.from(await (await fetch(g.j.downloads.mix)).arrayBuffer());
    assert.ok(mix.equals(MIX));
    // iPhone 存好了：刪掉
    const del = await a.call('DELETE', '/jobs/' + id);
    assert.equal(del.j.deleted, true); assert.equal(del.j.was, 'done');
    st = await a.state();
    assert.equal(st.objects.length, 0); assert.equal(st.jobs.length, 0);
  } finally { await a.f.close(); }
});

test('別人的帳號看不到、刪不到；公開金鑰直接讀表是空的', async () => {
  const a = await setup();
  try {
    const id = await a.newJob();
    assert.equal((await a.call('GET', '/jobs/' + id, { token: a.other })).status, 404);
    assert.deepEqual((await a.call('GET', '/status', { token: a.other })).j.jobs, []);
    await a.call('DELETE', '/jobs/' + id, { token: a.other });
    assert.equal((await a.state()).jobs.length, 1, '還在');
    const p = await a.call('POST', '/pc/poll', { token: a.other, body: { pc: a.pc, want: true, active: [] } });
    assert.equal(p.j.job, null, '別人的電腦拿不到她的工作');
    const r = await fetch(a.f.url + '/rest/v1/studio_jobs?select=*', { headers: { apikey: a.f.publishable, Authorization: 'Bearer ' + a.me } });
    assert.deepEqual(await r.json(), []);
    const ob = await fetch(a.f.url + '/storage/v1/object/list/studio', { method: 'POST', headers: { apikey: a.f.publishable, 'content-type': 'application/json' }, body: JSON.stringify({ prefix: (await a.state()).jobs[0].user_id + '/' + id }) });
    assert.deepEqual(await ob.json(), []);
  } finally { await a.f.close(); }
});

test('做到一半在 iPhone 取消：檔案刪掉、電腦下一次回報就知道要停、結果放不回來', async () => {
  const a = await setup();
  try {
    const id = await a.newJob();
    await a.call('POST', '/pc/poll', { body: { pc: a.pc, want: true, active: [] } });
    const del = await a.call('DELETE', '/jobs/' + id);
    assert.equal(del.j.was, 'running');
    assert.equal((await a.state()).objects.length, 0);
    assert.equal((await a.call('GET', '/jobs/' + id)).status, 404);
    assert.equal((await a.call('GET', '/status')).j.jobs.length, 0);
    const pr = await a.call('POST', '/pc/jobs/' + id + '/progress', { body: { pc: a.pc, progress: { stage: 'mix' } } });
    assert.equal(pr.j.canceled, true);
    const u = await a.call('POST', '/pc/jobs/' + id + '/upload', { body: { pc: a.pc, parts: { mix: { size: 10 } } } });
    assert.equal(u.status, 409); assert.equal(u.j.canceled, true);
  } finally { await a.f.close(); }
});

test('電腦重開、睡著：沒做完的放回排隊，三次都沒做完就算失敗', async () => {
  const a = await setup();
  try {
    const id = await a.newJob();
    await a.call('POST', '/pc/poll', { body: { pc: a.pc, want: true, active: [] } });
    // 重開：電腦說自己沒在做
    await a.call('POST', '/pc/poll', { body: { pc: a.pc, want: false, active: [] } });
    let g = await a.call('GET', '/jobs/' + id);
    assert.equal(g.j.job.status, 'queued');
    assert.equal(g.j.job.attempts, 1, '重開也算一次');
    // 睡著：拿走後 21 分鐘沒消息（第 2、3 次）
    for (let i = 2; i <= 3; i++) {
      const p = await a.call('POST', '/pc/poll', { body: { pc: a.pc, want: true, active: [] } });
      assert.equal(p.j.job.id, id); assert.equal(p.j.job.attempts, i);
      await a.clock((i - 1) * 21 * 60_000);
      g = await a.call('GET', '/jobs/' + id);   // 任何一個呼叫都會順便清
      if (i < 3) assert.equal(g.j.job.status, 'queued');
    }
    assert.equal(g.j.job.status, 'failed'); assert.equal(g.j.job.error.code, 'stale');
    assert.equal((await a.state()).objects.length, 0, '失敗也刪掉歌檔');
  } finally { await a.f.close(); }
});

test('7 天後全部自動刪（就算 iPhone 一直沒來拿）', async () => {
  const a = await setup();
  try {
    const id = await a.newJob();
    await a.call('POST', '/pc/poll', { body: { pc: a.pc, want: true, active: [] } });
    await a.finish(id);
    assert.equal((await a.state()).objects.length, 3);
    await a.clock(6 * 86400_000);
    assert.equal((await a.call('GET', '/jobs/' + id)).j.job.status, 'done', '6 天還在');
    await a.clock(7 * 86400_000 + 60_000);
    assert.equal((await a.call('GET', '/jobs/' + id)).status, 404);
    const st = await a.state();
    assert.equal(st.objects.length, 0); assert.equal(st.jobs.length, 0);
  } finally { await a.f.close(); }
});

test('電腦上直接做的翻唱也放進信箱，iPhone 拿得到；失敗的會老實記下來', async () => {
  const a = await setup();
  try {
    let r = await a.call('POST', '/pc/jobs', { body: { pc: a.pc, title: '小幸運', charName: '韓瑞俊', mode: 'full', semitones: 0 } });
    assert.equal(r.status, 400); assert.equal(r.j.code, 'private');
    r = await a.call('POST', '/pc/jobs', { body: { pc: a.pc, private: true, title: '小幸運', charName: '韓瑞俊', mode: 'full', semitones: 0 } });
    assert.equal(r.status, 201); assert.equal(r.j.job.origin, 'pc'); assert.equal(r.j.job.status, 'running');
    const d = await a.finish(r.j.job.id, { mix: MIX });
    assert.equal(d.j.job.status, 'done');
    const s = await a.call('GET', '/status');
    assert.equal(s.j.jobs[0].origin, 'pc'); assert.equal(s.j.jobs[0].title, '小幸運');
    const g = await a.call('GET', '/jobs/' + r.j.job.id);
    assert.ok(g.j.downloads.mix); assert.equal(g.j.downloads.vocals, undefined);
    // 失敗
    const id = await a.newJob();
    await a.call('POST', '/pc/poll', { body: { pc: a.pc, want: true, active: [] } });
    await a.call('POST', '/pc/jobs/' + id + '/fail', { body: { pc: a.pc, error: { code: 'vram', msg: '顯示卡記憶體不夠' } } });
    const f = await a.call('GET', '/jobs/' + id);
    assert.equal(f.j.job.status, 'failed'); assert.equal(f.j.job.error.msg, '顯示卡記憶體不夠');
    assert.ok(!(await a.state()).objects.some((o) => o.path.includes(id)), '失敗的也不留她的歌');
  } finally { await a.f.close(); }
});

test('太頻繁就擋（STUDIO_PER_MIN）', async () => {
  const a = await setup({ env: { STUDIO_PER_MIN: '5' } });
  try {
    for (let i = 0; i < 5; i++) assert.equal((await a.call('GET', '/status')).status, 200);
    const r = await a.call('GET', '/status');
    assert.equal(r.status, 429); assert.equal(r.j.code, 'rate');
  } finally { await a.f.close(); }
});

test('只有 STUDIO_USERS 裡的帳號能用：沒設就算還沒架好；別人註冊了也進不來', async () => {
  const none = await setup({ env: { STUDIO_USERS: '' } });
  try {
    let r = await none.call('GET', '/', { token: '' });
    assert.equal(r.j.ready, false); assert.equal(r.j.code, 'no_users'); assert.match(r.j.error, /STUDIO_USERS/);
    r = await none.call('GET', '/status');
    assert.equal(r.status, 503); assert.equal(r.j.code, 'no_users');
  } finally { await none.f.close(); }
  const users = [{ email: 'me@example.com', password: 'p1' }, { email: 'other@example.com', password: 'p2' }, { email: 'stranger@example.com', password: 'p3' }];
  const a = await setup({ users, env: { STUDIO_USERS: ' Me@Example.com ' } });
  try {
    assert.equal((await a.call('GET', '/status')).status, 200, 'email 不分大小寫');
    const s = a.f.session('stranger@example.com').access_token;
    let r = await a.call('GET', '/status', { token: s });
    assert.equal(r.status, 403); assert.equal(r.j.code, 'not_allowed');
    r = await a.call('POST', '/jobs', { token: s, body: { private: true, song: { name: 'a.mp3', size: 1000 }, ref: { name: 'r.mp3', size: 100 } } });
    assert.equal(r.status, 403, '陌生帳號不能放檔案');
    assert.equal((await a.state()).jobs.length, 0);
  } finally { await a.f.close(); }
  // 也可以填使用者 ID
  const b = await setup({ users: [{ id: '11111111-2222-3333-4444-555555555555', email: 'me@example.com', password: 'p1' }, { email: 'other@example.com', password: 'p2' }], env: { STUDIO_USERS: '11111111-2222-3333-4444-555555555555' } });
  try {
    assert.equal((await b.call('GET', '/status')).status, 200);
    assert.equal((await b.call('GET', '/status', { token: b.other })).status, 403);
  } finally { await b.f.close(); }
});

test('電腦一直在同一首重開：第三次就算失敗、檔案刪掉，後面那首照做', async () => {
  const a = await setup();
  try {
    const bad = await a.newJob({ title: '壞掉的歌' });
    const good = await a.newJob({ title: '下一首' });
    for (let i = 1; i <= 3; i++) {
      const p = await a.call('POST', '/pc/poll', { body: { pc: a.pc, want: true, active: [] } });
      assert.equal(p.j.job.id, bad); assert.equal(p.j.job.attempts, i);
    }
    // 第三次也是做到一半就重開：這次不再放回去
    const p = await a.call('POST', '/pc/poll', { body: { pc: a.pc, want: true, active: [] } });
    const g = await a.call('GET', '/jobs/' + bad);
    assert.equal(g.j.job.status, 'failed'); assert.equal(g.j.job.error.code, 'restart'); assert.match(g.j.job.error.msg, /三次/);
    assert.equal(p.j.job.id, good, '後面那首不會一直被卡住');
    const left = (await a.state()).objects.map((o) => o.path);
    assert.ok(!left.some((k) => String(k).includes(bad)), '壞掉那首的檔案刪掉了：' + JSON.stringify(left));
  } finally { await a.f.close(); }
});

test('排隊前看實際傳上來的大小：比說的大、或超過上限就不收', async () => {
  const a = await setup();
  try {
    const c = await a.call('POST', '/jobs', { body: { private: true, title: 'x', song: { name: 's.mp3', size: 1000 }, ref: { name: 'r.mp3', size: 100 } } });
    assert.equal(c.status, 201);
    await a.put(c.j.upload.song, Buffer.alloc(1000));
    await a.put(c.j.upload.ref, Buffer.alloc(11 * 1024 * 1024));
    const q = await a.call('POST', '/jobs/' + c.j.job.id + '/queue');
    assert.equal(q.status, 413); assert.equal(q.j.code, 'too_big'); assert.match(q.j.error, /參考音/);
    const st = await a.state();
    assert.equal(st.objects.length, 0, '檔案刪掉了'); assert.equal(st.jobs.length, 0, '工作也拿掉了');
    // 說的跟傳的差很多（沒超過上限）也不收
    const c2 = await a.call('POST', '/jobs', { body: { private: true, title: 'y', song: { name: 's.mp3', size: 1000 }, ref: { name: 'r.mp3', size: 100 } } });
    await a.put(c2.j.upload.song, Buffer.alloc(3 * 1024 * 1024));
    await a.put(c2.j.upload.ref, Buffer.alloc(100));
    const q2 = await a.call('POST', '/jobs/' + c2.j.job.id + '/queue');
    assert.equal(q2.status, 413); assert.match(q2.j.error, /大小不一樣/);
  } finally { await a.f.close(); }
});

test('一個帳號在信箱裡最多放 300 MB', async () => {
  const a = await setup();
  try {
    for (let i = 0; i < 6; i++) {
      const c = await a.call('POST', '/jobs', { body: { private: true, title: 'n' + i, song: { name: 's.mp3', size: 45 * 1024 * 1024 }, ref: { name: 'r.mp3', size: 5 * 1024 * 1024 } } });
      assert.equal(c.status, 201, 'i=' + i + ' ' + JSON.stringify(c.j));
    }
    const c = await a.call('POST', '/jobs', { body: { private: true, title: 'over', song: { name: 's.mp3', size: 1024 * 1024 }, ref: { name: 'r.mp3', size: 1000 } } });
    assert.equal(c.status, 429); assert.equal(c.j.code, 'box_full');
  } finally { await a.f.close(); }
});

test('電腦正要放回結果時她剛好在 iPhone 取消：不會「復活」成做好了', async () => {
  const a = await setup();
  try {
    const id = await a.newJob();
    const p = await a.call('POST', '/pc/poll', { body: { pc: a.pc, want: true, active: [] } });
    assert.equal(p.j.job.id, id);
    const u = await a.call('POST', '/pc/jobs/' + id + '/upload', { body: { pc: a.pc, parts: { mix: { size: 50 } } } });
    await a.put(u.j.upload.mix, Buffer.alloc(50), 'audio/mp4');
    // 在 pcDone 讀完狀態、還沒寫回之前取消：用 fake 的鉤子在刪輸入檔那一下插進 DELETE
    await fetch(a.f.url + '/__test/hook', { method: 'POST', body: JSON.stringify({ onRemove: '/jobs/' + id, token: a.me }) });
    const d = await a.call('POST', '/pc/jobs/' + id + '/done', { body: { pc: a.pc, result: {} } });
    assert.equal(d.status, 409); assert.equal(d.j.canceled, true);
    const g = await a.call('GET', '/jobs/' + id);
    assert.equal(g.status, 404, '取消的工作不會變成「做好了」');
    assert.equal((await a.state()).objects.length, 0, '結果檔也刪了');
  } finally { await a.f.close(); }
});
