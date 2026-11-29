// 主世界桥接：B 站评论组件是 Lit 自定义元素，rpid 只存在于组件实例上。
// 隔离世界的 content script 读不到这些实例属性，所以在主世界把 rpid 写到 DOM 属性上。
(function () {
  'use strict';
  if (window.__BCS_REPLY_MAIN__) return;
  window.__BCS_REPLY_MAIN__ = true;

  var SELECTOR = 'bili-comment-renderer, bili-comment-reply-renderer';

  function shadowRootsUnder(host, depth, out) {
    if (!host || depth > 6) return out;
    var sr = host.shadowRoot;
    if (sr) {
      out.push(sr);
      sr.querySelectorAll('*').forEach(function (el) {
        if (el.shadowRoot) shadowRootsUnder(el, depth + 1, out);
      });
    }
    return out;
  }

  function collectRoots() {
    var roots = [];
    document.querySelectorAll('bili-comments').forEach(function (bc) {
      shadowRootsUnder(bc, 0, roots);
    });
    return roots;
  }

  // 组件数据里拿不到时，从评论卡片内的「时间」链接兜底：B 站评论时间链接形如 #reply<rpid>
  function rpidFromDom(el) {
    try {
      var sr = el.shadowRoot;
      if (!sr) return '';
      var a = sr.querySelector('a[href*="#reply"]');
      if (!a) return '';
      var m = (a.getAttribute('href') || '').match(/#reply(\d+)/);
      return m ? m[1] : '';
    } catch (e) { return ''; }
  }

  function stamp(el) {
    if (!el || (el.hasAttribute('data-bcs-rpid') && el.hasAttribute('data-bcs-oid'))) return false;
    try {
      var data = el.data || el.__data || (el.trackObserver && el.trackObserver.value && el.trackObserver.value.data);
      var rpid = data && data.rpid ? String(data.rpid) : rpidFromDom(el);
      if (rpid) {
        var d = data || {};
        el.setAttribute('data-bcs-rpid', rpid);
        // oid/type 决定这条评论属于哪个稿件：1=视频，11/17=动态
        el.setAttribute('data-bcs-oid', String(d.oid || ''));
        el.setAttribute('data-bcs-type', String(d.type || ''));
        el.setAttribute('data-bcs-ctime', String(d.ctime || 0));
        el.setAttribute('data-bcs-like', String(d.like || 0));
        var m = d.member || {};
        el.setAttribute('data-bcs-author', String(m.uname || ''));
        el.setAttribute('data-bcs-mid', String(m.mid || ''));
        el.setAttribute('data-bcs-avatar', String(m.avatar || ''));
        var msg = (d.content && (d.content.message || d.content.jump_url)) || '';
        if (!msg && d.content && d.content.pictures && d.content.pictures.length) {
          msg = '[图片评论] ' + d.content.pictures.map(function (p) { return '[图片]'; }).join('');
        }
        el.setAttribute('data-bcs-text', String(msg).replace(/\s+/g, ' ').slice(0, 800));
        return true;
      }
    } catch (e) { /* 组件内部结构可能变化 */ }
    return false;
  }

  function scan() {
    var n = 0;
    collectRoots().forEach(function (root) {
      root.querySelectorAll(SELECTOR).forEach(function (el) {
        if (stamp(el)) n++;
      });
    });
    return n;
  }

  var timer = null;
  function schedule() {
    if (timer) return;
    timer = setTimeout(function () { timer = null; scan(); }, 120);
  }

  var mo = new MutationObserver(schedule);
  mo.observe(document.documentElement, { childList: true, subtree: true });

  scan();
  setInterval(scan, 1500);
})();
