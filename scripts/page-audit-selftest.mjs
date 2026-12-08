/**
 * page-audit 的瀏覽器自測（零依賴；需要本機已裝 Playwright，沒有就略過）。不接進契約——契約只守結構、不開瀏覽器。
 *   node scripts/page-audit-selftest.mjs
 *   PLAYWRIGHT_MODULE=<playwright 或 playwright-core 套件目錄> node scripts/page-audit-selftest.mjs
 *   PAGE_AUDIT_SCRIPT=<別的 page-audit.js> …   # 突變測試：拿改壞的版本跑，確認會變紅
 *   PAGE_INVENTORY_SCRIPT=<別的 page-inventory.js> …   # 同上，換 page-inventory.js
 * exit 0 = 全過；1 = 有不符；2 = 略過（找不到 Playwright 或瀏覽器，訊息會說怎麼裝）。
 * 找 Playwright 的順序：PLAYWRIGHT_MODULE → 目前目錄 / 本檔目錄的 node_modules → npx 快取
 * （Windows：%LOCALAPPDATA%/npm-cache/_npx/<雜湊>/node_modules/；其他：~/.npm/_npx/<雜湊>/node_modules/），逐一試到瀏覽器起得來為止。
 *
 * 做什麼：起一個只服務 scripts/test-fixtures/page-audit/ 的本機伺服器，在 1280×720 與 390×844 兩個視口，
 * 用和 Playwright MCP browser_evaluate 相同的方式（整檔原文當函式字串）注入 scripts/page-audit.js，核對 expected.json：
 *   - clean.html：零 FAIL 零 WARN
 *   - broken.html：出現的檢查 id 恰為 expected.broken（不多不少）
 *   - broken_targets：指定的缺陷都有被抓到（id 相同，target 或 measured 含指定字串）
 *   - broken_skipped：指定的 id 有列進 skipped（量不到不能當及格）；skipped 每個 id 只出現一次
 *   - extra_pages：另外的小頁（例 broken-blank.html 整頁空白）必須命中 must_ids
 *   - list_caps：明細固定只列前幾筆的檢查（img-size），明細筆數 = cap、總數不被截
 *   - 基準比對吃得下真實量測結果：broken 對自己比新 FAIL 為 0；clean 對 broken 基準新 FAIL 為 0、修好＋沒比 = broken 的 FAIL 數
 *   - regress_pages：試跑踩到的漏量 / 誤報縮成的小頁，must 照抓、forbid 不報、skipped 理由、跑完的頁面狀態（after）、page-inventory 的結果
 *   - baseline_pairs：改版前的量測當基準比改版後，新 FAIL 必須是 0（插一條同 tag 的公告列不能讓舊問題變新的）
 *   - 每一頁每筆結果的 target 在頁面上恰好對到一個元素（id-duplicate 除外：那一項本來就是多個元素同 id）
 */
import { createServer } from 'node:http';
import { readFileSync, readdirSync, statSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import { createRequire } from 'node:module';
import { dirname, join, extname, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { compareBaseline } from './page-audit-baseline.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const FX = join(HERE, 'test-fixtures', 'page-audit');
const VIEWPORTS = [[1280, 720], [390, 844]];
const TYPES = { '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };

/** npx 快取裡的 playwright / playwright-core 套件目錄，新的在前。 */
function npxCandidates() {
  const roots = [process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'npm-cache', '_npx'), join(homedir(), '.npm', '_npx')].filter(Boolean);
  const out = [];
  for (const root of roots) {
    let dirs = []; try { dirs = readdirSync(root); } catch { continue; }
    for (const d of dirs) for (const name of ['playwright', 'playwright-core']) {
      const dir = join(root, d, 'node_modules', name);
      try { out.push({ dir, mtime: statSync(join(dir, 'package.json')).mtimeMs }); } catch { /* 這個快取沒有 */ }
    }
  }
  return out.sort((a, b) => b.mtime - a.mtime).map((x) => x.dir);
}

/**
 * 依序試每個 Playwright 來源，回傳第一個瀏覽器起得來的 { browser, from }；都不行回 { browser: null, tried }。
 * 逐一試到能啟動為止：npx 快取裡常有版本對不上已下載瀏覽器的套件。
 * 明確設了 PLAYWRIGHT_MODULE 就只用它：載入或啟動失敗回 { error }，不偷偷換別份（使用者指定的版本沒被測到卻顯示通過）。
 */
async function launchBrowser() {
  if (process.env.PLAYWRIGHT_MODULE) {
    const dir = resolve(process.env.PLAYWRIGHT_MODULE);
    let pw; try { pw = createRequire(join(process.cwd(), 'x.js'))(dir); } catch (e) { return { error: `PLAYWRIGHT_MODULE=${dir} 載入失敗：${e.message.split('\n')[0]}` }; }
    if (!pw || !pw.chromium) return { error: `PLAYWRIGHT_MODULE=${dir} 不是 playwright / playwright-core 套件（沒有 chromium）` };
    try { return { browser: await pw.chromium.launch(), from: dir }; } catch (e) { return { error: `PLAYWRIGHT_MODULE=${dir} 的 Chromium 起不來：${e.message.split('\n')[0]}（在該目錄執行 npx playwright install chromium）` }; }
  }
  const loaders = [];
  for (const base of [process.cwd(), HERE]) for (const name of ['playwright', 'playwright-core']) loaders.push([`${name}（從 ${base} 解析）`, () => createRequire(join(base, 'x.js'))(name)]);
  for (const dir of npxCandidates()) loaders.push([dir, () => createRequire(join(dir, 'x.js'))(dir)]);
  const tried = [];
  for (const [from, load] of loaders) {
    let pw; try { pw = load(); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND' || !/^(playwright|playwright-core)（/.test(from)) tried.push(`${from}：載入失敗 ${e.message.split('\n')[0]}`); continue; }
    if (!pw || !pw.chromium) { tried.push(`${from}：不是 Playwright 套件`); continue; }
    try { return { browser: await pw.chromium.launch(), from }; } catch (e) { tried.push(`${from}：${e.message.split('\n')[0]}`); }
  }
  return { browser: null, tried };
}

/** 只服務 fixture 目錄的靜態伺服器：編碼不合法回 400，跳出目錄、不存在或是目錄回 404，任何錯誤都不讓程序停掉。回傳 { server, base }。 */
export function serve() {
  const server = createServer((req, res) => {
    try {
      let rel; try { rel = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400); res.end(); return; }
      const p = normalize(join(FX, rel));
      let ok = false; try { ok = p.startsWith(FX + sep) && statSync(p).isFile(); } catch { /* 不存在 */ }
      if (!ok) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'Content-Type': TYPES[extname(p)] || 'application/octet-stream' });
      res.end(readFileSync(p));
    } catch { if (!res.headersSent) res.writeHead(500); res.end(); }
  });
  return new Promise((ok) => server.listen(0, '127.0.0.1', () => ok({ server, base: `http://127.0.0.1:${server.address().port}/` })));
}

/**
 * 跑一頁一個視口：先設 maxPerCheck 讓明細不被截斷，再整檔原文注入。
 * 回傳的結果另掛 _bad：target 在頁面上沒有恰好對到一個元素的那幾筆（選擇器要唯一，基準比對與人工定位都靠它）；
 * exprs 是跑完要在頁面上求值的運算式，結果放 _after（同順序）。inventory 為 true 時注入的是 page-inventory.js，不設 maxPerCheck。
 */
async function auditPage(browser, url, [width, height], src, { exprs = [], inventory = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  try {
    const page = await ctx.newPage();
    await page.goto(url, { waitUntil: 'load' });
    if (!inventory) await page.evaluate(() => { window.__PAGE_AUDIT__ = { maxPerCheck: 999 }; });
    const f = new Function(); f.toString = () => src;   // 與 MCP browser_evaluate 相同：把整段原文當函式運算式求值
    const r = await page.evaluate(f);
    r._after = [];
    for (const x of exprs) r._after.push(await page.evaluate(x));
    if (!inventory) {
      const targets = r.results.filter((x) => x.id !== 'id-duplicate').map((x) => x.target);
      r._bad = await page.evaluate((ts) => ts.filter((t) => { try { return document.querySelectorAll(t).length !== 1; } catch { return true; } }), targets);
    }
    return r;
  } finally { await ctx.close(); }
}

/** 一筆期望是否命中：id 相同，target 或 measured 含指定字串；有給 level 就要相同。 */
const hits = (r, t) => r.results.some((x) => x.id === t.id && (!t.level || x.level === t.level) && (!t.contains || String(x.target).includes(t.contains) || String(x.measured).includes(t.contains)));

/** 主流程：回傳 exit code。 */
async function main() {
  const { browser, from, tried, error } = await launchBrowser();
  if (error) { console.log(`FAIL  ${error}`); return 1; }
  if (!browser) {
    console.log('SKIP  找不到能啟動瀏覽器的 Playwright。');
    for (const t of tried) console.log(`      試過 ${t}`);
    console.log('      做法一：在任一目錄 npm i -D playwright && npx playwright install chromium，再從那裡執行本檔');
    console.log('      做法二：已用過 npx playwright（或 Playwright MCP）的機器，npx 快取裡就有一份，指給本檔用：');
    console.log('        Windows（Git Bash）：PLAYWRIGHT_MODULE="$(ls -d "$LOCALAPPDATA"/npm-cache/_npx/*/node_modules/playwright-core | head -1)" node scripts/page-audit-selftest.mjs');
    console.log('        macOS / Linux：PLAYWRIGHT_MODULE="$(ls -d ~/.npm/_npx/*/node_modules/playwright-core | head -1)" node scripts/page-audit-selftest.mjs');
    console.log('      瀏覽器版本對不上時換另一個快取目錄，或在該目錄執行 npx playwright install chromium');
    return 2;
  }
  console.log(`Playwright：${from}`);
  const src = readFileSync(process.env.PAGE_AUDIT_SCRIPT ? resolve(process.env.PAGE_AUDIT_SCRIPT) : join(HERE, 'page-audit.js'), 'utf8');
  const expected = JSON.parse(readFileSync(join(FX, 'expected.json'), 'utf8'));
  const invSrc = readFileSync(process.env.PAGE_INVENTORY_SCRIPT ? resolve(process.env.PAGE_INVENTORY_SCRIPT) : join(HERE, 'page-inventory.js'), 'utf8');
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
      for (const id of expected.broken_skipped || []) if (!broken.skipped.some((k) => k.id === id)) bad.push(`${tag} broken.html 的 skipped 沒列 ${id}（量不到的不能當及格）`);
      // 只列前幾筆的檢查：maxPerCheck 已設 999，明細仍只能有 cap 筆；總數（summary.by_check）不能跟著被截
      for (const [id, c] of Object.entries(expected.list_caps || {})) {
        const listed = broken.results.filter((r) => r.id === id).length, n = broken.summary.by_check[id] || {}, total = (n.FAIL || 0) + (n.WARN || 0);
        if (listed !== c.cap) bad.push(`${tag} broken.html 的 ${id} 明細應只列 ${c.cap} 筆，得到 ${listed} 筆（${c.why}）`);
        if (total < c.min_total) bad.push(`${tag} broken.html 的 ${id} 總數應至少 ${c.min_total}，得到 ${total}（總數不能跟著明細截斷）`);
        if (total > listed && !broken.summary.truncated) bad.push(`${tag} broken.html 的 ${id} 明細被截了，summary.truncated 卻是 false`);
      }
      for (const [name, r] of [['clean', clean], ['broken', broken]]) {
        const ids = r.skipped.map((k) => k.id), dup = ids.filter((id, i) => ids.indexOf(id) !== i);
        if (dup.length) bad.push(`${tag} ${name}.html 的 skipped 有重複 id：${[...new Set(dup)].join(', ')}`);
      }
      for (const x of expected.extra_pages || []) {
        const r = await auditPage(browser, base + x.page, vp, src);
        for (const id of x.must_ids) if (!r.summary.by_check[id]) bad.push(`${tag} ${x.page} 沒報 ${id}（${x.why}）`);
      }
      for (const x of expected.regress_pages || []) {
        const r = await auditPage(browser, base + x.page, vp, src, { exprs: (x.after || []).map((a) => a.expr) });
        const applies = (t) => !t.viewports || t.viewports.includes(tag);
        for (const t of (x.must || []).filter(applies)) if (!hits(r, t)) bad.push(`${tag} ${x.page} 沒抓到 ${t.id}「${t.contains}」${t.level || ''}（${t.why}）`);
        for (const t of (x.forbid || []).filter(applies)) if (hits(r, t)) bad.push(`${tag} ${x.page} 不該報 ${t.id}「${t.contains}」（${t.why}）：${r.results.filter((y) => hits({ results: [y] }, t)).map((y) => `${y.target} ${y.measured}`).join('；')}`);
        for (const t of (x.skipped_forbid || []).filter(applies)) {
          const k = r.skipped.find((y) => y.id === t.id && y.reason.includes(t.contains));
          if (k) bad.push(`${tag} ${x.page} 的 skipped.${t.id} 不該出現「${t.contains}」（${t.why}）：${k.reason}`);
        }
        (x.after || []).forEach((a, i) => { if (r._after[i] !== true) bad.push(`${tag} ${x.page} 跑完 ${a.expr} 不成立（${a.why}）`); });
        if (r._bad.length) bad.push(`${tag} ${x.page} 的 target 沒有恰好對到一個元素：${r._bad.join('；')}`);
        if (r.config_errors.length) bad.push(`${tag} ${x.page} 出現 config_errors：${r.config_errors.join('；')}`);
        if (x.inventory) {
          const inv = await auditPage(browser, base + x.page, vp, invSrc, { exprs: (x.inventory.after || []).map((a) => a.expr), inventory: true });
          for (const n of x.inventory.must_link_names || []) if (!inv.links.some((l) => l.name === n)) bad.push(`${tag} ${x.page} 的 page-inventory 沒有連結「${n}」（延遲載入要捲到底才出現）`);
          (x.inventory.after || []).forEach((a, i) => { if (inv._after[i] !== true) bad.push(`${tag} ${x.page} 的 page-inventory 跑完 ${a.expr} 不成立（${a.why}）`); });
        }
      }
      for (const x of expected.baseline_pairs || []) {
        const before = await auditPage(browser, base + x.before, vp, src), after = await auditPage(browser, base + x.after, vp, src);
        const cmp = compareBaseline(before, after);
        if (cmp.new.length) bad.push(`${tag} ${x.before} → ${x.after} 基準比對出現新 FAIL（${x.why}）：${cmp.new.map((y) => `${y.id} ${y.target}`).join('；')}`);
        if (cmp.existing.length < x.min_existing) bad.push(`${tag} ${x.before} → ${x.after} 既有 FAIL 應至少 ${x.min_existing} 筆，得到 ${cmp.existing.length}`);
        for (const [n, r] of [[x.before, before], [x.after, after]]) if (r._bad.length) bad.push(`${tag} ${n} 的 target 沒有恰好對到一個元素：${r._bad.join('；')}`);
      }
      for (const [name, r] of [['clean', clean], ['broken', broken]]) if (r._bad.length) bad.push(`${tag} ${name}.html 的 target 沒有恰好對到一個元素：${r._bad.join('；')}`);
      for (const f of expected.clean_skipped_forbid || []) {
        const hit = clean.skipped.find((k) => k.id === f.id && k.reason.includes(f.contains));
        if (hit) bad.push(`${tag} clean.html 的 skipped.${f.id} 不該出現「${f.contains}」（${f.why}）：${hit.reason}`);
      }
      // 基準比對吃真實量測結果：同一份對自己比 → 新 FAIL 0、既有 = FAIL 總數；clean 對 broken 當基準 → 新 FAIL 0、修好 = broken 的 FAIL 數
      const self = compareBaseline(broken, broken), healed = compareBaseline(broken, clean);
      if (self.new.length || self.existing.length !== broken.summary.fail) bad.push(`${tag} broken.html 對自己比基準：應新 0 / 既有 ${broken.summary.fail}，得到新 ${self.new.length} / 既有 ${self.existing.length}`);
      if (healed.new.length || healed.fixed.length + healed.unchecked.length !== broken.summary.fail) bad.push(`${tag} clean 對 broken 基準：應新 0、修好＋沒比 = ${broken.summary.fail}，得到新 ${healed.new.length} / 修好 ${healed.fixed.length} / 沒比 ${healed.unchecked.length}`);
      if (clean.config_errors.length + broken.config_errors.length) bad.push(`${tag} 出現 config_errors：${[...clean.config_errors, ...broken.config_errors].join('；')}`);
      console.log(`${tag}  clean FAIL ${clean.summary.fail} / WARN ${clean.summary.warn}；broken FAIL ${broken.summary.fail} / WARN ${broken.summary.warn}、命中 ${got.length} 項`);
    }
  } finally { await browser.close(); server.close(); }
  console.log(`page-audit.js ${Buffer.byteLength(src)} bytes 原文注入`);
  if (bad.length) { for (const b of bad) console.log(`FAIL  ${b}`); return 1; }
  console.log('PASS  clean 零報、broken 每項命中、指定缺陷都抓到、回歸小頁與基準前後頁都對、選擇器都唯一（兩個視口）');
  return 0;
}

/** 兩個路徑是否指向同一個檔（解開符號連結；Windows 磁碟代號大小寫可能不同，比對前轉小寫）。 */
function samePath(a, b) {
  const real = (x) => { try { return realpathSync(x); } catch { return resolve(x); } };
  return real(a).toLowerCase() === real(b).toLowerCase();
}

// 直接執行才跑主流程；被 import（測伺服器）時不跑。看起來是要執行本檔卻對不上路徑時，警告並以非 0 結束，不能沒跑就回 0
const SELF = fileURLToPath(import.meta.url);
if (process.argv[1] && samePath(process.argv[1], SELF)) main().then((code) => { process.exitCode = code; }, (e) => { console.error(e); process.exitCode = 1; });
else if (process.argv[1] && /page-audit-selftest/i.test(process.argv[1])) { console.log(`WARN  ${process.argv[1]} 與本檔 ${SELF} 不是同一個檔，自測沒有執行`); process.exitCode = 2; }
