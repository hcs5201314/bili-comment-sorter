const port = process.argv[2] || '9348';
const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const page = list.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0; const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
await new Promise((r) => (ws.onopen = r));
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => (await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true })).result?.result?.value;
console.log('nav:', JSON.stringify(await send('Page.navigate', { url: 'https://www.bilibili.com/video/BV1xx411c7mD/#reply2576184175' })));
await new Promise((r) => setTimeout(r, 9000));
console.log(JSON.stringify(await ev(`(() => {
  const y = window.scrollY;
  const roots = [];
  function collect(host, d) { if (!host || !host.shadowRoot || d > 6) return; roots.push(host.shadowRoot); host.shadowRoot.querySelectorAll('*').forEach((el) => { if (el.shadowRoot) collect(el, d + 1); }); }
  document.querySelectorAll('bili-comments').forEach((el) => collect(el, 0));
  const all = []; roots.forEach((r) => r.querySelectorAll('*').forEach((el) => all.push(el)));
  const tagged = all.filter((e) => e.hasAttribute && e.hasAttribute('data-bcs-rpid'));
  return { scrollY: y, hash: location.hash, tagged: tagged.length, rpids: tagged.map((e) => e.getAttribute('data-bcs-rpid')).slice(0, 6) };
})()`), null, 2));
ws.close();
