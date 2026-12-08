# skill 維護者註記（從 skill 本文搬出）

> 這些是「改 skill 文本時要知道」的接線與量測紀錄，AI 執行流程用不到，2026-09-10 從 skill 本文搬出（Codex 外部 review 第 6 項）。原行號以當時的 main 05e8c6f 為準。

## skills/devwork/hosts.md 原 L3-4

> 八個節標題與每節第一欄是契約鍵（plugin-contract.mjs P14 / P16），改名要同步。
> 工具名在 skill 內文的三種待遇（P14 守）：**列在本表第一欄的**可直接當抽象動詞寫（`AskUserQuestion`、`Agent`…）；**只有一個 host 有的**（`NotebookEdit`、`SendMessage`）要同行寫出另一個 host 的對應（例「Claude Code 用 `SendMessage`；Codex 靠 `wait_agent` 收」）；**都不是的**新工具名先加進本表對應節再用。

## skills/design-language/SKILL.md §畫面檔判斷（原 §前端副檔名，2026-12-04 改三層，2026-12-07 規則搬進腳本）

**唯一真相**是 `scripts/screen-file-detect.mjs`：第 1 層內建副檔名（`LAYER1`）、第 2 層 design-map 的 `## 本專案畫面檔類型` 段（`MAP_HEAD`）、第 3 層依類型分流（`TPL_INNER` `NAMED` `DOC` `CODE` 四張清單、`CLASS_TAG` pattern、`CODE_MIN` / `OTHER_MIN` 兩個門檻）。design-language §畫面檔判斷 只寫怎麼跑、怎麼讀輸出、為什麼這樣判；其他檔案引用畫面檔判斷一律**指向該節**。判定前的 vendor / 建置產物排除用常數 `VENDOR_DIRS`（再加 .gitignore 命中）；一批一起判時 `judgeBatch` 另補「1–2 行的程式碼檔與同批畫面檔互相引用」。同一支腳本的 `--check-map` 做 §失效檢查 第 1、2、4、5 條，失效時離開碼 1。

**例外（重列）**：
- rules.md §設計語言對齊 重列第 1 層清單並指名腳本。
- design-language §首次偵測 第 2 步重列 `VENDOR_DIRS`（首次偵測找 token 檔時要用），契約 P11 守逐值相等。
- 4 處觸發用引用（dev-workflow §跨流程 skill 載入 frontend-test 列、verify-done §UI / browser e2e、frontend-test §載入時機、流程圖 DesignQ label）寫「內建清單 ∪ 地圖類型 ∪ 嗅探」；前三處要含 `§畫面檔判斷` 字樣。
- brainstorm §Phase 0b′ **不再重列**清單與 pattern，只寫跑腳本的指令。

**契約 P11 守**：腳本 fixture（`tests/fixtures/screen-file-detect/`）全過；`LAYER1` 與 rules.md、四處觸發用引用逐值相等（文件端只在「內建」到第一個「∪」之間、或流程圖 label 換行之後抓副檔名，用通用 `\.[a-z0-9]+`，腳本多一個副檔名文件沒跟上也抓得到）；`DOC` / `CODE` 等於 request-review §副檔名分流 的純文件列與程式碼列各去掉第 1 層；brainstorm 0b′、design-language、rules.md、verify-done、execute-plan §前端檔處理 指名腳本且腳本存在；brainstorm 0b′ 與 §畫面檔判斷 沒有重抄 pattern 與清單；`MAP_HEAD` 出現在判斷節、地圖格式範本、失效檢查。改規則 = 改腳本＋補 `cases.json`；第 1 層改了還要同步 rules.md 與四處觸發用引用。

`.sass` 不進第 1 層：由第 2 層學到，或由第 3 層的樣式 / 樣板語言清單（冷啟動備援）判到。第 3 層「其他類型」原本「判不出來就算畫面檔」，2026-12-04 驗證前提不成立（16 個 repo 實測誤判多於命中）後改成看內容。程式碼門檻 2026-12-07 由 5 改 3：另一個判法「看程式有沒有把 HTML 寫進頁面」實測漏判更多、誤判也更多，沒有採用。另 `scripts/text-only-diff.mjs` 的 diff 檔名改成允許清單（只有 HTML 與 `.md` / `.txt`），由 P10a 守。

## skills/request-review/SKILL.md 原 L39 前半

**medium 做什麼**：多個 finder 各找 candidate、去重後逐條 verifier 驗證，輸出 JSON 陣列 `{file, line, summary, failure_scenario}`，沒東西就 `[]`。一次約 7 分鐘、fork 十萬 token 級（2026-09-04 實測；finder / verifier 另計）——這是判「要不要跑 medium」的依據。
