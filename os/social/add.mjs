// 添加好友：一個搜尋框加六個方法。每個方法一個檔案（scan、phones、members、invite、meet、requests）。
import { h, icon, btn, iconBtn, row, list, finder, name, qr } from './kit.mjs';
import { rpc, me, minor, watch, cache } from './net.mjs';
import { openPerson, hero } from './person.mjs';

/** 別人掃了會打開 WARMTH 並看到我的名片 */
export const addLink = (code) => new URL('index.html?add=' + encodeURIComponent(code), new URL('..', new URL('.', document.baseURI))).href;
let lib = null;
const qrReady = () => window.qrcode ? Promise.resolve() : lib ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL('../../vendor/qrcode-generator/qrcode.js', import.meta.url).href; s.onload = ok; s.onerror = () => { lib = null; no(new Error('二維碼沒有載入，檢查網路後再試一次。')); }; document.head.append(s); });

/** 我的二維碼 */
export async function myCode(stage) {
  try { await qrReady(); } catch (e) { stage.fail(e); return; }
  const p = me(), link = addLink(p.code);
  stage.sheet({ title: '我的二維碼', body: () => [hero(p, { stage, size: 64 }), h('div', { style: { display: 'grid', placeItems: 'center', margin: '-8px 0 20px' } }, h('div', { style: { width: '208px' } }, qr(link, { label: '我的好友二維碼' }))), h('p.so-note', { style: { textAlign: 'center' } }, '對方用 WARMTH 或手機相機掃，就會看到你的名片。')],
    foot: btn('分享連結', stage.run(async () => { const text = p.nickname + ' 邀請你在 WARMTH 加好友'; if (navigator.share) { try { await navigator.share({ title: 'WARMTH', text, url: link }); return; } catch (e) { if (e.name === 'AbortError') return; } } await navigator.clipboard.writeText(link); stage.toast('連結複製好了'); }), { icon: 'share', block: true }) });
}

const WAYS = [
  ['scan', 'scan', 't0', '掃一掃', '掃描二維碼名片', () => import('./scan.mjs').then((m) => m.openScan)],
  ['phones', 'phone', 't2', '手機聯絡人', '經你同意後，找通訊錄裡的朋友', () => import('./phones.mjs').then((m) => m.openPhones)],
  ['members', 'users', 't4', '群聊好友', '從同一個群裡認識的人', () => import('./members.mjs').then((m) => m.openMembers)],
  ['invite', 'link', 't1', '專屬邀請連結', '一次性或限時，傳給朋友點開', () => import('./invite.mjs').then((m) => m.openInvites)],
  ['meet', 'handshake', 't5', '面對面添加', '和身邊的人輸入同一組四位數', () => import('./meet.mjs').then((m) => m.openMeet)]
];

export function openAdd(stage, code) {
  if (code) return openPerson(stage, { by: code.length === 8 ? 'code' : 'invite', key: code });
  const badge = cache('badge'); let q = '', miss = '', n = badge.get()?.requests || 0;
  return stage.push((v) => {
    v.title('添加好友');
    const find = stage.run(async () => {
      const key = q.trim(); if (!key) return; miss = '';
      const r = await rpc('lookup', { p_by: 'auto', p_key: key });
      if (r.found) { openPerson(stage, { person: r.person }); return; }
      const people = await rpc('search', { p_query: key.slice(0, 36) }).catch(() => []);
      if (people.length === 1) openPerson(stage, { person: people[0] }); else if (people.length) pickOne(people); else { miss = key; v.redraw(); }
    });
    const pickOne = (people) => { const s = stage.sheet({ title: '叫這個名字的人', body: () => h('div.so-list.flat', people.map((p) => row({ key: p.id, person: p, title: name(p.nickname), sub: p.handle, onclick: () => { s.close(); openPerson(stage, { person: p }); } }))) }); };
    const go = (load) => stage.run(async () => { (await load())(stage); });
    v.draw(() => {
      const p = me();
      return [
        finder({ value: q, placeholder: '虹信號、UID 或手機號碼', oninput: (t) => { q = t; miss = ''; v.redraw(); }, onenter: find }),
        q.trim() && !miss ? list(row({ key: 'go', icon: 'search', tone: 't0', title: ['找「', name(q.trim()), '」'], onclick: find })) : null,
        miss ? h('p.sc-miss', { key: 'miss', role: 'status' }, h('b', '找不到「', name(miss), '」'), '確認有沒有打錯。手機號碼前面要加國碼，例如 +886912345678；對方也可能關掉了這種搜尋方式。') : null,
        p && h('div.sc-mine', { key: 'mine' }, h('span', '我的虹信號：', h('b', name(p.handle || p.code))), iconBtn('qr', '我的二維碼', () => myCode(stage))),
        list(WAYS.filter((w) => !(minor() && ['phones', 'meet'].includes(w[0]))).map(([key, glyph, tone, title, sub, load]) => row({ key, icon: glyph, tone, title, sub, onclick: go(load) })), row({ key: 'requests', icon: 'user-check', tone: 't3', title: '新的朋友', sub: '查看好友申請', badge: n, onclick: go(() => import('./requests.mjs').then((m) => m.openRequests)) }))
      ];
    });
    v.on(watch(['list'], async () => { const b = badge.set(await rpc('badge')); n = b.requests || 0; v.redraw(); }, { first: true }).stop);
  });
}
