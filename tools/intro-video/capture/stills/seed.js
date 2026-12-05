/* 种示范资料 → 黄金 profile（boot.js 的 GOLDEN）。全部是虚构内容、简体中文，没有任何真实个资。
 *
 *   node seed.js            # 重新种一份（会先清掉旧的黄金 profile）
 *
 * 讯息都是走页内后端的真实路由写进去的：
 *   POST /api/conversations/:id/messages 送出「我」的话 → 后端照常呼叫模型 → 被 boot.js 的假模型拦下，回脚本里 TA 的话 → 后端写入 TA 的回覆。
 * 角色：宋知远走官方角色库（POST /api/officials/official_songzhiyuan/add，带 Live2D 与头像），
 *       其余五位取自 os/roster-women.js／roster-men.js（WarmthRoster.toDraft → POST /api/characters），头像用 roster 的代表色渐层字标。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { boot, sleep, GOLDEN, MOCK_HOST, SITE } = require('./boot');
const D = require('./seed-data');

function roster() {
  const w = {}; w.window = w; vm.createContext(w);
  for (const f of ['os/roster.js', 'os/roster-women.js', 'os/roster-men.js']) vm.runInContext(fs.readFileSync(path.join(SITE, f), 'utf8'), w);
  return w.WarmthRoster;
}

// roster 草稿 → POST /api/characters 的资料（create.js toPayload 的精简版）
function payload(R, id, rel) {
  const e = R.get(id), d = R.toDraft(e), dm = d.dims || {};
  const clamp = (v) => Math.max(0, Math.min(100, Math.round(v)));
  const persona = [d.intro, d.tags.length ? '性格：' + d.tags.join('、') + '。' : '', d.contrast ? '反差：' + d.contrast + '。' : ''].filter(Boolean).join('\n');
  const appearance = [d.appearance, d.outfit && '穿搭：' + d.outfit, d.aura && '氣質：' + d.aura, d.habit && '小動作：' + d.habit].filter(Boolean).join('；');
  const tl = (d.timeline || []).filter((x) => x.t).map((x) => x.p + '：' + x.t).join('\n');
  const data = {
    relation: rel || '朋友', gender: d.gender, age: String(d.age), occupation: d.occupation,
    appearance, persona, background: [d.background, tl && '人生時間軸：\n' + tl].filter(Boolean).join('\n'),
    personality: { rational: clamp(dm.rat ?? 50), humor: clamp(dm.hum ?? 50), candor: clamp(dm.emo ?? 50), clingy: clamp((dm.soc ?? 50) * 0.75), empathy: clamp(55 + ((dm.stab ?? 50) - 50) * 0.3) },
    speech: { catchphrases: d.catchphrases.slice(0, 3), emojis: [], length: 'short', callUser: d.callUser || '', notes: [d.style, d.tone && '語氣' + d.tone].filter(Boolean).join('，') },
    voice: { provider: 'browser', rate: d.rate || 1, pitch: d.pitch || 1, language: 'zh-CN' },
    opening: '', proactiveOff: true, proactiveDailyCap: 0, activeness: 0,
    growth: { enabled: false }, alive: D.alive,
    neverDo: d.neverDo || [], birthday: d.birthday || undefined, district: d.city || undefined,
    tags: { core: d.tags.slice(0, 3), contrast: (d.contrast || '').slice(0, 40) },
    likes: (d.interests || []).slice(0, 12), dislikes: (d.dislikes || []).slice(0, 12), landmines: (d.landmines || []).slice(0, 6),
    routine: d.routine, circle: (d.circle || []).map((c) => ({ name: c.name, role: c.role, personaLine: c.line })),
    homeStyle: d.homeStyle || undefined, tagline: (d.social && d.social.sig) || undefined,
  };
  Object.keys(data).forEach((k) => data[k] === undefined && delete data[k]);
  return { e, body: { name: e.n, kind: 'custom', avatar: null, data } };
}

async function main() {
  fs.rmSync(GOLDEN, { recursive: true, force: true });
  const cap = await boot({ profile: GOLDEN, dpr: 1, verbose: !!process.env.VERBOSE });
  cap.mock.log = !!process.env.MOCKLOG;
  cap.mock.fallback = D.fallback; cap.mock.full = !!process.env.CALLS;
  await cap.start();
  const { page, api, mock } = cap;
  const hans = (o) => page.evaluate((o) => { const c = window.YWHans && window.YWHans.conv; const w = (v) => typeof v === 'string' ? (c ? c(v) : v) : Array.isArray(v) ? v.map(w) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, w(x)])) : v; return w(o); }, o);
  const R = roster();

  await cap.calm(true);
  await cap.setNow(D.epoch);   // 认识的那一天：角色从这天开始存在

  // ---- 使用者、模型 ----
  await api('/api/user', D.user, 'PUT');
  await api('/api/providers', { kind: 'openai', name: '余温示范模型', baseUrl: 'https://' + MOCK_HOST + '/v1', apiKey: 'capture-mock', model: 'warmth-demo', makeDefault: true });

  // ---- 角色 ----
  const b0 = await api('/api/bootstrap');
  for (const c of b0.characters) await api('/api/characters/' + c.id, undefined, 'DELETE');
  const ids = {}, convs = {};
  {
    const r = await api('/api/officials/official_songzhiyuan/add', {});
    ids.song = r.character.id; convs.song = r.conversationId;
    const ch = await api('/api/characters/' + ids.song);
    const cur = ch.character || ch;
    await api('/api/characters/' + ids.song, { name: '宋知远', data: { ...(await hans({ ...cur.data, opening: '', alive: D.alive, proactiveOff: true, proactiveDailyCap: 0, activeness: 0 })), relation: D.songRelation } }, 'PUT').catch((e) => console.log('rename song failed', String(e).slice(0, 200)));
  }
  for (const [key, rid, rel] of D.cast) {
    const { e, body } = payload(R, rid, rel);
    // 头像：roster 的代表色渐层字标（SVG → PNG → POST /api/upload）
    const svg = R.avatar(e, 256).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ').replace('Noto Serif TC,serif', "'Noto Serif SC','Noto Serif TC','Songti SC',serif").replace(/style="[^"]*"/, '');
    const url = await page.evaluate(async (svg) => {
      const img = new Image(); img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
      await img.decode();
      const c = document.createElement('canvas'); c.width = c.height = 384; c.getContext('2d').drawImage(img, 0, 0, 384, 384);
      return c.toDataURL('image/webp', 0.92);   // 内嵌图片：每一页都显示得出来（/uploads 的头像有些页不放）
    }, await hans(svg));
    const hb = await hans(body);
    hb.avatar = url || null;
    const r = await api('/api/characters', hb);
    ids[key] = r.character.id; convs[key] = r.conversationId;
    console.log('角色', hb.name, ids[key], (r.character.avatar || '').slice(0, 30), (r.character.avatar || '').length);
  }

  console.log('关系', JSON.stringify(await api('/api/characters/' + ids.song + '/relationship')).slice(0, 160));

  await api('/api/characters/' + ids.song, { pinned: true }, 'PUT').catch(() => {});   // 置顶：各页预设的「TA」就是他
  for (const key of Object.keys(convs)) await api('/api/conversations/' + convs[key] + '/clear', {}).catch(() => {});   // 清掉开场白

  // ---- 认识之后的事：记忆、来往的信（照时间顺序）----
  const steps = [...D.memories.map((m) => ({ t: m.at, m })), ...D.letters.map((l) => ({ t: l.at, l }))].sort((x, y) => new Date(x.t) - new Date(y.t));
  for (const st of steps) {
    await cap.setNow(st.t);
    if (st.m) await api('/api/characters/' + ids[st.m.who] + '/memories', { content: st.m.content, importance: st.m.importance }).catch((e) => console.log('记忆失败', String(e).slice(0, 160)));
    if (st.l) {
      const L = st.l, cid = ids[L.who];
      await api('/api/characters/' + cid + '/letters', { title: L.title, body: L.body });
      await cap.setNow(L.replyAt);
      for (let i = 0; i < 40; i++) {   // 打开信箱 → 后端发现有信没回 → 请模型写回信
        const g = await api('/api/characters/' + cid + '/letters');
        if (g.letters.some((x) => x.from !== 'user' && L.reply.startsWith(x.title))) break;
        await sleep(400);
      }
      const g = await api('/api/characters/' + cid + '/letters');
      console.log('信', L.title, '→', g.letters.filter((x) => x.from !== 'user').map((x) => x.title).join(' / '));
    }
  }

  // ---- 今天的聊天：照脚本一来一往 ----
  for (const [key, turns] of Object.entries(D.chats)) {
    for (const t of turns) {
      await cap.setNow(t.at);
      mock.queue.length = 0; mock.push(t.ta);
      const want = t.ta.split('\n').length;
      const before = (await api('/api/conversations/' + convs[key] + '/messages?limit=100')).length;
      await api('/api/conversations/' + convs[key] + '/messages', { text: t.me });
      for (let i = 0; i < 80; i++) { await sleep(250); const n = (await api('/api/conversations/' + convs[key] + '/messages?limit=100')).length; if (n >= before + 1 + want) break; }
      await sleep(400);
    }
    const ms = await api('/api/conversations/' + convs[key] + '/messages?limit=100');
    console.log('聊天', key, ms.length, '则；最后：', ms.length ? ms[ms.length - 1].content : '');
  }

  // ---- 朋友圈（我发的）----
  for (const p of D.posts) { await cap.setNow(p.at); await api('/api/posts', { content: p.content, mood: p.mood, images: [] }).catch((e) => console.log('朋友圈失败', String(e).slice(0, 160))); }

  await cap.setNow(require('./boot').NOW);
  for (const key of D.read) await api('/api/conversations/' + convs[key] + '/read', {}).catch(() => {});

  // ---- 收藏：跟聊天里长按 →「收藏」做的事一样（聊天页自己的 WarmthFavorites.add ＋ POST /api/messages/:id/keep）----
  {
    const f = await cap.open('Main');
    const names = Object.fromEntries((await api('/api/bootstrap')).characters.map((c) => [c.id, c.name]));
    for (const fav of D.favorites) {
      const ms = await api('/api/conversations/' + convs[fav.who] + '/messages?limit=100');
      const m = ms.find((x) => x.content === fav.text);
      if (!m) { console.log('收藏：找不到这句', fav.text); continue; }
      const ok = await f.evaluate(({ m, fav, cid, name }) => { const F = window.WarmthFavorites; if (!F) return 'no store'; const it = F.add({ text: m.content, from: 'char', charId: cid, charName: name, at: m.createdAt, note: fav.note || '' }); return it ? 'ok' : 'dup'; }, { m, fav, cid: ids[fav.who], name: names[ids[fav.who]] });
      await api('/api/messages/' + m.id + '/keep', {}).catch(() => {});
      console.log('收藏', ok, fav.text.slice(0, 16));
      await sleep(1100);   // savedAt 各差一点，顺序才稳定
    }
    await cap.home();
  }

  fs.writeFileSync(path.join(GOLDEN, 'cap-seed.json'), JSON.stringify({ ids, convs, at: new Date().toISOString() }, null, 1));
  console.log('LLM 呼叫', mock.calls.length, '次');
  if (process.env.CALLS) fs.writeFileSync(process.env.CALLS, JSON.stringify(mock.calls, null, 1));
  await sleep(2500);   // 让页内后端把资料库存回 IndexedDB
  await cap.close();
  console.log('黄金 profile：', GOLDEN);
}
main().catch((e) => { console.error(e); process.exit(1); });
