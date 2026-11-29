// 打开评论面板并截图（点悬浮球，走 shadowRoot）
import fs from 'node:fs';

const port = process.argv[2] || '9337';
const out = process.argv[3] || 'panel-v2.png';

const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && t.url.includes('bilibili'));
if (!page) { console.error('no page'); process.exit(1); }

const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
ws.onmessage = (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
};
await new Promise((r) => (ws.onopen = r));
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });

const r = await send('Runtime.evaluate', {
  expression: `(() => {
    const host = document.getElementById('bili-comment-sorter-host');
    if (!host || !host.shadowRoot) return 'no-host';
    const fab = host.shadowRoot.querySelector('.bcs-fab');
    if (!fab) return 'no-fab';
    fab.click();
    return 'clicked';
  })()`,
  returnByValue: true
});
console.log('[FAB]', r.result?.result?.value);

await new Promise((r) => setTimeout(r, 1600));

const shot = await send('Page.captureScreenshot', { format: 'png' });
fs.writeFileSync(out, Buffer.from(shot.result.data, 'base64'));
console.log('[SHOT]', out);
ws.close();
