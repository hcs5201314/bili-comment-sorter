const port = process.argv[2] || '9341';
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
  const rs = all.filter((el) => el.tagName === 'BILI-COMMENT-RENDERER');
  const found = [];
  function scan(obj, path, depth) {
    if (depth > 3 || !obj || typeof obj !== 'object') return;
    let keys = [];
    try { keys = Object.keys(obj); } catch (e) { return; }
    for (const k of keys) {
      if (k.startsWith('__')) continue;
      let v;
      try { v = obj[k]; } catch (e) { continue; }
      if (typeof v === 'string' && /^\\d{10,20}$/.test(v)) found.push(path + '.' + k + '=' + v);
      else if (typeof v === 'number' && v > 1e10) found.push(path + '.' + k + '=' + v);
      else if (v && typeof v === 'object' && depth < 3) scan(v, path + '.' + k, depth + 1);
    }
  }
  rs.slice(0, 2).forEach((el, i) => scan(el, 'r' + i, 0));
  return { count: rs.length, found: found.slice(0, 40) };
})()`;
const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
console.log(JSON.stringify(r.result?.result?.value, null, 2));
ws.close();
