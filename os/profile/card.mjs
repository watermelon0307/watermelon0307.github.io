// 看一張自我介紹卡：整張卡攤開，標籤、作品、語錄、角色點了就在原地打開。
//
//   openCard(stage, { id | code | user | msg, as })
//     id 名片編號、code 分享碼、user 這個人的主要名片、msg 聊天裡那則訊息的編號（連同 id 一起給）
//     as：看自己的名片在別人眼中的樣子，friend 或 other
//   saveImage(stage, card)、cardQR(stage, card)、cardMenu(…)：我的名片那一頁也用
// 看不看得到、看得到哪幾欄，全部由伺服器決定；看不到一律回「找不到」，不說原因。
import { h, icon, btn, iconBtn, row, list, segmented, empty, waiting, broken, copy, qr, name, nameOf, css, section } from '../social/kit.mjs';
import { rpc, cache, watch, pid, uid, minor } from '../social/net.mjs';
import { shareCard } from '../social/share.mjs';
import { save } from '../social/media.mjs';
import { go } from '../social/go.mjs';
import { qrReady } from '../social/add.mjs';
import { renderCard, hold } from './render.mjs';
import { SEE, nameOn, purposeName, linkAsk } from './fields.mjs';
import { offer, answer, decline, takeBack, thumbs, withOwner } from './swap.mjs';
await css(import.meta.url, './cards.css');

export const cardLink = (code) => new URL('index.html?card=' + encodeURIComponent(code), new URL('..', new URL('.', document.baseURI))).href;

/** 存成圖片。自己的名片一律先跟伺服器拿「別人看到的樣子」：只給好友看的欄位不會跑到圖上 */
export async function saveImage(stage, card) {
  const kind = await stage.choose({ title: '存成圖片', text: card.mine ? '僅包含不限好友的欄位' : '', items: [{ id: 'cover', title: '封面', icon: 'image' }, card.look?.layout && { id: 'clear', title: '封面，透明背景', icon: 'sticker' }, { id: 'all', title: '整張名片', icon: 'scroll' }] }); if (!kind) return;
  stage.toast('正在製作圖片'); const box = h('div.cv-shoot', { 'aria-hidden': 'true' }); stage.root.append(box);
  try {
    let c = card; if (card.mine) { c = await rpc('card', { p_id: card.id, p_as: 'other' }); if (c.gone) c = card; }
    if (kind === 'clear') c = { ...c, look: { ...c.look, back: { k: 'none' } } };
    const el = renderCard(c, { size: 'full', live: false, day: true }); box.append(el); await el.ready();
    const { snap } = await import('../social/snap.mjs'), blob = await snap(kind === 'all' ? el : el.querySelector('.pc-cover'), { scale: 3, bg: kind === 'clear' || (kind === 'cover' && c.look?.layout && c.look.back?.k === 'none') ? undefined : getComputedStyle(el).backgroundColor });
    await save(blob, nameOn(c) + ' 名片.png', 'image/png');
  } catch (e) { stage.fail(e); } finally { box.remove(); }
}
/** 二維碼與連結：只有公開或「有連結的人」的名片，別人掃了才打得開 */
export async function cardQR(stage, card, changed) {
  if (!['public', 'link'].includes(card.see)) {
    if (minor()) { stage.toast('受保護的帳號，名片僅限好友查看'); return; }
    if (!(await stage.confirm(linkAsk(card)))) return;
    try { card = await rpc('card_save', { p_id: card.id, p_card: { see: 'link' } }); changed?.(card); } catch (e) { stage.fail(e); return; }
  }
  try { await qrReady(); } catch (e) { stage.fail(e); return; }
  const s = stage.sheet({ title: '名片二維碼', body: () => h('div.cv-qr', qr(cardLink(card.code), { label: '名片二維碼', level: 'M' }), h('p', name(card.code)), h('small', card.alias ? '持連結可看' : SEE[card.see].s)), foot: [btn('重設連結', stage.run(async () => {
    if (!(await stage.confirm({ title: '重設連結', text: '舊的連結與二維碼將失效，用舊連結收藏的人也會看不到。', ok: '重設', danger: true }))) return;
    card = { ...card, ...(await rpc('card_code', { p_id: card.id })) }; changed?.(card); s.redraw(); stage.toast('已換成新的連結');
  }), { class: 'fit' }), btn('複製連結', async () => stage.toast((await copy(cardLink(card.code))) ? '已複製連結' : '無法複製，請改用二維碼'), { kind: 'main', icon: 'link' })] });
}
export async function dropCard(stage, card) {
  if (!(await stage.confirm({ title: '刪除「' + (card.title || purposeName(card)) + '」', text: '名片與所有版本將永久刪除，他人收藏的這張也會失效。無法復原。', ok: '刪除', danger: true }))) return false;
  try { const r = await rpc('card_drop', { p_id: card.id }); cache('cards', 1500000).set(r); stage.toast('已刪除名片'); return true; } catch (e) { stage.fail(e); return false; }
}
export const report = (stage, card) => go(stage, 'report', { user: card.owner?.id, kind: 'profile', ref: card.id, name: nameOn(card), send: ({ reason, note }) => rpc('card_report', { p_id: card.id, p_reason: reason, p_note: note || '' }) });

/** 沒連上的時候，用這台裝置上次看到的樣子 */
const last = (o) => { for (const box of ['cards', 'cardseen']) { const c = (cache(box, 1500000).get()?.cards || []).find((x) => (o.id && x.id === o.id) || (o.user && x.owner?.id === o.user && (x.main || box === 'cardseen'))); if (c) return c; } return null; };
const seen = (c) => { const box = cache('cardseen', 1500000), l = (box.get()?.cards || []).filter((x) => x.id !== c.id); box.set({ cards: [c, ...l].slice(0, 12) }); };

export function openCard(stage, o = {}) {
  let c = null, error = null, gone = false, stale = false, as = o.as || '', others = [], el = null, meta = null; const th = thumbs(104);
  return stage.push((v) => {
    v.title('自我介紹卡'); v.el.classList.add('cv-page');
    const args = () => ({ p_id: o.id || c?.id || null, p_code: o.code || null, p_user: o.id || o.code ? null : o.user || null, p_msg: o.msg || null, p_as: as || null });
    const load = async () => {
      try {
        const r = await rpc('card', args()); if (!v.alive) return; error = null; stale = false; gone = !!r.gone;
        if (!gone) { c = r; if (!r.mine) seen(r); if (el) el.update(c); }
        if (!gone && !r.mine && r.owner && !others.length) rpc('card_list', { p_user: r.owner.id }).then((x) => { if (v.alive) { others = x.cards.filter((y) => y.id !== c.id); v.redraw(); } }, () => {});
      } catch (e) { if (!v.alive) return; const old = e.code === 'NET' && !c && uid() ? last(o) : null; if (old) { c = old; stale = true; } else if (!c) error = e; else stage.fail(e); }
      v.redraw();
    };
    const mine = () => !!c?.mine, who = () => c?.owner && { id: c.owner.id, name: nameOf(c.owner) };
    const contact = () => go(stage, 'person', { id: c.owner.id, person: c.owner.state && c.owner.state !== 'friend' ? c.owner : undefined });   // 不是好友：伺服器跟著卡片給的那份聯絡資料才加得了，只給編號會被當成沒有開放
    const keep = stage.run(async () => {
      if (c.kept && !(await stage.confirm({ title: '移出名片夾', text: '備註與標籤會一起刪除，無法復原。', ok: '移出', danger: true }))) return;
      const r = await rpc('card_keep', { p_id: c.id, p_on: !c.kept, p_code: o.code || null, p_msg: o.msg || null }); c.kept = r.kept ? { id: r.id } : null; stage.toast(r.kept ? '已收進名片夾' : '已移出名片夾'); v.redraw();
    });
    const menu = (e) => stage.menu(e.currentTarget, mine() ? [
      { icon: 'image', label: '存成圖片', run: () => saveImage(stage, c) }, { icon: 'qr', label: '二維碼與連結', run: () => cardQR(stage, c, (n) => { c = { ...c, ...n }; v.redraw(); }) },
      { icon: 'eye', label: '他人看到的樣子', run: () => openCard(stage, { id: c.id, as: 'friend' }) }, { icon: 'history', label: '版本紀錄', run: () => go(stage, 'cardpast', { id: c.id }) },
      '-', { icon: 'trash', label: '刪除', bad: true, run: async () => { if (await dropCard(stage, c)) v.close(); } }
    ] : [
      { icon: 'image', label: '存成圖片', run: () => saveImage(stage, c) }, c.open && { icon: 'send', label: '轉傳給朋友', run: () => shareCard(stage, { t: 'profile', id: c.id }, '', { title: '轉傳給' }) },
      c.owner && { icon: 'user', label: '聯絡名片', run: () => contact() },
      c.swap?.dir === 'done' && { icon: 'undo', label: '收回交換', run: async () => { if (await takeBack(stage, c.swap, true)) load(); } },
      '-', { icon: 'flag', label: '檢舉', bad: true, run: () => report(stage, c) }
    ]);
    const foot = () => {
      if (as || stale) return null;
      if (mine()) return [btn('傳給朋友', () => (c.see === 'private' ? stage.toast('這張名片僅自己可見') : shareCard(stage, { t: 'profile', id: c.id }, '', { title: '傳給' })), { icon: 'send' }), btn('編輯', () => go(stage, 'cardedit', { id: c.id }), { kind: 'main', icon: 'pencil' })];
      const star = btn(c.kept ? '已收藏' : '收藏', keep, { icon: c.kept ? 'check' : 'bookmark', key: 'keep' }), s = c.swap;
      if (s?.dir === 'in') return [btn('略過', stage.run(async () => { await decline(stage, s); load(); }), { class: 'fit' }), btn('回一張給對方', async () => { if (await answer(stage, s)) load(); }, { kind: 'main', icon: 'repeat' })];
      if (s?.dir === 'done') return [star];
      if (s?.dir === 'out') return [star, btn('等待回覆', async () => { if (await takeBack(stage, s)) load(); }, { icon: 'hourglass' })];
      if (!c.owner) return [btn(c.kept ? '已收藏' : '收藏', keep, { kind: c.kept ? '' : 'main', icon: c.kept ? 'check' : 'bookmark' })];
      return [star, c.owner.state === 'friend' ? btn('交換名片', async () => { if (await offer(stage, who())) load(); }, { kind: 'main', icon: 'repeat' }) : btn('加好友', () => contact(), { kind: 'main', icon: 'user-plus' })];
    };
    v.draw(() => {
      if (error) return broken(error, load);
      if (gone) { v.right(); v.foot(); return empty({ icon: 'id-card', title: '看不到這張名片', text: '可能已收回，或未對你開放。', action: { label: '返回', kind: 'ghost', onclick: () => stage.back() } }); }
      if (!c) return waiting();
      if (!el) el = renderCard(c, { size: 'full' });
      v.right(!as && !stale && iconBtn('more', '更多', menu)); v.foot(foot());
      return [
        as && h('div.cv-as', { key: 'as' }, c.alias ? h('p.so-note', '不會顯示你的帳號') : segmented([['friend', '好友看到的'], ['other', '其他人看到的']], as, (x) => { as = x; load(); }, { name: 'card-as', label: '誰看到的' })),
        stale && h('p.cv-tip', { key: 'off' }, icon('cloud-off', 15), '離線中，顯示上次的內容'),
        mine() && c.hidden && h('p.cv-tip.bad', { key: 'hid' }, icon('alert', 15), '這張名片遭檢舉，審核前僅自己可見'),
        !mine() && c.kept?.changed && h('button.cv-tip', { key: 'chg', onclick: () => go(stage, 'keptone', { id: c.kept.id }) }, icon('refresh', 15), '對方更新過，選擇保留的版本', icon('chevron-right', 15)),
        c.swap?.dir === 'in' && c.swap.note && h('blockquote.cv-say', { key: 'say' }, h('p', c.swap.note)),
        hold(el, 'div.cv-full', { key: 'card' }),
        others.length > 0 && section('其他名片', { key: 'oth' }, h('div.cv-more', others.map((x) => h('button', { key: x.id, onclick: () => openCard(stage, { id: x.id }) }, th(withOwner(x, c.owner)), h('small.so-clip', x.title || purposeName(x))))))
      ];
    });
    v.onShow(load); v.on(watch(['cards'], load, { live: 180000, poll: 60000 })); load(); meta = { get card() { return c; } }; v.meta = meta;
  });
}
