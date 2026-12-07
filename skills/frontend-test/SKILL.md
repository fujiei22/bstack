---
name: frontend-test
description: |
  前端自動化驗證（繁中）：測試矩陣、spawn frontend-e2e-runner 跑 Playwright、處置結果。
  載入：verify-done 偵測畫面檔改動（T3 必載、T2 可選）；亦可顯式呼叫。
---

# frontend-test

verify-done 的「UI / browser e2e」子流程，**Mode A 架構**：規劃 / user gate / state 留主 context，Playwright 由 spawn 的 `frontend-e2e-runner` agent 跑（隔離 22 個 browser MCP tool 噪音）。

> 層次：verify-done 總綱 → 本 skill 協調殼 → frontend-e2e-runner 實際執行；單元測試歸 tdd-cycle。

## §載入時機

| 觸發 | 是否載入 |
|---|---|
| T3 + UI / 前端檔改動 | **必載**；例外：diff 只動文字節點 / `data-*`（verify-done §UI / browser e2e 用 `scripts/text-only-diff.mjs` 判 TEXT-ONLY）→ 不載、verify-done 主 agent 做 smoke |
| T2 + 畫面檔改動（內建 `.tsx / .jsx / .vue / .svelte / .html / .css / .scss` ∪ 專案地圖類型 ∪ 第 3 層命中，判定見 `design-language` §畫面檔判斷；只有數行判到的程式碼要指得出頁面才載）| **可載**（牽動 user flow 建議載）|
| T1 + 前端改動 | 預設不載；user 明說再載 |
| user 明說「跑 e2e」「跑 playwright」「測一下前端」 | **必載** |
| 純後端 / 純 lib / 無 DOM 改動 | **禁載** |

## §流程（主 context 跑）

1. **讀 hand-off state** 取 `tier`、`codebase_impact.files`、`track`、`plan_path`。
2. **抽測試範圍**：依改動檔對 §測試矩陣。
3. **確認 preview URL**：state 有 → 用；沒有 → `AskUserQuestion` 問 user；headless 時沒有 → B 類 `frontend-test/preview-url`（留言：1. 第二行給 URL 2. 跳過 e2e、PR body 標未驗證；`headless-mode`）。
4. **解析 `<branch-name>`**（§branch-name fallback 鏈）、建 `docs/work/<branch-name>/test-reports/<YYYYMMDD-HHmm>/screenshots/`。
5. **規劃測試矩陣 table**（含 scenario / viewport / steps / expected 4 欄）；矩陣命中 page-audit 或功能清單的列，在 steps 放 `audit` / `inventory`（見 §頁面量測與功能比對）。
6. **Spawn `frontend-e2e-runner` agent**（見 §Dispatch）。
7. **收 agent summary**（M PASS / F FAIL / I INCONCLUSIVE + report.md path + 每個 scenario 的 Visual review 與找毛病結果），照 §證據分級 整理成 `evidence` 欄位；`visual_review` 的合併規則見該節。
8. **Path 展開**：agent 回的相對路徑（如 `screenshots/login-step3.png`）→ repo-relative（如 `docs/work/<branch-name>/test-reports/<ts>/screenshots/login-step3.png`），寫進 hand-off state。
9. **處置 §Result handling**（8a-8d 分支）。
10. 寫 hand-off state、交回 verify-done。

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

    page_checks:                      # 矩陣有 audit / inventory 步驟才給；路徑用 plugin 根的絕對路徑
      audit_script: <plugin 根>/scripts/page-audit.js
      inventory_script: <plugin 根>/scripts/page-inventory.js
      diff_script: <plugin 根>/scripts/page-inventory-diff.mjs
      baseline_script: <plugin 根>/scripts/page-audit-baseline.mjs
      audit_config: <{allow: [{check, selector, reason}]}，沒有豁免就省略；有 audit_baseline_dir 時 runner 一律設 maxPerCheck: 100000，這裡自帶的值也會被蓋掉>
      inventory_base_dir: <docs/work/<branch-name>/inventory/base/，沒有 base 就省略>
      audit_baseline_dir: <docs/reference/page-audit-baseline/，目錄不存在就省略>

    test_matrix:
      - scenario: <id>
        viewport: <WxH>
        page: <頁名>                  # 有 inventory 或 audit 步驟才給；與 base / 基準檔名同一個（§頁面量測與功能比對）
        steps:
          - navigate <path>
          - <action>
          - assert <expected>
        expected: <success criterion>
      - ...

    按 system prompt 跑、寫 report.md 落 output_dir、回嚴格結構化 summary（含每個 scenario 的 Visual review；沒開圖就寫 skipped，不准寫 passed）。
    不准為了讓 scenario 過而改頁面、斷言或矩陣（你本來就不寫 source code）；檢查對某目標不適用時在 Waivers 提出，附 12 字以上理由。
```

**Session lifecycle 由 agent 自管**：啟動 `browser_close` + `browser_navigate` 重置、結束 `browser_close` 清狀態（MCP session 跨對話共用）。

## §測試矩陣

| 改動類型 | 必跑 case |
|---|---|
| 新 page / route | navigate → snapshot（a11y）→ 主互動 click → 跨 viewport 排版 → 每個 viewport `audit` |
| 改既有 page | 改動區互動 + 既有 flow regression smoke；有 base 清單 → `inventory` 比對 |
| 改版 / 重做既有頁（版面、區塊重排、換元件） | 每個 viewport `audit` ＋ `inventory` 比對 ＋ 前後截圖對照（§頁面量測與功能比對） |
| 改 shared component | grep 引用該 component 的 page → 每 page snapshot + 主互動 |
| 改 CSS / 樣式 / Tailwind class | 多 viewport screenshot（desktop / tablet / mobile）＋ 每個 viewport `audit` |
| 改 form / input | fill_form → 送出 → 驗錯誤訊息 + 成功訊息；送出失敗時焦點移到錯誤、已填的值還在；有自訂 Enter 送出 → 報告列「中文輸入法手動驗證」待辦（自動化測不到選字，步驟見 design-direction `references/interaction-floor.md` §3） |
| 改 routing / navigation | 跨 page navigate + navigate_back + URL 正確 + state 保留 |
| 改 API 串接（fetch / axios / SWR / React Query）| navigate → 觸發 fetch → 檢查 status / payload / 4xx-5xx |
| 改 modal / dialog / toast | 觸發 → snapshot 顯示 → 焦點在 dialog 內 → 連按 Tab 不跑到背後 → Esc 關閉 → 焦點回觸發按鈕 |
| 改 auth / login flow | 登入 e2e + 失敗訊息 + 登出 + protected route 擋 |
| 改 i18n / 多語 | 切語言後排版不爛、文案出來 |
| 改列表 / 表格 / 卡片 / 文字容器 | 只挑這次碰到的壓力軸（長字串、0 筆、10 倍數量、320 寬…；判準見 `references/interaction-floor.md` §5）各一個 case |
| 改動畫 / 過場 / 捲動效果 | 起點、中途、終點各一張截圖；減少動態 runner 模擬不了（工具白名單沒有切換 media 的工具），報告列「減少動態手動驗證」待辦（步驟見 `references/motion.md` §7）；捲動驅動或大型媒體才加 mobile 快速捲動（判準見 `references/motion.md` §6）；含 3D 場景（three.js / WebGL）時另照 `references/webgl-3d.md` §7：用網址參數拍捲動進度或固定角度、退路與 `?motion=reduce`，拍場景等 `html[data-scene="ready"]`、驗退路等 `fallback`；每個場景位置另拍一張 `?look=clay`，照 `references/webgl-3d-quality.md` §5 評分；頁面沒有這些參數時列手動驗證 |

上表的 `audit` / `inventory` 是 runner 的兩種步驟，做法與判定見 §頁面量測與功能比對。上表 `references/` 指 design-direction 的 references 目錄：`<plugin 根>/skills/design-direction/references/`（plugin 根 = 本 skill 的 Base directory 往上兩層）。只在命中那一列時讀對應段。

**Viewport 規格**（排版類跑三組；功能類跑 desktop + mobile；只有該頁有書面依據不給手機用——spec、design-map 或專案說明寫明——才只跑 desktop，依據寫進報告；「看起來是後台」不算依據）：

| 名稱 | 寬 x 高 |
|---|---|
| desktop | 1280 x 720 |
| tablet | 834 x 1194 |
| mobile | 390 x 844 |

## §branch-name fallback 鏈

決定 `docs/work/<branch-name>/` 那一段，依序試（`/` 保留為目錄層、不轉 `-`，報告才與同 branch 的 spec / plan 同夾）：

1. feature branch（`git rev-parse --abbrev-ref HEAD`）→ **branch 名照原樣當路徑**（`feat/user-auth-jwt` → `docs/work/feat/user-auth-jwt/`）
2. 不在 feature + state 有 `task_id` → `task-<task-id>`
3. 兩者皆無（user 手動呼叫、無流程 state）→ `manual-<git-short-sha>`

## §Result handling（8a-8d 完整分支）

**前提**：agent 端 INCONCLUSIVE **語意窄**，只給環境性可重試失敗（connection / timeout / port 不對）；selector 失效是 spec drift 或 code 改動、判 **FAIL**；8c 不處理 code 層問題。

```
8a. 全 PASS（無 FAIL / INCONCLUSIVE）→ 直接 hand-off
headless 時 8b-8d 一律 B 類 `frontend-test/fail`（`headless-mode`）。
8b. 有 FAIL（不論是否同時有 INCONCLUSIVE）→ AskUserQuestion：
      1. retry（單純偶發 / async race、原樣重跑）
      2. adjust + retry（**只限**補 wait 條件、修過時的 selector——元素還在、只是寫法變了；不動 viewport / expected / 矩陣）
      3. 改檢查標準，需 user 判斷（改 viewport、改 expected、拿掉 scenario、加豁免；AI 列出改前 / 改後與理由。依 §證據分級 這是「改檢查器」，只有 user 選這項才能做）
      4. rollback（回前一 commit、放棄此次前端改動）
      5. 回 execute-plan 改實作
      6. escalate（user 接手）
8c. 僅 INCONCLUSIVE（無 FAIL）→ AskUserQuestion（**純環境問題**處置）：
      1. retry（等 dev server 起 / 重跑）
      2. 跳該 scenario、其餘照常 hand-off
      3. 暫停整批、user 修環境後再來
8d. FAIL + INCONCLUSIVE 並存 → 單次 AskUserQuestion：
      列 FAIL 清單（要 retry / fix / rollback）
      + 列 INCONCLUSIVE 清單（要 retry / skip / 暫停）
      user 一次決
```

**特殊規則**：screenshot 對但 console 有 error → **仍 FAIL**；mobile FAIL / desktop PASS → 不算過；既有 flow regression → **必 FAIL**、回 execute-plan；豁免超過 5 筆、或同一個 FAIL 已修 2 輪 → 當 FAIL 走 8b（見 §證據分級）。

## §證據分級（誠實回報）

> 來源：繁中改寫，非逐字翻譯——tt-a1i/archify @3dccf81（delivery-contract.md）、Leonxlnx/taste-skill @952435f（gate.md）、cathrynlavery/diagram-design @8a6398c（SKILL.md 第 10 節）。**只借規則，不借 taste-skill 在結束時自動執行的 hook**。授權見 repo 根目錄 `THIRD_PARTY_NOTICES.md`。

PASS 只代表「矩陣裡的斷言過了」，不代表畫面沒問題。回報畫面時分開寫四種宣稱，**不得互相代替**：

| 宣稱 | 意思 | 怎樣才算有 |
|---|---|---|
| 機器檢查 | test / lint / build | verify-done 跑過、有輸出 |
| 瀏覽器量測 | 在真瀏覽器裡用 snapshot / `browser_evaluate` / console 量到的事實 | runner 回報的斷言結果 |
| 截圖 | 截圖檔存在 | 拍在**最後一次改到畫面檔之後**；頁面改過，舊截圖作廢 |
| 目視 | 能讀圖的模型或真人**實際開圖看過** | 模型：圖讀進 context 並寫出找毛病結果；真人：user 說看過 |

**page-audit 屬於「瀏覽器量測」那一級**（腳本在真瀏覽器裡量過），不是目視：它回報的 `skipped`（圖片背景上的字、減少動態切換、JS 動畫）是**沒量到**，照寫進報告，不得算通過；版面好不好看、對齊歪不歪仍要目視。功能清單比對同屬量測，前後截圖對照屬目視。

**`visual_review` 只能是 `not_requested / passed / failed / skipped`**：`passed` / `failed` 必須寫是誰看的（`model` / `human`）並附找毛病結果；沒開圖就是 `skipped`（附原因）或 `not_requested`，**不准寫 `passed`**。**沒跑到的檢查不算通過**——`skipped` 照實進 PR body。

**多個 scenario 合併成一個 `visual_review`**：任一 `failed` → `failed`；否則任一 `skipped` → `skipped`，`visual_note` 列出是哪幾個 scenario 與原因；全部 `passed` → `passed`；矩陣本來就沒要求目視 → `not_requested`。`visual_reviewer` 取實際看圖的一方，混合時寫 `human`（有人看過的那幾張另在 `visual_note` 註明）。

> 為什麼：「截圖存在」常被講成「看過沒問題」，「斷言全過」常被講成「畫面正常」。四件事成本不同、抓得到的問題也不同；混在一起寫，reviewer 以為有人看過，其實沒有。

**禁止為過關而改**：為了讓檢查變綠而做下列任何一件，等於造假——藏溢出（在 `body` 或內容容器加 `overflow: hidden` / `clip` 蓋掉橫捲；唯一例外是 design-direction `references/motion.md` §4 寫的動畫起點裁切）、裁內容（截斷、`display: none`、刪文字）、把字縮到可讀性底線以下、刪元素、改檢查器（放寬斷言、改 expected、從矩陣拿掉失敗的 scenario、換 viewport 避開）、讓頁面偵測無頭瀏覽器或測試環境走另一條路、自己動 page-audit 基準吸收 FAIL（在施工後的頁面上建基準、覆寫或刪改既有基準；基準只在 base 上第一次量時建，**更新只能由人明確要求**，見 §頁面量測與功能比對 的「既有問題的基準」）。只有兩條路：修真正的原因，或照實回報缺口。
> 為什麼：檢查過了但畫面還是壞的，比檢查沒過更糟——後面不會再有人看。

**修正輪數上限**：同一個 FAIL（或同一個目視毛病）AI 自己修最多 **2 輪**（一輪＝改 → 重拍 / 重跑），8b 選 1–3 也算輪數。兩輪後仍不過就停，把缺口照實列出走 8b。與 rules.md §Fail handling「同前提連敗不准修第三次」同一個道理。

**豁免**：某項檢查對某個目標不適用（刻意橫捲的寬表格、sr-only 文字、裝飾性疊放、刻意的「…」截斷）→ 寫一筆 `{check, target, reason}`，`reason` 至少 12 個字、說明**為什麼不適用**（「不重要」「之後再修」不是理由）。豁免由 AI 提出、寫進 report.md 與 PR body 讓 user 看；**超過 5 筆本身算 FAIL** 走 8b——代表檢查標準跟這個專案不合，或在用豁免躲問題，要 user 決定。

**看截圖找毛病**（誰做目視誰做；runner 做的結果在它的回報裡）：每張圖至少指出一個毛病，或逐項說明為什麼沒有——文字被裁、元素重疊、對比不足、窄螢幕破版、字型沒載到、該有內容的地方空白、對齊歪掉。毛病分兩級：**壞**（看不到內容、重疊、破版）→ 該 scenario FAIL；**瑕疵**（間距不一、對齊差一點）→ 列為發現、不擋。修的順序：先改結構（版面、容器、換行規則）再挪位置（margin、偏移）——反過來只會在這個寬度剛好對、換個寬度又壞。**量測與目視衝突時信量測**（看起來沒溢出、`scrollWidth` 卻大於視窗寬 → 有溢出）。沒有瀏覽器、沒開圖 → 寫「未目視」。

## §頁面量測與功能比對

> 來源：繁中改寫，非逐字翻譯；腳本為自行撰寫——tt-a1i/archify @3dccf81（browser-check、REVIEWING.md）、Nutlope/hallmark @04977e1（sloplint-render、references/redesign.md）、nextlevelbuilder/ui-ux-pro-max-skill @b37ebc7a（design-audit.mjs）、cathrynlavery/diagram-design @8a6398c（verify_geometry、對比契約）、Leonxlnx/taste-skill @952435f（點擊目標門檻）、JCodesMore/ai-website-cloner-template @14085f8（inspection-guide 的 Handoff and comparison）。授權見 repo 根目錄 `THIRD_PARTY_NOTICES.md`。

四支腳本在 `<plugin 根>/scripts/`（plugin 根 = 本 skill 的 Base directory 往上兩層）：

| 腳本 | 誰跑 | 產出 |
|---|---|---|
| `page-audit.js` | runner 用 `browser_evaluate` 注入 | 21 項版面與可讀性底線的 FAIL / WARN 清單（檢查項與門檻見 `frontend-e2e-runner` §頁面量測） |
| `page-inventory.js` | runner 或主 agent 用 `browser_evaluate` 注入 | 頁面功能清單 JSON：連結、欄位、按鈕、`data-testid`、標題、區塊、可見數字 |
| `page-inventory-diff.mjs` | `node` 執行 | 前後兩份清單的差異；少了就 exit 1 |
| `page-audit-baseline.mjs` | `node` 執行 | page-audit 結果對既有問題基準：新 FAIL / 既有 / 已修好；有新 FAIL 就 exit 1 |

**page-audit 結果的處置**：有基準時只有**新 FAIL** 照 §Result handling 走，既有的照列、標「既有」、不擋（見下面「既有問題的基準」）；沒有基準時所有 FAIL 照 §Result handling 走（同樣受 2 輪上限與「禁止為過關而改」約束——把文字縮到 12px 以下、在 body 加 `overflow: hidden` 讓 `overflow-x` 消失，都算造假；`overflow-x` 被 body 藏起來時腳本會回 WARN「被 html / body 的 overflow 藏起來」，那不是修好）。豁免用 `audit_config.allow` 給 `{check, selector, reason}`，理由同 §證據分級 至少 12 字，筆數算進 5 筆上限；腳本內建已排除刻意橫捲的捲動容器、sr-only、固定 / 黏性元素、ellipsis 截斷、`aria-hidden` 裝飾疊放，不必再寫豁免。

**既有問題的基準（page-audit）**：既有專案第一次量常是每頁 30–150 筆 FAIL（實測，多數是整站沒有焦點樣式），全擋會讓這次的改動被舊問題淹沒。做法：在 base 上量到的結果存成基準，之後只擋基準裡沒有的新 FAIL。

1. **放哪**：專案的 `docs/reference/page-audit-baseline/<頁名>-<WxH>.json`，**入版控**——跨 branch 有效，下一次、下一個人都讀得到。頁名與功能清單 base 同一套（`--page-name`），檔名同為 `<頁名>-<WxH>.json`。內容就是 `page-audit.js` 在 base 上的原始回傳，原樣存，不手改。專案把 `docs/reference/` 列進 `.gitignore` → 照實告訴 user 基準進不了版控，不自己改 `.gitignore`。
2. **何時建立**：與功能清單 base 同一刻（`execute-plan` 動第一個畫面檔之前，working tree 還是 base），本次會動到的每個既有頁 × 每個 viewport，**基準檔不存在才建**；**量法和 runner 相同**：Playwright MCP 先 `browser_resize` 到該 viewport 的寬高，設 `window.__PAGE_AUDIT__ = { maxPerCheck: 100000 }`（專案的豁免照帶；明細被截斷的基準比對時會被拒），再整檔注入 `page-audit.js`——比對要求基準與這次回傳的 viewport 寬高完全相同、不設容差，量法不同（例如不 resize、改用瀏覽器視窗大小）就對不上、拒比。錯過了照下面「改版前記 base」第 3 步用 git worktree 在 base commit 上量，**不准拿施工後的頁面建基準**——那會把這次造成的 FAIL 當成既有。全新頁面沒有基準，FAIL 全擋。新建的基準檔隨本 branch commit，`page_audit.baseline_created` 列出檔名、各幾筆既有 FAIL、`measured_at`（量的時候頁面所在的 commit：當下記就是 HEAD，用 git worktree 補記就是 base commit），PR body 照列。
3. **何時更新**：**只有人明確要求才更新**（user 指名要更新哪幾頁的基準），原話記進 `page_audit.baseline_update_request`。更新時重量、先列出會移除 / 新增哪些條目給 user 看，確認後才寫。agent 為了過關自己覆寫、刪條目、刪檔、在施工後重建，都是 §證據分級「禁止為過關而改」。**派工前核對**（每次派 runner 前）：跑 `git diff --name-status <base> -- docs/reference/page-audit-baseline/`（base commit 對 working tree：沒 commit、沒 add 的覆寫也看得到）與 `git ls-files --others --exclude-standard -- docs/reference/page-audit-baseline/`（未追蹤的新檔 git diff 看不到）。下列任一就是違規 → 停下、還原那幾個檔（新增的刪掉）、回報 user：① `M` / `D` 而 `baseline_update_request` 是空的；② `A` 或未追蹤的新檔不在 `baseline_created` 清單裡；③ 在清單裡，但 `git diff --name-only <base> <measured_at>` 列得出畫面檔（量的是已經改過畫面的版本，等於建立晚於第一個畫面檔改動）。
4. **比對**：runner 跑完 `audit` 用 `page-audit-baseline.mjs` 比（`frontend-e2e-runner` §頁面量測 第 6 步）。key ＝ 檢查項 id ＋ 選擇器（頁面與視口由檔名分開），**量到的數值不進 key**——對比從 3.1 變 2.4 仍是同一個舊問題；同一個 key 比次數，多出來的算新。只比 FAIL；基準裡是 WARN、這次變 FAIL 算新。
5. **修好的怎麼回報**：基準裡有、這次沒有的列「已修好 <n> 筆」，提示「可以請人更新基準」；這次沒跑該項或被豁免的列「沒比」，不算修好；該項這次有 `skipped` 的，修好那筆附註「可能只是沒量到」。
6. **已知限制**：選擇器變了（上層多包一層、前面插了同類兄弟讓 `nth-of-type` 變、清單筆數不同）→ 同一個舊問題會算成「新 FAIL ＋ 已修好一筆」，照擋；確認只是選擇器變了，由 user 決定要不要更新基準。基準記的是 `page-audit.js` 當時的判斷，腳本改版改了判準時舊基準可能對不上，同樣交 user 決定是否重建。

**改版前記 base（功能清單＋截圖）**：

1. **時機**：`execute-plan` 動第一個畫面檔之前（見該 skill §前端檔處理），此時 working tree 還是 base，起 preview 直接記。
2. **記什麼**：本次會動到的每一頁、矩陣裡的每個 viewport 各一份——`page-inventory.js` 的 JSON 存 `docs/work/<branch-name>/inventory/base/<頁名>-<WxH>.json`。**頁名**用 `node <plugin 根>/scripts/page-inventory-diff.mjs --page-name <完整網址>` 算，不要自己拼；**一定給 http(s):// 開頭的完整網址**（例 `http://localhost:5173/products/list.html`）——Windows Git Bash 會把 / 開頭的參數改寫成 `C:/Program Files/Git/…`，只給路徑會算出錯的名字，腳本因此拒收並 exit 2：結果只有 `a-z0-9` 與 `-`（可讀的路徑 slug ＋ 正規化後「路徑＋查詢字串」的 sha1 前 8 碼；不看網域與 `#` 之後，路徑結尾 `/` 視為 `/index`），放進檔名、當 report.md 的相對連結都不會壞，`/products/list.html` 與 `/products_list.html`、`?cat=a` 與 `?cat=b` 也不會撞名（例：`/products/list.html` → `products-list-html-ab060845`）；矩陣裡有 `inventory` 的列用 `page: <頁名>` 帶同一個名字，runner 靠它找 base；同條件截圖存同目錄 `<頁名>-<WxH>.png`（先跑 `page-audit.js` 或捲到底再回頂端、等 `document.fonts.ready`，再 `fullPage` 截）。
3. **錯過了怎麼補**：施工已經開始才想到 → 不要拿現在的頁面當 base。用 `git worktree add <暫存目錄> <base commit>` 取出 base 版，在那裡起 preview（靜態頁用 `node <plugin 根>/scripts/static-serve.mjs <站根> <port>`；要建置的專案照專案說明在 worktree 裡建置），記完 `git worktree remove`。
4. **沒有可開的頁面**（只改後台樣板且要登入或特定資料才出現、preview 起不來、純元件庫沒有宿主頁）→ 不記、不比，`inventory_diff.skipped_reason` 寫原因（例「`<檔>` 需登入後台才看得到，無 preview」），PR body 照實列「功能比對：未跑」。不擋 verify-done，但 T3 要寫進 `safety_facts` 說明靠什麼確認原有功能還在。

**派工前核對 base**：給了 `inventory_base_dir`，就逐列確認 `<inventory_base_dir>/<page>-<viewport>.json` 存在；缺的照上面第 3 步補記，補不了就把那列的 `inventory` 拿掉並寫 `skipped_reason`。不要讓 runner 到現場才發現沒有 base。

**改完後比對**：runner 在同一頁、同一 viewport 跑 `inventory`，用 `page-inventory-diff.mjs` 比。**少了就 FAIL**（屬「既有 flow regression」，§Result handling 特殊規則：必 FAIL、回 execute-plan），多了列為資訊；改名、層級變、數字變、變成看不到列 WARN，要寫進報告讓 user 確認是不是刻意的。

**前後截圖對照**（目視，不是像素 diff，報告要寫明「目視比對」）：

- **同條件**：同 viewport、同捲動位置（全頁截圖從頂端）、同互動狀態（選單收合、tab 同一頁、沒有 hover）、都等過字型與進場動畫；條件對不上的那張不比，重拍
- **先並排找差異、再看原尺寸**：並排看版面骨架有沒有變、有沒有區塊消失；可疑處再開原尺寸看細節
- **修正順序**：幾何（尺寸、位置、溢出）→ 缺漏的層（背景、邊框、圖示）→ 字體與換行 → 圖片裁切 → 間距與動態；前面沒對齊，後面調了也會跑掉
- **殘留差異要具體寫**（「卡片標題在 390 寬從一行變兩行」），**不准寫「像素級一致」「完全相同」**——這是目視，沒有量過像素
- 改版本來就要改的地方，對照時標「刻意」並附 spec 依據；沒有依據的差異當作問題回報

## §hand-off state（本 skill 寫入欄位）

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
    evidence:                     # §證據分級；四種宣稱分開寫，機器檢查在 verify_results
      measured: <n>               # 斷言實際跑過的 scenario 數
      screenshots: <n>            # 拍在最後一次畫面改動之後的張數
      visual_review: not_requested | passed | failed | skipped
      visual_reviewer: model | human | null   # passed / failed 必填
      visual_note: <找毛病結果一句；skipped 時寫原因>
    page_audit:                   # §頁面量測與功能比對；沒跑就 ran: false
      ran: <bool>
      fail: <n>                   # 各 scenario × viewport 加總（含既有）
      warn: <n>
      skipped: [<id：原因>]       # 沒量到的，照實進 PR body
      baseline: <docs/reference/page-audit-baseline/ | null>   # 既有問題的基準；null = 沒有基準，FAIL 全擋
      new_fail: <n>               # 基準裡沒有的 FAIL（擋）；沒有基準時等於 fail
      existing_fail: <n>          # 基準裡就有的 FAIL（不擋）
      fixed: <n>                  # 基準裡有、這次沒有；> 0 時提示可以請人更新基準
      baseline_created: [{file, existing_fail, measured_at}]   # 本 branch 新建的基準檔；measured_at = 量的時候頁面所在的 commit
      baseline_update_request: <user 要求更新基準的原話 | null>   # 沒有這句就不准改既有基準
    inventory_diff:
      ran: <bool>
      base: <docs/work/<branch-name>/inventory/base/ | null>
      fail: <n>
      warn: <n>
      skipped_reason: <沒有可開的頁面等原因 | null>
    fix_rounds: <n>               # 同一個 FAIL 的最大修正輪數，上限 2
    waivers: [{check, target, reason}]        # 超過 5 筆走 8b
  current_phase: verify-done-frontend-test-done
```

T3 UI 改動有 FAIL（page-audit 有基準時指新 FAIL；既有的不算）→ verify-done **必 fail**、不能短路；T2 FAIL 走 §Result handling。**下一 phase**：→ 回 `verify-done` → `request-review`

## §結尾 Trace 標籤

verify-done 子流程：
```
[Trace] Phase=verify-done | Tier=<T2/T3> | Track=<Dev/Bug> | Skill=frontend-test
```

user 直接呼叫：
```
[Trace] Phase=frontend-test | Tier=<…> | Track=— | Skill=frontend-test
```

## §Red Flags

| 想法 | 真相 |
|---|---|
| 「unit test 過了不必跑 browser」「Playwright MCP 沒在就跳過」 | unit ≠ user 體驗，達門檻必跑 e2e；MCP 沒在必告知 user，T3 UI 沒 e2e 不能 ship |
| 「截圖太麻煩」「screenshot 直接貼對話」「branch 名含 / 要轉成 `-`」 | 失敗截圖是診斷關鍵，T3 連 PASS 也落作 baseline；對話貼 path、檔落 docs/work/<branch-name>/test-reports/、`/` 不轉；含 user 資料先 mask |
| 「desktop 過就算過」「console error 可忽略」「跑一次過就算過」 | 至少 desktop + mobile（只有依據寫明不給手機用的頁才例外，見 §測試矩陣 Viewport 規格）；console error 是 regression 訊號、必修；flaky 至少 retry，連續 3 次仍 flaky 標 flaky_tests |
| 「斷言全過，畫面就沒問題」「截圖有存，就當看過了」 | 量測、截圖、目視是不同宣稱，分開寫；沒開圖 `visual_review` 只能是 `skipped` / `not_requested` |
| 「溢出藏起來就過了」「把失敗的 scenario 拿掉」「字縮小一點就放得下」 | 為過關而改等於造假；修真正的原因，或照實回報缺口 |
| 「再修一輪應該就好」「這幾項先豁免掉」 | 同一個 FAIL 最多修 2 輪；豁免要寫 12 字以上的不適用理由，超過 5 筆當 FAIL 交 user |
| 「看起來沒溢出，量測那個數字應該是誤差」 | 量測與目視衝突時信量測 |
| 「施工到一半才想到要比對，就拿現在的頁面當 base」 | 現在的頁面已經改過，比不出少了什麼；用 git worktree 取 base commit 重記 |
| 「舊 FAIL 太多，更新一下基準就過了」「這筆其實是既有的，補進基準」 | 基準只在 base 上第一次量時建，更新只能由人明確要求；自己動基準是為過關而改 |
| 「功能清單少一個連結，應該是沒人用的」 | 少了就 FAIL、回 execute-plan；刻意拿掉要 spec 有依據、user 看得到 |
| 「前後截圖看起來一樣，寫像素級一致」 | 那是目視不是像素 diff；寫具體的殘留差異，或寫「目視未見差異」 |
| 「dev server 沒起就 navigate」「INCONCLUSIVE 當 FAIL 處」「production URL 也能跑」 | 先確認 server 起，否則測的是 connection refused；環境 vs code 問題下游處置不同、必分流；只跑 local / preview / ephemeral |
| 「Playwright MCP session 只能主 context 跑、不能 spawn subagent」 | **錯**；session 跨對話共用、agent 內可呼叫 browser tool，**但**必加 lifecycle 管理 |
