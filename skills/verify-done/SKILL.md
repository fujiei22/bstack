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
2.7 **跑 §寫死值掃描**（全 tier；本 branch 沒有畫面檔改動時腳本第一行印「寫死值掃描：沒有畫面檔（…），0 筆命中」、exit 0，照樣記 `ran: true, hits: 0`）。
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

改動含 UI / 畫面檔（內建 .tsx / .jsx / .vue / .svelte / .html / .css / .scss ∪ 專案地圖類型 ∪ 第 3 層命中，判定照 `design-language` §畫面檔判斷；`.blade.php`、`.pug` 這類樣板也算）時觸發，強度看**命中方式**（design-language §畫面檔判斷 末段）：

- **看名稱判到的**（第 1、2 層、第 3 層的樣板複合類型與樣式 / 樣板語言）→ **載入 `frontend-test` skill** 委派執行，照下表
- **只有數行判到的**（程式碼或其他類型在拼 HTML，例後台 controller 組表單 HTML）→ 設計對齊與 §漏網複查 照做；e2e 要**指得出用到它的頁面**（路由、引用它的樣板）才照下表跑，指不出來就在驗證報告記一行「`<檔>` 數行判為畫面檔、找不到對應頁面，未跑 e2e」，不擋 verify-done

> 為什麼分開：設計對齊讀程式碼就能做；e2e 要開得起頁面，後台 helper 拼的 HTML 常要登入、要特定資料才出現，硬載 frontend-test 只會卡在找不到頁。

　**例外**：落在 skill 定義目錄底下的前端檔（`skills/*/assets/`、`skills/*/references/` 等）**不觸發** —— 那些是**工具範本、非可執行頁面**（例如只靠 `Object.assign(window,…)` 導出、沒有 HTML 宿主的元件片段），e2e 無從跑起。判準與 `design-language` §使用契約 第 1 步一致。

| Tier | 行為 |
|---|---|
| T1 | 預設不跑；user 明說再跑 |
| T2 | 可選；AI 視改動量自判（牽動 user flow 建議跑） |
| T3 | **必跑**（fail 不能放行 verify-done）；**文字節點豁免**見下 |

**文字節點豁免（T3 也適用）**：改動的 HTML 只動**文字節點**或 **`data-*` 屬性值**（屬性集合、標籤結構與順序、inline `<script>` / `<style>` 內容都不變），且 diff 裡除了 HTML 只有 `.md` / `.txt`——就不派 `frontend-e2e-runner` 重跑整套（整套驗的是互動，這種改動沒有互動可驗），改主 agent 做 smoke。這比 rules.md §設計語言對齊 的文字節點豁免**寬**（那條連 `data-*` 值都不放行），兩者各管各的。**用判定器判，不用感覺判**——在被施工的專案根目錄跑：

```bash
node <plugin 根>/scripts/text-only-diff.mjs <base>...HEAD [--ignore <路徑前綴>]
```

plugin 根 = 本 skill 的 Base directory 往上兩層。它把整份 HTML 剝成骨架（文字節點剝掉、`data-*` 值歸零、script / style 原樣）後**依序**比對，任何不確定都回 NOT-TEXT-ONLY（fail-closed）：diff 裡有 HTML 與 `.md` / `.txt` 以外的檔（`.blade.php`、`.pug`、`.css`、`.js`、圖片都算）、沒有 HTML 改動、working tree 還有未 commit 的非文件改動、新增 / 刪除的 HTML 檔。`--ignore` 只給「產出器重產且另有契約守著」的檔（例本 repo `--ignore docs/js/references-data.js`，由 `build-references.ps1 -Check` 守），不是萬用白名單。exit 0 才豁免；NOT 或腳本出錯都照原規則派 runner。判定邏輯由契約 P10a 對 9 個 fixture 執行守著。

**smoke 四步（主 agent 自己跑 Playwright MCP，不派 agent）**：
1. `node <plugin 根>/scripts/static-serve.mjs <站根> 8765`（背景跑；Playwright MCP 擋 `file://`；有 MIME 表，`type="module"` 才不會被 strict-MIME 擋）→ `browser_navigate` 改到的頁
2. `browser_console_messages` 只看 error 級：必須零筆；有就是 FAIL，不豁免、退回派 runner
3. 改動處存在：改文字 → `browser_find` / snapshot 找得到新文字；改 `data-*` → 看**渲染結果**不是原始碼（它可能驅動 JS，也可能被 CSS `[data-…]` 選擇器吃到；例 `data-upto` 改了就看該段落的節點鏈長度）
4. 結束 server（kill 背景 task），免得下次撞 EADDRINUSE 或撞到舊 server

結果寫 `state.verify_results.e2e = smoke`（不是 `pass`），`state.frontend_test.ran = false`、`report_path` 寫 snapshot 或截圖路徑；finish-branch 的 PR 模板會把這個值印進 verify 那行，reviewer 看得出這輪沒跑整套。

frontend-test 跑完（沒豁免時）寫回 `state.verify_results.e2e` + `state.frontend_test.*`、本 skill 整合進綜合驗證結果。**改版後原有功能還在不在**看 `state.frontend_test.inventory_diff`（有 base 時由 runner 比對，少了就 FAIL；沒有可開的頁面時是 `skipped_reason`），**版面與可讀性底線**看 `state.frontend_test.page_audit`（有基準時擋的是 `new_fail`，`existing_fail` 照列不擋）——兩者都是 `frontend-test` §頁面量測與功能比對 的產出，本 skill 不另外跑。**`e2e: pass` 只代表斷言過了**：畫面有沒有人看過看 `state.frontend_test.evidence.visual_review`（`frontend-test` §證據分級），回報時兩者分開寫，不得把 `pass` 講成「畫面確認沒問題」。

詳見 `frontend-test` skill §測試矩陣 / §測試流程 / §測試報告。
## §漏網複查

**要防的事**：Phase 0b′ 判 `design.involved=false`（或 `scope` 判錯），但這一輪**實際改動檔**含畫面檔——判定漏了，而且沒有任何 gate 會發現。**全 tier 都跑**：這種漏網最常發生在「T1，兩個檔，順手改一下」，只在 T3 跑等於對最需要的情境無效。

**觸發條件**：

1. 取本 branch 的改動清單。`<base>` = `state.commits` 第一個 commit 的 parent；**`state.commits` 不存在**（verify-done 被單獨呼叫、或上游是 tdd-cycle）→ fallback `$(git merge-base origin/main HEAD)`；兩者都取不到 → **不觸發**，在結果標 `design_rejudge` 未執行與原因。清單用 `git diff --name-only --diff-filter=d <base> HEAD` 取——小寫 `d` 排除刪除的檔：判定腳本把不存在的檔當新檔、看同目錄同類型，刪掉的畫面檔會被判成 `SCREEN`；腳本本身不能把「不存在」當刪除，因為 brainstorm 判的正是還沒建立的計畫檔。
2. **畫面檔與排除判準一律依 `design-language`**（§畫面檔判斷 三層，用同一支 `scripts/screen-file-detect.mjs` 判 ＋ §使用契約 第 1 步的 skill 定義目錄排除 ＋ §首次偵測 的 `node_modules` / `dist` / `build` / `vendor` / gitignore 命中 / `design-demos` 排除）。**不在本檔重列清單，也不得用裸 `skills/` 比對。**
3. **已被 `design_rejudge` 處理過的檔不重複觸發**——`execute-plan` 中途轉進處理過的，不必在這裡再來一次。
4. 剩下的清單非空，且 `state.design.involved` 為 `false`、或該檔不在 `state.design.scope` 對應的範圍內（`scope` 對不上）→ 觸發。

**動作**：

1. 載入 `design-language` 補判，取回 `design.*` 六欄，append 進 `state.design_rejudge`（`stage: verify-done`）。
2. **跑 `design-language §對齊檢查清單` 六項對齊檢查**，結果記進 verify 結果。
3. **補判結果是大改 → 標為 blocker**，走 §verify 失敗處置 的 design 專屬三選項。

§漏網複查 補判出來的檔，第 2 步的對齊檢查同樣先跑 §寫死值掃描。

**界線（硬規則）**：**不在 verify-done 補做三方向。** 這時 code 已經寫完，叫三方向重來等於推翻已經寫好的實作——成本與收益不成比例。verify-done 的職責是**把漏網這件事變成看得見的**，不是把它就地補完。
## §寫死值掃描

**要防的事**：施工時每個 task 都跑過對齊檢查，但寫死的色值、字型會從沒走對齊檢查的地方溜進來（漏網的畫面檔、收尾時順手改的一行）。這裡對**整個 branch** 再掃一次。

```bash
node <plugin 根>/scripts/hardcoded-values.mjs <base>   # <base> 取法同 §漏網複查 第 1 步；含未 commit 的改動與未追蹤檔
```

- 只看畫面檔（`design-language` §畫面檔判斷）的**新增行**，既有的寫死值不算這次的帳——改到的舊行裡原本就有的值也不算（同一段的舊行也有就抵掉，筆數在 JSON 的 `carried_over`，輸出「注意」一行）；token 檔只認地圖「token 來源」欄與 `--tokens` 列的路徑，不看檔名；離開碼 0 = 沒有命中、1 = 有要處理的命中、2 = 沒跑成（不是 git repo、參數錯）或**沒掃完整**（沒有命中、但有畫面檔讀不到；第一行印「寫死值掃描：有 N 個畫面檔讀不到、沒掃」，例：子模組、型別改變）、3 = 有命中但全部是**沒有 token 來源、只記錄**（見下）。優先序 1 > 3 > 2 > 0：有命中時就算同時有畫面檔讀不到也照命中的離開碼（第一行另帶「另有 N 個畫面檔讀不到、沒掃」）；只有讀不到、沒有可掃的畫面檔時第一行寫「其餘沒有可掃的畫面檔」。
- **沒有 token 來源 → 只記錄、不擋**：三條同時成立——沒給 `--tokens`；設計地圖不存在，或地圖的區塊表解析得到區塊、而且每區的「token 來源」欄都沒有像路徑的值（「—」「無」「N/A」、`:root` 這類選擇器都算空；列了路徑但讀不到不算，那是地圖過期；地圖在、區塊表卻認不出來或沒有任何區塊也不算，照常擋並在「注意」提示）；命中所在的檔自己也沒定義色值 / 字型變數（`--diff` 模式只有 hunk，改過的既有檔判不了這條，一律照常擋）。這時沒有 token 可換，擋了也改不成 token。腳本第一行標「沒有 token 來源、只記錄，不擋」、JSON 的 `no_token_source: true`、每筆 `record_only: true`，有掃到畫面檔時印一次「可以建立 token 檔」的提醒（每次執行一次；沒掃到畫面檔不印，`token_reminder` 也是 null）。處理：每筆**不用改、不用寫理由、不走 §verify 失敗處置**，但照樣記下（`hits` 是總數、`record_only` 是其中只記錄的筆數；**不得**記成 `hits: 0`），提醒抄一次進驗證報告。提醒整個 branch 只轉告 user 一次：施工紀錄已有「已轉告：可以建立 token 檔」就不再轉告，沒有（漏網的畫面檔、T1）才在這裡轉告並補寫這行。只記錄的色值命中另帶 `base_seen`（在 `<base>` 版本的畫面檔裡出現幾次），可讀輸出標「・沿用 N 次」或「・新色碼」：標新色碼的是站上原本沒有的顏色，施工紀錄要有一句來由（設計稿 / user 指定），沒有就問 user——跟有 token 時「沒有接近的 token」同一條。專案沒有 token、但某頁自己在 `:root` 定義了色盤時，那頁的命中不標只記錄、照下一條處理（同一輪混在一起時腳本 exit 1，只記錄的逐筆標「・只記錄」）。有 token 來源的專案完全不受影響。
- **命中不一定錯，附理由才能留**（只記錄的除外）：每筆不是改成 token，就是在施工紀錄（T2 spec `## 施工紀錄`、T3 plan 該 task）寫一句理由——第三方元件要求、該區刻意且一致的慣例、token 缺口已列進配方 Known Gaps。沒改也沒理由的命中 → 走 §verify 失敗處置，不進 review。
- **已知限制**（記下、不改程式）：測試目錄（路徑有 `__tests__/`、`tests/`、`e2e/` 這一段）底下的畫面檔不掃——畫面檔判斷刻意在第 1 層之前排除，那裡的 `.vue` / `.html` 是比對樣本，測試頁裡的寫死值這支看不到；`migrations/` 不靠路徑排除，migration 檔裡有 3 行以上帶 class / style 的 HTML 樣板字串會被當成畫面檔掃到，不想掃就加 `--ignore database/migrations/` 這類前綴；改到的舊行只在同一段（hunk）裡比，把一行搬到別處會算新命中；沿用 / 新色碼只和 `<base>` 版本比，同一個 branch 前面的 task 才加的色值後面再用仍標新色碼。
- 判讀細則（同值的 token 用途對不上、色階不同要先問、不為湊數字新增 token）見 `design-language` §對齊檢查清單 開頭那段，本檔不重寫。
- 離開碼 1 或 3 而第一行另有「N 個畫面檔讀不到、沒掃」→ 命中照上面的流程處理，讀不到的檔名記進 `unreadable_screen`（finish-branch 抄進 PR body），不能因為已經有命中就略過。
- 離開碼 3 → 記 `ran: true, no_token_source: true`、`hits` 與 `record_only` 照實記，不擋（理由見上，不是「掃完乾淨」）。
- 離開碼 2 → 記 `ran: false` 與原因，讀不到的畫面檔記進 `unreadable_screen`（**不得**記成 `ran: true, hits: 0`），不擋（掃描是輔助，不是唯一防線；對齊檢查已逐項看過）。

結果寫 `state.verify_results.hardcoded_values`，finish-branch 抄進 PR body。

## §hand-off state
```yaml
state:
  verify_results:
    test: pass | fail
    lint: pass | fail | warn
    build: pass | fail
    type_check: pass | fail
    e2e: pass | fail | skipped | smoke   # smoke = 文字節點豁免、主 agent 三步 smoke 代替整套
    hardcoded_values: {ran: <bool>, hits: <n>, kept: [{at: <file:line>, value: <值>, reason: <一句>}], reason_if_not_ran: <一句 | null>, unreadable_screen: [<file>], no_token_source: <bool>, record_only: <n>}   # §寫死值掃描；unreadable_screen 是讀不到、沒掃的畫面檔（exit 1、2、3 都可能有，沒有寫 []）；hits 是命中總數，kept 是附理由留下的；no_token_source / record_only 照腳本 JSON 同名欄位抄（沒有 token 來源、只記錄的筆數，不擋也不用理由）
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
    evidence: {measured, screenshots, visual_review, visual_reviewer, visual_note}   # 照抄 frontend-test §hand-off state；沒跑 frontend-test 時 visual_review: not_requested
    waivers: [...]              # 同上；finish-branch 抄進 PR body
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
| 「e2e 慢、跳過」 | T3 UI 改動 e2e 是 must（載 frontend-test）；T1 預設不跑、T2 可選 |
| 「只改了幾個字，感覺不用跑」 | 用 `text-only-diff.mjs` 判，TEXT-ONLY 才走 smoke；「感覺」不是豁免依據 |
| 「文字節點豁免也懶得 smoke」 | 豁免的是整套 runner，不是驗證；smoke 三步必做、`e2e=smoke` 必寫 |
| 「測試全綠就代表安全」「grep 過沒人用」 | 測試只證明測到的地方；grep 只算 L2，T3 要有一條 L4（§安全依據） |
| 「環境問題不算 verify fail」 | 仍要 escalate，user 環境壞 user 才能修 |
| 「e2e pass 了，就說畫面確認沒問題」 | pass 是斷言過了；目視看 `visual_review`，沒開圖就照寫 skipped / not_requested |
| 「改一下測試 / 斷言就綠了」 | 為過關而改檢查等於造假（`frontend-test` §證據分級）；修原因或照實回報 |
