/**
 * page-audit 基準比對（零依賴）。既有專案第一次量到的 FAIL 存成基準，之後只擋「基準裡沒有的新 FAIL」；
 * 基準裡已有的照列、標「既有」、不擋；基準裡有、這次沒有的回報「已修好」，提示可以請人更新基準。
 *   node scripts/page-audit-baseline.mjs <基準.json> <這次的 audit.json> [--json]
 * 兩個檔都是 page-audit.js 的原始回傳（runner 存的 audit-*.json）；基準檔就是在 base 上量的那份原樣存下，
 * 放專案的 docs/reference/page-audit-baseline/<頁名>-<WxH>.json（入版控；頁名規則同功能清單 base）。
 * exit 0 = 沒有新 FAIL；1 = 有新 FAIL；2 = 用法或檔案錯誤，或無法可靠比對（視口不同、FAIL 明細被 maxPerCheck 截斷）
 * ——呼叫端遇 2 一律當作沒有基準，這次所有 FAIL 照擋。
 *
 * 比對規則：
 *   - 只比 FAIL：WARN 本來就不擋，不分新舊。基準裡是 WARN、這次同一處變 FAIL → 新 FAIL。
 *   - key = 檢查項 id ＋ target（page-audit 產的選擇器）；頁面與視口由檔名分開。measured（量到的數值）不進 key：
 *     對比從 3.1 變 2.4 仍是同一個舊問題。同一個 key 有多筆時比次數（多重集合），多出來的算新。
 *   - 已修好 ＝ 基準裡的 FAIL 這次沒出現，且這次有跑該項、沒被豁免；這次沒跑（only / skip）或被豁免的列「這次沒比」，不算修好。
 *     該項這次有 skipped（部分沒量到）時，修好的那筆附註「可能只是沒量到」。
 * 已知限制：選擇器變了（上層多包一層、前面插了同類兄弟讓 nth-of-type 變、資料筆數不同）→ 同一個舊問題會被算成
 * 「新 FAIL ＋ 已修好一筆」，照擋；要不要更新基準由人決定，agent 不得自己更新。
 */
import { readFileSync } from 'node:fs';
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
  for (const [id, n] of Object.entries(audit.summary.by_check || {})) {
    const listed = audit.results.filter((r) => r.id === id && r.level === 'FAIL').length;
    if ((n.FAIL || 0) > listed) throw new Error(`${label}的 ${id} 有 ${n.FAIL} 筆 FAIL、明細只列 ${listed} 筆：明細被 maxPerCheck 截斷，無法逐筆比對。量測前設 window.__PAGE_AUDIT__ = { maxPerCheck: 1000 } 重量`);
  }
}

/**
 * 比對基準與這次的量測，回傳 { new, existing, fixed, unchecked }；每筆 { id, target, measured, note }，
 * fixed 另有 maybe_unmeasured（該項這次有 skipped）。純函式、不讀檔，給契約腳本直接呼叫。
 * 視口不同或明細被截斷時丟 Error。
 */
export function compareBaseline(baseline, current) {
  assertComplete(baseline, '基準');
  assertComplete(current, '這次的量測');
  const bv = baseline.viewport, cv = current.viewport;
  if (bv.width !== cv.width || bv.height !== cv.height) throw new Error(`基準的視口 ${bv.width}x${bv.height} 與這次的 ${cv.width}x${cv.height} 不同，不能比（基準檔名的 <WxH> 要與這次相同）`);
  const out = { new: [], existing: [], fixed: [], unchecked: [] };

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
    for (const [tag, list] of [['NEW ', r.new], ['既有', r.existing], ['修好', r.fixed], ['沒比', r.unchecked]]) {
      for (const x of list) console.log(`${tag}  ${x.id}  ${x.target}  ${x.measured ?? ''}  ${x.note}`);
    }
    console.log(`\n新 FAIL ${r.new.length} 筆（擋）、既有 FAIL ${r.existing.length} 筆（不擋）、已修好 ${r.fixed.length} 筆、這次沒比 ${r.unchecked.length} 筆`);
    if (r.fixed.length) console.log(`已修好 ${r.fixed.length} 筆：可以請人明確要求更新基準，把它們從基準拿掉（agent 不得自己更新基準）`);
  }
  return r.new.length ? 1 : 0;
}

// 被 import 時不跑 CLI；Windows 上磁碟代號大小寫可能不同，比對前一律轉小寫
if (process.argv[1] && resolve(process.argv[1]).toLowerCase() === fileURLToPath(import.meta.url).toLowerCase()) process.exitCode = main(process.argv.slice(2));
