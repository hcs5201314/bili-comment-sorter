// 通过 CDP 检查扩展在真实页面里的运行状态（含 shadow DOM 遍历与诊断）
const PORT = process.argv[2] || '9333';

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
  throw new Error('找不到 B 站视频页 target');
}

const target = await getTarget();
console.log('[CDP] target:', target.url);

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
await send('Runtime.enable');

const expr = `(() => {
  const out = {
    tab: !!document.getElementById('bcs-early-tab'),
    tabText: document.getElementById('bcs-early-tab') ? document.getElementById('bcs-early-tab').textContent : null,
    host: !!document.getElementById('bili-comment-sorter-host')
  };

  const chain = (el) => {
    const arr = [];
    let n = el;
    while (n) {
      arr.push(n.tagName.toLowerCase() + (n.className ? '.' + String(n.className).trim().split(/\\s+/).join('.') : ''));
      const r = n.getRootNode();
      if (r && r.host) { arr.push('<<shadowRoot of ' + r.host.tagName.toLowerCase() + '>>'); n = r.host; }
      else break;
    }
    return arr.join(' > ');
  };

  const bcs = Array.from(document.querySelectorAll('bili-comments'));
  out.bcCount = bcs.length;
  out.bcInfo = bcs.map((bc, i) => ({
    i,
    hasShadow: !!bc.shadowRoot,
    text: bc.shadowRoot ? (bc.shadowRoot.textContent || '').replace(/\\s+/g, ' ').slice(0, 60) : null
  }));

  const hits = [];
  const seen = new Set();
  function walk(root, depth) {
    if (!root || depth > 8) return;
    let all;
    try { all = root.querySelectorAll('*'); } catch (e) { return; }
    for (const el of all) {
      if (el.shadowRoot && !seen.has(el.shadowRoot)) {
        seen.add(el.shadowRoot);
        walk(el.shadowRoot, depth + 1);
      }
      if (el.id === 'bcs-early-tab') out.tabFound = chain(el);
      if (!el.childElementCount) {
        const t = (el.textContent || '').trim();
        if (t === '最热' || t === '最新' || t === '热门' || t === '最早') {
          hits.push({ t, tag: el.tagName.toLowerCase(), chain: chain(el), parentChain: el.parentElement ? chain(el.parentElement) : '-' });
        }
      }
    }
  }
  walk(document, 0);
  out.hits = hits;
  return JSON.stringify(out);
})()`;

const res = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
console.log('[DOM]', res.result.value);
ws.close();
process.exit(0);
