// 入口：识别视频、挂面板、注入「最早」tab、监听 SPA 路由
(function () {
  'use strict';

  if (window.__BCS_LOADED__) return;
  window.__BCS_LOADED__ = true;

  var panel = new BiliPanel.CommentPanel();
  var injector = new BiliPanel.TabInjector(function () {
    panel.open('asc');
  });

  var currentBvid = null;
  var lastHref = location.href;

  function parseBvid() {
    var m = location.pathname.match(/\/video\/(BV[0-9A-Za-z]+)/);
    if (m) return m[1];
    try {
      var q = new URLSearchParams(location.search);
      var b = q.get('bvid');
      if (b && /^BV[0-9A-Za-z]+$/.test(b)) return b;
    } catch (e) { /* ignore */ }
    return null;
  }

  function boot() {
    var bvid = parseBvid();
    if (!bvid) return;
    if (bvid === currentBvid) return;
    currentBvid = bvid;
    panel.setVideo(bvid);
    injector.mount();
  }

  try {
    chrome.runtime.onMessage.addListener(function (msg) {
      if (msg && msg.type === 'toggle-panel') panel.toggle();
    });
  } catch (e) { /* ignore */ }

  boot();

  setInterval(function () {
    if (location.href !== lastHref) {
      lastHref = location.href;
      setTimeout(boot, 350);
    }
  }, 800);
})();
