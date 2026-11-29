// B 站评论数据层：视频信息、双通道翻页、本地按时间排序
(function (global) {
  'use strict';

  var RATE_LIMIT_CODES = [-352, -412, -799, -509];
  var PAGE_SIZE = 20;

  function sleep(ms) {
    return new Promise(function (r) { setTimeout(r, ms); });
  }

  function apiError(j, what) {
    var msg = (j && j.message) || '';
    var code = j && j.code;
    var e = new Error((what || '请求') + '失败：' + code + (msg ? ' ' + msg : ''));
    e.code = code;
    e.apiMessage = msg;
    return e;
  }

  function isRateLimited(err) {
    return !!(err && RATE_LIMIT_CODES.indexOf(err.code) !== -1);
  }

  function proxyFetch(url) {
    return new Promise(function (resolve, reject) {
      try {
        chrome.runtime.sendMessage({ type: 'bili-fetch', url: url }, function (res) {
          if (chrome.runtime.lastError) return reject(new Error(chrome.runtime.lastError.message));
          if (!res) return reject(new Error('后台无响应'));
          resolve(res);
        });
      } catch (e) { reject(e); }
    });
  }

  async function fetchJSON(url, opts) {
    opts = opts || {};
    var retry = opts.retry == null ? 2 : opts.retry;
    var lastErr = null;

    for (var attempt = 0; attempt <= retry; attempt++) {
      // 直连（页面源，自带登录 Cookie）
      try {
        var ctrl = new AbortController();
        var timer = setTimeout(function () { ctrl.abort(); }, 12000);
        var r;
        try {
          r = await fetch(url, {
            credentials: 'include',
            signal: ctrl.signal,
            headers: { 'Accept': 'application/json, text/plain, */*' }
          });
        } finally {
          clearTimeout(timer);
        }
        var text = await r.text();
        if (!text) throw new Error('空响应');
        var j;
        try { j = JSON.parse(text); } catch (e) { throw new Error('非 JSON 响应：' + text.slice(0, 100)); }
        return j;
      } catch (e) {
        lastErr = e;
      }

      // 直连失败（CORS / 网络 / 页面限制）→ 后台代理
      try {
        var res = await proxyFetch(url);
        if (res && res.ok && res.text) {
          return JSON.parse(res.text);
        }
        lastErr = new Error('后台代理失败：' + (res && (res.status || res.error)));
      } catch (e2) {
        lastErr = e2;
      }

      if (attempt < retry) await sleep(700 + attempt * 600);
    }
    throw lastErr || new Error('请求失败');
  }

  async function getVideoInfo(bvid) {
    var j = await fetchJSON('https://api.bilibili.com/x/web-interface/view?bvid=' + encodeURIComponent(bvid));
    if (j.code !== 0 || !j.data) throw apiError(j, '获取视频信息');
    return {
      aid: j.data.aid,
      ownerMid: j.data.owner && j.data.owner.mid,
      ownerName: (j.data.owner && j.data.owner.name) || '',
      ownerFace: (j.data.owner && j.data.owner.face) || '',
      pubdate: j.data.pubdate || 0,
      replyCount: (j.data.stat && j.data.stat.reply) || 0,
      title: j.data.title || ''
    };
  }

  function replyPage(aid, pn, ps) {
    var url = 'https://api.bilibili.com/x/v2/reply?type=1&oid=' + aid +
      '&sort=0&ps=' + (ps || PAGE_SIZE) + '&pn=' + pn;
    return fetchJSON(url);
  }

  function wbiMainPage(aid, offset, keys) {
    var params = {
      oid: aid,
      type: 1,
      mode: 3,
      pagination_str: JSON.stringify({ offset: offset || '' }),
      plat: 1,
      web_location: 1315875
    };
    var qs = global.BiliWbi.encWbi(params, keys.img, keys.sub);
    return fetchJSON('https://api.bilibili.com/x/v2/reply/wbi/main?' + qs);
  }

  function isDescending(replies) {
    if (!replies || replies.length < 2) return true;
    var n = Math.min(replies.length, 10);
    for (var i = 1; i < n; i++) {
      if (replies[i].ctime > replies[i - 1].ctime) return false;
    }
    return true;
  }

  function sortAsc(items) {
    return items.slice().sort(function (a, b) {
      return (a.ctime || 0) - (b.ctime || 0);
    });
  }

  // 评论源：主通道 x/v2/reply（支持跳末页，先看到最早），备用 wbi/main（游标，只能从头翻）
  function CommentSource(aid, options) {
    this.aid = aid;
    this.ps = PAGE_SIZE;
    this.interval = (options && options.interval) || 420;
    this.channel = null;
    this.count = 0;
    this.page = 1;
    this.direction = -1;
    this.done = false;
    this.firstPage = null;
    this.wbiKeys = null;
    this.wbiOffset = '';
    this.wbiDone = false;
    this.wbiReversed = false;
    this.wbiLoaded = 0;
  }

  CommentSource.prototype.init = async function () {
    try {
      var j = await replyPage(this.aid, 1, this.ps);
      if (j.code === 0 && j.data) {
        this.channel = 'reply';
        this.count = (j.data.page && j.data.page.count) || 0;
        this.firstPage = j.data.replies || [];
        var desc = isDescending(this.firstPage);
        if (desc && this.count > this.ps) {
          this.page = Math.ceil(this.count / this.ps);
          this.direction = -1;
        } else {
          this.page = 1;
          this.direction = 1;
        }
        return { channel: 'reply', count: this.count };
      }
      this.replyError = apiError(j, '主通道');
    } catch (e) {
      this.replyError = e;
    }
    return this.initWbi();
  };

  CommentSource.prototype.initWbi = async function () {
    this.channel = 'wbi';
    this.wbiKeys = await global.BiliWbi.getWbiKeys();
    var j = await wbiMainPage(this.aid, '', this.wbiKeys);
    if (j.code !== 0 || !j.data) throw apiError(j, '备用通道');
    var cursor = j.data.cursor || {};
    this.count = cursor.all_count || (j.data.page && j.data.page.count) || 0;
    this.wbiLoaded = 0;
    this.wbiOffset = (cursor.pagination_reply && cursor.pagination_reply.next_offset) || '';
    this.wbiDone = !this.wbiOffset;
    this.wbiBuffer = (j.data.replies || []).slice();
    this.wbiLoaded = this.wbiBuffer.length;
    if (this.wbiDone) this.wbiReversed = true;
    return { channel: 'wbi', count: this.count };
  };

  CommentSource.prototype.next = async function () {
    if (this.done) return [];
    if (this.channel === 'wbi') return this.nextWbi();
    return this.nextReply();
  };

  CommentSource.prototype.nextReply = async function () {
    // 第 1 页的数据 init 时已经拿过，直接用，不重复请求
    if (this.firstPage && this.page === 1) {
      var cached = this.firstPage;
      this.firstPage = null;
      if (this.direction === 1) {
        if (this.count <= this.ps) {
          this.done = true;
        } else {
          this.page = 2;
        }
      } else {
        this.done = true;
      }
      return sortAsc(cached);
    }

    var pn = this.page;
    var j = await replyPage(this.aid, pn, this.ps);
    if (j.code !== 0 || !j.data) {
      // 从末页往前翻时，B 站对超大 pn 可能直接报错：二分回退，避免整条链路卡死
      if (this.direction === -1 && pn > 1) {
        this.page = Math.max(1, Math.floor(pn / 2));
        await sleep(this.interval);
        return [];
      }
      throw apiError(j, '翻页');
    }

    var items = j.data.replies || [];

    if (this.direction === -1) {
      if (!items.length && pn > 1) {
        // 空页说明 pn 越界（评论数可能变小/接口限深），二分回退到可用区间
        this.page = Math.max(1, Math.floor(pn / 2));
        await sleep(this.interval);
        return [];
      }
      this.page -= 1;
      if (this.page < 1) this.done = true;
    } else {
      this.page += 1;
      var total = this.count || (j.data.page && j.data.page.count) || 0;
      if (!items.length || (this.page - 1) * this.ps >= total) this.done = true;
    }

    await sleep(this.interval);
    return sortAsc(items);
  };

  CommentSource.prototype.nextWbi = async function () {
    if (this.wbiDone) {
      this.done = true;
      return [];
    }

    await sleep(this.interval);
    var j = await wbiMainPage(this.aid, this.wbiOffset, this.wbiKeys);
    if (j.code !== 0 || !j.data) throw apiError(j, '备用通道翻页');

    var cursor = j.data.cursor || {};
    var items = j.data.replies || [];
    this.wbiBuffer = this.wbiBuffer.concat(items);
    this.wbiLoaded = this.wbiBuffer.length;
    this.wbiOffset = (cursor.pagination_reply && cursor.pagination_reply.next_offset) || '';
    this.wbiDone = !this.wbiOffset;
    if (this.wbiDone) this.done = true;

    // 备用通道是从新到旧翻，UI 每次按当前全量升序重排
    return items;
  };

  global.BiliApi = {
    PAGE_SIZE: PAGE_SIZE,
    sleep: sleep,
    apiError: apiError,
    isRateLimited: isRateLimited,
    fetchJSON: fetchJSON,
    getVideoInfo: getVideoInfo,
    replyPage: replyPage,
    wbiMainPage: wbiMainPage,
    sortAsc: sortAsc,
    CommentSource: CommentSource
  };
})(typeof self !== 'undefined' ? self : globalThis);
