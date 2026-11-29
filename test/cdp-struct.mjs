const port = process.argv[2] || '9343';
const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && t.url.includes('bilibili'));
const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0; const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
await new Promise((r) => (ws.onopen = r));
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const expr = `(() => {
  const roots = [];
  function collect(host, d) { if (!host || !host.shadowRoot || d > 6) return; roots.push(host.shadowRoot); host.shadowRoot.querySelectorAll('*').forEach((el) => { if (el.shadowRoot) collect(el, d + 1); }); }
  document.querySelectorAll('bili-comments').forEach((el) => collect(el, 0));
  const all = []; roots.forEach((r) => r.querySelectorAll('*').forEach((el) => all.push(el)));
  const el = all.find((x) => x.tagName === 'BILI-COMMENT-RENDERER' && x.hasAttribute('data-bcs-rpid'));
  if (!el || !el.shadowRoot) return null;
  const sr = el.shadowRoot;
  const tree = [];
  sr.children.forEach((c) => {
    tree.push({ tag: c.tagName, cls: c.className, w: c.getBoundingClientRect().width, h: c.getBoundingClientRect().height, children: Array.from(c.children).slice(0, 8).map((g) => g.tagName + '.' + g.className) });
  });
  const ab = sr.querySelector('bili-comment-action-buttons-renderer');
  return { rect: el.getBoundingClientRect(), tree, ab: ab ? { rect: ab.getBoundingClientRect(), parent: ab.parentElement.tagName + '.' + ab.parentElement.className, parentRect: ab.parentElement.getBoundingClientRect() } : null };
})()`;
const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
console.log(JSON.stringify(r.result?.result?.value, null, 2));
ws.close();
