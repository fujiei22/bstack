---
name: execute-plan
description: |
  逐 task 紅綠循環施工（繁中）：讀 plan（T3）或 spec 施工清單（T2）、verify、commit、fail 處置。
  載入：dev-workflow Phase 3；T3 由 review-plan accept 後、T1 / T2 由 brainstorm 交棒；T0 不進本 skill。
---

# execute-plan

按 plan 把 task 一個個跑完。**主節奏 skill** — 內含 tdd-cycle、視情況載 dispatch-parallel。

## 使用契約（強制）

1. **讀 task 來源**：`plan_path` 有值（T3）→ Read plan.md。`plan_path` 為 null → Read `spec_path`：T2 取標題行**恰為** `## 施工清單` 的那張表、每列一個 task（`group` = parallel-group、「怎麼驗」= verify command）；T1 依 success criteria 自拆 task。T2 的 spec 沒這段、或超過 rules.md §Tier 表 的列數上限 → 交棒 brainstorm §補施工清單入口，不自己編。同時讀 `spec_path` 對齊目標。
   載入時宣告一句給 user 看：「Tier=T2：依 rules.md §Tier 表不寫 plan.md、不跑 review-plan；task 來源 = spec §施工清單（N 列）」。
2. **TaskCreate**：task 來源的每個 task / 每一列落到 TaskCreate（含 parallel-group 屬性）。
3. **逐 group 推進**：同 `parallel-group` 多 task → 載 `dispatch-parallel`、由它判跑法（Agent Teams / subagent / 串行）並問 user；單 task group → 主 agent 自己跑 tdd-cycle。
4. **每 task 完跑 verify**（task 來源給的 verify command + 主 build / test）。
5. **每 task 完 commit**（繁中、依 rules.md §Commit 訊息 格式）。
6. **全 task 完** → 交棒 verify-done。

**禁止**：跳 task / 重排序（除非升級為 user gate）、跳 tdd-cycle 紅綠循環、多 task 累一個大 commit。

## §Task 推進規則

1. `TaskUpdate` → `in_progress`
2. 讀 task 的 5 個 step（T3）或施工清單那一列（T2：紅 =「怎麼驗」、綠 =「做什麼」，五步由 tdd-cycle 現場展開；「怎麼驗」是目測依據時以截圖 / 引文代替 output），**並比對要動的檔是否都在 `codebase_impact.files` 內**；有前端檔不在清單 → 進 §前端檔處理 的例外分支
3. **進 tdd-cycle**：嚴格紅 → 跑紅 → 綠 → 跑綠 → commit
4. 遇 verify command → 跑 → 印 output → 確認 expected
5. `TaskUpdate` → `completed`
6. 進下個 task / 下個 group

## §前端檔處理

**動第一個畫面檔之前先記 base**（本 branch 只做一次）：會改到既有頁面時，在還沒動任何畫面檔的此刻起 preview，對每個會動到的頁、每個預定的 viewport 記功能清單與同條件截圖，存 `docs/work/<branch-name>/inventory/base/<頁名>-<WxH>.json`（截圖同名 `.png`；頁名的取法見下面那節，runner 用同一個名字找 base）。同一刻對同一批頁 × viewport 跑 `page-audit.js`（量法同 runner：先 `browser_resize` 到該 viewport，設 `maxPerCheck: 100000`），`docs/reference/page-audit-baseline/<頁名>-<WxH>.json` **不存在才存成既有問題基準**、已存在的不准覆寫（更新只能由人明確要求）；新建的記進 `baseline_created`，`measured_at` 填當下的 HEAD。做法、錯過時用 git worktree 補記、沒有可開的頁面時怎麼記，照 `frontend-test` §頁面量測與功能比對。全新頁面沒有 base 也沒有基準，跳過。
> 為什麼在這裡記：改完才想比對，原本的頁面已經不在 working tree 裡；這時記只要開一次 preview。

**常規**：task 要動的前端檔**在** `codebase_impact.files` 裡 → §Task 推進規則 第 3 步之前載 `design-language`、寫完跑 `design-language §對齊檢查清單` 六項（元件與資料區塊狀態 / 斷點 / 表單 / dark mode / 動態效果與減少動態 / 互動與無障礙底線）；六項之前先跑清單開頭的寫死值掃描（`scripts/hardcoded-values.mjs`），每筆命中改成 token 或在施工紀錄寫一句理由才能留——命中不一定錯，但不能沒交代；exit 1 時也看有沒有「N 個畫面檔讀不到、沒掃」，讀不到的檔名同樣寫進施工紀錄；exit 3（沒有 token 來源、只記錄）的命中不用改也不用理由、不擋這個 task，施工紀錄記一行筆數，「可以建立 token 檔」的提醒轉告 user 一次（標「・只記錄」的命中同理；見 design-language 同段）。見 `dev-workflow` §跨流程 skill 載入。

**照稿施工**：`spec.md` 有 `direction_decided`，或 user 給了設計稿（Figma / 圖片 / HTML）→ 這個 task 照 `design-direction` §照設計稿施工 做：設計值對到既有 token、偏差超過 2px 或色階不同就停下來問、只做稿上畫的狀態、每個寬度一張「設計值 / 實作值 / 狀態」比對表寫進施工紀錄、同視口並排截圖比骨架。

**3D 場景**：spec 的 `three_d.use=true` 時，task 要動 3D 場景（three.js / WebGL 的程式、模型、場景所在的頁面）→ **動工前**讀 `<plugin 根>/skills/design-direction/references/webgl-3d.md` 與 `webgl-3d-quality.md`（plugin 根 = 本 skill 的 Base directory 往上兩層），寫完照 `webgl-3d.md` §7 截圖、照 `webgl-3d-quality.md` §5 評分。不論 `size` 小改大改、有沒有走過三方向都一樣：對齊檢查清單只在小改跑、而且是寫完才跑，載入方式、integrity 與退路要動工前就知道。`three_d.existing=true`（沿用既有場景）時只檢查改到的部分。`three_d.use=false` 卻要**新增** 3D 場景（包括 §前端檔處理 例外路徑補判之後才發現的）→ 停下，用 `brainstorm` §3D 題 的選項問 user，選了用 3D 才寫回 `three_d` 繼續，不要自己加。

**例外**：施工中發現要動的前端檔不在 `codebase_impact.files` 裡（Phase 0 沒看到它）。新冒出的檔算不算畫面檔，在專案根目錄跑同一支判定腳本 `node <plugin 根>/scripts/screen-file-detect.mjs <檔>...`（plugin 根 = 本 skill 的 Base directory 往上兩層；怎麼讀輸出見 `design-language` §畫面檔判斷，規則只住在腳本裡、本處不重列）。腳本會先剔除 skill 定義目錄（路徑含 `skills/<name>/` 且該目錄有 `SKILL.md`，plugin 快取、專案 `.claude/skills/`（Claude Code）與 `.agents/skills/`（Codex）、repo `skills/` 都算）；**不得自己用裸 `skills/` 比對**——專案可能有叫 `skills/` 的產品目錄，裸比對會把真實介面靜默排除。要刪掉的檔不用判（腳本把不存在的檔當新檔、看同目錄同類型，刪除的檔會被誤判）。動作五步：

1. **暫停當前 task**，`TaskUpdate` 維持 `in_progress`，**不 commit 半成品**。
2. **補判**：載入 `design-language`，把新冒出的檔交給它，取回 `design.*` 六欄。
3. **依 `size` 分流**：
   - **小改** → 跑 `design-language §對齊檢查清單` 六項，通過就繼續寫 code
   - **大改** → **先查 `spec.md` 是否已有 `direction_decided`**：有值代表本 task 走過三方向，**照已定案方向做，不重問**。沒有才**升級為 user gate**，走 `AskUserQuestion`：
     1. 現在轉進三方向（`design-direction`）
     2. 縮回小改範圍、只做沿用既有 token 的版本
     3. 這個前端改動其實不必要，撤掉
     4. 切成本 branch 內的獨立 task 之後再做（**不另開 branch**）
     5. 接受它是大改、照既有 token 做完並記入技術債
     6. 暫停整個 plan 重新 brainstorm——此時未 commit 的改動一律 `git stash`，不丟棄
     > **不得自行選定後繼續**。大改代表有新的視覺決策要做，那是 user 的決定不是實作細節。
     > **無人值守**時不得自選（對齊 `design-direction` §使用契約 的同一條禁令）：headless 走 `headless-mode` B 類 `execute-plan/design-large`（留言後結束本輪），其餘情境停在這裡等。
4. **回寫 state**：補判結果寫回 `state.design`（`involved=true`、`size` 依補判），原值存進 `design_rejudge[].design_before`。**大改才另外落檔**（T3 在 `plan.md` 該 task 底下追加 `轉進紀錄`；T1 / T2 追加到 spec 的 `## 施工紀錄`）；小改只進 state、不動檔。
5. **接回 §Task 推進規則 第 3 步（tdd-cycle）**，從中斷處繼續，**不必整個紅綠循環重來**。

> 為什麼一定要回寫 `state.design`：不回寫的話 `verify-done` §漏網複查 會對同一批檔**再觸發一次**；大改情境甚至會把 user 五分鐘前答過的問題再問一次並升成 blocker。

**禁止**：發現前端檔只在心裡記一下就繼續寫；把中途轉進當 §Blocker 停在那裡（轉進**有明確回歸點**，是繞路不是撞牆）；為了不轉進把前端改動拆到別的 branch 偷做（選項 4 指**本 branch 內**的新 task）。

## §Parallel-group 派發

```
Group 1 task: A, B, C   ← parallel-group: 1
Group 2 task: D         ← parallel-group: 2
Group 3 task: E, F      ← parallel-group: 3
```

多 task group（1、3）：載 dispatch-parallel → spawn subagent 跑 A、B、自己跑 C → 等全部 done（subagent 回報 + 自己 verify 過）→ 整合、確認沒衝突 → 推進下個 group。單 task group（2）：主 agent 直接跑 tdd-cycle。

**重要**：subagent 完成 task 後**不直接 commit**；由主 agent 收結果、整合確認、最後統一 commit。

## §Verify 規則

每 task `commit` step 之前：task 內指定的 verify command（跑、印 output、對 expected）→ 既有 test suite 最小子集（動到的模組周邊）→ lint / type-check 該跑就跑。非綠 → 停下、進 §Task fail 處置。

**T2 施工紀錄**：對齊檢查結果與依據、執行偏差、實際產出，追加寫進 spec 的 `## 施工紀錄` 段並 commit——squash 後這是唯一留下的施工帳本。

## §Task fail 處置

1. **不靜默 retry**
2. **印錯誤 + 評起因**（typo / 缺 dep / 假設錯 / 介面變 / plan step 錯）
3. **走 rules.md §Fail handling**（headless 時 → B 類 `execute-plan/fail`，見 `headless-mode`）：`AskUserQuestion` 提：
   - retry — 適暫態 / flaky test
   - adjust + retry — AI 提具體調整、user 點頭跑（如改 plan step）
   - rollback 該 task 的修改、回前一個 commit
   - 退到 write-plan 重寫 plan（T3）／ 交棒 brainstorm §補施工清單入口（T2） — plan 有**結構性問題**（task 拆錯 / 順序錯 / 漏依賴 /
     並行 group 分錯 / 某個 task 的五個 step 根本寫不出來）
   - 退回 brainstorm 重釐清需求 — **需求理解就錯**（scope 定錯 / Track / Tier 判錯 /
     `design.size` 判錯），照 plan 做下去只會做出不該做的東西
   - escalate
4. 選後執行；`state.fail_history` append

**退 write-plan 還是退 brainstorm，用這句當場判**：「把 plan 改對，這件事就對了嗎？」會對 → 退 write-plan（T3）／ 交棒 brainstorm §補施工清單入口（T2）；改對 plan 還是在做錯的東西 → 退 brainstorm 0a 重釐清。措辭與判準跟 `review-plan` §User gate 的選項 3 / 4、`verify-done` §verify 失敗處置 的對應選項一致，三處刻意同一套。

## §Commit 格式

見 rules.md §Commit 訊息。type 對照：

| 新功能 | bug fix | 純重構 | 純測試 | 純文件 |
|---|---|---|---|---|
| `feat` | `fix` | `refactor` | `test` | `docs` |

**禁**：subject 寫英文（除非有 user 明確指示）、一個 commit 含多個 task、skip pre-commit hook（`--no-verify`）。

## §Blocker

**立即停下**並提 user：缺 dependency / 環境 / 設定、plan step 與 codebase 現狀牴觸（API 已變、檔已搬）、task 指令不清、verify 反覆失敗（>2 次）。**禁猜**：don't guess your way through。

## §hand-off state

```yaml
state:
  tasks_completed: <N>
  commits: [<sha>, ...]
  parallel_executed_groups: [...]
  design_rejudge:               # 施工開始後對 design.* 的重判；沒發生就是空 list
    - stage: execute-plan       # execute-plan | verify-done
      task_id: <轉進發生在哪個 task>
      trigger_files: [...]
      design_before: {...}      # 補判前的六欄
      design: {...}             # 補判後的六欄
      action: <小改對齊|大改-user-gate|blocker>
      user_choice: <大改時 user 選的選項|null>
  current_phase: execute-plan-done
```

**下一 phase**：→ `verify-done`

## §結尾 Trace 標籤

```
[Trace] Phase=execute-plan | Tier=<T1-T3> | Track=<Bug/Dev> | Skill=execute-plan
```

dispatch-parallel 期間 skill 欄位變 `execute-plan+dispatch-parallel`。

## §Red Flags

| 想法 | 真相 |
|---|---|
| 「task 看起來簡單跳 tdd-cycle」 | 紅綠循環不可跳；trivial 也有測 |
| 「同 group task 自己跑就好」 | 同 group 多 task 必載 dispatch-parallel |
| 「verify pass 就 commit」「多 task 一個 commit」 | verify pass 只是 commit 前提；一 commit 一 task，違反 rules.md「一 commit 一邏輯改變」|
| 「fail 多 retry 一次過了就好」 | 不靜默 retry；走 §Task fail 處置 |
| 「subagent 結果我替他 commit」 | 主 agent 收 subagent 結果、整合後再 commit |
