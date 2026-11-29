// UI 层：悬浮面板 + 评论区「最早」tab 注入
(function (global) {
  'use strict';

  var ICON_CLOCK =
    '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" ' +
    'stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<circle cx="12" cy="12" r="9"></circle><path d="M12 7v5l3 2"></path></svg>';

  var STYLE = `
:host {
  all: initial;
  position: fixed;
  inset: 0;
  z-index: 2147483646;
  pointer-events: none;
  --bcs-bg: #ffffff;
  --bcs-bg2: #f6f7f8;
  --bcs-text: #18191c;
  --bcs-sub: #9499a0;
  --bcs-line: #e9eaec;
  --bcs-accent: #00aeec;
  --bcs-accent-weak: rgba(0, 174, 236, .10);
  --bcs-danger: #f25d8e;
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", "Segoe UI", sans-serif;
}
:host(.dark) {
  --bcs-bg: #1e1e20;
  --bcs-bg2: #29292c;
  --bcs-text: #e3e5e7;
  --bcs-sub: #8a8f99;
  --bcs-line: #33353a;
  --bcs-accent-weak: rgba(0, 174, 236, .16);
}
* { box-sizing: border-box; }
button { font-family: inherit; }

.bcs-fab {
  position: absolute;
  right: 20px;
  bottom: 96px;
  width: 46px;
  height: 46px;
  border-radius: 50%;
  background: var(--bcs-accent);
  color: #fff;
  display: flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  pointer-events: auto;
  box-shadow: 0 6px 20px rgba(0, 174, 236, .42);
  transition: transform .18s ease, opacity .18s ease;
  border: none;
}
.bcs-fab:hover { transform: scale(1.07); }
.bcs-fab.hidden { opacity: 0; pointer-events: none; transform: scale(.8); }

.bcs-panel {
  position: absolute;
  top: 0;
  right: 0;
  bottom: 0;
  width: min(480px, 94vw);
  display: flex;
  flex-direction: column;
  background: var(--bcs-bg);
  color: var(--bcs-text);
  border-left: 1px solid var(--bcs-line);
  box-shadow: -12px 0 40px rgba(0, 0, 0, .22);
  transform: translateX(103%);
  transition: transform .24s cubic-bezier(.2, .7, .3, 1);
  pointer-events: auto;
}
.bcs-panel.open { transform: translateX(0); }

.bcs-head {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 16px 10px;
}
.bcs-brand {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 15px;
  font-weight: 700;
  color: var(--bcs-text);
}
.bcs-brand svg { color: var(--bcs-accent); }
.bcs-head-btns { display: flex; gap: 4px; }
.bcs-btn {
  width: 30px;
  height: 30px;
  border: none;
  border-radius: 8px;
  background: transparent;
  color: var(--bcs-sub);
  font-size: 16px;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}
.bcs-btn:hover { background: var(--bcs-bg2); color: var(--bcs-text); }

.bcs-toolbar { flex: none; padding: 0 16px 10px; }
.bcs-seg {
  display: flex;
  background: var(--bcs-bg2);
  border-radius: 9px;
  padding: 3px;
  gap: 3px;
}
.bcs-seg-btn {
  flex: 1;
  border: none;
  background: transparent;
  color: var(--bcs-sub);
  font-size: 13px;
  font-weight: 600;
  padding: 7px 0;
  border-radius: 7px;
  cursor: pointer;
  transition: background .15s, color .15s;
  white-space: nowrap;
}
.bcs-seg-btn.active {
  background: var(--bcs-bg);
  color: var(--bcs-accent);
  box-shadow: 0 1px 4px rgba(0, 0, 0, .12);
}

.bcs-search-wrap { flex: none; padding: 0 16px 10px; }
.bcs-search {
  width: 100%;
  height: 34px;
  border: 1px solid var(--bcs-line);
  border-radius: 8px;
  background: var(--bcs-bg2);
  color: var(--bcs-text);
  padding: 0 12px;
  font-size: 13px;
  outline: none;
}
.bcs-search:focus { border-color: var(--bcs-accent); }
.bcs-search::placeholder { color: var(--bcs-sub); }

.bcs-status {
  flex: none;
  padding: 0 16px 10px;
}
.bcs-progress {
  height: 3px;
  border-radius: 2px;
  background: var(--bcs-bg2);
  overflow: hidden;
  margin-bottom: 6px;
}
.bcs-progress > i {
  display: block;
  height: 100%;
  width: 0%;
  background: var(--bcs-accent);
  border-radius: 2px;
  transition: width .25s ease;
}
.bcs-statustext {
  font-size: 12px;
  color: var(--bcs-sub);
  line-height: 1.5;
}
.bcs-statustext.error { color: var(--bcs-danger); }

.bcs-list {
  flex: 1;
  overflow-y: auto;
  overflow-x: hidden;
  scrollbar-width: thin;
}
.bcs-list::-webkit-scrollbar { width: 8px; }
.bcs-list::-webkit-scrollbar-thumb {
  background: var(--bcs-line);
  border-radius: 4px;
}

.bcs-item {
  display: flex;
  gap: 10px;
  padding: 12px 16px;
  border-bottom: 1px solid var(--bcs-line);
  content-visibility: auto;
  contain-intrinsic-size: auto 96px;
  position: relative;
}
.bcs-cfav {
  position: absolute;
  right: 10px;
  top: 10px;
  width: 26px;
  height: 26px;
  border: none;
  border-radius: 50%;
  background: transparent;
  color: var(--bcs-sub);
  font-size: 16px;
  line-height: 1;
  cursor: pointer;
  opacity: .55;
  transition: .15s;
}
.bcs-cfav:hover { opacity: 1; background: var(--bcs-bg2); }
.bcs-cfav.on { color: #ffb300; opacity: 1; }
.bcs-favpop {
  position: fixed;
  z-index: 2147483647;
  width: 268px;
  padding: 12px;
  border-radius: 10px;
  background: var(--bcs-bg);
  border: 1px solid var(--bcs-line);
  box-shadow: 0 10px 30px rgba(0,0,0,.18);
  font-size: 12px;
  color: var(--bcs-text);
}
.bcs-favpop h4 { margin: 0 0 8px; font-size: 13px; }
.bcs-favpop .row { display: flex; gap: 6px; margin-bottom: 8px; }
.bcs-favpop select, .bcs-favpop input {
  flex: 1;
  min-width: 0;
  height: 30px;
  padding: 0 8px;
  border-radius: 6px;
  border: 1px solid var(--bcs-line);
  background: var(--bcs-bg2);
  color: var(--bcs-text);
  font-size: 12px;
  outline: none;
}
.bcs-favpop .btns { display: flex; gap: 8px; justify-content: flex-end; }
.bcs-favpop .btns button {
  height: 28px;
  padding: 0 12px;
  border-radius: 6px;
  border: 1px solid var(--bcs-line);
  background: var(--bcs-bg2);
  color: var(--bcs-text);
  cursor: pointer;
  font-size: 12px;
}
.bcs-favpop .btns .ok { background: var(--bcs-brand); border-color: var(--bcs-brand); color: #fff; }
.bcs-avatar {
  width: 36px;
  height: 36px;
  border-radius: 50%;
  flex: none;
  object-fit: cover;
  background: var(--bcs-bg2);
}
.bcs-main { flex: 1; min-width: 0; }
.bcs-meta {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 12px;
  color: var(--bcs-sub);
}
.bcs-name {
  color: var(--bcs-text);
  font-weight: 600;
  font-size: 13px;
  max-width: 45%;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.bcs-up {
  font-size: 10px;
  font-weight: 700;
  color: #fff;
  background: var(--bcs-accent);
  border-radius: 3px;
  padding: 0 3px;
  line-height: 14px;
}
.bcs-time { font-variant-numeric: tabular-nums; }
.bcs-like { margin-left: auto; }
.bcs-text {
  margin-top: 4px;
  font-size: 14px;
  line-height: 1.55;
  white-space: pre-wrap;
  word-break: break-word;
  color: var(--bcs-text);
}
.bcs-pics { display: flex; gap: 6px; margin-top: 6px; flex-wrap: wrap; }
.bcs-pics img {
  width: 76px;
  height: 76px;
  object-fit: cover;
  border-radius: 6px;
  border: 1px solid var(--bcs-line);
}
.bcs-empty {
  padding: 48px 24px;
  text-align: center;
  color: var(--bcs-sub);
  font-size: 13px;
  line-height: 1.8;
}

.bcs-foot {
  flex: none;
  padding: 10px 16px 14px;
  border-top: 1px solid var(--bcs-line);
  display: flex;
  gap: 8px;
}
.bcs-faventry {
  flex: 0 0 auto;
  height: 38px;
  padding: 0 14px;
  border: none;
  border-radius: 9px;
  background: var(--bcs-bg2);
  color: var(--bcs-fg);
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}
.bcs-faventry:hover { color: #ffb300; }
.bcs-more {
  flex: 1;
  height: 38px;
  border: none;
  border-radius: 9px;
  background: var(--bcs-accent-weak);
  color: var(--bcs-accent);
  font-size: 13px;
  font-weight: 700;
  cursor: pointer;
}
.bcs-more:hover { filter: brightness(.97); }
.bcs-more:disabled { color: var(--bcs-sub); background: var(--bcs-bg2); cursor: default; }
`;

  var TAB_STYLE = `
#bcs-early-tab {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: 16px;
  cursor: pointer;
  color: #00aeec;
  font-weight: 600;
  user-select: none;
  white-space: nowrap;
}
#bcs-early-tab:hover { opacity: .78; }
#bcs-early-tab::before {
  content: "";
  width: 12px;
  height: 12px;
  border: 2px solid currentColor;
  border-radius: 50%;
  box-sizing: border-box;
}
`;

  function pad2(n) { return n < 10 ? '0' + n : '' + n; }

  function fmtTime(ts) {
    if (!ts) return '';
    var d = new Date(ts * 1000);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) +
      ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function fmtNum(n) {
    n = Number(n) || 0;
    if (n >= 10000) return (n / 10000).toFixed(1).replace(/\.0$/, '') + '万';
    return String(n);
  }

  function dedupe(items) {
    var seen = new Set();
    var out = [];
    for (var i = 0; i < items.length; i++) {
      var c = items[i];
      if (!c || seen.has(c.rpid)) continue;
      seen.add(c.rpid);
      out.push(c);
    }
    return out;
  }

  function isDarkPage() {
    var html = document.documentElement;
    var attr = (html.getAttribute('data-theme') || '').toLowerCase();
    if (attr === 'dark') return true;
    if (html.classList.contains('dark') || html.classList.contains('bili-dark')) return true;
    try {
      return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    } catch (e) { return false; }
  }

  // ---------------- 面板 ----------------

  function CommentPanel() {
    this.state = {
      open: false,
      bvid: null,
      info: null,
      source: null,
      items: [],
      seen: new Set(),
      count: 0,
      channel: null,
      loading: false,
      done: false,
      error: null,
      order: 'asc',
      keyword: '',
      cache: null
    };
    this._saveTimer = null;
    this._fillTimer = null;
    this._searchTimer = null;
    this._mounted = false;
    this.favRpids = new Set();
    this.mount();
  }

  CommentPanel.prototype.mount = function () {
    if (this._mounted) return;
    this._mounted = true;

    var host = document.createElement('div');
    host.id = 'bili-comment-sorter-host';
    var shadow = host.attachShadow({ mode: 'open' });

    var style = document.createElement('style');
    style.textContent = STYLE;

    var wrap = document.createElement('div');
    wrap.innerHTML =
      '<button class="bcs-fab" title="B站评论时间机器">' + ICON_CLOCK + '</button>' +
      '<aside class="bcs-panel">' +
      '  <header class="bcs-head">' +
      '    <div class="bcs-brand">' + ICON_CLOCK + '<span>评论时间机器</span></div>' +
      '    <div class="bcs-head-btns">' +
      '      <button class="bcs-btn bcs-refresh" title="重新抓取">↻</button>' +
      '      <button class="bcs-btn bcs-close" title="关闭">✕</button>' +
      '    </div>' +
      '  </header>' +
      '  <div class="bcs-toolbar">' +
      '    <div class="bcs-seg">' +
      '      <button data-order="asc" class="bcs-seg-btn active">最早 → 最新</button>' +
      '      <button data-order="desc" class="bcs-seg-btn">最新 → 最早</button>' +
      '    </div>' +
      '  </div>' +
      '  <div class="bcs-search-wrap">' +
      '    <input class="bcs-search" type="search" placeholder="搜索评论内容 / 昵称">' +
      '  </div>' +
      '  <div class="bcs-status">' +
      '    <div class="bcs-progress"><i></i></div>' +
      '    <div class="bcs-statustext">准备中…</div>' +
      '  </div>' +
      '  <div class="bcs-list"></div>' +
      '  <footer class="bcs-foot">' +
      '    <button class="bcs-faventry" title="打开动态收藏夹">★ 收藏</button>' +
      '    <button class="bcs-more">加载更多</button>' +
      '  </footer>' +
      '</aside>';

    shadow.appendChild(style);
    shadow.appendChild(wrap);
    document.documentElement.appendChild(host);

    this.host = host;
    this.el = {
      fab: wrap.querySelector('.bcs-fab'),
      panel: wrap.querySelector('.bcs-panel'),
      list: wrap.querySelector('.bcs-list'),
      status: wrap.querySelector('.bcs-statustext'),
      progress: wrap.querySelector('.bcs-progress > i'),
      more: wrap.querySelector('.bcs-more'),
      faventry: wrap.querySelector('.bcs-faventry'),
      search: wrap.querySelector('.bcs-search'),
      refresh: wrap.querySelector('.bcs-refresh'),
      close: wrap.querySelector('.bcs-close'),
      segBtns: wrap.querySelectorAll('.bcs-seg-btn')
    };

    var self = this;
    this.el.fab.addEventListener('click', function () { self.open(); });
    this.el.close.addEventListener('click', function () { self.close(); });
    this.el.refresh.addEventListener('click', function () { self.refresh(); });
    this.el.more.addEventListener('click', function () { self.loadMore(); });
    this.el.faventry.addEventListener('click', function () {
      try { chrome.runtime.sendMessage({ type: 'open-collect' }); } catch (e) { /* ignore */ }
    });

    this.el.segBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var order = btn.getAttribute('data-order');
        if (self.state.order === order) return;
        self.state.order = order;
        self.updateSeg();
        self.render();
      });
    });

    this.el.search.addEventListener('input', function () {
      clearTimeout(self._searchTimer);
      self._searchTimer = setTimeout(function () {
        self.state.keyword = self.el.search.value;
        self.render();
      }, 160);
    });

    this.el.list.addEventListener('scroll', function () {
      var el = self.el.list;
      if (el.scrollTop + el.clientHeight >= el.scrollHeight - 260) {
        self.loadMore();
      }
    });

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && self.state.open) self.close();
    });

    try {
      var mq = window.matchMedia('(prefers-color-scheme: dark)');
      if (mq && mq.addEventListener) mq.addEventListener('change', function () { self.applyTheme(); });
    } catch (e) { /* ignore */ }

    new MutationObserver(function () { self.applyTheme(); })
      .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class'] });

    this.applyTheme();
  };

  CommentPanel.prototype.applyTheme = function () {
    if (!this.host) return;
    this.host.classList.toggle('dark', isDarkPage());
  };

  CommentPanel.prototype.setVideo = function (bvid) {
    if (!bvid || this.state.bvid === bvid) return;
    this.state = {
      open: this.state.open,
      bvid: bvid,
      info: null,
      source: null,
      items: [],
      seen: new Set(),
      count: 0,
      channel: null,
      loading: false,
      done: false,
      error: null,
      order: this.state.order,
      keyword: '',
      cache: null
    };
    clearTimeout(this._saveTimer);
    clearTimeout(this._fillTimer);
    this.favRpids = new Set();
    var self = this;
    if (global.BiliFav) {
      global.BiliFav.listComments().then(function (list) {
        self.favRpids = new Set(list.map(function (c) { return String(c.rpid); }));
        self.refreshFavMarks();
      }).catch(function () { /* ignore */ });
    }
    if (this.el) {
      this.el.list.replaceChildren();
      this.el.search.value = '';
      this.el.status.textContent = '准备中…';
      this.el.status.classList.remove('error');
      this.el.progress.style.width = '0%';
    }
    if (this.state.open) this.ensureLoaded();
  };

  CommentPanel.prototype.open = function (order) {
    if (!this.el) return;
    if (order) this.state.order = order;
    this.state.open = true;
    this.applyTheme();
    this.el.panel.classList.add('open');
    this.el.fab.classList.add('hidden');
    this.updateSeg();
    this.ensureLoaded();
  };

  CommentPanel.prototype.close = function () {
    if (!this.el) return;
    this.state.open = false;
    this.el.panel.classList.remove('open');
    this.el.fab.classList.remove('hidden');
  };

  CommentPanel.prototype.toggle = function () {
    if (this.state.open) this.close();
    else this.open();
  };

  CommentPanel.prototype.refresh = function () {
    var st = this.state;
    if (!st.bvid) return;
    if (st.source) st.source.done = true;
    st.source = null;
    st.items = [];
    st.seen = new Set();
    st.done = false;
    st.error = null;
    st.count = 0;
    st.cache = null;
    clearTimeout(this._saveTimer);
    if (this.el) {
      this.el.list.replaceChildren();
      this.el.search.value = '';
      this.el.status.classList.remove('error');
    }
    if (st.bvid) BiliStore.del(st.bvid);
    this.updateStatus('重新抓取中…');
    this.startLoad(null);
  };

  CommentPanel.prototype.ensureLoaded = async function () {
    var st = this.state;
    if (!st.bvid || st.loading || st.source) return;
    st.loading = true;
    st.error = null;
    this.updateStatus('正在获取视频信息…');
    try {
      if (!st.info) {
        st.info = await BiliApi.getVideoInfo(st.bvid);
        st.count = st.info.replyCount || 0;
      }
      var cached = await BiliStore.get(st.bvid);
      st.loading = false;
      if (cached && cached.items && cached.items.length) {
        this.restoreCache(cached);
        return;
      }
      await this.startLoad(null);
    } catch (e) {
      st.loading = false;
      st.error = e;
      this.updateStatus();
    }
  };

  CommentPanel.prototype.restoreCache = function (c) {
    var st = this.state;
    st.items = c.items || [];
    st.count = c.count || st.items.length;
    st.channel = c.channel || 'reply';
    st.done = !!c.done;
    st.cache = c;
    st.seen = new Set(st.items.map(function (x) { return x.rpid; }));

    if (c.channel === 'reply' && c.page && c.direction) {
      var src = new BiliApi.CommentSource(st.info.aid, { interval: 460 });
      src.channel = 'reply';
      src.count = st.count;
      src.page = c.page;
      src.direction = c.direction;
      src.done = st.done;
      src.firstPage = null;
      st.source = src;
    } else {
      st.done = true;
      st.source = null;
    }

    this.render();
    this.updateStatus();
  };

  CommentPanel.prototype.startLoad = async function (resume) {
    var st = this.state;
    if (!st.info) return;
    st.loading = true;
    st.error = null;
    st.done = false;

    var src = new BiliApi.CommentSource(st.info.aid, { interval: 460 });
    try {
      if (resume && resume.channel === 'reply') {
        src.channel = 'reply';
        src.count = st.count;
        src.page = resume.page;
        src.direction = resume.direction;
        src.done = !!resume.done;
      } else {
        var info = await src.init();
        st.count = info.count || st.count;
        st.channel = info.channel;
        if (info.channel === 'reply' && !info.count && (st.info.replyCount || 0) > 0) {
          st.source = src;
          st.done = true;
          st.loading = false;
          st.error = new Error('未获取到评论：B 站需要登录后才能查看完整评论。请确认已登录 B 站，再点右上角 ↻ 重试。');
          this.updateStatus();
          return;
        }
      }
    } catch (e) {
      st.loading = false;
      st.error = e;
      this.updateStatus();
      return;
    }

    st.source = src;
    st.loading = false;
    if (src.done) {
      this.updateStatus();
      return;
    }
    await this.loadMore();
  };

  CommentPanel.prototype.loadMore = async function () {
    var st = this.state;
    if (!st.source || st.loading || st.done) return;
    st.loading = true;
    st.error = null;
    this.updateStatus('正在翻页…');

    try {
      var batch = await st.source.next();

      if (st.source.channel === 'wbi') {
        st.items = BiliApi.sortAsc(dedupe(st.items.concat(batch)));
        st.seen = new Set(st.items.map(function (x) { return x.rpid; }));
        this.render();
      } else {
        var fresh = [];
        for (var i = 0; i < batch.length; i++) {
          var c = batch[i];
          if (st.seen.has(c.rpid)) continue;
          st.seen.add(c.rpid);
          fresh.push(c);
        }
        st.items = st.items.concat(fresh);
        if (!st.keyword && st.order === 'asc') {
          this.appendItems(fresh);
        } else {
          this.render();
        }
      }

      st.done = st.source.done;
      st.channel = st.source.channel;
      st.loading = false;
      this.updateStatus();
      this.saveCache();
      this.maybeFill();
    } catch (e) {
      st.loading = false;
      st.error = e;
      this.updateStatus();
    }
  };

  CommentPanel.prototype.maybeFill = function () {
    var self = this;
    var st = this.state;
    if (!st.open || st.loading || st.done || !st.source) return;
    var el = this.el.list;
    if (el.scrollHeight <= el.clientHeight + 140) {
      if (this._fillTimer) return;
      this._fillTimer = setTimeout(function () {
        self._fillTimer = null;
        self.loadMore();
      }, 150);
    }
  };

  CommentPanel.prototype.appendItems = function (fresh) {
    if (!this.el) return;
    var frag = document.createDocumentFragment();
    for (var i = 0; i < fresh.length; i++) frag.appendChild(this.itemEl(fresh[i]));
    if (!this.el.list.querySelector('.bcs-item')) this.el.list.replaceChildren(frag);
    else this.el.list.appendChild(frag);
  };

  CommentPanel.prototype.itemEl = function (c) {
    var member = c.member || {};
    var content = c.content || {};
    var info = this.state.info || {};

    var item = document.createElement('article');
    item.className = 'bcs-item';

    var avatar = document.createElement('img');
    avatar.className = 'bcs-avatar';
    avatar.loading = 'lazy';
    avatar.referrerPolicy = 'no-referrer';
    avatar.alt = '';
    if (member.face) avatar.src = member.face;
    avatar.addEventListener('error', function () { avatar.style.visibility = 'hidden'; });
    item.appendChild(avatar);

    var main = document.createElement('div');
    main.className = 'bcs-main';

    var meta = document.createElement('div');
    meta.className = 'bcs-meta';

    var name = document.createElement('span');
    name.className = 'bcs-name';
    name.textContent = member.uname || '匿名用户';
    name.title = member.uname || '';
    meta.appendChild(name);

    if (info.ownerMid && member.mid === info.ownerMid) {
      var up = document.createElement('span');
      up.className = 'bcs-up';
      up.textContent = 'UP';
      meta.appendChild(up);
    }

    var time = document.createElement('span');
    time.className = 'bcs-time';
    time.textContent = fmtTime(c.ctime);
    meta.appendChild(time);

    if (c.floor) {
      var floor = document.createElement('span');
      floor.className = 'bcs-floor';
      floor.textContent = '#' + c.floor;
      meta.appendChild(floor);
    }

    var like = document.createElement('span');
    like.className = 'bcs-like';
    like.textContent = '👍 ' + fmtNum(c.like);
    meta.appendChild(like);

    main.appendChild(meta);

    var text = document.createElement('div');
    text.className = 'bcs-text';
    text.textContent = content.message || '';
    main.appendChild(text);

    if (content.pictures && content.pictures.length) {
      var pics = document.createElement('div');
      pics.className = 'bcs-pics';
      content.pictures.slice(0, 3).forEach(function (p) {
        if (!p || !p.img_src) return;
        var img = document.createElement('img');
        img.loading = 'lazy';
        img.referrerPolicy = 'no-referrer';
        img.src = p.img_src;
        pics.appendChild(img);
      });
      if (pics.children.length) main.appendChild(pics);
    }

    item.appendChild(main);

    var self = this;
    var favBtn = document.createElement('button');
    favBtn.type = 'button';
    favBtn.className = 'bcs-cfav';
    favBtn.title = '收藏这条评论';
    favBtn.dataset.rpid = String(c.rpid);
    favBtn.textContent = this.favRpids.has(String(c.rpid)) ? '★' : '☆';
    if (this.favRpids.has(String(c.rpid))) favBtn.classList.add('on');
    favBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      var rpid = String(c.rpid);
      if (self.favRpids.has(rpid)) self.unfavComment(rpid);
      else self.openCommentFav(c, favBtn);
    });
    item.appendChild(favBtn);

    return item;
  };

  // 评论收藏浮层
  CommentPanel.prototype.ensureFavPop = function () {
    if (this._favPop) return this._favPop;
    var root = this.host && this.host.shadowRoot;
    if (!root) return null;
    var self = this;

    var pop = document.createElement('div');
    pop.className = 'bcs-favpop';
    pop.hidden = true;

    var h4 = document.createElement('h4');
    h4.textContent = '收藏这条评论';
    pop.appendChild(h4);

    var row1 = document.createElement('div');
    row1.className = 'row';
    var sel = document.createElement('select');
    row1.appendChild(sel);
    pop.appendChild(row1);

    var row2 = document.createElement('div');
    row2.className = 'row';
    var note = document.createElement('input');
    note.type = 'text';
    note.placeholder = '备注（可选）';
    note.maxLength = 100;
    row2.appendChild(note);
    pop.appendChild(row2);

    var btns = document.createElement('div');
    btns.className = 'btns';
    var cancel = document.createElement('button');
    cancel.type = 'button';
    cancel.className = 'cancel';
    cancel.textContent = '取消';
    var ok = document.createElement('button');
    ok.type = 'button';
    ok.className = 'ok';
    ok.textContent = '收藏';
    btns.appendChild(cancel);
    btns.appendChild(ok);
    pop.appendChild(btns);

    cancel.addEventListener('click', function () { pop.hidden = true; });
    ok.addEventListener('click', function () { self.commitCommentFav(sel.value, note.value); });

    root.appendChild(pop);
    this._favPop = pop;
    this._favSel = sel;
    this._favNote = note;
    return pop;
  };

  CommentPanel.prototype.openCommentFav = async function (c, btn) {
    var pop = this.ensureFavPop();
    if (!pop) return;
    this._favTarget = c;
    this._favBtn = btn;
    this._favNote.value = '';
    try {
      var folders = await BiliFav.listFolders();
      this._favSel.replaceChildren();
      // 默认按视频作者归夹，可手动改选
      var owner = (this.state.info && this.state.info.ownerName) || '';
      if (owner) {
        var auto = document.createElement('option');
        auto.value = '__auto__';
        auto.textContent = '按作者自动（' + owner + '）';
        auto.selected = true;
        this._favSel.appendChild(auto);
      }
      folders.forEach(function (f) {
        var opt = document.createElement('option');
        opt.value = f.id;
        opt.textContent = f.name;
        this._favSel.appendChild(opt);
      }, this);
    } catch (e) { /* ignore */ }

    var r = btn.getBoundingClientRect();
    var w = 268;
    var h = 160;
    var left = Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8));
    var top = r.bottom + 6;
    if (top + h > window.innerHeight) top = Math.max(8, r.top - h - 6);
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';
    pop.hidden = false;
  };

  CommentPanel.prototype.unfavComment = async function (rpid) {
    try {
      await BiliFav.deleteComment(String(rpid));
      this.favRpids.delete(String(rpid));
      this.refreshFavMarks();
      if (this._favPop) this._favPop.hidden = true;
    } catch (e) {
      if (this.el && this.el.status) this.el.status.textContent = '取消收藏失败：' + (e && e.message ? e.message : e);
    }
  };

  CommentPanel.prototype.commitCommentFav = async function (folderId, note) {
    var c = this._favTarget;
    var btn = this._favBtn;
    if (!c || !btn) return;
    var info = this.state.info || {};
    var member = c.member || {};
    var content = c.content || {};
    var bvid = this.state.bvid;
    var aid = info.aid || '';
    try {
      await BiliFav.saveCommentWithParent({
        rpid: String(c.rpid),
        key: aid ? ('av' + aid) : bvid,
        oidType: 'video',
        targetUrl: 'https://www.bilibili.com/video/' + bvid,
        targetTitle: info.title || '',
        targetAuthor: info.ownerName || '',
        targetAvatar: info.ownerFace || '',
        pubTime: info.pubdate || 0,
        targetTimeText: '',
        author: member.uname || '匿名用户',
        avatar: member.face || '',
        text: content.message || '',
        ctime: c.ctime || 0,
        like: c.like || 0,
        isUp: !!(info.ownerMid && member.mid === info.ownerMid),
        floor: c.floor || 0,
        folderId: folderId === '__auto__' ? null : (folderId || BiliFav.DEFAULT_FOLDER.id),
        autoFolder: folderId === '__auto__',
        note: note || ''
      });
      this.favRpids.add(String(c.rpid));
      this.refreshFavMarks();
      if (this._favPop) this._favPop.hidden = true;
    } catch (e) {
      if (this.el && this.el.status) {
        this.el.status.textContent = '收藏失败：' + (e && e.message ? e.message : e);
        this.el.status.classList.add('error');
      }
    }
  };

  CommentPanel.prototype.refreshFavMarks = function () {
    if (!this.el) return;
    var marks = this.el.list.querySelectorAll('.bcs-cfav');
    for (var i = 0; i < marks.length; i++) {
      var on = this.favRpids.has(String(marks[i].dataset.rpid || ''));
      marks[i].textContent = on ? '★' : '☆';
      marks[i].classList.toggle('on', on);
    }
  };

  CommentPanel.prototype.render = function () {
    if (!this.el) return;
    var st = this.state;
    var kw = (st.keyword || '').trim().toLowerCase();
    var arr = st.items;

    if (kw) {
      arr = arr.filter(function (c) {
        var name = (c.member && c.member.uname) || '';
        var msg = (c.content && c.content.message) || '';
        return name.toLowerCase().indexOf(kw) !== -1 || msg.toLowerCase().indexOf(kw) !== -1;
      });
    }

    if (st.order === 'desc') arr = arr.slice().reverse();

    if (!arr.length) {
      var empty = document.createElement('div');
      empty.className = 'bcs-empty';
      if (st.loading) empty.textContent = '正在加载评论…';
      else if (st.error) empty.textContent = '加载失败，点下方按钮重试';
      else if (kw) empty.textContent = '没有匹配的评论';
      else empty.textContent = '还没有加载到评论';
      this.el.list.replaceChildren(empty);
      return;
    }

    var frag = document.createDocumentFragment();
    for (var i = 0; i < arr.length; i++) frag.appendChild(this.itemEl(arr[i]));
    this.el.list.replaceChildren(frag);
  };

  CommentPanel.prototype.updateStatus = function (override) {
    if (!this.el) return;
    var st = this.state;
    var text = override || '';
    var isErr = false;

    if (st.error) {
      var e = st.error;
      if (BiliApi.isRateLimited(e)) {
        text = '被 B 站限流（' + e.code + '），已暂停。稍等一会儿点「加载更多」重试。';
      } else {
        text = e.message || '加载失败';
      }
      isErr = true;
    } else if (!text) {
      var loaded = st.items.length;
      var total = st.count || 0;
      var pct = total ? Math.min(100, Math.round(loaded / total * 100)) : 0;
      this.el.progress.style.width = pct + '%';

      if (st.loading) {
        text = '正在翻页… 已加载 ' + loaded + (total ? ' / ' + total : '') + ' 条';
      } else if (st.done) {
        text = '已加载 ' + loaded + (total ? ' / ' + total : '') + ' 条 · 全部加载完';
      } else {
        text = '已加载 ' + loaded + (total ? ' / ' + total : '') + ' 条 · 继续下滑加载更多';
      }
      if (st.channel === 'wbi') text += ' · 备用通道';
      if (st.cache && !st.source) text += ' · 本地缓存';
    }

    this.el.status.textContent = text;
    this.el.status.classList.toggle('error', isErr);

    if (this.el.more) {
      if (st.loading) {
        this.el.more.disabled = true;
        this.el.more.textContent = '加载中…';
      } else if (st.error) {
        this.el.more.disabled = false;
        this.el.more.textContent = '重试';
      } else if (st.done) {
        this.el.more.disabled = true;
        this.el.more.textContent = '已全部加载';
      } else if (st.cache && !st.source) {
        this.el.more.disabled = false;
        this.el.more.textContent = '重新抓取最新数据';
      } else {
        this.el.more.disabled = false;
        this.el.more.textContent = '加载更多';
      }
    }
  };

  CommentPanel.prototype.updateSeg = function () {
    if (!this.el) return;
    var order = this.state.order;
    this.el.segBtns.forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-order') === order);
    });
  };

  CommentPanel.prototype.saveCache = function () {
    var self = this;
    var st = this.state;
    if (!st.bvid || !st.items.length) return;
    clearTimeout(this._saveTimer);
    this._saveTimer = setTimeout(function () {
      var src = st.source;
      BiliStore.put(st.bvid, {
        items: st.items,
        count: st.count,
        channel: st.channel,
        done: st.done,
        page: src ? src.page : undefined,
        direction: src ? src.direction : undefined,
        at: Date.now()
      });
    }, 1200);
  };

  // ---------------- 「最早」tab 注入 ----------------

  function TabInjector(onClick) {
    this.onClick = onClick;
    this.timer = null;
    this.tab = null;
  }

  TabInjector.prototype.ensureStyle = function (root) {
    var doc = root === document ? document : null;
    if (doc) {
      if (document.getElementById('bcs-tab-style')) return;
      var style = document.createElement('style');
      style.id = 'bcs-tab-style';
      style.textContent = TAB_STYLE;
      document.head.appendChild(style);
      return;
    }
    if (root.querySelector && root.querySelector('style[data-bcs]')) return;
    var s = document.createElement('style');
    s.setAttribute('data-bcs', '1');
    s.textContent = TAB_STYLE;
    root.appendChild(s);
  };

  function shadowRootsUnder(host, maxDepth) {
    var out = [];
    function visit(root, depth) {
      if (!root || depth > maxDepth) return;
      var els;
      try { els = root.querySelectorAll('*'); } catch (e) { return; }
      for (var i = 0; i < els.length; i++) {
        var sr = els[i].shadowRoot;
        if (sr) { out.push(sr); visit(sr, depth + 1); }
      }
    }
    try {
      if (host && host.shadowRoot) { out.push(host.shadowRoot); visit(host.shadowRoot, 1); }
    } catch (e) { /* ignore */ }
    return out;
  }

  TabInjector.prototype.findBar = function () {
    var roots = [document];
    try {
      var bcs = document.querySelectorAll('bili-comments');
      for (var b = 0; b < bcs.length; b++) {
        var extra = shadowRootsUnder(bcs[b], 4);
        for (var k = 0; k < extra.length; k++) roots.push(extra[k]);
      }
    } catch (e) { /* ignore */ }

    for (var r = 0; r < roots.length; r++) {
      var root = roots[r];
      var nodes;
      try { nodes = root.querySelectorAll('bili-text-button, span, div, button, a, li'); } catch (e) { continue; }
      var hot = null, newest = null;
      for (var i = 0; i < nodes.length; i++) {
        var el = nodes[i];
        if (el.childElementCount) continue;
        var t = (el.textContent || '').trim();
        if (t === '最热' || t === '热门') hot = el;
        else if (t === '最新') newest = el;
      }
      if (newest && hot && newest.parentElement && newest.parentElement.contains(hot)) {
        return { root: root, group: newest.parentElement, newest: newest };
      }
    }
    return null;
  };

  TabInjector.prototype.tryInject = function () {
    if (this.tab && this.tab.isConnected) return;
    var found = this.findBar();
    if (!found) return;

    var self = this;
    var tab = document.createElement('span');
    tab.id = 'bcs-early-tab';
    tab.textContent = '最早';
    tab.title = '按发布时间从旧到新查看全部一级评论（B 站评论时间机器）';
    tab.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      self.onClick();
    });

    found.newest.insertAdjacentElement('afterend', tab);
    this.tab = tab;
    this.ensureStyle(found.root);
  };

  TabInjector.prototype.mount = function () {
    if (this.timer) clearInterval(this.timer);
    var self = this;
    this.tryInject();
    this.timer = setInterval(function () { self.tryInject(); }, 1600);
  };

  global.BiliPanel = {
    CommentPanel: CommentPanel,
    TabInjector: TabInjector
  };
})(typeof self !== 'undefined' ? self : globalThis);
