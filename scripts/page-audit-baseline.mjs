/**
 * page-audit 基準比對（零依賴）。既有專案第一次量到的 FAIL 存成基準，之後只擋「基準裡沒有的新 FAIL」；
 * 基準裡已有的照列、標「既有」、不擋；基準裡有、這次沒有的回報「已修好」，提示可以請人更新基準。
 *   node scripts/page-audit-baseline.mjs <基準.json> <這次的 audit.json> [--json]
 * 兩個檔都是 page-audit.js 的原始回傳（runner 存的 audit-*.json）；基準檔就是在 base 上量的那份原樣存下，
 * 放專案的 docs/reference/page-audit-baseline/<頁名>-<WxH>.json（入版控；頁名規則同功能清單 base）。
 * exit 0 = 沒有新 FAIL；1 = 有新 FAIL；2 = 用法或檔案錯誤，或無法可靠比對（視口寬高不完全相同、FAIL 明細被 maxPerCheck 截斷、
 * 缺 checks）——呼叫端遇 2 一律當作沒有基準，這次所有 FAIL 照擋。
 * 視口：要求 page-audit 回傳的 viewport 寬高與這次完全相同，不設容差；基準要用和 runner 相同的量法建
 * （Playwright MCP 先 browser_resize 到檔名的 WxH 再量）。基準與這次的 page-audit version 不同時照比，但加警告請 user 決定是否重建。
 *
 * 比對規則：
 *   - 只比 FAIL：WARN 本來就不擋，不分新舊。基準裡是 WARN、這次同一處變 FAIL → 新 FAIL。
 *   - key = 檢查項 id ＋ target（page-audit 產的選擇器）；頁面與視口由檔名分開。measured（量到的數值）不進 key：
 *     對比從 3.1 變 2.4 仍是同一個舊問題。同一個 key 有多筆時比次數（多重集合），多出來的算新。
 *   - 已修好 ＝ 基準裡的 FAIL 這次沒出現，且這次有跑該項、沒被豁免；這次沒跑（only / skip）或被豁免的列「這次沒比」，不算修好。
 *     該項這次有 skipped（部分沒量到）時，修好的那筆附註「可能只是沒量到」。
 * 已知限制：page-audit 只在同層有別的兄弟也對得到同一個 tag.class 時才帶 nth-of-type，有 class 可分的層前面插東西不影響；
 * 選擇器仍會變的（上層多包一層、沒有 class 可分的同層兄弟前面多一個、資料筆數不同）→ 同一個舊問題會被算成
 * 「新 FAIL ＋ 已修好一筆」，照擋；要不要更新基準由人決定，agent 不得自己更新。
 */
import { readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';

/** 比對用的 key：檢查項 id ＋ 選擇器；故意不含 measured。 */
const keyOf = (r) => `${r.id} | ${r.target}`;
/** 多重集合：key → 次數。 */
const bag = (items) => { const m = new Map(); for (const it of items) { const k = keyOf(it); m.set(k, (m.get(k) || 0) + 1); } return m; };
/** 只留 FAIL，並收成 { id, target, measured }。 */
const fails = (audit) => audit.results.filter((r) => r.level === 'FAIL').map(({ id, target, measured }) => ({ id, target, measured }));

/**
 * 確認是 page-audit 的回傳、且 FAIL 明細沒被截斷（summary.by_check 的 FAIL 數 = results 裡該項 FAIL 筆數）。
 * 截斷時少掉的那幾筆無從比對，與其猜不如拒比。不合格丟 Error（訊息給人看）。
 */
function assertComplete(audit, label) {
  if (!audit || !Array.isArray(audit.results) || !audit.summary || !audit.viewport) throw new Error(`${label}不是 page-audit.js 的回傳（缺 results / summary / viewport）`);
  // checks 是「這次跑了哪些項」：缺了就分不出基準裡的 FAIL 是修好了還是根本沒跑
  if (!Array.isArray(audit.checks)) throw new Error(`${label}缺 checks（這次跑了哪些檢查項），分不出修好還是沒跑，不能比`);
  for (const [id, n] of Object.entries(audit.summary.by_check || {})) {
    const listed = audit.results.filter((r) => r.id === id && r.level === 'FAIL').length;
    if ((n.FAIL || 0) > listed) throw new Error(`${label}的 ${id} 有 ${n.FAIL} 筆 FAIL、明細只列 ${listed} 筆：明細被 maxPerCheck 截斷，無法逐筆比對。量測前設 window.__PAGE_AUDIT__ = { maxPerCheck: 100000 } 重量`);
  }
}

/**
 * 比對基準與這次的量測，回傳 { new, existing, fixed, unchecked, warnings }；前四類每筆 { id, target, measured, note }，
 * fixed 另有 maybe_unmeasured（該項這次有 skipped）；warnings 是不改判定、但要給 user 看的提醒（例：基準是舊版量的）。
 * 純函式、不讀檔，給契約腳本直接呼叫。視口寬高不完全相同、明細被截斷、缺 checks 時丟 Error。
 */
export function compareBaseline(baseline, current) {
  assertComplete(baseline, '基準');
  assertComplete(current, '這次的量測');
  const bv = baseline.viewport, cv = current.viewport;
  // 寬高要完全相同、不設容差：差 1px 斷點與換行就可能不同，選擇器與 FAIL 跟著變
  if (bv.width !== cv.width || bv.height !== cv.height) throw new Error(`基準的視口 ${bv.width}x${bv.height} 與這次的 ${cv.width}x${cv.height} 不同（要求寬高完全相同），不能比；基準要用和 runner 相同的量法（browser_resize 到檔名的 WxH）重建`);
  const out = { new: [], existing: [], fixed: [], unchecked: [], warnings: [] };
  // 腳本改版可能改了判準：照比（不改判定），但要人知道既有 / 新的分界可能不準
  if (baseline.version !== current.version) out.warnings.push(`基準是舊版量的（page-audit 第 ${baseline.version} 版，這次第 ${current.version} 版），判準可能不同：請 user 決定是否重建基準`);

  // 這次的每筆 FAIL 先扣基準裡同 key 的額度：扣得到是既有，扣不到是新的
  const budget = bag(fails(baseline));
  for (const r of fails(current)) {
    const k = keyOf(r), left = budget.get(k) || 0;
    if (left > 0) { budget.set(k, left - 1); out.existing.push({ ...r, note: '既有（基準裡就有）' }); }
    else out.new.push({ ...r, note: '新 FAIL（基準裡沒有）' });
  }

  // 基準裡剩下沒被扣掉的：這次有跑、沒豁免才算修好
  const ran = new Set(current.checks || []);
  const waived = bag(current.waived || []);
  const skippedIds = new Set((current.skipped || []).map((s) => s.id));
  for (const r of fails(baseline)) {
    const k = keyOf(r), left = budget.get(k) || 0;
    if (left === 0) continue;
    budget.set(k, left - 1);
    if (!ran.has(r.id)) { out.unchecked.push({ ...r, note: '這次沒跑這一項，不算修好' }); continue; }
    const w = waived.get(k) || 0;
    if (w > 0) { waived.set(k, w - 1); out.unchecked.push({ ...r, note: '這次被豁免，不算修好' }); continue; }
    const maybe = skippedIds.has(r.id);
    out.fixed.push({ ...r, maybe_unmeasured: maybe, note: maybe ? '已修好？該項這次有部分沒量到（skipped），可能只是沒量到，要人確認' : '已修好（基準裡有、這次沒有）' });
  }
  return out;
}

/** CLI：讀兩個檔比對、印結果；exit code 見檔頭。 */
function main(argv) {
  const files = argv.filter((a) => !a.startsWith('--'));
  if (files.length !== 2) { console.error('用法：node scripts/page-audit-baseline.mjs <基準.json> <這次的 audit.json> [--json]'); return 2; }
  let baseline, current;
  try { [baseline, current] = files.map((f) => JSON.parse(readFileSync(f, 'utf8'))); } catch (e) { console.error(`讀不到或不是 JSON：${e.message}`); return 2; }
  let r;
  try { r = compareBaseline(baseline, current); } catch (e) { console.error(`無法比對，這次的 FAIL 一律照擋：${e.message}`); return 2; }
  if (argv.includes('--json')) console.log(JSON.stringify(r, null, 2));
  else {
    for (const w of r.warnings) console.log(`WARN  ${w}`);
    for (const [tag, list] of [['NEW ', r.new], ['既有', r.existing], ['修好', r.fixed], ['沒比', r.unchecked]]) {
      for (const x of list) console.log(`${tag}  ${x.id}  ${x.target}  ${x.measured ?? ''}  ${x.note}`);
    }
    console.log(`\n新 FAIL ${r.new.length} 筆（擋）、既有 FAIL ${r.existing.length} 筆（不擋）、已修好 ${r.fixed.length} 筆、這次沒比 ${r.unchecked.length} 筆`);
    if (r.fixed.length) console.log(`已修好 ${r.fixed.length} 筆：可以請人明確要求更新基準，把它們從基準拿掉（agent 不得自己更新基準）`);
  }
  return r.new.length ? 1 : 0;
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
