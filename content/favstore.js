// 动态收藏数据层：chrome.storage.local（content script / 管理页共享同一份）
(function (global) {
  'use strict';

  var KEY_FOLDERS = 'bcs_fav_folders';
  var KEY_ITEMS = 'bcs_fav_items';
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

  async function saveItem(item) {
    var items = await listItems();
    var i = items.findIndex(function (it) { return String(it.did) === String(item.did); });
    var record = Object.assign({}, item, { savedAt: item.savedAt || Date.now() });
    if (i >= 0) items[i] = record;
    else items.unshift(record);
    await set({ [KEY_ITEMS]: items });
    return record;
  }

  async function deleteItem(did) {
    var items = await listItems();
    var next = items.filter(function (it) { return String(it.did) !== String(did); });
    await set({ [KEY_ITEMS]: next });
    return next;
  }

  async function moveItem(did, folderId) {
    var items = await listItems();
    var it = items.find(function (x) { return String(x.did) === String(did); });
    if (it) it.folderId = folderId;
    await set({ [KEY_ITEMS]: items });
    return items;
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
    return JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), folders: folders, items: items }, null, 2);
  }

  async function importAll(text) {
    var data = typeof text === 'string' ? JSON.parse(text) : text;
    var folders = Array.isArray(data.folders) ? data.folders : [];
    var items = Array.isArray(data.items) ? data.items : [];
    if (!folders.some(function (f) { return f.id === DEFAULT_FOLDER.id; })) folders.unshift(Object.assign({}, DEFAULT_FOLDER));
    await set({ [KEY_FOLDERS]: folders, [KEY_ITEMS]: items });
    return { folders: folders.length, items: items.length };
  }

  function onChange(cb) {
    try {
      chrome.storage.onChanged.addListener(function (changes, area) {
        if (area !== 'local') return;
        if (changes[KEY_FOLDERS] || changes[KEY_ITEMS]) cb();
      });
    } catch (e) { /* ignore */ }
  }

  global.BiliFav = {
    DEFAULT_FOLDER: DEFAULT_FOLDER,
    listFolders: listFolders,
    saveFolder: saveFolder,
    deleteFolder: deleteFolder,
    listItems: listItems,
    getItem: getItem,
    saveItem: saveItem,
    deleteItem: deleteItem,
    moveItem: moveItem,
    counts: counts,
    exportAll: exportAll,
    importAll: importAll,
    onChange: onChange
  };
})(typeof self !== 'undefined' ? self : globalThis);
