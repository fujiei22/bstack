# frontend-test 的 hand-off state 欄位

> **誰讀**：frontend-test §流程 最後一步寫 hand-off state 時；verify-done 照抄、finish-branch PR 範本讀這些欄位時。欄位語意的規則在 frontend-test §證據分級、§頁面量測與功能比對、§Result handling。

## §hand-off state（frontend-test 寫入欄位）

```yaml
state:
  frontend_test:
    ran: <bool>
    branch_name: <branch 名照原樣、/ 保留為目錄層>
    report_dir: docs/work/<branch-name>/test-reports/<YYYYMMDD-HHmm>/
    report_path: <report_dir>/report.md
    pass_count: <n>
    fail_count: <n>
    inconclusive_count: <n>
    viewports_tested: [...]
    blocker: <bool>
    preview_url: <url>
    unexpected_findings: [<從 agent summary 抓>]
    evidence:                     # §證據分級；每個 scenario 只記兩件事，機器檢查在 verify_results
      scenarios: <n>              # 矩陣總數
      measured: <n>               # 實際跑過斷言 / 量測的 scenario 數
      viewed: <n>                 # 截圖（拍在最後一次畫面改動之後）真的開來看過的 scenario 數
      viewer: model | human | both | null   # viewed > 0 必填
      note: <找毛病結果一句；viewed < scenarios 時寫哪幾個沒看、為什麼>
    page_audit:                   # §頁面量測與功能比對；沒跑就 ran: false
      ran: <bool>
      fail: <n>                   # 各 scenario × viewport 加總（含既有）
      warn: <n>
      skipped: [<id：原因>]       # 沒量到的，照實進 PR body
      baseline: <docs/reference/page-audit-baseline/ | null>   # 既有問題的基準；null = 沒有基準，FAIL 全擋
      new_fail: <n>               # 基準裡沒有的 FAIL（擋）；沒有基準時等於 fail
      existing_fail: <n>          # 基準裡就有的 FAIL（不擋）
      fixed: <n>                  # 基準裡有、這次沒有；> 0 時提示可以請人更新基準
      baseline_created: [{file, existing_fail, measured_at}]   # 本 branch 新建的基準檔；measured_at = 量的時候的 HEAD（必須早於第一個畫面檔改動）
      baseline_update_request: <user 要求更新基準的原話 | null>   # 沒有這句就不准改既有基準
    inventory_diff:
      ran: <bool>
      base: <docs/work/<branch-name>/inventory/base/ | null>
      fail: <n>
      warn: <n>
      skipped_reason: <沒有可開的頁面等原因 | null>
    fix_rounds: <n>               # 同一個 FAIL 的最大修正輪數，上限 2
    waivers: [{check, target, reason}]        # §證據分級 的豁免；整個 branch 合計超過 5 筆走 8b
  current_phase: verify-done-frontend-test-done
```
