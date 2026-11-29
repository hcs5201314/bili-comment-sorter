// 检查动态页：MAIN world 是否打了 data-did、按钮/fab 是否注入
const port = process.argv[2] || '9339';
const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && t.url.includes('bilibili'));
if (!page) { console.error('no page'); process.exit(1); }
const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
await new Promise((r) => (ws.onopen = r));
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });

const r = await send('Runtime.evaluate', {
  expression: `(() => {
    const cards = [...document.querySelectorAll('.bili-dyn-item, .bili-dyn-list__item')];
    const withDid = cards.filter(c => c.getAttribute('data-did'));
    const btns = document.querySelectorAll('.bcs-dyn-fav-btn');
    return {
      url: location.href,
      cards: cards.length,
      withDid: withDid.length,
      sampleDid: withDid[0] && withDid[0].getAttribute('data-did'),
      btns: btns.length,
      btnInFooter: btns[0] ? !!btns[0].closest('.bili-dyn-item__footer') : false,
      fab: !!document.getElementById('bcs-dyn-fab'),
      host: !!document.getElementById('bcs-dyn-host'),
      hostInDoc: !!document.getElementById('bcs-dyn-host') && document.getElementById('bcs-dyn-host').isConnected
    };
  })()`,
  returnByValue: true
});
console.log(JSON.stringify(r.result?.result?.value, null, 2));
ws.close();
