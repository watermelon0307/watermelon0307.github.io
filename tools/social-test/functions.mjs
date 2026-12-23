// 本機的 Edge Function：真的 supabase/functions/llm，接本機資料庫；只有「模型」是假的（不連網、沒有金鑰）。
// 測試可以改假模型的行為：POST /functions/v1/llm/__model { mode: 'ok' | 'bad' | 'down', wait: 毫秒 }；GET 看它收到過什麼。
import { makeHandler } from '../../supabase/functions/llm/index.ts';
import { account } from './account-fn.mjs';
const S = (globalThis.__fakeModel ||= { mode: 'ok', wait: 0, seen: [] });
const J = JSON.stringify, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const J200 = (v, s = 200) => new Response(J(v), { status: s, headers: { 'content-type': 'application/json' } });

// 照提示詞判斷是哪一種工作，回一份格式正確的假答案。內容只從送來的資料裡挑，方便核對「讀到了什麼」
export function answer(body) {
  const sys = body.messages.at(-2)?.content || '', ask = String(body.messages.at(-1)?.content || ''), data = (/<資料>\n([\s\S]*?)\n<\/資料>/.exec(ask) || [])[1] || '', rows = data.split('\n').filter(Boolean);
  if (sys.includes('整理成讓沒看到的人')) { const l = rows.map((x) => /^\S+ \S+ ([^：]+)：(.*)$/.exec(x)).filter(Boolean), who = [...new Set(l.map((x) => x[1]))]; return J({ title: '週末去看海', points: l.slice(0, 5).map((x) => x[1] + '說' + x[2]), decisions: ['週六早上九點在車站集合'], todos: [{ text: '買來回車票', who: who.at(-1), due: '2027-01-02' }, { text: '查退潮時間', who: who[0], due: '' }], voices: who.map((w) => ({ who: w, text: l.filter((x) => x[1] === w).at(-1)[2] })) }); }
  if (sys.includes('共同收下的記憶')) return J({ tips: rows.length > 1 ? [{ t: 'kind', id: '#1', kind: 'promise', why: '寫的是約定' }] : [] });
  if (sys.includes('編成一本小冊子')) return J({ title: '一起走過的路', sub: '從第一次見面到現在', preface: '這裡收著幾個人一起留下的事。', chapters: [0, 1].map((i) => ({ title: ['剛認識', '後來'][i], when: '2026', text: '那天大家都提早到了，在門口假裝剛來，後來誰也沒有拆穿誰。', quote: '', pick: ['#' + (i + 1)] })), ending: '下一頁還空著。' });
  if (sys.includes('共同房間想一個主題')) return J({ name: '潮汐', line: '退潮之後的房間', light: 'dusk', sky: 'sea', wall: { color: '#DDE7EC', pattern: 'wave', ink: '#A9BEC9' }, floor: { color: '#CDB99B', pattern: 'plank', ink: '#B49E7E' }, trim: '#7F95A3', accent: '#C98A6B', glow: '#FFE1B0', goods: ((/可以用的家具：(.+)/.exec(ask) || [])[1] || '').split('、').filter((x) => /^[a-z0-9_-]+$/.test(x)).slice(0, 7).map((id) => ({ id, why: '放得下' })), notes: ['沙發靠窗放'] });
  if (sys.includes('出一題海龜湯')) return J({ title: '頂樓的燈', face: '她下班後總會先把整層樓的燈打開，等五分鐘，再全部關掉回家。', truth: '她的媽媽住在對面的醫院，看不清楚人影。整層燈亮起來，就是在說「我下班了，現在過去」。', keys: ['媽媽在對面的醫院', '燈是在通知她'], hints: ['有人在看這些燈', '看燈的人走不出房間', '她等一下要去的地方很近'] });
  if (sys.includes('讓朋友猜')) return J({ title: '家裡的東西', face: '白天站著，晚上才上班。', answer: '檯燈', alias: ['桌燈'], hints: ['有開關', '怕停電', '寫作業會用到'] });
  if (sys.includes('有一句是假的')) return J({ title: '冷知識', rounds: [0, 1, 2].map((i) => ({ s: ['章魚有三顆心臟', '蜂蜜放很久也不容易壞', '金星的一天比一年短'], lie: 2, why: '金星自轉比公轉還慢，一天比一年長' })) });
  if (sys.includes('誰是臥底')) return J({ pair: ['豆漿', '牛奶'] });
  if (sys.includes('準備一場聊天')) return J({ title: '最近的小事', face: '挑一題最想說的開始。', qs: ['最近吃到最好吃的是什麼？', '這週最想謝謝誰？', '有什麼想學卻一直沒開始？', '哪個時刻想暫停久一點？', '明年這時候想在哪裡？', '想對彼此說什麼？'] });
  if (sys.includes('接一個自然的追問')) return J({ say: '那次是跟誰一起去的？' });
  if (sys.includes('玩家在猜答案')) return J(/醫院|媽媽/.test(data) ? { hit: 90, say: '說中了' } : { hit: 45, say: '方向對了' });
  if (sys.includes('海龜湯主持人') || sys.includes('猜詞主持人')) return J({ a: /燈|人/.test(data) ? 'yes' : /工作|錢/.test(data) ? 'skip' : 'no', say: '' });
  if (sys.includes('把每一則訊息翻成')) return J({ list: data.split('\n---\n').map((x, i) => ({ i: i + 1, text: '（譯）' + ({ 'おはよう、今日も寒いね': '早安，今天也好冷', '駅で待ってるよ': '我在車站等你' }[x.replace(/^#\d+ /, '')] || x.replace(/^#\d+ /, '')), from: 'ja' })) });
  if (sys.includes('聊天室裡的助手')) return '帶一件薄外套和毛巾就夠了。海邊下午風大，太陽下山後會涼。' + (data ? '你們說好九點集合，可以前一晚先把東西放進包包。' : '');
  return '這是本機的假模型。';
}
const env = { SUPABASE_URL: 'http://local.supabase', SUPABASE_SERVICE_ROLE_KEY: 'local-service', SUPABASE_ANON_KEY: 'local-public', WARMTH_LLM_BASE: 'https://model.local/v1', WARMTH_LLM_KEY: 'local', WARMTH_MODEL_BASIC: 'local-model', WARMTH_PER_MIN: '600', WARMTH_REASONING: 'off' };
let handler = null, ctx = null;
const fx = async (url, init = {}) => {
  const u = new URL(String(url)), { auth, rpc, pool } = ctx;
  if (u.pathname === '/auth/v1/user') { const id = new Headers(init.headers).get('authorization')?.slice(7).split('.')[1]; const c = id && JSON.parse(Buffer.from(id, 'base64url')); return c?.sub ? J200({ id: c.sub, email: c.email }) : J200({}, 401); }
  if (u.pathname.startsWith('/rest/v1/rpc/')) { try { return J200(await rpc(null, 'service_role', u.pathname.slice(13), JSON.parse(init.body || '{}'))); } catch (e) { return J200({ code: e.code, message: e.message }, e.code === 'PGRST202' ? 404 : 400); } }
  if (u.pathname.startsWith('/rest/v1/')) {
    if ((init.method || 'GET') !== 'GET') return J200([]);
    const t = u.pathname.slice(9).replace(/[^a-z_0-9]/g, ''), w = [], v = [];
    for (const [k, x] of u.searchParams) if (/^eq\./.test(x) && /^[a-z_0-9]+$/.test(k)) { v.push(x.slice(3)); w.push(`"${k}"::text = $${v.length}`); }
    try { return J200((await pool.query(`select * from public."${t}"` + (w.length ? ' where ' + w.join(' and ') : '') + ' limit 200', v)).rows); } catch { return J200([]); }
  }
  if (u.host === 'model.local') {
    const b = JSON.parse(init.body); S.seen.push(b); if (S.seen.length > 60) S.seen.shift(); if (S.wait) await sleep(S.wait);
    if (S.mode === 'down') return new Response('down', { status: 500 });
    return J200({ choices: [{ message: { role: 'assistant', content: S.mode === 'bad' ? '我不想照格式寫。' : answer(b) }, finish_reason: 'stop' }], usage: { prompt_tokens: 900, completion_tokens: 300 } });
  }
  throw new Error('不連外網：' + u.host);
};
export default {
  account,
  async llm({ req, url, path, body, raw, auth, send, rpc, pool, cors, res }) {
    if (path === '/__model') { if (req.method === 'POST') { Object.assign(S, body); if (body.clear) S.seen = []; } return send(200, S); }
    ctx = { auth, rpc, pool }; handler ||= makeHandler({ get: (k) => (S.env?.[k] ?? env[k]) }, fx);
    const r = await handler(new Request('http://127.0.0.1/functions/v1/llm' + path + url.search, { method: req.method, headers: Object.fromEntries(Object.entries(req.headers).filter(([k, v]) => typeof v === 'string' && !/^(host|connection|content-length)$/.test(k))), body: ['GET', 'HEAD'].includes(req.method) ? undefined : raw }));
    res.writeHead(r.status, { ...Object.fromEntries([...r.headers].filter(([k]) => !k.startsWith('access-control-'))), ...cors }); res.end(Buffer.from(await r.arrayBuffer()));
  }
};
