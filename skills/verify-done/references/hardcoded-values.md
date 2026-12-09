# verify-done：寫死值掃描的處置

> **誰讀**：verify-done §寫死值掃描 有掃到畫面檔（輸出第一行不是「寫死值掃描：沒有畫面檔（…），0 筆命中」）時。
> 腳本怎麼算——只看畫面檔（`design-language` §畫面檔判斷）的新增行、改到的舊行原本就有的值抵掉（筆數在 JSON 的 `carried_over`，輸出「注意」一行）、token 檔只認地圖「token 來源」欄與 `--tokens` 列的路徑、何時判「沒有 token 來源」——與**已知限制**（測試目錄底下的畫面檔不掃、migration 裡的 HTML 樣板字串會被掃到要用 `--ignore database/migrations/` 這類前綴排除、把一行搬到別處算新命中、沿用 / 新色碼只和 `<base>` 比）都寫在 `scripts/hardcoded-values.mjs` 檔頭，本檔只寫輸出怎麼處置。
> 判讀細則（色階不同要先問、不為湊數字新增 token）見 `design-language` §對齊檢查清單 開頭那段。

## 1. 離開碼

| 離開碼 | 意思 | 處置與記法（`state.verify_results.hardcoded_values`） |
|---|---|---|
| 0 | 沒有命中 | 記 `ran: true, hits: 0` |
| 1 | 有要處理的命中 | 照 §2；`hits` 是總數、`kept` 是當豁免留下的 |
| 3 | 有命中但全部是**沒有 token 來源、只記錄** | 照 §3，不擋（不是「掃完乾淨」）；記 `ran: true, no_token_source: true`、`hits` 與 `record_only` 照實記 |
| 2 | 沒跑成（不是 git repo、參數錯）或**沒掃完整**（沒有命中、但有畫面檔讀不到；第一行印「寫死值掃描：有 N 個畫面檔讀不到、沒掃」，例：子模組、型別改變） | 記 `ran: false` 與原因，讀不到的畫面檔記進 `unreadable_screen`（**不得**記成 `ran: true, hits: 0`），不擋（掃描是輔助，不是唯一防線；對齊檢查已逐項看過） |

優先序 1 > 3 > 2 > 0。離開碼 1 或 3 而第一行另有「另有 N 個畫面檔讀不到、沒掃」→ 命中照下面的流程處理，讀不到的檔名一樣記進 `unreadable_screen`（finish-branch 抄進 PR body），不能因為已經有命中就略過。

## 2. 有要處理的命中：改成 token，或當豁免留下

命中不一定錯。每筆不是改成 token，就是照 `frontend-test` §證據分級 的豁免格式記一筆 `{check: hardcoded-values, target: <檔:行>, reason}`（第三方元件要求、該區刻意且一致的慣例、token 缺口已告訴 user），和其他豁免進同一張 `waivers` 表、算進同一個上限。沒改也沒記豁免的命中 → 走 verify-done §verify 失敗處置，不進 review。

## 3. 沒有 token 來源 → 只記錄、不擋

腳本第一行標「沒有 token 來源、只記錄，不擋」、JSON 的 `no_token_source: true`、每筆 `record_only: true`（判定條件見腳本檔頭；這時沒有 token 可換，擋了也改不成 token）。

- 每筆**不用改、不用寫理由、不走 §verify 失敗處置**，但照樣記下（`hits` 是總數、`record_only` 是其中只記錄的筆數；**不得**記成 `hits: 0`）。
- 只記錄的色值命中帶 `base_seen`，可讀輸出標「・沿用 N 次」或「・新色碼」：標新色碼的是站上原本沒有的顏色，施工紀錄要有一句來由（設計稿 / user 指定），沒有就問 user——跟有 token 時「沒有接近的 token」同一條。
- 專案沒有 token、但某頁自己在 `:root` 定義了色盤時，那頁的命中不標只記錄、照 §2 處理（同一輪混在一起時腳本 exit 1，只記錄的逐筆標「・只記錄」）。

## 4. 「可以建立 token 檔」提醒

沒有 token 來源、又有掃到畫面檔時，輸出帶一次提醒（每次執行一次；離開碼 0 也可能有）。提醒抄一次進驗證報告；**整個 branch 只轉告 user 一次**：施工紀錄已有「已轉告：可以建立 token 檔」就不再轉告，沒有（漏網的畫面檔、T1）才在這裡轉告並補寫這行。
