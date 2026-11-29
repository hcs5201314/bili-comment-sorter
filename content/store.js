// 本地缓存（IndexedDB；不可用时退化为内存）
(function (global) {
  'use strict';

  var DB_NAME = 'bili-comment-sorter';
  var STORE = 'videos';
  var dbp = null;
  var mem = new Map();

  function open() {
    if (dbp) return dbp;
    dbp = new Promise(function (resolve) {
      try {
        var req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = function () {
          var db = req.result;
          if (!db.objectStoreNames.contains(STORE)) {
            db.createObjectStore(STORE, { keyPath: 'bvid' });
          }
        };
        req.onsuccess = function () { resolve(req.result); };
        req.onerror = function () { resolve(null); };
      } catch (e) {
        resolve(null);
      }
    });
    return dbp;
  }

  async function get(bvid) {
    var db = await open();
    if (!db) return mem.get(bvid) || null;
    return new Promise(function (resolve) {
      try {
        var tx = db.transaction(STORE, 'readonly');
        var req = tx.objectStore(STORE).get(bvid);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { resolve(null); };
      } catch (e) { resolve(null); }
    });
  }

  async function put(bvid, value) {
    var db = await open();
    if (!db) { mem.set(bvid, value); return; }
    return new Promise(function (resolve) {
      try {
        var tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).put(Object.assign({ bvid: bvid }, value));
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { resolve(); };
      } catch (e) { resolve(); }
    });
  }

  async function del(bvid) {
    mem.delete(bvid);
    var db = await open();
    if (!db) return;
    return new Promise(function (resolve) {
      try {
        var tx = db.transaction(STORE, 'readwrite');
        tx.objectStore(STORE).delete(bvid);
        tx.oncomplete = function () { resolve(); };
        tx.onerror = function () { resolve(); };
      } catch (e) { resolve(); }
    });
  }

  global.BiliStore = { get: get, put: put, del: del };
})(typeof self !== 'undefined' ? self : globalThis);
