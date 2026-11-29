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

  function stamp(el) {
    if (!el || (el.hasAttribute('data-bcs-rpid') && el.hasAttribute('data-bcs-oid'))) return false;
    try {
      var data = el.data || el.__data || (el.trackObserver && el.trackObserver.value && el.trackObserver.value.data);
      if (data && data.rpid) {
        el.setAttribute('data-bcs-rpid', String(data.rpid));
        // oid/type 决定这条评论属于哪个稿件：1=视频，11/17=动态
        el.setAttribute('data-bcs-oid', String(data.oid || ''));
        el.setAttribute('data-bcs-type', String(data.type || ''));
        el.setAttribute('data-bcs-ctime', String(data.ctime || 0));
        el.setAttribute('data-bcs-like', String(data.like || 0));
        var m = data.member || {};
        el.setAttribute('data-bcs-author', String(m.uname || ''));
        el.setAttribute('data-bcs-mid', String(m.mid || ''));
        el.setAttribute('data-bcs-avatar', String(m.avatar || ''));
        var msg = (data.content && (data.content.message || data.content.jump_url)) || '';
        if (!msg && data.content && data.content.pictures && data.content.pictures.length) {
          msg = '[图片评论] ' + data.content.pictures.map(function (p) { return '[图片]'; }).join('');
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
