const port = process.argv[2] || '9341';
const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && t.url.includes('bilibili'));
if (!page) { console.log('no page'); process.exit(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0; const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
await new Promise((r) => (ws.onopen = r));
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });

const expr = `(() => {
  const out = { tags: {}, sample: null, vue: null };
  const roots = [];
  function collect(host, depth) {
    if (!host || !host.shadowRoot || depth > 5) return;
    roots.push(host.shadowRoot);
    host.shadowRoot.querySelectorAll('*').forEach((el) => {
      if (el.shadowRoot) collect(el, depth + 1);
    });
  }
  document.querySelectorAll('bili-comments').forEach((el) => collect(el, 0));
  out.rootCount = roots.length;
  const all = [];
  roots.forEach((r) => r.querySelectorAll('*').forEach((el) => all.push(el)));
  // 统计自定义元素标签
  const counts = {};
  all.forEach((el) => { const t = el.tagName.toLowerCase(); if (t.includes('-')) counts[t] = (counts[t] || 0) + 1; });
  out.tags = counts;
  const cand = all.find((el) => /comment.*reply|reply.*renderer/i.test(el.tagName));
  if (cand) {
    out.sample = {
      tag: cand.tagName,
      attrs: Array.from(cand.attributes).map((a) => a.name + '=' + a.value.slice(0, 60)),
      text: (cand.innerText || '').slice(0, 120)
    };
    const chain = [];
    let n = cand;
    for (let i = 0; i < 8 && n; i++) {
      chain.push(n.tagName + (n.__vue__ ? ' [vue]' : ''));
      n = n.parentNode;
    }
    out.chain = chain;
    out.hasVue = !!cand.__vue__;
    if (cand.__vue__) {
      const props = cand.__vue__._props || cand.__vue__.$props || {};
      out.vueKeys = Object.keys(props).slice(0, 20);
      out.vueData = JSON.parse(JSON.stringify(props.data || {}).slice(0, 1200));
    }
  }
  return out;
})()`;
const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: false });
console.log(JSON.stringify(r.result?.result?.value, null, 2));
ws.close();
