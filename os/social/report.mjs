// 檢舉：帳號、訊息，以及各功能的公開內容（動態、名片、坑單…）共用這一頁。
//   openReport(stage, { user, kind, ref, name, send })
//     kind   account 帳號、message 訊息（ref＝訊息編號）、其他＝各功能自己的（伺服器要有 warmth_link__reported_<kind>）
//     name   畫面上顯示的對象；send({ reason, note })：那個功能有自己的檢舉 RPC 時用
// 送出什麼由使用者看得到：原因、補充、勾選的訊息。對象與內容由伺服器自己查，不送「我給對方的備註」。
import { h, icon, btn, avatar, row, list, section, switchRow, area, field, waiting, broken, empty, name, time } from './kit.mjs';
import { css } from './dom.mjs';
import { rpc, cache } from './net.mjs';
import { part, hush } from './person.mjs';
await css(import.meta.url, './friend.css');

const WHY = ['騷擾', '詐騙', '不當內容', '兒少安全', '侵權', '其他'], WHAT = { account: '帳號', message: '訊息', moment: '動態', profile: '名片', card: '名片', list: '坑單', group: '群聊', comment: '留言', forge: '小程式', home: '主頁', work: '作品', guest: '主頁留言', gift: '禮物' };
const KIND = { image: '圖片', voice: '語音', video: '影片', file: '檔案', card: '卡片', activity: '活動', sticker: '貼圖' };
const MOST = 10;

/** 挑要一起送出的訊息 */
async function pickLines(stage, { user, mid, value }) {
  let all = null, error = null; const on = new Set(value);
  const s = stage.sheet({ title: '附上訊息', full: true, body: () => {
    if (!all) return error ? broken(error, load) : waiting();
    if (!all.length) return empty({ small: true, title: '沒有可附上的訊息' });
    return h('div.fq-lines', all.map((m) => h('button.fq-line', { key: m.id, role: 'checkbox', 'aria-checked': on.has(m.id), disabled: m.id === mid, onclick: () => { if (on.has(m.id)) on.delete(m.id); else if (on.size >= MOST) { stage.toast('最多 ' + MOST + ' 則'); return; } else on.add(m.id); s.redraw(); foot(); } },
      h('span', h('small', h('b', m.mine ? '我' : '對方'), time.at(m.at)), h('p', { 'data-no-hans': '' }, [KIND[m.kind] && !m.text?.startsWith('[') && '[' + KIND[m.kind] + ']', m.text].filter(Boolean).join(' '))), h('span.so-check', icon('check')))));
  } });
  const foot = () => s.foot(btn(on.size ? '完成（' + on.size + '）' : '不附上', () => s.close([...on]), { kind: 'main' }));
  const load = async () => { try { all = (await rpc('report_lines', { p_user: user || null, p_mid: mid || null })).lines; } catch (e) { error = e; } s.redraw(); requestAnimationFrame(() => requestAnimationFrame(() => { if (!mid) s.body.scrollTop = s.body.scrollHeight; else s.body.querySelector(':disabled')?.scrollIntoView({ block: 'center' }); })); };
  foot(); load(); const r = await s.done; return Array.isArray(r) ? r : null;
}

export function openReport(stage, { user, kind = 'account', ref, name: label, send } = {}) {
  const what = WHAT[kind] || '內容', chat = kind === 'account' || kind === 'message', known = user && cache('contacts', 2500000).get()?.friends.find((x) => x.id === user), mid = kind === 'message' ? Number(ref) || null : null;
  let why = '', note = '', mids = [], block = false, done = false;
  return stage.push((v) => {
    v.title('檢舉' + what);
    const put = stage.run(async () => {
      if (send) { await send({ reason: why, note: note.trim() }); if (block && user) await rpc('block', { p_user: user }); }
      else await rpc('report_send', { p_user: user || null, p_kind: kind, p_ref: ref == null ? null : String(ref), p_reason: why, p_note: note.trim(), p_mids: mids.length ? mids : null, p_block: block }).catch(async (e) => {
        if (e.code !== 'MISSING' || !chat || !user) throw e;   // 後端還沒更新：檢舉帳號與訊息走舊的，不能因此送不出去
        await rpc('report', { p_user: user, p_reason: why === '侵權' ? '其他' : why, p_id: mid || mids[0] || null }); if (block) await rpc('block', { p_user: user });
      });
      if (block) hush(user); if (block && part(user, '檢舉已送出，對方已加入黑名單')) return;   // 從聊天室進來的：那個聊天室已經沒有了
      done = true; v.foot(btn('完成', () => v.close(block ? 'blocked' : 'sent'), { kind: 'main' })); v.redraw(); v.body.scrollTop = 0;
    });
    const foot = () => v.foot(btn('送出檢舉', put, { kind: 'main', disabled: !why }));
    v.draw(() => {
      if (done) return h('div', { key: 'done', style: { paddingTop: '56px' } }, empty({ icon: 'shield-check', title: '檢舉已送出', text: block ? '對方已加入黑名單' : '對方不會收到通知' }));
      return [
        (label || known) && h('div.fq-who', { key: 'who' }, user && avatar(known || { id: user, nickname: label }, 48), h('span', h('b', name(label || known.nickname)), kind !== 'account' && h('small', (kind === 'home' ? '這個' : kind === 'work' ? '這件' : kind === 'gift' ? '這份' : '這則') + what))),
        section('原因', { key: 'why' }, list(WHY.map((x) => row({ key: x, title: x, checked: why === x, onclick: () => { why = x; foot(); v.redraw(); } })))),
        section('補充', { key: 'note' }, area({ value: note, max: 300, rows: 3, placeholder: '選填', label: '補充說明', oninput: (t) => { note = t; } })),
        section(null, { key: 'more', note: chat && !send ? ['將送出：原因、補充說明', kind === 'message' ? '、這則訊息' : '', mids.length ? '、所選 ' + mids.length + ' 則訊息' : '', '。'] : '將送出原因、補充說明與這' + (kind === 'home' ? '個' : kind === 'work' ? '件' : kind === 'gift' ? '份' : '則') + what + '的內容。' }, list(
          chat && !send && row({ key: 'm', title: '附上訊息', value: mids.length ? mids.length + ' 則' : '未附上', onclick: async () => { const x = await pickLines(stage, { user, mid, value: mids }); if (x) { mids = x; v.redraw(); } } }),
          user && switchRow({ key: 'b', title: '同時加入黑名單', sub: known ? '好友關係與聊天記錄會一併刪除' : '', on: block, onchange: (x) => { block = x; } }))),
        why === '兒少安全' && h('p.so-note', { key: 'sos', style: { padding: '0 24px' } }, '有人正處於危險時，請立即聯絡當地緊急電話。')
      ];
    });
    foot();
  });
}
