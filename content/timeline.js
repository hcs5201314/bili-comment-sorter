/**
 * 动态时间线 —— 空间动态页抓取器
 *
 * 在 UP 主的空间动态页注入「从最早看」按钮，点击后在本页上下文
 * 逐页翻完 TA 的全部动态（游标分页），存进 chrome.storage.local，
 * 然后打开扩展的时间线页面按时间正序展示。
 *
 * 之所以在页面里抓而不在扩展页抓：fetch 的 Referer / Origin / Cookie
 * 由页面天然带对，能绕开 B 站对匿名请求的 412 风控。
 */
(function () {
  'use strict';
  if (window.__BCS_TIMELINE__) return;
  window.__BCS_TIMELINE__ = true;

  var FAB_ID = 'bcs-tl-fab';
  var BOX_ID = 'bcs-tl-progress';
  var PAGE_GAP = 1400;          // 每页间隔，防风控
  var RETRY_CODES = [-352, -412, -799, -509];
  var KEY_PREFIX = 'bcs_tl_';

  var state = {
    mid: '',
    name: '',
    face: '',
    items: [],
    seen: {},
    offset: '',
    page: 0,
    done: false,
    running: false,
    aborted: false
  };

  function sleep(ms) {
    return new Promise(function (r) { setTimeout(r, ms); });
  }

  function getMid() {
    var m = location.pathname.match(/^\/(\d+)\/dynamic/);
    if (m) return m[1];
    m = location.pathname.match(/^\/(\d+)/);
    return m ? m[1] : '';
  }

  function keyOf(mid) {
    return KEY_PREFIX + mid;
  }

  /* ---------------- 按钮 ---------------- */

  function mkButton() {
    if (document.getElementById(FAB_ID)) return;
    var btn = document.createElement('button');
    btn.id = FAB_ID;
    btn.type = 'button';
    btn.title = '从最早的一条动态开始看';
    btn.textContent = '🕐';
    btn.style.cssText = [
      'position:fixed', 'right:20px', 'bottom:76px', 'width:46px', 'height:46px',
      'border-radius:50%', 'border:none', 'cursor:pointer', 'z-index:2147483645',
      'background:#fb7299', 'color:#fff', 'font-size:20px', 'line-height:46px',
      'box-shadow:0 4px 14px rgba(251,114,153,.5)', 'padding:0',
      'transition:transform .18s'
    ].join(';');
    btn.addEventListener('mouseenter', function () { btn.style.transform = 'scale(1.06)'; });
    btn.addEventListener('mouseleave', function () { btn.style.transform = ''; });
    btn.addEventListener('click', function () {
      if (state.running) return;
      start();
    });
    document.documentElement.appendChild(btn);
  }

  /* ---------------- 进度浮层 ---------------- */

  function progressEl() {
    var box = document.getElementById(BOX_ID);
    if (box) return box;
    box = document.createElement('div');
    box.id = BOX_ID;
    box.style.cssText = [
      'position:fixed', 'right:20px', 'bottom:132px', 'width:250px',
      'background:#fff', 'border-radius:12px', 'padding:12px 14px',
      'box-shadow:0 8px 26px rgba(0,0,0,.18)', 'z-index:2147483646',
      'font:12px/1.6 -apple-system,"Segoe UI","Microsoft YaHei",sans-serif',
      'color:#18191c', 'display:none'
    ].join(';');
    document.documentElement.appendChild(box);
    return box;
  }

  function showProgress(text, extra) {
    var box = progressEl();
    box.style.display = 'block';
    box.innerHTML =
      '<div style="font-weight:700;margin-bottom:6px">🕐 正在抓取全部动态</div>' +
      '<div style="color:#61666d">' + text + '</div>' +
      (extra ? '<div style="color:#9499a0;margin-top:4px">' + extra + '</div>' : '') +
      '<div style="margin-top:8px"><a href="javascript:void 0" id="bcs-tl-cancel" style="color:#d0302f">取消</a></div>';
    var c = box.querySelector('#bcs-tl-cancel');
    if (c) c.onclick = function () { state.aborted = true; };
  }

  function hideProgress() {
    var box = document.getElementById(BOX_ID);
    if (box) box.style.display = 'none';
  }

  /* ---------------- 抓取 ---------------- */

  function pickStats(m) {
    var st = (m && m.module_stat) || {};
    return {
      like: (st.like && st.like.count) || 0,
      comment: (st.comment && st.comment.count) || 0,
      forward: (st.forward && st.forward.count) || 0
    };
  }

  function parseItem(it) {
    if (!it || !it.id_str) return null;
    var mods = it.modules || {};
    var author = mods.module_author || {};
    var dyn = mods.module_dynamic || {};
    var major = dyn.major || {};
    var desc = dyn.desc || {};
    var images = [];
    if (major.draw && major.draw.items) {
      major.draw.items.forEach(function (g) {
        if (g && g.src) images.push(g.src);
      });
    }
    var video = null;
    if (major.archive) {
      video = { title: major.archive.title || '', cover: major.archive.cover || '', bvid: major.archive.bvid || '' };
    }
    return {
      did: String(it.id_str),
      type: it.type || '',
      ts: (author.pub_ts || 0) * 1000,
      timeText: author.pub_time || '',
      author: author.name || '',
      face: author.face || '',
      text: (desc.text || '').trim(),
      images: images.slice(0, 9),
      video: video,
      stats: pickStats(mods),
      origin: (major.type === 'MAJOR_TYPE_OPUS' && major.opus) ? (major.opus.title || '') : ''
    };
  }

  var keysCache = null;

  async function getKeys() {
    if (keysCache) return keysCache;
    keysCache = await BiliWbi.getWbiKeys();
    return keysCache;
  }

  async function fetchPage(offset) {
    var keys = await getKeys();
    var params = {
      host_mid: state.mid,
      features: 'itemOpusStyle',
      timezone_offset: -480,
      platform: 'web'
    };
    if (offset) params.offset = offset;
    var q = BiliWbi.encWbi(params, keys.img, keys.sub);
    var res = await fetch('https://api.bilibili.com/x/polymer/web-dynamic/v1/feed/space?' + q, { credentials: 'include' });
    return await res.json();
  }

  async function ensureLogin() {
    try {
      var r = await fetch('https://api.bilibili.com/x/web-interface/nav', { credentials: 'include' });
      var j = await r.json();
      return !!(j && j.data && j.data.isLogin);
    } catch (e) {
      return true;
    }
  }

  async function run() {
    state.running = true;
    state.aborted = false;
    if (!state.page) {
      state.items = [];
      state.seen = {};
      state.offset = '';
      state.page = 0;
      state.done = false;
    }

    if (!(await ensureLogin())) {
      showProgress('还没登录 B 站，抓不到完整动态',
        '请先登录 www.bilibili.com，刷新这个页面后再点 🕐');
      await sleep(6000);
      hideProgress();
      state.running = false;
      return;
    }

    var retry = 0;
    while (!state.aborted) {
      var j;
      try {
        j = await fetchPage(state.offset);
      } catch (e) {
        j = { code: -1 };
      }
      if (state.aborted) break;

      if (j.code !== 0 || !j.data) {
        if (RETRY_CODES.indexOf(j.code) >= 0 && retry < 3) {
          retry++;
          showProgress('被限速了，' + (retry) + '/3，等待 8 秒后重试…',
            '已抓到 ' + state.items.length + ' 条');
          await sleep(8000);
          continue;
        }
        var why = j.code === -352 || j.code === -412
          ? '被 B 站风控拦了，请刷新页面、确认已登录后，点 🕐 再试'
          : '接口返回 code=' + j.code + (j.message ? '（' + j.message + '）' : '');
        showProgress('抓取中断：' + why,
          '已抓到的 ' + state.items.length + ' 条已保存，点 🕐 可以接着抓');
        await save(false);
        await sleep(9000);
        hideProgress();
        state.running = false;
        return;
      }
      retry = 0;

      var data = j.data;
      var list = data.items || [];
      var added = 0;
      for (var i = 0; i < list.length; i++) {
        var rec = parseItem(list[i]);
        if (!rec || state.seen[rec.did]) continue;
        state.seen[rec.did] = 1;
        state.items.push(rec);
        added++;
      }
      state.page++;

      if (state.page === 1) {
        var a0 = list[0] && list[0].modules && list[0].modules.module_author;
        if (a0) { state.name = a0.name || ''; state.face = a0.face || ''; }
      }

      showProgress(
        '第 ' + state.page + ' 页 · 已抓到 ' + state.items.length + ' 条',
        state.done ? '' : '抓取期间请让这个标签页保持在前台（切到后台浏览器会降频，翻页会变慢）'
      );

      // 每 5 页落一次盘，防中途关页丢数据
      if (state.page % 5 === 0) {
        await save(false);
      }

      if (!data.has_more) {
        state.done = true;
        break;
      }
      state.offset = data.offset || '';
      if (!state.offset) { state.done = true; break; }

      await sleep(PAGE_GAP + Math.random() * 500);
    }

    if (state.aborted) {
      await save(false);
      hideProgress();
      state.running = false;
      return;
    }

    await save(true);
    hideProgress();
    state.running = false;

    try {
      chrome.runtime.sendMessage({ type: 'open-timeline', mid: state.mid });
    } catch (e) {}
  }

  function save(complete) {
    var payload = {
      mid: state.mid,
      name: state.name,
      face: state.face,
      items: state.items.slice().sort(function (a, b) { return a.ts - b.ts; }),
      offset: state.offset,
      page: state.page,
      complete: !!complete,
      fetchedAt: Date.now()
    };
    var obj = {};
    obj[keyOf(state.mid)] = payload;
    return new Promise(function (res) {
      try { chrome.storage.local.set(obj, res); } catch (e) { res(); }
    });
  }

  async function start() {
    state.mid = getMid();
    if (!state.mid) return;
    if (state.running) return;

    // 已有完整缓存：直接打开时间线
    var cached = await new Promise(function (res) {
      try { chrome.storage.local.get([keyOf(state.mid)], res); } catch (e) { res({}); }
    });
    var prev = cached[keyOf(state.mid)];
    if (prev && prev.complete && prev.items && prev.items.length) {
      try { chrome.runtime.sendMessage({ type: 'open-timeline', mid: state.mid }); } catch (e) {}
      return;
    }

    // 有部分缓存：接着上次的游标抓
    if (prev && prev.items && prev.items.length) {
      state.items = prev.items.slice();
      state.items.forEach(function (it) { state.seen[it.did] = 1; });
      state.name = prev.name || '';
      state.face = prev.face || '';
      state.offset = prev.offset || '';
      state.page = prev.page || 0;
    }

    if (!confirm('要抓取这个 UP 的全部动态吗？\n\n条数多的话需要几分钟，抓取期间请让这个标签页保持在前台，别切走（切到后台浏览器会降频，翻页会变得很慢）。\n\n抓完会自动打开时间线。')) {
      return;
    }
    run();
  }

  /* ---------------- 启动 ---------------- */

  function boot() {
    if (!/^\/(\d+)\/dynamic/.test(location.pathname)) return;
    mkButton();
  }

  setInterval(function () {
    if (!document.getElementById(FAB_ID)) boot();
  }, 1500);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
