---
name: brainstorm
description: |
  需求釐清 + Phase 0 入口分流（繁中）：Track / Tier / UI 面判定，spec 落 docs/work/<branch-name>/spec.md。
  載入：dev-workflow 使用契約第 2 步；不因自然語言自動觸發。
---

# brainstorm

把模糊 idea 變成可實作的 spec，同時完成入口分流（Track + Tier）。

## 使用契約（強制）

**載入後立即動作**：

0. **先分流**：state 已有 `tier=T2` 且 `spec_path` 存在、且是 execute-plan / dispatch-parallel / verify-done 退回來補清單 → 直跳 §補施工清單入口，**不跑 Phase 0**。從 review 退回（`review_user_action: reject_to_route_sketch` 或 `triggered_route_sketch`）→ 直跳 §方案草圖 的「從 review 退回」，不重跑 0a，0b 只補新路線的影響檔（`codebase_impact` 要換成新路線的，0d 靠它判 Tier）；branch 依該段的處置選單決定。其餘往下。
1. 進 Phase 0 子步驟（0a → 0b → §方案草圖 → 0b′ → 0c → 0d），不跳過；方案草圖依其條件可記理由後略過。
2. 0b′／0c／0d 的判定**合併成一個 `AskUserQuestion` 一次確認**（見 §Phase 0c/0d 合併確認）；**禁文字 token NLP 判斷**。
3. 完成後 spec 落檔 `docs/work/<branch-name>/spec.md`、commit。
3.5 **`design.size=大改` 且第 3 題選了「出三版」** → 此時 branch 已建立、spec 已落檔，**載入 `design-direction`** 走三方向流程；選定後**回寫本檔的「設計方向」段落**（`direction_decided` / `user_choice_quote` / 資產清單），再進第 4 步交棒。
   第 3 題選了「跳過三方向」→ 不載入 `design-direction`，把**理由**寫進「設計方向」段落，直接進第 4 步。
   **T2 且走過三方向** → 依 `direction_decided` 回寫 `## 施工清單`，只對這張表再 `AskUserQuestion` 確認一次（不重問 spec），再進第 4 步。
4. T0 → user 點頭後直接交實作；T1 → 交棒 execute-plan（無 plan）；**T2 → spec 末尾附 `## 施工清單` 後交棒 execute-plan**（不進 write-plan / review-plan）；T3 → 交棒 write-plan。Bug track 一律 debug-systematic。

**硬規定**：任何實作動作（寫 code / 改檔 / 跑 build / 安裝套件）一律等 spec 與 tier 敲完。**包括看起來「一行就好」的 task**——由 Tier 判定，不是你決定。

## §Phase 0a — 對話釐清

**目的**：把 user 模糊敘述 → 可被你 reasoning 的明確需求。

1. **讀 memory**（必）：路徑依 hosts.md §Memory 路徑，吸收 user 偏好 / 領域背景 / 過去關鍵決策；讀不到 → hand-off state 寫 `memory_loaded: false`、原因寫進 spec §待釐清，**不能因此卡住**。讀到了才算過 0a 這步。
2. **Paraphrase**：用自己的話複述 user 想做的事（一兩句話）。
3. **如複述不準 / 有歧義** → 反問**一次一題**，preferring 多選（`AskUserQuestion`），open-ended 也可。headless 時 → B 類 `brainstorm/0a-ambiguous`，留言後結束本輪（`headless-mode`）。
4. **抓 success criteria**：「做完什麼樣算對？」沒這條 0d 判 tier 會偏。headless 時抓不到 → 同上 B 類。

## §Phase 0b — 看 codebase

**目的**：估改動範圍、發現潛在連動。估到能評 tier 即可，不需 100% 看完。

1. `Glob` / `Grep` 列出可能改動的檔（檔名 + 模組 + 大概行數）。
2. **若 prompt / 0a 敘述含 DB 關鍵詞**（DB / SQL / mysql / mariadb / postgres / postgresql / sqlite / sql server / mssql / oracle / schema / table / 表 / 欄位 / migration / SELECT / INSERT / UPDATE / DELETE / DDL）→ **載入 `db-access` skill**、依其指示查 schema。
3. 注意既有 pattern / 命名慣例（後續實作對齊）、既有 lint / test / build script（後續 verify 要跑什麼）；既有問題只在**直接影響本 task** 時列入 spec，無關 refactor 不主動納入。
4. **Track 預判為 Bug 時額外收集**：症狀原文、錯誤訊息 / stack trace、重現步驟、最近一次正常的時間點或 commit，寫進 `state.bug_context` 交給 `debug-systematic` 的 Triage——不在這裡收，Triage 第一步就得回頭再問一次。
5. **T3 視角判定**：依 rules.md §Tier 機制「視角依改動面向」，從 `codebase_impact` 判命中哪些面向——機械可驗（regex / 資料檔 / 契約 / 測試）→ Eng（下限）；有人要讀（規則 / prompt / 文案 / README）→ DX；跨模組兩端契約或對外介面（UI / API / 流程圖 / hand-off state）→ Design。命中幾個派幾個，寫 `state.review_perspectives`。以 0d 定案為準；定案不是 T3、或 Track=Bug → 清掉這欄。

## §方案草圖

**目的**：路線在進流程前定，不在 review 後才改向。改向的代價是整套 spec / plan / review 重來（2026-11-09 PR #103：三次改向，丟掉 18 個 commit 與一輪 T3）。

**觸發**（0b 之後）：有 **≥2 條可行做法**，且在「使用者要做的事 / 長期維護成本 / 對外介面」任一面差異明顯 → 產草圖。

**跳過**：只有一條明顯做法時跳過，例如 bug fix、typo、照既有 pattern 加一項。user 已指定做法時，只有在找不到明顯更便宜的替代（使用者步驟或維護成本少一截）才跳過；有就照樣列出來給 user 比。state 寫 `route_sketch: {skipped: <一句理由>}`，不問。

**做法**：
1. 列 2–3 條路線，一張表：做法（一句）/ 使用者要做什麼 / 長期維護成本 / 主要風險 / 估計 Tier。**必含一條「最小做法」**（只改規則 / 文件、用現成工具、或不做），讓「要不要背這份維護」在開工前就被問到。不做深入調查，草圖幾分鐘內完成。
2. 決定路線的關鍵事實不確定（體積、相容性、某工具支不支援）→ 先查一次再放進表；查不到就標「未查證」，不把猜測寫成事實。表裡的數字依 rules.md §白話優先 的底線寫指標與出處。
3. `AskUserQuestion` 選一條（推薦放第一並附理由；「都不對」由平台附的 `Other` 承接，不另列）。推薦的**不是**最小做法時，理由要多寫一句「為什麼值得背這份維護」：具體指出最小做法缺了什麼、缺這個的代價（例：「最小做法達不到『不用另跑腳本』這個目標」）。寫不出來就改推薦最小做法；最小做法是「不做」時，寫明它沒達成 user 的哪個目標，交 user 選，不自己決定不做。
4. 選定後 state 寫 `route_sketch: {chosen, rejected: [...]}`；spec 落檔時寫進「## 方案草圖」段。選定的路線決定**範圍**；Tier 仍由 0d 依其規則判（含 File-type 硬規則自動升級），草圖裡的「估計 Tier」只供比較路線。

headless 時 → B 類 `brainstorm/route-sketch`：路線是高成本決定，留言列路線表、結束本輪等人選（`headless-mode`）。

**從 review 退回**（review-plan 或 receive-review 的路線級 finding 選了退回）：
依序：
1. 忽略上面的跳過條件，必產草圖；原路線列為 rejected，放棄理由就是那幾條路線級 finding（原本是 `{skipped}` 的改寫成 `{chosen, rejected}`）。user 選定新路線。
2. **先定 branch，再寫 spec**。舊路線的文件與程式碼要刪或還原，屬 rules.md §Auto-fix 危險類（檔案刪除），一次 `AskUserQuestion` 問處置：
   1. 從 main 重開新 branch 做新路線，舊 branch 留著參考（推薦；已有實作 commit 時尤其如此）→ 新 spec 寫在 `docs/work/<新 branch>/`；舊 branch 的施工文件不經 finish-branch：在新 branch 的 finish-branch 時問 user，同意就用 `git show <舊 branch>:docs/work/<舊 branch>/<檔>` 取出、放進 `docs/archive/<年>/<主題>/`（放棄的路線不會解凍，不放 paused）
   2. 留在本 branch：`git revert` 舊路線的實作 commit、刪舊 plan.md / review.md（git 歷史保留）→ 就地改寫 spec；branch 名若只描述舊路線，在 finish-branch 前問 user 要不要 `git branch -m` 改名
3. 接 0b′ → 0c → 0d 合併確認（新路線可能碰到前端或改變量體）。
4. 寫 spec（Tier、設計方向、施工清單都用第 3 步的結果）：原路線摘要放進「## 方案草圖」的放棄理由。仍是 T3 → 重寫 plan、重跑 review-plan；降為 T2 → 不寫 plan.md，改在 spec 寫 `## 施工清單`（選 2 時舊 plan.md 只刪不重寫）。

**本階段只問不寫檔**（仍在主分支，同 0b′；從 review 退回時已在 feature branch，照上一段處理）。

## §Phase 0b′ — UI 面判定

**目的**：判斷本次改動有沒有碰畫面、屬於哪一套設計語言、是小改還是大改。**必跑**——包含看起來純後端的 task；判斷在 brainstorm 自己做、成本低，不命中就不載 `design-language`（SKILL.md 約 30 KB，2026-12-04 以 `wc -c` 量檔案位元組數），這是它延遲載入的唯一入口。

1. **自己判畫面檔**（不載 design-language）：對 0b 的 `codebase_impact.files` **先剔除路徑含 `skills/<name>/SKILL.md` 的 skill 定義目錄底下的檔**（plugin 快取、專案 `.claude/skills/` 或 `.agents/skills/`、repo `skills/` 都算；**不得用裸 `skills/` 比對**——某些專案有叫 `skills/` 的產品目錄，裸比對會把真實介面靜默排除；與 design-language §使用契約 第 1 步同一條規則），剩下的逐檔過三層，任一層命中就算（唯一真相在 design-language §畫面檔判斷，契約 P11 守本處與該節的清單、pattern、段標題一致）：
   - **第 1 層 內建副檔名**：檔名以 `.css` `.scss` `.tsx` `.jsx` `.vue` `.svelte` `.html` 結尾。
   - **第 2 層 本專案學到的類型**：`<專案>/docs/reference/design-map.md` 存在且有 `## 本專案畫面檔類型` 段 → 檔名以該段表格第一欄的類型結尾（例 `.blade.php`）。只讀這一段，不跑失效檢查；地圖或這段不在就跳過本層。
   - **第 3 層 內容嗅探**，逐檔依序判、先中的決定：①二進位檔與圖片（含 `.svg`）、`.map`、去掉開頭的點後沒有副檔名的檔、rules.md §File-type 硬規則 表列的類型、鎖檔（`*.lock` 或檔名含 `-lock.`）、測試檔（檔名含 `.test.` `.spec.` 或在 `__tests__/` `tests/` `e2e/` 底下）→ 不算；②樣板複合類型（類型兩段、最後一段是程式碼類型、內層段是 `html xml svg blade twig erb jinja jinja2 j2 tpl phtml haml slim hbs handlebars mustache ejs liquid njk` 之一，例 `.blade.php`、`user.profile.blade.php`）→ 算，不讀檔；③最後一段是樣式 / 樣板語言 `.sass .less .styl .stylus .pcss .postcss .pug .jade .haml .slim .twig .erb .hbs .handlebars .mustache .ejs .liquid .njk .jinja .jinja2 .j2 .tpl .phtml .htm .xhtml .astro .cshtml .razor .jsp .aspx .gohtml .marko` → 算，不讀檔；④最後一段是文件 / 資料類型 `.md .txt .json .yml .yaml .toml .csv` → 不算，不讀檔；⑤最後一段是程式碼類型 `.js .mjs .cjs .ts .py .go .rs .sql .java .cs .cpp .c .h .rb .php .kt .swift .sh .ps1` → 用 `Grep` count 模式數 `<[a-zA-Z][a-zA-Z0-9-]*\s[^<>]*\b(class|className|style)=["'{]` 的行數，**命中 5 行以上**才算；新檔或空檔取同目錄同類型既有檔最多 3 個照數、任一達標就算，沒有同類檔就不算；⑥其他類型 → 數同一個 pattern，**命中 1 行就算**，沒命中不算；新檔或空檔照⑤看同類。
   > 為什麼不只比對副檔名：清單認不得 `.blade.php`、Pug、Twig 這類專案自己的樣板，那些畫面改動會靜默漏掉設計對齊（實測一個 Laravel 專案有 757 個 `.blade.php`）。為什麼程式碼要數到 5 行：程式裡的 `{{`、`class="` 常只是字串或測試樣本。為什麼其他類型不再「判不出來就算」：實測 16 個實際專案落進這條的 1,700 個檔有 976 個是圖、產物與設定檔，誤判比命中多。多出來的成本只有讀地圖一段、對程式碼與其他類型的改動檔跑一次 `Grep` 數行，仍不載 design-language。
2. **不命中** → hand-off state 寫 `design: {involved: false, scope: null, scope_evidence: null, size: null, precedent: false, map_status: unknown}`，**不載 design-language**，直接進 0c。
3. **命中才載**：載入 `design-language`，**照它的使用契約從第 1 步跑**（第 1 步會重算 `involved`，結果必為 true，多一層自我校驗），取回六欄寫進 `design:` 區塊。
4. **`involved=true`** → 判定結果進 §Phase 0c/0d 合併確認 的第 3 題一起問；題目描述附上**哪個檔、第幾層命中**（例「`resources/views/a.blade.php` 第 3 層嗅探」），user 才看得出為什麼判成畫面改動。

**本階段只判不做、不寫任何檔（硬規則）**。Phase 0 仍在 `main`，`hooks/guard.mjs`（branch-safety 段）會 `exit 2` 擋掉 repo 內的寫入：`design-map.md` 延到 branch 建立後落檔；`size=大改` 的三方向流程在 branch 建立且 spec 落檔之後才跑（見 §spec 文件結構與落檔），**不得在 Phase 0 期間載入 `design-direction`**。判定結果只進 hand-off state 與 `spec.md` 的「設計方向」段落。

**禁止用 Tier 推導 `size`**（0d 還沒判，也不准先看量體猜；細則見 `design-language` §兩根尺）。**判不出來時**：`map_status: absent`（專案尚無設計語言）照樣繼續、`precedent=false`，不要卡住流程。

## §Phase 0c — Track 判定

**Bug** or **Dev**。Heuristic：

| user prompt 關鍵詞 | 預判 |
|---|---|
| 修 / fix / bug / 壞了 / 不對 / 異常 / 失敗 / 沒反應 / report / 報錯 / 跑不起來 | Bug |
| 加 / 改 / 寫 / 實作 / build / feature / refactor / 重構 / 整合 / 升級 / 換 | Dev |
| 兼有 / 模糊 | Dev（保守、走完整流程；若中途發現純 bug 再 fallback） |

判定結果留給 §Phase 0c/0d 合併確認 一次問，**本節不單獨發問**。

## §Phase 0d — Tier 判定

T0 / T1 / T2 / T3。Heuristic：

| 量體訊號 | Tier |
|---|---|
| 1 行 / 純設定值 / typo / 註解 | T0 |
| ≤2 個檔 / 單模組局部 / 小 helper / 簡單 bug fix | T1 |
| 3-10 個檔 / 單模組 feature / 中型 refactor / 多步 bug fix | T2 |
| >10 個檔 / 跨模組 / 新建 module / DB schema 改動 / API 介面 / 架構決策 / 含 migration | T3 |

**拆 PR 提議**：同時判「能不能拆成 ≥2 個獨立 PR」（`session-team` §拆工判定 三條全中）。全中 → 合併確認多一題「跑法」：單一 session / session-team 分工，推薦依實據、每個選項寫代價（session-team：每個 worker 是完整一份 Claude Code + 一套 MCP server，記憶體與 usage 隨人數疊加）。選 session-team → 載 `session-team`，本 session 當主 session、本 skill 到此結束（每個 worker 自己跑 devwork）。**不提議**：Codex、headless、本 session 是 worker（收過開頭為「派工：」的 cross-session 訊息）。

判定結果留給 §Phase 0c/0d 合併確認 一次問，**本節不單獨發問**。**Tier 升降 trigger**（理由：這幾類的爆炸半徑與行數無關）：File-type 硬規則（見 rules.md）命中 DB migration / CI/CD / lock / infra 等 → 自動升至少 T2。

## §Phase 0c/0d 合併確認

0b′ / 0c / 0d 判完後，**用一個 `AskUserQuestion` 一次確認**，不要問三次。headless 時 → A 類 `brainstorm/0cd-confirm` 採推薦、每題記 `auto_decisions`；第 3 題 `size=大改` → B 類 `brainstorm/0cd-design-size`（`headless-mode`）。

| 情境 | 問幾題 |
|---|---|
| `design.involved=false` | 2 題：Track、Tier |
| `design.involved=true` | 3 題：Track、Tier、UI 判定 |
| 0d 拆 PR 提議成立 | 上兩列再加 1 題「跑法」（最多 4 題，仍是同一次呼叫） |

**第 3 題（UI 判定）的選項**，題目描述必須同時顯示 `scope` / `scope_evidence` / `map_status` 三項，讓 user 看得到判斷依據。

**`size=小改` 時維持 3 個選項**：

1. `<區塊名>` ＋ 小改，正確（推薦）
2. 區塊判錯，我來指認
3. `size` 判錯

**`size=大改` 時第 3 題 4 個選項**（設計路徑攤平進來，仍是同一次呼叫、仍是 3 題）：

1. `<區塊名>` ＋ 大改，**判定正確，出三版**（推薦）
2. `<區塊名>` ＋ 大改，**判定正確，跳過三方向、直接做一版**——**理由記入 `spec.md`**
3. 區塊判錯，我來指認
4. `size` 判錯

> 為什麼攤平而不是加第 4 題：`options` 是平行陣列、沒有巢狀，做不到「選了選項 1 之後再追問」。攤平後路徑仍是可機械讀取的選項（§決策點選單 禁文字 token NLP），不做會多一次呼叫、破壞「一次確認」不變式（2026-08-31 #42 設計時定）
>
> 為什麼只有兩條路徑：`design-direction` 沒有非三版的執行路徑（產出自檢硬性要求 `design-demos/` 下有 3 個 `.html`），選項 2 根本不載入它。不做會讓折衷版數卡在自檢——要開放得先給 `design-direction` 一條非三版路徑（2026-08-31 #42 設計時定）
>
> **只前移「設計路徑」這一項**。`design-direction` §使用契約 第 2 步的四項對齊（受眾 / 核心訊息 / **輸出尺寸** / 內容來源）**留在 design-direction**——那四項在 Phase 0 根本問不出來。

**`size=小改` 不問設計路徑**（沒有新視覺決策，問了是雜訊）。三者並列同一個選單，是讓 `Tier` 與 `design.size` 的錯位當場可見——「T1 ＋ 大改」或「T3 ＋ 小改」都是合法組合。

## §spec 文件結構與落檔

**順序（硬規則）**：合併確認 → `git checkout -b <branch>` → 寫 `spec.md` → **（`size=大改` 且選了出三版時）載入 `design-direction`** → 回寫「設計方向」段落 → 交棒。三方向的產出全落在 `docs/work/<branch-name>/design-demos/`，**branch 不存在就跑不了**。

**T0** 不寫 spec。其餘按下面結構寫至 `docs/work/<branch-name>/spec.md`：

```markdown
# <task 短標題>
> Track: <Bug/Dev> | Tier: <T0-T3> | 建立: <YYYY-MM-DD>

## 動機 / Why
<為何要做、user 在意什麼>

## 目標 / Success criteria
- <可驗證的 outcome>

## 範圍 / Scope
**包含**：...
**排除**（明寫避免 scope creep）：...

## 方案草圖
<!-- §方案草圖 跑過才寫：選定路線 + 被放棄的路線各一行（做法 / 放棄理由）；略過時寫一句理由 -->

## 影響檔案 / Codebase impact
| 檔 / 模組 | 改動類型 | 風險 |
|---|---|---|
| ... | new/edit/delete | ... |

## 設計方向（`design.involved=true` 時必填）
- 區塊（`scope`）：　依據（`scope_evidence`）：
- 地圖狀態（`map_status`）：
- `size`：小改 / 大改
- 設計語言摘要：<六類值的重點；N/A 的類別要寫依據>
- **以下 `size=大改` 走過三方向時才填**（小改留空並註明「小改，未走三方向」）：
  - `direction_decided`：<定案方向的文字描述>
  - `user_choice_quote`：<user 選擇原話>
  - 資產清單：<若設計裡出現具名第三方品牌，依 `design-direction` `references/brand-asset-protocol.md` §Step 5 把資產與**來源網址**列在這裡>
  > **跳過三方向時，這裡改記「跳過的理由」**（第 3 題選項 2 的 user 原話），三個欄位留空。
  > 三方向的 HTML 與截圖落在 `docs/work/<branch-name>/design-demos/`（不進版控、驗完即刪），**不得以截圖路徑作為事後追溯依據**。

## DB 影響（如有）
- schema 改動 / migration / mask 規則

## 風險與 trade-off
- ...

## 待釐清（如有）
- ...

## 施工清單
<!-- T2 必填；T1 / T3 刪掉本段與下一段 -->
| # | group | 檔（可多個） | 做什麼 | 怎麼驗 |
|---|---|---|---|---|
| 1 | 1 | `exact/path` | <一句> | <可跑的 check，或可對照的引文 / 截圖> |

## 施工紀錄
<!-- execute-plan 施工中追加：四項對齊檢查（N/A 附依據）、執行偏差、實際產出 -->
```

**施工清單規則（T2）**：標題行**恰為** `## 施工清單`（裸、無括號，execute-plan 精確比對這一行）；列數上限依 rules.md §Tier 表，超過回 0d 升 T3；`group` 預設每列不同號，同號只在真的獨立且各自可驗時用（同號會觸發 dispatch-parallel 的協作模式問句）；「怎麼驗」不寫「確認正常」。這張表跟 spec 同一個 gate 確認；確認後 execute-plan 逐列當 task。

**T1** spec 可短至 30 行；**T2+** 所有 section 都要寫（T3 不含施工清單兩段）。寫完跑「self-review」：找 TBD / TODO / placeholder → 補；section 互相矛盾 → 改；ambiguous 要求 → 收斂、選一個；scope 太大 → 提示 user 拆 sub-task。

self-review 完 → user 看 spec。**走 `AskUserQuestion`，不要用自由文字問**——rules.md §決策點選單 禁止拿文字回覆當 gate 信號：

```
問：spec 已寫至 docs/work/<branch-name>/spec.md，請看一下。（T2：末尾的施工清單就是全部的計畫，這是最後一次看計畫，下一步直接施工）
選項：
  1. spec 正確，進 execute-plan（T1 / T2）／ write-plan（T3）／ debug-systematic（Bug）（推薦）
  2. 我要改 spec（告訴我改哪裡）
  3. 退回 0a 重新釐清需求
```

headless 時 → A 類 `brainstorm/spec-gate`：spec §待釐清 先寫「headless 自動採用」子清單（每筆 auto_decisions 六欄），再留一則 `<!-- bstack-progress -->` 進度留言（不等回覆、不結束本輪、每 issue 一次），直接交棒（`headless-mode`）。

## §補施工清單入口

execute-plan、dispatch-parallel 或 verify-done 退回來「改施工清單」時走這裡：state 已有 `tier=T2` 且 `spec_path` 存在 → **不跑 Phase 0**，只做：Read spec → 改寫 `## 施工清單`（改完列數上限仍依 rules.md §Tier 表；超過才回 0d 升 T3）→ 同一顆 spec gate 只問這張表 → 交棒 execute-plan。把 user 拉回 0a 重問 Track / Tier 是錯的。

## §交棒（hand-off state）

寫進 dev-workflow state：

```yaml
state:
  task_id: <topic-slug>
  track: <Bug|Dev>
  tier: <T0|T1|T2|T3>
  spec_path: docs/work/<branch-name>/spec.md
  plan_path: <docs/work/<branch-name>/plan.md | null>   # T1 / T2 為 null；T3 由 write-plan 填
  review_perspectives: [Eng, DX, Design]                 # T3 才有；0b 第 5 點依改動面向判
  route_sketch: {chosen: <路線>, rejected: [...]} | {skipped: <理由>}   # §方案草圖
  codebase_impact:
    files: [...]
    modules: [...]
    db_involved: <bool>
  bug_context:                # 0b 第 4 點；只在 Track=Bug 時有值，給 debug-systematic Triage 用
    symptom: <症狀原文|null>
    error: <錯誤訊息 / stack trace|null>
    repro_steps: [...]
    last_known_good: <時間點或 commit|null>
  design:                     # 0b′；欄位語意見 design-language §對外契約
    involved: <bool>
    scope: <區塊名|null>
    scope_evidence: <token 來源檔路徑|null>
    size: <小改|大改|null>
    precedent: <bool>
    map_status: <ok|remapped|absent|unknown|pending>
    direction_decided: <定案方向文字|null>   # size=大改 且走過三方向才有
    user_choice_quote: <user 選擇原話|null>  # 同上
  memory_loaded: true
  current_phase: brainstorm-done
```

**下一 phase**：
- T0 → 直接實作（不交 skill）
- T1 → `execute-plan`（plan_path null，依 spec success criteria 自拆 task）
- T2 Dev → `execute-plan`（plan_path null，task 來源 = spec `## 施工清單`）
- T3 Dev → `write-plan`
- T1+ Bug → `debug-systematic`

## §Red Flags

| 想法 | 真相 |
|---|---|
| 「user 看起來知道要做什麼，跳 0a；memory 太雜不用讀」 | 0a 就是要把「知道」結構化；memory 必讀，user 偏好若漏會走錯路 |
| 「我猜 tier 算了不問」 | tier 必經 `AskUserQuestion`；headless 例外見 `headless-mode` |
| 「spec 短到不用落檔 / 設計這麼簡單還要 spec」 | T1+ 都要落 docs/work/；spec 短也要、user approval 不可省（headless 時 spec gate 是 A 類，靠進度留言讓人喊停，見 `headless-mode`） |
| 「純後端 task，0b′ 跳過」 | 0b′ 必跑；brainstorm 自己做三層畫面檔判斷（不載 design-language），不命中就不載 |
| 「副檔名不在清單，不是前端」 | 清單只是第 1 層；還要看地圖學到的類型、第 3 層的樣板 / 樣式清單，其他類型看內容有沒有帶 class / style 的標籤 |
| 「T1 這麼小，不用問 UI 判定」 | 禁止用 Tier 推導 size；兩根尺各自判 |
| 「T2 也寫個 plan.md 比較保險」 | rules.md §Tier 表：T2 的計畫就是施工清單，寫 plan.md 是走回舊 lane |
