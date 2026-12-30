// 要自己去聽、或定時去看的觸發器。每個都是 ({ flow, trigger, signal, fire, report }) → 停止的函式。
// report 說明現在順不順利；need 是要使用者按一下才能繼續的事（麥克風、NFC 要由手勢開始）。
import { effect } from '../../core/lib.mjs';
import { db } from '../../core/db.mjs';
import { route } from '../../core/router.mjs';
import { matchKey } from '../../core/ui/hooks.mjs';
import { modules } from '../../core/registry.mjs';
import { listen as hearVoice, canListen, listening, speaking } from '../../core/speech.mjs';
import { runAction, requestWith } from '../../connect/index.mjs';
import { request } from '../../connect/http.mjs';
import { readFeed, parseFeed } from '../../connect/feed.mjs';
import { repoOf, pointOf } from './triggers.mjs';
import { clip } from './util.mjs';

/** 定時去看一次：look 回傳全部的項目，沒看過的才觸發。第一次只記下現在有哪些，不把舊的全部跑一遍 */
function poll({ flow, trigger, signal, fire, report }, min, look, dataOf) {
  const key = `flow:seen:${flow.id}`, sign = JSON.stringify({ ...trigger, x: 0, y: 0, guard: 0 }); let timer, fails = 0, ac = null;
  const every = Math.max(min, Number(trigger.everyMinutes) || min) * 60000;
  const go = async () => {
    clearTimeout(timer); if (signal.aborted) return; let wait = every;
    if (navigator.onLine === false) { report({ ok: false, text: '離線中，連線後繼續' }); timer = setTimeout(go, 60000); return; }
    try {
      ac = new AbortController(); const list = await look(ac.signal), old = await db.kvGet(key), same = old?.sign === sign, seen = new Set(same ? old.ids : []); if (signal.aborted) return;
      const fresh = same ? list.filter((x) => !seen.has(x.id)).slice(0, 10).reverse() : []; await db.kvSet(key, { sign, ids: [...new Set([...list.map((x) => x.id), ...seen])].slice(0, 600), at: Date.now() });
      for (const x of fresh) await fire(dataOf(x), { key: '|' + x.id }); fails = 0; report({ ok: true, text: fresh.length ? `看到 ${fresh.length} 個新的` : '沒有新的' });
    } catch (e) { if (signal.aborted) return; fails++; wait = Math.max(every, (e.retryAfter || 0) * 1000, Math.min(6 * 3600000, 60000 * 2 ** fails)); report({ ok: false, text: e.message, code: e.code, steps: e.steps }); }
    timer = setTimeout(go, wait);
  };
  // 重新整理很多次時不要每次都去問對方：離上次看不到間隔就等到時候
  db.kvGet(key).then((o) => { const left = o?.sign === sign ? o.at + every - Date.now() : 0; timer = setTimeout(go, Math.max(800, Math.min(left, every))); });
  return () => { clearTimeout(timer); ac?.abort(); };
}

export const rss = (o) => poll(o, 15, async (signal) => {
  if (o.trigger.connection) { const r = await requestWith(o.trigger.connection, { url: o.trigger.url, as: 'text', signal }); return parseFeed(r.data, o.trigger.url).items; }
  return (await readFeed(o.trigger.url, { limit: 40, signal })).items;
}, (x) => ({ item: { id: x.id, title: x.title, link: x.link, text: x.summary || '', at: x.at }, title: x.title, link: x.link, text: x.summary || '' }));

export const mail = (o) => poll(o, 5, async (signal) => (await runAction(o.trigger.connection, 'search_mail', { query: o.trigger.query || '', limit: 25 }, { signal })).mails || [], (m) => ({ mail: m, subject: m.subject || '', from: m.from || '', text: m.text || '' }));

const KIND = { PushEvent: 'push', IssuesEvent: 'issues', PullRequestEvent: 'pull_request', ReleaseEvent: 'release', IssueCommentEvent: 'comment', CommitCommentEvent: 'comment', PullRequestReviewCommentEvent: 'comment', WatchEvent: 'star' };
const DID = { opened: '開了', closed: '關閉', reopened: '重新打開', published: '發布', edited: '修改', labeled: '標記', merged: '合併' };
/** GitHub 的動態 → 一件看得懂的事 */
export function readGithub(e, repo) {
  const type = KIND[e.type]; if (!type) return null; const p = e.payload || {}, by = e.actor?.login || '', home = 'https://github.com/' + repo, one = { id: e.id, type, by, at: e.created_at };
  if (type === 'push') { const branch = String(p.ref || '').replace('refs/heads/', ''), c = p.commits || []; return { ...one, title: `推送到 ${branch}${c.length ? `：${clip((c[c.length - 1].message || '').split('\n')[0], 60)}` : ''}`, text: c.map((x) => x.message).join('\n'), url: `${home}/commits/${branch}` }; }
  if (type === 'issues') return { ...one, title: `${DID[p.action] || p.action}議題 #${p.issue?.number}：${p.issue?.title}`, text: p.issue?.body || '', url: p.issue?.html_url || home };
  if (type === 'pull_request') return { ...one, title: `${DID[p.pull_request?.merged ? 'merged' : p.action] || p.action}合併請求 #${p.pull_request?.number || p.number}${p.pull_request?.title ? `：${p.pull_request.title}` : ''}`, text: p.pull_request?.body || '', url: p.pull_request?.html_url || `${home}/pull/${p.number}` };
  if (type === 'release') return { ...one, title: `發布 ${p.release?.name || p.release?.tag_name || ''}`, text: p.release?.body || '', url: p.release?.html_url || home };
  if (type === 'comment') return { ...one, title: `${by} 留言${p.issue ? `在 #${p.issue.number}：${p.issue.title}` : ''}`, text: p.comment?.body || '', url: p.comment?.html_url || home };
  return { ...one, title: `${by} 收藏了專案`, text: '', url: home };
}
export const github = (o) => poll(o, 5, async (signal) => {
  const repo = repoOf(o.trigger.repo), url = `https://api.github.com/repos/${repo}/events?per_page=60`, want = o.trigger.events?.length ? o.trigger.events : null;
  const r = o.trigger.connection ? await requestWith(o.trigger.connection, { url, signal }) : await request(url, { signal, name: 'GitHub', headers: { Accept: 'application/vnd.github+json' }, hints: { 404: '找不到專案，私人專案需連接 GitHub' } }); return (r.data || []).map((e) => readGithub(e, repo)).filter((e) => e && (!want || want.includes(e.type)));
}, (e) => ({ event: e, title: e.title, text: e.text, url: e.url, link: e.url }));

// ntfy：訂閱一個主題，別的服務往那裡送，這裡就收到
export function webhook({ flow, trigger, signal, fire, report }) {
  if (!trigger.agree) { report({ ok: false, text: '請先同意內容經由 ntfy 伺服器' }); return () => {}; }
  const key = `flow:hook:${flow.id}`, base = `${String(trigger.server || 'https://ntfy.sh').replace(/\/+$/, '').replace(/^http/, 'ws')}/${encodeURIComponent(trigger.topic)}/ws`; let ws = null, timer, fails = 0, over = false;
  const open = async () => {
    const last = await db.kvGet(key); if (over) return; report({ ok: true, text: '正在連線' }); try { ws = new WebSocket(`${base}?since=${last || Math.floor(Date.now() / 1000)}`); } catch (e) { report({ ok: false, text: '網址須以 https:// 開頭' }); return; }
    ws.onopen = () => { fails = 0; report({ ok: true, text: '正在聽' }); };
    ws.onmessage = async ({ data }) => { let m; try { m = JSON.parse(data); } catch { return; } if (m.event !== 'message') return; await db.kvSet(key, m.id); const text = m.message || ''; let body = null; try { body = JSON.parse(text); } catch { /* 就是一般文字 */ } fire({ data: body ?? text, text, title: m.title || '' }, { key: '|' + m.id }); };
    ws.onclose = () => { if (over) return; fails++; report({ ok: false, text: '連線中斷，自動重連中' }); timer = setTimeout(open, Math.min(300000, 2000 * 2 ** fails)); };
  };
  signal.addEventListener('abort', () => { over = true; }, { once: true }); open(); return () => { over = true; clearTimeout(timer); ws?.close(); };
}

// ---------- 這台裝置 ----------
const plain = (s) => String(s || '').toLowerCase().replace(/[\s,，。.!！?？、：:「」]/g, '');
export function voice({ trigger, signal, fire, report }) {
  const phrase = plain(trigger.phrase), ctl = new AbortController();
  if (!canListen()) { report({ ok: false, text: '瀏覽器不支援語音辨識' }); return () => {}; }
  let running = false, timer;
  const stop = () => {
    clearTimeout(timer);
    ctl.abort();
    signal.removeEventListener('abort', stop);
  };
  const start = async () => {
    if (ctl.signal.aborted || running) return;
    clearTimeout(timer);
    // 前景輸入和芝芝自己朗讀時先讓開。
    if (document.hidden || listening.peek() || speaking.peek()) { timer = setTimeout(start, 4000); return; }
    running = true;
    let retry = true, heard = 0;
    try {
      const h = await hearVoice({
        continuous: true, who: 'flow', signal: ctl.signal,
        onText: (t, final) => {
          // 只接受已定稿的口令。暫時文字可能被改寫或撤回。
          if (!final || !phrase || ctl.signal.aborted) return;
          const next = plain(t), part = next.slice(heard);
          // 朗讀期間聽見的字也標為已讀，否則下一個句尾會把自己的聲音當成新口令。
          heard = next.length;
          if (document.hidden || speaking.peek() || !part.includes(phrase)) return;
          fire({ text: t.trim().slice(-120) });
        }
      });
      if (!ctl.signal.aborted) report({ ok: true, text: '正在聽' });
      await h.done;
    } catch (e) {
      if (ctl.signal.aborted) return;
      if (e.name !== 'AbortError') {
        retry = false;
        report(e.code === 'not-allowed' ? { ok: false, text: '還沒有允許麥克風。', need: { label: '允許麥克風', run: start } }
          : { ok: false, text: e.message, need: { label: '開始聽', run: start } });
      }
    } finally {
      running = false;
      if (!ctl.signal.aborted && retry) timer = setTimeout(start, 30000);
    }
  };
  if (!signal.aborted) { signal.addEventListener('abort', stop, { once: true }); start(); }
  return stop;
}
export function hotkey({ trigger, fire, report }) {
  const h = (e) => { if (e.repeat || e.isComposing || !matchKey(e, trigger.keys)) return; e.preventDefault(); fire({ text: String(getSelection?.() || '') }); };
  document.addEventListener('keydown', h, true); report({ ok: true, text: '按下就會執行' }); return () => document.removeEventListener('keydown', h, true);
}
const meters = (a, b) => { const r = Math.PI / 180, x = (b.lng - a.lng) * r * Math.cos(((a.lat + b.lat) / 2) * r), y = (b.lat - a.lat) * r; return Math.hypot(x, y) * 6371000; };
export function location({ trigger, fire, report }) {
  const at = pointOf(trigger), leave = trigger.on === 'leave', r = Number(trigger.radius) || 200; let inside = null; if (!navigator.geolocation || !at) { report({ ok: false, text: at ? '這個瀏覽器不提供位置。' : '還沒選地點。' }); return () => {}; }
  const id = navigator.geolocation.watchPosition(({ coords: c }) => { const d = meters(at, { lat: c.latitude, lng: c.longitude }), now = d <= r ? true : d > r * 1.3 ? false : inside; report({ ok: true, text: now ? '在範圍裡' : '不在範圍裡' }); if (inside !== null && now !== inside && now === !leave) fire({ on: leave ? 'leave' : 'arrive', place: at.name, distance: Math.round(d) }); inside = now; }, (e) => report({ ok: false, text: e.code === 1 ? '請至瀏覽器授權定位' : '暫時抓不到位置。' }), { enableHighAccuracy: false, maximumAge: 60000 });
  return () => navigator.geolocation.clearWatch(id);
}
export function nfc({ trigger, signal, fire, report }) {
  if (!('NDEFReader' in globalThis)) { report({ ok: false, text: '不支援 NFC，請使用 Android Chrome' }); return () => {}; }
  const start = async () => { try { const r = new globalThis.NDEFReader(); await r.scan({ signal }); r.onreading = (e) => { if (trigger.serial && e.serialNumber.toLowerCase() !== trigger.serial.trim().toLowerCase()) return; const t = [...e.message.records].find((x) => x.recordType === 'text'); fire({ serial: e.serialNumber, text: t ? new TextDecoder(t.encoding || 'utf-8').decode(t.data) : '' }); }; report({ ok: true, text: '靠近標籤就會執行' }); } catch (e) { report({ ok: false, text: '請點選以開始讀取', need: { label: '開始讀', run: start } }); } };
  start(); return () => {};
}
export function device({ trigger, fire, report }) {
  const what = trigger.what || 'online', off = [], on = (t, ev, fn) => { t.addEventListener(ev, fn); off.push(() => t.removeEventListener(ev, fn)); }, stop = () => off.forEach((f) => f()); report({ ok: true, text: '' });
  if (what === 'online' || what === 'offline') on(window, what, () => fire({ what, level: null })); else if (what === 'visible') { let away = 0; on(document, 'visibilitychange', () => { if (document.hidden) away = Date.now(); else if (away && Date.now() - away > 5000) fire({ what, level: null }); }); }
  else if (!navigator.getBattery) report({ ok: false, text: '瀏覽器不支援電量偵測' });
  else navigator.getBattery().then((b) => { let low = b.level * 100 < (Number(trigger.below) || 20); if (what === 'charging') on(b, 'chargingchange', () => { if (b.charging) fire({ what, level: Math.round(b.level * 100) }); }); else on(b, 'levelchange', () => { const now = b.level * 100 < (Number(trigger.below) || 20); if (now && !low && !b.charging) fire({ what, level: Math.round(b.level * 100) }); low = now; }); });
  return stop;
}
const bootedAt = Date.now() - performance.now();
export function appOpen({ flow, trigger, fire }) {
  const id = trigger.moduleId;                                                      // 不選功能：這次打開只算一次；流程是打開之後才啟用的，就等下次
  if (!id) { if (!(Date.parse(flow.enabledAt || 0) > bootedAt)) fire({ moduleId: '', name: '芝芝' }, { key: '|' + bootedAt }); return () => {}; }
  let last = null; return effect(() => { const now = route.value.id; if (now !== last && now === id) fire({ moduleId: id, name: modules.get(id)?.name || id }); last = now; });
}
