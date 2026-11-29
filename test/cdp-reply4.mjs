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
  const out = [];
  ['BILI-COMMENT-RENDERER', 'BILI-COMMENT-REPLY-RENDERER', 'BILI-COMMENT-THREAD-RENDERER'].forEach((tag) => {
    all.filter((el) => el.tagName === tag).slice(0, 3).forEach((el, i) => {
      const t = el.trackObserver;
      const d = t && t.value && t.value.data;
      out.push({ tag, i, hasTrack: !!t, keys: d ? Object.keys(d).slice(0, 25) : null, rpid: d && d.rpid, oid: d && d.oid, mid: d && (d.mid || (d.member && d.member.mid)), text: d && d.content && d.content.message ? String(d.content.message).slice(0, 40) : null });
    });
  });
  return out;
})()`;
const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
console.log(JSON.stringify(r.result?.result?.value, null, 2));
ws.close();
