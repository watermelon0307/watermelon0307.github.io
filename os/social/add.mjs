// 新增好友：搜尋、我自己的名片（給對方掃），再來是別的方法。每個方法一個檔案（scan、phones、members、invite、meet、requests）。
import { h, icon, btn, row, badge as kitBadge, finder, name, qr, copy } from './kit.mjs';
import { rpc, me, minor, watch, cache } from './net.mjs';
import { openPerson, hero, copyHandle } from './person.mjs';
import { go } from './go.mjs';
import { style, stamp } from './people.mjs';

/** 別人掃了會打開 WARMTH 並看到我的名片 */
export const addLink = (code) => new URL('index.html?add=' + encodeURIComponent(code), new URL('..', new URL('.', document.baseURI))).href;
let lib = null;
const qrReady = () => window.qrcode ? Promise.resolve() : lib ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL('../../vendor/qrcode-generator/qrcode.js', import.meta.url).href; s.onload = ok; s.onerror = () => { lib = null; no(new Error('二維碼沒有載入，檢查網路後再試一次。')); }; document.head.append(s); });

/** 我的二維碼 */
export async function myCode(stage) {
  try { await qrReady(); } catch (e) { stage.fail(e); return; }
  const p = me(), link = addLink(p.code);
  stage.sheet({ title: '我的二維碼', body: () => [hero(p, { stage, size: 64 }), h('div', { style: { display: 'grid', placeItems: 'center', margin: '-8px 0 20px' } }, h('div', { style: { width: '208px' } }, qr(link, { label: '我的好友二維碼' }))), h('p.so-note', { style: { textAlign: 'center' } }, '對方用手機相機就能掃')],
    foot: btn('分享連結', share(stage), { icon: 'share', block: true }) });
}

const share = (stage) => stage.run(async () => {
  const p = me(), link = addLink(p.code), text = p.nickname + ' 邀請你在 WARMTH 加好友';
  if (navigator.share) { try { await navigator.share({ title: 'WARMTH', text, url: link }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  if (await copy(link)) stage.toast('連結複製好了'); else stage.toast('複製不了，請長按選取');
});

const WAYS = [['scan', 'scan', '掃一掃'], ['meet', 'handshake', '面對面添加'], ['phones', 'phone', '手機聯絡人'], ['members', 'users', '群聊好友'], ['invites', 'link', '邀請連結']];

export async function openAdd(stage, code) {
  if (code) return openPerson(stage, { by: code.length === 8 ? 'code' : 'invite', key: code });
  await style();
  return stage.push((v) => {
    const badge = cache('badge'); let q = '', miss = '', n = badge.get()?.requests || 0, drawn = !!window.qrcode;
    v.title('新增好友', { big: true });
    if (!drawn) qrReady().then(() => { drawn = true; v.redraw(); }, () => {});   // 沒載到就只少了圖，連結還是能分享
    const find = stage.run(async () => {
      const key = q.trim(); if (!key) return; miss = '';
      const r = await rpc('lookup', { p_by: 'auto', p_key: key });
      if (r.found) { openPerson(stage, { person: r.person, by: r.by }); return; }
      const people = await rpc('search', { p_query: key.slice(0, 36) }).catch(() => []);
      if (people.length === 1) openPerson(stage, { person: people[0], by: 'name' }); else if (people.length) pickOne(people); else { miss = key; v.redraw(); }
    });
    const pickOne = (people) => { const s = stage.sheet({ title: '搜尋結果', body: () => h('div.so-list.flat.pe-flat', people.map((p) => row({ key: p.id, person: p, title: name(p.nickname), sub: p.handle, onclick: () => { s.close(); openPerson(stage, { person: p, by: 'name' }); } }))) }); };
    const door = (key, glyph, title, end) => h('button.pe-door', { key, onclick: () => go(stage, key) }, icon(glyph), h('span', title), end);
    /** 我自己的名片：左邊是我，右邊是對方要掃的碼 */
    const mine = (p) => h('section.pe-visit', { key: 'mine', 'aria-label': '我的名片' },
      h('div.me', stamp(p), h('h2.so-clip', name(p.nickname)), h('button.id', { onclick: () => copyHandle(stage, p.handle || p.code), 'aria-label': '複製虹信號 ' + (p.handle || p.code) }, h('span.so-clip', name(p.handle || p.code)), icon('copy', 14))),
      h('button.code', { 'aria-label': '放大我的二維碼', onclick: () => myCode(stage) }, drawn ? qr(addLink(p.code), { label: '我的好友二維碼' }) : h('span.wait')),
      h('footer', h('button', { onclick: share(stage) }, icon('share', 18), '分享連結'), h('button', { onclick: () => myCode(stage) }, icon('qr', 18), '放大')));
    v.draw(() => {
      const p = me(), key = q.trim();
      return [
        finder({ value: q, placeholder: '虹信號、UID、手機號', label: '用虹信號、UID 或手機號找人', oninput: (t) => { q = t; miss = ''; v.redraw(); }, onenter: find }),
        key && !miss && h('div.pe-doors', { key: 'go' }, h('button.pe-door', { onclick: find }, icon('search'), h('span.so-clip', '找「', name(key), '」'), icon('chevron-right', 'chev'))),
        miss && h('p.pe-miss', { key: 'miss', role: 'status' }, h('b', '找不到「', name(miss), '」'), '手機號要加國碼，例如 +886912345678'),
        p && mine(p),
        h('nav.pe-doors.ways', { key: 'ways', 'aria-label': '其他方法' }, WAYS.filter((w) => !(minor() && ['phones', 'meet'].includes(w[0]))).map((w) => door(...w, icon('chevron-right', 'chev'))), door('requests', 'user-check', '新的朋友', n > 0 ? h('span.end', kitBadge(n)) : icon('chevron-right', 'chev')))
      ];
    });
    v.on(watch(['list'], async () => { const b = badge.set(await rpc('badge')); n = b.requests || 0; v.redraw(); }, { first: true }).stop);
  });
}
