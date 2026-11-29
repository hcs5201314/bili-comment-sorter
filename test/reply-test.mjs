const port = process.argv[2] || '9345';
const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && t.url.includes('bilibili'));
const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0; const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
await new Promise((r) => (ws.onopen = r));
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) return { err: r.result.exceptionDetails.text };
  return r.result?.result?.value;
};

console.log('1) click star:', await ev(`(() => {
  const roots = [];
  function collect(host, d) { if (!host || !host.shadowRoot || d > 6) return; roots.push(host.shadowRoot); host.shadowRoot.querySelectorAll('*').forEach((el) => { if (el.shadowRoot) collect(el, d + 1); }); }
  document.querySelectorAll('bili-comments').forEach((el) => collect(el, 0));
  const all = []; roots.forEach((r) => r.querySelectorAll('*').forEach((el) => all.push(el)));
  const el = all.find((x) => x.tagName === 'BILI-COMMENT-RENDERER' && x.hasAttribute('data-bcs-rpid'));
  const btn = el && el.shadowRoot.querySelector('.bcs-rfav');
  if (!btn) return 'no-btn';
  btn.click();
  return 'rpid=' + el.getAttribute('data-bcs-rpid');
})()`));

await new Promise((r) => setTimeout(r, 500));
console.log('2) pop visible:', await ev(`(() => {
  const p = document.querySelector('.bcs-rfav-pop');
  return p ? { display: getComputedStyle(p).display, text: p.innerText.slice(0, 80) } : 'no-pop';
})()`));

console.log('3) click ok:', await ev(`(() => {
  const p = document.querySelector('.bcs-rfav-pop');
  if (!p) return 'no-pop';
  const ok = p.querySelector('.fok');
  if (!ok) return 'no-ok';
  ok.click();
  return 'clicked';
})()`));

await new Promise((r) => setTimeout(r, 800));
console.log('4) storage:', JSON.stringify(await ev(`new Promise((res) => {
  chrome.storage.local.get(['bcs_fav_items','bcs_fav_comments'], (d) => {
    res({ items: (d.bcs_fav_items||[]).map(i=>({key:i.key,did:i.did,title:(i.title||'').slice(0,20),auto:i.auto,type:i.type})), comments: (d.bcs_fav_comments||[]).map(c=>({rpid:c.rpid,key:c.key,text:(c.text||'').slice(0,20)})) });
  });
})`), null, 2));
ws.close();
