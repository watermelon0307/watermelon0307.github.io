// 觸發器的監聽：芝芝開著時才會跑。每個函式收 { trigger, flow, emit, signal, report }，回傳停止的函式。
//   emit(資料)：發生了一次；report({ ok, text, need:{ label, run } })：現在的狀況，流程頁會顯示（例如「等你允許讀取位置」）。
// 輪詢的第一次只記下目前有哪些，不會把舊的文章、舊的信全部跑一遍；看到哪裡記在 kv，關掉再開不會重複。
import { settings } from '../../core/settings.mjs';
import { db } from '../../core/db.mjs';
import { modules } from '../../core/registry.mjs';
import { route } from '../../core/router.mjs';
import { nowISO, timeOf } from '../../core/time.mjs';
import { readRss } from './web.mjs';
import { pointOf, repoOf } from './triggers.mjs';
import { clampNum, clip, fail, oneLine, toText } from './util.mjs';

const MIN = 60000, SEEN = 500, BURST = 20;
const stateKey = (o) => `flow.watch:${o.flow?.id || 'try'}:${o.trigger.type}`, sameSet = (a, b) => JSON.stringify(a) === JSON.stringify(b);
// 換了網址、專案或條件，之前看到哪裡就不算了
const readState = async (o, sig) => { const s = await db.kvGet(stateKey(o)); return s && sameSet(s.sig, sig) ? s : { sig }; }, saveState = (o, s) => db.kvSet(stateKey(o), s);
// 好幾個分頁同時開著時，同一條流程一次只讓一頁去看
const alone = (key, fn) => (navigator.locks ? navigator.locks.request('chizu:' + key, { ifAvailable: true }, (lock) => (lock ? fn() : null)) : fn());
const clock = (t = nowISO()) => timeOf(t);
const say = (e) => toText(e?.message) || '沒有成功';

// ---------- 每隔一段時間去看 ----------
/** look(state) → { state, items:[要送出的資料，舊到新], note, wait 分鐘 }；自己處理失敗後放慢、離線先等、回來再接著 */
export function poll(o, { minutes, sig, look }) {
  let timer = 0, dead = false, bad = 0; const later = (ms) => { clearTimeout(timer); if (!dead) timer = setTimeout(go, Math.min(Math.max(ms, 1000), 2 ** 31 - 1)); };
  async function go() {
    if (dead) return; if (navigator.onLine === false) { o.report({ ok: false, text: '現在沒有網路，連上之後會自己接著看' }); return; }                  // online 事件會叫醒
    let wait = minutes * MIN;
    try {
      const r = await alone(stateKey(o), async () => {
        const s = await readState(o, sig), left = s.at ? Date.parse(s.at) + Math.max(minutes, s.wait || 0) * MIN - Date.now() : 0; if (left > 1000) return { left, s };
        const got = await look(s); if (dead) return null; await saveState(o, { ...s, ...got.state, sig, at: nowISO(), wait: got.wait || 0 }); return got;
      });
      if (dead) return; bad = 0; if (r?.left) { wait = r.left; o.report({ ok: true, text: `上次 ${clock(r.s.at)} 看過，沒有漏掉` }); } else if (r) { const l = (r.items || []).slice(-BURST); for (const x of l) o.emit(x); o.report({ ok: true, text: r.note || (l.length ? `${clock()} 看到 ${l.length} 筆新的` : `${clock()} 看過，沒有新的`) }); if (r.wait) wait = Math.max(wait, r.wait * MIN); } else wait = 30000;
    } catch (e) { if (dead || e.name === 'AbortError') return; bad++; wait = Math.min(Math.max((e.retryAfter || 0) * 1000, minutes * MIN * 2 ** Math.min(bad - 1, 5)), 6 * 60 * MIN); o.report({ ok: false, text: `${say(e)}（${Math.max(1, Math.round(wait / MIN))} 分鐘後再試）` }); }
    later(wait);
  }
  const wake = () => later(1500); window.addEventListener('online', wake); o.report({ ok: true, text: '開始看了' }); go();
  return () => { dead = true; clearTimeout(timer); window.removeEventListener('online', wake); };
}
const idle = (o, text) => { o.report({ ok: false, text }); return () => {}; };
/** 和上次比，挑出新的。第一次（還沒有紀錄）只記下來 */
function fresh(state, list, idOf) { const seen = new Set(state.seen || []), news = state.seen ? list.filter((x) => !seen.has(idOf(x))) : []; return { news, seen: [...list.map(idOf), ...(state.seen || [])].filter((x, i, a) => a.indexOf(x) === i).slice(0, SEEN) }; }

export function rss(o) {
  const t = o.trigger, url = toText(t.url).trim(); if (!url && !t.connection) return idle(o, '還沒填訂閱網址');
  return poll(o, { minutes: clampNum(t.everyMinutes, 60, 15, 10080), sig: [url, t.connection || ''], look: async (s) => {
    const list = (await readRss({ url, connection: t.connection, limit: 40, days: 0, signal: o.signal })).map((i) => ({ ...i, id: i.id || i.link || i.title })), { news, seen } = fresh(s, list, (i) => i.id);
    return { state: { seen }, items: news.reverse().map((i) => ({ item: i, title: i.title, link: i.link, text: i.text, at: i.at || nowISO() })), note: s.seen ? '' : `${clock()} 記下目前的 ${list.length} 篇，之後有新的才會執行` };
  } });
}

const EVENTS = { PushEvent: 'push', IssuesEvent: 'issues', PullRequestEvent: 'pull_request', ReleaseEvent: 'release', IssueCommentEvent: 'comment', CommitCommentEvent: 'comment', PullRequestReviewEvent: 'comment', PullRequestReviewCommentEvent: 'comment', WatchEvent: 'star' }, DID = { opened: '新增', closed: '關閉', reopened: '重新打開', merged: '合併', edited: '修改', published: '發布', created: '新增', labeled: '加上標籤', assigned: '指派' };
/** GitHub 的一筆動態 → 流程用的樣子；不認得的回 null */
export function githubEvent(e, repo) {
  const type = EVENTS[e.type], p = e.payload || {}, who = e.actor?.display_login || e.actor?.login || '', base = `https://github.com/${repo}`, did = DID[p.action] || p.action || ''; if (!type) return null; let title = '', text = '', url = base;
  if (type === 'push') { const n = p.size ?? p.distinct_size ?? p.commits?.length, br = String(p.ref || '').replace('refs/heads/', ''); title = `推送${n ? ` ${n} 個提交` : ''}到 ${br}`; text = (p.commits || []).map((c) => '- ' + oneLine(c.message, 100)).join('\n'); url = p.before && p.head ? `${base}/compare/${p.before.slice(0, 12)}...${p.head.slice(0, 12)}` : `${base}/commits/${br}`; }
  if (type === 'issues') { const i = p.issue || {}; title = `${did}議題 #${i.number ?? ''} ${i.title || ''}`.trim(); text = clip(i.body || '', 2000); url = i.html_url || `${base}/issues/${i.number || ''}`; }
  if (type === 'pull_request') { const r = p.pull_request || {}, n = p.number ?? r.number ?? ''; title = `${r.merged ? '合併' : did}合併請求 #${n} ${r.title || ''}`.trim(); text = clip(r.body || '', 2000); url = r.html_url || `${base}/pull/${n}`; }
  if (type === 'release') { const r = p.release || {}; title = `${did || '發布'} ${r.name || r.tag_name || '新版本'}`; text = clip(r.body || '', 4000); url = r.html_url || `${base}/releases`; }
  if (type === 'comment') { const c = p.comment || p.review || {}, on = p.issue?.number || p.pull_request?.number; title = `${who} 留言${on ? `在 #${on}${p.issue?.title ? ' ' + p.issue.title : ''}` : ''}`; text = clip(c.body || '', 2000); url = c.html_url || base; }
  if (type === 'star') title = `${who} 收藏了專案`; return { id: String(e.id), type, title: clip(title, 160), text, by: who, url, at: e.created_at || nowISO() };
}
export function github(o) {
  const t = o.trigger, repo = repoOf(t.repo); if (!repo) return idle(o, '還沒填專案，格式是 owner/name'); const want = t.events?.length ? t.events : Object.values(EVENTS);
  return poll(o, { minutes: clampNum(t.everyMinutes, 15, 5, 10080), sig: [repo, t.connection || ''], look: async (s) => {
    const path = `/repos/${repo}/events`, opt = { as: 'text', accept: [304], signal: o.signal, name: 'GitHub', query: { per_page: 50 }, headers: { Accept: 'application/vnd.github+json', ...(s.etag ? { 'If-None-Match': s.etag } : {}) } };
    const r = t.connection ? await (await import('../../connect/connections.mjs')).requestWith(t.connection, { url: path, ...opt }) : await (await import('../../connect/http.mjs')).request('https://api.github.com' + path, opt);
    // 對方說多久看一次就照做；次數快用完時等到重新計算那一刻
    const h = (k) => r.headers?.get?.(k), out = h('x-ratelimit-remaining') === '0' ? (Number(h('x-ratelimit-reset')) * 1000 - Date.now()) / MIN : 0, wait = Math.max(Math.ceil((Number(h('x-poll-interval')) || 60) / 60), Math.ceil(out)), etag = h('etag') || s.etag || null; if (r.status === 304) return { state: { etag }, items: [], wait };
    const list = JSON.parse(r.data || '[]').map((e) => githubEvent(e, repo)).filter(Boolean), { news, seen } = fresh(s, list, (e) => e.id); return { state: { etag, seen }, wait, items: news.filter((e) => want.includes(e.type)).reverse().map((e) => ({ event: e, title: e.title, text: e.text, url: e.url, by: e.by, at: e.at })), note: s.seen ? '' : `${clock()} 開始看 ${repo}，之後有新動態才會執行` };
  } });
}
export function mail(o) {
  const t = o.trigger; if (!t.connection) return idle(o, '還沒選信箱。到「應用連接」加入信箱，再回來選'); const query = toText(t.query).trim();
  return poll(o, { minutes: clampNum(t.everyMinutes, 10, 5, 10080), sig: [t.connection, query], look: async (s) => {
    const { runAction } = await import('../../connect/connections.mjs'), r = await runAction(t.connection, 'search_mail', { query: `${query}${/newer_than:|after:/.test(query) ? '' : ' newer_than:2d'}`.trim(), limit: 20 }, { signal: o.signal }), list = r.mails || [], { news, seen } = fresh(s, list, (m) => m.id);
    return { state: { seen }, items: news.reverse().map((m) => ({ mail: m, subject: m.subject || '', from: m.from || '', text: m.text || '', at: m.at || nowISO() })), note: s.seen ? '' : `${clock()} 連上信箱，之後收到新的信才會執行` };
  } });
}
export function webhook(o) {
  const t = o.trigger, topic = toText(t.topic).trim(), server = toText(t.server).trim() || 'https://ntfy.sh'; if (!topic) return idle(o, '還沒設定主題名稱'); if (!t.agree) return idle(o, '還沒同意內容會經過 ntfy 伺服器，所以沒有開始聽'); if (settings.peek('ai.localOnly', false)) return idle(o, '現在是純本機模式，不會連到外面');
  let stop = null, dead = false; const sig = [server, topic];
  (async () => {
    const [{ listenTopic }, s] = await Promise.all([import('../../connect/services/ntfy.mjs'), readState(o, sig)]); if (dead) return; const seen = new Set(s.seen || []);
    stop = listenTopic({ url: server, topic, since: s.last || String(Math.floor(Date.now() / 1000)) }, async (m) => {
      if (dead || seen.has(m.id)) return; seen.add(m.id); const mine = await alone(stateKey(o) + m.id, async () => { const now = await readState(o, sig); if (now.seen?.includes(m.id)) return false; await saveState(o, { ...now, sig, last: m.id, at: nowISO(), seen: [m.id, ...(now.seen || [])].slice(0, 100) }); return true; }); if (!mine || dead) return;
      const text = toText(m.message); let data = null; try { data = JSON.parse(text); } catch { /* 不是 JSON 就用文字 */ } o.emit({ data: data ?? { text }, text, title: m.title || '', at: m.at || nowISO() }); o.report({ ok: true, text: `${clock()} 收到一筆` });
    }, (st) => { if (!dead) o.report(st === 'open' ? { ok: true, text: '正在聽' } : { ok: false, text: '和 ntfy 的連線斷了，正在重新連' }); });
  })().catch((e) => { if (!dead) o.report({ ok: false, text: say(e) }); });
  return () => { dead = true; stop?.(); };
}

// ---------- 要使用者允許的 ----------
/** 已經允許就直接開始；還沒問過就交給畫面上的按鈕，不在使用者沒按東西時跳出瀏覽器的詢問 */
function ask(o, { name, label, waiting, denied, start }) {
  let dead = false, stop = null; const go = async () => { if (dead || stop) return; try { stop = await start(); if (dead) stop?.(); } catch (e) { stop = null; if (!dead) o.report({ ok: false, text: say(e), need: { label: '再試一次', run: go } }); } };
  (async () => { const p = await navigator.permissions?.query?.({ name }).catch(() => null), look = () => { if (dead) return; if (!p || p.state === 'prompt') { if (!stop) o.report({ ok: false, text: waiting, need: { label, run: go } }); } else if (p.state === 'granted') go(); else { stop?.(); stop = null; o.report({ ok: false, text: denied }); } }; look(); if (p) p.onchange = look; })();
  return () => { dead = true; stop?.(); };
}
const rad = (d) => (d * Math.PI) / 180;
export const metres = (a, b) => { const dx = rad(b.lat - a.lat), dy = rad(b.lng - a.lng), h = Math.sin(dx / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dy / 2) ** 2; return Math.round(12742000 * Math.asin(Math.min(1, Math.sqrt(h)))); };
export function location(o) {
  const t = o.trigger, spot = pointOf(t), radius = clampNum(t.radius, 200, 50, 5000), on = t.on === 'leave' ? 'leave' : 'arrive'; if (!spot) return idle(o, '還沒選地點'); if (!navigator.geolocation) return idle(o, '這個瀏覽器不能讀取位置'); const sig = [spot.lat, spot.lng, radius];
  return ask(o, {
    name: 'geolocation', label: '允許讀取位置', waiting: '要你允許讀取位置才能開始', denied: '位置被關掉了，要到瀏覽器的網站設定重新打開',
    start: async () => {
      const s = await readState(o, sig); let inside = s.at && Date.now() - Date.parse(s.at) < 24 * 60 * MIN ? s.inside ?? null : null;             // 隔了一天以上，之前在不在裡面就不準了
      const id = navigator.geolocation.watchPosition(({ coords: c }) => {
        const far = metres(spot, { lat: c.latitude, lng: c.longitude }); if (c.accuracy > Math.max(radius * 1.5, 150)) { o.report({ ok: true, text: `現在的定位不夠準（誤差約 ${Math.round(c.accuracy)} 公尺），先等等` }); return; }
        const now = far <= radius ? true : far > radius * 1.2 + Math.min(c.accuracy, 60) ? false : inside, was = inside; if (now === null) return; inside = now; o.report({ ok: true, text: `距離約 ${far >= 1000 ? (far / 1000).toFixed(1) + ' 公里' : far + ' 公尺'}` });
        if (now !== was) { saveState(o, { sig, inside: now, at: nowISO() }).catch(() => {}); if (was !== null && now === (on === 'arrive')) o.emit({ on, place: spot.name || '', distance: far, at: nowISO() }); }
      }, (e) => o.report({ ok: false, text: e.code === 1 ? '位置被關掉了，要到瀏覽器的網站設定重新打開' : '現在讀不到位置，會繼續試' }), { enableHighAccuracy: radius < 300, maximumAge: 30000, timeout: 60000 });
      o.report({ ok: true, text: '正在看你的位置' }); return () => navigator.geolocation.clearWatch(id);
    }
  });
}
const readTag = (records) => { for (const r of records || []) { try { if (r.recordType === 'text') return new TextDecoder(r.encoding || 'utf-8').decode(r.data); if (r.recordType === 'url') return new TextDecoder().decode(r.data); } catch { /* 讀不出這一段就看下一段 */ } } return ''; };
export function nfc(o) {
  if (!('NDEFReader' in window)) return idle(o, '這個瀏覽器讀不到 NFC。目前只有 Android 上的 Chrome 可以'); const want = toText(o.trigger.serial).trim().toLowerCase();
  return ask(o, { name: 'nfc', label: '允許讀取 NFC', waiting: '要你允許讀取 NFC 才能開始', denied: 'NFC 被關掉了，要到瀏覽器的網站設定重新打開', start: async () => {
    const ctl = new AbortController(), r = new window.NDEFReader(); let last = '', at = 0; await r.scan({ signal: ctl.signal }).catch((e) => { throw fail(e.name === 'NotAllowedError' ? '沒有允許讀取 NFC' : '手機的 NFC 沒有打開，或這台沒有 NFC', 'forbidden'); });
    r.onreading = (e) => { const serial = e.serialNumber || ''; if (want && serial.toLowerCase() !== want) return; if (serial === last && Date.now() - at < 3000) return; last = serial; at = Date.now(); o.emit({ serial, text: readTag(e.message?.records), at: nowISO() }); o.report({ ok: true, text: `${clock()} 讀到標籤` }); }; r.onreadingerror = () => o.report({ ok: true, text: '這個標籤讀不出來，再靠近一次' });
    o.report({ ok: true, text: '等標籤靠近' }); return () => ctl.abort();
  } });
}

// ---------- 語音口令 ----------
// 瀏覽器一次只能有一個語音辨識，所以好幾條流程共用一個；你自己在用麥克風時先讓開
const ears = new Set(); let ear = null, opening = false, unhook = null;
const flat = async (s) => (await import('../../text/hans.mjs')).fold(String(s)).toLowerCase().replace(/[\s,.!?，。！？、；;：:「」"'～~-]/g, '');
const tell = (p) => ears.forEach((x) => x.report(p)), shut = () => { ear?.stop(); ear = null; };
async function hearing() {
  if (ear || opening || !ears.size) return; opening = true;
  try {
    const { listen, listening } = await import('../../core/speech.mjs'); unhook ||= listening.subscribe((l) => { if (l && l.who !== 'flow') { shut(); tell({ ok: true, text: '你正在用麥克風，先暫停聽口令' }); } else if (!l && ears.size) setTimeout(hearing, 800); }); if (listening.peek()) return; let from = 0;
    ear = await listen({ continuous: true, who: 'flow', onText: async (text, sure) => { const said = await flat(text.slice(from)); let hit = false; for (const x of [...ears]) if (x.phrase && said.includes(x.phrase)) { hit = true; x.hear(text.slice(from).trim()); } if (hit || (sure && text.length - from > 400)) from = text.length; } });   // 聽到就從這裡重新算，同一句不會觸發兩次
    ear.done.then(() => { ear = null; }, (e) => { ear = null; tell({ ok: false, text: say(e), need: { label: '再聽一次', run: hearing } }); }); tell({ ok: true, text: '正在聽口令' });
  } catch (e) { ear = null; tell({ ok: false, text: say(e), need: { label: '再試一次', run: hearing } }); } finally { opening = false; }
}
export function voice(o) {
  const phrase = toText(o.trigger.phrase).trim(); if (phrase.length < 2) return idle(o, '口令太短，至少兩個字'); if (!(window.SpeechRecognition || window.webkitSpeechRecognition)) return idle(o, '這個瀏覽器沒有語音辨識，改用 Chrome、Edge 或 Safari');
  return ask(o, { name: 'microphone', label: '允許麥克風', waiting: '要你允許麥克風才能聽口令', denied: '麥克風被關掉了，要到瀏覽器的網站設定重新打開', start: async () => {
    let last = 0; const me = { phrase: await flat(phrase), report: o.report, hear: (text) => { if (Date.now() - last < 2500) return; last = Date.now(); o.emit({ text, at: nowISO() }); o.report({ ok: true, text: `${clock()} 聽到了` }); } }; ears.add(me); await hearing();
    return () => { ears.delete(me); if (!ears.size) { unhook?.(); unhook = null; shut(); } };
  } });
}

// ---------- 鍵盤、裝置、打開芝芝 ----------
const mac = /Mac|iPhone|iPad/.test(navigator.platform || ''), NAMES = { ' ': 'space', escape: 'esc', arrowup: 'up', arrowdown: 'down', arrowleft: 'left', arrowright: 'right' };
/** 按鍵事件 → 'mod+shift+k'（mod 是 Mac 的 Command、其他的 Ctrl） */
export function comboOf(e) { const code = /^(?:Key([A-Z])|Digit(\d))$/.exec(e.code || ''), raw = (code ? code[1] || code[2] : e.key || '').toLowerCase(), key = NAMES[raw] || raw; if (['control', 'shift', 'alt', 'meta', ''].includes(key)) return ''; return [(mac ? e.metaKey : e.ctrlKey) && 'mod', mac && e.ctrlKey && 'ctrl', e.altKey && 'alt', e.shiftKey && 'shift', key].filter(Boolean).join('+'); }
const tidyKeys = (k) => { const l = toText(k).toLowerCase().split('+').map((x) => x.trim()).map((x) => ({ cmd: 'mod', command: 'mod', meta: 'mod', '⌘': 'mod', control: mac ? 'ctrl' : 'mod', ctrl: mac ? 'ctrl' : 'mod', option: 'alt' }[x] || x)).filter(Boolean), key = l.find((x) => !['mod', 'ctrl', 'alt', 'shift'].includes(x)); return key ? [...['mod', 'ctrl', 'alt', 'shift'].filter((m) => l.includes(m)), key].join('+') : ''; };
const typing = (el) => !!el?.closest?.('input, textarea, select, [contenteditable=""], [contenteditable="true"]');
export function hotkey(o) {
  const want = tidyKeys(o.trigger.keys); if (!want) return idle(o, '還沒設定按鍵');
  const down = (e) => { if (e.repeat || e.isComposing || comboOf(e) !== want || (typing(e.target) && !/^(?:mod|ctrl|alt)\+/.test(want))) return; e.preventDefault(); o.emit({ text: String(window.getSelection?.() || ''), at: nowISO() }); };   // 打字時只認有組合鍵的
  window.addEventListener('keydown', down, true); o.report({ ok: true, text: '按下就會執行' }); return () => window.removeEventListener('keydown', down, true);
}
export function device(o) {
  const what = o.trigger.what || 'online', off = [], on = (target, name, fn) => { target.addEventListener(name, fn); off.push(() => target.removeEventListener(name, fn)); }, fire = (level = null) => o.emit({ what, level, at: nowISO() }); let dead = false;
  if (what === 'online' || what === 'offline') { let t = 0; on(window, what, () => { clearTimeout(t); t = setTimeout(() => { if (!dead && navigator.onLine === (what === 'online')) fire(); }, 2500); }); off.push(() => clearTimeout(t)); o.report({ ok: true, text: navigator.onLine === false ? '現在沒有網路' : '現在有網路' }); }       // 訊號時有時無，停住才算
  else if (what === 'visible') { let left = document.hidden ? Date.now() : 0; on(document, 'visibilitychange', () => { if (document.hidden) left = Date.now(); else if (left && Date.now() - left > MIN) { left = 0; fire(); } }); o.report({ ok: true, text: '離開一分鐘以上再回來，就會執行' }); }
  else if (!navigator.getBattery) return idle(o, '這個瀏覽器不讓網頁看電量。Chrome 與 Edge 可以，Safari 與 Firefox 不行');
  else navigator.getBattery().then((b) => {
    if (dead) return; const below = clampNum(o.trigger.below, 20, 1, 99), pct = () => Math.round(b.level * 100), show = () => o.report({ ok: true, text: `現在 ${pct()}%${b.charging ? '，充電中' : ''}` }); let armed = pct() >= below; show();
    if (what === 'charging') on(b, 'chargingchange', () => { show(); if (b.charging) fire(pct()); }); else { const look = () => { show(); if (b.charging || pct() >= below + 3) armed = true; else if (armed && pct() < below) { armed = false; fire(pct()); } }; on(b, 'levelchange', look); on(b, 'chargingchange', look); }   // 低於門檻只提醒一次，充過電才會再提醒
  }, () => o.report({ ok: false, text: '讀不到這台裝置的電量' }));
  return () => { dead = true; off.forEach((f) => f()); };
}
const opened = new Set();
export function appOpen(o) {
  const id = toText(o.trigger.moduleId).trim(), name = (m) => modules.get(m)?.name || (m ? m : '芝芝');
  if (id) { let was = route.peek().id; const stop = route.subscribe((r) => { if (r.id === was) return; was = r.id; if (r.id === id) o.emit({ moduleId: id, name: name(id), at: nowISO() }); }); o.report({ ok: true, text: `打開「${name(id)}」就會執行` }); return stop; }
  // 只有剛打開芝芝的時候算；中途才啟用這條流程、或重新整理，都不算又打開一次
  let dead = false; o.report({ ok: true, text: '下次打開芝芝就會執行' }); const key = o.flow?.id || 'try';
  if (performance.now() < 45000 && !opened.has(key)) { opened.add(key); alone(stateKey(o), async () => { const s = (await db.kvGet(stateKey(o))) || {}; if (s.at && Date.now() - Date.parse(s.at) < 5 * MIN) return false; await saveState(o, { at: nowISO() }); return true; }).then((ok) => { if (ok && !dead) o.emit({ moduleId: route.peek().id, name: name(''), at: nowISO() }); }, () => {}); } else opened.add(key);
  return () => { dead = true; };
}
