// 后台：跨域请求兜底 + 工具栏图标开关面板 + 收藏管理页入口
const ALLOWED = /^https:\/\/api\.bilibili\.com\//;

function openCollect() {
  chrome.tabs.create({ url: chrome.runtime.getURL('collect.html') });
}

function openTimeline(mid) {
  const q = mid ? ('?mid=' + encodeURIComponent(mid)) : '';
  chrome.tabs.create({ url: chrome.runtime.getURL('timeline.html' + q) });
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && msg.type === 'bili-fetch' && typeof msg.url === 'string' && ALLOWED.test(msg.url)) {
    fetch(msg.url, { credentials: 'include' })
      .then(async (r) => {
        const text = await r.text();
        sendResponse({ ok: r.ok, status: r.status, text });
      })
      .catch((e) => sendResponse({ ok: false, error: String(e) }));
    return true;
  }
  if (msg && msg.type === 'open-collect') {
    openCollect();
    sendResponse({ ok: true });
    return false;
  }
  if (msg && msg.type === 'open-timeline') {
    openTimeline(msg.mid);
    sendResponse({ ok: true });
    return false;
  }
  return false;
});

chrome.action.onClicked.addListener((tab) => {
  if (!tab || !tab.id) {
    openCollect();
    return;
  }
  // 视频页有评论面板 → 开关面板；其他页面（如动态页）没有 → 打开收藏管理页
  chrome.tabs.sendMessage(tab.id, { type: 'toggle-panel' })
    .then(() => {})
    .catch(() => openCollect());
});
