// 小程式的主人：開抽屜、載入小程式、給它資料與房間、把東西分享回聊天。
// 兩個地方用它：聊天室裡疊一層（os/link.js 的「小程式」），和獨立頁 os/Mini.html#room=…&app=…&item=…
//
//   const host = new MiniHost({ stage, room: roomId, info, chat });   // info：聊天室資料（已經有就給，省一次讀取）
//   host.drawer();                 // 小程式抽屜
//   host.open('calendar', itemId); // 直接開某一個
//
// 小程式拿到的 app：
//   app.room   { id, direct, people, others, person(pid), nameOf(pid), title, lead }
//   app.store  MiniStore（os/mini/store.mjs），已經開好、會同步
//   app.stage / app.push(view) / app.toast / app.run
//   app.me     我的 id    app.lead 我是不是管理者（兩個人的聊天，兩個人都是）
//   app.share(item, title)  發一張卡片到聊天    app.more(items) 右上角的「⋯」
//   app.config / app.setConfig(patch)  這個聊天室對這個小程式的設定（管理者才能改）
//   app.on(off) 關掉小程式時要停的東西
//   app.host.chat  從聊天室開的才有（獨立頁沒有）：say(一段話) 放進輸入框給使用者自己送 · paused() 還有人沒同意 AI 讀 · invite() 邀請 AI
import { h, icon, btn, iconBtn, row, list, section, empty, waiting, broken, avatars, time, name } from '../social/kit.mjs';
import { rpc, uid, pid, uuid, cache } from '../social/net.mjs';
import { vault } from '../social/media.mjs';
import { APPS, GROUPS, kindName } from './apps.mjs';
import { MiniStore } from './store.mjs';

export class MiniRoom {
  constructor(id, info) { this.id = id; if (info) this.set(info); }
  set(info) {
    this.info = info; this.direct = info.kind === 'direct'; this.people = (info.members || []).filter((m) => !m.blocked); this.map = new Map((info.members || []).map((m) => [m.id, m]));
    if (this.direct && info.peer?.id && !this.map.has(info.peer.id)) this.map.set(info.peer.id, info.peer);   // 解除好友之後對方不在成員裡，名字還是要認得
    this.me = this.people.find((m) => m.me); this.others = this.people.filter((m) => !m.me);
    this.title = this.direct ? this.nameOf(info.peer?.id || this.others[0]?.id) : info.name || '群聊';
    this.lead = this.direct || !!info.me?.owner; return this;
  }
  /** 離線時用這台裝置上次記得的成員名單，內容才打得開（跟 store 一樣放在 IndexedDB，鍵裡有帳號） */
  async load() {
    const k = 'room:' + uid() + ':' + this.id, old = await vault.get('kv', k); window.WarmthLink?.knew?.(old);   // 手上有的頭像不用再傳
    try { const r = await rpc('room', { p_room: this.id }); vault.set('kv', k, r); return this.set(r); } catch (e) { if (e?.code !== 'NET' || !old) throw e; return this.set(old); }
  }
  /** 一定拿得到東西：人已經離開就給「已離開的成員」 */
  person(pid) { const m = this.map?.get(pid); return m ? { ...m, name: this.nameOf(pid) } : { id: pid || 'gone', nickname: '已離開的成員', gone: true }; }
  /** 我叫他什麼。自己＝「我」要自己寫，這裡回自己的名字 */
  nameOf(pid) { const m = this.map?.get(pid); return !m ? '已離開的成員' : m.me ? m.nick || m.nickname : m.remark || m.nick || m.nickname; }
}

class MiniApp {
  constructor(host, key, mod, store, config) { Object.assign(this, { host, key, mod, store, config: config || {}, meta: APPS[key], stage: host.stage, room: host.room, offs: [] }); this.views = 0; }
  get me() { return pid(); }
  get lead() { return this.store.lead || this.room.lead; }
  on(off) { this.offs.push(off); return this; }
  push(make, params, o) { this.views++; const v = this.stage.push((x, p) => { x.mend = (fn, e) => this.heal(fn, e); make(x, p); }, params, o); v.on(() => { if (--this.views <= 0) this.close(); }); return v; }
  /** 畫面跟著資料走：v.draw() 加上「資料變了就重畫」 */
  page(make, params) { return this.push((v, p) => { make(v, p); v.on(this.store.on(() => v.redraw?.())); }, params); }
  toast(...a) { this.stage.toast(...a); } run(fn) { return this.stage.run(fn); }
  async share(item, title) {
    await rpc('mini_share', { p_room: this.host.at, p_app: this.key, p_item: item?.id || null, p_title: title || item?.title || this.meta.name, p_client: uuid() });
    this.host.chat?.sent?.(); this.toast('已經發到聊天裡');
  }
  /** 右上角的「⋯」。o.share＝() => 這一頁的東西：「發到聊天」就發它，並且不放「收起這個小程式」（那是首頁的事）；o.share＝null 兩個都不放（首頁加 o.home，「收起」照放）。一項都沒有就不放這顆鍵 */
  more(items = [], o = {}) {
    const inner = 'share' in o && !o.home, all = () => [...(typeof items === 'function' ? items() : items), o.share !== null && { icon: 'send', label: '發到聊天', run: () => this.share(o.share?.() || null).catch((x) => this.stage.fail(x)) },
      this.store.broken().length > 0 && { icon: 'alert', label: '打不開的內容', sub: this.store.broken().length + ' 筆', run: () => this.broken() },
      !inner && this.room.lead && { icon: 'x', label: '收起這個小程式', sub: '內容會留著，重新打開就看得到', run: async () => { if (await this.stage.confirm({ title: '收起「' + this.meta.name + '」？', text: '只是從抽屜拿掉，裡面的內容都還在。', ok: '收起' })) { try { await rpc('mini_apps', { p_room: this.room.id, p_action: 'remove', p_app: this.key }); this.leave(); } catch (x) { this.stage.fail(x); } } } }].filter(Boolean);
    if (typeof items !== 'function' && !all().length) return null;
    return iconBtn('more', '更多', (e) => { const l = all(); if (l.length) this.stage.menu(e.currentTarget, l); else this.toast('這一頁沒有其他選項'); });
  }
  async setConfig(patch) { const r = await rpc('mini_apps', { p_room: this.room.id, p_action: 'config', p_app: this.key, p_data: patch }); this.config = r.apps.find((a) => a.app === this.key)?.config || {}; return this.config; }
  open(key, item) { return this.host.open(key, item); }
  /** 跳回聊天裡的某一則（chan：那一則在哪個頻道）。獨立頁就打開聊天室 */
  jump(msg, chan) { const room = chan || this.host.at; if (this.host.chat?.jump) this.host.chat.jump(+msg, room); else window.WOS?.go?.('Link.html#room=' + room + '&msg=' + msg); }
  /** 離開這個小程式：回到抽屜，或回到聊天 */
  leave() { const s = this.stage; while (this.views > 1) s.pop(); s.pop(); }
  /** 有一筆怪資料讓畫面畫不出來：先把那幾筆收起來，其他照常（store.heal） */
  heal(fn, e) {
    const r = this.store.heal(fn); if (!r) return undefined;
    if (r.n) { console.warn('[mini] 收起打不開的內容', this.key, r.n, e); setTimeout(() => this.toast(r.n + ' 筆內容打不開，已收起', { action: { label: '查看', run: () => this.broken() } })); }
    return r.out;
  }
  broken() {
    this.stage.sheet({ title: '打不開的內容', body: (l) => { const all = this.store.broken(); return all.length ? list(all.map((x) => row({ key: x.id, title: name(typeof x.title === 'string' && x.title.slice(0, 60) || kindName(x.app, x.kind)), sub: [name(this.room.person(x.author).name), ' · ' + time.ago(x.changed)],
      end: btn('刪除', this.run(async () => { await this.store.drop(x.id); l.redraw(); }), { small: true, kind: 'ghost' }) }))) : empty({ title: '都處理好了', small: true }); } });
  }
  close() { this.offs.splice(0).forEach((f) => { try { f(); } catch (e) { console.warn('[mini]', e); } }); this.store.close(); if (this.host.live === this) this.host.live = null; }
}

export class MiniHost {
  constructor({ stage, room, info, chat }) { this.stage = stage; this.at = room; this.room = new MiniRoom(room, info); this.chat = chat || null; }
  async ready() { if (!this.room.info) await this.room.load(); return this.room; }

  /** 抽屜：這個聊天室在用的放上面，其他照分類列出來 */
  drawer() {
    const mem = cache('mini.' + this.at); let data = mem.get(), error = null;
    this.stage.push((v) => {
      v.title('小程式', { sub: this.room.title });
      const read = async () => { try { data = mem.set(await rpc('mini_apps', { p_room: this.room.id })); error = null; } catch (e) { error = e; } v.redraw?.(); };
      const fits = ([, a]) => !a.only || (a.only === 'direct') === this.room.direct;
      v.draw(() => {
        if (!data) return error ? broken(error, read) : waiting();
        const on = data.apps.filter((a) => APPS[a.app]), used = new Set(on.map((a) => a.app));
        return [
          on.length ? section('正在用', list(on.map((a) => row({ key: a.app, icon: APPS[a.app].icon, tone: APPS[a.app].tone, title: APPS[a.app].name, sub: a.last ? '最近更新 ' + time.ago(a.last) : APPS[a.app].sub, value: a.n ? String(a.n) : '', onclick: () => this.open(a.app) })))) : null,
          GROUPS.map(([g, label]) => {
            const all = Object.entries(APPS).filter(fits), also = (own) => ([k, a]) => (a.also || []).filter((t) => (own ? !t[4] && a.group === g : t[4] === g)).map((t) => [k, ...t]), near = also(true);
            const rest = [...all.flatMap((x) => [x[1].group === g && !used.has(x[0]) && [x[0], x[1].name, x[1].icon, x[1].tone, null], ...near(x)]), ...all.flatMap(also(false))].filter(Boolean);
            return rest.length ? section(label, h('div.mi-tiles', rest.map(([k, name, glyph, tone, item]) => h('button.mi-tile', { key: k + (item || ''), onclick: () => this.open(k, item), 'aria-label': item ? name : name + '，' + APPS[k].sub }, h('span.so-tile', { class: tone }, icon(glyph)), h('b', name))))) : null; }),
          h('p.so-note', { style: { margin: '24px 24px 0' } }, this.room.direct ? '這裡的內容只有你們兩個人看得到。' : '這裡的內容只有群組成員看得到。')
        ];
      });
      this.ready().then(() => { v.title('小程式', { sub: this.room.title }); return read(); }, (e) => { error = e; v.redraw(); });
      v.onShow(read);
    });
  }

  /** 開一個小程式。item：直接看某一個東西 */
  async open(key, item = null) {
    const meta = APPS[key];
    if (!meta) { this.stage.push((v) => { v.title('小程式', { sub: this.room.title }); v.draw(() => empty({ icon: 'package', title: '這個版本還沒有', text: '更新餘溫之後就能打開。', action: { label: '看其他小程式', onclick: () => { v.close(); this.drawer(); } } })); }); return null; }
    const gate = this.stage.push((v) => { v.title(meta.name); v.draw(() => waiting()); });
    try {
      await this.ready(); const store = new MiniStore(this.room.id, key), mem = cache('mini.' + this.at);
      // 設定跟內容一起拿；拿不到設定（離線）就用這台裝置上次的，不擋住內容
      const apps = rpc('mini_apps', { p_room: this.room.id }).then((r) => mem.set(r), () => mem.get());
      const [m, , conf] = await Promise.all([meta.load(), meta.local ? null : store.open(), apps]); if (!gate.alive) { store.close(); return null; }
      const app = new MiniApp(this, key, m.default, store, conf?.apps.find((a) => a.app === key)?.config); this.live = app;
      const n = this.stage.views.length; await m.default.open(app, item);
      if (this.stage.views.length > n) { const i = this.stage.views.indexOf(gate); if (i >= 0) { this.stage.views.splice(i, 1); gate.dead = true; setTimeout(() => gate.el.remove(), 320); } }
      return app;
    } catch (e) { if (gate.alive) gate.draw(() => broken(e, () => { gate.close(); this.open(key, item); })); console.warn('[mini]', key, e); return null; }
  }
  destroy() { this.live?.close(); }
}
export { APPS, kindName };
