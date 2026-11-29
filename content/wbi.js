// B 站 WBI 签名（备用评论通道 x/v2/reply/wbi/main 使用）
(function (global) {
  'use strict';

  var mixinKeyEncTab = [
    46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35,
    27, 43, 5, 49, 33, 9, 42, 19, 29, 28, 14, 39, 12, 38, 41, 13,
    37, 48, 7, 16, 24, 55, 40, 61, 26, 17, 0, 1, 60, 51, 30, 4,
    22, 25, 54, 21, 56, 59, 6, 63, 57, 62, 11, 36, 20, 34, 44, 52
  ];

  function getMixinKey(orig) {
    return mixinKeyEncTab.map(function (n) { return orig[n]; }).join('').slice(0, 32);
  }

  function encWbi(params, imgKey, subKey) {
    var mixinKey = getMixinKey(imgKey + subKey);
    var currTime = Math.round(Date.now() / 1000);
    var chrFilter = /[!'()*]/g;

    params = Object.assign({}, params, { wts: currTime });

    var query = Object.keys(params)
      .sort()
      .map(function (key) {
        var value = String(params[key]).replace(chrFilter, '');
        return encodeURIComponent(key) + '=' + encodeURIComponent(value);
      })
      .join('&');

    var wbiSign = global.BiliMD5(query + mixinKey);
    return query + '&w_rid=' + wbiSign;
  }

  var cache = null;

  async function fetchJSON(url) {
    try {
      var r = await fetch(url, { credentials: 'include' });
      return await r.json();
    } catch (e) {
      var res = await new Promise(function (resolve, reject) {
        chrome.runtime.sendMessage({ type: 'bili-fetch', url: url }, function (r) {
          if (chrome.runtime.lastError) return reject(new Error(chrome.runtime.lastError.message));
          resolve(r);
        });
      });
      if (!res || !res.ok) throw new Error('WBI key 请求失败');
      return JSON.parse(res.text);
    }
  }

  async function getWbiKeys() {
    if (cache && Date.now() - cache.at < 3600 * 1000) return cache.keys;
    var j = await fetchJSON('https://api.bilibili.com/x/web-interface/nav');
    var wbi = j && j.data && j.data.wbi_img;
    if (!wbi || !wbi.img_url || !wbi.sub_url) {
      throw new Error('拿不到 WBI key（可能未登录或被风控）');
    }
    function keyOf(u) {
      var name = u.slice(u.lastIndexOf('/') + 1);
      return name.slice(0, name.lastIndexOf('.'));
    }
    var keys = { img: keyOf(wbi.img_url), sub: keyOf(wbi.sub_url) };
    cache = { at: Date.now(), keys: keys };
    return keys;
  }

  global.BiliWbi = { encWbi: encWbi, getWbiKeys: getWbiKeys };
})(typeof self !== 'undefined' ? self : globalThis);
