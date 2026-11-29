import fs from 'node:fs';
const PORT = process.argv[2] || '9333';
const OUT = process.argv[3] || 'shot-cdp.png';
const CLICK = process.argv[4] === 'click';

async function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function getTarget() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await r.json();
      const page = list.find(t => t.type === 'page' && t.url.includes('bilibili.com/video'));
      if (page) return page;
    } catch (e) { /* retry */ }
    await sleep(500);
  }
  throw new Error('找不到 target');
}

const target = await getTarget();
const ws = new WebSocket(target.webSocketDebuggerUrl);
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
await send('Page.enable');
await send('Runtime.enable');

// 滚动到评论区顶部
await send('Runtime.evaluate', {
  expression: `(() => {
    const bc = document.querySelector('bili-comments');
    if (bc) {
      const y = bc.getBoundingClientRect().top + window.scrollY - 120;
      window.scrollTo(0, Math.max(0, y));
    } else {
      window.scrollTo(0, document.body.scrollHeight * 0.55);
    }
    return true;
  })()`
});
await sleep(1200);

if (CLICK) {
  const r = await send('Runtime.evaluate', {
    expression: `(() => {
      function find(root, depth) {
        if (!root || depth > 6) return null;
        const direct = root.querySelector ? root.querySelector('#bcs-early-tab') : null;
        if (direct) return direct;
        const all = root.querySelectorAll ? root.querySelectorAll('*') : [];
        for (const el of all) {
          if (el.shadowRoot) {
            const hit = find(el.shadowRoot, depth + 1);
            if (hit) return hit;
          }
        }
        return null;
      }
      const tab = find(document, 0);
      if (!tab) return 'no-tab';
      tab.click();
      return 'clicked';
    })()`
  });
  console.log('[CLICK]', r.result.value);
  await sleep(3500);
}

const shot = await send('Page.captureScreenshot', { format: 'png' });
fs.writeFileSync(OUT, Buffer.from(shot.data, 'base64'));
console.log('[SHOT]', OUT);
ws.close();
process.exit(0);
