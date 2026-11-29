// 运行在页面主世界（world: MAIN）：从 Vue 组件实例里读出动态 ID，
// 写到卡片的 data-did 上，供隔离世界的 dynamic.js 使用。
// 隔离世界读不到页面 JS 的 expando 属性（如 el.__vue__），所以必须在这里桥接。
(function () {
  'use strict';

  if (window.__BCS_DYN_MAIN__) return;
  window.__BCS_DYN_MAIN__ = true;

  var SELECTOR = '.bili-dyn-item, .bili-dyn-list__item';
  var timer = null;

  function pickId(dyn) {
    if (!dyn) return null;
    var v = dyn.id_str || dyn.id || dyn.dynId || dyn.dynamic_id_str || dyn.dynamic_id;
    return v && /^\d{6,}$/.test(String(v)) ? String(v) : null;
  }

  function fromVue(el) {
    var inst = el.__vue__ || el.__vueParentComponent;
    if (!inst) return null;
    var scopes = [inst._props, inst.props, inst.$props];
    for (var i = 0; i < scopes.length; i++) {
      var p = scopes[i];
      if (p && p.data) {
        var id = pickId(p.data);
        if (id) return id;
      }
    }
    // 少数版本把 dynamic 挂在实例自身上
    return pickId(inst.dynamic) || pickId(inst.dyn) || null;
  }

  function fromList(el) {
    // 兜底：dyn-list 组件的 list 与 DOM 顺序一致
    var node = el.parentElement;
    for (var i = 0; i < 12 && node; i++, node = node.parentElement) {
      var v = node.__vue__;
      var list = v && v.$data && v.$data.list;
      if (Array.isArray(list) && list.length) {
        var all = Array.prototype.slice.call(document.querySelectorAll(SELECTOR));
        var idx = all.indexOf(el);
        var item = list[idx];
        var id = pickId(item);
        if (id) return id;
      }
    }
    return null;
  }

  function mark() {
    var cards = document.querySelectorAll(SELECTOR);
    for (var i = 0; i < cards.length; i++) {
      var el = cards[i];
      if (el.getAttribute('data-did')) continue;
      var id = fromVue(el) || fromList(el);
      if (id) el.setAttribute('data-did', id);
    }
  }

  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(mark, 180);
  }

  mark();
  document.addEventListener('DOMContentLoaded', mark);
  new MutationObserver(schedule).observe(document.documentElement, {
    childList: true,
    subtree: true
  });
  setInterval(mark, 1500);
})();
