---
name: request-review
description: |
  code review 派發（繁中）：依副檔名分流（純文件跳）；T1 self、T2 內建 code-review medium + spec 自檢、T3 high + 1 個對齊 subagent；畫面改動另派 1 個 UI 審查 subagent。
  載入：dev-workflow Phase 5，verify-done 之後。
---
# request-review
寫完 + verify 過 → 進 review。抓 bug / 可簡化處交給 Claude Code **內建的 `code-review` skill**（8 個 finder 視角 + 逐條驗證）；Codex 沒有可由模型呼叫的內建 code-review，改派 §Codex reviewer prompt 的唯讀 reviewer（hosts.md §程式碼審查）。「符合 spec / 規則書」兩個 host 都不內建，這題自己派。
## 使用契約（強制）
1. **讀 hand-off state** 取 `tier`、`commits`、`codebase_impact.files`、`spec_path`、`plan_path`。
2. **§副檔名分流**：對 `git diff <base>...HEAD --name-only` 的檔名比對下表，得 `code_review_applicable`。同一份清單再判 `ui_review_applicable`：`state.design.involved=true`，或有任一檔照 `design-language` §畫面檔判斷 算畫面檔（判法同 `verify-done` §漏網複查 第 2 步）→ `true`。兩個判定互不影響：`.html` / `.css` 照舊不進 code-review，但會進 §畫面審查。
3. **依 tier × 分流結果 dispatch**（**T0 不進本 skill**：rules.md §Tier 表 T0 的 review 欄是「跳」）：
   - T1 → §T1 self review（不看副檔名、不派 agent）
   - T2 → 程式碼：`Skill("code-review", args="medium")`（Codex：§Codex reviewer prompt 的 reviewer 一個）+ §spec coverage 自檢；純文件：只做 §spec coverage 自檢
   - T3 → 程式碼：`Skill("code-review", args="high")`（Codex：同上 reviewer 一個）+ §T3 對齊 subagent；純文件：只派 §T3 對齊 subagent
   - T2 / T3 且 `ui_review_applicable=true` → 另外**並行**派 §畫面審查 的 subagent 一個（不論 `code_review_applicable`）；T1 不派
   - T1+ 且 `code_review_applicable=true` → §新增函式比對（T1 / T2 主 agent 自己做；T3 把清單交給對齊 subagent）
4. **收集 finding** → §結果整合 → 交棒 receive-review。

**不帶的旗標（硬規則）**：
- `--fix`：會把 finding 直接套進 working tree，跟 receive-review「危險類要問」衝突。finding 一律交 receive-review 依 rules.md §Auto-fix 分類。
- `--comment`：貼 PR inline comment，Phase 5 時 PR 還沒開。
- `ultra`：雲端多 agent、計費、要 user 自己觸發。
## §副檔名分流
| diff 內容 | `code_review_applicable` | 為什麼 |
|---|---|---|
| 含任一程式碼副檔名：`.js .mjs .cjs .ts .tsx .jsx .py .go .rs .sql .java .cs .cpp .c .h .rb .php .kt .swift .sh .ps1` | `true` | 有可執行邏輯，finder 找得到 bug / 重複 / 可簡化處 |
| 只有純文件：`.md .txt .json .yml .yaml .toml .csv .html .css`、prompt、文案、資料檔 | `false`（跳 code review） | 8 個 finder 對純文字找不到「會壞的情境」，只燒 token；語意只由 T2 自檢、T3 對齊 subagent 與 review-plan 看（沒有機械語意檢查，已接受的取捨） |
| 混合（例：改 skill 文本順手改一支 `.mjs` 契約） | `true` | 有程式碼就跑；finder 會自己忽略純文字 hunk |
| 命中 rules.md §File-type 硬規則 的 CI / CD、Infra、DB migration 類（`.github/workflows/*.yml`、`docker-compose.yml`、`Dockerfile`、`*.tf`、`migrations/*.sql`） | `true`，**不看副檔名** | 硬規則寫「套 review」；hook 只做二次確認，內容 review 就是這裡 |
| 純文件 + **產出器重產的檔**（例本 repo 由 `build-references.ps1` 產生的 `docs/js/references-data.js`） | `false` | 那是 markdown 的鏡像不是邏輯；判 `true` 會讓 finder 吃 200 KB 字串 churn |

**邊界**：`.html` / `.css` 歸純文件（沒有可執行邏輯；樣式歸 design-language、畫面歸 frontend-test），含 `<script>` 的 `.html` 判 `true`。判不出來就當 `true`（多跑一次的代價是 token，漏跑的代價是 bug）。混合 diff 裡純文件佔大宗時可給 path target 只送程式碼檔：`Skill("code-review", args="medium scripts/")`。**stacked branch**（base 不是 main）給 PR 號當 target：`Skill("code-review", args="medium <PR 號>")`，否則預設的 `main...HEAD` 會把上游 branch 的 diff 一起餵給 finder。跳過時 `code_review_skipped_reason` 寫「純文件 diff：<副檔名列表>」，進 hand-off state。
## §新增函式比對
內建 code-review 與 Codex reviewer 找的是「會不會壞」，「是不是把現成的又寫了一次」沒人負責（rules.md §重用優先）。AI 很少逐字複製、多半換寫法重寫，所以不靠文字比對，逐個看用途：
1. 在專案根跑 `node <plugin 根>/scripts/new-functions.mjs <base>`（plugin 根 = 本 skill 的 Base directory 往上兩層；`<base>` 同 §副檔名分流 的 diff base）。它列出這次新定義的每個函式，附名稱相近的既有函式（含這次新增的其他函式——平行施工各寫一份會在這裡對上）。exit 2 = 沒跑成，照實記下原因、改用 diff 手動列新函式。
2. **每個**新函式都要判，不只有候選的：讀它做什麼，對照候選與 spec `## 既有可用`；名稱不像的同用途函式靠用途關鍵字 grep 找。
3. 判定寫成一行一個：`<file:line 名稱> — 新的 | 重寫了 <既有 file:line>（差在哪）`。**重寫既有同用途函式 → Major**：兩份會各自被改、行為慢慢分岔（superpowers 的 reviewer 也把整段邏輯重複列為擋 merge 的等級）。
4. 新函式太多（>30 個）時先看有候選的與公開 / 匯出的，其餘抽看，並在結果寫明抽看比例。
## §T1 self review
主 agent 自己跑，不另開 subagent、不叫 code-review：看完整 `git diff <base>...HEAD`、對 spec 看 coverage、對 rules.md「§程式註解」看註解完整、程式碼 diff 跑 §新增函式比對、列「值得 user 注意」清單。`ui_review_applicable=true` 時另照 `references/screen-review.md` §7 代答畫面審查。回報範本見 §結果整合 的 T1 段。
## §T2：內建 code-review + spec 自檢
**Claude Code**：呼叫 `Skill("code-review", args="medium")`。**Codex**（hosts.md §程式碼審查）：`spawn_agent` 內建的唯讀 `explorer`（沒有叫 `reviewer` 的內建 agent）帶 §Codex reviewer prompt，`wait_agent` 收。

Claude Code 回收：不給 target 就是當前 branch 對 upstream / main 的 diff（含未 commit 的）。Skill 工具會立刻回「launched」，**結果走 task-notification 的 `<result>`**——等通知，不要用 `TaskOutput block=true` 輪詢（fork 等 finder 期間就會回 completed）。

Codex reviewer 只有一個 agent、覆蓋面比 medium 低，本 skill 不另外補償。
### §spec coverage 自檢
code-review 只看 diff 本身會不會壞，**不知道 spec 要什麼**。等通知的同時主 agent 自己做（不另開 subagent）：
1. 讀 `spec_path` 的 `## 施工清單`，逐列對 diff：這列做了嗎？有沒有做了清單外的事？
2. 每列改動有對應測試（或「怎麼驗」那欄的可跑 check）嗎？測的是這列的行為、不是只讓 suite 綠？
3. 對 rules.md「§程式註解」：新 function / class 有 docstring？對「§PII 安全底線」「§File-type 硬規則」：diff 有沒有碰到？
4. 程式碼 diff → §新增函式比對。
5. 產出：
```markdown
## Spec coverage 自檢（T2）

| 施工清單 # | 做了 | 有測 | 偏差 |
|---|---|---|---|
| 1 | yes | yes | — |

清單外改動：<列點或「無」>
註解：<yes/no>
PII / File-type：<無命中 / 命中什麼>
新增函式：<N 個，重寫 M 個（逐個列判定）| 純文件跳過>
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

先答兩題：實作範圍與 spec / plan 一致嗎？有遺漏 / 過量嗎？每個 task 的改動有對應測試嗎？
{程式碼 diff 時附：「新增函式清單（new-functions.mjs 輸出）：<貼上>。照 §新增函式比對 第 2、3 步逐個判，重寫既有同用途函式列 Major。」}{code-review 有跑時附：「bug 另有內建 code-review 在看，這兩題只有你看」}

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

`lang-reviewer` 不自動派（rules.md §Tier 機制）；`db-reviewer` 由 `security-audit` 派。
## §畫面審查
> 來源：jakubkrehel/skills @672ae44、Nutlope/hallmark @04977e1、nextlevelbuilder/ui-ux-pro-max-skill @b37ebc7a，繁中改寫（本節與 `references/screen-review.md`）；授權見 `THIRD_PARTY_NOTICES.md`。

`ui_review_applicable=true` 時：T2 / T3 **並行**派一個沒有作者 context 的 `general-purpose` agent，只給一句宣稱、截圖與畫面檔 diff；T1 由 §T1 self review 代答。輸入怎麼準備、prompt 範本、結論字（ship / fix / rebuild / recapture）、輪數（修完只再評一輪）、結果怎麼轉分級：**讀本 skill 的 `references/screen-review.md`**（相對本 skill 目錄）。

## §Codex reviewer prompt
Codex 上 T2 / T3「抓 bug」那一半派**一個唯讀 reviewer subagent** 帶下面這段（派法見 §T2；T3 另派對齊 subagent，prompt 不變）。純文件 diff（`code_review_applicable=false`）一樣跳過、不派。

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

回來的陣列走 §結果整合 同一張表轉分級；hand-off state 的 `reviewers_used` 記 `codex-reviewer`，`code_review_level` 照 tier 填 `medium` / `high`（語意是「這個 tier 該有的檔位」，Codex 側兩者跑法相同）。
## §結果整合
code-review 的輸出**格式不歸我們管**（升版可能改），不 parse 欄位名，用意思轉：

| code-review 輸出 | 轉成 |
|---|---|
| JSON 陣列每筆（`summary` + `failure_scenario`） | 有具體觸發情境且會壞 → **Critical / Major**（看爆炸半徑）；重寫了專案已有的同用途函式 → **Major**；其他重複 / 可簡化 / 效率 / 慣例類 → **Minor**；已 merge 或前置既有、本 PR 只是暴露 → **Minor 附註「pre-existing」** |
| 純文字 `path:line — 問題` 行 | 同上 |
| `[]` / `(none)` | code-review 側 0 finding；**自檢 / 對齊 subagent 的 finding 仍算**，全部為零才讓 receive-review 短路 |
| §畫面審查 的結果 | 照 `references/screen-review.md` §5 轉分級 |
| §spec coverage 自檢 / 對齊 subagent 的結果 | 清單外改動、PII 命中、File-type 硬規則命中 → **Critical**；施工清單某列「做了=no」或「有測=no」、範圍與 spec 不一致、§新增函式比對 判「重寫了」→ **Major**；註解缺 → **Minor**。一律計入 `critical_count` / `major_count` |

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
新增函式: <N 個，重寫 M 個 | 純文件跳過>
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
| 「純文件 diff 也跑 code-review 比較保險」 | finder 對純文字找不到會壞的情境，只燒 token（§副檔名分流） |
| 「有 `.mjs` 但只是契約腳本，算純文件」 | 有程式碼副檔名就跑；判不出來當 `true` |
| 「帶 `--fix` 省一步」 | 危險類 finding 會被直接套進 working tree；一律交 receive-review 分類 |
| 「TaskOutput 回 completed 了，結果應該有了」 | fork 在等 finder 期間也回 completed；等 task-notification 的 `<result>` |
| 「Codex 沒有 code-review，抓 bug 那段就跳過」 | 只有純文件 diff 才跳；程式碼 diff 在 Codex 派 §Codex reviewer prompt 的唯讀 reviewer，finding 一樣交 receive-review |
