# verify-done：UI / browser e2e 細則

> **誰讀**：verify-done §UI / browser e2e 判定這輪改動含畫面檔時。沒有畫面檔改動不用讀。
> `<plugin 根>` = verify-done skill 的 Base directory 往上兩層。

## 1. 強度看命中方式

畫面檔判定照 `design-language` §畫面檔判斷（`.blade.php`、`.pug` 這類樣板也算），強度看該節末段的**命中方式**：

- **看名稱判到的**（第 1 層、第 2 層的樣板複合類型與樣式 / 樣板語言）→ **載入 `frontend-test` skill** 委派執行，照下表
- **只有數行判到的**（程式碼或其他類型在拼 HTML，例後台 controller 組表單 HTML）→ 設計對齊與 verify-done §漏網複查 照做；e2e 要**指得出用到它的頁面**（路由、引用它的樣板）才照下表跑，指不出來就在驗證報告記一行「`<檔>` 數行判為畫面檔、找不到對應頁面，未跑 e2e」，不擋 verify-done（設計對齊讀程式碼就能做；e2e 要開得起頁面，這類 HTML 常要登入、要特定資料才出現）

| Tier | 行為 |
|---|---|
| T1 | 預設不跑；user 明說再跑 |
| T2 | 可選；AI 視改動量自判（牽動 user flow 建議跑） |
| T3 | **必跑**（fail 不能放行 verify-done）；文字節點豁免見 §2 |

## 2. 文字節點豁免（T3 也適用）

改動的 HTML 只動**文字節點**或 **`data-*` 屬性值**（屬性集合、標籤結構與順序、inline `<script>` / `<style>` 內容都不變），且 diff 裡除了 HTML 只有 `.md` / `.txt`——就不派 `frontend-e2e-runner` 重跑整套（整套驗的是互動，這種改動沒有互動可驗），改主 agent 做 smoke。這比 rules.md §設計語言對齊 的文字節點豁免**寬**（那條連 `data-*` 值都不放行），兩者各管各的。**用判定器判，不用感覺判**——在被施工的專案根目錄跑：

```bash
node <plugin 根>/scripts/text-only-diff.mjs <base>...HEAD [--ignore <路徑前綴>]
```

- 判定器把整份 HTML 剝成骨架後**依序**比對，任何不確定都回 NOT-TEXT-ONLY（fail-closed）：diff 裡有 HTML 與 `.md` / `.txt` 以外的檔（`.blade.php`、`.pug`、`.css`、`.js`、圖片都算）、沒有 HTML 改動、working tree 還有未 commit 的非文件改動、新增 / 刪除的 HTML 檔。
- `--ignore` 只給「產出器重產且另有契約守著」的檔（例本 repo `--ignore docs/js/references-data.js`，由 `build-references.ps1 -Check` 守），不是萬用白名單。
- exit 0 才豁免；NOT 或腳本出錯都照原規則派 runner。

**smoke 四步（主 agent 自己跑 Playwright MCP，不派 agent）**：
1. `node <plugin 根>/scripts/static-serve.mjs <站根> 8765`（背景跑；Playwright MCP 擋 `file://`；有 MIME 表，`type="module"` 才不會被 strict-MIME 擋）→ `browser_navigate` 改到的頁
2. `browser_console_messages` 只看 error 級：必須零筆；有就是 FAIL，不豁免、退回派 runner
3. 改動處存在：改文字 → `browser_find` / snapshot 找得到新文字；改 `data-*` → 看**渲染結果**不是原始碼（它可能驅動 JS，也可能被 CSS `[data-…]` 選擇器吃到；例 `data-upto` 改了就看該段落的節點鏈長度）
4. 結束 server（kill 背景 task），免得下次撞 EADDRINUSE 或撞到舊 server

結果寫 `state.verify_results.e2e = smoke`（不是 `pass`），`state.frontend_test.ran = false`、`report_path` 寫 snapshot 或截圖路徑；finish-branch 的 PR 模板會把這個值印進 verify 那行，reviewer 看得出這輪沒跑整套。

## 3. frontend-test 結果整合

frontend-test 跑完（沒豁免時）寫回 `state.verify_results.e2e` + `state.frontend_test.*`，verify-done 整合進綜合驗證結果：

- **改版後原有功能還在不在**：看 `state.frontend_test.inventory_diff`（有 base 時由 runner 比對，少了就 FAIL；沒有可開的頁面時是 `skipped_reason`）
- **版面與可讀性底線**：看 `state.frontend_test.page_audit`（有基準時擋的是 `new_fail`，`existing_fail` 照列不擋）
- 兩者都是 `frontend-test` §頁面量測與功能比對 的產出，verify-done 不另外跑
- **`e2e: pass` 只代表斷言過了**：畫面有沒有人看過看 `state.frontend_test.evidence.viewed`（`frontend-test` §證據分級），回報時兩者分開寫，不得把 `pass` 講成「畫面確認沒問題」

詳見 `frontend-test` skill §測試矩陣 / §測試流程 / §測試報告。

## 4. Red Flags

| 想法 | 真相 |
|---|---|
| 「e2e 慢、跳過」 | T3 UI 改動 e2e 是 must（載 frontend-test）；T1 預設不跑、T2 可選 |
| 「只改了幾個字，感覺不用跑」 | 用 `text-only-diff.mjs` 判，TEXT-ONLY 才走 smoke；「感覺」不是豁免依據 |
| 「文字節點豁免也懶得 smoke」 | 豁免的是整套 runner，不是驗證；smoke 四步必做、`e2e=smoke` 必寫 |
| 「e2e pass 了，就說畫面確認沒問題」 | pass 是斷言過了；目視看 `evidence.viewed`，沒開圖就照寫「未目視」與原因 |
