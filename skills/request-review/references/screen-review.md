# request-review：畫面審查細則

> 來源：繁中改寫，非逐字翻譯——jakubkrehel/skills @672ae44（interface-review、better-interface §Escalation triggers）、Nutlope/hallmark @04977e1（review-hero、review-finish）、nextlevelbuilder/ui-ux-pro-max-skill @b37ebc7a（stack/.claude/agents/design-review.md）。授權見 repo 根目錄 `THIRD_PARTY_NOTICES.md`。
>
> **誰讀**：request-review §使用契約 判 `ui_review_applicable=true` 時（T2 / T3 派審查者、T1 主 agent 代答）。沒有畫面改動不用讀。

## 1. 補的缺口與分工

`.html` / `.css` 不進 code-review；`.tsx` / `.vue` 進了，finder 看的也是邏輯會不會壞；設計工具自帶的評審是作者自己評自己——沒人看「使用者看到的樣子」。這一關派一個**沒有作者 context** 的 subagent，只看截圖和畫面檔 diff。

**和其他 reviewer 的分工**（不重複）：程式邏輯、會不會壞、命名 → code-review；符不符合 spec 範圍 → 自檢 / 對齊 subagent；量得出來的底線（溢出、對比、點擊區…）→ frontend-test 的 page-audit 已量，整合時去重。本關只看**版面、層級、文字、狀態、互動與無障礙**這些要看圖或讀樣式才知道的事。

## 2. 輸入

主 agent 準備；不給 spec 全文、不給施工過程：

- **宣稱**：一句話，取 spec 的目標或 `design_source`——審查者要判斷有沒有做到，但不需要知道作者為什麼這樣做
- **改後截圖**：`state.frontend_test.report_dir` 裡拍在最後一次畫面檔改動之後的截圖（`frontend-test` §證據分級：改過頁面，舊截圖作廢），附 viewport
- **改前截圖**：`docs/work/<branch-name>/inventory/base/` 的同條件截圖（`frontend-test` §頁面量測與功能比對）；沒有就寫「無」
- **畫面檔 diff**：`git diff <base>...HEAD -- <畫面檔清單>`，保留刪除行

沒有任何改後截圖（frontend-test 沒跑、或截圖過期）→ 照樣派，審查者只能看 diff，看圖才知道的項目全列 Not verified，結論必是 `recapture` 或 `fix` / `rebuild`，不會是 `ship`。

## 3. 派法與 prompt

與 code-review / 對齊 subagent **並行** spawn 一個 `general-purpose` agent（依 hosts.md §派 subagent），prompt 如下，結尾附 `headless-mode` §子 agent 約束 那句：

```
你是畫面審查者。你只拿到截圖和畫面檔 diff，不知道作者怎麼想；照你看到的判斷，沒看到的不准寫成發現。
宣稱：<一句話>
改後截圖：<路徑（viewport）清單>
改前截圖：<路徑（viewport）清單 | 無>
diff：<畫面檔 diff>

1. 先把每張截圖讀進來看，再讀 diff。刪除行（- 開頭）逐行讀：拿掉的 focus 樣式、aria、斷點、狀態樣式最常在這裡消失
2. 每條發現標來源：這次造成 / 退化（舊版有、這次弄壞）/ 原本就有
3. 每條附證據：`檔案:行號`（新增行用新行號；刪除行用舊行號並標「已刪」）或截圖檔名＋位置；寫成「觀察 → 違反什麼 → 怎麼修」
4. 分級：Blocker（看不到內容、用不了、破版）/ High（無可存取名稱、看不到焦點、320px 或放大 200% 破版、顏色是唯一提示、截斷內容看不全、對比不足、點擊區 < 24px、任何退化）/ Medium / Nit。只有這次造成或退化的 Blocker 與 High 擋
5. 最多 15 條，其中「原本就有」最多 3 條；看不到、驗不了的寫進 Not verified
6. 不看 JS 邏輯、不找程式 bug、不評命名（另有 reviewer）；不提個人偏好的重新設計，除非宣稱沒做到
7. 必答兩題：有沒有做到宣稱的想法？舊版哪裡比較好？（沒有改前截圖就從刪除行判斷，判斷不了就寫判斷不了）
8. 列 1–3 條做得好的地方

回覆第一個字必須是下列之一，之後才是內容：
ship（來源是這次造成或退化的發現裡沒有 Blocker / High；「原本就有」不論級別都不影響結論字）、fix（有，局部修得好）、rebuild（宣稱沒做到或骨架有問題，局部修不好）、recapture（截圖缺、過期、條件不對，看不出來）

<結論字>
## 宣稱有沒有做到
## 舊版哪裡比較好
## 發現
| # | 級別 | 來源 | 證據 | 觀察 → 違反什麼 → 怎麼修 |
## 做得好的地方
## Not verified
```

## 4. 輪數

初評一輪；receive-review 修完 Blocker / High 後**只再評一輪**（同一個 prompt，換成新截圖、只給修正 commit 的 diff、附上一輪的發現表），第二輪的結果就是定案，剩下的 Blocker / High 走 receive-review §危險處置 交 user 決定。`recapture` 不算輪數：主 agent 重拍（重跑 frontend-test 或同矩陣的截圖）後重派，最多一次；第二次仍 `recapture` → 視覺項目整批記 Not verified 進 PR body。（限一輪是因為審查者每輪都會找到新的 Nit；擋的只有 Blocker / High。）

## 5. 結果整合

併進 request-review §結果整合，來源標 [畫面]：

| 畫面審查 輸出 | 轉成 |
|---|---|
| Blocker / High / Medium / Nit | **Critical** / **Major** / **Minor** / **Nit** |
| 來源「原本就有」（不論級別） | **Minor 附註「pre-existing」**（不擋） |
| 與 page-audit 同一個 target 同一件事 | 合成一條 |
| 結論 `rebuild` | 整體附註「路線級候選」，receive-review 依 §特殊狀況 判是否為路線級 |

## 6. Red Flags

| 想法 | 真相 |
|---|---|
| 「`.html` / `.css` 不進 code-review，所以畫面改動不用審」 | 不進的是找 bug 的 code-review；畫面改動走本關 |
| 「畫面審查 Nit 還有，再評一輪」「審查者要看 spec 才公平」 | 修完只再評一輪，擋的只有 Blocker / High；審查者只拿一句宣稱，看不到作者理由才是它的價值 |

## 7. T1 代答

T1 不派審查者，主 agent 在 request-review §T1 self review 多答 §3 prompt 的兩題必問（有沒有做到宣稱的想法、舊版哪裡比較好），並逐行看畫面檔 diff 的刪除行。
