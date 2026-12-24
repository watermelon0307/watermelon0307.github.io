// 看一張自我介紹卡。分享連結、聊天室、主頁、收藏都開到這一頁；自己的看得到被收藏幾次，別人的可以收藏、加好友。
//   openCard(stage, { id, key })     編號；key 是聊天室或動態裡那一張帶著的鑰匙（有些名片只有拿到的人看得到）
//   openCard(stage, { code })        分享代碼
//   openCard(stage, { user })        某個人的主名片；是我自己又還沒做過，就去做第一張
import { h, icon, btn, iconBtn, row, list, name, nameOf, empty, waiting, broken, css, time } from '../social/kit.mjs';
import { rpc, pid, uid, watch } from '../social/net.mjs';
import { apply, chat } from '../social/person.mjs';
import { audienceText } from '../social/audience.mjs';
import { go } from '../social/go.mjs';
import { cardBox, mount } from './cards/art.mjs';
import { back, qrReady } from './cards/back.mjs';
import { purposeOf, spaced } from './cards/words.mjs';
import { openShare } from './cards/send.mjs';
import { askNote } from './kept.mjs';

const seen = new Map();   // 這次看過的：再打開先畫，不用等
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('wk-lite');

/** 名片可以翻面：正面是內容，背面是二維碼和代碼。翻到一半（側面朝人）才換內容 */
function flipper() {
  const face = h('div.pc-box.pc-lift'), el = h('div.pc-turn', face); let card = null, o = null, side = 'front', busy = false;
  const front = () => mount(face, card, o);
  return {
    el, get side() { return side; },
    async show(c, size) { card = c; o = size; if (side === 'back' && !c.code) side = 'front'; if (side === 'front') await front(); else face.style.setProperty('--k', face.__k); },
    async flip() {
      if (busy || !card?.code) return side; busy = true;
      try {
        const to = side === 'front' ? 'back' : 'front', art = to === 'back' ? await back(card, face.__H || 480) : null, swap = () => { side = to; if (art) { face.__key = ''; face.replaceChildren(art); } else return front(); };
        if (calm()) await swap(); else { const half = (a, b, ease) => el.animate([{ transform: 'perspective(1400px) rotateY(' + a + 'deg)' }, { transform: 'perspective(1400px) rotateY(' + b + 'deg)' }], { duration: 180, easing: ease, fill: 'forwards' }).finished; await half(0, 90, 'ease-in'); await swap(); await half(-90, 0, 'ease-out'); el.getAnimations().forEach((x) => x.cancel()); }
      } finally { busy = false; } return side;
    }
  };
}
/** 別的網站：先把整個網址給人看清楚再開 */
async function openLink(stage, url) {
  const host = new URL(url).hostname; if (await stage.confirm({ title: '打開 ' + host, text: url, ok: '打開' })) window.open(url, '_blank', 'noopener,noreferrer');
}

export async function openCard(stage, o = {}) {
  await css(import.meta.url, './cards.css');
  const ask = o.code ? { p_code: o.code } : o.id ? { p_id: o.id, ...(o.key ? { p_code: o.key } : {}) } : { p_user: o.user || pid() }, at = uid() + JSON.stringify(ask);
  let d = seen.get(at) || null, error = null;
  return stage.push((v) => {
    v.el.classList.add('pc-seeing'); const turn = flipper(), desk = h('div.pc-desk', turn.el); let wide = false;
    const keep = (x) => { d = x; seen.set(at, x); if (seen.size > 20) seen.delete(seen.keys().next().value); if (v.alive) { show(); v.redraw(); } };
    const load = async () => {
      let r; try { r = await rpc('card', ask); } catch (e) { error = e; if (v.alive) v.redraw(); return; } error = null; if (!v.alive) return;
      if (!r.card && ask.p_user === pid()) { await go(stage, 'cards'); stage.pop(v); return; }
      keep(r);
    };
    const show = () => { if (d?.card && desk.isConnected && desk.clientWidth) turn.show(d.card, { w: Math.min(desk.clientWidth, wide ? 420 : 342) }); };
    const see = new ResizeObserver(() => { const W = v.el.clientWidth; wide = W > 520; v.el.classList.toggle('pc-side', W > 700); show(); }); see.observe(desk); v.on(() => see.disconnect());
    desk.addEventListener('click', (e) => { const u = e.target.closest('[data-link]')?.dataset.link; if (u) { openLink(stage, u); return; } if (e.target.closest('.pc-turn')) flip(); });
    const flip = stage.run(async () => { await turn.flip(); v.redraw(); });
    const c = () => d.card, p = () => d.person, state = (s) => keep({ ...d, person: { ...p(), state: s } });

    // ---------- 做的事 ----------
    const talk = stage.run(async () => chat((await rpc('direct', { p_friend: p().id })).room));
    const joined = (r, say) => { state(r.state === 'not_found' ? 'none' : r.state); if (r.state === 'friend') stage.toast('你們是好友了', { action: { label: '傳訊息', run: talk } }); else stage.toast(r.state === 'not_found' ? '對方現在不收好友申請' : say); };
    const add = stage.run(async () => { const r = await apply(stage, p()); if (r) joined(r, '申請送出了'); });
    const accept = stage.run(async () => { const q = (await rpc('requests')).incoming.find((x) => x.from.id === p().id); if (!q) { load(); throw new Error('這個申請已經處理過了'); } const r = await (await import('../social/requests.mjs')).accept(stage, q); if (r) joined(r, '這個申請過期了'); });
    const undo = stage.run(async () => { const q = (await rpc('requests')).outgoing.find((x) => x.to.id === p().id && x.kind === 'add' && x.status === 'pending'); if (q) await rpc('request_cancel', { p_id: q.id }); state('none'); stage.toast('申請收回了'); });
    const share = stage.run(() => openShare(stage, c(), { mine: d.mine, onchange: (x) => keep({ ...d, card: { ...c(), ...x } }) }));
    const note = stage.run(async () => { const k = await askNote(stage, c().id, d.kept, o.key); if (k) keep({ ...d, kept: k }); });
    const save = stage.run(async () => {
      if (d.kept) { const old = d.kept; await rpc('card_keep', { p_id: c().id, p_data: { on: false } }); keep({ ...d, kept: null }); stage.toast('拿掉了', { action: { label: '復原', run: stage.run(async () => { await rpc('card_keep', { p_id: c().id, p_data: { key: o.key } }); keep({ ...d, kept: old }); }) } }); return; }
      keep({ ...d, kept: (await rpc('card_keep', { p_id: c().id, p_data: { key: o.key } })).kept }); stage.toast('收進名片夾了', { action: { label: '寫備註', run: note } });
    });
    const home = () => go(stage, 'home', { user: p().id });
    const more = (e) => stage.menu(e.currentTarget, d.mine ? [{ icon: 'edit', label: '編輯', run: edit }, { icon: 'layers', label: '所有名片', run: () => go(stage, 'cards') }, { icon: 'house', label: '我的主頁', run: home }]
      : [{ icon: 'house', label: '個人主頁', run: home }, d.kept && { icon: 'pencil', label: '備註與資料夾', run: note }, '-', { icon: 'flag', label: '檢舉', bad: true, run: () => go(stage, 'report', { kind: 'card', ref: c().id, user: p().id, name: nameOf(p()) }) }]);
    const edit = () => go(stage, 'cardedit', { id: c().id });
    const main = () => { const s = p().state; return s === 'friend' ? btn('傳訊息', talk, { kind: 'main', icon: 'message' }) : s === 'pending_in' ? btn('接受', accept, { kind: 'main' }) : s === 'pending_out' ? btn('收回申請', undo) : d.open === false ? btn('對方現在不收好友申請', null, { disabled: true }) : btn('加好友', add, { kind: 'main', icon: 'user-plus' }); };

    v.title('');
    v.draw(() => {
      if (!d || !d.card) {
        v.title('自我介紹卡'); v.right(); v.foot();
        return !d ? (error ? broken(error, load) : waiting()) : empty({ icon: 'id-card', title: '看不到這張名片', text: o.code ? '代碼可能換過了，請對方再傳一次' : o.user ? '對方還沒有開放的名片' : '對方可能收回了，或只給部分的人看' });
      }
      const k = c(), others = d.others || [];
      v.title(purposeOf(k.purpose).name);
      v.right(!d.mine && iconBtn('bookmark', d.kept ? '從名片夾拿掉' : '收進名片夾', save, { on: !!d.kept, fill: !!d.kept, key: 'keep' }), iconBtn('more', '更多', more));
      v.foot(d.mine ? [btn('編輯', edit, { icon: 'edit' }), btn('分享', share, { kind: 'main', icon: 'share' })] : [d.share && iconBtn('share', '分享名片', share, { class: 'fit' }), main()]);
      return h('div.pc-see', { key: 'see' }, h('div.pc-see-c', { key: 'c' }, desk, k.code && h('button.pc-flip', { key: 'flip', onclick: flip }, icon(turn.side === 'back' ? 'id-card' : 'qr', 16), turn.side === 'back' ? '翻回正面' : '翻到背面')),
        h('div.pc-see-s', { key: 's' },
          d.mine ? list(row({ key: 'who', title: '誰看得到', value: k.hidden ? '檢查中，暫時收起' : audienceText(k), onclick: edit }), row({ key: 'n', title: '被收藏', value: (k.keeps || 0) + ' 次', chevron: false }), k.code && row({ key: 'code', title: '分享代碼', value: h('span.pc-num', { 'data-no-hans': '' }, spaced(k.code)), chevron: false }))
            : list(row({ key: 'p', person: p(), title: name(nameOf(p())), sub: p().state === 'friend' ? p().handle : p().mutual ? p().mutual + ' 位共同好友' : p().handle, onclick: home }), d.kept && row({ key: 'k', icon: 'bookmark', tone: 't1', title: d.kept.note || '寫一句備註', sub: [d.kept.folder, time.ago(d.kept.at) + '收藏'].filter(Boolean).join('，'), wrap: true, onclick: note })),
          others.length > 0 && h('section.pc-rest', { key: 'rest' }, h('h2', d.mine ? '其他名片' : '還有 ' + others.length + ' 張名片'), h('div.pc-strip', others.map((x) => h('button', { key: x.id, 'aria-label': purposeOf(x.purpose).name + '，' + x.title, onclick: () => openCard(stage, { id: x.id }) }, cardBox(x, { w: 108, h: 150, least: 84, mini: true, class: 'pc-lift' }), h('small', purposeOf(x.purpose).name)))))));
    });
    load(); qrReady().catch(() => {}); v.on(watch(['home', 'list'], load).stop); v.onShow(load);
  });
}
