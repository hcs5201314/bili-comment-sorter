import fs from 'node:fs';
const port = process.argv[2] || '9346';
const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && t.url.includes('bilibili'));
const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0; const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
await new Promise((r) => (ws.onopen = r));
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => (await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true })).result?.result?.value;
const shot = async (f) => { const s = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(f, Buffer.from(s.result.data, 'base64')); };

const clickStar = (idx) => `(() => {
  const roots = [];
  function collect(host, d) { if (!host || !host.shadowRoot || d > 6) return; roots.push(host.shadowRoot); host.shadowRoot.querySelectorAll('*').forEach((el) => { if (el.shadowRoot) collect(el, d + 1); }); }
  document.querySelectorAll('bili-comments').forEach((el) => collect(el, 0));
  const all = []; roots.forEach((r) => r.querySelectorAll('*').forEach((el) => all.push(el)));
  const els = all.filter((x) => x.tagName === 'BILI-COMMENT-RENDERER' && x.hasAttribute('data-bcs-rpid'));
  const el = els[${idx}];
  if (!el) return 'no-el';
  const btn = el.shadowRoot.querySelector('.bcs-rfav');
  if (!btn) return 'no-btn';
  btn.click();
  return 'rpid=' + el.getAttribute('data-bcs-rpid');
})()`;

console.log('click star#1:', await ev(clickStar(1)));
await new Promise((r) => setTimeout(r, 700));
await shot('reply-pop-shot.png');
console.log('shot reply-pop-shot.png');
console.log('click ok:', await ev(`(() => { const p = document.querySelector('.bcs-rfav-pop'); if (!p) return 'no-pop'; p.querySelector('.fok').click(); return 'ok'; })()`));
await new Promise((r) => setTimeout(r, 900));
console.log('star#1 now:', await ev(`(() => {
  const roots = [];
  function collect(host, d) { if (!host || !host.shadowRoot || d > 6) return; roots.push(host.shadowRoot); host.shadowRoot.querySelectorAll('*').forEach((el) => { if (el.shadowRoot) collect(el, d + 1); }); }
  document.querySelectorAll('bili-comments').forEach((el) => collect(el, 0));
  const all = []; roots.forEach((r) => r.querySelectorAll('*').forEach((el) => all.push(el)));
  const els = all.filter((x) => x.tagName === 'BILI-COMMENT-RENDERER' && x.hasAttribute('data-bcs-rpid'));
  return els.map((e) => e.shadowRoot.querySelector('.bcs-rfav')?.textContent).join('');
})()`));
console.log('nav collect:', JSON.stringify(await send('Page.navigate', { url: 'chrome-extension://jfilafehkgigopdcmmfkdghkpamaaibc/collect.html' })));
await new Promise((r) => setTimeout(r, 2500));
await shot('collect-comments-shot.png');
console.log('shot collect-comments-shot.png');
ws.close();
