import fs from 'node:fs';
const port = process.argv[2] || '9350';
const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
const page = list.find((t) => t.type === 'page' && t.url.includes('bilibili'));
const ws = new WebSocket(page.webSocketDebuggerUrl);
let id = 0; const pending = new Map();
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
await new Promise((r) => (ws.onopen = r));
const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })); });
const ev = async (e) => (await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true })).result?.result?.value;

const roots = `(() => { const roots = []; function walk(host, d) { if (!host || !host.shadowRoot || d > 6) return; roots.push(host.shadowRoot); host.shadowRoot.querySelectorAll('*').forEach((el) => { if (el.shadowRoot) walk(el, d + 1); }); } document.querySelectorAll('bili-comments').forEach((el) => walk(el, 0)); return roots; })()`;

console.log('attrs:', JSON.stringify(await ev(`(() => {
  const roots = ${roots};
  const all = []; roots.forEach((r) => r.querySelectorAll('*').forEach((el) => all.push(el)));
  const tagged = all.filter((e) => e.hasAttribute && e.hasAttribute('data-bcs-oid'));
  return tagged.slice(0, 4).map((e) => ({ rpid: e.getAttribute('data-bcs-rpid'), oid: e.getAttribute('data-bcs-oid'), type: e.getAttribute('data-bcs-type') }));
})()`)));

// 1) 点第一条 ☆ 打开浮层
console.log('click1:', await ev(`(() => {
  const roots = ${roots};
  const all = []; roots.forEach((r) => r.querySelectorAll('*').forEach((el) => all.push(el)));
  const btn = all.find((e) => e.classList && e.classList.contains('bcs-rfav'));
  if (!btn) return 'no-btn';
  btn.click(); return btn.textContent;
})()`));
await new Promise((r) => setTimeout(r, 700));
console.log('pop:', JSON.stringify(await ev(`(() => { const p = document.querySelector('.bcs-rfav-pop'); return p ? { show: p.style.display, text: p.innerText.slice(0, 60) } : null; })()`)));

// 2) 点「收藏」
console.log('commit:', await ev(`(async () => {
  const p = document.querySelector('.bcs-rfav-pop');
  const sel = p.querySelector('.fsel');
  if (sel.options.length) sel.selectedIndex = 0;
  p.querySelector('.fok').click();
  await new Promise((r) => setTimeout(r, 900));
  return 'done';
})()`));
console.log('after commit:', JSON.stringify(await ev(`(() => {
  const roots = ${roots};
  const all = []; roots.forEach((r) => r.querySelectorAll('*').forEach((el) => all.push(el)));
  const btn = all.find((e) => e.classList && e.classList.contains('bcs-rfav'));
  return { text: btn.textContent, color: btn.style.color };
})()`)));

// 3) 再点一次 = 取消
console.log('click2:', await ev(`(() => {
  const roots = ${roots};
  const all = []; roots.forEach((r) => r.querySelectorAll('*').forEach((el) => all.push(el)));
  const btn = all.find((e) => e.classList && e.classList.contains('bcs-rfav'));
  btn.click(); return 'clicked';
})()`));
await new Promise((r) => setTimeout(r, 900));
console.log('after unfav:', JSON.stringify(await ev(`(() => {
  const roots = ${roots};
  const all = []; roots.forEach((r) => r.querySelectorAll('*').forEach((el) => all.push(el)));
  const btn = all.find((e) => e.classList && e.classList.contains('bcs-rfav'));
  return { text: btn.textContent, color: btn.style.color };
})()`)));
console.log('stored:', JSON.stringify(await ev(`chrome.storage.local.get('bcs_fav_comments').then((r) => (r.bcs_fav_comments || []).map((c) => c.rpid))`)));
ws.close();
