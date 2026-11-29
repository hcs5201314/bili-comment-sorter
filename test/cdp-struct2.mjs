const port = process.argv[2] || '9344';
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
  const light = sr.querySelector('.light');
  const ab = sr.querySelector('bili-comment-action-buttons-renderer');
  const info = (n) => {
    const cs = getComputedStyle(n);
    const r = n.getBoundingClientRect();
    return { tag: n.tagName, cls: String(n.className).slice(0, 40), display: cs.display, flexDir: cs.flexDirection, w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.x), y: Math.round(r.y) };
  };
  const abParent = ab ? ab.parentElement : null;
  return {
    light: info(light),
    lightKids: light ? Array.from(light.children).map(info) : [],
    abParent: abParent ? info(abParent) : null,
    abParentKids: abParent ? Array.from(abParent.children).map(info) : [],
    ab: ab ? info(ab) : null,
    btn: (() => { const b = sr.querySelector('.bcs-rfav'); return b ? info(b) : null; })()
  };
})()`;
const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
console.log(JSON.stringify(r.result?.result?.value, null, 2));
ws.close();
