// 在扩展页写入示例收藏数据并截图
import fs from 'node:fs';
const PORT = process.argv[2] || '9336';
const OUT = process.argv[3] || 'collect-demo.png';

async function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

let page = null;
for (let i = 0; i < 30 && !page; i++) {
  try {
    const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    page = list.find(t => t.type === 'page' && t.url.includes('collect.html'));
  } catch (e) { /* retry */ }
  if (!page) await sleep(500);
}
if (!page) throw new Error('collect.html target 未找到');
console.log('[CDP]', page.url);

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

const data = {
  folders: [
    { id: 'f_default', name: '默认收藏夹', createdAt: 0 },
    { id: 'f_learn', name: '技术学习', createdAt: 1 },
    { id: 'f_daily', name: '日常收藏', createdAt: 2 }
  ],
  items: [
    {
      did: '1234567890123456789', folderId: 'f_learn',
      url: 'https://t.bilibili.com/1234567890123456789',
      author: '测试UP主', mid: '510024779', avatar: '',
      text: '这条动态讲的是如何用 IndexedDB 和 chrome.storage 在扩展里做本地收藏夹，顺便演示了 Shadow DOM 隔离样式。',
      images: [], timeText: '2026年11月29日 12:00', savedAt: Date.now() - 3600e3, note: '回头照着抄一遍'
    },
    {
      did: '9876543210987654321', folderId: 'f_daily',
      url: 'https://t.bilibili.com/9876543210987654321',
      author: '快乐的小虎哥', mid: '510024779', avatar: '',
      text: '今天去吃了家楼下的牛肉面，汤头很浓，面很筋道，推荐给附近的朋友。',
      images: [], timeText: '2026年11月28日 18:30', savedAt: Date.now() - 86400e3, note: ''
    },
    {
      did: '1111222233334444555', folderId: 'f_learn',
      url: 'https://t.bilibili.com/1111222233334444555',
      author: '前端老王', mid: '123456', avatar: '',
      text: 'MV3 扩展的 service worker 生命周期坑总结：不要在里面存状态，所有东西都要能随时重建。',
      images: [], timeText: '2026年11月27日 09:10', savedAt: Date.now() - 2 * 86400e3, note: '重要'
    }
  ]
};

await send('Runtime.evaluate', {
  expression: `new Promise(res => chrome.storage.local.set(${JSON.stringify({
    bcs_fav_folders: data.folders,
    bcs_fav_items: data.items
  })}, res))`,
  awaitPromise: true,
  returnByValue: true
});
await sleep(800);
await send('Page.reload');
await sleep(2500);

const shot = await send('Page.captureScreenshot', { format: 'png' });
fs.writeFileSync(OUT, Buffer.from(shot.data, 'base64'));

const info = await send('Runtime.evaluate', {
  expression: `(() => ({
    cards: document.querySelectorAll('.card').length,
    folders: document.querySelectorAll('aside .folder').length,
    stat: document.getElementById('stat').textContent,
    empty: getComputedStyle(document.getElementById('empty')).display
  }))()`,
  returnByValue: true
});
console.log(JSON.stringify(info.result.value));
ws.close();
