---
name: frontend-test
description: |
  前端自動化驗證（繁中）：測試矩陣、spawn frontend-e2e-runner 跑 Playwright、處置結果。
  載入：verify-done 偵測畫面檔改動（T3 必載、T2 可選）；亦可顯式呼叫。
---

# frontend-test

verify-done 的 UI e2e 子流程：規劃、user gate、state 留主 context，Playwright 交 `frontend-e2e-runner`；單元測試歸 tdd-cycle。`<plugin 根>` = 本 skill 的 Base directory 往上兩層；沒寫 skill 名的 `references/` 指 `<plugin 根>/skills/frontend-test/references/`。

> 來源：tt-a1i/archify @3dccf81、Leonxlnx/taste-skill @952435f、cathrynlavery/diagram-design @8a6398c、Nutlope/hallmark @04977e1、JCodesMore/ai-website-cloner-template @14085f8（繁中改寫）；借用範圍與授權見 `THIRD_PARTY_NOTICES.md`。

## §載入時機

| 觸發 | 是否載入 |
|---|---|
| T3 + UI / 前端檔改動 | **必載**；例外：diff 只動文字節點 / `data-*`（verify-done §UI / browser e2e 判 TEXT-ONLY）→ 不載、verify-done 主 agent 做 smoke |
| T2 + 畫面檔改動（內建 `.tsx / .jsx / .vue / .svelte / .html / .css / .scss` ∪ 第 2 層命中，判定見 `design-language` §畫面檔判斷；只有數行判到的程式碼要指得出頁面才載）| **可載**（牽動 user flow 建議載）|
| T1 + 前端改動 | 預設不載；user 明說再載 |
| user 明說「跑 e2e」「跑 playwright」「測一下前端」 | **必載** |
| 純後端 / 純 lib / 無 DOM 改動 | **禁載** |

## §流程（主 context 跑）

1. 讀 state 的 `tier`、`codebase_impact.files`、`track`、`plan_path`，依改動檔對 §測試矩陣。
2. preview URL：state 有就用；沒有 → `AskUserQuestion`；headless → B 類 `frontend-test/preview-url`（選項見 `headless-mode` §分流表）。
3. 解析 `<branch-name>`（§branch-name fallback 鏈）、建 `docs/work/<branch-name>/test-reports/<YYYYMMDD-HHmm>/screenshots/`。
4. 規劃矩陣（scenario / viewport / steps / expected）；要 page-audit 或功能清單的列在 steps 放 `audit` / `inventory`。要給 `inventory_base_dir` / `audit_baseline_dir` → 先做 `references/page-baseline.md` 的兩段「派工前核對」。
5. Spawn runner（§Dispatch）。
6. 回覆全文寫成 `<report_dir>/report.md`；照 §證據分級 整理 `evidence`；相對路徑（`screenshots/x.png`）展開成 repo-relative 寫進 state。
7. §Result handling → 寫 hand-off state、交回 verify-done。

## §Dispatch — spawn frontend-e2e-runner

```yaml
Agent:
  description: "Frontend e2e on <branch>"
  subagent_type: frontend-e2e-runner
  prompt: |
    preview_url: <url>
    output_dir: docs/work/<branch-name>/test-reports/<ts>/
    你不是 headless 主流程：禁 gh issue comment / git push / 寫 snapshot / 印 [bstack headless] 行；要問 user 的問題回報給派工你的 agent，由它決定。
    tier: <T1/T2/T3>
    page_checks:            # 有 audit / inventory 步驟才給；絕對路徑
      audit_script: <plugin 根>/scripts/page-audit.js
      inventory_script: <plugin 根>/scripts/page-inventory.js
      diff_script: <plugin 根>/scripts/page-inventory-diff.mjs
      baseline_script: <plugin 根>/scripts/page-audit-baseline.mjs
      audit_config: <{allow: [{check, selector, reason}]}，沒豁免就省略；有基準時 runner 會蓋成 maxPerCheck: 100000>
      inventory_base_dir: <docs/work/<branch-name>/inventory/base/，沒有就省略>
      audit_baseline_dir: <docs/reference/page-audit-baseline/，目錄不存在就省略>
    test_matrix:
      - scenario: <id>
        viewport: <WxH>
        page: <頁名>        # 有 audit / inventory 才給；同 base / 基準檔名
        steps: [navigate <path>, <action>, assert <expected>]
        expected: <success criterion>
    照 system prompt 跑，回嚴格結構化 summary 加全 scenario 細節（不寫 report.md，由我落檔）。
```

## §測試矩陣

| 改動類型 | 必跑 case |
|---|---|
| 新 page / route | navigate → snapshot（a11y）→ 主互動 → 跨 viewport 排版 ＋ 每個 viewport `audit` |
| 改既有 page | 改動區互動 + 既有 flow regression smoke；有 base → `inventory` |
| 改版 / 重做既有頁（版面、區塊重排、換元件） | 每個 viewport `audit` ＋ `inventory` ＋ 前後截圖對照 |
| 改 shared component | grep 引用的 page → 每 page snapshot + 主互動 |
| 改 CSS / 樣式 / Tailwind class | 三個 viewport 截圖 ＋ 各跑 `audit` |
| 改 form / input | fill_form → 送出 → 錯誤與成功訊息；失敗時焦點移到錯誤、已填值還在；自訂 Enter 送出 → 報告列「中文輸入法手動驗證」待辦（`interaction-floor.md` §3） |
| 改 routing / navigation | 跨 page navigate + navigate_back + URL 正確 + state 保留 |
| 改 API 串接（fetch / axios / SWR / React Query）| 觸發 fetch → 檢查 status / payload / 4xx-5xx |
| 改 modal / dialog / toast | 觸發 → snapshot → 焦點在 dialog 內 → Tab 不跑到背後 → Esc 關閉 → 焦點回觸發按鈕 |
| 改 auth / login flow | 登入 + 失敗訊息 + 登出 + protected route 擋 |
| 改 i18n / 多語 | 切語言後排版不爛、文案出來 |
| 改列表 / 表格 / 卡片 / 文字容器 | 只挑碰到的壓力軸（長字串、0 筆、10 倍數量、320 寬…；`interaction-floor.md` §6）各一個 case |
| 改動畫 / 過場 / 捲動效果 | 起點、中途、終點各一張；減少動態測不到，報告列「減少動態手動驗證」待辦（`interaction-floor.md` §5）；捲動驅動或大型媒體加 mobile 快速捲動 |

上表的 `interaction-floor.md` 在 `<plugin 根>/skills/design-language/references/`，命中那列才讀。

**Viewport**：desktop 1280x720、tablet 834x1194、mobile 390x844。排版類跑三組、功能類跑 desktop + mobile；該頁有書面依據不給手機用（spec、design-map 或專案說明；「看起來是後台」不算）才只跑 desktop，依據寫進報告。

## §branch-name fallback 鏈

`/` 保留為目錄層、不轉 `-`：① feature branch 照原樣（`feat/user-auth-jwt` → `docs/work/feat/user-auth-jwt/`）② 否則 state 有 `task_id` → `task-<task-id>` ③ 都沒有 → `manual-<git-short-sha>`。

## §Result handling（8a-8d 完整分支）

INCONCLUSIVE 只給環境性可重試失敗（connection / timeout / port 不對）；selector 失效判 **FAIL**；8c 不處理 code 層問題。**8a** 全 PASS → 直接 hand-off。**8b** 有 FAIL / **8c** 僅 INCONCLUSIVE / **8d** 兩者並存 → 讀 `references/result-handling.md` 照選單 `AskUserQuestion`（8d 單次問）；headless 時 8b-8d 一律 B 類 `frontend-test/fail`（`headless-mode`）。

**特殊規則**：screenshot 對但 console 有 error → **仍 FAIL**；mobile FAIL / desktop PASS → 不算過；既有 flow regression → **必 FAIL**、回 execute-plan；豁免超過 5 筆（見下方豁免）、或同一個 FAIL 已修 2 輪 → 當 FAIL 走 8b。AI 自己動手修 → 先讀 `references/result-handling.md` 的輪數與修的順序。

## §證據分級（誠實回報）

PASS 只代表矩陣斷言過了。每個 scenario 只記兩件事：**有沒有量測**（runner 實際跑過斷言、page-audit 或功能清單比對）、**有沒有真的開圖看**（模型把截圖讀進 context 並寫出找毛病結果，或 user 說看過；前後截圖對照也算）。截圖要拍在**最後一次改到畫面檔之後**，頁面改過，舊圖不算看過。

- **沒開圖不准寫通過**：沒看就寫「未目視」與原因，照實進 PR body；page-audit 的 `skipped` 是**沒量到**，也不算通過。好不好看只有開圖才知道。
- **沒跑到的檢查不算通過**：量測與目視都是「做了幾個 / 總共幾個」，不合併成一個結論字。

**禁止為過關而改**：為了讓檢查變綠而做下列任何一件，等於造假——藏溢出（在 `body` 或內容容器加 `overflow: hidden` / `clip` 蓋掉橫捲；唯一例外是 `interaction-floor.md` §5 的動畫起點裁切）、裁內容（截斷、`display: none`、刪文字）、把字縮到可讀性底線以下、刪元素、改檢查器（放寬斷言、改 expected、從矩陣拿掉失敗的 scenario、換 viewport 避開）、讓頁面偵測無頭瀏覽器或測試環境走另一條路、自己動 page-audit 基準吸收 FAIL（在施工後的頁面上建基準、覆寫或刪改既有基準；基準只在動畫面前第一次量時建，**更新只能由人明確要求**）。只有兩條路：修真正的原因，或照實回報缺口。同一個 FAIL 自己修最多 2 輪（`references/result-handling.md`）。

**豁免（全 bstack 同一套）**：某項檢查對某個目標不適用（例：刻意橫捲的寬表格、第三方元件要求的固定色）→ 記一筆 `{check, target, reason}`：`reason` 至少 12 字、說明**為什麼不適用**（「不重要」「之後再修」不算）。page-audit 的 `audit_config.allow` 用 `selector` 當 target；寫死值掃描留下的命中，target 寫 `檔:行`。所有豁免進同一張 `waivers` 表（report.md、施工紀錄 → PR body）。**整個 branch 合計超過 5 筆本身算 FAIL**，走 8b 讓 user 看過整張表再決定。

**目視找毛病**：誰目視誰做，判法同 `frontend-e2e-runner` §判定標準（**壞** → FAIL、**瑕疵** → 列發現）；**量測與目視衝突時信量測**；沒開圖寫「未目視」。

## §頁面量測與功能比對

腳本在 `<plugin 根>/scripts/`：`page-audit.js`、`page-inventory.js`、`page-inventory-diff.mjs`、`page-audit-baseline.mjs`，用法與判準見各檔檔頭（每筆結果附 `fix_hint`）。

**檔名**：功能清單 base `docs/work/<branch-name>/inventory/base/<頁名>-<WxH>.json`（同條件截圖同名 `.png`）；既有問題基準 `docs/reference/page-audit-baseline/<頁名>-<WxH>.json`（入版控）；頁名一律用 `page-inventory-diff.mjs --page-name <完整網址>` 算。記 base、建 / 更新基準、錯過時機怎麼辦、沒有可開的頁面 → 讀 `references/page-baseline.md`；不准拿施工後的頁面當 base 或建基準。

**page-audit 結果**：有基準時只有**新 FAIL** 走 §Result handling，既有的照列標「既有」、不擋，「已修好」提示可請人更新基準；沒基準時所有 FAIL 都走。WARN「被 html / body 的 overflow 藏起來」不是修好。豁免寫 `audit_config.allow` 的 `{check, selector, reason}`，規則與上限同 §證據分級 的豁免；腳本 `builtin` 已排除的不必寫。

**功能清單比對**：**少了就 FAIL**（既有 flow regression；刻意拿掉要 spec 有依據），多了列資訊，WARN 寫進報告讓 user 確認是否刻意。

**前後截圖對照**（改版列）：目視、非像素 diff，做法讀 `references/before-after-screenshots.md`。

## §hand-off state（本 skill 寫入欄位）

寫進 `state.frontend_test`（evidence、page_audit、inventory_diff、fix_rounds、waivers 等），欄位與註解照 `references/hand-off-state.md`；`current_phase: verify-done-frontend-test-done`。

T3 UI 改動有 FAIL（有基準時指新 FAIL）→ verify-done **必 fail**、不能短路；T2 FAIL 走 §Result handling。**下一 phase**：→ 回 `verify-done` → `request-review`

## §結尾 Trace 標籤

`[Trace] Phase=verify-done | Tier=<T2/T3> | Track=<Dev/Bug> | Skill=frontend-test`；user 直接呼叫時 `Phase=frontend-test`、`Tier=<…>`、`Track=—`。

## §Red Flags

| 想法 | 真相 |
|---|---|
| 「unit test 過了不必跑 browser」「Playwright MCP 沒在就跳過」 | 達門檻必跑 e2e；MCP 沒在必告知 user，T3 UI 沒 e2e 不能 ship |
| 「截圖太麻煩」「screenshot 直接貼對話」 | T3 連 PASS 也落檔、對話只貼 path、含 user 資料先 mask |
| 「desktop 過就算過」「console error 可忽略」「跑一次過就算過」 | 至少 desktop + mobile（例外見 Viewport）；console error 必修；flaky 至少 retry，連續 3 次仍 flaky 標 flaky_tests |
| 「dev server 沒起就 navigate」「INCONCLUSIVE 當 FAIL 處」「production URL 也能跑」 | 先確認 server 起；環境與 code 問題必分流；只跑 local / preview / ephemeral |
