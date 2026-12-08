/**
 * 最小靜態伺服器，給 verify-done 的文字節點豁免 smoke 用（Playwright MCP 擋 file://，見 memory）。
 *   node <plugin 根>/scripts/static-serve.mjs [root=docs] [port=8765]
 *   node <plugin 根>/scripts/static-serve.mjs --selftest
 * 有 MIME 表（`<script type="module">` 在空 Content-Type 下會被瀏覽器以 strict-MIME 擋掉、console 直接紅）、
 * 有 error handler（port 被占用時明確報 EADDRINUSE 而不是讓 browser_navigate 撞到別人的舊 server）、
 * 目錄請求補 index.html。跑完要主動結束（verify-done smoke 第 4 步）。
 * root 先轉成絕對路徑再比對：相對路徑（尤其 `.`）直接拿去比前綴會讓每個請求都 403。
 * 越界判斷用 relative()，不用字串前綴：root=site 時 site-other/ 不算在裡面。
 */
import { createServer, request } from 'node:http';
import { readFile, mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { extname, isAbsolute, join, relative, resolve } from 'node:path';
import { tmpdir } from 'node:os';

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };

function makeServer(rootArg) {
  const root = resolve(rootArg);
  return createServer(async (req, res) => {
    let p;
    try { p = decodeURIComponent(req.url.split('?')[0]); } catch { res.writeHead(400); return res.end(); }
    if (p.endsWith('/')) p += 'index.html';
    const file = resolve(root, '.' + p);
    const rel = relative(root, file);
    if (rel.startsWith('..') || isAbsolute(rel)) { res.writeHead(403); return res.end(); }
    try {
      const body = await readFile(file);
      res.writeHead(200, { 'Content-Type': MIME[extname(file).toLowerCase()] || 'application/octet-stream' });
      res.end(body);
    } catch { res.writeHead(404); res.end(); }
  });
}

function get(port, path) {
  return new Promise((ok, fail) => {
    const r = request({ host: '127.0.0.1', port, path }, (res) => { res.resume(); ok(res.statusCode); });
    r.on('error', fail); r.end();
  });
}

async function selftest() {
  const dir = await mkdtemp(join(tmpdir(), 'static-serve-'));
  await mkdir(join(dir, 'site', 'sub'), { recursive: true });
  await mkdir(join(dir, 'site-other'), { recursive: true });
  await writeFile(join(dir, 'site', 'index.html'), '<h1>ok</h1>');
  await writeFile(join(dir, 'site', 'sub', 'a.html'), '<h1>a</h1>');
  await writeFile(join(dir, 'site-other', 'secret.html'), 'no');
  const cwd = process.cwd();
  // [root, path, 預期狀態碼, 說明]
  const cases = [
    ['.', '/', 200, 'root=. 首頁（修正前 403）'],
    ['.', '/sub/a.html', 200, 'root=. 子目錄'],
    ['./', '/sub/', 404, 'root=./ 目錄沒有 index.html'],
    ['../site', '/', 200, 'root 是往上走的相對路徑'],
    [join(dir, 'site'), '/sub/a.html', 200, 'root 是絕對路徑'],
    ['.', '/%2e%2e/site-other/secret.html', 403, '走出 root 到名稱同前綴的兄弟目錄（修正前會回 200）'],
    ['.', '/%2e%2e/%2e%2e/x', 403, '走出 root 兩層'],
    ['.', '/%E0%A4%A', 400, '壞掉的百分比編碼不讓 server 當掉'],
  ];
  let failed = 0;
  try {
    process.chdir(join(dir, 'site'));
    for (const [root, path, want, why] of cases) {
      const server = makeServer(root);
      await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
      const got = await get(server.address().port, path).catch((e) => `error ${e.code}`);
      server.close();
      const pass = got === want;
      if (!pass) failed++;
      console.log(`${pass ? 'PASS' : 'FAIL'}  ${why}：root=${root === join(dir, 'site') ? '<絕對路徑>' : root} ${path} → ${got}（預期 ${want}）`);
    }
  } finally {
    process.chdir(cwd);
    await rm(dir, { recursive: true, force: true });
  }
  console.log(failed ? `static-serve selftest: ${failed} FAIL` : 'static-serve selftest: ALL PASS');
  process.exit(failed ? 1 : 0);
}

if (process.argv[2] === '--selftest') {
  await selftest();
} else {
  const root = process.argv[2] || 'docs';
  const port = Number(process.argv[3] || 8765);
  const server = makeServer(root);
  server.on('error', (e) => { console.error(`static-serve: ${e.code} on port ${port}（${e.code === 'EADDRINUSE' ? '有舊 server 沒關，先 kill' : e.message}）`); process.exit(1); });
  server.listen(port, () => console.log(`static-serve: http://localhost:${port}/ ← ${resolve(root)}`));
}
