/**
 * page-audit 的瀏覽器自測（零依賴；需要本機已裝 Playwright，沒有就略過）。不接進契約——契約只守結構、不開瀏覽器。
 *   node scripts/page-audit-selftest.mjs
 *   PLAYWRIGHT_MODULE=<playwright 或 playwright-core 套件目錄> node scripts/page-audit-selftest.mjs
 *   PAGE_AUDIT_SCRIPT=<別的 page-audit.js> …   # 突變測試：拿改壞的版本跑，確認會變紅
 * exit 0 = 全過；1 = 有不符；2 = 略過（找不到 Playwright 或瀏覽器，訊息會說怎麼裝）。
 *
 * 做什麼：起一個只服務 scripts/test-fixtures/page-audit/ 的本機伺服器，在 1280×720 與 390×844 兩個視口，
 * 用和 Playwright MCP browser_evaluate 相同的方式（整檔原文當函式字串）注入 scripts/page-audit.js，核對 expected.json：
 *   - clean.html：零 FAIL 零 WARN
 *   - broken.html：出現的檢查 id 恰為 expected.broken（不多不少）
 *   - broken_targets：指定的缺陷都有被抓到（id 相同，target 或 measured 含指定字串）
 */
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, extname, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const FX = join(HERE, 'test-fixtures', 'page-audit');
const VIEWPORTS = [[1280, 720], [390, 844]];
const TYPES = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };

/** 找 Playwright：環境變數指定的目錄優先，其次從目前目錄與本檔目錄解析 playwright / playwright-core。找不到回 null。 */
function loadPlaywright() {
  const tries = [];
  if (process.env.PLAYWRIGHT_MODULE) tries.push(() => createRequire(join(process.cwd(), 'x.js'))(resolve(process.env.PLAYWRIGHT_MODULE)));
  for (const base of [join(process.cwd(), 'x.js'), join(HERE, 'x.js')]) for (const name of ['playwright', 'playwright-core']) tries.push(() => createRequire(base)(name));
  for (const t of tries) { try { const m = t(); if (m && m.chromium) return m; } catch { /* 試下一個 */ } }
  return null;
}

/** 只服務 fixture 目錄的靜態伺服器；路徑跳出目錄一律 404。回傳 { server, base }。 */
function serve() {
  const server = createServer((req, res) => {
    const p = normalize(join(FX, decodeURIComponent(new URL(req.url, 'http://x').pathname)));
    if (!p.startsWith(FX + sep) || !existsSync(p)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[extname(p)] || 'application/octet-stream' });
    res.end(readFileSync(p));
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok({ server, base: `http://127.0.0.1:${server.address().port}/` })));
}

/** 跑一頁一個視口：先設 maxPerCheck 讓明細不被截斷，再整檔原文注入。 */
async function auditPage(browser, url, [width, height], src) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  try {
    const page = await ctx.newPage();
    await page.goto(url, { waitUntil: 'load' });
    await page.evaluate(() => { window.__PAGE_AUDIT__ = { maxPerCheck: 999 }; });
    const f = new Function(); f.toString = () => src;   // 與 MCP browser_evaluate 相同：把整段原文當函式運算式求值
    return await page.evaluate(f);
  } finally { await ctx.close(); }
}

/** 主流程：回傳 exit code。 */
async function main() {
  const pw = loadPlaywright();
  if (!pw) { console.log('SKIP  找不到 Playwright。裝法：npm i -D playwright（或設 PLAYWRIGHT_MODULE 指到已裝的 playwright / playwright-core 目錄）'); return 2; }
  let browser;
  try { browser = await pw.chromium.launch(); } catch (e) { console.log(`SKIP  Chromium 起不來：${e.message.split('\n')[0]}（npx playwright install chromium）`); return 2; }
  const src = readFileSync(process.env.PAGE_AUDIT_SCRIPT ? resolve(process.env.PAGE_AUDIT_SCRIPT) : join(HERE, 'page-audit.js'), 'utf8');
  const expected = JSON.parse(readFileSync(join(FX, 'expected.json'), 'utf8'));
  const { server, base } = await serve();
  const bad = [];
  try {
    for (const vp of VIEWPORTS) {
      const tag = `${vp[0]}x${vp[1]}`;
      const clean = await auditPage(browser, base + 'clean.html', vp, src);
      if (clean.summary.fail + clean.summary.warn) bad.push(`${tag} clean.html 應零報，得到 FAIL ${clean.summary.fail} / WARN ${clean.summary.warn}：${clean.results.map((r) => `${r.id} ${r.target}`).join('；')}`);
      const broken = await auditPage(browser, base + 'broken.html', vp, src);
      const got = Object.keys(broken.summary.by_check);
      const miss = expected.broken.filter((id) => !got.includes(id)), extra = got.filter((id) => !expected.broken.includes(id));
      if (miss.length || extra.length) bad.push(`${tag} broken.html 檢查 id 不符：缺 [${miss.join(', ')}] 多 [${extra.join(', ')}]`);
      for (const t of expected.broken_targets || []) {
        if (!broken.results.some((r) => r.id === t.id && (String(r.target).includes(t.contains) || String(r.measured).includes(t.contains)))) bad.push(`${tag} broken.html 沒抓到 ${t.id}「${t.contains}」（${t.why}）`);
      }
      if (clean.config_errors.length + broken.config_errors.length) bad.push(`${tag} 出現 config_errors：${[...clean.config_errors, ...broken.config_errors].join('；')}`);
      console.log(`${tag}  clean FAIL ${clean.summary.fail} / WARN ${clean.summary.warn}；broken FAIL ${broken.summary.fail} / WARN ${broken.summary.warn}、命中 ${got.length} 項`);
    }
  } finally { await browser.close(); server.close(); }
  console.log(`page-audit.js ${Buffer.byteLength(src)} bytes 原文注入`);
  if (bad.length) { for (const b of bad) console.log(`FAIL  ${b}`); return 1; }
  console.log('PASS  clean 零報、broken 每項命中、指定缺陷都抓到（兩個視口）');
  return 0;
}

main().then((code) => { process.exitCode = code; }, (e) => { console.error(e); process.exitCode = 1; });
