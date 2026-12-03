#!/usr/bin/env node
/* 餘溫 WARMTH · 網易雲音樂的 MCP Server（Streamable HTTP）
 *
 * 做什麼：讓餘溫看得到一首歌的評論、每一條評論有多少讚、以及按一下就收藏進你自己的網易雲歌單。
 *
 * 老實說在前面：
 *   · 這是非官方的。它走的是網易雲自己的網頁／客戶端介面（NeteaseCloudMusicApi），
 *     用的是「你自己掃碼登入」留下的 Cookie，不是官方給開發者的 API。
 *     官方那套（@music163/ncm-cli）要去 developer.music.163.com 申請 appId，個人也能申請，
 *     但它沒有公開「評論」這一塊，所以做不到你要的三件事。
 *   · 一首歌的「點讚量」＝紅心數：有多少人把它加進「我喜歡的音樂」。
 *     網易雲自己的 /api/song/red/count 回這個數字（海闊天空 1062 萬），get_song 會一起回來。
 *     另外還有評論數、分享數，以及每一條評論自己的讚數（likedCount）。全部都是網易雲回的真實數字。
 *   · 收藏（加進歌單）和紅心都會真的動到你的帳號，所以它們標成要你先開權限的那一類。
 *   · 不繞 CAPTCHA、不繞登入驗證。登入只有一條路：你自己拿手機掃碼。
 *
 * 用法：
 *   node server.js --port 8791 --token <隨便一串自己訂的字>
 *   然後在「萬物互聯 → MCP Server」加一台：http://127.0.0.1:8791/mcp
 *
 * Cookie 存在哪：$HOME/.warmth-ncm/cookie（權限 600），可用 --cookie-file 換位置。
 * 這支程式不會把 Cookie 寫進畫面或紀錄裡。
 */
'use strict';
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const ncm = require('NeteaseCloudMusicApi');

const PROTO = '2025-06-18';

function argv(k, d) {
  const i = process.argv.indexOf('--' + k);
  return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : d;
}
const PORT = Number(argv('port', 8791));
const HOST = argv('host', '127.0.0.1');
const TOKEN = argv('token', '');
const PROXY = argv('proxy', process.env.NCM_PROXY || '');
const COOKIE_FILE = argv('cookie-file', path.join(os.homedir(), '.warmth-ncm', 'cookie'));

/* ---- Cookie：只進檔案，不進紀錄 ---- */
function readCookie() {
  try { return fs.readFileSync(COOKIE_FILE, 'utf8').trim(); } catch (e) { return ''; }
}
function writeCookie(c) {
  try {
    fs.mkdirSync(path.dirname(COOKIE_FILE), { recursive: true, mode: 0o700 });
    fs.writeFileSync(COOKIE_FILE, String(c || ''), { mode: 0o600 });
    return true;
  } catch (e) { return false; }
}
let COOKIE = readCookie();

/* ---- 呼叫網易雲 ---- */
function q(o, auth) {
  const out = Object.assign({}, o);
  if (PROXY) out.proxy = PROXY;
  if (auth && COOKIE) out.cookie = COOKIE;
  return out;
}
async function call(fn, o, auth) {
  const r = await ncm[fn](q(o, auth));
  return r && r.body;
}
function need() {
  if (!COOKIE) {
    const e = new Error('還沒登入。先用 login_qr 拿二維碼，手機網易雲掃一下，再用 login_check 收尾。');
    e.ncmNeedLogin = true;
    throw e;
  }
}

/* ---- 整理成人看得懂的形狀 ---- */
const artistsOf = (s) => ((s.ar || s.artists || []).map((a) => a.name).filter(Boolean).join('、'));
const albumOf = (s) => ((s.al || s.album || {}).name || '');
function song(s) {
  return {
    id: s.id,
    名稱: s.name,
    歌手: artistsOf(s),
    專輯: albumOf(s),
    時長秒: Math.round((s.dt || s.duration || 0) / 1000),
    熱度: typeof s.pop === 'number' ? s.pop : undefined,   // 0–100，網易雲自己算的
    需要付費: s.fee === 1 || s.fee === 4 ? true : undefined,
  };
}
function comment(c) {
  return {
    讚: c.likedCount || 0,
    暱稱: (c.user && c.user.nickname) || '',
    內容: c.content || '',
    時間: c.timeStr || (c.time ? new Date(c.time).toISOString().slice(0, 10) : ''),
    地區: c.ipLocation && c.ipLocation.location ? c.ipLocation.location : undefined,
    回覆了: c.beReplied && c.beReplied[0] && c.beReplied[0].content ? String(c.beReplied[0].content).slice(0, 120) : undefined,
    id: c.commentId,
  };
}

/* ---- 一首歌的三個數字 ---- */
async function stats(id) {
  const out = { red: null, comment: null, share: null };
  try {
    const r = await call('song_red_count', { id });
    if (r && r.code === 200 && r.data) out.red = r.data.count;
  } catch (e) { /* 單獨一項拿不到就留空 */ }
  try {
    const r = await call('comment_info_list', { ids: String(id), type: 0 });
    const row = (r && r.data && r.data[0]) || null;
    if (row) { out.comment = row.commentCount; out.share = row.shareCount; }
  } catch (e) { /* 同上 */ }
  return out;
}

/* ---- 工具 ---- */
const RO = { readOnlyHint: true, destructiveHint: false, openWorldHint: true };
const RW = { readOnlyHint: false, destructiveHint: false, openWorldHint: true };

const TOOLS = [
  {
    name: 'search_song',
    title: '搜尋歌曲',
    description: '在網易雲音樂搜尋歌曲，回歌名、歌手、專輯、歌曲 id（後面要看評論或收藏都用這個 id）。',
    annotations: Object.assign({ title: '搜尋歌曲' }, RO),
    inputSchema: {
      type: 'object',
      properties: {
        keyword: { type: 'string', description: '歌名、歌手，或兩個一起寫' },
        limit: { type: 'integer', description: '要幾首，預設 10，最多 30' },
      },
      required: ['keyword'],
    },
    run: async (a) => {
      const lim = Math.min(Math.max(Number(a.limit) || 10, 1), 30);
      const b = await call('search', { keywords: String(a.keyword || ''), type: 1, limit: lim });
      const list = ((b && b.result && b.result.songs) || []).map(song);
      if (!list.length) return { 找到: 0, 說明: '搜不到這首，換個關鍵字試試' };
      return { 找到: list.length, 歌曲: list };
    },
  },
  {
    name: 'get_song',
    title: '看一首歌',
    description: '用歌曲 id 看這首歌的詳細資料：歌名、歌手、專輯、時長、點讚量（紅心數，也就是有多少人把它加進「我喜歡的音樂」）、評論數、分享數、熱度（0–100）。',
    annotations: Object.assign({ title: '看一首歌' }, RO),
    inputSchema: { type: 'object', properties: { id: { type: 'string', description: '歌曲 id' } }, required: ['id'] },
    run: async (a) => {
      const id = String(a.id || '').trim();
      const b = await call('song_detail', { ids: id });
      const s = (b && b.songs && b.songs[0]) || null;
      if (!s) return { 說明: '找不到這個 id 的歌' };
      const out = song(s);
      const st = await stats(id);
      if (st.red != null) out.點讚量 = st.red;          // 紅心數：多少人把它加進「我喜歡的音樂」
      if (st.comment != null) out.評論數 = st.comment;
      if (st.share != null) out.分享數 = st.share;
      out.說明 = '點讚量＝紅心數（加進「我喜歡的音樂」的人數），是網易雲自己回的數字。熱度是另一個 0–100 的指標。';
      return out;
    },
  },
  {
    name: 'get_song_comments',
    title: '看歌曲評論',
    description: '看一首歌的評論，每一條都附它自己被讚幾次（likedCount，真的數字）。可以挑熱度排序或時間排序，也會回總評論數。歌本身的點讚量（紅心數）在 get_song。',
    annotations: Object.assign({ title: '看歌曲評論' }, RO),
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: '歌曲 id' },
        sort: { type: 'string', enum: ['hot', 'new'], description: 'hot＝按讚數熱度排（預設），new＝最新的在前' },
        page: { type: 'integer', description: '第幾頁，從 1 開始' },
        pageSize: { type: 'integer', description: '一頁幾條，預設 20，最多 50' },
      },
      required: ['id'],
    },
    run: async (a) => {
      const id = String(a.id || '').trim();
      const size = Math.min(Math.max(Number(a.pageSize) || 20, 1), 50);
      const page = Math.max(Number(a.page) || 1, 1);
      const sort = a.sort === 'new' ? 3 : 2;
      const b = await call('comment_new', { id, type: 0, pageNo: page, pageSize: size, sortType: sort });
      const d = (b && b.data) || {};
      const list = (d.comments || []).map(comment);
      if (!list.length && page === 1) {
        // 新介面偶爾空手而回，退回舊介面再試一次
        const o = await call('comment_music', { id, limit: size });
        const alt = [].concat(o && o.hotComments || [], o && o.comments || []).slice(0, size).map(comment);
        return { 總評論數: (o && o.total) || 0, 第幾頁: 1, 評論: alt };
      }
      return {
        總評論數: typeof d.totalCount === 'number' ? d.totalCount : undefined,
        第幾頁: page,
        還有更多: !!d.hasMore,
        排序: a.sort === 'new' ? '最新' : '最熱',
        評論: list,
      };
    },
  },
  {
    name: 'my_playlists',
    title: '我的歌單',
    description: '列出你自己網易雲帳號裡的歌單（要先登入），包含「我喜歡的音樂」。收藏歌曲之前先用這個拿歌單 id。',
    annotations: Object.assign({ title: '我的歌單' }, RO),
    inputSchema: { type: 'object', properties: { limit: { type: 'integer', description: '要幾個，預設 30' } } },
    run: async (a) => {
      need();
      const st = await call('login_status', {}, true);
      const uid = st && st.data && st.data.profile && st.data.profile.userId;
      if (!uid) { COOKIE = ''; writeCookie(''); need(); }
      const b = await call('user_playlist', { uid, limit: Math.min(Number(a.limit) || 30, 100) }, true);
      const list = ((b && b.playlist) || []).map((p) => ({
        id: p.id,
        名稱: p.name,
        幾首歌: p.trackCount,
        是我建的: p.userId === uid,
        我喜歡的音樂: !!p.specialType && p.specialType === 5,
      }));
      return { 歌單: list };
    },
  },
  {
    name: 'add_to_playlist',
    title: '收藏進歌單',
    description: '把歌曲收藏進你自己的網易雲歌單（真的會改到你的帳號）。要歌單 id（用 my_playlists 拿）和歌曲 id。',
    annotations: Object.assign({ title: '收藏進歌單' }, RW),
    inputSchema: {
      type: 'object',
      properties: {
        playlistId: { type: 'string', description: '要收藏到哪個歌單的 id' },
        songId: { type: 'string', description: '歌曲 id，多首用逗號隔開' },
      },
      required: ['playlistId', 'songId'],
    },
    run: async (a) => {
      need();
      const ids = String(a.songId || '').split(',').map((s) => s.trim()).filter(Boolean);
      if (!ids.length) return { 成功: false, 說明: '沒給歌曲 id' };
      const b = await call('playlist_tracks', { op: 'add', pid: String(a.playlistId || ''), tracks: ids.join(',') }, true);
      const body = (b && b.body) || b || {};
      const code = body.code;
      if (code === 200) return { 成功: true, 收了幾首: ids.length, 說明: '已經收進那個歌單了' };
      if (code === 502) return { 成功: false, 說明: '這首已經在歌單裡了' };
      return { 成功: false, code, 說明: body.message || body.msg || '網易雲沒有收下這一次' };
    },
  },
  {
    name: 'remove_from_playlist',
    title: '從歌單移除',
    description: '把歌曲從你自己的網易雲歌單移掉（真的會改到你的帳號）。',
    annotations: Object.assign({}, RW, { title: '從歌單移除', destructiveHint: true }),
    inputSchema: {
      type: 'object',
      properties: {
        playlistId: { type: 'string', description: '歌單 id' },
        songId: { type: 'string', description: '歌曲 id，多首用逗號隔開' },
      },
      required: ['playlistId', 'songId'],
    },
    run: async (a) => {
      need();
      const ids = String(a.songId || '').split(',').map((s) => s.trim()).filter(Boolean);
      if (!ids.length) return { 成功: false, 說明: '沒給歌曲 id' };
      const b = await call('playlist_tracks', { op: 'del', pid: String(a.playlistId || ''), tracks: ids.join(',') }, true);
      const body = (b && b.body) || b || {};
      return body.code === 200 ? { 成功: true, 移了幾首: ids.length } : { 成功: false, code: body.code, 說明: body.message || '沒移掉' };
    },
  },
  {
    name: 'like_song',
    title: '紅心這首歌',
    description: '按紅心（加進／移出「我喜歡的音樂」，真的會改到你的帳號）。like 填 false 就是取消紅心。',
    annotations: Object.assign({ title: '紅心這首歌' }, RW),
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: '歌曲 id' },
        like: { type: 'boolean', description: '預設 true；false＝取消紅心' },
      },
      required: ['id'],
    },
    run: async (a) => {
      need();
      const on = a.like === false ? false : true;
      const b = await call('like', { id: String(a.id || ''), like: on }, true);
      return b && b.code === 200
        ? { 成功: true, 紅心: on }
        : { 成功: false, code: b && b.code, 說明: (b && (b.message || b.msg)) || '網易雲沒有收下這一次（有時候是登入過期了）' };
    },
  },
  {
    name: 'login_qr',
    title: '拿登入二維碼',
    description: '拿一張網易雲的登入二維碼。只有你自己用手機網易雲掃它才會登入——這支程式不會、也不能替你繞過登入驗證。回來的 key 要留著給 login_check。',
    annotations: Object.assign({ title: '拿登入二維碼' }, RO),
    inputSchema: { type: 'object', properties: {} },
    run: async () => {
      const k = await call('login_qr_key', {});
      const key = k && k.data && k.data.unikey;
      if (!key) return { 成功: false, 說明: '網易雲沒給二維碼，等一下再試' };
      const c = await call('login_qr_create', { key, qrimg: true });
      const d = (c && c.data) || {};
      return { key, 網址: d.qrurl, 圖片: d.qrimg, 說明: '用手機網易雲掃這張圖（或開這個網址），掃完再叫 login_check 帶同一個 key。' };
    },
  },
  {
    name: 'login_check',
    title: '看掃碼好了沒',
    description: '帶 login_qr 給的 key，看二維碼掃了沒。成功的話把登入狀態存在這台電腦上（檔案權限 600），之後收藏和紅心才動得了。',
    annotations: Object.assign({ title: '看掃碼好了沒' }, RO),
    inputSchema: { type: 'object', properties: { key: { type: 'string', description: 'login_qr 回來的 key' } }, required: ['key'] },
    run: async (a) => {
      const r = await ncm.login_qr_check(q({ key: String(a.key || '') }));
      const b = (r && r.body) || {};
      if (b.code === 803) {
        const ck = b.cookie || (r.cookie || []).join('; ');
        if (ck) { COOKIE = ck; writeCookie(ck); }
        let who = '';
        try { const st = await call('login_status', {}, true); who = (st && st.data && st.data.profile && st.data.profile.nickname) || ''; } catch (e) { /* 略過 */ }
        return { 狀態: '登入好了', 暱稱: who || undefined };
      }
      if (b.code === 802) return { 狀態: '掃到了，等你在手機上按確認' };
      if (b.code === 801) return { 狀態: '還沒掃' };
      if (b.code === 800) return { 狀態: '二維碼過期了，重新叫 login_qr' };
      return { 狀態: '不確定', code: b.code, 說明: b.message };
    },
  },
  {
    name: 'login_status',
    title: '看登入了沒',
    description: '看這台電腦上存的網易雲登入還在不在，是誰。',
    annotations: Object.assign({ title: '看登入了沒' }, RO),
    inputSchema: { type: 'object', properties: {} },
    run: async () => {
      if (!COOKIE) return { 登入: false, 說明: '還沒登入' };
      const st = await call('login_status', {}, true);
      const p = st && st.data && st.data.profile;
      if (!p) return { 登入: false, 說明: '之前的登入過期了，重新掃一次碼' };
      return { 登入: true, 暱稱: p.nickname, uid: p.userId };
    },
  },
  {
    name: 'logout',
    title: '登出',
    description: '把這台電腦上存的網易雲登入刪掉。',
    annotations: Object.assign({}, RW, { title: '登出', destructiveHint: true }),
    inputSchema: { type: 'object', properties: {} },
    run: async () => { COOKIE = ''; writeCookie(''); return { 成功: true, 說明: '存在這台電腦上的登入已經刪掉了' }; },
  },
];
const BY = {};
TOOLS.forEach((t) => { BY[t.name] = t; });
const listed = () => TOOLS.map((t) => ({ name: t.name, title: t.title, description: t.description, inputSchema: t.inputSchema, annotations: t.annotations }));

/* ---- JSON-RPC ---- */
const RPC = {
  initialize: () => ({
    protocolVersion: PROTO,
    capabilities: { tools: { listChanged: false } },
    serverInfo: { name: 'warmth-ncm', version: '1.0.0', title: '網易雲音樂（非官方）' },
    instructions: '網易雲音樂：搜歌、看評論和每條評論的讚數、收藏進自己的歌單、紅心。收藏和紅心會真的改到帳號。登入只有掃碼一條路。',
  }),
  'tools/list': () => ({ tools: listed() }),
  'tools/call': async (p) => {
    const t = BY[(p && p.name) || ''];
    if (!t) { const e = new Error('沒有這個工具：' + ((p && p.name) || '')); e.code = -32602; throw e; }
    let out;
    try {
      out = await t.run((p && p.arguments) || {});
    } catch (err) {
      const msg = (err && err.ncmNeedLogin) ? err.message : ncmMsg(err);
      return { isError: true, content: [{ type: 'text', text: msg }] };
    }
    return { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }], structuredContent: out };
  },
  ping: () => ({}),
};
function ncmMsg(err) {
  if (!err) return '出了點問題';
  if (err.body && (err.body.msg || err.body.message)) return '網易雲說：' + (err.body.msg || err.body.message);
  if (err.status === 502) return '連不到網易雲（這台電腦的網路或 DNS 不通）';
  if (err.status === 301 || (err.body && err.body.code === 301)) return '登入過期了，重新用 login_qr 掃一次碼';
  return String(err.message || err.code || '出了點問題');
}

function send(res, code, obj, extra) {
  const h = Object.assign({
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'content-type, authorization, mcp-session-id, mcp-protocol-version',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Expose-Headers': 'mcp-session-id',
    'Cache-Control': 'no-store',
  }, extra || {});
  res.writeHead(code, h);
  res.end(obj === null ? '' : JSON.stringify(obj));
}
const SID = 'ncm-' + Math.random().toString(36).slice(2, 10);

const server = http.createServer((req, res) => {
  if (req.method === 'OPTIONS') return send(res, 204, null);
  if (req.method === 'GET') return send(res, 200, { ok: true, server: 'warmth-ncm', tools: TOOLS.length, 登入: !!COOKIE });
  if (req.method !== 'POST') return send(res, 405, { error: 'POST only' });
  if (TOKEN) {
    const got = (req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
    if (got !== TOKEN) return send(res, 401, { error: { code: -32001, message: 'token 不對' } });
  }
  let raw = '';
  req.on('data', (c) => { raw += c; if (raw.length > 1e6) req.destroy(); });
  req.on('end', async () => {
    let msg;
    try { msg = JSON.parse(raw || '{}'); } catch (e) { return send(res, 400, { jsonrpc: '2.0', id: null, error: { code: -32700, message: '看不懂的 JSON' } }); }
    const one = async (m) => {
      const fn = RPC[m.method];
      if (m.id === undefined || m.id === null) return null;                 // 通知，不用回
      if (!fn) return { jsonrpc: '2.0', id: m.id, error: { code: -32601, message: '沒有這個方法：' + m.method } };
      try { return { jsonrpc: '2.0', id: m.id, result: await fn(m.params) }; }
      catch (e) { return { jsonrpc: '2.0', id: m.id, error: { code: e.code || -32603, message: ncmMsg(e) } }; }
    };
    const extra = { 'Mcp-Session-Id': SID, 'MCP-Protocol-Version': PROTO };
    if (Array.isArray(msg)) {
      const out = (await Promise.all(msg.map(one))).filter(Boolean);
      return out.length ? send(res, 200, out, extra) : send(res, 202, null, extra);
    }
    const out = await one(msg);
    return out ? send(res, 200, out, extra) : send(res, 202, null, extra);
  });
});
server.listen(PORT, HOST, () => {
  const u = 'http://' + (HOST === '0.0.0.0' ? '127.0.0.1' : HOST) + ':' + PORT + '/mcp';
  console.log('[warmth-ncm] 開在 ' + u);
  console.log('[warmth-ncm] ' + TOOLS.length + ' 個工具，登入狀態：' + (COOKIE ? '有存（' + COOKIE_FILE + '）' : '沒有，用 login_qr 掃碼'));
  if (!TOKEN) console.log('[warmth-ncm] 提醒：沒設 --token，這台電腦上任何程式都呼叫得到它。');
});
