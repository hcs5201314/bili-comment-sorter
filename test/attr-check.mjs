const port = process.argv[2] || '9347';
const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const page = list.find((t) => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0; const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
await new Promise((r) => (ws.onopen = r));
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => (await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true })).result?.result?.value;

if (!page.url.includes('video')) {
  await send('Page.navigate', { url: 'https://www.bilibili.com/video/BV1xx411c7mD/' });
  await new Promise((r) => setTimeout(r, 6000));
  await ev(`window.scrollTo(0, document.body.scrollHeight * 0.55)`);
  await new Promise((r) => setTimeout(r, 4000));
}
console.log(JSON.stringify(await ev(`(() => {
  const roots = [];
  function collect(host, d) { if (!host || !host.shadowRoot || d > 6) return; roots.push(host.shadowRoot); host.shadowRoot.querySelectorAll('*').forEach((el) => { if (el.shadowRoot) collect(el, d + 1); }); }
  document.querySelectorAll('bili-comments').forEach((el) => collect(el, 0));
  const all = []; roots.forEach((r) => r.querySelectorAll('*').forEach((el) => all.push(el)));
  const els = all.filter((x) => x.tagName === 'BILI-COMMENT-RENDERER' || x.tagName === 'BILI-COMMENT-REPLY-RENDERER');
  const one = els.filter((e) => e.hasAttribute('data-bcs-rpid'))[0];
  if (!one) return 'none';
  const attrs = {};
  Array.from(one.attributes).forEach((a) => { attrs[a.name] = a.value.slice(0, 60); });
  return { attrs, hasTrack: !!one.trackObserver, dataKeys: one.trackObserver && one.trackObserver.value && one.trackObserver.value.data ? Object.keys(one.trackObserver.value.data).join(',') : '' };
})()`), null, 2));
ws.close();
