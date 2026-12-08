---
name: request-review
description: |
  code review 派發（繁中）：依副檔名分流（純文件跳）；T1 self、T2 內建 code-review medium + spec 自檢、T3 high + 1 個對齊 subagent；畫面改動另派 1 個 UI 審查 subagent。
  載入：dev-workflow Phase 5，verify-done 之後。
---
# request-review
寫完 + verify 過 → 進 review。抓 bug / 可簡化處交給 Claude Code **內建的 `code-review` skill**（8 個 finder 視角 + 逐條驗證，自寫 prompt 做不到同樣覆蓋）；Codex 沒有可由模型呼叫的內建 code-review，改派一個唯讀 reviewer subagent 帶 §Codex reviewer prompt（對照表：hosts.md §程式碼審查）。「符合 spec / 規則書」兩個 host 都不內建，這題自己派。
## 使用契約（強制）
1. **讀 hand-off state** 取 `tier`、`commits`、`codebase_impact.files`、`spec_path`、`plan_path`。
2. **§副檔名分流**：對 `git diff <base>...HEAD --name-only` 的檔名比對下表，得 `code_review_applicable`。同一份清單再判 `ui_review_applicable`：`state.design.involved=true`，或有任一檔照 `design-language` §畫面檔判斷 算畫面檔（先剔除 skill 定義目錄，規則同該 skill §使用契約 第 1 步）→ `true`。兩個判定互不影響：`.html` / `.css` 照舊不進 code-review，但會進 §畫面審查。
3. **依 tier × 分流結果 dispatch**（**T0 不進本 skill**：rules.md §Tier 表 T0 的 review 欄是「跳」）：
   - T1 → §T1 self review（不看副檔名，本來就不派 agent）
   - T2 → 程式碼：`Skill("code-review", args="medium")`（Codex：§Codex reviewer prompt 的 reviewer 一個）+ §spec coverage 自檢；純文件：只做 §spec coverage 自檢
   - T3 → 程式碼：`Skill("code-review", args="high")`（Codex：同上 reviewer 一個）+ §T3 對齊 subagent；純文件：只派 §T3 對齊 subagent
   - T2 / T3 且 `ui_review_applicable=true` → 另外**並行**派 §畫面審查 的 subagent 一個（不論 `code_review_applicable`）；T1 不派，§T1 self review 多答該節的兩題必問
4. **收集 finding** → §結果整合 → 交棒 receive-review。

**不帶的旗標（硬規則）**：
- `--fix`：會把 finding 直接套進 working tree，跟 receive-review「危險類要問」衝突；不帶就不動檔（2026-09-04 實測）。finding 一律交 receive-review 依 rules.md §Auto-fix 分類。
- `--comment`：貼 PR inline comment，Phase 5 時 PR 還沒開（Phase 7 才開）。
- `ultra`：雲端多 agent、計費、要 user 自己觸發。
## §副檔名分流
| diff 內容 | `code_review_applicable` | 為什麼 |
|---|---|---|
| 含任一程式碼副檔名：`.js .mjs .cjs .ts .tsx .jsx .py .go .rs .sql .java .cs .cpp .c .h .rb .php .kt .swift .sh .ps1` | `true` | 有可執行邏輯，finder 找得到 bug / 重複 / 可簡化處 |
| 只有純文件：`.md .txt .json .yml .yaml .toml .csv .html .css`、prompt、文案、資料檔 | `false`（跳 code review） | 8 個 finder 對純文字找不到「會壞的情境」，只燒 token。契約腳本（如本 repo 的 `plugin-contract.mjs`）只守結構；純文件的語意只由 T2 主 agent 自檢、T3 對齊 subagent 與 review-plan 看——skill / 規則文本改動沒有機械語意檢查，是已接受的取捨 |
| 混合（例：改 skill 文本順手改一支 `.mjs` 契約） | `true` | 有程式碼就跑；finder 會自己忽略純文字 hunk |
| 命中 rules.md §File-type 硬規則 的 CI / CD、Infra、DB migration 類（`.github/workflows/*.yml`、`docker-compose.yml`、`Dockerfile`、`*.tf`、`migrations/*.sql`） | `true`，**不看副檔名** | 硬規則寫「套 review」、Tier 也為此升到 T2+；hook 只做二次確認，內容 review 就是這裡 |
| 純文件 + **產出器重產的檔**（例本 repo 的 `docs/js/references-data.js`，由 `build-references.ps1` 從 markdown 內嵌產生） | `false` | 那是 markdown 的鏡像不是邏輯；判 `true` 會讓 finder 吃 200 KB 字串 churn |

**邊界**：`.html` / `.css` 歸純文件（沒有可執行邏輯；樣式歸 design-language、畫面歸 frontend-test），含 `<script>` 的 `.html` 判 `true`。判不出來就當 `true`（多跑一次的代價是 token，漏跑的代價是 bug）。混合 diff 裡純文件佔大宗時可給 path target 只送程式碼檔：`Skill("code-review", args="medium scripts/")`。**stacked branch**（base 不是 main）給 PR 號當 target：`Skill("code-review", args="medium <PR 號>")`，否則預設的 `main...HEAD` 會把上游 branch 的 diff 一起餵給 finder（2026-09-04 #68 實測）。跳過時 `code_review_skipped_reason` 寫「純文件 diff：<副檔名列表>」，進 hand-off state。
## §T1 self review
主 agent 自己跑，不另開 subagent、不叫 code-review：看完整 `git diff <base>...HEAD`、對 spec 看 coverage、對 rules.md「§程式註解」看註解完整、列「值得 user 注意」清單。`ui_review_applicable=true` 時多答 §畫面審查 的兩題必問（有沒有做到宣稱的想法、舊版哪裡比較好），並逐行看畫面檔 diff 的刪除行。回報範本見 §結果整合 的 T1 段。
## §T2：內建 code-review + spec 自檢
**Claude Code**：呼叫 `Skill("code-review", args="medium")`。**Codex**（hosts.md §程式碼審查）：`spawn_agent` 內建的 `explorer`（唯讀；Codex 沒有叫 `reviewer` 的內建 agent、本 repo 也不產它）帶 §Codex reviewer prompt，`wait_agent` 收；輸出同 code-review 的 JSON 陣列 `{file, line, summary, failure_scenario}`，走 §結果整合 同一張表。

Claude Code 側的回收方式：不給 target 就是當前 branch 對 upstream / main 的 diff（含未 commit 的）。Skill 工具會立刻回「launched (forked execution, running in the background)」，**結果走 task-notification 的 `<result>`**——等通知，不要用 `TaskOutput block=true` 輪詢（fork 派出 finder 子 agent 等待期間它會立刻回 completed）。

Codex 的 reviewer 只有一個 agent、沒有 finder / verifier 兩層，覆蓋面比 medium 低（差異註在 rules.md §Tier 表），本 skill 不另外補償。
### §spec coverage 自檢（主 agent 自己做，不另開 subagent）
code-review 只看 diff 本身會不會壞，**不知道 spec 要什麼**。等通知的同時主 agent 做：
1. 讀 `spec_path` 的 `## 施工清單`，逐列對 diff：這列做了嗎？有沒有做了清單外的事？
2. 每列改動有對應測試（或「怎麼驗」那欄的可跑 check）嗎？測的是這列的行為、不是只讓 suite 綠？
3. 對 rules.md「§程式註解」：新 function / class 有 docstring？對「§PII 安全底線」「§File-type 硬規則」：diff 有沒有碰到？
4. 產出：
```markdown
## Spec coverage 自檢（T2）

| 施工清單 # | 做了 | 有測 | 偏差 |
|---|---|---|---|
| 1 | yes | yes | — |

清單外改動：<列點或「無」>
註解：<yes/no>
PII / File-type：<無命中 / 命中什麼>
```
自檢結果**算進 finding**（分級見 §結果整合），不是附錄。純文件 diff 時只有這一段，沒有 code-review 輸出。
## §T3：內建 code-review + 對齊 subagent
**Claude Code**：呼叫 `Skill("code-review", args="high")`：覆蓋更廣、可能含不確定的 finding（PLAUSIBLE 也會進來）。**Codex**：reviewer 一個（同 §T2 的派法與 §Codex reviewer prompt；Codex 沒有 `high` 檔位，一樣只回有 `failure_scenario` 的）+ 下面的對齊 subagent 一個。回收方式同 T2。
### 對齊 subagent（spec / 架構）
與 code-review / Codex reviewer **並行** spawn 一個 `general-purpose` agent（依 hosts.md §派 subagent；純文件 diff 時只派這個）；prompt 附 §語言提示，結尾固定附 `headless-mode` §子 agent 約束 那句（§Codex reviewer prompt 同樣附）：`你不是 headless 主流程：禁 gh issue comment / git push / 寫 snapshot / 印 [bstack headless] 行；要問 user 的問題回報給派工你的 agent，由它決定。`
```
你是架構 reviewer。讀以下 diff 與 context：
<diff>
- spec: <spec 內容>
- plan: <plan.md 內容>
{語言提示}

先答兩題：實作範圍與 spec / plan 一致嗎？有遺漏 / 過量嗎？每個 task 的改動有對應測試嗎？{code-review 有跑時附：「bug 另有內建 code-review 在看，這兩題只有你看」}

只看「架構是否合理」：

1. 抽象層次是否一致？
2. 模組邊界是否清楚？
3. 依賴方向是否符合既有架構？
4. 改動有沒有破壞既有 invariant？
5. 對 future scale / extensibility 的影響？

{code-review 有跑時附：「不關心微觀風格 / typo / 命名 / 邊界值——那些內建 code-review 會抓。」
 純文件 diff 跳過 code-review 時改附：「本 diff 沒有另一個 reviewer，文件之間的矛盾、範例與規則打架、缺漏的分支也請你看。」}

回報格式（無 preamble）：
## 對齊 reviewer 結論

### Critical
- ...

### Major
- ...

### Minor
- ...

### Nit
- ...
```
### §語言提示（寫進對齊 subagent 的 prompt，不另開 agent）
依改動副檔名組一段貼進 prompt，格式「本 diff 含 <語言>，請特別看：<提示>」，多語言多列：

| 副檔名 | 提示 |
|---|---|
| `.py` | mutable default arg、裸 except、f-string 拼 SQL、type hint 與實際回傳不符 |
| `.ts .tsx .js .jsx .mjs` | `==` 與 truthy 比較、未 await 的 promise、regex 對 CRLF、`any` 逃逸 |
| `.sql` | 無 LIMIT 的重 query、隱式型別轉換讓 index 失效、migration 無回滾 |
| `.go` | err 未檢、goroutine 洩漏、defer 在迴圈內 |
| `.rs` | unwrap 在非測試碼、clone 掩蓋 borrow 問題 |
| `.java .cs .cpp .c .h` | 資源釋放、null / 未初始化、例外吞掉 |
| 其他 | 不附語言段 |

`lang-reviewer` agent 保留給 user 顯式要求，本 skill 不自動 spawn。SQL 涉 DB schema / migration 時，`security-audit` phase 另派 `db-reviewer`。
## §畫面審查

> 來源：繁中改寫，非逐字翻譯——jakubkrehel/skills @672ae44（interface-review、better-interface §Escalation triggers）、Nutlope/hallmark @04977e1（review-hero、review-finish）、nextlevelbuilder/ui-ux-pro-max-skill @b37ebc7a（stack/.claude/agents/design-review.md）。授權見 repo 根目錄 `THIRD_PARTY_NOTICES.md`。

**補的缺口**：`.html` / `.css` 依 §副檔名分流 不進 code-review；`.tsx` / `.vue` 進了，finder 看的也是邏輯會不會壞，沒人看「使用者看到的樣子」。design-direction 的評審是作者自己評自己。這一關派一個**沒有作者 context** 的 subagent，只看截圖和畫面檔 diff。

**和其他 reviewer 的分工**（不重複）：程式邏輯、會不會壞、命名 → code-review；符不符合 spec 範圍 → 自檢 / 對齊 subagent；量得出來的底線（溢出、對比、點擊區…）→ frontend-test 的 page-audit 已量，整合時去重。本關只看**版面、層級、文字、狀態、互動與無障礙**這些要看圖或讀樣式才知道的事。

**輸入**（主 agent 準備；不給 spec 全文、不給施工過程）：

- **宣稱**：一句話，取 spec 的目標或 `direction_decided`——審查者要判斷有沒有做到，但不需要知道作者為什麼這樣做
- **改後截圖**：`state.frontend_test.report_dir` 裡拍在最後一次畫面檔改動之後的截圖（`frontend-test` §證據分級：改過頁面，舊截圖作廢），附 viewport
- **改前截圖**：`docs/work/<branch-name>/inventory/base/` 的同條件截圖（`frontend-test` §頁面量測與功能比對）；沒有就寫「無」
- **畫面檔 diff**：`git diff <base>...HEAD -- <畫面檔清單>`，保留刪除行

沒有任何改後截圖（frontend-test 沒跑、或截圖過期）→ 照樣派，審查者只能看 diff，看圖才知道的項目全列 Not verified，結論必是 `recapture` 或 `fix` / `rebuild`，不會是 `ship`。

**派法**：與 code-review / 對齊 subagent **並行** spawn 一個 `general-purpose` agent（依 hosts.md §派 subagent），prompt 如下，結尾附 `headless-mode` §子 agent 約束 那句：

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

**輪數**：初評一輪；receive-review 修完 Blocker / High 後**只再評一輪**（同一個 prompt，換成新截圖、只給修正 commit 的 diff、附上一輪的發現表），第二輪的結果就是定案，剩下的 Blocker / High 走 receive-review §危險處置 交 user 決定。`recapture` 不算輪數：主 agent 重拍（重跑 frontend-test 或同矩陣的截圖）後重派，最多一次；第二次仍 `recapture` → 視覺項目整批記 Not verified 進 PR body。
> 為什麼限一輪：審查者每輪都會找到新的 Nit，不設限就會變成無止盡的調整；擋的只有 Blocker / High。

## §Codex reviewer prompt
Codex 沒有可由模型呼叫的內建 code-review（hosts.md §程式碼審查），T2 / T3 的「抓 bug」那一半改派**一個唯讀 reviewer subagent** 帶下面這段；T2 / T3 共用，差別只在 T3 另派對齊 subagent（prompt 不變）。純文件 diff（`code_review_applicable=false`）一樣跳過、不派。

```
你是 code reviewer，只找「會壞」的問題，不談風格。
1. 跑 `git diff <base>...HEAD`（base = <main 或 stacked base>）；需要時讀改動檔全文與呼叫端，不只看 hunk。
2. 只看六類：正確性、邊界（空 / 大 / 非預期輸入）、錯誤處理、併發、資源釋放、與既有介面不一致（呼叫端 / 契約 / 測試對不上）。
3. **不談**命名、typo、可讀性、「建議重構」、慣例——那些不會壞。
4. 每筆必附 `failure_scenario`：具體輸入 → 錯誤結果；寫不出觸發情境的不要列。
5. 只回 JSON 陣列、無 preamble：
   [{"file": "<path>", "line": <N>, "summary": "<一句>", "failure_scenario": "<輸入 → 結果>"}]
   沒東西回 `[]`。
```

回來的陣列走 §結果整合 同一張表轉分級；hand-off state 的 `reviewers_used` 記 `codex-reviewer`，`code_review_level` 照 tier 填 `medium` / `high`（欄位語意是「這個 tier 該有的檔位」，Codex 側兩者跑法相同）。
## §結果整合
code-review 的輸出**格式不歸我們管**（Claude Code 升版可能改），所以不 parse 欄位名，用意思轉：

| code-review 輸出 | 轉成 |
|---|---|
| JSON 陣列每筆（`summary` + `failure_scenario`） | 有具體觸發情境且會壞 → **Critical / Major**（看爆炸半徑）；重複 / 可簡化 / 效率 / 慣例類 → **Minor**；已 merge 或前置既有、本 PR 只是暴露 → **Minor 附註「pre-existing」** |
| 純文字 `path:line — 問題` 行 | 同上 |
| `[]` / `(none)` | code-review 側 0 finding；**自檢 / 對齊 subagent 的 finding 仍算**，全部為零才讓 receive-review 短路 |
| §畫面審查 的結果 | Blocker → **Critical**、High → **Major**、Medium → **Minor**、Nit → **Nit**；來源「原本就有」不論級別 → **Minor 附註「pre-existing」**（不擋）；與 page-audit 同一個 target 同一件事的合成一條；結論 `rebuild` → 整體附註「路線級候選」，receive-review 依 §特殊狀況 判是否為路線級 |
| §spec coverage 自檢 / 對齊 subagent 的結果 | 清單外改動、PII 命中、File-type 硬規則命中 → **Critical**；施工清單某列「做了=no」或「有測=no」、範圍與 spec 不一致 → **Major**；註解缺 → **Minor**。一律計入 `critical_count` / `major_count` |

主 agent 整合（T1 用最後那四行、header 的 Reviewers 填 self）：
```markdown
# Review 整合結果
> Tier: <T1-T3>
> code-review: <medium | high | 跳（純文件：.md .json）>
> Reviewers: <self | code-review + spec 自檢 | code-review + 對齊 subagent；Codex 把 code-review 換成 codex-reviewer；畫面改動再加「+ 畫面審查」>
> 畫面審查: <ship | fix | rebuild | recapture | 未派（原因）>
## Critical
- <來源標 [code-review] / [對齊] / [自檢] / [畫面]>
## Major / Minor / Nit
（去重合併；同一行兩邊都提的合成一條）
## 主 agent 建議
- 必處理: <Critical 列點>
- 建議處理: <Major 中認同的>
- 略過: <附理由；code-review 的 PLAUSIBLE 沒觸發情境的可列這裡>
## T1 Self review
Spec coverage: <yes/no, 細節>
註解完整: <yes/no>
Verify 全綠: <yes/no>
值得 user 注意: <列點>
```
## §hand-off state
```yaml
state:
  review_summary_path: docs/work/<branch-name>/_temp/<task-slug>.md  # 暫存
  reviewers_used: [...]                 # 例 [code-review:medium, spec-self-check]；Codex 例 [codex-reviewer, spec-self-check]
  code_review_level: <medium|high|null> # null = 跳
  code_review_applicable: <bool>        # §副檔名分流 的結果；security-audit 第 2 步讀它判 T3 純文件跳
  code_review_skipped_reason: <純文件 diff：.md .json | null>
  critical_count: <N>
  major_count: <N>
  ui_review:                            # §畫面審查
    applicable: <bool>                  # ui_review_applicable
    verdict: ship | fix | rebuild | recapture | null   # null = 沒派（T1 或 applicable=false）
    rounds: <n>                         # 初評 1、修完再評 2；上限 2，recapture 不算
    screenshots: [<path>]               # 審查者實際看的截圖
    skipped_reason: <T1 self 代答 | 非畫面改動 | null>
  current_phase: request-review-done
```
**下一 phase**：→ `receive-review`（處置 finding、執行 auto-fix / 問 user）
## §Red Flags
| 想法 | 真相 |
|---|---|
| 「純文件 diff 也跑 code-review 比較保險」 | 8 個 finder 對純文字找不到會壞的情境，只燒 token；一致性靠契約腳本 |
| 「有 `.mjs` 但只是契約腳本，算純文件」 | 有程式碼副檔名就跑；判不出來當 `true` |
| 「帶 `--fix` 省一步」 | 危險類 finding 會被直接套進 working tree；一律交 receive-review 分類 |
| 「TaskOutput 回 completed 了，結果應該有了」 | fork 在等 finder 期間也回 completed；等 task-notification 的 `<result>` |
| 「`.html` / `.css` 不進 code-review，所以畫面改動不用審」 | 不進的是找 bug 的 code-review；畫面改動走 §畫面審查 |
| 「畫面審查 Nit 還有，再評一輪」「審查者要看 spec 才公平」 | 修完只再評一輪，擋的只有 Blocker / High；審查者只拿一句宣稱，看不到作者理由才是它的價值 |
| 「Codex 沒有 code-review，抓 bug 那段就跳過」 | 只有純文件 diff 才跳；程式碼 diff 在 Codex 派 §Codex reviewer prompt 的唯讀 reviewer，finding 一樣交 receive-review |
