// 在真实 B 站页面里注入 dynamic.js（带 mock 存储）验证收藏按钮与浮层
// 用法: node dyn-test.mjs <port>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = process.argv[2] || '9335';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const favSrc = fs.readFileSync(path.join(root, 'content/favstore.js'), 'utf8');
const dynSrc = fs.readFileSync(path.join(root, 'content/dynamic.js'), 'utf8');

async function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

const r = await fetch(`http://127.0.0.1:${PORT}/json/list`);
const list = await r.json();
const page = list.find(t => t.type === 'page' && /bilibili\.com/.test(t.url));
if (!page) throw new Error('no target');

const ws = new WebSocket(page.webSocketDebuggerUrl);
let seq = 0;
const pending = new Map();
ws.addEventListener('message', ev => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
  }
});
function send(method, params = {}) {
  const id = ++seq;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
await new Promise((res, rej) => { ws.addEventListener('open', res); ws.addEventListener('error', rej); });
await send('Runtime.enable');
await send('Page.enable');

const mock = `(() => {
  const mem = {};
  window.chrome = window.chrome || {};
  chrome.storage = { local: {
    get(keys, cb) { const out = {}; (Array.isArray(keys) ? keys : [keys]).forEach(k => { if (k in mem) out[k] = mem[k]; }); cb(out); },
    set(obj, cb) { Object.assign(mem, obj); cb && cb(); },
    onChanged: { addListener(){} }
  }, runtime: { sendMessage(){} } };
})()`;

await send('Runtime.evaluate', { expression: mock });
await send('Runtime.evaluate', { expression: `(0,eval)(${JSON.stringify(favSrc)})` });
await send('Runtime.evaluate', { expression: `(0,eval)(${JSON.stringify(dynSrc)})` });

const card = `
(() => {
  document.querySelectorAll('.bcs-mock').forEach(n => n.remove());
  const wrap = document.createElement('div');
  wrap.className = 'bcs-mock';
  wrap.style.cssText = 'position:fixed;left:40px;top:80px;width:720px;z-index:999999;background:#fff;border:1px solid #ddd;border-radius:10px;padding:14px';
  const make = (did, text) => \`
    <div class="bili-dyn-item" data-did="\${did}" style="border:1px dashed #ccc;border-radius:8px;padding:10px;margin-bottom:10px;font-family:-apple-system,'Microsoft YaHei'">
      <div class="bili-dyn-item__header" style="display:flex;align-items:center;gap:8px">
        <div class="bili-dyn-title"><span class="bili-dyn-title__text" style="font-weight:600">测试UP主</span></div>
        <div class="bili-dyn-time" style="color:#999;font-size:12px">2026年11月29日 12:00</div>
        <div class="bili-dyn-item__more" style="margin-left:auto">⋯</div>
      </div>
      <div class="bili-dyn-item__body"><div class="bili-dyn-content">\${text}</div></div>
      <div class="bili-dyn-item__footer" style="color:#666;font-size:13px">转发 评论 点赞</div>
    </div>\`;
  wrap.innerHTML = make('1234567890123456789', '这是一条测试动态的正文内容，用来验证收藏按钮注入位置和收藏浮层的显示效果。') +
                   make('9876543210987654321', '第二条测试动态，验证多条卡片的按钮状态互不影响。');
  document.body.appendChild(wrap);
  return true;
})()`;
await send('Runtime.evaluate', { expression: card });
await sleep(1200);

const shot1 = await send('Page.captureScreenshot', { format: 'png' });
fs.writeFileSync(path.join(root, 'test', 'dyn-shot-cards.png'), Buffer.from(shot1.data, 'base64'));

// 点第一张卡片的收藏按钮
const click = `(() => {
  const btn = document.querySelector('.bcs-dyn-fav-btn');
  if (!btn) return 'no button';
  btn.click();
  return 'clicked';
})()`;
const c = await send('Runtime.evaluate', { expression: click, returnByValue: true });
console.log('[CLICK]', c.result.value);
await sleep(900);
const shot2 = await send('Page.captureScreenshot', { format: 'png' });
fs.writeFileSync(path.join(root, 'test', 'dyn-shot-pop.png'), Buffer.from(shot2.data, 'base64'));

const info = await send('Runtime.evaluate', {
  expression: `(() => ({
    buttons: document.querySelectorAll('.bcs-dyn-fav-btn').length,
    popOpen: !!document.querySelector('#bcs-dyn-host') && (() => { const h = document.querySelector('#bcs-dyn-host'); return h && h.shadowRoot ? h.shadowRoot.querySelector('.pop').classList.contains('open') : false; })(),
    folderCount: (() => { const h = document.querySelector('#bcs-dyn-host'); return h && h.shadowRoot ? h.shadowRoot.querySelectorAll('.sel option').length : 0; })()
  }))()`,
  returnByValue: true
});
console.log(JSON.stringify(info.result.value));
ws.close();
