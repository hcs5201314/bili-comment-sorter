const port = process.argv[2] || '9350';
const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && t.url.includes('bilibili.com/video'));
const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0; const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
await new Promise((r) => (ws.onopen = r));
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => (await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true })).result?.result?.value;
console.log(JSON.stringify(await ev(`(() => {
  const bc = document.querySelectorAll('bili-comments').length;
  const roots = []; function walk(host, d) { if (!host || !host.shadowRoot || d > 6) return; roots.push(host.shadowRoot); host.shadowRoot.querySelectorAll('*').forEach((el) => { if (el.shadowRoot) walk(el, d + 1); }); }
  document.querySelectorAll('bili-comments').forEach((el) => walk(el, 0));
  const all = []; roots.forEach((r) => r.querySelectorAll('*').forEach((el) => all.push(el)));
  const tagged = all.filter((e) => e.hasAttribute && e.hasAttribute('data-bcs-rpid'));
  const btns = all.filter((e) => e.classList && e.classList.contains('bcs-rfav'));
  return { biliComments: bc, roots: roots.length, tagged: tagged.length, btns: btns.length, scrollY: window.scrollY, docH: document.body.scrollHeight };
})()`), null, 2));
ws.close();
