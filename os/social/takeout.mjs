// 把個人資料整理成一個 zip：打開我.html（目錄）＋網頁／圖片＋資料.json（完整欄位）。全部在這台裝置上做，不經過別的地方。
//   await collect({ talk, pics }, (字, 0–1) => …, () => 要停嗎) → { blob, file, size, miss, talk, pics }
// · 伺服器有哪幾份就拿哪幾份（warmth_link_export() 會列出來），別組新增一份不用改這裡，沒有標題對照的歸到「其他」。
// · 只有伺服器願意給的：撤回的、清空過的、看不到的都不會出現。
import { rpc } from './net.mjs';
import { Pack, safe } from './pack.mjs';
import { html } from './group-backup.mjs';
import { ask as own } from './account.mjs';

export const MAX = 200 * 1048576;
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f-]{22}$/i;
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const stamp = (t) => { const d = new Date(t), p = (n) => String(n).padStart(2, '0'); return isNaN(d) ? '' : `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'application/pdf': 'pdf', 'audio/webm': 'webm', 'audio/mp4': 'm4a', 'audio/wav': 'wav', 'audio/mpeg': 'mp3', 'audio/ogg': 'ogg', 'video/mp4': 'mp4', 'video/webm': 'webm', 'text/plain': 'txt' };
const link = (path) => path.split('/').map(encodeURIComponent).join('/');
// 每一份的名字與裡面各段的名字；沒寫到的用「其他」
const PART = { me: '個人資料', account: '帳號與訂單', add: '好友申請', friend: '好友', safety: '檢舉與通知', ai: 'AI 使用紀錄', moments: '朋友圈', moments_more: '問答與投票', cards: '名片', den: '次元小窩', chat: '收藏與提醒', groups: '群組', outfit: '裝扮與貼圖', match: '同好匹配', gifts: '禮物', calendar: '日程', notes: '筆記與檔案', album: '相冊', memory: '回憶與膠囊', pets: '寵物與農場', forge: '待辦與小程式', stage: '一起聽與觀影', study: '學習', draw: '畫板', play: '互動與紅包', club: '同好會', home: '個人主頁' };
const SECT = { profile: '個人資料', privacy: '隱私設定', settings: '設定', blocked: '黑名單', account: '登入資料', orders: '訂單', coins: '虹幣紀錄', membership: '會員', identities: '小號', feedback: '問題回報', forumPosts: '論壇主題', forumComments: '論壇留言', invites: '邀請連結', requests: '申請紀錄', question: '驗證問題', friends: '好友', folders: '分組', tags: '標籤', reports: '我的檢舉', notices: '通知', holds: '處理紀錄', scopes: '授權', uses: '使用紀錄', games: '主持紀錄', posts: '動態', comments: '留言', likes: '按讚', kept: '收藏', views: '訪客', box: '匿名箱', asks_in: '收到的提問', asks_out: '送出的提問', votes: '投票', joints: '共同動態', yearbooks: '年度回顧', now: '最近在看', cards: '名片', swaps: '交換', sheets: '問卷', answers: '回答', lists: '清單', favorites: '收藏訊息', bookmarks: '書籤', reminders: '提醒', scheduled: '定時訊息', groups: '群組', news: '公告', topics: '主題', replies: '回覆', applications: '入群申請', received: '收到', sent: '送出', events: '日程', polls: '約時間', items: '內容', files: '檔案', todos: '待辦', programs: '自訂小程式', records: '小程式紀錄', rules: '自動化', pets: '寵物', farm: '農場', drawings: '畫作', sets: '搭配', wear: '目前裝扮', rooms: '聊天室裝扮', themes: '主題', stickers: '貼圖', stickers_kept: '收藏的貼圖', theme_likes: '按讚的主題', festival: '節日禮物', seat: '配對名片', dealt: '配對紀錄', shared: '分享', reactions: '表情回應', packets: '送出的紅包與轉帳', claims: '收到的紅包與轉帳', backdrops: '聊天背景', recordings: '一起錄音', shows: '電台', home: '主頁', works: '作品', badges: '徽章', guests: '收到的留言', left: '留下的留言', memory: '回憶', diary: '交換日記', capsule: '時間膠囊', wish: '願望', trail: '足跡' };
const FIELD = { nickname: '暱稱', handle: '虹信號', account: '帳號', code: '好友碼', uid: 'UID', sign: '簽名', email: '信箱', phone: '手機', created: '註冊時間', since: '建立時間', mood: '心情', remark: '備註', memo: '備忘', birthday: '生日', city: '城市' };
/** 伺服器只存代號的補上名字：徽章、節日頭像框 */
const named = async (part, g) => {
  if (part === 'account') for (const x of g.identities || []) { x.account = '@' + x.handle; delete x.handle; }   // 小號的帳號名不是虹信號
  if (part === 'home') { for (const x of g.guests || []) if (x.from) x.name = x.from; for (const x of g.left || []) if (x.at_home_of) x.name = x.at_home_of + '的主頁'; }
  if (part === 'home' && g.badges?.length) { const { badgeName } = await import('../profile/badges.mjs'); g.badges = g.badges.map((x) => ({ name: badgeName(x.id) || x.id, ...x })); }
  if (part === 'outfit' && g.festival?.length) { const { FEST } = await import('../profile/festival.mjs'); g.festival = g.festival.map((id) => ({ name: FEST[id]?.n || id, id })); }
};
/** 名片、主頁、問卷裡寫的字，攤成 [名稱, 內容]：打開網頁就讀得到，不用去翻資料.json。圖片和聲音另外附在下面 */
const told = async (part, g) => {
  const out = new Map(), put = (x, l) => { if (x && (l = l.filter(([, s]) => s)).length) out.set(x, l); }; if (part !== 'cards' && part !== 'home') return out;
  const F = await import('../profile/fields.mjs'), row = (l) => l.filter(Boolean).join('　');
  const say = (v, k) => (typeof v === 'string' ? (k === 'zodiac' ? F.ZODIAC[v] : v) : Array.isArray(v) ? v.map((x) => row([F.dateText(x.d), x.t, x.by, F.LANG_KIND[x.k] || F.RESUME[x.k], x.v > 0 && x.v + '%', x.sv, x.r, x.h, x.s, x.n, x.url])).join('\n') : v ? row([v.d, ...(v.tags || []).map((x) => x.t), v.text]) : '');
  if (part === 'home') { const { MODS } = await import('../profile/homekit.mjs'), d = g.home?.published || g.home?.draft; put(g.home, (d?.mods || []).map(({ t, d: m = {} }) => [MODS[t]?.n || '其他', [row([m.h, m.t, m.t && m.by, m.d]), m.x, !m.t && m.by, ...(Array.isArray(m.l) ? m.l : []).map((x) => row([x.g, x.n || x.t, x.s, x.h, x.x]))].filter(Boolean).join('\n')])); for (const x of g.guests || []) put(x, [['我的回覆', x.back]]); return out; }
  for (const c of g.cards || []) put(c, (c.data || []).map((f) => [F.FIELDS[f.k]?.t || '其他', say(f.v, f.k)]));
  put(g.now, (g.now?.items || []).map((x) => [F.NOW[x.c] || '最近', row([x.t, x.s])]));
  const { TEXT } = g.sheets?.length ? await import('../profile/hundred-list.mjs') : {}; for (const x of g.sheets || []) put(x, Array.isArray(x.items) ? x.items.map((i) => [i.q, i.a || '沒有回答']) : Object.entries(x.items || {}).map(([k, i]) => [TEXT[k], i?.a ?? String(i ?? '')]));
  for (const x of g.answers || []) put(x, Object.values(x.answers || {}).map((s, i) => ['第 ' + (i + 1) + ' 題', String(s)])); return out;
};
const pick = (x, keys) => { for (const k of keys) if (typeof x[k] === 'string' && x[k].trim()) return [k, x[k]]; return ['', '']; };

export async function collect(o, step, stop) {
  const z = new Pack(), halt = () => { if (stop()) throw Object.assign(new Error('已取消'), { quiet: true, stopped: true }); }, sum = { talk: 0, pics: 0, miss: 0 }, out = { saved: new Date().toISOString() }, toc = [], got = new Map(), names = {};
  /** 太快、斷線都等一下再試；八次還不行就停 */
  const ask = async (job) => { for (let n = 0; ; n++) { halt(); try { const r = await job(); halt(); return r; } catch (e) { if (e.stopped || n >= 8 || !['LINK_RATE', 'NET'].includes(e.code) || /今天/.test(e.message)) throw e; if (e.code === 'NET') step('連線中斷，正在重試', 0); for (let i = 0; i < (e.code === 'NET' ? 4 : 20); i++) { await wait(500); halt(); } } } };
  const put = (u, mime, folder, title) => { if (z.size + u.length > MAX) { sum.miss++; return null; } sum.pics++; return z.add(folder + '/' + (safe(title).replace(/\.[a-z0-9]{1,5}$/i, '') || '圖片') + '.' + (EXT[mime] || /\.([a-z0-9]{1,5})$/i.exec(title || '')?.[1] || 'bin'), u); };
  const inline = (s) => { const m = /^data:([^;,]+)[^,]*;base64,(.+)$/s.exec(s); if (!m) return null; const b = atob(m[2].replace(/\s/g, '')), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return [u, m[1]]; };
  const read = (what, p) => ask(() => rpc('export_read', { p_what: what, p }));
  /** 一個檔案可能分成好幾段 → { u, mime } */
  const file = async (what, id) => { const bits = []; let mime = ''; for (let i = 0, n = 1; i < n; i++) { const r = await read(what, { id, part: i }), f = inline(/^data:/.test(r.data) ? r.data : 'data:' + (r.mime || 'application/octet-stream') + ';base64,' + r.data); if (!f) throw new Error('檔案讀不出來'); bits.push(f[0]); mime ||= (r.mime || f[1]).split(';')[0]; n = r.parts || 1; } const u = new Uint8Array(bits.reduce((a, x) => a + x.length, 0)); let at = 0; for (const x of bits) { u.set(x, at); at += x.length; } return { u, mime }; };
  /** 檔案編號 → 放進 zip 的路徑。編號分屬三個地方，依這一份的來源先試最可能的 */
  const grab = async (id, part, title) => {
    if (got.has(id)) return got.get(id); got.set(id, null);
    for (const get of part === 'notes' ? ['file', 'blob'] : ['album', 'memory', 'calendar', 'stage', 'pets', 'ai', 'forge'].includes(part) ? ['blob', 'media'] : ['media', 'blob']) {
      try { const f = await file(get, id), p = put(f.u, f.mime, '圖片/' + (PART[part] || '其他'), title); got.set(id, p); return p; } catch (e) { if (e.stopped || ['NET', 'LINK_RATE'].includes(e.code)) throw e; }
    }
    sum.miss++; return null;
  };
  const show = (p) => (/\.(jpe?g|png|webp|gif)$/i.test(p) ? `<img src="../${link(p)}" alt="" loading="lazy">` : `<a href="../${link(p)}">${esc(p.split('/').pop())}</a>`);
  /** 內容裡的圖：data URL 換成檔案，檔案編號去拿 */
  const dig = async (x, part, title, k, found) => {
    if (typeof x === 'string') {
      if (x.startsWith('data:')) { if (!o.pics) return '（圖片未匯出）'; const f = inline(x), p = f && put(f[0], f[1], '圖片/' + (PART[part] || '其他'), title); if (p) found.push(p); return p || ''; }
      if (o.pics && UUID.test(x) && /^(pics?|photos?|cover|blob|file|img|image|media|avatar|voice|song|snd|m|bg|back|front|src)$/.test(k)) { const p = await grab(x, part, title); if (p) found.push(p); return p || x; } return x;
    }
    if (Array.isArray(x)) { const r = []; for (const y of x) r.push(await dig(y, part, title, k, found)); return r; }
    if (x && typeof x === 'object') { const r = {}; for (const [a, b] of Object.entries(x)) r[a] = await dig(b, part, title, a === 'id' && k === 'media' ? 'media' : a, found); return r; } return x;
  };
  const words = (v) => (v === true ? '是' : v === false ? '否' : /^\d{4}-\d\d-\d\dT/.test(v) ? stamp(v) : names[v] || String(v));
  const card = (x, files, lines = []) => {
    if (typeof x !== 'object' || !x) return `<article><p>${esc(words(x))}</p></article>`;
    const [a, t] = pick(x, ['title', 'name', 'nickname', 'topic', 'with', 'nick', 'quiz', 'kind', 'feature']), [b, s] = pick(x, ['text', 'body', 'note', 'reason', 'q', 'memo', 'sign', 'answer']), at = x.at || x.made || x.joined_at || x.since || x.created_at || x.due;
    const rest = Object.entries(x).filter(([k, v]) => FIELD[k] && k !== a && k !== b && ['string', 'number'].includes(typeof v) && v !== '').map(([k, v]) => `<p class="by">${FIELD[k]}　${esc(words(v))}</p>`).join('');
    return `<article>${t ? `<h3>${esc(names[t] || t)}</h3>` : ''}${at ? `<time>${stamp(at)}</time>` : ''}${s ? `<p>${esc(s)}</p>` : ''}${rest}${lines.map(([k, l]) => `<div class="m"><b>${esc(k)}</b><div><p>${esc(l)}</p></div></div>`).join('')}${files.map(show).join('')}</article>`;
  };
  const page = (title, body, n) => toc.push([title, z.add('網頁/' + safe(title) + '.html', html(title, `<h1>${esc(title)}</h1>` + body, '../打開我.html')).slice(3, -5), n]);

  step('個人資料', 0); // 還沒開過好友功能的人只有帳號那一份
  const parts = await ask(() => rpc('export')).then((r) => r.parts, (e) => { if (e.code === 'LINK_NO_PROFILE') return null; throw e; }), order = parts ? ['me', 'account', 'friend', ...parts.filter((p) => !['me', 'friend', 'rooms'].includes(p))] : ['account'], raw = {}, jobs = order.length + (o.talk ? 6 : 0);
  for (const [i, part] of order.entries()) {
    step(PART[part] || '其他', i / jobs); let r;
    try { r = part === 'account' ? await ask(() => own('export')) : await ask(() => rpc('export', { p_part: part })); }
    catch (e) { if (part === 'account' && e.code === 'MISSING') continue; throw e; }
    if (part === 'friend') for (const f of r.friends || []) names[f.id] = f.remark || f.nickname;
    const groups = Array.isArray(r) ? { items: r } : r || {}, keep = {}; let body = '', n = 0; await named(part, groups); const lines = await told(part, groups);
    for (const [k, v] of Object.entries(groups)) {
      const many = Array.isArray(v), rows = many ? v : v && typeof v === 'object' ? [v] : v == null || v === '' ? [] : [v]; if (!rows.length || (!many && typeof v === 'object' && !Object.keys(v).length)) continue;
      const done = []; let some = '';
      for (const x of rows) { halt(); const files = [], [, t] = x && typeof x === 'object' ? pick(x, ['title', 'name', 'nickname']) : ['', '']; if (o.pics && ['album', 'notes'].includes(part) && k === 'files') { const p = await grab(x.id, part, x.name); if (p) files.push(p); } const y = await dig(x, part, t || PART[part], k, files); done.push(files.length && y && typeof y === 'object' ? { ...y, files } : y); some += card(y, [...new Set(files)], lines.get(x)); }
      if (rows.every((x) => typeof x === 'string' && UUID.test(x))) some = `<article><p>${rows.length} 個</p></article>`;   // 別人的主題、貼圖包只有編號，看了也沒用；完整的在資料.json
      keep[k] = many ? done : done[0]; n += many ? rows.length : 0; if (!['settings', 'privacy', 'wear', 'scopes'].includes(k)) body += `<h2>${SECT[k] || '其他'}</h2>` + some;
    }
    if (Object.keys(keep).length) { raw[part] = keep; if (body) page(PART[part] || '其他', body, n ? n + ' 項' : ''); }
  }
  out.data = raw;
  if (o.talk && parts) {
    const { rooms = [] } = await ask(() => rpc('export', { p_part: 'rooms' })), text = rooms.filter((r) => !['voice', 'stage', 'forum'].includes(r.chan)); out.chats = [];
    for (const [i, R] of text.entries()) {
      const title = (R.in ? R.in + '・' : '') + R.name, all = []; let before = null, r; const at = () => (order.length + 6 * (i + 1 - 1 / (1 + all.length / 400)) / text.length) / jobs; step(title, at());
      do { r = await read('messages', { room: R.id, before }); all.unshift(...r.messages); before = r.messages[0]?.id; step(title + '・' + all.length + ' 則', at()); } while (r.more && before);
      const rows = []; let day = '', body = '';
      for (const m of all) {
        if (m.recalled) continue; halt(); const meta = m.meta || {}, who = m.kind === 'system' ? '' : m.kind === 'bot' ? 'AI・' + (meta.name || '') : R.people[m.sender] || names[m.sender] || '已離開的成員', files = [];
        if (o.pics && m.kind === 'image' && meta.img) await dig(meta.img, '', title, 'img', files);
        else if (o.pics && m.kind === 'asset') { try { const f = await file('asset', m.id), p = put(f.u, f.mime, '圖片/' + safe(title), meta.name || '檔案'); if (p) files.push(p); } catch (e) { if (e.stopped || e.code === 'NET') throw e; sum.miss++; } }
        const line = m.body || meta.name || meta.title || meta.card?.title || { image: '圖片', sticker: '貼圖', voice: '語音', asset: '檔案', redpacket: '紅包', transfer: '轉帳', activity: '一起玩', card: '卡片' }[m.kind] || '';
        rows.push({ at: m.at, ...(who && { from: who }), kind: m.kind, text: line, ...(files.length && { files }) }); const d = stamp(m.at).slice(0, 10); if (d !== day) body += `<h2>${day = d}</h2>`;
        body += who ? `<div class="m"><b>${esc(who)}</b><time>${stamp(m.at).slice(11)}</time><div>${files.length && !m.body ? '' : `<p>${esc(line)}</p>`}${files.map(show).join('')}</div></div>` : `<div class="s">${esc(m.body)}</div>`;
      }
      if (rows.length) { sum.talk += rows.length; out.chats.push({ name: title, messages: rows }); page('聊天・' + title, body, rows.length + ' 則'); }
    }
  }
  halt(); z.add('資料.json', JSON.stringify(out, null, 2));
  z.add('打開我.html', html('餘溫個人資料', `<h1>餘溫個人資料</h1><p class="by">${stamp(Date.now())} 匯出</p><ul>${toc.map(([t, f, n]) => `<li><a href="${link('網頁/' + f + '.html')}">${esc(t)}</a> <span class="by">${esc(n)}</span></li>`).join('')}</ul><p class="by">完整欄位在「資料.json」。檔案沒有加密，請妥善保管。</p>`));
  step('', 1); return { blob: z.blob(), size: z.size, file: '餘溫個人資料 ' + stamp(Date.now()).slice(0, 10) + '.zip', list: toc.map(([t, , n]) => [t, n]), ...sum };
}
