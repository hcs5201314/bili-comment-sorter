// 收藏管理页逻辑
(function () {
  'use strict';

  var state = {
    folders: [],
    items: [],
    comments: [],
    folderId: null, // null = 全部
    keyword: '',
    sortDir: -1 // -1 = 最新在前，1 = 最早在前（按作者动态的发布时间）
  };

  var $ = function (id) { return document.getElementById(id); };
  var foldersEl = $('folders');
  var gridEl = $('grid');
  var emptyEl = $('empty');
  var statEl = $('stat');
  var toastEl = $('toast');
  var searchEl = $('search');

  function toast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { toastEl.classList.remove('show'); }, 1800);
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function folderName(id) {
    var f = state.folders.find(function (x) { return x.id === id; });
    return f ? f.name : '默认收藏夹';
  }

  async function reload() {
    state.folders = await BiliFav.listFolders();
    state.items = await BiliFav.listItems();
    state.comments = await BiliFav.listComments();
    if (state.folderId && !state.folders.some(function (f) { return f.id === state.folderId; })) {
      state.folderId = null;
    }
    render();
  }

  function render() {
    renderFolders();
    renderGrid();
    statEl.textContent = '共 ' + state.items.length + ' 条收藏 · ' + state.comments.length + ' 条评论 · ' + state.folders.length + ' 个收藏夹';
  }

  function renderFolders() {
    foldersEl.replaceChildren();
    var counts = {};
    state.items.forEach(function (it) { counts[it.folderId] = (counts[it.folderId] || 0) + 1; });

    var all = el('div', 'folder' + (state.folderId === null ? ' active' : ''));
    all.appendChild(el('span', 'name', '全部收藏'));
    all.appendChild(el('span', 'cnt', String(state.items.length)));
    all.addEventListener('click', function () { state.folderId = null; render(); });
    foldersEl.appendChild(all);

    state.folders.forEach(function (f) {
      var row = el('div', 'folder' + (state.folderId === f.id ? ' active' : ''));
      var first = state.items.find(function (it) { return it.folderId === f.id; });
      if (first && first.avatar) {
        var av = el('img', 'fav');
        av.src = first.avatar;
        av.onerror = function () { av.style.display = 'none'; };
        row.appendChild(av);
      }
      row.appendChild(el('span', 'name', f.name));
      row.appendChild(el('span', 'cnt', String(counts[f.id] || 0)));
      var ops = el('span', 'ops');
      var rn = el('button', null, '改名');
      rn.title = '重命名';
      rn.addEventListener('click', async function (e) {
        e.stopPropagation();
        var name = window.prompt('新的收藏夹名称', f.name);
        if (!name || !name.trim()) return;
        try { await BiliFav.saveFolder({ id: f.id, name: name.trim() }); await reload(); toast('已改名'); }
        catch (err) { toast(err.message || '改名失败'); }
      });
      var del = el('button', null, '删除');
      del.title = '删除收藏夹（里面的收藏会移到默认收藏夹）';
      del.addEventListener('click', async function (e) {
        e.stopPropagation();
        if (f.id === BiliFav.DEFAULT_FOLDER.id) { toast('默认收藏夹不能删除'); return; }
        if (!window.confirm('删除收藏夹「' + f.name + '」？里面的收藏会移到默认收藏夹。')) return;
        try { await BiliFav.deleteFolder(f.id); await reload(); toast('已删除'); }
        catch (err) { toast(err.message || '删除失败'); }
      });
      ops.appendChild(rn);
      ops.appendChild(del);
      row.appendChild(ops);
      row.addEventListener('click', function () { state.folderId = f.id; render(); });
      foldersEl.appendChild(row);
    });

    var box = el('div', 'newfolder');
    var input = el('input');
    input.placeholder = '新建收藏夹';
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') createFolder(input);
    });
    var btn = el('button', 'primary', '＋');
    btn.title = '新建收藏夹';
    btn.addEventListener('click', function () { createFolder(input); });
    box.appendChild(input);
    box.appendChild(btn);
    foldersEl.appendChild(box);
  }

  async function createFolder(input) {
    var name = (input.value || '').trim();
    if (!name) { input.focus(); return; }
    try {
      await BiliFav.saveFolder({ name: name });
      input.value = '';
      await reload();
      toast('已创建');
    } catch (err) {
      toast(err.message || '创建失败');
    }
  }

  function filtered() {
    var kw = (state.keyword || '').trim().toLowerCase();
    return state.items
      .filter(function (it) { return !state.folderId || it.folderId === state.folderId; })
      .filter(function (it) {
        if (!kw) return true;
        var hay = [it.text, it.title, it.author, it.note, it.timeText].join(' ').toLowerCase();
        return hay.indexOf(kw) >= 0;
      })
      // 按「作者动态的发布时间」排；没有发布时间的老数据退回收藏时间
      .sort(function (a, b) {
        var ta = a.pubTime || a.savedAt || 0;
        var tb = b.pubTime || b.savedAt || 0;
        return (tb - ta) * (state.sortDir === 1 ? -1 : 1);
      });
  }

  function renderGrid() {
    gridEl.replaceChildren();
    var arr = filtered();
    emptyEl.style.display = arr.length ? 'none' : 'block';
    arr.forEach(function (it) { gridEl.appendChild(card(it)); });

    var title = state.folderId ? folderName(state.folderId) : '全部收藏';
    $('vtitle').textContent = title;
    var nCmt = arr.reduce(function (s, it) { return s + commentsOf(it).length; }, 0);
    $('vmeta').textContent = arr.length + ' 条收藏' + (nCmt ? ' · ' + nCmt + ' 条评论' : '') +
      ' · 按发布时间' + (state.sortDir === 1 ? '从早到晚' : '从晚到早');
  }

  function openUrl(url) {
    try {
      chrome.tabs.create({ url: url });
    } catch (e) {
      window.open(url, '_blank');
    }
  }

  function card(it) {
    var c = el('div', 'card');
    c.title = '打开原页面';

    var tag = el('span', 'tag' + (it.type === 'video' ? ' video' : ''), it.type === 'video' ? '视频' : '动态');
    c.appendChild(tag);

    var head = el('div', 'head');
    var avatar = el('img');
    avatar.src = it.avatar || 'icons/icon48.png';
    avatar.onerror = function () { avatar.src = 'icons/icon48.png'; };
    head.appendChild(avatar);
    var who = el('div', 'who');
    who.appendChild(el('b', null, it.author || it.title || '未知作者'));
    who.appendChild(el('span', null, it.timeText || new Date((it.pubTime || it.savedAt || Date.now()) * 1000).toLocaleString()));
    head.appendChild(who);
    c.appendChild(head);

    if (it.text) c.appendChild(el('div', 'body', it.text));

    if (it.images && it.images.length) {
      var pics = el('div', 'pics');
      it.images.slice(0, 4).forEach(function (src) {
        var img = el('img');
        img.src = src;
        img.loading = 'lazy';
        pics.appendChild(img);
      });
      c.appendChild(pics);
    }

    if (it.note) c.appendChild(el('div', 'note', '备注：' + it.note));

    var foot = el('div', 'foot');
    foot.appendChild(el('span', 'folder-tag', folderName(it.folderId)));
    var move = el('select');
    move.title = '移动到收藏夹';
    state.folders.forEach(function (f) {
      var o = document.createElement('option');
      o.value = f.id;
      o.textContent = f.name;
      if (f.id === it.folderId) o.selected = true;
      move.appendChild(o);
    });
    move.addEventListener('click', function (e) { e.stopPropagation(); });
    move.addEventListener('change', async function (e) {
      e.stopPropagation();
      await BiliFav.moveItem(it.did, move.value);
      await reload();
      toast('已移动');
    });
    foot.appendChild(move);
    var del = el('button', null, '删除');
    del.addEventListener('click', async function (e) {
      e.stopPropagation();
      if (!window.confirm('从收藏夹删除这条收藏？它的评论收藏会保留。')) return;
      await BiliFav.deleteItem(BiliFav.itemKey(it));
      await reload();
      toast('已删除');
    });
    foot.appendChild(del);
    c.appendChild(foot);

    var kids = commentsOf(it);
    if (kids.length) c.appendChild(commentBlock(kids, it));

    c.addEventListener('click', function () { openUrl(it.url); });
    return c;
  }

  function commentsOf(it) {
    var key = BiliFav.itemKey(it);
    return state.comments
      .filter(function (c) { return String(c.key) === key; })
      .sort(function (a, b) { return (b.savedAt || 0) - (a.savedAt || 0); });
  }

  function commentUrl(c) {
    if (!c.targetUrl) return c.targetUrl || '#';
    if (c.oidType === 'video') return c.targetUrl + '#reply' + c.rpid;
    return c.targetUrl;
  }

  function commentBlock(list, parent) {
    var box = el('div', 'cbox');
    var head = el('div', 'chead');
    var title = el('span', 'ctitle', '★ ' + list.length + ' 条评论收藏');
    head.appendChild(title);
    var toggle = el('button', 'ctoggle', '收起');
    head.appendChild(toggle);
    box.appendChild(head);

    var body = el('div', 'cbody');
    list.forEach(function (c) {
      var row = el('div', 'crow');
      var top = el('div', 'ctop');
      var who = el('b', null, c.author || '匿名用户');
      top.appendChild(who);
      top.appendChild(el('span', 'ctime', c.ctime ? new Date(c.ctime * 1000).toLocaleDateString() : ''));
      var jump = el('button', 'cjump', '跳转 ↗');
      jump.title = '打开原页面并定位到这条评论';
      jump.addEventListener('click', function (e) {
        e.stopPropagation();
        openUrl(commentUrl(c));
      });
      top.appendChild(jump);
      var rm = el('button', 'crm', '×');
      rm.title = '移除这条评论收藏';
      rm.addEventListener('click', async function (e) {
        e.stopPropagation();
        await BiliFav.deleteComment(c.rpid);
        await reload();
        toast('已移除');
      });
      top.appendChild(rm);
      row.appendChild(top);
      if (c.text) row.appendChild(el('div', 'ctext', c.text));
      if (c.note) row.appendChild(el('div', 'cnote', '备注：' + c.note));
      body.appendChild(row);
    });
    box.appendChild(body);

    toggle.addEventListener('click', function (e) {
      e.stopPropagation();
      var hidden = body.style.display === 'none';
      body.style.display = hidden ? 'block' : 'none';
      toggle.textContent = hidden ? '收起' : '展开';
    });
    return box;
  }

  searchEl.addEventListener('input', function () {
    state.keyword = searchEl.value;
    renderGrid();
  });

  function setSort(dir) {
    state.sortDir = dir;
    $('sortAsc').classList.toggle('on', dir === 1);
    $('sortDesc').classList.toggle('on', dir === -1);
    renderGrid();
  }
  $('sortAsc').addEventListener('click', function () { setSort(1); });
  $('sortDesc').addEventListener('click', function () { setSort(-1); });

  $('export').addEventListener('click', async function () {
    var text = await BiliFav.exportAll();
    var blob = new Blob([text], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'bili-dynamic-favs-' + new Date().toISOString().slice(0, 10) + '.json';
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 3000);
    toast('已导出');
  });

  $('import').addEventListener('click', function () { $('file').click(); });
  $('file').addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0];
    if (!f) return;
    var reader = new FileReader();
    reader.onload = async function () {
      try {
        var data = JSON.parse(reader.result);
        if (!window.confirm('导入会覆盖当前全部收藏（' + state.items.length + ' 条），继续？')) return;
        var n = await BiliFav.importAll(data);
        await reload();
        toast('已导入 ' + n.items + ' 条');
      } catch (err) {
        toast('导入失败：文件格式不对');
      }
      e.target.value = '';
    };
    reader.readAsText(f);
  });

  BiliFav.onChange(reload);
  reload();
})();
