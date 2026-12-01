/**
 * 动态时间线 —— 展示页
 *
 * 数据来自 content/timeline.js 抓取后写入 chrome.storage.local 的
 * bcs_tl_<mid>：{ mid, name, face, items[], complete, fetchedAt }
 */
(function () {
  'use strict';

  var KEY_PREFIX = 'bcs_tl_';
  var PAGE_STEP = 80;

  var S = {
    mid: '',
    data: null,
    sorted: [],
    shown: 0,
    keyword: ''
  };

  var $ = function (id) { return document.getElementById(id); };

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  function fmtDate(ts, timeText) {
    var d = new Date(ts);
    if (isNaN(d.getTime())) return timeText || '';
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
      ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function typeLabel(t) {
    var map = {
      DYNAMIC_TYPE_DRAW: ['图文', 'txt'],
      DYNAMIC_TYPE_WORD: ['文字', 'txt'],
      DYNAMIC_TYPE_AV: ['投稿视频', 'vid'],
      DYNAMIC_TYPE_REPOST: ['转发', 'rep'],
      DYNAMIC_TYPE_ARTICLE: ['专栏', 'art'],
      DYNAMIC_TYPE_LIVE_RCMD: ['直播', 'rep']
    };
    return map[t] || ['动态', 'txt'];
  }

  function dynUrl(did) { return 'https://t.bilibili.com/' + did; }

  /* ---------------- 数据 ---------------- */

  function load() {
    var params = new URLSearchParams(location.search);
    S.mid = params.get('mid') || '';
    if (!S.mid) {
      var m = location.hash.match(/mid=(\d+)/);
      if (m) S.mid = m[1];
    }
    if (!S.mid) { showEmpty(); return; }

    var key = KEY_PREFIX + S.mid;
    try {
      chrome.storage.local.get([key], function (res) {
        var d = res && res[key];
        if (!d || !d.items || !d.items.length) { showEmpty(); return; }
        S.data = d;
        S.sorted = d.items.slice().sort(function (a, b) { return a.ts - b.ts; });
        renderHead();
        renderSide();
        render();
      });
    } catch (e) {
      showEmpty();
    }
  }

  function showEmpty() {
    $('empty').style.display = 'block';
    $('feedbar').style.display = 'none';
  }

  function renderHead() {
    var d = S.data;
    $('who').style.display = 'flex';
    $('name').textContent = d.name || ('UP ' + S.mid);
    $('stat').textContent = '共 ' + S.sorted.length + ' 条 · ' + fmtDate(S.sorted[0].ts).slice(0, 10) + ' 起';
    var face = $('face');
    if (d.face) {
      face.innerHTML = '';
      var img = new Image();
      img.src = d.face;
      img.referrerPolicy = 'no-referrer';
      face.appendChild(img);
    } else {
      face.textContent = (d.name || '?').slice(0, 1);
    }

    $('feedbar').style.display = 'flex';
    $('fbTitle').textContent = '按发布时间从旧到新';
    $('fbDesc').textContent = S.sorted.length + ' 条' + (d.complete ? '已全部加载' : '（抓取未完成）');
    $('fbPill').textContent = d.complete ? '已缓存 · 秒开' : '继续抓取请回空间页';
    $('side').style.display = 'block';
  }

  /* ---------------- 左侧年份 ---------------- */

  function renderSide() {
    var byYear = {};
    var order = [];
    S.sorted.forEach(function (it) {
      var y = new Date(it.ts).getFullYear();
      if (!byYear[y]) { byYear[y] = []; order.push(y); }
      byYear[y].push(it);
    });

    var box = $('years');
    box.innerHTML = '';
    order.forEach(function (y, i) {
      var row = el('div', 'yitem' + (i === 0 ? ' on' : ''));
      row.appendChild(el('span', 'y', String(y)));
      row.appendChild(el('span', 'c', String(byYear[y].length)));
      row.addEventListener('click', function () {
        document.querySelectorAll('.yitem').forEach(function (n) { n.classList.remove('on'); });
        row.classList.add('on');
        renderMonths(y, byYear[y]);
        var target = document.getElementById('y' + y);
        if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      box.appendChild(row);
    });

    renderMonths(order[0], byYear[order[0]]);
  }

  function renderMonths(year, items) {
    var box = $('months');
    box.innerHTML = '';
    var seen = {};
    items.forEach(function (it) {
      var d = new Date(it.ts);
      var mm = d.getMonth() + 1;
      if (seen[mm]) return;
      seen[mm] = 1;
      var b = el('span', 'm', mm + '月');
      b.addEventListener('click', function () {
        box.querySelectorAll('.m').forEach(function (n) { n.classList.remove('on'); });
        b.classList.add('on');
        var t = document.getElementById('m' + year + '-' + pad(mm));
        if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
      box.appendChild(b);
    });
  }

  /* ---------------- 主列表 ---------------- */

  function render() {
    var track = $('track');
    track.innerHTML = '';
    S.shown = 0;
    S.max = S.sorted.length;
    renderChunk();
  }

  function renderChunk() {
    var track = $('track');
    var start = S.shown;
    var end = Math.min(S.sorted.length, start + PAGE_STEP);
    var lastYear = start > 0 ? new Date(S.sorted[start - 1].ts).getFullYear() : null;
    var frag = document.createDocumentFragment();

    for (var i = start; i < end; i++) {
      var it = S.sorted[i];
      var d = new Date(it.ts);
      var y = d.getFullYear();
      var mm = d.getMonth() + 1;

      if (y !== lastYear) {
        var sep = el('div', 'year-sep', String(y));
        sep.id = 'y' + y;
        frag.appendChild(sep);
        lastYear = y;
      }

      var card = buildCard(it, d);
      // 每月第一条加锚点
      if (i === 0 || new Date(S.sorted[i - 1].ts).getMonth() !== d.getMonth() ||
          new Date(S.sorted[i - 1].ts).getFullYear() !== y) {
        card.id = 'm' + y + '-' + pad(mm);
      }
      card.dataset.text = (it.text || '').toLowerCase();
      card.dataset.author = (it.author || '').toLowerCase();
      frag.appendChild(card);
    }

    track.appendChild(frag);
    S.shown = end;

    $('moreBox').style.display = S.shown < S.sorted.length ? 'block' : 'none';
    if (S.shown >= S.sorted.length) {
      if (!document.getElementById('bcs-end')) {
        var endEl = el('div', 'end', '— 已经是最新的一条 —');
        endEl.id = 'bcs-end';
        track.appendChild(endEl);
      }
    } else {
      var old = document.getElementById('bcs-end');
      if (old) old.remove();
    }
  }

  function buildCard(it, d) {
    var card = el('div', 'card');
    var head = el('div', 'head');
    head.appendChild(el('span', 'date', fmtDate(it.ts, it.timeText)));
    var tl = typeLabel(it.type);
    head.appendChild(el('span', 'tag ' + tl[1], tl[0]));
    card.appendChild(head);

    var bodyText = it.text || '';
    if (bodyText) {
      var body = el('div', 'body');
      body.textContent = bodyText.length > 1200 ? bodyText.slice(0, 1200) + '…' : bodyText;
      card.appendChild(body);
    }

    if (it.video) {
      var vbox = el('div', 'vbox');
      if (it.video.cover) {
        var vimg = new Image();
        vimg.src = it.video.cover;
        vimg.referrerPolicy = 'no-referrer';
        vimg.loading = 'lazy';
        vbox.appendChild(vimg);
      }
      vbox.appendChild(el('div', 'vt', it.video.title || '视频'));
      vbox.addEventListener('click', function () { window.open(dynUrl(it.did), '_blank'); });
      card.appendChild(vbox);
    }

    if (it.images && it.images.length) {
      var imgs = el('div', 'imgs');
      it.images.slice(0, 6).forEach(function (src) {
        var im = new Image();
        im.src = src;
        im.referrerPolicy = 'no-referrer';
        im.loading = 'lazy';
        im.addEventListener('click', function () { window.open(src, '_blank'); });
        imgs.appendChild(im);
      });
      card.appendChild(imgs);
    }

    var foot = el('div', 'foot');
    if (it.stats) {
      foot.appendChild(el('span', null, '👍 ' + (it.stats.like || 0)));
      foot.appendChild(el('span', null, '💬 ' + (it.stats.comment || 0)));
      foot.appendChild(el('span', null, '🔁 ' + (it.stats.forward || 0)));
    }
    foot.appendChild(el('span', 'sp'));
    var a = el('a', 'open', '打开原动态 ↗');
    a.href = dynUrl(it.did);
    a.target = '_blank';
    a.rel = 'noopener';
    foot.appendChild(a);
    card.appendChild(foot);

    return card;
  }

  /* ---------------- 交互 ---------------- */

  function onSearch() {
    var kw = $('search').value.trim().toLowerCase();
    S.keyword = kw;
    if (!S.data) return;

    if (kw && S.shown < S.sorted.length) {
      // 搜索时先把剩余的全部渲染出来
      while (S.shown < S.sorted.length) renderChunk();
    }
    var cards = document.querySelectorAll('.card');
    var hits = 0;
    cards.forEach(function (c) {
      var hit = !kw || c.dataset.text.indexOf(kw) >= 0 || c.dataset.author.indexOf(kw) >= 0;
      c.classList.toggle('hide', !hit);
      if (hit) hits++;
    });
    $('fbDesc').textContent = kw
      ? '匹配 ' + hits + ' 条'
      : S.sorted.length + ' 条' + (S.data.complete ? '已全部加载' : '（抓取未完成）');
  }

  function onExport() {
    if (!S.data) return;
    var out = {
      mid: S.data.mid, name: S.data.name, face: S.data.face,
      fetchedAt: S.data.fetchedAt, complete: S.data.complete,
      items: S.sorted
    };
    var blob = new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'bili-timeline-' + (S.data.name || S.mid) + '.json';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000);
  }

  function onRefresh() {
    if (!S.mid) return;
    chrome.tabs.create({ url: 'https://space.bilibili.com/' + S.mid + '/dynamic' });
  }

  $('search').addEventListener('input', function () {
    clearTimeout(this._t);
    var self = this;
    this._t = setTimeout(function () { onSearch.call(self); }, 200);
  });
  $('export').addEventListener('click', onExport);
  $('refresh').addEventListener('click', onRefresh);
  $('moreBtn').addEventListener('click', renderChunk);

  window.addEventListener('scroll', function () {
    if (!S.data || S.keyword) return;
    var box = $('moreBox');
    if (box.style.display === 'none') return;
    var r = box.getBoundingClientRect();
    if (r.top < window.innerHeight + 300) renderChunk();
  });

  load();
})();
