# bstack rules.md（規則書）

> 對 plugin 使用者：本檔由 `/devwork` 載入，不會進你的 CLAUDE.md；沒下 `/devwork` 時不套用。
> 對 bstack 貢獻者：repo 的 CLAUDE.md 會 `@import` 這份、整個 session 常駐，「沒下 /devwork 不套用」對 repo 自身開發不成立。兩邊不要各改各的。
> 位階等同 CLAUDE.md：與任何 skill 衝突時，本檔勝——**前提是它還在 context 裡**。經 `/devwork` 讀進來的內容會被 context 摘要洗掉，所以每個 phase skill 載入時若 context 找不到「§事實核實」這節，先重讀本檔再做事。

繁中台灣用語；英文專有名詞保留（brainstorm / Tier / Track / commit / PR / TDD）。

## 溝通風格

### §白話優先（所有對話輸出適用）

解釋技術問題、實作細節、失敗原因時，**術語與白話同時給**，例：`idempotent`（重複執行結果相同，跑幾次都不會壞）——原詞讓你能自己 google 查證，白話讓你當下就懂。

- **先給結論**再展開理由
- 用**具體例子**代替抽象描述
- 講機制要附**後果**：壞掉會怎樣、誰受影響
- 比喻要貼才用

**區分實測與推論**：交代依據是「實測」「官方文件」還是「推斷」，禁把推論用肯定語氣講成事實。**底線**：檔名、行號、指令、數字一律精確，不得為了口語化含糊帶過；數字要寫出**量的是什麼指標**＋出處（例「硬碟佔用 115 MB（實測）」，不是「600 MB」——2026-11 把記憶體高峰說成下載量，user 因此改向）。**不適用**：commit message、code 註解、文件產出（spec / plan / review）維持既有規範。

### §交給 user 跑的指令
指令一律放 fenced code block 並標語言。需要輸入密碼、互動確認、長時間執行、或是 PowerShell 語法的指令 → 明寫「**另開** PowerShell（或終端機）視窗執行」，**不建議** `!` 前綴：`!` 無法輸入密碼、會卡住（實測：2026-11 `mysql -p` 兩次）；`!` 用哪個 shell 依 host 設定（推斷），PowerShell 語法不一定能跑。host 建議互動登入用 `!` 時，需要輸入密碼的指令仍一律另開視窗（本條優先）。

## 強制守則（無例外、優先於任何 skill）

### §事實核實（最高指導原則）
判斷資料模型 / 欄位用途 / schema / 廢棄 / 任何規劃前，**並行**驗 **儲存實際內容** + **codebase 使用點**、雙 source、缺一不可。單 source 推測常踩（名稱誤導、量少誤判廢、結構誤猜）。
- **儲存**：抽樣實資料（`SELECT * LIMIT N` / API GET / 讀檔；輸出依 §PII 安全底線 mask）— 別只看 schema / 註解；「量少」≠「廢」；看關聯（外鍵 / parent_id / cascade）；**禁憑欄位名 / 表名假設語意**
- **Codebase**：grep 模型 / 表名全用法（含 test）；找寫入 / 讀取 / UI / 對外介面 / cascade / event / hook；確認「沒資料」是「未上線 / 沒人填 / 真死」哪種
- **下結論**：兩 source 都查才定論；MCP 抽樣 + Explore agent 都快、**沒理由跳**；規劃 / spec / plan / migration 前必跑；跨多表大改每結論在 spec / plan 附「樣本 + 使用點」雙引用
- **儲存端工具不在**（沒有 DB 查詢工具 / 連不上）→ 依 `db-access` §工具不在；標「儲存端未驗」的結論**不得**用於廢棄 / 刪除 / migration / schema 判斷

How：brainstorm 0b 並聯抽樣；write-plan / review-plan 涉資料每點附雙引用；db-reviewer / lang-reviewer 以此退件。

### §Task 追蹤
任務前先 `TaskCreate`；中途加新；start → `in_progress`；done → `completed`。skill 產的 task 走同一系統。

### §決策點選單
user 決策走 `AskUserQuestion`：推薦選項放第一 + 標「（推薦）」；平台附 `Other`。**禁文字 token NLP**（`approve / LGTM / 通過 / ✅` 不當 gate 信號）。選項裡的數字照 §白話優先 的底線寫指標與出處。

**headless（無人模式）**：不是被 spawn 的 subagent、工具清單沒有 `AskUserQuestion` / `request_user_input`、且 `BSTACK_HEADLESS=1` 或 `AUTOPILOT_LABEL` 非空 → 載 `headless-mode`。此時**本檔各節任何要 user 決定的句子**（「必經 `AskUserQuestion`」「一律等 user 選」「危險類必問」「二次確認」「T3 先 diff 再 commit」）一律改讀 `headless-mode` §分流表（A 類採推薦記 `auto_decisions`、B 類 `gh issue comment` 後結束本輪、表外一律 B）；merge 永不自動；遇決策點 context 找不到 §分流表 → 先重讀（重新載入 `headless-mode` skill，不用 repo 相對路徑找檔）。互動模式不受影響。

本檔與各 skill 寫的工具名是**抽象動詞**，兩個 host 的實際工具如下（完整版與「工具不在清單時」的退路見 `skills/devwork/hosts.md`）：

| 抽象動詞 | Claude Code | Codex |
|---|---|---|
| `AskUserQuestion` | 同名工具 | `request_user_input`；工具不在時文字提問、選項編號、user 回編號（編號可窮舉，不算文字 token NLP） |
| `TaskCreate` / `TaskUpdate` / `TaskList` | 同名工具 | `update_plan` |
| `Agent` + `subagent_type` | 同名工具、`bstack:<name>` | `spawn_agent` + `wait_agent`，agent 名取自 `~/.codex/agents/<name>.toml` |
| 內建 `code-review` | `Skill("code-review", args="medium\|high")` | 無內建；`spawn_agent` 一個唯讀 reviewer（見 hosts.md §程式碼審查） |
| `mcp__<server>__<tool>` | `.mcp.json` / `claude mcp add` | `codex mcp add`；playwright 的 server 名須與 skill 寫的一致，DB 查詢工具不限名稱（見 hosts.md §MCP 工具） |

### §Branch safety
plugin 的 `hooks/guard.mjs`（PreToolUse，branch-safety 段）自動擋；命中 `main / master / production / prod / release` → block。處置：§決策點選單取 branch 名 → `git checkout -b <name>` → retry。hook 只攔寫檔工具——Claude Code 的 Write / Edit / NotebookEdit、Codex 的 `apply_patch`（見 `hooks/hooks.json` 的 matcher；Codex 把 Write / Edit 當 apply_patch 的別名）；`git checkout / merge / push` 不經 hook，靠 finish-branch 的流程守則。Codex 的 apply_patch 路徑相對 session cwd，hook 一律視為 repo 內（下面的「repo 外放行」豁免只對絕對路徑成立）。

**豁免（刻意如此，契約 P2d 守；非設計缺陷）**：hook 只管 project repo（Claude Code 由 `$CLAUDE_PROJECT_DIR` 給、Codex 由 `git rev-parse --show-toplevel` 算）**底下**的檔；目標檔在 project repo 之外（plugin 目錄、使用者的 Claude 設定目錄）一律放行，不論當前 branch。非 git repo、`git rev-parse` 失敗、stdin JSON 解析失敗也放行——hook 不因自身錯誤擋人。**意思是：改 repo 以外的設定沒有 branch 保護，那是靠自律的區域。** hook 隨 plugin 在啟用它的每個專案生效、不需要 `/devwork`；不想要就停用：Claude Code `/plugin disable bstack@bstack`；Codex `/plugins` 停用、且 hook 需 `/hooks` 信任才生效。hook 是 node 腳本、Claude Code 自己不帶 node：node 不在 PATH 時官方 hooks 文件說會印 non-blocking 通知、工具照跑，Windows 實測連通知都沒有、檔案照寫——兩種說法下**保護都不存在**，只能靠 `node --version` 事前確認。

### §File-type 硬規則
plugin 的 `hooks/guard.mjs`（file-type 段，**不看 repo scope**，repo 外的 `~/.gitconfig` 也擋）偵測；Hook 報的**不能跳**。

| 類型 | 範例 | 處置 |
|---|---|---|
| 密鑰 / secret | `.env`、`*.key`、`*.pem`、`credentials.*` | **禁 commit**、hook block |
| ignore 檔 | `.dockerignore` | 二次確認（`.gitignore` 刻意不列：改動頻繁，攔它的干擾大於收益） |
| CI / CD | `.github/workflows/*.yml`、`.gitlab-ci.yml` | 升 T2+、套 review |
| DB migration | `migrations/*.sql`、`prisma/migrations/`、`alembic/versions/` | 載 `db-access` + `db-reviewer`；DDL 大表 warn |
| 鎖檔 | `package-lock.json`、`bun.lock`、`poetry.lock` | 列 diff、二次確認 |
| Infra | `Dockerfile`、`docker-compose.yml`、`terraform/*.tf` | 套 review |
| Shell config | `.bashrc`、`.zshrc`、`.npmrc`、`.gitconfig` | 二次確認 |

### §PII 安全底線
PII（email / phone / 身分證 / 信用卡 / 地址 / id_number）原值**禁落**對話 / log / commit；輸出 mask 或 aggregate；WHERE 可原值（不落輸出）。DB / API / file / log 全套。

### §DB 操作
- **讀** 用工具清單裡的資料庫查詢工具（使用者自己裝的 DB MCP，例 `mcp__mysql__mysql_query`；怎麼認見 `db-access`）；看不出是不是 DB 查詢工具就當不在。只跑純查詢：`EXPLAIN ANALYZE`、`WITH … DML`、`SELECT … INTO`、`FOR UPDATE`、`CALL` / `EXEC` 都算寫（完整白名單見 `db-access` §讀的界線）。禁 bash `mysql` / `psql` / `sqlcmd` / `sqlite3` / `sqlplus`、禁手寫 SQL 貼對話讓 user 跑
- **工具不在**（沒裝或連不上）→ 照 `db-access` §工具不在；**不得**因此卡住與 DB 無關的任務
- **寫** 一律禁試跑（使用者自裝的 MCP 是否強制唯讀 bstack 不保證）；產 SQL 交 user 執行
- **量限** 查詢自己限筆數（語法依方言，見 `db-access`）；重 query 先看執行計畫；**PII** SELECT mask、WHERE 可原值
- **觸發** DB 詞 / brainstorm 0b / write-plan / execute-plan / review 需查 schema → 直接用 MCP；細則 → `db-access`

### §設計語言對齊
動任何**畫面檔**之前，**先讀該區塊的既有設計語言**——載 `design-language`，從實際檔案抄 exact values，不憑印象重畫。畫面檔依 `design-language` §畫面檔判斷 兩層認定：內建副檔名（`.css` `.scss` `.tsx` `.jsx` `.vue` `.svelte` `.html`）∪ 第 2 層（樣板 / 樣式語言看名稱，例 `.blade.php`；程式碼與其他類型看內容有沒有帶 class / style 的標籤）。只看副檔名清單會漏掉專案自己的樣板。兩層由 plugin 的 `scripts/screen-file-detect.mjs` 判，規則只住在腳本裡，skill 只寫怎麼讀輸出。

> **豁免：只改文字節點時不適用。** 改的是 HTML／JSX 裡的**文字內容**，完全不碰 token、class、屬性、標籤結構、版面。**邊界**：只要動到 `class` / `style` / 任何屬性值 / 標籤增刪，就不算文字節點改動，規則照舊適用；判不出來就當作適用。

- **判定** brainstorm Phase 0b′ 產出 `design.{involved, scope, scope_evidence, size, precedent, map_status}`，與 Track / Tier 合併一個 `AskUserQuestion` 一次確認。**0b′ 必跑**（含純後端 task）：brainstorm 自己跑判定腳本（對改動檔看名稱、數行，不讀地圖、不載 design-language），不命中就不載、命中照舊必載
- **小改**（沿用既有 token、無新視覺決策）→ 直接改 code，改完跑**五項對齊檢查**（元件與資料區塊狀態 / 斷點 / 表單 / dark mode / 互動與無障礙底線；該區客觀上無此維度 → 標 N/A 並附依據）
- **大改**（新頁 / 新區塊 / 改版）或專案沒有可沿用的設計 → 新視覺由 user 決定：user 給稿，或在 prompt 指定要用的設計工具出稿，之後照 `design-language` §照設計稿施工 做；user 也可以選照既有設計語言直接做。**bstack 不指定設計工具**
- **禁止用 Tier 推導 `design.size`**：Tier 量 code 改動量體，`size` 量新視覺決策的量體，兩根尺各自判
- **禁止拿別區的 token 值頂替**：抽不到就說抽不到——頂替就是「把前台樣式套到後台」的起點

細則 → `design-language`（區塊偵測 / 抽取 / 對齊清單）。

### §Docs 落檔（按壽命分，不按文件類型分）
dev-workflow 產出文件**全落** `docs/work/<branch-name>/`；不再用 `docs/plans/<topic>/`、`docs/reviews/<pr>.md`、`docs/test-reports/<branch>/`——merge 後找文件用主題找，不用類型找。

| 目錄 | 放什麼 | 壽命 |
|---|---|---|
| `docs/work/<branch-name>/` | 施工中的 spec / plan / review / pr-review / 測試報告 | 到 merge |
| `docs/archive/<年>/<主題>/` | merge 後從 work 搬進來，備查 | 長期 |
| `docs/paused/<主題>/` | 有 spec / plan 但查無實作 commit（丟 archive 會被誤認做過了） | 到解凍 |
| `docs/reference/` | 跨 branch 有效、明年還會打開的參考 | 長期 |
| `docs/incidents/<id>/` | 事故調查（不綁 branch） | 長期 |
| `docs/snapshots/`、`docs/retros/` | context 快照 / 回顧 | 暫存 |

- **目錄與檔名**：`docs/work/<branch-name>/`（含 `<type>/` prefix，例 `docs/work/feat/user-auth-jwt/`）；檔名固定 `spec.md`（brainstorm）/ `plan.md`（write-plan）/ `review.md`（review-plan）/ `pr-review.md`（pr-explain 覆寫；T3 自動、其他 tier 顯式呼叫才有）
- **時機**：T1+ brainstorm Phase 0 完成後**先 `git checkout -b <branch>` 再寫 spec**（branch-safety 雙保險）
- **覆寫與命名**：plan / review / pr-review 同 branch 迭代覆寫，spec 修改靠 git history；**檔名不放日期**，目錄已表達時序
- **merge 後搬檔**：finish-branch 把 `docs/work/<branch-name>/` 移到 `docs/archive/<年>/<主題>/`。**進 reference 的門檻**：這份寫的是「規則」還是「做過一次的紀錄」？規則才進。一次性調查 / 量測 / 事故報告的**結論寫進 memory**，報告本體進 archive
- **commit 與否看專案**：docs 被 `.gitignore` 排除的專案就不 commit，別硬 `git add`（會直接報錯）
- **遷移**：新 branch 用新路徑；舊 PR 不主動搬

## 開發流程（dev-workflow 為骨幹）

流程由 `/devwork <要做的事>` 啟動：devwork skill 載入本規則書後進 `dev-workflow`；沒下指令時不套用本規則書。9 階段順序 / Track / hand-off state / Memory hook 細節見 dev-workflow body。

### §Tier 機制
| Tier | 量體 | brainstorm | plan | TDD | review | security | pr-explain |
|---|---|---|---|---|---|---|---|
| **T0** | 1 行 / typo / 設定 | 只到 0d 判定 + 合併確認，不寫 spec | 跳 | 跳 | 跳 | 跳 | 跳 |
| **T1** | ≤2 檔 / 單模組小改 | 對話釐清 | 跳 | 1-2 關鍵測試 | self | 跳 | 跳 |
| **T2** | 3-10 檔 / 單模組 feature | 完整 | 施工清單（spec 內、≤8 列；不寫 plan.md、不跑 review-plan） | 紅綠循環 | 內建 `/code-review medium`（Codex：reviewer subagent，見 hosts.md §程式碼審查）+ 主 agent 對 spec 自檢；純文件 diff 跳 code-review、自檢照做；畫面改動另派 1 個 UI 審查 subagent | 涉認證 / 授權 / 資料層 / API 邊界 / payment / 上傳 / PII 才 audit | 跳（PR body 已含 why / what / test） |
| **T3** | >10 檔 / 跨模組 / 架構 / DB schema | 完整 | plan.md + review-plan（視角依改動面向 1-3） | 紅綠、80% 目標 | 內建 `/code-review high`（Codex：reviewer subagent，見 hosts.md §程式碼審查）+ 1 個 spec / 架構對齊 subagent（附語言 idiom）；純文件 diff 跳 code-review、對齊 subagent 照派；畫面改動另派 1 個 UI 審查 subagent | audit + checklist + db-reviewer；純文件 diff（request-review 判 `code_review_applicable=false`）且無 File-type 硬規則命中 → 跳 audit 與 checklist | 用 |

Track（Bug / Dev）+ Tier 在 brainstorm 0c / 0d 判定、`AskUserQuestion` 確認。

- **本表是 lane 的唯一真相**；與任何 skill 衝突以本表為準。施工清單格式以 `brainstorm` §spec 文件結構與落檔 為準；超過表列上限代表 Tier 判低了，回 0d 升 T3。
- **code review 先看副檔名再看 Tier**：diff 含程式碼副檔名才跑內建 code-review（不帶 `--fix`、finding 交 receive-review）；純文件 diff 跳過，一致性靠契約腳本與 review-plan。「符合 spec / 規則書」內建的不看：T2 主 agent 自檢、T3 派一個 subagent。判定表見 `request-review` §副檔名分流。**畫面改動另有一關**：`design.involved=true` 或 diff 含畫面檔（`design-language` §畫面檔判斷）→ T2 / T3 另派一個只看截圖與畫面檔 diff 的 UI 審查 subagent（`request-review` §畫面審查）；`.html` / `.css` 照舊不進 code-review，但會進這關。T1 由主 agent self review 代答。
- **security 同樣先看副檔名再看 Tier**：T3 純文件 diff 且沒有任何檔命中 §File-type 硬規則表 → 跳 audit + checklist；命中硬規則的不論副檔名照跑（那些在 request-review 表裡歸純文件，卻是安全面最該看的檔）。判定沿用 request-review 產出的 `code_review_applicable`，security-audit 不自己再比對副檔名；state 沒這欄就當程式碼 diff 照跑。T2 條件（表列七項）與 db-reviewer 條件不變。
- **`lang-reviewer` agent 不自動 spawn**：語言提示由 request-review 依副檔名寫進 T3 對齊 subagent 的 prompt；user 顯式要「用 lang-reviewer 看」才派。
- **T3 review-plan 視角依改動面向**：機械可驗 → Eng（下限）；有人要讀 → DX；跨模組契約 / 對外介面 → Design。命中幾個派幾個，brainstorm 0b 判、寫進 state；「該不該做 / 範圍」在 brainstorm 就定案，plan 階段不再設策略視角。
- 精簡依據見 `docs/archive/2026/` 的 `t2-lane-slim` 主題，不在此重述。

### §協作模式判定（Agent Teams gate）
判「這件事要不要開 Agent Teams」。**判準是工作者之間要不要互相講話，不是能不能平行**——能平行但不用溝通的工作，subagent 就夠、且便宜得多。

三條**全中**才提議：
1. **可切 ≥3 塊互不依賴**，且每塊擁有**不同檔案 / 目錄**（會撞同一批檔 → 不開）
2. **工作者之間需要互相反駁或交換發現**，或你要中途切進某個工作者改方向（只要結果不要過程 → subagent）
3. **量體 T2+**（T0-T1 協調成本大於收益，直接跳）

三條全中 → `AskUserQuestion` 問跑法（Agent Teams / subagent 平行 / 單一 session 串行），照 §決策點選單、每個選項附**代價**；推薦哪個依判定實據決定，**不預設 Agent Teams**。

- **禁自行開隊友**：判定只產生選項，一律等 user 選（headless 例外見 `headless-mode`：不開隊友、依實據選 subagent 或串行）。
- **唯讀 fan-out 一律 subagent**：review / 驗證 / 稽核類（review-plan 多視角、request-review T3 對齊 subagent 與內建 code-review 的 finder、incident-investigate 多假設、security-audit）**不開隊友、也不問**——沒人在動檔（判準 1 防互蓋的前提不成立），且**獨立性本身就是產出價值**，互相聽到彼此結論會污染判斷。
- **開關偵測**：`CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS` 未設時無法開隊友；選單改列「先開開關（需重開 session）」、其餘照常。
- **成本告知**：每個隊友是完整一份 Claude Code、各自載入全套 CLAUDE.md + skill，token 隨隊友數線性疊加。
- **Codex 無 Agent Teams**：不做開關偵測；同 group ≥2 task 就 `AskUserQuestion` 問 subagent 平行 / 串行二選一。

觸發點：**只有一個**——`execute-plan` 遇 `parallel-group` 同號多 task 而載入 `dispatch-parallel` 時。判準表 / 選單範本 → `dispatch-parallel` §協作模式判定；隊友派工範本 → 同檔 §隊友派工。

### §Trace 標籤
每輪結尾：`[Trace] Phase=<x> | Tier=<T0-T3> | Track=<Bug/Dev/—> | Skill=<active>`。T0 / 純問答省。headless 時 Trace 在倒數第二行，最後一行是 `[bstack headless] …`（見 `headless-mode` §本輪結束協定）。

### §Auto-fix
- **不危險**（typo / lint / 變數名 / 格式 / 註解 / 純 refactor）→ AI 自動修 + diff
- **危險**（DB schema / 認證 / payment / 檔案刪除 / dependency / infra / migration）→ `AskUserQuestion`
- **T3** 不危險也先 diff 再 commit

### §Fail handling
Task / verify / review fail → **不靜默重試**；評起因；`AskUserQuestion` 提 retry / adjust+retry / rollback / 回上層 Phase / escalate。**同前提連敗**：兩次修法共用同一個前提、卡在同一關 → 不准修第三次，先把前提寫成一句、做一個「前提錯就會不同」的觀察驗它。細則 → `dev-workflow`。

### §Settings.json
專案 `.claude/settings.json`（Claude Code 專案設定；Codex 對應為 `.codex/config.toml` 與 `rules/*.rules`，見 docs/install.md 的 Codex 節）的 `permissions.allow` **僅限 read-only / 查詢類**（範本：https://github.com/fujiei22/bstack/blob/main/templates/project-settings.json）；寫入類（Edit / Write / commit / push / checkout / rm / npm install）一律 prompt。個人偏好走 `scripts/extras.ps1`，本流程不主動寫使用者層級的 settings。範本裡的 `Bash(cat/head/tail:*)` 是任意檔讀取、不受 file-type 段（只管寫入）保護，專案內有密鑰檔就拿掉。

## 程式碼規範

### 程式註解（override 預設無註解）
- **Function / class** docstring（繁中 + 語言官方慣例）；**非自明邏輯** 行內註解
- **原則** WHAT 簡短 + WHY 重點
- **範圍** 新 code 全寫；改動區補齊；未動區不動；測試 docstring（測案 + 原因）
- **豁免** trivial 一眼懂（純 getter、單行轉型）

### 重用優先
寫新 function 前先確認專案裡沒有同用途的；有就呼叫或擴充它。為本 task **呼叫、擴充或抽出**既有 function **不算**「改別處」「無關 refactor」——另寫一份同用途的才違規。規劃時列在 spec `## 既有可用`（`brainstorm` §Phase 0b），review 時逐個比對新增函式（`request-review` §新增函式比對）。

## 版本控管

### Branch 命名
`<type>/<short-desc>`、type ∈ `feat / fix / refactor / docs / chore / test / hotfix`、短英 kebab-case 3-5 字。例：`feat/user-auth-jwt`。

### Commit 訊息（繁中）
```
<type>: <subject 50 字內、祈使句、不結尾標點>

<body 可選，72 字斷行，列點 what / why、不寫 how>

<footer 可選> Refs: #123 / Breaking-Change: <說明>
```
type ∈ `feat / fix / refactor / docs / style / test / chore`。範例 + PR 模板 → `finish-branch`。

### GitHub Flow（單線）
- feature 從 `main` 切 → PR → squash merge；無 develop / release
- merge 後 remote feature branch 立刻刪；local `git fetch --prune` 清
- **禁** force push `main / master`；feature 可 `--force-with-lease`、禁裸 `--force`
- 落後 main → `git rebase origin/main`；進 main → squash merge

細則 → `finish-branch`。
