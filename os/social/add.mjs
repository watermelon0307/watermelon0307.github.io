// 新增好友：一個搜尋框加六個方法，每個方法一個檔案（scan、phones、members、invite、meet、requests）。
// 這裡也有「我的二維碼」，和邀請連結共用的那張二維碼名片（codeCard）、分享（shareLink）、手機號整理（phonesOf）。
//   openAdd(stage)            新增好友
//   openAdd(stage, 'CODE')    外面點進來的邀請碼或好友碼：直接看那個人的名片
//   myCode(stage)             我的二維碼
//   openMe(stage)             我的資料：頭像、暱稱、虹信號、個性簽名（別人在名片、聊天、通訊錄看到的那一份）
// 一定要成立的事：不邊打字邊查（查找一起算，每十分鐘 40 次）；二維碼永遠是白底深色。
import { h, icon, btn, iconBtn, avatar, row, list, field, input, finder, name, qr, copy, time, explain, css } from './kit.mjs';
import { rpc, me, minor, watch, cache } from './net.mjs';
import { openPerson, seek } from './person.mjs';
await css(import.meta.url, './add.css');

/** 別人掃了、點了會打開 WARMTH 並看到我的名片 */
export const addLink = (code) => new URL('index.html?add=' + encodeURIComponent(code), new URL('..', new URL('.', document.baseURI))).href;
let lib = null;
/** 畫二維碼的程式：要用的時候才載入 */
export const qrReady = () => window.qrcode ? Promise.resolve() : lib ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL('../../vendor/qrcode-generator/qrcode.js', import.meta.url).href; s.onload = ok; s.onerror = () => { lib = null; no(new Error('二維碼沒有載入，檢查網路後再試一次。')); }; document.head.append(s); });
/** 系統分享；沒有的裝置就複製連結 */
export async function shareLink(stage, text, url) {
  if (navigator.share) { try { await navigator.share({ title: '餘溫 WARMTH', text, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  stage.toast((await copy(url)) ? '已複製連結' : '複製不了，請長按連結選取');
}
/** 一張二維碼名片。sub＝名字下面那行、end＝最下面那句、off＝已經失效 */
export const codeCard = (p, link, { sub, end, label, off } = {}) => h('div.ad-card', { key: 'card', class: off && 'off' },
  h('div.who', avatar(p, 52, { plain: true }), h('div', h('b', name(p.nickname)), h('small', sub))),
  h('div.code', qr(link, { label: label || '好友二維碼', level: 'Q' }), avatar(p, 46, { plain: true })),
  h('div.end', h('span', end), h('i', '餘溫 WARMTH')));
/** 把那張名片存成圖片 */
export async function saveCard(node, filename) {
  const [{ snap }, { save }] = await Promise.all([import('./snap.mjs'), import('./media.mjs')]);
  return save(await snap(node, { scale: 3, bg: '#E9EEF4', pad: 28 }), filename, 'image/png');
}

/** 我的二維碼 */
export function myCode(stage) {
  let ready = !!window.qrcode, error = null, closed = false;
  return stage.push((v) => {
    v.title('我的二維碼');
    const load = () => { error = null; qrReady().then(() => { ready = true; v.redraw(); }, (e) => { error = e; v.redraw(); }); };
    const card = () => v.inner.querySelector('.ad-card');
    const swap = stage.run(async () => {
      if (!(await stage.confirm({ title: '更換二維碼？', text: '舊的二維碼與連結會立即失效，已經傳出去的也不能再用。此操作無法復原。', ok: '更換', danger: true }))) return;
      const r = await rpc('code_reset'), mine = me(); if (mine && r?.code) mine.code = r.code; v.redraw(); stage.toast('已更換二維碼');
    });
    v.right(iconBtn('scan', '掃一掃', stage.run(async () => (await import('./scan.mjs')).openScan(stage))), iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, [{ icon: 'refresh', label: '更換二維碼', run: swap }])));
    v.draw(() => {
      const p = me(); if (error) return [h('div.ad-miss', h('h2', '二維碼未載入'), h('p', error.message), btn('再試一次', load, { small: true }))];
      if (!p || !ready) return null;
      v.foot(btn('存圖', stage.run(() => saveCard(card(), '我的二維碼.png')), { icon: 'download' }), btn('分享', stage.run(() => shareLink(stage, p.nickname + ' 邀請你在餘溫 WARMTH 加好友', addLink(p.code))), { icon: 'share', kind: 'main' }));
      return h('div.ad-mid', { key: 'mid' }, codeCard(p, addLink(p.code), { sub: ['虹信號：', name(p.handle || p.code)], end: '掃一掃，加我好友' }),
        closed && h('p.ad-under', { key: 'closed' }, '你已關閉好友申請，別人掃了也加不到', h('button.so-tb', { onclick: stage.run(async () => { await rpc('privacy', { p_options: { requests: true } }); closed = false; v.redraw(); }) }, '開啟')));
    });
    if (!ready) load();
    rpc('privacy').then((s) => { closed = !s.requests; if (closed && v.alive) v.redraw(); }, () => {});
  });
}

// ---------- 我的資料 ----------
/** 換頭像：從相簿選一張，裁成正方形。回傳新的「我」，沒有選是 undefined */
export async function changeFace(stage) {
  const { pickPhotos } = await import('./media.mjs'), [f] = await pickPhotos({ multi: false, side: 256, bytes: 190000, square: true }); if (!f) return;
  const p = await window.WarmthLink.setProfile(null, f.data); stage.toast('頭像已更新'); return p;
}
/** 換虹信號。30 天一次，還不能換的時候先說哪一天可以 */
function changeHandle(stage, done) {
  const p = me(), next = p.handle_at ? Date.parse(p.handle_at) + 30 * 864e5 : 0; let t = p.handle, err = '';
  if (next > Date.now()) { stage.toast(time.date(next) + '後可再更換'); return; }
  const save = stage.run(async () => {
    t = t.trim(); if (t === p.handle) { s.close(); return; }
    if (!/^[A-Za-z][A-Za-z0-9_]{3,19}$/.test(t)) { err = '英文字母開頭，4–20 個英文、數字或底線'; s.redraw(); return; }
    const r = await window.WarmthLink.setHandle(t).catch((e) => { if (e.code !== 'LINK_BAD') throw e; return { bad: explain(e) }; });   // 保留給系統用的字：寫在欄位旁邊
    if (r.taken || r.bad) { err = r.bad || '已有人使用'; s.redraw(); return; }
    s.close(); stage.toast('虹信號已更新'); done();
  });
  const s = stage.sheet({ title: '虹信號', focus: true, body: () => field(null, input({ value: t, max: 20, raw: true, label: '虹信號', oninput: (x) => { t = x; if (err) { err = ''; s.redraw(); } }, onenter: save }), { hint: '30 天可更換一次', error: err }), foot: btn('儲存', save, { kind: 'main', block: true }) });
}
/** 我的資料。伺服器還沒更新（沒有虹信號、簽名）時，那幾列不出現 */
export function openMe(stage) {
  return stage.push((v) => {
    const W = window.WarmthLink, again = () => { if (v.alive) v.redraw(); };
    const face = stage.run(async () => { await changeFace(stage); again(); });
    const text = (key, title, max, o) => stage.run(async () => { const t = await stage.ask({ title, value: me()[key] || '', max, ...o }); if (t == null || t === (me()[key] || '')) return; await (key === 'sign' ? W.setProfile(null, null, t) : W.setProfile(t, null)); again(); });
    v.title('我的資料');
    v.draw(() => {
      const p = me(); if (!p) return null;
      return [h('div.ad-face', { key: 'face' }, h('button', { 'aria-label': '更換頭像', onclick: face }, avatar(p, 96)), btn('更換頭像', face, { kind: 'text', small: true })),
        list(row({ key: 'nick', title: '暱稱', value: name(p.nickname), onclick: text('nickname', '暱稱', 24, { allowEmpty: false }) }),
          p.handle && row({ key: 'handle', title: '虹信號', value: name(p.handle), onclick: () => changeHandle(stage, again) }),
          p.sign !== undefined && row({ key: 'sign', title: '個性簽名', value: p.sign ? h('span', { 'data-no-hans': '' }, p.sign) : '未填寫', onclick: text('sign', '個性簽名', 60) }),
          p.uid && row({ key: 'uid', title: 'UID', value: String(p.uid), end: icon('copy', 'ad-copy'), onclick: async () => stage.toast((await copy(String(p.uid))) ? '已複製 UID' : '複製不了，請長按選取') })),
        h('div', { key: 'gap', style: { height: '12px' } }),
        list(row({ key: 'code', title: '我的二維碼', onclick: () => myCode(stage) }))];
    });
    v.onShow(again);
  });
}

// ---------- 手機號 ----------
const phoneLib = () => { try { return window.top.YowenSupabaseAuth?.phone || null; } catch { return null; } };
export const regions = () => { const p = phoneLib(); let cc = null; try { cc = window.top.YOWEN_AUTH_CONFIG?.phoneRegions; } catch { cc = null; } return p ? (cc?.length ? cc : Object.keys(p.regions)).filter((x) => p.regions[x]).map((x) => [x, p.regions[x].name]) : []; };
/** 打進來的號碼 → 可能的國際號碼 [{ e164, name }]。只給 cc 時只試那一個國家 */
export function phonesOf(raw, cc) {
  const s = String(raw).replace(/[^\d+]/g, ''), p = phoneLib();
  if (/^(\+|00)/.test(s)) { const e = '+' + s.replace(/\D/g, '').replace(/^00/, ''); return /^\+[1-9]\d{7,14}$/.test(e) ? [{ e164: e, name: p?.regions[p.regionOf(e)]?.name || '' }] : []; }
  if (!p || !/^\d{7,12}$/.test(s)) return [];
  return regions().filter(([x]) => !cc || x === cc).map(([x, n]) => ({ e164: p.normalize(x, s).e164, name: n })).filter((x) => x.e164);
}
export const phoneText = (e164) => { const cc = phoneLib()?.regionOf(e164) || e164.slice(0, 3), n = e164.slice(cc.length); return cc + ' ' + (n.length === 8 ? n.slice(0, 4) + ' ' + n.slice(4) : [n.slice(0, 3), n.slice(3, 6), n.slice(6)].filter(Boolean).join(' ')); };

// ---------- 新增好友 ----------
const WAYS = [
  ['scan', 'scan', 't0', '掃一掃', '掃描二維碼', () => import('./scan.mjs').then((m) => m.openScan)],
  ['phones', 'phone', 't2', '手機聯絡人', '尋找通訊錄好友', () => import('./phones.mjs').then((m) => m.openPhones)],
  ['members', 'users', 't4', '群聊好友', '尋找同群成員', () => import('./members.mjs').then((m) => m.openMembers)],
  ['invite', 'link', 't1', '邀請連結', '分享專屬連結', () => import('./invite.mjs').then((m) => m.openInvites)],
  ['meet', 'handshake', 't5', '面對面添加', '輸入相同四位數', () => import('./meet.mjs').then((m) => m.openMeet)],
  ['requests', 'user-check', 't3', '新的朋友', '查看好友申請', () => import('./requests.mjs').then((m) => m.openRequests)]
];
/** 這串字可以怎麼查：九位數是 UID，像手機號就補上國碼，其他當虹信號或暱稱 */
export function guesses(text) {
  const s = text.trim().replace(/^(?:(?:我的)?(?:虹信[號号]|好友[碼码])(?:\s*[:：]\s*|\s+)(?=\S)|UID\s*[:：]?\s*(?=\d))/i, ''), bare = s.replace(/[\s\-().]/g, ''), out = [];
  if (!s) return out;
  const link = /https?:\/\/\S+[?&](?:add|card|group)=[\w-]+/i.exec(s); if (link) return [{ key: link[0], title: '開啟連結', kind: 'link' }];   // 朋友傳來的邀請連結，整段貼上也認得
  if (/^\d{9}$/.test(bare)) out.push({ key: bare, title: ['搜尋 ', name(bare)], sub: 'UID', kind: 'uid' });
  if (/^[+\d][\d\s\-().]+$/.test(s)) for (const p of phonesOf(s)) out.push({ key: p.e164, title: ['搜尋 ', name(phoneText(p.e164))], sub: p.name + '手機號', kind: 'phone' });
  return out.length ? out : [{ key: s.slice(0, 40), title: ['搜尋「', name(s), '」'], kind: /^[+\d\s\-().]+$/.test(s) ? 'number' : 'word' }];
}

export function openAdd(stage, code) {
  if (code) return openPerson(stage, { by: code.length === 8 ? 'qr' : 'invite', key: code });
  const badge = cache('badge'); let q = '', miss = null, busy = '', n = badge.get()?.requests || 0;
  return stage.push((v) => {
    v.title('新增好友');
    const find = async (g) => {
      if (busy) return; busy = g.key; miss = null; v.redraw();
      try {
        if (g.kind === 'link') { const { readCode, openCode } = await import('./scan.mjs'); if (openCode(stage, readCode(g.key))) return; miss = { title: '無法開啟連結', text: '這不是餘溫的連結' }; return; }
        const r = await seek('auto', g.key); if (!v.alive) return;
        if (r.found) { openPerson(stage, { person: r.person }); return; }
        // 不是號碼、也不像虹信號的才當暱稱找：少用一次查找次數
        const people = r.people || (g.kind === 'word' && !/^[A-Za-z][A-Za-z0-9]*_\w+$/.test(g.key) ? await rpc('search', { p_query: g.key.slice(0, 36) }).catch(() => []) : []);
        if (!v.alive) return;
        if (people.length === 1) openPerson(stage, { person: people[0], from: { by: 'name' } }); else if (people.length) pickOne(people);
        else miss = { title: ['找不到「', name(g.kind === 'phone' ? phoneText(g.key) : g.key), '」'], text: g.kind === 'phone' ? '對方可能未開放手機號搜尋' : '請確認號碼，或對方未開放搜尋', invite: true };
      } catch (e) { miss = e.code === 'LINK_RATE' ? { title: '查詢太頻繁', text: '請十分鐘後再試' } : null; if (!miss) stage.fail(e); } finally { busy = ''; if (v.alive) v.redraw(); }
    };
    const pickOne = (people) => { const s = stage.sheet({ title: '搜尋結果', body: () => h('div.so-list.flat', people.map((p) => row({ key: p.id, person: p, title: name(p.nickname), sub: p.handle, onclick: () => { s.close(); openPerson(stage, { person: p, from: { by: 'name' } }); } }))) }); };
    const go = (load) => stage.run(async () => { (await load())(stage); });
    v.draw(() => {
      const p = me(), ways = guesses(q);
      return [
        finder({ value: q, placeholder: '虹信號 / UID / 手機號', oninput: (t) => { q = t; miss = null; v.redraw(); }, onenter: (t) => { const g = guesses(t); if (g.length === 1 || g[0]?.kind === 'uid') find(g[0]); } }),   // 照框裡現在的字找，不看上一次畫的；手機號有好幾個國家可能時，讓人自己選
        miss ? h('div.ad-miss', { key: 'miss', role: 'status' }, h('h2', miss.title), h('p', miss.text), miss.invite && btn('改用邀請連結', go(WAYS[3][5]), { small: true, icon: 'link' }))
          : ways.length ? list(ways.map((g) => row({ key: g.key, icon: g.kind === 'link' ? 'link' : 'search', tone: 't0', title: g.title, sub: g.sub, value: busy === g.key ? '搜尋中…' : '', chevron: busy !== g.key, onclick: () => find(g) }))) : [
            p && h('div.ad-mine', { key: 'mine' }, h('button.ad-id', { 'aria-label': '複製我的虹信號', onclick: async () => stage.toast((await copy(p.handle || p.code)) ? '已複製虹信號' : '複製不了，請長按選取') }, h('span.so-clip', '我的虹信號：', h('b', name(p.handle || p.code))), icon('copy')), iconBtn('qr', '我的二維碼', () => myCode(stage))),
            list(WAYS.filter((w) => !(minor() && ['phones', 'meet'].includes(w[0]))).map(([key, glyph, tone, title, sub, load]) => row({ key, icon: glyph, tone, title, sub, badge: key === 'requests' ? n : 0, onclick: go(load) })))]
      ];
    });
    v.on(watch(['list'], async () => { const b = badge.set(await rpc('badge')); n = b.requests || 0; v.redraw(); }, { first: true }).stop);
  });
}
