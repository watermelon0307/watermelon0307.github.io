// telppa/QQBot 的好友私訊介面。Windows 可直接載入 Lib/NapCat.ahk，
// 其餘環境用 Node.js 的 WebSocket 連同一個 NapCat OneBot v11 端點。
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath, pathToFileURL } from 'node:url';

const qq = /^[1-9]\d{4,11}$/;
const csv = (value) => (value || '').split(',').map(x => x.trim());
export function qqConfig(env) {
  const self = (env.WARMTH_QQ || '').trim(), friends = new Set(csv(env.WARMTH_QQ_FRIENDS));
  const token = (env.WARMTH_NAPCAT_TOKEN || '').trim(), port = Number(env.WARMTH_NAPCAT_PORT || 3001);
  if (!qq.test(self)) throw Error('WARMTH_QQ 要填登入 NapCat 的 QQ 號');
  if ([...friends].some(id => !qq.test(id) || id === self)) throw Error('WARMTH_QQ_FRIENDS 請填好友 QQ 號，多位用逗號分隔，不含自己');
  if (!/^[!-~]+$/.test(token)) throw Error('請設定 WARMTH_NAPCAT_TOKEN，使用不含空格的英文、數字或符號');
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw Error('WARMTH_NAPCAT_PORT 應為 1 到 65535 的埠號');
  const hosts = new Set(csv(env.WARMTH_QQ_IMAGE_HOSTS?.toLowerCase()).filter(Boolean));
  return { self, friends, token, port, hosts, dir: env.WARMTH_QQBOT_DIR, ahk: env.WARMTH_AUTOHOTKEY };
}

const user = { type: 'string', pattern: qq.source, description: '已列入 WARMTH_QQ_FRIENDS 的好友 QQ 號' };
const schema = (properties = {}, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
export const qqTools = [
  { name: 'get_qqbot_status', title: '檢查 QQ 連線', description: '核對 NapCat 登入帳號與連線狀態。',
    inputSchema: schema(), annotations: { readOnlyHint: true } },
  { name: 'read_qqbot_messages', title: '查看好友私訊', description: '查看連線後收到的好友私訊，依時間從舊到新排列。不會標為已讀。',
    inputSchema: schema({ user_id: user, limit: { type: 'integer', minimum: 1, maximum: 20, description: '最近 1 到 20 則，預設 5 則' } }, ['user_id']),
    annotations: { readOnlyHint: true } },
  { name: 'send_qqbot_message', title: '傳送好友私訊', description: '傳一則 QQ 好友私訊。請填文字、圖片網址或兩者，送出前請核對好友 QQ 號。',
    inputSchema: schema({ user_id: user, text: { type: 'string', maxLength: 2000, description: '私訊內容，最多 2,000 字' },
      image_url: { type: 'string', maxLength: 2048, description: '選填。只接受 WARMTH_QQ_IMAGE_HOSTS 允許的 HTTPS 圖片網址' }
    }, ['user_id']), annotations: { readOnlyHint: false, idempotentHint: false } }
];

function argumentsFor(tool, args, cfg) {
  const props = tool.inputSchema.properties;
  if (!args || typeof args !== 'object' || Array.isArray(args) || Object.keys(args).some(k => !Object.hasOwn(props, k))) throw Error('不支援的參數');
  if (tool.name === 'get_qqbot_status') return;
  if (!cfg.friends.has(args.user_id)) throw Error('user_id 請填入本機允許的好友 QQ 號（字串）');
  if (tool.name === 'read_qqbot_messages') {
    if (args.limit !== undefined && (!Number.isInteger(args.limit) || args.limit < 1 || args.limit > 20)) throw Error('limit 只能是 1 到 20 的整數');
    return;
  }
  const message = [];
  if (args.text !== undefined) {
    if (typeof args.text !== 'string' || !args.text.trim() || args.text.length > 2000 || args.text.includes('\0')) throw Error('請填入 1 到 2,000 字的文字');
    message.push({ type: 'text', data: { text: args.text } });
  }
  if (args.image_url !== undefined) {
    const raw = args.image_url;
    const url = typeof raw === 'string' && raw.length <= 2048 && URL.canParse(raw) && new URL(raw);
    if (!url || url.protocol !== 'https:' || url.username || url.password || url.port || !cfg.hosts.has(url.hostname)) {
      throw Error('請使用允許的 HTTPS 圖片網址，並在本機核對 WARMTH_QQ_IMAGE_HOSTS');
    }
    message.push({ type: 'image', data: { file: url.href } });
  }
  if (!message.length) throw Error('請填文字或圖片網址');
  return { user_id: Number(args.user_id), message };
}

// 只留好友私訊的一小段歷史。每則保留原本的圖文順序，不取用本機檔案或下載圖片。
function receive(queue, event, cfg) {
  const id = String(event.user_id);
  if (event.post_type !== 'message' || event.message_type !== 'private' || event.sub_type !== 'friend' ||
      String(event.self_id) !== cfg.self || !cfg.friends.has(id) || event.message_id == null) return;
  const mid = String(event.message_id);
  if (queue.some(m => m.user_id === id && m.message_id === mid)) return;
  const content = [];
  const parts = Array.isArray(event.message) ? event.message : [{ type: 'text', data: { text: event.message } }];
  for (const part of parts.slice(0, 20)) {
    const data = part?.data;
    if (part?.type === 'text' && typeof data?.text === 'string') content.push({ text: data.text.slice(0, 2000) });
    if (part?.type === 'image') {
      const url = data?.url;
      content.push({ image: typeof url === 'string' && /^https:\/\//i.test(url) && url.length <= 2048 ? url : '［圖片］' });
    }
  }
  if (!content.length) return;
  queue.push({ user_id: id, message_id: mid, time: event.time, content });
  if (queue.length > 100) queue.shift();
}

// 兩種傳輸都使用相同的 action / params / echo 封包。Token 僅交給本機傳輸層。
function transport(cfg, opened, incoming, closed) {
  if (cfg.dir) {
    const child = spawn(cfg.ahk || 'AutoHotkey.exe', ['/ErrorStdOut', '/CP65001', fileURLToPath(new URL('./qqbot.ahk', import.meta.url))], {
      cwd: cfg.dir, stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true,
      env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, WARMTH_NAPCAT_PORT: String(cfg.port), WARMTH_NAPCAT_TOKEN: cfg.token }
    });
    child.on('error', closed).on('exit', closed);
    child.stdin.on('error', closed);
    createInterface({ input: child.stdout }).on('line', line => line === 'ready' ? opened() : incoming(line));
    return {
      send: line => child.stdin.write(line.replace(/[^\x00-\x7f]/g, ch => '\\u' + ch.charCodeAt(0).toString(16).padStart(4, '0')) + '\n'),
      close: () => child.kill()
    };
  }
  const ws = new WebSocket('ws://127.0.0.1:' + cfg.port, { headers: { Authorization: 'Bearer ' + cfg.token } });
  ws.onopen = opened;
  ws.onmessage = e => incoming(e.data);
  ws.onerror = ws.onclose = closed;
  return ws;
}

const offline = '無法連線，請檢查本機 NapCat 的登入狀態、WebSocket 埠和 Token';
const uncertain = '未收到傳送確認，請先在 QQ 核對，避免重複傳送';
export function qqClient(cfg, open = transport, timeout = 12000) {
  const queue = [], pending = new Map();
  let socket, ready, cancelOpen, seq = 0, reconnect, stopped = false, subscribed = false, retry = 1000;

  // 斷線後只重建訂閱，不重送任何已提交的指令。
  function disconnect(reason) {
    const old = socket;
    socket = ready = null;
    cancelOpen?.(reason);
    old?.close();
    for (const p of pending.values()) p.fail(p.sending ? uncertain : reason);
    if (subscribed && !stopped && !reconnect) {
      reconnect = setTimeout(() => verify().catch(() => {}), retry);
      retry = Math.min(retry * 2, 30000);
    }
  }
  function request(action, params, signal) {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) return reject(Error('操作已取消'));
      const echo = ++seq;
      const cancel = () => fail('操作已取消');
      const clear = () => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', cancel);
        pending.delete(echo);
      };
      const fail = why => { clear(); reject(Error(why)); };
      const timer = setTimeout(() => disconnect('NapCat 回應逾時'), timeout);
      pending.set(echo, { sending: action === 'send_private_msg', fail, done: reply => {
        clear();
        if (reply.status !== 'ok' || ![0, '0'].includes(reply.retcode)) reject(Error('NapCat 未完成 ' + action + '，請檢查登入狀態和權限'));
        else resolve(reply.data);
      } });
      signal?.addEventListener('abort', cancel, { once: true });
      try { socket.send(JSON.stringify({ action, params, echo })); } catch { disconnect(offline); }
    });
  }
  function connect() {
    clearTimeout(reconnect);
    reconnect = null;
    return new Promise((resolve, reject) => {
      let current;
      const why = cfg.dir ? offline + '，並確認 AutoHotkey v1.1 與 QQBot 目錄' : offline;
      const timer = setTimeout(() => disconnect(why), timeout);
      cancelOpen = reason => {
        clearTimeout(timer);
        cancelOpen = null;
        reject(Error(reason));
      };
      function opened() {
        if (socket !== current) return;
        clearTimeout(timer);
        cancelOpen = null;
        resolve();
      }
      function closed() {
        if (socket === current) disconnect(why);
      }
      function incoming(line) {
        if (socket !== current) return;
        let event;
        try { event = JSON.parse(line); } catch { return; }
        if (!event || typeof event !== 'object') return;
        if (!event.post_type) pending.get(Number(event.echo))?.done(event);
        else if (event.notice_type === 'bot_offline' || event.sub_type === 'disable' ||
          (event.meta_event_type === 'heartbeat' && event.status?.online === false)) closed();
        else receive(queue, event, cfg);
      }
      try { current = socket = open(cfg, opened, incoming, closed); }
      catch { cancelOpen(why); }
    });
  }
  async function verify(signal) {
    if (stopped) throw Error('已停止');
    try { await (ready ||= connect()); }
    catch (error) { ready = null; throw error; }
    const info = await request('get_login_info', {}, signal);
    if (String(info?.user_id) !== cfg.self) {
      subscribed = false;
      disconnect('登入帳號不符');
      throw Error('NapCat 登入帳號與 WARMTH_QQ 不符，請核對帳號');
    }
    subscribed = true;
    retry = 1000;
  }

  return {
    verify,
    async call(name, args = {}, signal) {
      const tool = qqTools.find(t => t.name === name);
      if (!tool) throw Error('沒有這個 QQBot 工具');
      const payload = argumentsFor(tool, args, cfg);
      await verify(signal);
      if (signal?.aborted) throw Error('操作已取消');
      if (name === 'get_qqbot_status') return { connected: true, user_id: cfg.self, transport: cfg.dir ? 'telppa/QQBot' : 'NapCat WebSocket' };
      if (name === 'read_qqbot_messages') return queue.filter(m => m.user_id === args.user_id).slice(-(args.limit ?? 5));
      const result = await request('send_private_msg', payload, signal);
      if (result?.message_id == null) throw Error(uncertain);
      return { user_id: args.user_id, message_id: String(result.message_id) };
    },
    close() { stopped = true; clearTimeout(reconnect); disconnect('已停止'); queue.length = 0; }
  };
}

export function serve(bot, input = process.stdin, output = process.stdout) {
  const active = new Map();
  const lines = createInterface({ input });
  lines.on('close', () => bot.close());
  lines.on('line', async line => {
    let rpc;
    try { rpc = JSON.parse(line); } catch { return; }
    if (rpc?.method === 'notifications/cancelled') { active.get(rpc.params?.requestId)?.abort(); return; }
    if (rpc?.id == null) return;
    const { id, method, params } = rpc;
    const reply = { jsonrpc: '2.0', id };
    const ctl = new AbortController();
    active.set(id, ctl);
    try {
      if (method === 'initialize') reply.result = { protocolVersion: '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'telppa-qqbot', version: '1.0.0' } };
      else if (method === 'ping') reply.result = {};
      else if (method === 'tools/list') {
        await bot.verify(ctl.signal);
        reply.result = { tools: qqTools };
      } else if (method === 'tools/call') {
        const result = await bot.call(params?.name, params?.arguments, ctl.signal);
        reply.result = { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
      } else reply.error = { code: -32601, message: '不支援的方法' };
    } catch (e) {
      if (method === 'tools/call') reply.result = { isError: true, content: [{ type: 'text', text: e.message }] };
      else reply.error = { code: -32000, message: e.message };
    } finally { active.delete(id); }
    if (!ctl.signal.aborted) output.write(JSON.stringify(reply) + '\n');
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) serve(qqClient(qqConfig(process.env)));
