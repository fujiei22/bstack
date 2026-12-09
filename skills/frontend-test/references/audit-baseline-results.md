# page-audit 有基準時的判定（runner 用）

> **誰讀**：frontend-e2e-runner 在 §頁面量測 第 4 步跑了 `page-audit-baseline.mjs`（給了 `audit_baseline_dir` 且該頁該視口的基準檔存在）之後。比對規則（key、只比 FAIL、WARN 變 FAIL 算新、修好與沒比的分法）在 `scripts/page-audit-baseline.mjs` 檔頭。

看第 4 步的 exit code：

- `1`（有新 FAIL）→ 該 scenario FAIL，Failure detail 列前 5 筆 `NEW` 行
- `0` → 既有 FAIL 不改判定，Flaws 寫「既有 FAIL <n> 筆（基準裡就有，不擋）」加前 5 筆 target；`已修好` 的筆數寫進 report.md，附「可以請人更新基準」；`沒比`（這次沒跑該項或被豁免）照列、不算修好；輸出開頭的 `WARN` 行（例：基準是舊版 page-audit 量的）照抄進 Flaws，請 user 決定是否重建基準，不改判定
- `2`（視口寬高不完全相同、明細被截斷、缺 checks、檔案壞）→ 當作沒有基準，所有 FAIL 照擋，Failure detail 寫比對失敗的原因

output 的 `Audit baseline` 欄照填：`新 FAIL <n> / 既有 <n> / 已修好 <n> / 沒比 <n>`，或 `比對失敗：<原因>（FAIL 照擋）`。
