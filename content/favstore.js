// 动态收藏数据层：chrome.storage.local（content script / 管理页共享同一份）
(function (global) {
  'use strict';

  var KEY_FOLDERS = 'bcs_fav_folders';
  var KEY_ITEMS = 'bcs_fav_items';
  var KEY_COMMENTS = 'bcs_fav_comments';
  var DEFAULT_FOLDER = { id: 'f_default', name: '默认收藏夹', createdAt: 0 };

  function get(keys) {
    return new Promise(function (resolve) {
      try {
        chrome.storage.local.get(keys, function (r) { resolve(r || {}); });
      } catch (e) { resolve({}); }
    });
  }

  function set(obj) {
    return new Promise(function (resolve) {
      try {
        chrome.storage.local.set(obj, function () { resolve(); });
      } catch (e) { resolve(); }
    });
  }

  function uid(prefix) {
    return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  async function listFolders() {
    var r = await get([KEY_FOLDERS]);
    var folders = Array.isArray(r[KEY_FOLDERS]) ? r[KEY_FOLDERS].slice() : [];
    if (!folders.some(function (f) { return f.id === DEFAULT_FOLDER.id; })) {
      folders.unshift(Object.assign({}, DEFAULT_FOLDER));
      await set({ [KEY_FOLDERS]: folders });
    }
    return folders;
  }

  async function saveFolder(folder) {
    var folders = await listFolders();
    var name = (folder.name || '').trim();
    if (!name) throw new Error('收藏夹名称不能为空');
    var exist = folders.find(function (f) { return f.id === folder.id; });
    if (exist) {
      exist.name = name;
    } else {
      folders.push({ id: folder.id || uid('f'), name: name, createdAt: Date.now() });
    }
    await set({ [KEY_FOLDERS]: folders });
    return folders;
  }

  async function deleteFolder(id) {
    if (id === DEFAULT_FOLDER.id) throw new Error('默认收藏夹不能删除');
    var folders = await listFolders();
    var idx = folders.findIndex(function (f) { return f.id === id; });
    if (idx < 0) return folders;
    folders.splice(idx, 1);
    var r = await get([KEY_ITEMS]);
    var items = Array.isArray(r[KEY_ITEMS]) ? r[KEY_ITEMS] : [];
    items.forEach(function (it) { if (it.folderId === id) it.folderId = DEFAULT_FOLDER.id; });
    await set({ [KEY_FOLDERS]: folders, [KEY_ITEMS]: items });
    return folders;
  }

  async function listItems() {
    var r = await get([KEY_ITEMS]);
    return Array.isArray(r[KEY_ITEMS]) ? r[KEY_ITEMS].slice() : [];
  }

  async function getItem(did) {
    var items = await listItems();
    return items.find(function (it) { return String(it.did) === String(did); }) || null;
  }

  // 收藏项唯一键：动态用 did，视频用 bvid；旧数据没有 key 字段时回退 did
  function itemKey(it) {
    return String(it.key || it.did || '');
  }

  async function findItemByKey(key) {
    var items = await listItems();
    return items.find(function (it) { return itemKey(it) === String(key); }) || null;
  }

  async function saveItem(item) {
    var items = await listItems();
    var record = Object.assign({}, item, { savedAt: item.savedAt || Date.now() });
    if (!record.key) record.key = itemKey(item);
    var i = items.findIndex(function (it) { return itemKey(it) === record.key; });
    if (i >= 0) items[i] = Object.assign({}, items[i], record);
    else items.unshift(record);
    await set({ [KEY_ITEMS]: items });
    return record;
  }

  async function deleteItem(did) {
    var items = await listItems();
    var next = items.filter(function (it) { return itemKey(it) !== String(did); });
    await set({ [KEY_ITEMS]: next });
    return next;
  }

  async function moveItem(did, folderId) {
    var items = await listItems();
    var it = items.find(function (x) { return itemKey(x) === String(did); });
    if (it) it.folderId = folderId;
    await set({ [KEY_ITEMS]: items });
    return items;
  }

  // ---------- 评论收藏 ----------

  async function listComments() {
    var r = await get([KEY_COMMENTS]);
    return Array.isArray(r[KEY_COMMENTS]) ? r[KEY_COMMENTS].slice() : [];
  }

  async function getComment(rpid) {
    var list = await listComments();
    return list.find(function (c) { return String(c.rpid) === String(rpid); }) || null;
  }

  async function saveComment(rec) {
    var list = await listComments();
    var record = Object.assign({}, rec, { savedAt: rec.savedAt || Date.now() });
    var i = list.findIndex(function (c) { return String(c.rpid) === String(record.rpid); });
    if (i >= 0) list[i] = record;
    else list.unshift(record);
    await set({ [KEY_COMMENTS]: list });
    return record;
  }

  async function deleteComment(rpid) {
    var list = await listComments();
    var next = list.filter(function (c) { return String(c.rpid) !== String(rpid); });
    await set({ [KEY_COMMENTS]: next });
    return next;
  }

  async function commentsByKey(key) {
    var list = await listComments();
    return list.filter(function (c) { return String(c.key) === String(key); });
  }

  async function moveComment(rpid, folderId) {
    var list = await listComments();
    var it = list.find(function (c) { return String(c.rpid) === String(rpid); });
    if (it) it.folderId = folderId;
    await set({ [KEY_COMMENTS]: list });
    return list;
  }

  async function commentCounts() {
    var list = await listComments();
    var map = {};
    list.forEach(function (c) {
      map[c.key] = (map[c.key] || 0) + 1;
      if (c.folderId) map['folder:' + c.folderId] = (map['folder:' + c.folderId] || 0) + 1;
    });
    return map;
  }

  // 按名字找收藏夹，没有就建一个（用于「同作者自动归组」）
  async function ensureFolder(name) {
    var folders = await listFolders();
    var hit = folders.find(function (f) { return f.name === name; });
    if (hit) return hit.id;
    var id = uid('f');
    folders.push({ id: id, name: name, createdAt: Date.now(), auto: true });
    await set({ [KEY_FOLDERS]: folders });
    return id;
  }

  // 收藏一条评论，同时确保它的父视频/动态也在收藏里（同一收藏夹）
  async function saveCommentWithParent(rec) {
    var folderId = rec.folderId || DEFAULT_FOLDER.id;
    // 同一个作者的动态/视频默认归到一个以作者名命名的收藏夹里
    if (rec.autoFolder !== false && rec.targetAuthor) {
      folderId = await ensureFolder(String(rec.targetAuthor).trim());
    }
    var parent = await findItemByKey(rec.key);
    if (!parent && rec.targetUrl) {
      parent = await saveItem({
        key: rec.key,
        did: rec.key,
        type: rec.oidType || 'video',
        url: rec.targetUrl,
        title: rec.targetTitle || '',
        text: rec.targetText || '',
        author: rec.targetAuthor || '',
        avatar: rec.targetAvatar || '',
        pubTime: rec.pubTime || 0,
        timeText: rec.targetTimeText || '',
        auto: true,
        folderId: folderId
      });
    } else if (parent && rec.targetAuthor && !parent.author) {
      parent = await saveItem(Object.assign({}, parent, {
        author: rec.targetAuthor,
        avatar: parent.avatar || rec.targetAvatar || '',
        pubTime: parent.pubTime || rec.pubTime || 0,
        timeText: parent.timeText || rec.targetTimeText || ''
      }));
    }
    var saved = await saveComment(Object.assign({}, rec, { folderId: folderId }));
    return { comment: saved, parent: parent };
  }

  async function counts() {
    var items = await listItems();
    var map = {};
    items.forEach(function (it) { map[it.folderId] = (map[it.folderId] || 0) + 1; });
    return map;
  }

  async function exportAll() {
    var folders = await listFolders();
    var items = await listItems();
    var comments = await listComments();
    return JSON.stringify({ version: 2, exportedAt: new Date().toISOString(), folders: folders, items: items, comments: comments }, null, 2);
  }

  async function importAll(text) {
    var data = typeof text === 'string' ? JSON.parse(text) : text;
    var folders = Array.isArray(data.folders) ? data.folders : [];
    var items = Array.isArray(data.items) ? data.items : [];
    var comments = Array.isArray(data.comments) ? data.comments : [];
    if (!folders.some(function (f) { return f.id === DEFAULT_FOLDER.id; })) folders.unshift(Object.assign({}, DEFAULT_FOLDER));
    await set({ [KEY_FOLDERS]: folders, [KEY_ITEMS]: items, [KEY_COMMENTS]: comments });
    return { folders: folders.length, items: items.length, comments: comments.length };
  }

  function onChange(cb) {
    try {
      chrome.storage.onChanged.addListener(function (changes, area) {
        if (area !== 'local') return;
        if (changes[KEY_FOLDERS] || changes[KEY_ITEMS] || changes[KEY_COMMENTS]) cb();
      });
    } catch (e) { /* ignore */ }
  }

  global.BiliFav = {
    DEFAULT_FOLDER: DEFAULT_FOLDER,
    listFolders: listFolders,
    saveFolder: saveFolder,
    deleteFolder: deleteFolder,
    ensureFolder: ensureFolder,
    listItems: listItems,
    getItem: getItem,
    itemKey: itemKey,
    findItemByKey: findItemByKey,
    saveItem: saveItem,
    deleteItem: deleteItem,
    moveItem: moveItem,
    counts: counts,
    listComments: listComments,
    getComment: getComment,
    saveComment: saveComment,
    deleteComment: deleteComment,
    commentsByKey: commentsByKey,
    moveComment: moveComment,
    commentCounts: commentCounts,
    saveCommentWithParent: saveCommentWithParent,
    exportAll: exportAll,
    importAll: importAll,
    onChange: onChange
  };
})(typeof self !== 'undefined' ? self : globalThis);
