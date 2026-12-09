---
name: verify-done
description: |
  task 完成前綜合驗證（繁中）：test / lint / build / type-check，T2+ 多輪，T3 UI 改動加 e2e。
  載入：dev-workflow Phase 4，execute-plan 全 task 完。
---

# verify-done
把 task 全跑完後到 PR 之間的「綠燈關卡」。**不過 = 不進 review**。
## 使用契約（強制）
1. **讀 hand-off state** 取 `tier`、`codebase_impact`、`commits`。
2. **依 tier 跑驗證套餐**（§Verify 套餐；T0 不進本 skill——rules.md §Tier 表 T0 全跳，直接實作後進 finish-branch）。
2.5 **跑 §漏網複查 的觸發判斷**（**全 tier 都跑**，成本是 1 個 `git diff`）。
2.6 **寫 §安全依據**（T2+）。
2.7 **跑 §寫死值掃描**（全 tier；沒有畫面檔改動時照樣跑、照樣記）。
3. **每項 verify 印 command + output**（讓 user 看得到）。
4. 全綠 → 交棒 request-review。
5. 非綠 → 走 §verify 失敗處置。
## §Verify 套餐（按 tier）
| 項目 | T1 | T2 | T3 |
|---|---|---|---|
| 基本盤：動到的測試檔 + lint（T1 動到範圍、T2 起全 repo 改動範圍）+ type-check（如有） | ✓ | ✓ | ✓ |
| 周邊回歸（動到的 module + 依賴它的 module 的測試）+ build | | ✓ | ✓ |
| 整個 test suite；改動含 DB → migration dry-run + schema diff 對齊 | | | ✓ |
| browser e2e：**載入 `frontend-test` skill** 跑 Playwright MCP e2e（必跑）；觸發與例外見 §UI / browser e2e | | | ✓ |
## §安全依據（T2+）
測試全綠只證明「測到的地方沒壞」。這節回答另一題：**這次改動不會弄壞別處，靠的是哪個事實？** 多數看起來有風險的改動，安全性其實繫於一兩個事實（例：「這個 cache key 只有 `loadUser` 讀」）。寫出 1-2 條，每條標證據等級：

| 等級 | 意思 | 例 |
|---|---|---|
| L1 宣稱 | 只是說了 | 「應該沒有別人用」 |
| L2 指出 | 附真實 `file:line` 或函式庫原始碼 | `src/cache.ts:42` 是唯一讀取點 |
| L3 推演 | 一步步走過失敗路徑，證明到不了 | 列出呼叫鏈並說明每一層為何不會進來 |
| L4 實跑 | 寫腳本 / 測試呼叫真實程式碼，錯了會大聲失敗 | 附指令與輸出 |
| L5 重現 | 在跑起來的 app 裡重現過 | 附截圖 / log 路徑 |

- **T2**：至少一條，等級不設下限，但要誠實標
- **T3**：至少一條到 L4；到不了就標 `unproven`，PR body 照實寫，不阻塞 verify
- grep 找呼叫點只算 L2；找 grep 看不到的：JSON / DB 欄位 / 設定檔 / feature flag / 另一個語言讀同一份資料
- 純文件 diff：安全依據通常是「契約腳本 / 判定器跑過」（L4），照寫即可

寫進 `state.verify_results.safety_facts`，finish-branch 抄進 PR body。
## §verify 失敗處置
特別 case 先分流：lint warning 但功能對 → 走 §Auto-fix 不危險類自動修；test flaky 反覆 3+ 次仍 flaky → 標 flaky、列入 `state.flaky_tests` 給 review 階段看、不阻塞；type error 在改動範圍外 → 標 unrelated、不阻塞但提示 user。其餘走 rules.md §Fail handling：
1. 不靜默 retry；評起因（flaky / 環境 / 真 bug / verify command 寫錯）
2. `AskUserQuestion` 提（headless 時 → B 類 `verify-done/fail`，見 `headless-mode`）：
   - **retry**（flaky / 暫態）
   - **adjust + retry**（AI 提具體 fix）
   - **rollback** 該 commit / 從前一個綠的 state 重來
   - **退回 execute-plan 改 task 實作**
   - **退回 write-plan 改 plan**（T3）／ **交棒 brainstorm §補施工清單入口**（T2）
   - **escalate**
   - **退回 execute-plan 補做**（漏網複查判為大改時）
   - **退回 brainstorm 重判**（設計判定從一開始就錯）
   - **接受現況並記入技術債**（這一輪先出去，方向另案處理）
3. 選後執行；`state.fail_history` append

## §UI / browser e2e
改動含 UI / 畫面檔（內建 .tsx / .jsx / .vue / .svelte / .html / .css / .scss ∪ 第 2 層命中，判定照 `design-language` §畫面檔判斷）時觸發 → **讀本 skill 的 `references/ui-e2e.md`**（命中方式決定強度、T1 / T2 / T3 行為、文字節點豁免用 `scripts/text-only-diff.mjs` 判與 `scripts/static-serve.mjs` smoke、frontend-test 結果怎麼整合）。`references/` 路徑相對本 skill 目錄（Base directory），Read 前解析成絕對路徑。
**例外**：落在 skill 定義目錄底下的前端檔（`skills/*/assets/`、`skills/*/references/` 等）**不觸發**——工具範本、非可執行頁面，e2e 無從跑起（判準同 `design-language` §使用契約 第 1 步）。
## §漏網複查

**要防的事**：Phase 0b′ 判 `design.involved=false`（或 `scope` 判錯），但這一輪**實際改動檔**含畫面檔——判定漏了，而且沒有任何 gate 會發現。**全 tier 都跑**（最常漏在「T1，兩個檔，順手改一下」）。

**觸發條件**：

1. 取本 branch 的改動清單。`<base>` = `state.commits` 第一個 commit 的 parent；**`state.commits` 不存在**（verify-done 被單獨呼叫、或上游是 tdd-cycle）→ fallback `$(git merge-base origin/main HEAD)`；兩者都取不到 → **不觸發**，在結果標 `design_rejudge` 未執行與原因。清單用 `git diff --name-only --diff-filter=d <base> HEAD` 取——小寫 `d` 排除刪除的檔（判定腳本把不存在的檔當新檔，刪掉的畫面檔會被判成 `SCREEN`）。
2. **畫面檔與排除判準一律依 `design-language` §畫面檔判斷**：用 `scripts/screen-file-detect.mjs` 判（skill 定義目錄、vendor 與建置產物腳本已排除），整份改動清單**一次傳給腳本**（同批互相引用會影響結果）。**不在本檔重列清單，也不得用裸 `skills/` 比對。**
3. **已被 `design_rejudge` 處理過的檔不重複觸發**——`execute-plan` 中途轉進處理過的，不必在這裡再來一次。
4. 剩下的清單非空，且 `state.design.involved` 為 `false`、或該檔不在 `state.design.scope` 對應的範圍內（`scope` 對不上）→ 觸發。

**動作**：

1. 載入 `design-language` 補判，取回 `design.*` 六欄，append 進 `state.design_rejudge`（`stage: verify-done`）。
2. **跑 `design-language §對齊檢查清單` 五項對齊檢查**，結果記進 verify 結果。
3. **補判結果是大改 → 標為 blocker**，走 §verify 失敗處置 的 design 專屬三選項。

§漏網複查 補判出來的檔，第 2 步的對齊檢查同樣先跑 §寫死值掃描。

**界線（硬規則）**：**不在 verify-done 補出設計稿**（code 已寫完，回頭要稿重做等於推翻實作）。verify-done 的職責是**把漏網變成看得見的**，不是就地補完。
## §寫死值掃描
施工時每個 task 都跑過對齊檢查，但寫死的色值、字型會從沒走對齊檢查的地方溜進來（漏網的畫面檔、收尾順手改的一行）——這裡對**整個 branch** 再掃一次：

```bash
node <plugin 根>/scripts/hardcoded-values.mjs <base>   # <base> 取法同 §漏網複查 第 1 步；含未 commit 的改動與未追蹤檔；plugin 根 = 本 skill 的 Base directory 往上兩層
```

- 第一行是「寫死值掃描：沒有畫面檔（…），0 筆命中」（exit 0）→ 記 `ran: true, hits: 0`，本節結束。
- 其他輸出（有掃到畫面檔，或有畫面檔讀不到）→ **讀本 skill 的 `references/hardcoded-values.md`**，照離開碼 0 / 1 / 2 / 3 與提醒行處置（有命中要改成 token 或附理由、沒有 token 來源只記錄不擋、沒掃完整記 `ran: false`、「可以建立 token 檔」整個 branch 只轉告 user 一次）。

結果寫 `state.verify_results.hardcoded_values`，finish-branch 抄進 PR body。

## §hand-off state
```yaml
state:
  verify_results:
    test: pass | fail
    lint: pass | fail | warn
    build: pass | fail
    type_check: pass | fail
    e2e: pass | fail | skipped | smoke   # smoke = 文字節點豁免、主 agent smoke 代替整套（references/ui-e2e.md §2）
    hardcoded_values: {ran: <bool>, hits: <n>, kept: [{at: <file:line>, value: <值>, reason: <一句>}], reason_if_not_ran: <一句 | null>, unreadable_screen: [<file>], no_token_source: <bool>, record_only: <n>}   # §寫死值掃描；hits 命中總數、kept 附理由留下的、unreadable_screen 讀不到沒掃的畫面檔（沒有寫 []）；no_token_source / record_only 照腳本 JSON 同名欄位抄（record_only = 只記錄的筆數）
    safety_facts:               # §安全依據；T1 為空
      - {fact: <一句>, level: L1 | L2 | L3 | L4 | L5 | unproven, evidence: <file:line / 指令 / 截圖路徑>}
  frontend_test:
    ran: <bool>
    report_dir: <path | null>
    report_path: <path | null>
    pass_count: <n>
    fail_count: <n>
    viewports_tested: [...]
    blocker: <bool>
    evidence: {scenarios, measured, viewed, viewer, note}   # 照抄 frontend-test §hand-off state；沒跑 frontend-test 時 scenarios: 0
    waivers: [...]              # frontend-test §證據分級 的豁免（含寫死值掃描留下的命中）；finish-branch 抄進 PR body
    page_audit: {ran, fail, warn, skipped, baseline, new_fail, existing_fail, fixed, baseline_created, baseline_update_request}   # 照抄 frontend-test §hand-off state
    inventory_diff: {ran, base, fail, warn, skipped_reason}   # 同上
  design_rejudge: [...]         # 結構同 execute-plan §hand-off state：stage: verify-done、task_id: null、action 無大改-user-gate；沒發生就是空 list
  flaky_tests: [...]
  current_phase: verify-done-done
```
## §Red Flags
| 想法 | 真相 |
|---|---|
| 「lint warning 算過」 | warning 跟 error 看實質；warning 也該處 |
| 「測試全綠就代表安全」「grep 過沒人用」 | 測試只證明測到的地方；grep 只算 L2，T3 要有一條 L4（§安全依據） |
| 「環境問題不算 verify fail」 | 仍要 escalate，user 環境壞 user 才能修 |
| 「改一下測試 / 斷言就綠了」 | 為過關而改檢查等於造假（`frontend-test` §證據分級）；修原因或照實回報 |
