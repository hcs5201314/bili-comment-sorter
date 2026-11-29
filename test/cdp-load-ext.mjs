// 尝试通过 CDP 的 Extensions.loadUnpacked 直接加载解压扩展（返回扩展 id 即成功）
import fs from 'node:fs';

const PORT = process.argv[2] || '9334';
const EXT = process.argv[3] || 'C:/Users/wsnbb/Documents/deepseek-harness/default-workspace/bili-comment-sorter';

async function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

let version = null;
for (let i = 0; i < 40; i++) {
  try {
    const r = await fetch(`http://127.0.0.1:${PORT}/json/version`);
    version = await r.json();
    break;
  } catch (e) { await sleep(500); }
}
if (!version) throw new Error('浏览器调试端口未就绪');
console.log('[CDP] browser:', version.Browser);
console.log('[CDP] ws:', version.webSocketDebuggerUrl);

const ws = new WebSocket(version.webSocketDebuggerUrl);
let seq = 0;
const pending = new Map();
ws.addEventListener('message', ev => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
  }
});
function send(method, params = {}) {
  const id = ++seq;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
await new Promise((res, rej) => {
  ws.addEventListener('open', res);
  ws.addEventListener('error', rej);
});

try {
  const r = await send('Extensions.loadUnpacked', { path: EXT });
  console.log('[LOAD] OK', JSON.stringify(r));
} catch (e) {
  console.log('[LOAD] FAIL', e.message);
}
ws.close();
process.exit(0);
