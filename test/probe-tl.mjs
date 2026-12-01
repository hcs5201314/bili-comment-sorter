// 用登录态 cookie 验证空间动态接口（WBI 签名 + buvid3 bootstrap）
import crypto from 'node:crypto';
import fs from 'node:fs';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.0.0';
const MIXIN = [46,47,18,2,53,8,23,32,15,50,10,31,58,3,45,35,27,43,5,49,33,9,42,19,29,28,14,39,12,38,41,13,37,48,7,16,24,55,40,61,26,17,0,1,60,51,30,4,22,25,54,21,56,59,6,63,57,62,11,36,20,34,44,52];

function md5(s) { return crypto.createHash('md5').update(s, 'utf8').digest('hex'); }

function mixinKey(img, sub) {
  const orig = img + sub;
  return MIXIN.map((n) => orig[n]).join('').slice(0, 32);
}

function encWbi(params, img, sub) {
  const p = { ...params, wts: Math.round(Date.now() / 1000) };
  const q = Object.keys(p).sort()
    .map((k) => encodeURIComponent(k) + '=' + encodeURIComponent(String(p[k]).replace(/[!'()*]/g, '')))
    .join('&');
  return q + '&w_rid=' + md5(q + mixinKey(img, sub));
}

async function main() {
  const mid = process.argv[2] || '510024779';
  let cookie = '';
  try {
    const raw = fs.readFileSync(process.env.HOME + '/.dsh/bili-cookie.txt', 'utf8').trim();
    const m = raw.match(/SESSDATA=([^;\s]+)/);
    cookie = m ? 'SESSDATA=' + m[1] : raw;
  } catch { }

  // bootstrap：拿 buvid3 / b_nut
  const home = await fetch('https://www.bilibili.com/', { headers: { 'User-Agent': UA } });
  const sc = home.headers.getSetCookie ? home.headers.getSetCookie() : [];
  const session = sc.map((c) => c.split(';')[0]).filter(Boolean).join('; ');
  const full = [cookie, session].filter(Boolean).join('; ');
  console.log('[bootstrap] cookies:', full.slice(0, 80) + '…');

  // 取 WBI key
  const nav = await fetch('https://api.bilibili.com/x/web-interface/nav', {
    headers: { 'User-Agent': UA, Cookie: full, Referer: 'https://www.bilibili.com/' }
  });
  const navJ = await nav.json();
  const wbi = navJ?.data?.wbi_img;
  if (!wbi) { console.log('[FAIL] 无 wbi_img', JSON.stringify(navJ).slice(0, 200)); return; }
  const keyOf = (u) => u.slice(u.lastIndexOf('/') + 1).split('.')[0];
  const img = keyOf(wbi.img_url), sub = keyOf(wbi.sub_url);
  console.log('[wbi]', img, sub, 'isLogin:', navJ.data.isLogin);

  const q = encWbi({ host_mid: mid, features: 'itemOpusStyle', timezone_offset: -480, platform: 'web' }, img, sub);
  const res = await fetch('https://api.bilibili.com/x/polymer/web-dynamic/v1/feed/space?' + q, {
    headers: { 'User-Agent': UA, Cookie: full, Referer: `https://space.bilibili.com/${mid}/dynamic`, Origin: 'https://space.bilibili.com' }
  });
  const text = await res.text();
  let j = {};
  try { j = JSON.parse(text); } catch { }
  console.log('[feed/space] status:', res.status, 'code:', j.code, 'msg:', j.message);
  const d = j.data || {};
  console.log('items:', (d.items || []).length, 'has_more:', d.has_more, 'offset:', String(d.offset || '').slice(0, 30));
  if (d.items && d.items[0]) {
    const it = d.items[0];
    console.log('first:', it.id_str, it.type, it.modules?.module_author?.pub_time, (it.modules?.module_dynamic?.desc?.text || '').slice(0, 40));
  }
  if (!j.code && !(d.items || []).length) console.log('[head]', text.slice(0, 200));
}

main();
