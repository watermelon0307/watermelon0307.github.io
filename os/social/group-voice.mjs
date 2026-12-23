// 語音頻道：進來就能聊，最多 8 個人，聲音是成員之間直接傳的（連線規則在 os/shared/voice.mjs，跟跑團、電台同一套）。
//   openVoice(stage, { room, keep })     keep＝離開這一頁不掛斷（聊天室裡用，頂端會留一條「語音中」）
//   talking()                            現在正在哪個語音頻道 { room, name, n }；沒有就是 null
//   hangup()
// 一定要成立的事：
// · 沒按「加入」之前不碰麥克風。關掉網頁、換帳號、變成受保護的帳號就立刻斷線。
// · 不錄音、不轉文字、不給 AI 聽。
// · 互相封鎖的人在同一個頻道也不會連在一起（伺服器不給對方的連線資料）。
import { h, icon, btn, iconBtn, avatar, switchRow, waiting, broken, name, nameOf } from './kit.mjs';
import { me, pid, minor, watch, prefs, guard } from './net.mjs';
import { group, last } from './group-kit.mjs';
import { VoiceChannel } from '../shared/voice.mjs';

const L = () => window.WarmthLink, subs = new Set();
let line = null, here = null, box = null, meter = null, timer = 0;
class Line extends VoiceChannel { add(call, other) { super.add(call, other); const p = this.peers.get(other.id); if (p) p.user = other.user; } }
const tell = () => { document.dispatchEvent(new CustomEvent('warmth:talking')); for (const f of subs) f(); };
export const talking = () => (line?.call ? { room: here.room, name: here.name, n: line.peers.size + 1, muted: line.muted } : null);
export const hangup = () => line?.leave();
const SAY = { NotAllowedError: '沒有麥克風權限，請到瀏覽器設定開啟。', NotFoundError: '找不到麥克風。', MIC: '麥克風無法使用，請檢查權限。', VOICE_UNAVAILABLE: '這個瀏覽器不支援語音。', LINK_TABLE_VOICE: '語音斷線了，請重新加入。', NO_PATH: '找不到可用的連線。', LINK_ROUTE: '中繼暫時無法使用，請稍後再試。', LINK_CALL_PROTECTED: '帳號保護已限制即時通話。' };
const explain = (e) => Object.assign(e instanceof Error ? e : new Error('x'), { message: SAY[e?.code] || SAY[e?.name] || (/^LINK_/.test(e?.code || '') && !/^[A-Z_]+$/.test(e.message) ? e.message : '語音沒有連上，請再試一次。') });

/** 看誰正在說話：只量音量，不留聲音 */
function listen() {
  clearInterval(timer); if (!line?.call) { meter?.ctx.close().catch(() => {}); meter = null; return; }
  if (!meter) { try { const ctx = new (window.AudioContext || window.webkitAudioContext)(); meter = { ctx, at: new Map(), loud: new Set() }; ctx.resume?.(); } catch { return; } }
  timer = setInterval(() => {
    if (!line?.call || !meter) { listen(); return; } if (document.hidden) return;
    const now = new Map([[pid(), line.muted ? null : line.stream], ...[...line.peers.values()].map((p) => [p.user, p.audio.srcObject])]), loud = new Set();
    for (const [id, x] of meter.at) if (now.get(id) !== x.s) { x.src.disconnect(); meter.at.delete(id); }
    for (const [id, s] of now) { if (!s?.getAudioTracks?.().length) continue; let x = meter.at.get(id); if (!x) { const src = meter.ctx.createMediaStreamSource(s), an = meter.ctx.createAnalyser(); an.fftSize = 512; src.connect(an); meter.at.set(id, x = { s, src, an, buf: new Uint8Array(512) }); } x.an.getByteTimeDomainData(x.buf); let sum = 0; for (const b of x.buf) sum += (b - 128) ** 2; if (Math.sqrt(sum / 512) > 4) loud.add(id); }
    if ([...loud].sort().join() !== [...meter.loud].sort().join()) { meter.loud = loud; for (const f of subs) f(); }
  }, 160);
}

async function join(room, label, only, onfail) {
  if (line?.call) { if (here.room === room) return; line.leave(); }
  const same = guard(), session = { L: L(), alive: true, enabled: true, user: L().session()?.id, check() { if (!same()) throw Object.assign(new Error('AUTH'), { code: 'AUTH' }); }, async call(_, args) { this.check(); const d = await L().rpc('room_voice', args); this.check(); return d; } };
  box ||= document.body.appendChild(h('div', { hidden: true }));
  here = { room, name: label, onfail };
  const mine = (line = new Line(session, box, (e) => { if (e && line === mine) here.onfail?.(explain(e)); if (line === mine) { if (!mine.call) { off?.(); clearInterval(timer); } listen(); tell(); } }, { kind: 'room', rpc: 'room_voice', room: () => (session.alive ? room : null), fields: (c) => ({ p_room: c.room }) }));
  const off = L().listen?.((topic) => { if ((topic === 'room_voice' || topic === 'table_voice') && mine.call) mine.wake(topic === 'table_voice' ? 40 : 180); });
  const gone = () => { session.alive = false; mine.leave(); }; addEventListener('pagehide', gone, { once: true }); window.top.addEventListener?.('yowen:authenticated', () => { if (!same()) gone(); }, { once: true });
  try { await mine.enter(true, only); } catch (e) { throw explain(e); } finally { listen(); tell(); }
}

export function openVoice(stage, { room, keep } = {}) {
  let G = last(room), error = null;
  return stage.push((v) => {
    v.el.classList.add('gv');
    const load = async () => { try { const g = await group(room); if (!v.alive) return; G = g; error = null; } catch (e) { if (!v.alive) return; error = e; if (['LINK_FORBIDDEN', 'LINK_NOT_FOUND'].includes(e.code)) G = null; } v.redraw(); };
    const c = () => G?.chans.find((x) => x.id === room);
    const start = stage.run(async () => {
      const kept = prefs.peek('voice'); let relay = !!kept?.relay;
      if (!kept) {
        const s = stage.sheet({ title: '加入語音', body: () => [h('p.so-lead', '會使用你的麥克風。成員之間直接連線，對方可能得知你的網路位址；語音不會錄下來。'), h('div.so-list.flat', { style: { marginTop: '14px' } }, switchRow({ key: 'relay' + relay, title: '隱藏網路位址', sub: '僅經由中繼連線', on: relay, onchange: (on) => { relay = on; s.redraw(); } }))], foot: [btn('加入', () => s.close(true), { kind: 'main' })] });
        if ((await s.done) !== true) return; prefs.set('voice', { relay });
      }
      await join(room, c().name, relay, (e) => v.alive && stage.fail(e)); load();
    });
    v.draw(() => {
      if (!G || !c()) { v.foot(); return error ? broken(error, load) : waiting(); }
      const on = line?.call && here.room === room, wait = on && line.call.pending, ids = new Set(c().live || []); if (on) { ids.add(pid()); for (const p of line.peers.values()) ids.add(p.user); } else ids.delete(pid());
      const people = [...ids].map((id) => G.members.find((m) => m.id === id) || (id === pid() ? { ...me(), me: true } : null)).filter(Boolean), peer = (id) => on && [...line.peers.values()].find((p) => p.user === id), hush = G.me.hush, can = c().talk && !minor() && !hush;
      v.title(name(G.name));
      if (on) v.foot(h('div.gv-bar', { key: 'bar' }, h('button', { class: line.muted && 'off', 'aria-pressed': line.muted, disabled: wait, onclick: () => line.mute() }, icon(line.muted ? 'mic-off' : 'mic', 24), h('b', line.muted ? '已靜音' : '麥克風')), h('button.bye', { onclick: () => { line.leave(); load(); } }, icon('phone-off', 24), h('b', '離開'))));
      else v.foot(can ? btn('加入語音', start, { kind: 'main', block: true, icon: 'mic', disabled: ids.size >= 8 }) : h('p.gf-shut', { key: 'no' }, minor() ? '帳號保護已限制即時通話' : hush ? '禁言期間不能加入語音' : '你的身分只能查看'));
      return [h('header.gv-top', { key: 'top' }, icon('volume', 26), h('h2', name(c().name)), h('p', wait ? '連線中…' : ids.size ? ids.size + ' / 8 人' : '還沒有人'), c().topic && h('p.t', { 'data-no-hans': '' }, c().topic)),
        h('div.gv-people', { key: 'people', class: people.length > 4 && 'many' }, people.map((m) => { const p = peer(m.id), mute = m.id === pid() && on && line.muted; return h('div', { key: m.id, class: [on && meter?.loud.has(m.id) && 'loud', p && !p.failed && !['connected'].includes(p.pc.connectionState) && 'wait', p?.failed && 'fail'] }, h('span', avatar(m, people.length > 4 ? 72 : 88), mute && h('i', icon('mic-off', 14))), h('b', m.id === pid() ? '我' : name(nameOf(m))), p?.failed ? h('small', '連不上') : p?.blocked ? h('button.so-tb', { onclick: () => line.resumeAudio() }, '點此收聽') : null); }))];
    });
    const sync = () => v.redraw(); subs.add(sync); v.on(() => subs.delete(sync));
    if (!keep) { v.ask = () => (line?.call && here.room === room ? stage.confirm({ title: '離開語音', text: '離開這一頁會中斷語音。', ok: '離開' }) : true); v.on(() => { if (here?.room === room) hangup(); }); }
    v.on(watch(['room', 'room_voice'], load, { first: true }).stop);
  }, { room });
}
