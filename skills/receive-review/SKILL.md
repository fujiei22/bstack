---
name: receive-review
description: |
  接收 review finding、auto-fix 或詢 user（繁中）：依 rules.md §Auto-fix 分流。
  載入：dev-workflow Phase 5，request-review 之後。
---

# receive-review

## 使用契約（強制）

1. **讀 hand-off state** 取 `review_summary_path`、`tier`、`critical_count`、`major_count`。
2. **掃 finding 分類**：**先判路線級 finding**（判準同 `review-plan` §User gate，含加總情況；有 → 走 §特殊狀況 的路線級選單，這批 finding 不進 auto-fix）；其餘依 rules.md §Auto-fix 表分「不危險類」與「危險類」。
3. **不危險類** → 主 agent 直接 fix、commit、把 diff 給 user 看。
4. **危險類** → `AskUserQuestion` 問 user 該不該修、怎麼修。headless 時 → B 類 `receive-review/danger-fix`（`headless-mode`）。
5. **T3 全程**：即使「不危險類」也要 user 看 diff 才 commit（不強制 prompt、但顯式）。headless 時直接 commit（仍是一顆 commit），不落 diff 檔，PR body 列 fix commit 的 sha（PR 本身就有 diff）。
6. 全部處置完 → 整理 `review_summary_path` 為定稿 → 交下個 phase。

**T0 不進本 skill**：它的上游 request-review 對 T0 就不啟動（rules.md §Tier 表 T0 review 欄是「跳」）。

## §不危險 vs 危險分類（rules.md §Auto-fix 的 review-context 細化）

| 項目 | 判定 | 條件 |
|---|---|---|
| typo / 註解錯字、import 排序 / 未用 import、純 formatting / lint、加缺漏的 docstring / 註解 / type annotation、加新測試 | 不危險 | 全 tier 自動修 |
| 變數命名、純 refactor | 不危險 | 不改 public API name、不改 behavior |
| 邏輯重構（改 implementation 但 behavior 不變） | 依 tier | T1/T2 不危險、自動修；T3 仍給 user 看 diff |
| 刪掉重寫的那份、改呼叫既有同用途函式（`request-review` §新增函式比對 的 finding） | 依行為 | 兩份行為完全相同 → 同上一列「邏輯重構」；有差異（參數、邊界、錯誤處理、回傳格式）→ 危險：問 user 要擴充既有的、改呼叫端、還是保留兩份並註明理由 |
| 改既有測試 | 依內容 | 測試名 / 重整 → 不危險；改 assertion / 測試行為 → 危險 |
| DB schema / migration、認證 / 授權邏輯、payment / 收費邏輯、檔案刪除 / batch operation、對 production data 的 side effect、dependency 升降 / 新增、infra config（Dockerfile / k8s / terraform / CI）、public API 介面變動（rename / 移除 / 改 signature）、error handling 策略改變、任何被 file-type-guard 警告的檔案改動 | 危險 | 必問 user |

## §不危險處置（自動修）

1. 逐條寫 fix（可一次改完）
2. 跑該 tier 的 verify（契約 / test）
3. **一顆 commit**：`fix: 處理 review finding（N 項）`，body 逐項列「finding 簡述 → 怎麼修」
4. 印 `git diff HEAD~1` 給 user 看，不需 user 點頭；**T3 特例**：批次完成後、進下 phase 前，整個 diff 給 user 過一眼，有要 revert 的告知，否則進下 phase；headless 時直接進下 phase，fix commit 的 sha 由 finish-branch 列進 PR body

## §危險處置（問 user）

對每個 finding，`AskUserQuestion`：

```
問：Reviewer 指出：<finding 內容>
  影響：<file / function>
  reviewer 建議：<reviewer 寫的 fix 建議>

選項：
  1. 採用 reviewer 建議（推薦，若 reviewer 寫得合理）
  2. 改用 user 想的方式（user 自己指示）
  3. 暫時不處、列入 TODO（標 known issue 進 PR）
  4. 退回 execute-plan 重做相關 task
```

選 1 → 主 agent 寫 fix、commit、印 diff；選 2 → 等 user 給細節 → 主 agent 寫 → commit；選 3 → 加入 `docs/work/<branch-name>/TODO.md`、不修；選 4 → 退 execute-plan、`state.fail_history` 記錄 review trigger

## §特殊狀況

- **畫面審查的 finding**（`request-review` §畫面審查，標 [畫面]）：Blocker / High 照本 skill 分類處置；修完後回 request-review **只再評一輪**（`state.ui_review.rounds` +1，上限 2），第二輪仍有的 Blocker / High 不再自己修，一律走 §危險處置 交 user（headless 時 → B 類 `receive-review/danger-fix`）。Medium / Nit 依 §Auto-fix 處置，不觸發再評。結論 `rebuild` 先照 §特殊狀況 的路線級判準判，不直接進 auto-fix。改畫面同樣受 `frontend-test` §證據分級 的「禁止為過關而改」約束；修完要重拍截圖，舊截圖作廢
- **Review 全綠 / 0 finding**：`review_summary_path` 標「無 finding，跳 receive-review、直接進下 phase」，短路、不啟動 fix 循環
- 多 reviewer 衝突 → `AskUserQuestion` 把所有視角列給 user 決定；headless 時 → B 類
- **路線級 finding**（判準同 `review-plan` §User gate：問題在這條路本身，例如維護負擔、使用者步驟、對外介面、安全模型無解或代價明顯過高）→ 不自動修、不列 TODO，`AskUserQuestion`：
  1. 退回 brainstorm §方案草圖 重選路線（推薦）——`state.review_resolved.triggered_route_sketch = true`
  2. 照 reviewer 建議在原路線修——走 §危險處置 選項 1
  3. 接受現況、列 known issue 進 PR——走 §危險處置 選項 3
  4. 退回 execute-plan 重做相關 task——走 §危險處置 選項 4
  headless 時 → B 類 `review/route-level`（`headless-mode`）。
- **Reviewer 給的 fix 自己錯** → 主 agent 不照搬；提出修正後的 fix、`AskUserQuestion` 給 user 看（headless 時 → B 類）：
  ```
  Reviewer 建議：<原建議>
  主 agent 評：<為何 reviewer fix 不對 / 不適合>
  主 agent 建議：<更好的 fix>
  ```

## §hand-off state

```yaml
state:
  review_resolved:
    auto_fixed: [...]      # finding ID 列
    user_decided: [...]
    deferred_to_todo: [...]
    triggered_rollback: bool
    triggered_route_sketch: bool   # 路線級 finding 選了退回 §方案草圖
  review_summary_path: docs/work/<branch-name>/_temp/<task-slug>.md  # 已更新
  current_phase: receive-review-done
```

**下一 phase**：`triggered_route_sketch` → 退 brainstorm §方案草圖（重入規則見該節「從 review 退回」）；`triggered_rollback` → 退 execute-plan；否則 → security-audit（依 tier 條件）/ 否則 → finish-branch

## §Red Flags

| 想法 | 真相 |
|---|---|
| 「危險類我判斷一下自己 fix」「reviewer 說 critical 太煩跳過」 | 危險類必問、不准 auto-fix；critical 必處（修 / 列 known issue / 退 execute-plan 三選一）|
| 「T3 也偷偷 auto-fix 不告訴 user」 | T3 even 不危險 也給 user 看 diff；headless 例外見 `headless-mode`（直接 commit、sha 進 PR body） |
| 「reviewer fix 寫對直接套」 | 仍要評；reviewer 不必對 |
| 「每 finding 一顆 commit 才好 bisect」 | squash merge 後只剩 PR title，bisect 不到；一顆 commit 的 body 列 finding 資訊等價 |
