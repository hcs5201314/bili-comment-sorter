import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');

// ---- 1. 校验 MD5 实现 ----
const md5src = fs.readFileSync(path.join(root, 'content/md5.js'), 'utf8');
new Function('self', md5src)(globalThis);
const md5 = globalThis.BiliMD5;

const samples = ['', 'abc', '中文测试', 'a=1&b=2wts=1700000000' + 'abcdefghijklmnopqrstuvwxyz012345',
  'hello world', '!@#$%^&*()_+'];
let md5ok = true;
for (const s of samples) {
  const mine = md5(s);
  const ref = crypto.createHash('md5').update(s, 'utf8').digest('hex');
  if (mine !== ref) {
    md5ok = false;
    console.log(`[FAIL] md5(${JSON.stringify(s)}) = ${mine}, expected ${ref}`);
  }
}
console.log(md5ok ? '[OK] MD5 实现与 Node crypto 一致' : '[FAIL] MD5 实现有误');

// ---- 2. 校验 JS 语法 ----
const files = ['background.js', 'content/md5.js', 'content/wbi.js', 'content/store.js',
  'content/api.js', 'content/ui.js', 'content/main.js',
  'content/favstore.js', 'content/dynamic.js', 'content/dyn-main.js',
  'content/reply-main.js', 'content/reply-fav.js', 'content/timeline.js',
  'collect.js', 'timeline.js'];
let syntaxOk = true;
for (const f of files) {
  try {
    new Function(fs.readFileSync(path.join(root, f), 'utf8'));
  } catch (e) {
    syntaxOk = false;
    console.log(`[FAIL] ${f}: ${e.message}`);
  }
}
console.log(syntaxOk ? '[OK] 所有 JS 文件语法通过' : '[FAIL] 存在语法错误');

// ---- 3. 校验 manifest ----
try {
  const mf = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  const missing = [];
  const allJs = [];
  for (const cs of mf.content_scripts || []) allJs.push(...cs.js);
  allJs.push(mf.background.service_worker);
  for (const f of allJs) {
    if (!fs.existsSync(path.join(root, f))) missing.push(f);
  }
  for (const p of Object.values(mf.icons)) {
    if (!fs.existsSync(path.join(root, p))) missing.push(p);
  }
  // html 引用的脚本
  for (const page of ['collect.html', 'timeline.html']) {
    const html = fs.readFileSync(path.join(root, page), 'utf8');
    for (const m of html.matchAll(/<script src="([^"]+)"/g)) {
      if (!fs.existsSync(path.join(root, m[1]))) missing.push(m[1]);
    }
  }
  console.log(missing.length ? `[FAIL] manifest 引用缺失: ${missing.join(', ')}` : '[OK] manifest 引用文件齐全');
  console.log(`[OK] content_scripts 共 ${mf.content_scripts.length} 组，注入 ${allJs.length} 个脚本`);
} catch (e) {
  console.log('[FAIL] manifest 解析失败: ' + e.message);
}

// ---- 4. 匿名探测 B 站接口（不登录，主要看连通性与返回结构） ----
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0';

async function getJSON(url) {
  const r = await fetch(url, {
    headers: {
      'User-Agent': UA,
      'Referer': 'https://www.bilibili.com/',
      'Origin': 'https://www.bilibili.com',
      'Accept': 'application/json, text/plain, */*'
    }
  });
  const text = await r.text();
  try { return JSON.parse(text); } catch { return { parseError: text.slice(0, 120) }; }
}

try {
  const view = await getJSON('https://api.bilibili.com/x/web-interface/view?bvid=BV1xx411c7mD');
  console.log(`[API] view: code=${view.code} aid=${view.data?.aid} reply=${view.data?.stat?.reply}`);

  if (view.data?.aid) {
    const rep = await getJSON(
      `https://api.bilibili.com/x/v2/reply?type=1&oid=${view.data.aid}&sort=0&ps=20&pn=1`
    );
    const replies = rep.data?.replies || [];
    console.log(`[API] x/v2/reply: code=${rep.code} count=${rep.data?.page?.count} got=${replies.length}`);
    if (replies.length) {
      console.log(`[API] 前 5 条 ctime: ${replies.slice(0, 5).map(x => x.ctime).join(', ')}`);
      console.log(`[API] 前 3 条字段: ${Object.keys(replies[0]).slice(0, 12).join(',')}`);
    }
  }

  const nav = await getJSON('https://api.bilibili.com/x/web-interface/nav');
  const wbi = nav.data?.wbi_img;
  console.log(`[API] nav: code=${nav.code} wbi_img=${wbi ? '有' : '无'}`);
} catch (e) {
  console.log('[API] 探测失败: ' + e.message);
}
