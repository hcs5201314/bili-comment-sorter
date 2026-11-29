const port = process.argv[2] || '9341';
const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && t.url.includes('bilibili'));
const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0; const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
await new Promise((r) => (ws.onopen = r));
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const expr = `(() => {
  const out = { renderers: [], attrsAll: [], idLike: [] };
  const roots = [];
  function collect(host, d) { if (!host || !host.shadowRoot || d > 6) return; roots.push(host.shadowRoot); host.shadowRoot.querySelectorAll('*').forEach((el) => { if (el.shadowRoot) collect(el, d + 1); }); }
  document.querySelectorAll('bili-comments').forEach((el) => collect(el, 0));
  const all = []; roots.forEach((r) => r.querySelectorAll('*').forEach((el) => all.push(el)));
  const rs = all.filter((el) => el.tagName === 'BILI-COMMENT-RENDERER');
  out.count = rs.length;
  rs.slice(0, 3).forEach((el) => {
    out.renderers.push({
      attrs: Array.from(el.attributes).map((a) => a.name + '=' + a.value),
      ownKeys: Object.keys(el).filter((k) => !k.startsWith('__')),
      text: (el.innerText || '').slice(0, 80)
    });
  });
  // 找含长数字（rpid 通常 19 位）的属性值或文本
  all.forEach((el) => {
    Array.from(el.attributes || []).forEach((a) => {
      if (/^\\d{10,20}$/.test(a.value)) out.idLike.push(el.tagName + '[' + a.name + ']=' + a.value);
    });
  });
  out.idLike = out.idLike.slice(0, 10);
  // 看 comment-thread-renderer 的属性
  const th = all.find((el) => el.tagName === 'BILI-COMMENT-THREAD-RENDERER');
  out.threadAttrs = th ? Array.from(th.attributes).map((a) => a.name + '=' + a.value) : null;
  out.threadKeys = th ? Object.keys(th).filter((k) => !k.startsWith('__')) : null;
  return out;
})()`;
const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
console.log(JSON.stringify(r.result?.result?.value, null, 2));
ws.close();
