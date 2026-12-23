// 力模擬的 Worker 入口：一個 Worker 服務整個網頁的所有圖，用 key 分辨是哪一張。
import { Host } from './force-run.mjs';

const hosts = new Map();
self.onmessage = ({ data }) => {
  if (data.t === 'bye') { hosts.delete(data.key); return; }
  let host = hosts.get(data.key);
  if (!host) hosts.set(data.key, host = new Host(24));
  const reply = host.handle(data);
  if (reply) self.postMessage({ ...reply, key: data.key }, [reply.xy.buffer]);
};
