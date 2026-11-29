// 原生评论区：给每条评论注入 ☆ 收藏按钮（依赖主世界打上的 data-bcs-rpid）
(function (global) {
  'use strict';
  if (global.__BCS_REPLY_FAV__) return;
  global.__BCS_REPLY_FAV__ = true;

  var SEL = 'bili-comment-renderer[data-bcs-rpid], bili-comment-reply-renderer[data-bcs-rpid]';
  var favRpids = new Set();
  var ready = false;

  // 评论在 bili-comments 的嵌套 shadowRoot 里，document.querySelectorAll 查不到
  function allRoots() {
    var roots = [];
    function walk(host, depth) {
      if (!host || !host.shadowRoot || depth > 6) return;
      roots.push(host.shadowRoot);
      host.shadowRoot.querySelectorAll('*').forEach(function (el) {
        if (el.shadowRoot) walk(el, depth + 1);
      });
    }
    document.querySelectorAll('bili-comments').forEach(function (bc) { walk(bc, 0); });
    return roots;
  }

  function eachRenderer(cb) {
    allRoots().forEach(function (root) {
      root.querySelectorAll(SEL).forEach(cb);
    });
  }

  function pageContext() {
    var m = location.pathname.match(/\/video\/(BV[0-9A-Za-z]+)/);
    if (m) {
      var title = (document.title || '').replace(/[_\-]哔哩哔哩.*$/, '').trim();
      return { key: m[1], type: 'video', url: 'https://www.bilibili.com/video/' + m[1], title: title };
    }
    var d = location.pathname.match(/^\/(\d{6,})\/?$/);
    if (d) {
      var dt = (document.title || '').replace(/[_\-]哔哩哔哩.*$/, '').trim();
      return { key: d[1], type: 'dynamic', url: 'https://t.bilibili.com/' + d[1], title: dt || ('动态 ' + d[1]) };
    }
    var sp = location.pathname.match(/^\/(\d+)\/dynamic/);
    if (sp) {
      var st = (document.title || '').replace(/[_\-]哔哩哔哩.*$/, '').trim();
      return { key: 'space_' + sp[1], type: 'dynamic', url: 'https://space.bilibili.com/' + sp[1] + '/dynamic', title: st || ('空间动态 ' + sp[1]) };
    }
    return null;
  }

  // 评论自身的 oid/type 才是权威归属：动态页里的视频投稿卡片，评论 oid 是 aid、type=1，
  // 不能按「当前页面是动态页」来猜，否则会跳回动态列表。
  function contextFor(el) {
    var oid = String(el.getAttribute('data-bcs-oid') || '');
    var type = Number(el.getAttribute('data-bcs-type') || 0);
    if (oid && type === 1) {
      var bv = '';
      var m = location.pathname.match(/\/video\/(BV[0-9A-Za-z]+)/);
      if (m) bv = m[1];
      var t = (document.title || '').replace(/[_\-]哔哩哔哩.*$/, '').trim();
      return {
        key: 'av' + oid,
        type: 'video',
        url: 'https://www.bilibili.com/video/' + (bv || ('av' + oid)),
        title: t || ('视频 av' + oid)
      };
    }
    if (oid && (type === 11 || type === 17 || type === 19)) {
      return {
        key: String(oid),
        type: 'dynamic',
        url: 'https://t.bilibili.com/' + oid,
        title: '动态 ' + oid
      };
    }
    return pageContext();
  }

  function extract(el) {
    // 这些字段由主世界 reply-main.js 从组件实例写进 DOM 属性
    return {
      author: el.getAttribute('data-bcs-author') || '匿名用户',
      avatar: el.getAttribute('data-bcs-avatar') || '',
      text: el.getAttribute('data-bcs-text') || '',
      ctime: Number(el.getAttribute('data-bcs-ctime') || 0),
      like: Number(el.getAttribute('data-bcs-like') || 0)
    };
  }

  function loadFavs() {
    if (!global.BiliFav) return;
    global.BiliFav.listComments().then(function (list) {
      favRpids = new Set(list.map(function (c) { return String(c.rpid); }));
      ready = true;
      paint();
    }).catch(function () { ready = true; });
  }

  function btnFor(el) {
    var sr = el.shadowRoot;
    if (!sr) return null;
    var btn = sr.querySelector('.bcs-rfav');
    if (btn) return btn;
    btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'bcs-rfav';
    btn.textContent = '☆';
    btn.title = '收藏这条评论';
    btn.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;' +
      'border:none;border-radius:50%;background:transparent;color:#999;font-size:16px;line-height:1;' +
      'cursor:pointer;padding:0;margin-left:6px;vertical-align:middle;';
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      e.preventDefault();
      var rpid = String(el.getAttribute('data-bcs-rpid'));
      if (favRpids.has(rpid)) {
        // 再点一次 = 取消收藏
        unfav(rpid);
      } else {
        openPop(el, btn);
      }
    });
    // 优先插进点赞/回复那一行，跟操作按钮并排
    var ab = sr.querySelector('bili-comment-action-buttons-renderer');
    if (ab && ab.parentElement) {
      var row = ab.parentElement;
      row.style.display = 'flex';
      row.style.alignItems = 'center';
      row.style.gap = '4px';
      ab.style.flex = '0 0 auto';
      ab.style.width = 'auto';
      row.insertBefore(btn, ab.nextSibling);
    } else {
      btn.style.position = 'absolute';
      btn.style.top = '6px';
      btn.style.right = '8px';
      btn.style.background = 'rgba(255,255,255,.85)';
      if (!el.style.position || el.style.position === 'static') el.style.position = 'relative';
      sr.appendChild(btn);
    }
    return btn;
  }

  function paint() {
    eachRenderer(function (el) {
      var rpid = String(el.getAttribute('data-bcs-rpid'));
      var btn = btnFor(el);
      if (!btn) return;
      var on = favRpids.has(rpid);
      btn.textContent = on ? '★' : '☆';
      btn.style.color = on ? '#ffb300' : '#999';
    });
  }

  var pop = null;
  var target = null;
  var anchor = null;

  function ensurePop() {
    if (pop) return pop;
    pop = document.createElement('div');
    pop.className = 'bcs-rfav-pop';
    pop.style.cssText = 'position:fixed;z-index:2147483647;width:260px;padding:12px;border-radius:10px;' +
      'background:#fff;border:1px solid #e5e7eb;box-shadow:0 10px 30px rgba(0,0,0,.18);' +
      'font:12px/1.5 -apple-system,"Segoe UI","Microsoft YaHei",sans-serif;color:#111;display:none;';
    pop.innerHTML =
      '<div style="font-size:13px;font-weight:700;margin-bottom:8px;">收藏这条评论</div>' +
      '<div style="margin-bottom:8px;"><select class="fsel" style="width:100%;height:30px;border:1px solid #e5e7eb;border-radius:6px;background:#f7f8fa;"></select></div>' +
      '<div style="margin-bottom:8px;"><input class="fnote" maxlength="100" placeholder="备注（可选）" style="width:100%;height:30px;padding:0 8px;border:1px solid #e5e7eb;border-radius:6px;background:#f7f8fa;box-sizing:border-box;"></div>' +
      '<div style="display:flex;gap:8px;justify-content:flex-end;">' +
      '<button class="fcancel" type="button" style="height:28px;padding:0 12px;border:1px solid #e5e7eb;border-radius:6px;background:#f7f8fa;cursor:pointer;">取消</button>' +
      '<button class="fok" type="button" style="height:28px;padding:0 12px;border:1px solid #00aeec;border-radius:6px;background:#00aeec;color:#fff;cursor:pointer;">收藏</button>' +
      '</div>';
    document.body.appendChild(pop);
    pop.querySelector('.fcancel').addEventListener('click', function () { pop.style.display = 'none'; });
    pop.querySelector('.fok').addEventListener('click', commit);
    return pop;
  }

  async function unfav(rpid) {
    if (!global.BiliFav) return;
    try {
      await global.BiliFav.deleteComment(rpid);
      favRpids.delete(String(rpid));
      paint();
    } catch (e) { /* ignore */ }
  }

  async function openPop(el, btn) {
    var ctx = contextFor(el);
    if (!ctx) return;
    if (!global.BiliFav) return;
    target = { el: el, ctx: ctx, data: extract(el) };
    anchor = btn;
    ensurePop();
    var sel = pop.querySelector('.fsel');
    sel.replaceChildren();
    try {
      var folders = await global.BiliFav.listFolders();
      folders.forEach(function (f) {
        var o = document.createElement('option');
        o.value = f.id;
        o.textContent = f.name;
        sel.appendChild(o);
      });
    } catch (e) { /* ignore */ }
    pop.querySelector('.fnote').value = '';
    var r = btn.getBoundingClientRect();
    var w = 260;
    var h = 150;
    var left = Math.max(8, Math.min(r.right - w, window.innerWidth - w - 8));
    var top = r.bottom + 6;
    if (top + h > window.innerHeight) top = Math.max(8, r.top - h - 6);
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';
    pop.style.display = 'block';
  }

  async function commit() {
    if (!target) return;
    var sel = pop.querySelector('.fsel');
    var note = pop.querySelector('.fnote');
    var d = target.data || {};
    try {
      await global.BiliFav.saveCommentWithParent({
        rpid: String(target.el.getAttribute('data-bcs-rpid')),
        key: target.ctx.key,
        oidType: target.ctx.type,
        targetUrl: target.ctx.url,
        targetTitle: target.ctx.title,
        targetAuthor: '',
        targetAvatar: '',
        author: d.author || '匿名用户',
        avatar: d.avatar || '',
        text: d.text || '',
        ctime: d.ctime || 0,
        like: d.like || 0,
        isUp: false,
        floor: 0,
        folderId: sel.value || global.BiliFav.DEFAULT_FOLDER.id,
        note: note.value || ''
      });
      favRpids.add(String(target.el.getAttribute('data-bcs-rpid')));
      paint();
      pop.style.display = 'none';
    } catch (e) {
      note.value = '收藏失败：' + (e && e.message ? e.message : e);
    }
  }

  function scan() {
    if (!document.querySelector('bili-comments')) return;
    eachRenderer(function (el) { btnFor(el); });
    if (ready) paint();
  }

  var timer = null;
  new MutationObserver(function () {
    if (timer) return;
    timer = setTimeout(function () { timer = null; scan(); }, 200);
  }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-bcs-rpid'] });

  if (global.BiliFav) {
    loadFavs();
    global.BiliFav.onChange(loadFavs);
  }
  scan();
  setInterval(scan, 1200);
})(typeof self !== 'undefined' ? self : globalThis);
