// 动态页：给每条动态卡片注入一个「收藏」按钮 + 收藏浮层
(function () {
  'use strict';

  if (window.__BCS_DYN_LOADED__) return;
  window.__BCS_DYN_LOADED__ = true;
  if (typeof BiliFav === 'undefined') return;

  var PAGE_STYLE = `
    .bcs-dyn-fav-btn {
      display: inline-flex; align-items: center; justify-content: center;
      width: 30px; height: 30px; margin-right: 14px; padding: 0;
      border: 1px solid transparent; border-radius: 50%;
      background: transparent; cursor: pointer; font-size: 18px; line-height: 1;
      color: #9499a0; transition: color .15s, background .15s, transform .12s;
    }
    .bcs-dyn-fav-btn:hover { color: #ffb300; background: rgba(255, 179, 0, .12); transform: scale(1.06); }
    .bcs-dyn-fav-btn.on { color: #ffb300; }

    .bcs-dyn-fab {
      position: fixed; right: 20px; bottom: 96px; width: 46px; height: 46px;
      padding: 0; border: 0; border-radius: 50%; background: #00aeec; color: #fff;
      font-size: 20px; line-height: 1; cursor: pointer; z-index: 2147483646;
      display: flex; align-items: center; justify-content: center;
      box-shadow: 0 6px 18px rgba(0, 174, 236, .45);
      transition: transform .12s, box-shadow .15s;
    }
    .bcs-dyn-fab:hover { transform: scale(1.06); box-shadow: 0 8px 22px rgba(0, 174, 236, .55); }
  `;

  var POP_STYLE = `
    :host { all: initial; }
    .host-wrap { position: fixed; inset: 0; pointer-events: none; z-index: 2147483647; font-family: -apple-system, "Segoe UI", "Microsoft YaHei", sans-serif; }
    .pop {
      position: fixed; width: 320px; box-sizing: border-box; pointer-events: auto;
      background: var(--bg, #fff); color: var(--fg, #18191c);
      border: 1px solid var(--line, #e3e5e7); border-radius: 12px;
      box-shadow: 0 12px 36px rgba(0, 0, 0, .18); padding: 14px;
      display: none;
    }
    .pop.open { display: block; }
    .pop h3 { margin: 0 0 10px; font-size: 14px; font-weight: 600; }
    .pop .sub { font-size: 12px; color: var(--muted, #9499a0); margin: -6px 0 10px; }
    .pop .label { font-size: 12px; color: var(--muted, #9499a0); margin: 10px 0 6px; }
    .pop select, .pop input, .pop textarea {
      width: 100%; box-sizing: border-box; border: 1px solid var(--line, #e3e5e7);
      border-radius: 8px; background: var(--field, #f6f7f8); color: inherit;
      font-size: 13px; padding: 8px 10px; outline: none; font-family: inherit;
    }
    .pop select:focus, .pop input:focus, .pop textarea:focus { border-color: #00aeec; }
    .pop textarea { resize: vertical; min-height: 44px; }
    .pop .row { display: flex; gap: 8px; align-items: center; }
    .pop .row select { flex: 1; }
    .pop .row .mini { flex: 0 0 auto; padding: 8px 10px; border-radius: 8px; border: 1px solid var(--line, #e3e5e7); background: var(--field, #f6f7f8); color: inherit; cursor: pointer; font-size: 12px; }
    .pop .actions { display: flex; gap: 8px; justify-content: flex-end; margin-top: 14px; }
    .pop .actions button { border: 0; border-radius: 8px; padding: 8px 16px; font-size: 13px; cursor: pointer; }
    .pop .actions .cancel { background: var(--field, #f6f7f8); color: inherit; }
    .pop .actions .ok { background: #00aeec; color: #fff; }
    .pop .actions .ok:hover { background: #0098d1; }
    .pop .actions .danger { background: transparent; color: #f56c6c; border: 1px solid #f56c6c55; }
    .pop .hint { font-size: 12px; color: #f56c6c; margin-top: 8px; display: none; }
    .pop .hint.show { display: block; }
  `;

  var host, shadow, pop, el = {};
  var favMap = new Map();
  var current = null; // { did, btn, item }
  var observer = null;

  function pageStyle() {
    if (document.getElementById('bcs-dyn-style')) return;
    var s = document.createElement('style');
    s.id = 'bcs-dyn-style';
    s.textContent = PAGE_STYLE;
    (document.head || document.documentElement).appendChild(s);
  }

  function mk(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function mountPop() {
    host = document.createElement('div');
    host.id = 'bcs-dyn-host';
    shadow = host.attachShadow({ mode: 'open' });
    var style = document.createElement('style');
    style.textContent = POP_STYLE;
    var wrap = mk('div', 'host-wrap');
    wrap.innerHTML =
      '<div class="pop">' +
      '  <h3>收藏这条动态</h3>' +
      '  <div class="sub"></div>' +
      '  <div class="label">收藏夹</div>' +
      '  <div class="row">' +
      '    <select class="sel"></select>' +
      '    <button class="mini new">＋ 新建</button>' +
      '  </div>' +
      '  <input class="newname" placeholder="新收藏夹名称" style="display:none;margin-top:8px">' +
      '  <div class="label">备注（可选）</div>' +
      '  <textarea class="note" placeholder="为什么收藏它？"></textarea>' +
      '  <div class="hint"></div>' +
      '  <div class="actions">' +
      '    <button class="cancel">取消</button>' +
      '    <button class="danger" style="display:none">取消收藏</button>' +
      '    <button class="ok">收藏</button>' +
      '  </div>' +
      '</div>';
    shadow.appendChild(style);
    shadow.appendChild(wrap);
    document.documentElement.appendChild(host);

    el.pop = wrap.querySelector('.pop');
    el.sub = wrap.querySelector('.sub');
    el.sel = wrap.querySelector('.sel');
    el.newBtn = wrap.querySelector('.new');
    el.newName = wrap.querySelector('.newname');
    el.note = wrap.querySelector('.note');
    el.hint = wrap.querySelector('.hint');
    el.cancel = wrap.querySelector('.cancel');
    el.danger = wrap.querySelector('.danger');
    el.ok = wrap.querySelector('.ok');

    el.cancel.addEventListener('click', closePop);
    el.danger.addEventListener('click', onRemove);
    el.ok.addEventListener('click', onSave);
    el.newBtn.addEventListener('click', function () {
      var show = el.newName.style.display === 'none';
      el.newName.style.display = show ? 'block' : 'none';
      if (show) el.newName.focus();
    });
    el.newName.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') createFolder();
    });

    document.addEventListener('mousedown', function (e) {
      if (!el.pop.classList.contains('open')) return;
      if (e.composedPath && e.composedPath().indexOf(host) >= 0) return;
      closePop();
    }, true);
  }

  async function createFolder() {
    var name = (el.newName.value || '').trim();
    if (!name) { el.newName.focus(); return; }
    try {
      await BiliFav.saveFolder({ name: name });
      el.newName.value = '';
      el.newName.style.display = 'none';
      await fillFolders();
      var folders = await BiliFav.listFolders();
      var created = folders[folders.length - 1];
      el.sel.value = created.id;
    } catch (e) {
      showHint(e.message || '创建失败');
    }
  }

  async function fillFolders(selectId) {
    var folders = await BiliFav.listFolders();
    el.sel.replaceChildren();
    folders.forEach(function (f) {
      var o = document.createElement('option');
      o.value = f.id;
      o.textContent = f.name;
      el.sel.appendChild(o);
    });
    if (selectId) el.sel.value = selectId;
  }

  function showHint(msg) {
    el.hint.textContent = msg;
    el.hint.classList.add('show');
  }

  function clearHint() {
    el.hint.textContent = '';
    el.hint.classList.remove('show');
  }

  async function refreshFavMap() {
    var items = await BiliFav.listItems();
    favMap = new Map();
    items.forEach(function (it) { favMap.set(String(it.did), it); });
    document.querySelectorAll('.bcs-dyn-fav-btn').forEach(function (btn) {
      var did = btn.getAttribute('data-did');
      var on = favMap.has(String(did));
      btn.classList.toggle('on', on);
      btn.textContent = on ? '★' : '☆';
      btn.title = on ? '已收藏，点击管理' : '收藏这条动态';
    });
  }

  function getDid(card) {
    var n = card;
    for (var i = 0; i < 6 && n; i++, n = n.parentElement) {
      if (!n.getAttribute) continue;
      var keys = ['data-did', 'data-id', 'data-dynamic-id', 'did'];
      for (var k = 0; k < keys.length; k++) {
        var v = n.getAttribute(keys[k]);
        if (v && /^\d{6,}$/.test(String(v).trim())) return String(v).trim();
      }
    }
    var a = card.querySelector('a[href*="t.bilibili.com/"]');
    if (a) {
      var m = (a.getAttribute('href') || '').match(/t\.bilibili\.com\/(\d{6,})/);
      if (m) return m[1];
    }
    var pm = location.pathname.match(/^\/(\d{6,})\/?$/);
    if (pm) return pm[1];
    return null;
  }

  function extractCard(card, did) {
    var nameEl = card.querySelector('.bili-dyn-title__text, .bili-dyn-item__name, .bili-dyn-title');
    var avatarEl = card.querySelector('.bili-dyn-avatar img, .bili-dyn-item__avatar img');
    var spaceA = card.querySelector('a[href*="space.bilibili.com/"]');
    var mid = spaceA ? ((spaceA.getAttribute('href') || '').match(/space\.bilibili\.com\/(\d+)/) || [])[1] || '' : '';
    var bodyEl = card.querySelector('.bili-dyn-item__body');
    var timeEl = card.querySelector('.bili-dyn-time');
    var imgs = [];
    if (bodyEl) {
      bodyEl.querySelectorAll('img').forEach(function (img) {
        var src = img.currentSrc || img.src || '';
        if (/hdslb\.com/.test(src) && !/face|avatar|garb/i.test(src)) imgs.push(src);
      });
    }
    var text = bodyEl ? (bodyEl.innerText || '') : '';
    return {
      did: String(did),
      url: 'https://t.bilibili.com/' + did,
      author: nameEl ? (nameEl.innerText || '').trim() : '',
      mid: mid,
      avatar: avatarEl ? (avatarEl.currentSrc || avatarEl.src || '') : '',
      text: text.replace(/\s+/g, ' ').trim().slice(0, 1500),
      images: imgs.slice(0, 9),
      timeText: timeEl ? (timeEl.innerText || '').trim() : '',
      savedAt: Date.now()
    };
  }

  function placePop(btn) {
    var r = btn.getBoundingClientRect();
    var w = 320;
    var left = Math.min(r.left, window.innerWidth - w - 12);
    left = Math.max(12, left);
    var top = r.bottom + 8;
    if (top + 360 > window.innerHeight) top = Math.max(12, r.top - 368);
    el.pop.style.left = left + 'px';
    el.pop.style.top = top + 'px';
  }

  async function openPop(btn) {
    var card = btn.closest('.bili-dyn-item, .bili-dyn-list__item') || btn.parentElement;
    var did = btn.getAttribute('data-did');
    current = { did: did, btn: btn, card: card };
    clearHint();
    el.pop.classList.add('open');
    placePop(btn);
    var item = favMap.get(String(did));
    var folders = await BiliFav.listFolders();
    await fillFolders(item ? item.folderId : folders[0].id);
    el.note.value = item ? (item.note || '') : '';
    el.newName.value = '';
    el.newName.style.display = 'none';
    if (item) {
      el.sub.textContent = '已收藏到「' + folderName(folders, item.folderId) + '」';
      el.ok.textContent = '保存修改';
      el.danger.style.display = 'inline-block';
    } else {
      el.sub.textContent = '选择收藏夹，收藏后可在插件面板里查看';
      el.ok.textContent = '收藏';
      el.danger.style.display = 'none';
    }
  }

  function folderName(folders, id) {
    var f = folders.find(function (x) { return x.id === id; });
    return f ? f.name : '默认收藏夹';
  }

  function closePop() {
    if (el.pop) el.pop.classList.remove('open');
    current = null;
  }

  async function onSave() {
    if (!current) return;
    var card = current.card;
    var data = extractCard(card, current.did);
    data.folderId = el.sel.value;
    data.note = (el.note.value || '').trim();
    try {
      await BiliFav.saveItem(data);
      await refreshFavMap();
      closePop();
    } catch (e) {
      showHint(e.message || '保存失败');
    }
  }

  async function onRemove() {
    if (!current) return;
    try {
      await BiliFav.deleteItem(current.did);
      await refreshFavMap();
      closePop();
    } catch (e) {
      showHint(e.message || '删除失败');
    }
  }

  function injectBtn(card) {
    if (card.querySelector('.bcs-dyn-fav-btn')) return;
    var did = getDid(card);
    if (!did) return;
    var btn = mk('button', 'bcs-dyn-fav-btn', '☆');
    btn.type = 'button';
    btn.setAttribute('data-did', did);
    btn.title = '收藏这条动态';
    if (favMap.has(String(did))) {
      btn.classList.add('on');
      btn.textContent = '★';
      btn.title = '已收藏，点击管理';
    }
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (current && current.did === did && el.pop.classList.contains('open')) {
        closePop();
        return;
      }
      openPop(btn);
    });
    var footer = card.querySelector('.bili-dyn-item__footer, .bili-dyn-action');
    if (footer) {
      footer.insertBefore(btn, footer.firstChild);
    } else {
      var more = card.querySelector('.bili-dyn-item__more');
      var holder = more ? more.parentElement : card.querySelector('.bili-dyn-item__header');
      if (holder) holder.insertBefore(btn, more || null);
      else card.appendChild(btn);
    }
  }

  function scan() {
    var cards = document.querySelectorAll('.bili-dyn-item, .bili-dyn-list__item');
    for (var i = 0; i < cards.length; i++) injectBtn(cards[i]);
  }

  function mountFab() {
    if (document.getElementById('bcs-dyn-fab')) return;
    var btn = mk('button', 'bcs-dyn-fab', '★');
    btn.id = 'bcs-dyn-fab';
    btn.type = 'button';
    btn.title = '打开动态收藏夹';
    btn.addEventListener('click', function () {
      try { chrome.runtime.sendMessage({ type: 'open-collect' }); } catch (e) {}
    });
    document.documentElement.appendChild(btn);
  }

  async function start() {
    pageStyle();
    mountPop();
    mountFab();
    await refreshFavMap();
    scan();
    observer = new MutationObserver(function () {
      clearTimeout(start._t);
      start._t = setTimeout(scan, 300);
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['data-did']
    });
    BiliFav.onChange(refreshFavMap);
    var lastHref = location.href;
    setInterval(function () {
      if (location.href !== lastHref) {
        lastHref = location.href;
        setTimeout(function () { refreshFavMap().then(scan); }, 500);
      }
    }, 1000);
  }

  start();
})();
