# 改版前記 base 與 page-audit 既有問題基準

> 來源：繁中改寫，非逐字翻譯；腳本為自行撰寫——tt-a1i/archify @3dccf81（browser-check、REVIEWING.md）、Nutlope/hallmark @04977e1（sloplint-render、references/redesign.md）。授權見 repo 根目錄 `THIRD_PARTY_NOTICES.md`。
>
> **誰讀**：`execute-plan` 動第一個畫面檔之前記 base 與基準（該 skill §前端檔處理）；frontend-test 派工前給了 `inventory_base_dir` 或 `audit_baseline_dir`（下面兩段「派工前核對」）；user 要求更新基準；runner 回報「已修好」或基準比對失敗時。`<plugin 根>` = frontend-test 的 Base directory 往上兩層。

**既有問題的基準（page-audit）**：既有專案第一次量常是每頁 30–150 筆 FAIL（實測，多數是整站沒有焦點樣式），全擋會讓這次的改動被舊問題淹沒。做法：在 base 上量到的結果存成基準，之後只擋基準裡沒有的新 FAIL。

1. **放哪**：專案的 `docs/reference/page-audit-baseline/<頁名>-<WxH>.json`，**入版控**——跨 branch 有效，下一次、下一個人都讀得到。頁名與功能清單 base 同一套（`--page-name`），檔名同為 `<頁名>-<WxH>.json`。內容就是 `page-audit.js` 在 base 上的原始回傳，原樣存，不手改。專案把 `docs/reference/` 列進 `.gitignore` → 照實告訴 user 基準進不了版控，不自己改 `.gitignore`。
2. **何時建立**：與功能清單 base 同一刻（`execute-plan` 動第一個畫面檔之前，working tree 還是 base），本次會動到的每個既有頁 × 每個 viewport，**基準檔不存在才建**；**量法和 runner 相同**：Playwright MCP 先 `browser_resize` 到該 viewport 的寬高，設 `window.__PAGE_AUDIT__ = { maxPerCheck: 100000 }`（專案的豁免照帶；明細被截斷的基準比對時會被拒），再整檔注入 `page-audit.js`——比對要求基準與這次回傳的 viewport 寬高完全相同、不設容差，量法不同（例如不 resize、改用瀏覽器視窗大小）就對不上、拒比。錯過了照下面「改版前記 base」第 3 步處理，**不准拿施工後的頁面建基準**——那會把這次造成的 FAIL 當成既有。全新頁面沒有基準，FAIL 全擋。新建的基準檔隨本 branch commit，`page_audit.baseline_created` 列出檔名、各幾筆既有 FAIL、`measured_at`（量的時候的 HEAD），PR body 照列。
3. **何時更新**：**只有人明確要求才更新**（user 指名要更新哪幾頁的基準），原話記進 `page_audit.baseline_update_request`。更新時重量、先列出會移除 / 新增哪些條目給 user 看，確認後才寫。agent 為了過關自己覆寫、刪條目、刪檔、在施工後重建，都是 frontend-test §證據分級「禁止為過關而改」。**派工前核對**（每次派 runner 前）：跑 `git diff --name-status <base> -- docs/reference/page-audit-baseline/`（base commit 對 working tree：沒 commit、沒 add 的覆寫也看得到）與 `git ls-files --others --exclude-standard -- docs/reference/page-audit-baseline/`（未追蹤的新檔 git diff 看不到）。下列任一就是違規 → 停下、還原那幾個檔（新增的刪掉）、回報 user：① `M` / `D` 而 `baseline_update_request` 是空的；② `A` 或未追蹤的新檔不在 `baseline_created` 清單裡；③ 在清單裡，但 `git diff --name-only <base> <measured_at>` 列得出畫面檔（量的是已經改過畫面的版本，等於建立晚於第一個畫面檔改動）。
4. **比對**：runner 跑完 `audit` 用 `page-audit-baseline.mjs` 比（`frontend-e2e-runner` §頁面量測 第 4 步）；比對規則（key、只比 FAIL、WARN 變 FAIL 算新）見該腳本檔頭。
5. **修好的怎麼回報**：基準裡有、這次沒有的列「已修好 <n> 筆」，提示「可以請人更新基準」；這次沒跑該項或被豁免的列「沒比」，不算修好；該項這次有 `skipped` 的，修好那筆附註「可能只是沒量到」。
6. **已知限制**：選擇器仍會變的情況（上層多包一層、沒有 class 可分的同層兄弟前面多一個、清單筆數不同）→ 同一個舊問題會算成「新 FAIL ＋ 已修好一筆」，照擋；確認只是選擇器變了，由 user 決定要不要更新基準（成因見 `page-audit-baseline.mjs` 檔頭的已知限制）。基準記的是 `page-audit.js` 當時的判斷，腳本改版改了判準時舊基準可能對不上，同樣交 user 決定是否重建。

**改版前記 base（功能清單＋截圖）**：

1. **時機**：`execute-plan` 動第一個畫面檔之前（見該 skill §前端檔處理），此時 working tree 還是 base，起 preview 直接記。
2. **記什麼**：本次會動到的每一頁、矩陣裡的每個 viewport 各一份——`page-inventory.js` 的 JSON 存 `docs/work/<branch-name>/inventory/base/<頁名>-<WxH>.json`。**頁名**用 `node <plugin 根>/scripts/page-inventory-diff.mjs --page-name <完整網址>` 算，不要自己拼；**一定給 http(s):// 開頭的完整網址**（例 `http://localhost:5173/products/list.html`）——Windows Git Bash 會把 / 開頭的參數改寫成 `C:/Program Files/Git/…`，只給路徑會算出錯的名字，腳本因此拒收並 exit 2（頁名規則見該腳本）；矩陣裡有 `inventory` 的列用 `page: <頁名>` 帶同一個名字，runner 靠它找 base；同條件截圖存同目錄 `<頁名>-<WxH>.png`（先跑 `page-audit.js` 或捲到底再回頂端、等 `document.fonts.ready`，再 `fullPage` 截）。
3. **錯過時機**（施工已經開始才想到）→ **不補量**，也不准拿現在的頁面當 base 或基準。這幾頁這次功能清單不比，`inventory_diff.skipped_reason` 寫「錯過改動前量測」；page-audit 這幾頁沒有基準，FAIL 全列、照沒有基準的規則走 §Result handling，由 user 判斷哪些是原本就有的。PR body 照實寫。
   > 為什麼不補：補量要另外開一份改動前的版本，靜態頁可以，但要後端與資料庫的專案很難同時跑新舊兩份；規則寫成「動畫面前先量」，用的是正在跑的同一個伺服器，任何專案都能做。user 明確要求補量時，才照 user 指定的方式開舊版本量。
4. **沒有可開的頁面**（只改後台樣板且要登入或特定資料才出現、preview 起不來、純元件庫沒有宿主頁）→ 不記、不比，`inventory_diff.skipped_reason` 寫原因（例「`<檔>` 需登入後台才看得到，無 preview」），PR body 照實列「功能比對：未跑」。不擋 verify-done，但 T3 要寫進 `safety_facts` 說明靠什麼確認原有功能還在。

**派工前核對 base**：給了 `inventory_base_dir`，就逐列確認 `<inventory_base_dir>/<page>-<viewport>.json` 存在；缺的照「改版前記 base」第 3 步處理：把那列的 `inventory` 拿掉並寫 `skipped_reason`。不要讓 runner 到現場才發現沒有 base。
