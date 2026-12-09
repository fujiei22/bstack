/**
 * 改版前後功能清單比對（零依賴）。輸入是 scripts/page-inventory.js 在同一頁、同一視口擷取的兩份 JSON。
 *   node scripts/page-inventory-diff.mjs <before.json> <after.json> [--json]
 *   node scripts/page-inventory-diff.mjs --page-name <完整網址>  # 印出 base / 輸出檔名用的頁名；只收 http(s)://，錯誤輸入 exit 2
 *   node scripts/page-inventory-diff.mjs --slug <文字>         # 印出 scenario 這類任意文字的安全名
 * exit 0 = 沒有少東西；1 = 有 FAIL（原有的連結 / 欄位 / 按鈕 / 測試掛勾 / 標題 / 區塊不見了）；2 = 用法或檔案錯誤。
 *
 * 判定（少了就 FAIL、多了列為資訊；以下是例外，降為 WARN 要人確認）：
 *   - 連結：同一個 href 還在、只是名稱變了 → WARN「改名」；href 是 javascript: / # 的只能靠名稱認，不做改名判斷
 *   - 欄位：tag / type / name / id 都對得上、label 變了 → WARN（同 key 多個欄位時比 label 的多重集合，例：同名的一組 radio；數量增減都比，消失的 label 比少掉的欄位多才報）
 *   - 標題：同樣文字還在、只是層級變了 → WARN（該文字在改版後的總數不少於改版前才算；少了照樣 FAIL）
 *   - 數字：文案改了數字也會變，少了列 WARN
 *   - 東西還在但從看得到變成看不到（連結 / 欄位 / 按鈕）→ WARN
 *   - 前後視口不同 → WARN（同條件才比得準）
 *
 * 參考來源（自己寫，沒有複製任何程式碼；授權見 THIRD_PARTY_NOTICES.md）：Nutlope/hallmark @04977e1（sloplint --before / --kept）。
 */
import { readFileSync, realpathSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

/** 多重集合：key → 次數。 */
const bag = (items, keyFn) => { const m = new Map(); for (const it of items || []) { const k = keyFn(it); m.set(k, (m.get(k) || 0) + 1); } return m; };
/** 只能靠名稱認的 href（javascript: 與單獨的 #），不做「改名」判斷。 */
const NAV = /^(javascript:|#$)/i;

/**
 * 比對兩份清單，回傳 { fail, warn, info }；每筆 { kind, key, before, after, note }。
 * 純函式、不讀檔，給契約腳本直接呼叫。
 */
export function diffInventory(before, after) {
  const out = { fail: [], warn: [], info: [] };
  /** 記一筆差異到 fail / warn / info。 */
  const push = (lvl, kind, key, b, a, note) => out[lvl].push({ kind, key, before: b, after: a, note });
  const bv = before.viewport || {}, av = after.viewport || {};
  if (bv.width !== av.width || bv.height !== av.height) push('warn', 'viewport', `${bv.width}x${bv.height} → ${av.width}x${av.height}`, 1, 1, '前後視口不同，比對可能失真；同一個視口重抓');

  /** 通用：依 key 比次數；少了交給 onMissing 決定等級，多了列 info。 */
  const compare = (kind, keyFn, onMissing) => {
    const B = bag(before[kind], keyFn), A = bag(after[kind], keyFn);
    for (const [k, n] of B) { const m = A.get(k) || 0; if (m < n) onMissing(k, n, m); }
    for (const [k, m] of A) { const n = B.get(k) || 0; if (m > n) push('info', kind, k, n, m, '新增'); }
  };
  /** 看得到 → 看不到：同一個 key 前後都在，但看得到的數量變少。 */
  const visibility = (kind, keyFn) => {
    const B = bag((before[kind] || []).filter((x) => x.visible), keyFn), A = bag((after[kind] || []).filter((x) => x.visible), keyFn);
    const allA = bag(after[kind], keyFn);
    for (const [k, n] of B) { const m = A.get(k) || 0; if (m < n && (allA.get(k) || 0) >= n) push('warn', kind, k, n, m, '還在，但從看得到變成看不到'); }
  };

  /** 連結以 href ＋ 名稱為 key。 */
  const linkKey = (l) => `${l.href} | ${l.name}`;
  const afterHrefs = bag(after.links, (l) => l.href);
  const beforeHrefs = bag(before.links, (l) => l.href);
  compare('links', linkKey, (k, n, m) => {
    const h = k.slice(0, k.indexOf(' | '));
    const renamed = !NAV.test(h) && (afterHrefs.get(h) || 0) >= (beforeHrefs.get(h) || 0);
    push(renamed ? 'warn' : 'fail', 'links', k, n, m, renamed ? '同一個 href 還在，名稱變了' : '連結不見了');
  });
  visibility('links', linkKey);

  /** 欄位 key：tag / type / name / id；沒 name 也沒 id 的（只靠前端 JS 收值的表單常見）只剩 label 能認，把 label 併進 key。 */
  const fieldKey = (f) => `${f.tag}[type=${f.type}] name=${f.name} id=${f.id}${f.name || f.id ? '' : ` label=${f.label}`}`;
  compare('fields', fieldKey, (k, n, m) => push('fail', 'fields', k, n, m, '欄位不見了'));
  /** key → 排序後的 label 清單；同 key 有多個欄位（同名 radio）時不能只留最後一個。 */
  const labelsBy = (fields) => { const m = new Map(); for (const f of fields || []) { const k = fieldKey(f); if (!m.has(k)) m.set(k, []); m.get(k).push(f.label || ''); } for (const v of m.values()) v.sort(); return m; };
  const bl = labelsBy(before.fields), al = labelsBy(after.fields);
  // 不管數量增減都比：改版前有、改版後沒有的 label（多重集合差）。數量變少時，少掉的那幾個已經報 FAIL，
  // 只有「消失的 label 比少掉的欄位多」才另報 WARN（是/否 → Yes/No/Maybe：數量變多，但原本兩個 label 都不見了）
  for (const [k, lb] of bl) {
    const la = al.get(k); if (!la) continue;
    const rest = [...la], gone = [];
    for (const x of lb) { const i = rest.indexOf(x); if (i >= 0) rest.splice(i, 1); else gone.push(x); }
    if (gone.length > Math.max(0, lb.length - la.length)) push('warn', 'fields', k, lb.join('、'), la.join('、'), `label 變了（不見的：${gone.join('、')}）`);
  }
  visibility('fields', fieldKey);

  /** 按鈕以 role ＋ 名稱為 key。 */
  const btnKey = (b) => `${b.role} | ${b.name}`;
  compare('buttons', btnKey, (k, n, m) => push('fail', 'buttons', k, n, m, '按鈕不見了'));
  visibility('buttons', btnKey);

  compare('testids', (t) => t, (k, n, m) => push('fail', 'testids', k, n, m, '測試掛勾不見了'));

  const afterHeadText = bag(after.headings, (h) => h.text), beforeHeadText = bag(before.headings, (h) => h.text);
  compare('headings', (h) => `h${h.level} ${h.text}`, (k, n, m) => {
    const text = k.replace(/^h\d+ /, '');
    // 同一段文字在改版後的總數不少於改版前，才是「層級變了」；改版前 h2 FAQ ＋ h3 FAQ、改版後只剩 h3 FAQ 是少了一個
    const moved = (afterHeadText.get(text) || 0) >= (beforeHeadText.get(text) || 0);
    push(moved ? 'warn' : 'fail', 'headings', k, n, m, moved ? '文字還在，層級變了' : '標題不見了');
  });

  compare('landmarks', (l) => `${l.role} | ${l.name}`, (k, n, m) => push('fail', 'landmarks', k, n, m, '區塊不見了'));
  compare('numbers', (x) => x, (k, n, m) => push('warn', 'numbers', k, n, m, '數字不見了（文案改動也會這樣，要人確認）'));
  return out;
}

/** 可讀部分：小寫後只留 a-z0-9，其他連續字元換成 -，最多 40 字；全被濾掉時用 x。 */
const readable = (t) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+/, '').slice(0, 40).replace(/-+$/, '') || 'x';
/** 原字串的 sha1 前 8 碼：可讀部分相同（/a/b 與 /a_b）時靠它分開。 */
const hash8 = (t) => createHash('sha1').update(t).digest('hex').slice(0, 8);

/**
 * 任意文字（scenario id 等）→ 檔名與網址都安全的名字：只有 a-z0-9 與 -，可讀 slug ＋ - ＋ sha1 前 8 碼。
 * 不用 encodeURIComponent：%2F 這類字放進檔名，在 report.md / GitHub 當相對連結會被解碼成路徑而失效。
 */
export function safeSlug(text) { const t = String(text); return `${readable(t)}-${hash8(t)}`; }

/**
 * 網址 → 頁名（base 與輸出檔名共用）。正規化：只取路徑＋查詢字串（不看網域與 # 之後），路徑結尾 / 補 index，
 * 結尾的 /index.html 視同 /（靜態伺服器兩個網址開的是同一個檔；base 用一種、runner 用另一種就會「缺 base」）。
 * 例：http://h/、http://h/index、http://h/index.html 同名；/products/list.html 與 /products_list.html 可讀部分相同，但 8 碼不同。
 * 只收完整的 http(s):// 網址：Windows Git Bash 會把開頭是 / 的參數改寫成 C:/Program Files/Git/…，只給路徑會算出錯的名字。
 * 不合法時丟 Error（訊息給人看）。
 */
export function pageName(url) {
  const t = String(url);
  if (/^[A-Za-z]:[\\/]/.test(t)) throw new Error(`「${t}」看起來是 Windows 路徑（Git Bash 會把 / 開頭的參數改寫成這樣）：請給完整網址，例 http://localhost:5173/products/list.html`);
  if (!/^https?:\/\//i.test(t)) throw new Error(`「${t}」不是完整網址：請給 http(s):// 開頭的網址，例 http://localhost:5173/products/list.html`);
  let u; try { u = new URL(t); } catch { throw new Error(`「${t}」不是合法網址`); }
  let path = u.pathname.replace(/\/index\.html$/i, '/'); if (path.endsWith('/')) path += 'index';
  const key = path + u.search;
  return `${readable(key)}-${hash8(key)}`;
}

/** CLI：比對兩份清單，或算頁名 / 安全名；exit code 見檔頭。 */
function main(argv) {
  if (argv[0] === '--page-name' || argv[0] === '--slug') {
    if (argv.length !== 2) { console.error(`用法：node scripts/page-inventory-diff.mjs ${argv[0]} <${argv[0] === '--slug' ? '文字' : '網址'}>`); return 2; }
    if (argv[0] === '--slug') { console.log(safeSlug(argv[1])); return 0; }
    try { console.log(pageName(argv[1])); return 0; } catch (e) { console.error(e.message); return 2; }   // 輸入錯是用法錯誤（2），不能變成代表「少了東西」的 1
  }
  const files = argv.filter((a) => !a.startsWith('--'));
  if (files.length !== 2) { console.error('用法：node scripts/page-inventory-diff.mjs <before.json> <after.json> [--json]'); return 2; }
  let before, after;
  try { [before, after] = files.map((f) => JSON.parse(readFileSync(f, 'utf8'))); } catch (e) { console.error(`讀不到或不是 JSON：${e.message}`); return 2; }
  const r = diffInventory(before, after);
  if (argv.includes('--json')) console.log(JSON.stringify(r, null, 2));
  else {
    for (const lvl of ['fail', 'warn', 'info']) for (const x of r[lvl]) console.log(`${lvl.toUpperCase().padEnd(4)}  ${x.kind}  ${x.key}  (${x.before} → ${x.after})  ${x.note}`);
    console.log(`\n少了 ${r.fail.length} 項（FAIL）、要確認 ${r.warn.length} 項（WARN）、新增 ${r.info.length} 項（INFO）`);
  }
  return r.fail.length ? 1 : 0;
}

/**
 * 是否被直接執行（不是被 import）。兩邊都先 realpathSync.native 再比（同 gen-codex-agents.mjs、headless-reply.mjs）：
 * 從 symlink / junction 路徑執行時 argv[1] 是連結路徑、import.meta.url 是實體路徑，直接比會對不上，CLI 不跑卻 exit 0；
 * 也消掉磁碟代號大小寫與 8.3 短檔名差異。
 */
function isMainModule() {
  const n = (p) => { try { return realpathSync.native(p).replace(/\\/g, '/').toLowerCase(); } catch { return resolve(p).replace(/\\/g, '/').toLowerCase(); } };
  return !!process.argv[1] && n(process.argv[1]) === n(fileURLToPath(import.meta.url));
}
if (isMainModule()) process.exitCode = main(process.argv.slice(2));
