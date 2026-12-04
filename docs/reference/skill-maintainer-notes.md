# skill 維護者註記（從 skill 本文搬出）

> 這些是「改 skill 文本時要知道」的接線與量測紀錄，AI 執行流程用不到，2026-09-10 從 skill 本文搬出（Codex 外部 review 第 6 項）。原行號以當時的 main 05e8c6f 為準。

## skills/devwork/hosts.md 原 L3-4

> 八個節標題與每節第一欄是契約鍵（plugin-contract.mjs P14 / P16），改名要同步。
> 工具名在 skill 內文的三種待遇（P14 守）：**列在本表第一欄的**可直接當抽象動詞寫（`AskUserQuestion`、`Agent`…）；**只有一個 host 有的**（`NotebookEdit`、`SendMessage`）要同行寫出另一個 host 的對應（例「Claude Code 用 `SendMessage`；Codex 靠 `wait_agent` 收」）；**都不是的**新工具名先加進本表對應節再用。

## skills/design-language/SKILL.md §畫面檔判斷（原 §前端副檔名，2026-12-04 改三層）

**唯一真相**是 design-language §畫面檔判斷：第 1 層內建副檔名、第 2 層 design-map 的 `## 本專案畫面檔類型` 段、第 3 層內容嗅探。其他檔案引用畫面檔判斷一律**指向本節**。

**例外（重列，因為不載入本 skill 也要判得出來）**：
- `brainstorm` §Phase 0b′ 重列第 1 層清單、第 2 層段標題、第 3 層的樣板內層段名稱、樣式 / 樣板語言清單、文件 / 資料與程式碼兩張副檔名清單、數行 pattern 與兩個門檻（程式碼 5 行、其他類型 1 行）。
- rules.md §設計語言對齊 重列第 1 層清單並指回本節。
- 4 處觸發用引用（dev-workflow §跨流程 skill 載入 frontend-test 列、verify-done §UI / browser e2e、frontend-test §載入時機、流程圖 DesignQ label）寫「內建清單 ∪ 地圖類型 ∪ 嗅探」；前三處要含 `§畫面檔判斷` 字樣。

**契約 P11 守**：第 1 層清單在上述七處逐值相等；brainstorm 與本節的內層段名稱、樣式 / 樣板語言清單、兩張副檔名清單、pattern、兩個門檻逐字相同；樣式 / 樣板語言清單不與其他清單重疊；兩張副檔名清單等於 request-review §副檔名分流 的純文件列與程式碼列各去掉第 1 層；pattern 對正反樣本判對、檔名類型樣本（含 `user.profile.blade.php`）分類判對；段標題在 brainstorm、本節、地圖格式範本、失效檢查四處一致；三處觸發用引用指回本節。改本節任何一項，都要同步 brainstorm §Phase 0b′ 與上列各處。

`.sass` 不進第 1 層：由第 2 層學到，或由第 3 層的樣式 / 樣板語言清單判到。第 3 層「其他類型」原本「判不出來就算畫面檔」，2026-12-04 驗證前提不成立（16 個 repo 實測誤判多於命中）後改成看內容。另 `scripts/text-only-diff.mjs` 的 diff 檔名改成允許清單（只有 HTML 與 `.md` / `.txt`），由 P10a 守。舊的「`.sass` 只出現在 frontend-test 描述」分歧因此不再需要收斂。

## skills/request-review/SKILL.md 原 L39 前半

**medium 做什麼**：多個 finder 各找 candidate、去重後逐條 verifier 驗證，輸出 JSON 陣列 `{file, line, summary, failure_scenario}`，沒東西就 `[]`。一次約 7 分鐘、fork 十萬 token 級（2026-09-04 實測；finder / verifier 另計）——這是判「要不要跑 medium」的依據。
