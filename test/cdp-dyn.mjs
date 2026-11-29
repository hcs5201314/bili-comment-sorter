// 探测 B 站动态页 DOM 结构，为收藏按钮定位选择器
// 用法: node cdp-dyn.mjs <port> [url]
const PORT = process.argv[2] || '9335';
const NAV = process.argv[3] || '';

async function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function getTarget() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await r.json();
      const page = list.find(t => t.type === 'page' && /bilibili\.com/.test(t.url) && !/\.(png|jpg|css|js)/.test(t.url));
      if (page) return page;
    } catch (e) { /* retry */ }
    await sleep(500);
  }
  throw new Error('找不到 B 站页面 target');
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
await send('Page.enable');

if (NAV) {
  console.log('[NAV]', NAV);
  await send('Page.navigate', { url: NAV });
  await sleep(9000);
}

const expr = `(() => {
  const items = document.querySelectorAll('.bili-dyn-item');
  const attrs = (el) => {
    const o = {};
    for (const a of el.attributes) o[a.name] = a.value;
    return o;
  };
  const out = {
    url: location.href,
    title: document.title,
    itemCount: items.length,
    loginWall: !!document.querySelector('.bili-dyn-login-register'),
    items: Array.from(items).slice(0, 6).map(el => ({
      attrs: attrs(el),
      parentAttrs: el.parentElement ? attrs(el.parentElement) : null,
      text: (el.innerText || '').replace(/\\s+/g, ' ').slice(0, 160),
      links: Array.from(el.querySelectorAll('a[href]')).map(a => a.getAttribute('href')).filter(h => /dynamic|t\\.bilibili|opus|video\\/BV/.test(h)).slice(0, 6),
      hasMoreBtn: !!el.querySelector('.bili-dyn-more__btn'),
      className: el.className
    }))
  };
  return out;
})()`;

const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
console.log(JSON.stringify(r.result.value, null, 2));
ws.close();
